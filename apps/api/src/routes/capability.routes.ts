import { Router } from 'express';
import { capabilityController } from '../controllers/capability.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

export const capabilityRouter = Router();

capabilityRouter.use(requireAuth);

capabilityRouter.get('/capabilities/overview', capabilityController.overview);
capabilityRouter.get('/capabilities/alert-summary', capabilityController.alertSummary);
capabilityRouter.post('/capabilities/insights', capabilityController.createInsight);
capabilityRouter.patch('/capabilities/insights/:id', capabilityController.updateInsight);
capabilityRouter.delete('/capabilities/insights/:id', capabilityController.deleteInsight);
capabilityRouter.post('/capabilities/export-blueprint', capabilityController.exportBlueprint);
