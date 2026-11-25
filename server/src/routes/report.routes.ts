import { Router } from 'express';
import { ReportController } from '../controllers/report.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';

const router = Router();

router.use(authenticate);

router.get('/presets', ReportController.listPresets);
router.post(
  '/presets',
  authorizeRoles('admin', 'manager', 'officer'),
  ReportController.savePreset
);
router.delete(
  '/presets/:presetId',
  authorizeRoles('admin', 'manager', 'officer'),
  ReportController.deletePreset
);

router.get('/:reportType/export', ReportController.exportReport);
router.post('/:reportType/export', ReportController.exportReport);
router.get('/:reportType', ReportController.getReport);

export default router;
