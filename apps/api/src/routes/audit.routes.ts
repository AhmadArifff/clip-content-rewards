import { Router } from 'express';
import { auditController } from '../controllers/audit.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

export const auditRouter = Router();

auditRouter.use(requireAuth);

auditRouter.get('/overview', auditController.overview);
auditRouter.post('/evaluate', auditController.evaluate);
auditRouter.post('/:id/spawn-next-sprint', auditController.spawnNextSprint);
auditRouter.delete('/:id', auditController.remove);
