import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { UserRole } from '../constants/defaults';
import { isValidId, serializeUser } from '../utils/prisma';
import { AppError } from '../utils/AppError';

export interface ListUsersQuery {
  search?: string;
  role?: UserRole;
  isActive?: string;
  approvalStatus?: string;
  page?: string | number;
  limit?: string | number;
}

export class UserService {
  static async listUsers(query: ListUsersQuery) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};

    if (query.role) {
      where.role = query.role;
    }

    if (query.approvalStatus === 'pending') {
      where.approvalStatus = 'pending';
    } else if (query.approvalStatus === 'approved') {
      where.approvalStatus = { not: 'pending' };
    }

    if (query.isActive !== undefined && query.isActive !== '') {
      where.isActive = query.isActive === 'true';
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: [{ approvalStatus: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    return {
      users: users.map(serializeUser),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  static async createUser(input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    role: UserRole;
    isActive?: boolean;
  }) {
    const normalizedEmail = input.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      throw new AppError('A user with this email already exists.', 409);
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await prisma.user.create({
      data: {
        name: input.name.trim(),
        email: normalizedEmail,
        phone: input.phone?.trim() || null,
        passwordHash,
        role: input.role,
        isActive: input.isActive ?? true,
        approvalStatus: 'approved',
      },
    });

    return serializeUser(user);
  }

  static async updateUser(
    id: string,
    input: {
      name?: string;
      email?: string;
      phone?: string;
      role?: UserRole;
      isActive?: boolean;
      password?: string;
    },
    actorUserId?: string
  ) {
    if (!isValidId(id)) {
      throw new AppError('Invalid user ID.', 400);
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new AppError('User not found.', 404);
    }

    if (actorUserId && user.id === actorUserId) {
      if (input.isActive === false) {
        throw new AppError('You cannot deactivate your own active administrator account.', 400);
      }
      if (input.role && input.role !== 'admin' && user.role === 'admin') {
        throw new AppError('You cannot remove your own administrator role.', 400);
      }
    }

    const updateData: Prisma.UserUpdateInput = {};

    if (input.email && input.email.toLowerCase().trim() !== user.email) {
      const normalizedEmail = input.email.toLowerCase().trim();
      const duplicate = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError('Another user already uses that email.', 409);
      }
      updateData.email = normalizedEmail;
    }

    const wasPending = user.approvalStatus === 'pending';

    if (input.name !== undefined) updateData.name = input.name.trim();
    if (input.phone !== undefined) updateData.phone = input.phone.trim() || null;
    if (input.role !== undefined) updateData.role = input.role;
    if (input.isActive !== undefined) {
      updateData.isActive = input.isActive;
      if (input.isActive) {
        updateData.approvalStatus = 'approved';
      } else {
        updateData.refreshTokenHash = null;
      }
    }
    if (input.password) {
      updateData.passwordHash = await bcrypt.hash(input.password, 12);
      updateData.refreshTokenHash = null;
    }

    const updated = await prisma.user.update({
      where: { id },
      data: updateData,
    });

    if (wasPending && updated.isActive) {
      await prisma.notification.create({
        data: {
          recipientId: updated.id,
          type: 'system',
          title: 'Account approved',
          message: 'Your administrator has approved your account. Welcome to ODG Marketing Hub!',
          link: '/',
          isRead: false,
        },
      });
    }

    return serializeUser(updated);
  }

  static async toggleStatus(id: string, isActive: boolean, actorUserId: string) {
    if (!isValidId(id)) {
      throw new AppError('Invalid user ID.', 400);
    }

    if (id.toLowerCase() === String(actorUserId).toLowerCase() && !isActive) {
      throw new AppError('You cannot deactivate your own active administrator account.', 400);
    }

    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true, approvalStatus: true },
    });
    if (!existing) {
      throw new AppError('User not found.', 404);
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        isActive,
        ...(isActive ? { approvalStatus: 'approved' } : { refreshTokenHash: null }),
      },
    });

    if (existing.approvalStatus === 'pending' && isActive) {
      await prisma.notification.create({
        data: {
          recipientId: updated.id,
          type: 'system',
          title: 'Account approved',
          message: 'Your administrator has approved your account. Welcome to ODG Marketing Hub!',
          link: '/',
          isRead: false,
        },
      });
    }

    return serializeUser(updated);
  }

  static async deleteUser(id: string, actorUserId: string) {
    if (!isValidId(id)) {
      throw new AppError('Invalid user ID.', 400);
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new AppError('User not found.', 404);
    }

    if (user.id === actorUserId) {
      throw new AppError('You cannot delete your own administrator account.', 400);
    }

    if (user.role === 'admin' && user.isActive) {
      const otherAdmins = await prisma.user.count({
        where: {
          role: 'admin',
          isActive: true,
          id: { not: user.id },
        },
      });
      if (otherAdmins === 0) {
        throw new AppError('Cannot delete the last active administrator account.', 400);
      }
    }

    const wasPending = user.approvalStatus === 'pending';

    // Safely preserve company records while removing orphaned references & personal notifications
    await prisma.$transaction([
      prisma.lead.updateMany({ where: { assignedToId: user.id }, data: { assignedToId: null } }),
      prisma.campaign.updateMany({ where: { ownerId: user.id }, data: { ownerId: null } }),
      prisma.followUp.updateMany({
        where: { assignedToId: user.id, status: 'pending' },
        data: { assignedToId: actorUserId },
      }),
      prisma.plannerItem.updateMany({
        where: { assignedToId: user.id },
        data: { assignedToId: null },
      }),
      prisma.target.deleteMany({ where: { scope: 'officer', officerId: user.id } }),
      prisma.notification.deleteMany({
        where: {
          OR: [
            { recipientId: user.id },
            { message: { contains: user.email, mode: 'insensitive' } },
          ],
        },
      }),
      prisma.user.delete({ where: { id: user.id } }),
    ]);

    return { deletedUser: serializeUser(user), wasPending };
  }
}
