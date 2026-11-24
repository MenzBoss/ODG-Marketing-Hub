import { Router } from 'express';
import { FollowUpController } from '../controllers/followup.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';
import { validateRequest } from '../middlewares/validate';
import { createFollowUpSchema, completeFollowUpSchema } from '../validators/lead.validator';

const router = Router();

router.use(authenticate);

router.get('/', FollowUpController.listFollowUps);
router.post(
  '/',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: createFollowUpSchema }),
  FollowUpController.createFollowUp
);
router.patch(
  '/:id/status',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: completeFollowUpSchema }),
  FollowUpController.updateStatus
);

export default router;
