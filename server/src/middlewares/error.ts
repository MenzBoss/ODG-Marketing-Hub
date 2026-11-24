import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError';
import { sendError } from '../utils/apiResponse';
import { logger } from '../config/logger';

/**
 * Recursively strips keys starting with '$' or containing '.' to prevent NoSQL operator injection.
 */
function sanitizeObject(obj: unknown): unknown {
  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }
  if (obj !== null && typeof obj === 'object' && !(obj instanceof Date)) {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      if (!key.startsWith('$') && !key.includes('.')) {
        clean[key] = sanitizeObject(value);
      }
    }
    return clean;
  }
  return obj;
}

export function mongoSanitizeMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (req.body) req.body = sanitizeObject(req.body);
  if (req.query) req.query = sanitizeObject(req.query) as Request['query'];
  if (req.params) req.params = sanitizeObject(req.params) as Request['params'];
  next();
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

export function globalErrorHandler(
  err: any,
  _req: Request,
  res: Response,
  next: NextFunction
): Response | void {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return sendError(res, err.message, err.statusCode, err.details);
  }

  // Mongoose duplicate key
  if (err?.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return sendError(res, `A record with that ${field} already exists.`, 409);
  }

  // Mongoose CastError or raw BSONError (invalid ObjectId)
  if (err?.name === 'CastError' || err?.name === 'BSONError') {
    const pathLabel = err?.path ? ` for ${err.path}` : '';
    return sendError(res, `Invalid identifier provided${pathLabel}.`, 400);
  }

  // Mongoose schema ValidationError (e.g. invalid Date or enum)
  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e: any) => ({
      field: e?.path || 'field',
      message: e?.message || 'Invalid value',
    }));
    return sendError(res, 'Validation failed.', 422, details);
  }

  logger.error('Unhandled error:', err);
  return sendError(res, err?.message || 'Internal Server Error', 500);
}
