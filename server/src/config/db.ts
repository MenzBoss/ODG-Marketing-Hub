import mongoose from 'mongoose';
import { env } from './env';
import { logger } from './logger';

let memoryServer: any = null;

export async function connectDatabase(): Promise<string> {
  if (env.NODE_ENV === 'test') {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const uri = memoryServer.getUri();
    await mongoose.connect(uri);
    return uri;
  }

  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 3000,
    });
    logger.info(`Connected to MongoDB at ${env.MONGODB_URI}`);
    return env.MONGODB_URI;
  } catch (err) {
    if (!env.USE_IN_MEMORY_DB_FALLBACK) {
      logger.error('MongoDB connection failed and fallback is disabled.', err);
      throw err;
    }

    logger.warn(
      `Could not reach MongoDB at ${env.MONGODB_URI}. Starting embedded MongoDB server fallback...`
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
