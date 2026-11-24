import { Router } from 'express';
import { ChannelController } from '../controllers/channel.controller';
import { authenticate } from '../middlewares/auth';
import { authorizeRoles } from '../middlewares/rbac';
import { validateRequest } from '../middlewares/validate';
import { createChannelSchema, updateChannelSchema } from '../validators/campaign.validator';

const router = Router();

router.use(authenticate);

router.get('/', ChannelController.listChannels);
router.post(
  '/',
  authorizeRoles('admin', 'manager'),
  validateRequest({ body: createChannelSchema }),
  ChannelController.createChannel
);
router.patch(
  '/:id',
  authorizeRoles('admin', 'manager'),
  validateRequest({ body: updateChannelSchema }),
  ChannelController.updateChannel
);

export default router;
