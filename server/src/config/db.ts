import dns from 'dns';
import mongoose from 'mongoose';
import { env } from './env';
import { logger } from './logger';

let memoryServer: any = null;

function maskMongoUri(uri: string): string {
  return uri.replace(/(mongodb(?:\+srv)?:\/\/[^:]+:)[^@]+(@)/i, '$1***$2');
}

export async function connectDatabase(): Promise<string> {
  if (env.NODE_ENV === 'test') {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const uri = memoryServer.getUri();
    await mongoose.connect(uri);
    return uri;
  }

  const connectWithTimeout = () =>
    mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 15000,
    });

  try {
    try {
      await connectWithTimeout();
    } catch (firstErr: any) {
      // On Windows networks where local c-ares refuses SRV lookups, retry with public DNS resolvers
      const msg = String(firstErr?.message || '');
      if (env.MONGODB_URI.startsWith('mongodb+srv://') && /querySrv/i.test(msg)) {
        logger.warn('Local DNS SRV lookup failed for MongoDB Atlas; retrying with public DNS...');
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        await connectWithTimeout();
      } else {
        throw firstErr;
      }
    }

    logger.info(`Connected to MongoDB at ${maskMongoUri(env.MONGODB_URI)}`);
    return env.MONGODB_URI;
  } catch (err) {
    if (!env.USE_IN_MEMORY_DB_FALLBACK) {
      logger.error('MongoDB connection failed and fallback is disabled.', err);
      throw err;
    }

    logger.warn(
      `Could not reach MongoDB at ${maskMongoUri(env.MONGODB_URI)}. Starting embedded MongoDB server fallback...`
    );
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const fallbackUri = memoryServer.getUri();
    await mongoose.connect(fallbackUri);
    logger.info(`Connected to embedded MongoDB at ${fallbackUri}`);
    return fallbackUri;
  }
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
