import { Request, Response, NextFunction } from 'express';
import { UserService } from '../services/user.service';
import { sendSuccess } from '../utils/apiResponse';
import { logAudit } from '../services/audit.service';

export class UserController {
  static async listUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const { users, meta } = await UserService.listUsers(req.query as any);
      return sendSuccess(res, users, 'Users retrieved', 200, meta);
    } catch (err) {
      next(err);
    }
  }

  static async createUser(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await UserService.createUser(req.body);

      await logAudit({
        req,
        action: 'CREATE',
        entityType: 'User',
        entityId: user._id.toString(),
        description: `Created user ${user.name} (${user.email}) with role '${user.role}'`,
        changes: { after: { name: user.name, email: user.email, role: user.role } },
      });

      return sendSuccess(res, user, 'User created successfully', 201);
    } catch (err) {
      next(err);
    }
  }

  static async updateUser(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await UserService.updateUser(
        req.params.id as string,
        req.body,
        req.user?.userId
      );

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'User',
        entityId: String(user._id),
        description: `Updated user ${user.name} (${user.email})`,
      });

      return sendSuccess(res, user, 'User updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async toggleStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { isActive } = req.body;
      const user = await UserService.toggleStatus(
        req.params.id as string,
        isActive,
        req.user!.userId
      );

      await logAudit({
        req,
        action: 'UPDATE',
        entityType: 'User',
        entityId: user._id.toString(),
        description: `${isActive ? 'Activated' : 'Deactivated'} user ${user.name} (${user.email})`,
      });

      return sendSuccess(
        res,
        user,
        `User ${isActive ? 'activated' : 'deactivated'} successfully`
      );
    } catch (err) {
      next(err);
    }
  }

  static async deleteUser(req: Request, res: Response, next: NextFunction) {
    try {
      const { deletedUser, wasPending } = await UserService.deleteUser(
        req.params.id as string,
        req.user!.userId
      );

      await logAudit({
        req,
        action: 'DELETE',
        entityType: 'User',
        entityId: String(deletedUser._id),
        description: wasPending
          ? `Rejected and deleted pending signup ${deletedUser.name} (${deletedUser.email})`
          : `Permanently deleted user ${deletedUser.name} (${deletedUser.email})`,
      });

      return sendSuccess(
        res,
        deletedUser,
        wasPending
          ? 'Pending signup rejected and deleted.'
          : 'User account deleted safely.'
      );
    } catch (err) {
      next(err);
    }
  }
}
