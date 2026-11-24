import { Router } from 'express';
import { PlannerController } from '../controllers/planner.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';
import { validateRequest } from '../middlewares/validate';
import {
  createPlannerItemSchema,
  updatePlannerItemSchema,
  updatePlannerStatusSchema,
} from '../validators/planner.validator';

const router = Router();

router.use(authenticate);

router.get('/', PlannerController.list);

router.post(
  '/',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: createPlannerItemSchema }),
  PlannerController.create
);

router.patch(
  '/:id',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: updatePlannerItemSchema }),
  PlannerController.update
);

router.patch(
  '/:id/status',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: updatePlannerStatusSchema }),
  PlannerController.updateStatus
);

router.delete(
  '/:id',
  authorizeRoles('admin', 'manager', 'officer'),
  PlannerController.remove
);

export default router;
