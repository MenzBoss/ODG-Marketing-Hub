import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { User, IUser } from '../models/User';
import { AppError } from '../utils/AppError';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  JwtPayload,
} from '../utils/jwt';
import { NotificationService } from './notification.service';

function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function verifyRefreshTokenHash(token: string, storedHash: string): boolean {
  const incomingHash = hashRefreshToken(token);
  const incomingBuf = Buffer.from(incomingHash, 'utf8');
  const storedBuf = Buffer.from(storedHash, 'utf8');
  if (incomingBuf.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(incomingBuf, storedBuf);
}

export class AuthService {
  static async register(data: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }) {
    const normalizedEmail = data.email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      throw new AppError(
        'An account with this email already exists. Please sign in instead.',
        409
      );
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = new User({
      name: data.name.trim(),
      email: normalizedEmail,
      phone: data.phone?.trim() || undefined,
      passwordHash,
      role: 'officer',
      isActive: false,
      approvalStatus: 'pending',
    });

    await user.save();

    await NotificationService.notifyNewUserRegistered({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    return {
      user: user.toJSON(),
      pendingApproval: true,
    };
  }

  static async login(email: string, password: string) {
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select(
      '+passwordHash +refreshTokenHash'
    );

    if (!user) {
      throw new AppError('Invalid email or password.', 401);
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      throw new AppError('Invalid email or password.', 401);
    }

    if (user.approvalStatus === 'pending') {
      throw new AppError(
        'Your account is pending administrator approval. Please try signing in once an admin approves your access.',
        403
      );
    }

    if (!user.isActive) {
      throw new AppError('Your account has been deactivated. Please contact an administrator.', 403);
    }

    const payload: JwtPayload = {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    user.refreshTokenHash = hashRefreshToken(refreshToken);
    user.lastLoginAt = new Date();
    await user.save();

    return {
      user: user.toJSON(),
      accessToken,
      refreshToken,
    };
  }

  static async refresh(refreshToken: string) {
    if (!refreshToken) {
      throw new AppError('Refresh token missing.', 401);
    }

    let decoded: JwtPayload;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      throw new AppError('Invalid or expired refresh token.', 401);
    }

    const user = await User.findById(decoded.userId).select('+refreshTokenHash');
    if (!user || !user.isActive || !user.refreshTokenHash) {
      throw new AppError('Session expired. Please log in again.', 401);
    }

    const isValidToken = verifyRefreshTokenHash(refreshToken, user.refreshTokenHash);
    if (!isValidToken) {
      throw new AppError('Invalid refresh session.', 401);
    }

    const payload: JwtPayload = {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
    };

    const newAccessToken = signAccessToken(payload);
    const newRefreshToken = signRefreshToken(payload);

    user.refreshTokenHash = hashRefreshToken(newRefreshToken);
    await user.save();

    return {
      user: user.toJSON(),
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  static async logout(userId?: string) {
    if (userId) {
      await User.findByIdAndUpdate(userId, { refreshTokenHash: null });
    }
  }

  static async forgotPassword(email: string) {
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select(
      '+resetPasswordToken +resetPasswordExpires'
    );

    if (!user || !user.isActive) {
      // Return generic response to prevent account enumeration
      return { resetTokenPreview: null };
    }

    const rawToken = crypto.randomBytes(20).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.resetPasswordToken = hashedToken;
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000); // 30 mins
    await user.save();

    return {
      resetTokenPreview: env.NODE_ENV === 'production' ? null : rawToken,
    };
  }

  static async resetPassword(rawToken: string, newPassword: string) {
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpires: { $gt: new Date() },
      isActive: true,
    }).select('+passwordHash +resetPasswordToken +resetPasswordExpires');

    if (!user) {
      throw new AppError('Password reset token is invalid or has expired.', 400);
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    user.refreshTokenHash = null;
    await user.save();

    return user.toJSON();
  }

  static async getProfile(userId: string): Promise<IUser> {
    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('User not found.', 404);
    }
    return user;
  }

  static async updateProfile(
    userId: string,
    data: { name?: string; phone?: string; avatarUrl?: string }
  ) {
    const user = await User.findByIdAndUpdate(
      userId,
      { $set: data },
      { new: true, runValidators: true }
    );
    if (!user) {
      throw new AppError('User not found.', 404);
    }
    return user;
  }

  static async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user) {
      throw new AppError('User not found.', 404);
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      throw new AppError('Your current password is incorrect.', 400);
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.refreshTokenHash = null;
    await user.save();
  }
}
