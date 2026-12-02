import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, JwtPayload } from '../utils/jwt';
import { AppError } from '../utils/AppError';
import { prisma } from '../config/db';
import { UserRole } from '../constants/defaults';

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload & { name: string };
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    let token: string | undefined;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.cookies?.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      throw new AppError('Authentication required. Please log in.', 401);
    }

    const decoded = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });

    if (!user) {
      throw new AppError('User account no longer exists.', 401);
    }

    if (!user.isActive) {
      throw new AppError('Your account has been deactivated. Contact an administrator.', 403);
    }

    req.user = {
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
      name: user.name,
    };

    next();
  } catch (err: any) {
    if (err instanceof AppError) {
      return next(err);
    }
    return next(new AppError('Invalid or expired session token.', 401));
  }
}
