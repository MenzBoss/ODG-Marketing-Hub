import app from './app';
import { env } from './config/env';
import { connectDatabase } from './config/db';
import { logger } from './config/logger';
import { ensureFoundationSeed } from './seed/seedFoundation';

async function bootstrap() {
  try {
    await connectDatabase();
    await ensureFoundationSeed();

    const server = app.listen(env.PORT, () => {
      logger.info(`ODG Marketing Hub API Server running on http://localhost:${env.PORT}/api/v1`);
    });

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
