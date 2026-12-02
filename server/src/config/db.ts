import fs from 'fs';
import path from 'path';
import { spawn, ChildProcess } from 'child_process';
import { PrismaClient } from '@prisma/client';
import { env } from './env';
import { logger } from './logger';

let activePrisma: PrismaClient | null = null;
let pgliteChild: ChildProcess | null = null;

function maskPostgresUri(uri: string): string {
  return uri.replace(/(postgres(?:ql)?:\/\/[^:]+:)[^@]+(@)/i, '$1***$2');
}

function getOrCreateDefaultClient(): PrismaClient {
  if (!activePrisma) {
    activePrisma = new PrismaClient();
  }
  return activePrisma;
}

/**
 * Dynamic proxy over the active PrismaClient instance so services can import
 * `prisma` at module load time while `connectDatabase()` swaps the underlying
 * connection cleanly for Cloud PostgreSQL or isolated PGlite test databases.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = getOrCreateDefaultClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});

function resolveMigrationPath(): string {
  const candidates = [
    path.resolve(__dirname, '../../prisma/migrations/0001_init/migration.sql'),
    path.resolve(process.cwd(), 'prisma/migrations/0001_init/migration.sql'),
    path.resolve(process.cwd(), 'server/prisma/migrations/0001_init/migration.sql'),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      return filePath;
    }
  }
  throw new Error('Could not find prisma/migrations/0001_init/migration.sql for embedded PostgreSQL.');
}

function resolveWorkerPath(): string {
  const candidates = [
    path.resolve(__dirname, 'pgliteWorker.mjs'),
    path.resolve(__dirname, '../../src/config/pgliteWorker.mjs'),
    path.resolve(process.cwd(), 'src/config/pgliteWorker.mjs'),
    path.resolve(process.cwd(), 'server/src/config/pgliteWorker.mjs'),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      return filePath;
    }
  }
  throw new Error('Could not locate pgliteWorker.mjs.');
}

async function startEmbeddedPostgres(): Promise<string> {
  const migrationPath = resolveMigrationPath();
  const workerPath = resolveWorkerPath();

  const conn = await new Promise<string>((resolve, reject) => {
    const child = spawn(process.execPath, [workerPath, migrationPath], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    pgliteChild = child;

    let stdoutBuf = '';
    let stderrBuf = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(new Error(`Embedded PGlite worker timed out. stderr: ${stderrBuf}`));
      }
    }, 20000);

    child.stdout?.on('data', (chunk: Buffer) => {
      stdoutBuf += chunk.toString('utf8');
      const match = /READY\s+(\S+)/.exec(stdoutBuf);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve(match[1]);
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    child.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Embedded PGlite worker exited early (code ${code}): ${stderrBuf}`));
      }
    });
  });

  const url = `postgresql://postgres:postgres@${conn}/postgres?sslmode=disable&connection_limit=5`;

  if (activePrisma) {
    await activePrisma.$disconnect().catch(() => { });
  }
  activePrisma = new PrismaClient({
    datasources: { db: { url } },
  });
  await activePrisma.$connect();
  await activePrisma.$queryRawUnsafe('SELECT 1');
  return url;
}

export async function connectDatabase(): Promise<string> {
  if (env.NODE_ENV === 'test') {
    return startEmbeddedPostgres();
  }

  const databaseUrl = (env.DATABASE_URL || '').trim();
  if (databaseUrl) {
    try {
      if (activePrisma) {
        await activePrisma.$disconnect().catch(() => { });
      }
      activePrisma = new PrismaClient({
        datasources: { db: { url: databaseUrl } },
      });
      await activePrisma.$connect();
      await activePrisma.$queryRawUnsafe('SELECT 1');
      logger.info(`Connected to PostgreSQL at ${maskPostgresUri(databaseUrl)}`);
      return databaseUrl;
    } catch (err) {
      if (!env.USE_IN_MEMORY_DB_FALLBACK) {
        logger.error('PostgreSQL connection failed and embedded fallback is disabled.', err);
        throw err;
      }
      logger.warn(
        `Could not reach PostgreSQL at ${maskPostgresUri(databaseUrl)}. Starting embedded PostgreSQL (PGlite) fallback...`
      );
      const fallbackUrl = await startEmbeddedPostgres();
      logger.info(`Connected to embedded PostgreSQL (PGlite) at ${maskPostgresUri(fallbackUrl)}`);
      return fallbackUrl;
    }
  }

  if (!env.USE_IN_MEMORY_DB_FALLBACK) {
    throw new Error('DATABASE_URL is not configured and USE_IN_MEMORY_DB_FALLBACK is false.');
  }

  logger.warn('DATABASE_URL is empty. Starting embedded PostgreSQL (PGlite) fallback...');
  const fallbackUrl = await startEmbeddedPostgres();
  logger.info(`Connected to embedded PostgreSQL (PGlite) at ${maskPostgresUri(fallbackUrl)}`);
  return fallbackUrl;
}

export async function disconnectDatabase(): Promise<void> {
  if (activePrisma) {
    await activePrisma.$disconnect().catch(() => { });
    activePrisma = null;
  }
  if (pgliteChild) {
    const child = pgliteChild;
    pgliteChild = null;
    try {
      child.kill();
    } catch {
      // ignore
    }
  }
}
