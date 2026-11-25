import { Router } from 'express';
import { UserController } from '../controllers/user.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';
import { validateRequest } from '../middlewares/validate';
import {
  createUserSchema,
  updateUserSchema,
  toggleUserStatusSchema,
} from '../validators/user.validator';

const router = Router();

router.use(authenticate);

// All authenticated roles can view officer list for lead assignment/filtering;
// only Admin can create/edit/deactivate users.
router.get('/', authorizeRoles('admin', 'manager', 'officer', 'viewer'), UserController.listUsers);
router.post(
  '/',
  authorizeRoles('admin'),
  validateRequest({ body: createUserSchema }),
  UserController.createUser
);
router.patch(
  '/:id',
  authorizeRoles('admin'),
  validateRequest({ body: updateUserSchema }),
  UserController.updateUser
);
router.patch(
  '/:id/status',
  authorizeRoles('admin'),
  validateRequest({ body: toggleUserStatusSchema }),
  UserController.toggleStatus
);
router.delete('/:id', authorizeRoles('admin'), UserController.deleteUser);

export default router;
