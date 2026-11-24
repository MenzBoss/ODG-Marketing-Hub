import { Router } from 'express';
import { TargetController } from '../controllers/target.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';
import { validateRequest } from '../middlewares/validate';
import { upsertTargetSchema } from '../validators/target.validator';

const router = Router();

router.use(authenticate);

router.get('/', TargetController.listTargets);
router.post(
  '/',
  authorizeRoles('admin', 'manager'),
  validateRequest({ body: upsertTargetSchema }),
  TargetController.upsertTarget
);
router.delete(
  '/:id',
  authorizeRoles('admin', 'manager'),
  TargetController.deleteTarget
);

export default router;
