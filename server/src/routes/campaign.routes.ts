import { Router } from 'express';
import { CampaignController } from '../controllers/campaign.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';
import { validateRequest } from '../middlewares/validate';
import {
  createCampaignSchema,
  updateCampaignSchema,
  createSpendSchema,
} from '../validators/campaign.validator';

const router = Router();

router.use(authenticate);

router.get('/', CampaignController.listCampaigns);
router.get('/:id', CampaignController.getCampaign);
router.post(
  '/',
  authorizeRoles('admin', 'manager'),
  validateRequest({ body: createCampaignSchema }),
  CampaignController.createCampaign
);
router.patch(
  '/:id',
  authorizeRoles('admin', 'manager'),
  validateRequest({ body: updateCampaignSchema }),
  CampaignController.updateCampaign
);
router.delete('/:id', authorizeRoles('admin', 'manager'), CampaignController.deleteCampaign);

// Officers, Managers, and Admins can log campaign spend
router.post(
  '/:id/spend',
  authorizeRoles('admin', 'manager', 'officer'),
  validateRequest({ body: createSpendSchema }),
  CampaignController.addSpend
);
router.delete(
  '/:id/spend/:spendId',
  authorizeRoles('admin', 'manager'),
  CampaignController.deleteSpend
);

export default router;
