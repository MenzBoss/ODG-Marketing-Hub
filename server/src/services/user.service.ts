import bcrypt from 'bcryptjs';
import mongoose, { FilterQuery } from 'mongoose';
import { User, IUser, UserRole } from '../models/User';
import { Lead } from '../models/Lead';
import { Campaign } from '../models/Campaign';
import { FollowUp } from '../models/FollowUp';
import { PlannerItem } from '../models/PlannerItem';
import { Target } from '../models/Target';
import { Notification } from '../models/Notification';
import { AppError } from '../utils/AppError';
import { escapeRegex } from '../utils/regex';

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

    const filter: FilterQuery<IUser> = {};

    if (query.role) {
      filter.role = query.role;
    }

    if (query.approvalStatus === 'pending') {
      filter.approvalStatus = 'pending';
    } else if (query.approvalStatus === 'approved') {
      filter.approvalStatus = { $ne: 'pending' };
    }

    if (query.isActive !== undefined && query.isActive !== '') {
      filter.isActive = query.isActive === 'true';
    }

    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }

    const [users, total] = await Promise.all([
      User.find(filter).sort({ approvalStatus: -1, createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);

    return {
      users,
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
    const existing = await User.findOne({ email: input.email.toLowerCase().trim() });
    if (existing) {
      throw new AppError('A user with this email already exists.', 409);
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await User.create({
      name: input.name,
      email: input.email.toLowerCase().trim(),
      phone: input.phone,
      passwordHash,
      role: input.role,
      isActive: input.isActive ?? true,
    });

    return user;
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
    const user = await User.findById(id).select('+passwordHash +refreshTokenHash');
    if (!user) {
      throw new AppError('User not found.', 404);
    }

    if (actorUserId && String(user._id) === String(actorUserId)) {
      if (input.isActive === false) {
        throw new AppError('You cannot deactivate your own active administrator account.', 400);
      }
      if (input.role && input.role !== 'admin' && user.role === 'admin') {
        throw new AppError('You cannot remove your own administrator role.', 400);
      }
    }

    if (input.email && input.email.toLowerCase().trim() !== user.email) {
      const duplicate = await User.findOne({ email: input.email.toLowerCase().trim() });
      if (duplicate) {
        throw new AppError('Another user already uses that email.', 409);
      }
      user.email = input.email.toLowerCase().trim();
    }

    const wasPending = user.approvalStatus === 'pending';

    if (input.name !== undefined) user.name = input.name;
    if (input.phone !== undefined) user.phone = input.phone;
    if (input.role !== undefined) user.role = input.role;
    if (input.isActive !== undefined) {
      user.isActive = input.isActive;
      if (input.isActive) {
        user.approvalStatus = 'approved';
      } else {
        user.refreshTokenHash = null;
      }
    }
    if (input.password) {
      user.passwordHash = await bcrypt.hash(input.password, 12);
      user.refreshTokenHash = null;
    }

    await user.save();

    if (wasPending && user.isActive) {
      await Notification.create({
        recipient: user._id,
        type: 'system',
        title: 'Account approved',
        message: 'Your administrator has approved your account. Welcome to ODG Marketing Hub!',
        link: '/',
        isRead: false,
      });
    }

    return user.toJSON();
  }

  static async toggleStatus(id: string, isActive: boolean, actorUserId: string) {
    if (String(id).toLowerCase() === String(actorUserId).toLowerCase() && !isActive) {
      throw new AppError('You cannot deactivate your own active administrator account.', 400);
    }

    const existing = await User.findById(id).select('approvalStatus').lean();
    if (!existing) {
      throw new AppError('User not found.', 404);
    }

    const user = await User.findByIdAndUpdate(
      id,
      {
        $set: {
          isActive,
          ...(isActive ? { approvalStatus: 'approved' } : { refreshTokenHash: null }),
        },
      },
      { new: true }
    );

    if (!user) {
      throw new AppError('User not found.', 404);
    }

    if (existing.approvalStatus === 'pending' && isActive) {
      await Notification.create({
        recipient: user._id,
        type: 'system',
        title: 'Account approved',
        message: 'Your administrator has approved your account. Welcome to ODG Marketing Hub!',
        link: '/',
        isRead: false,
      });
    }

    return user;
  }

  static async deleteUser(id: string, actorUserId: string) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError('Invalid user ID.', 400);
    }

    const user = await User.findById(id);
    if (!user) {
      throw new AppError('User not found.', 404);
    }

    if (String(user._id) === String(actorUserId)) {
      throw new AppError('You cannot delete your own administrator account.', 400);
    }

    if (user.role === 'admin' && user.isActive) {
      const otherAdmins = await User.countDocuments({
        role: 'admin',
        isActive: true,
        _id: { $ne: user._id },
      });
      if (otherAdmins === 0) {
        throw new AppError('Cannot delete the last active administrator account.', 400);
      }
    }

    const wasPending = user.approvalStatus === 'pending';
    const userObjectId = user._id;
    const actorObjectId = new mongoose.Types.ObjectId(actorUserId);

    // Safely preserve company records while removing orphaned references & personal notifications
    await Promise.all([
      Lead.updateMany({ assignedTo: userObjectId }, { $set: { assignedTo: null } }),
      Campaign.updateMany({ owner: userObjectId }, { $set: { owner: null } }),
      FollowUp.updateMany(
        { assignedTo: userObjectId, status: 'pending' },
        { $set: { assignedTo: actorObjectId } }
      ),
      PlannerItem.updateMany({ assignedTo: userObjectId }, { $set: { assignedTo: null } }),
      Target.deleteMany({ scope: 'officer', officer: userObjectId }),
      Notification.deleteMany({
        $or: [
          { recipient: userObjectId },
          { message: new RegExp(escapeRegex(user.email), 'i') },
        ],
      }),
    ]);

    const snapshot = user.toJSON();
    await user.deleteOne();

    return { deletedUser: snapshot, wasPending };
  }
}
