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

  // Prisma unique constraint violation
  if (err?.code === 'P2002') {
    const target = Array.isArray(err.meta?.target)
      ? err.meta.target.join(', ')
      : String(err.meta?.target || 'field');
    return sendError(res, `A record with that ${target} already exists.`, 409);
  }

  // Prisma record not found
  if (err?.code === 'P2025') {
    return sendError(res, 'Requested record was not found.', 404);
  }

  // Prisma foreign key / invalid identifier error
  if (err?.code === 'P2003' || err?.code === 'P2023') {
    return sendError(res, 'Invalid reference or identifier provided.', 400);
  }

  logger.error('Unhandled error:', err);
  return sendError(res, err?.message || 'Internal Server Error', 500);
}
