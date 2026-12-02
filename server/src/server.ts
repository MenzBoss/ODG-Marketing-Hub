import app from './app';
import { env } from './config/env';
import { connectDatabase } from './config/db';
import { logger } from './config/logger';
import { ensureFoundationSeed } from './seed/seedFoundation';

async function bootstrap() {
  try {
    await connectDatabase();
    await ensureFoundationSeed();

    const onListening = () => {
      logger.info(`ODG Marketing Hub API Server running on port/socket ${env.PORT} (/api/v1)`);
    };

    const server =
      typeof env.PORT === 'number'
        ? app.listen(env.PORT, onListening)
        : app.listen(env.PORT, onListening);

    const shutdown = () => {
      logger.info('Shutting down server...');
      server.close(() => {
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    logger.error('Failed to bootstrap server:', err);
    process.exit(1);
  }
}

bootstrap();
