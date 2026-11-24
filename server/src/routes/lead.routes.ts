import { Router } from 'express';
import { LeadController } from '../controllers/lead.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';
import { validateRequest } from '../middlewares/validate';
import {
  createLeadSchema,
  updateLeadSchema,
  changeLeadStageSchema,
  createActivitySchema,
} from '../validators/lead.validator';

const router = Router();

router.use(authenticate);

router.get('/check-duplicate', LeadController.checkDuplicates);
router.post(
  '/import/preview',
  authorizeRoles('admin', 'manager', 'officer'),
  LeadController.previewImport
);
router.post(
  '/import/commit',
  authorizeRoles('admin', 'manager', 'officer'),
  LeadController.commitImport
);
router.get('/trash', authorizeRoles('admin'), LeadController.listTrashLeads);
router.post('/:id/restore', authorizeRoles('admin'), LeadController.restoreLead);

router.get('/', LeadController.listLeads);
router.get('/:id', LeadController.getLead);

router.post(
  '/',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: createLeadSchema }),
  LeadController.createLead
);

router.patch(
  '/:id',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: updateLeadSchema }),
  LeadController.updateLead
);

router.patch(
  '/:id/stage',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: changeLeadStageSchema }),
  LeadController.changeStage
);

router.delete(
  '/:id',
  authorizeRoles('admin', 'manager'),
  LeadController.softDeleteLead
);

router.get('/:id/activities', LeadController.listActivities);
router.post(
  '/:id/activities',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: createActivitySchema }),
  LeadController.addActivity
);

export default router;
