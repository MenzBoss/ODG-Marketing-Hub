import { Request, Response, NextFunction } from 'express';
import { UserRole } from '../constants/defaults';
import { AppError } from '../utils/AppError';

export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied. Role '${req.user.role}' does not have permission to perform this action.`,
          403
        )
      );
    }

    next();
  };
}
