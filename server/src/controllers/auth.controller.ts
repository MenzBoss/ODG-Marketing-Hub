import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';
import {
  setAuthCookies,
  clearAuthCookies,
  verifyAccessToken,
  verifyRefreshToken,
} from '../utils/jwt';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';

export class AuthController {
  static async register(req: Request, res: Response, next: NextFunction) {
    try {
      const { name, email, phone, password } = req.body;
      const result = await AuthService.register({ name, email, phone, password });

      await logAudit({
        req,
        actorId: String(result.user._id),
        actorName: String(result.user.name),
        actorEmail: String(result.user.email),
        action: 'CREATE',
        entityType: 'User',
        entityId: String(result.user._id),
        description: `New user account registered and awaiting admin approval (${result.user.email})`,
      });

      return sendSuccess(
        res,
        {
          user: result.user,
          pendingApproval: result.pendingApproval,
        },
        'Account created and pending administrator approval.',
        201
      );
    } catch (err) {
      next(err);
    }
  }

  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;
      const result = await AuthService.login(email, password);

      setAuthCookies(res, result.accessToken, result.refreshToken);

      await logAudit({
        req,
        actorId: String(result.user._id),
        actorName: String(result.user.name),
        actorEmail: String(result.user.email),
        action: 'AUTH',
        entityType: 'User',
        entityId: String(result.user._id),
        description: `User ${result.user.email} signed in`,
      });

      return sendSuccess(
        res,
        {
          user: result.user,
          accessToken: result.accessToken,
        },
        'Logged in successfully'
      );
    } catch (err) {
      next(err);
    }
  }

  static async refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
      const result = await AuthService.refresh(refreshToken);

      setAuthCookies(res, result.accessToken, result.refreshToken);

      return sendSuccess(
        res,
        {
          user: result.user,
          accessToken: result.accessToken,
        },
        'Token refreshed'
      );
    } catch (err) {
      clearAuthCookies(res);
      next(err);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction) {
    try {
      let userId = req.user?.userId;

      if (!userId) {
        const authHeader = req.headers.authorization;
        const accessToken =
          authHeader && authHeader.startsWith('Bearer ')
            ? authHeader.split(' ')[1]
            : req.cookies?.accessToken;
        if (accessToken) {
          try {
            userId = verifyAccessToken(accessToken).userId;
          } catch {
            // Fall through to refresh cookie
          }
        }
      }

      if (!userId && req.cookies?.refreshToken) {
        try {
          userId = verifyRefreshToken(req.cookies.refreshToken).userId;
        } catch {
          // Ignore expired/invalid refresh cookie
        }
      }

      await AuthService.logout(userId);
      clearAuthCookies(res);
      return sendSuccess(res, null, 'Logged out successfully');
    } catch (err) {
      next(err);
    }
  }

  static async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { email } = req.body;
      const result = await AuthService.forgotPassword(email);
      return sendSuccess(
        res,
        result,
        'If an account matches that email, a password reset token has been generated.'
      );
    } catch (err) {
      next(err);
    }
  }

  static async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { token, password } = req.body;
      const user = await AuthService.resetPassword(token, password);

      await logAudit({
        req,
        actorId: String(user._id),
        actorName: String(user.name),
        actorEmail: String(user.email),
        action: 'AUTH',
        entityType: 'User',
        entityId: String(user._id),
        description: `Password reset completed for ${user.email}`,
      });

      return sendSuccess(res, { user }, 'Password has been reset successfully. You may now log in.');
    } catch (err) {
      next(err);
    }
  }

  static async getMe(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await AuthService.getProfile(req.user!.userId);
      return sendSuccess(res, { user }, 'Current user profile');
    } catch (err) {
      next(err);
    }
  }

  static async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await AuthService.updateProfile(req.user!.userId, req.body);

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'User',
        entityId: req.user!.userId,
        description: `Updated own profile (${user.email})`,
      });

      return sendSuccess(res, { user }, 'Profile updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { currentPassword, newPassword } = req.body;
      await AuthService.changePassword(req.user!.userId, currentPassword, newPassword);

      await logAudit({
        req,
        action: 'AUTH',
        entityType: 'User',
        entityId: req.user!.userId,
        description: `Changed account password (${req.user!.email})`,
      });

      return sendSuccess(res, null, 'Password updated successfully');
    } catch (err) {
      next(err);
    }
  }
}
