import { Router } from 'express';
import multer from 'multer';
import { performanceController } from '../controllers/performance.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }
});

export const performanceRouter = Router();

performanceRouter.use(requireAuth);
performanceRouter.get('/clips/:clipId/performance', performanceController.listClipLogs);
performanceRouter.post(
  '/clips/:clipId/performance/extract-screenshot',
  memoryUpload.single('screenshot'),
  performanceController.extractScreenshot
);
performanceRouter.post('/clips/:clipId/performance', performanceController.saveClipPerformance);
performanceRouter.post('/clips/:clipId/originality-audit', performanceController.auditOriginality);
performanceRouter.get('/campaigns/:campaignId/learning-playbook', performanceController.getCampaignMemory);
performanceRouter.post(
  '/campaigns/:campaignId/performance/import-csv',
  memoryUpload.single('file'),
  performanceController.importCsv
);
