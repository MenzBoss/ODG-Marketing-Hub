import { Router, Request, Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import { openApiSpec } from '../config/swagger';
import authRoutes from './auth.routes';
import userRoutes from './user.routes';
import systemRoutes from './system.routes';
import channelRoutes from './channel.routes';
import campaignRoutes from './campaign.routes';
import leadRoutes from './lead.routes';
import followUpRoutes from './followup.routes';
import kpiRoutes from './kpi.routes';
import targetRoutes from './target.routes';
import reportRoutes from './report.routes';
import plannerRoutes from './planner.routes';
import smsRoutes from './sms.routes';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      service: 'ODG Marketing Hub API',
      version: 'v1',
      status: 'operational',
      timestamp: new Date().toISOString(),
    },
    message: 'API is healthy',
  });
});

router.get('/docs.json', (_req: Request, res: Response) => {
  res.json(openApiSpec);
});
router.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/channels', channelRoutes);
router.use('/campaigns', campaignRoutes);
router.use('/leads', leadRoutes);
router.use('/follow-ups', followUpRoutes);
router.use('/kpis', kpiRoutes);
router.use('/targets', targetRoutes);
router.use('/reports', reportRoutes);
router.use('/planner', plannerRoutes);
router.use('/sms', smsRoutes);
router.use('/', systemRoutes);

export default router;
