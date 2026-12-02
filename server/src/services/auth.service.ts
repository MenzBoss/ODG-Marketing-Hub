import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { prisma } from '../config/db';
import { UserRole } from '../constants/defaults';
import { serializeUser } from '../utils/prisma';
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
    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      throw new AppError(
        'An account with this email already exists. Please sign in instead.',
        409
      );
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await prisma.user.create({
      data: {
        name: data.name.trim(),
        email: normalizedEmail,
        phone: data.phone?.trim() || null,
        passwordHash,
        role: 'officer',
        isActive: false,
        approvalStatus: 'pending',
      },
    });

    await NotificationService.notifyNewUserRegistered({
      _id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    return {
      user: serializeUser(user),
      pendingApproval: true,
    };
  }

  static async login(email: string, password: string) {
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (!user) {
      throw new AppError('Invalid email or password.', 401);
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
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
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        refreshTokenHash: hashRefreshToken(refreshToken),
        lastLoginAt: new Date(),
      },
    });

    return {
      user: serializeUser(updated),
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

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
    });
    if (!user || !user.isActive || !user.refreshTokenHash) {
      throw new AppError('Session expired. Please log in again.', 401);
    }

    const isValidToken = verifyRefreshTokenHash(refreshToken, user.refreshTokenHash);
    if (!isValidToken) {
      throw new AppError('Invalid refresh session.', 401);
    }

    const payload: JwtPayload = {
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
    };

    const newAccessToken = signAccessToken(payload);
    const newRefreshToken = signRefreshToken(payload);

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash: hashRefreshToken(newRefreshToken) },
    });

    return {
      user: serializeUser(updated),
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  static async logout(userId?: string) {
    if (userId) {
      await prisma.user
        .update({
          where: { id: userId },
          data: { refreshTokenHash: null },
        })
        .catch(() => {});
    }
  }

  static async forgotPassword(email: string) {
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (!user || !user.isActive) {
      return { resetTokenPreview: null };
    }

    const rawToken = crypto.randomBytes(20).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: hashedToken,
        resetPasswordExpires: new Date(Date.now() + 30 * 60 * 1000),
      },
    });

    return {
      resetTokenPreview: env.NODE_ENV === 'production' ? null : rawToken,
    };
  }

  static async resetPassword(rawToken: string, newPassword: string) {
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

    const user = await prisma.user.findFirst({
      where: {
        resetPasswordToken: hashedToken,
        resetPasswordExpires: { gt: new Date() },
        isActive: true,
      },
    });

    if (!user) {
      throw new AppError('Password reset token is invalid or has expired.', 400);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(newPassword, 12),
        resetPasswordToken: null,
        resetPasswordExpires: null,
        refreshTokenHash: null,
      },
    });

    return serializeUser(updated);
  }

  static async getProfile(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('User not found.', 404);
    }
    return serializeUser(user);
  }

  static async updateProfile(
    userId: string,
    data: { name?: string; phone?: string; avatarUrl?: string }
  ) {
    const existing = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!existing) {
      throw new AppError('User not found.', 404);
    }
    const updateData: Record<string, any> = {};
    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.phone !== undefined) updateData.phone = data.phone.trim() || null;
    if (data.avatarUrl !== undefined) updateData.avatarUrl = data.avatarUrl || null;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });
    return serializeUser(updated);
  }

  static async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('User not found.', 404);
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Your current password is incorrect.', 400);
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await bcrypt.hash(newPassword, 12),
        refreshTokenHash: null,
      },
    });
  }
}
