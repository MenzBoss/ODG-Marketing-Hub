import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import apiRoutes from './routes';
import { apiLimiter } from './middlewares/rateLimiter';
import {
  mongoSanitizeMiddleware,
  notFoundHandler,
  globalErrorHandler,
} from './middlewares/error';

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    // Allow the configured client URL plus any localhost origin in development.
    origin: (origin, callback) => {
      const isLocalDev =
        env.NODE_ENV !== 'production' &&
        !!origin &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

      if (!origin || origin === env.CLIENT_URL || isLocalDev) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} is not allowed by CORS`));
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(mongoSanitizeMiddleware);

if (env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.use('/api/v1', apiLimiter, apiRoutes);

app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
