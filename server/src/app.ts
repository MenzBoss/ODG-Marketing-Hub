import fs from 'fs';
import path from 'path';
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

// Required behind cPanel Apache/LiteSpeed/Phusion Passenger reverse proxies
// so req.ip, req.protocol, and express-rate-limit read X-Forwarded-* headers safely.
app.set('trust proxy', 1);

const allowedOrigins = env.CLIENT_URL.split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(
  cors((req, callback) => {
    const originHeader = req.headers.origin;
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
    const hostHeader = req.headers.host;
    const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;

    const isLocalDev =
      env.NODE_ENV !== 'production' &&
      !!origin &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    const isSameHost =
      !!origin &&
      !!host &&
      (origin === `https://${host}` || origin === `http://${host}`);

    if (!origin || allowedOrigins.includes(origin) || isSameHost || isLocalDev) {
      callback(null, { origin: true, credentials: true });
    } else {
      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    }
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

// Ensure unknown /api/* requests always return a JSON 404 instead of SPA index.html
app.use('/api', notFoundHandler);

// Serve built React frontend in non-test environments when static build is present
if (env.NODE_ENV !== 'test') {
  const staticCandidates = [
    path.resolve(__dirname, '../public'),
    path.resolve(__dirname, '../../client/dist'),
  ];
  const clientDistPath = staticCandidates.find((dir) =>
    fs.existsSync(path.join(dir, 'index.html'))
  );

  if (clientDistPath) {
    app.use(express.static(clientDistPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }
}

app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
