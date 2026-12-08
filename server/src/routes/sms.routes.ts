import { Router } from 'express';
import { SmsController } from '../controllers/sms.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';
import { validateRequest } from '../middlewares/validate';
import {
  createSmsTemplateSchema,
  deleteSmsHistoryByDateSchema,
  previewBulkSmsSchema,
  sendBulkSmsSchema,
  sendSingleSmsSchema,
  updateSmsTemplateSchema,
} from '../validators/sms.validator';

const router = Router();

router.use(authenticate);

router.get('/status', SmsController.getStatus);
router.get('/messages', SmsController.listMessages);
router.delete(
  '/messages',
  authorizeRoles('admin', 'manager'),
  validateRequest({ body: deleteSmsHistoryByDateSchema }),
  SmsController.deleteMessagesByDateRange
);

router.get('/templates', SmsController.listTemplates);
router.post(
  '/templates',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: createSmsTemplateSchema }),
  SmsController.createTemplate
);
router.patch(
  '/templates/:id',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: updateSmsTemplateSchema }),
  SmsController.updateTemplate
);
router.delete(
  '/templates/:id',
  authorizeRoles('admin', 'manager', 'officer'),
  SmsController.deleteTemplate
);

router.post(
  '/send',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: sendSingleSmsSchema }),
  SmsController.sendSingle
);

router.post(
  '/bulk/preview',
  authorizeRoles('admin', 'manager'),
  validateRequest({ body: previewBulkSmsSchema }),
  SmsController.previewBulk
);

router.post(
  '/bulk',
  authorizeRoles('admin', 'manager'),
  validateRequest({ body: sendBulkSmsSchema }),
  SmsController.sendBulk
);

export default router;
