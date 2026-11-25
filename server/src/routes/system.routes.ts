import { Router } from 'express';
import { SystemController } from '../controllers/system.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';
import { validateRequest } from '../middlewares/validate';
import { updateSettingsSchema } from '../validators/system.validator';

const router = Router();

router.get('/settings', authenticate, SystemController.getSettings);
router.put(
  '/settings',
  authenticate,
  authorizeRoles('admin', 'manager'),
  validateRequest({ body: updateSettingsSchema }),
  SystemController.updateSettings
);

router.get('/notifications', authenticate, SystemController.getNotifications);
router.patch('/notifications/read-all', authenticate, SystemController.markAllNotificationsRead);
router.patch('/notifications/:id/read', authenticate, SystemController.markNotificationRead);
router.delete('/notifications/clear-read', authenticate, SystemController.clearReadNotifications);
router.delete('/notifications/:id', authenticate, SystemController.deleteNotification);

router.get(
  '/audit-logs',
  authenticate,
  authorizeRoles('admin'),
  SystemController.getAuditLogs
);

export default router;
