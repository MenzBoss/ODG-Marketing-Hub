import { Router } from 'express';
import { KpiController } from '../controllers/kpi.controller';
import { authenticate } from '../middlewares/auth';

const router = Router();

router.use(authenticate);

router.get('/executive', KpiController.getExecutiveDashboard);
router.get('/officer', KpiController.getOfficerDashboard);

export default router;
