import { Router } from 'express';
import multer from 'multer';
import { musicStudioController } from '../controllers/music-studio.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 150 * 1024 * 1024 } // Maks 150 MB untuk file lagu/video musik
});

export const musicStudioRouter = Router();

musicStudioRouter.use(requireAuth);

musicStudioRouter.get('/music-studio/device-readiness', musicStudioController.deviceReadiness);
musicStudioRouter.post('/music-studio/device-readiness/ai-advice', musicStudioController.deviceFeasibilityAi);

musicStudioRouter.get('/music-studio/projects', musicStudioController.listProjects);
musicStudioRouter.post('/music-studio/projects', musicStudioController.createProject);
musicStudioRouter.get('/music-studio/projects/:id', musicStudioController.getProject);
musicStudioRouter.patch('/music-studio/projects/:id', musicStudioController.updateProject);
musicStudioRouter.delete('/music-studio/projects/:id', musicStudioController.deleteProject);

musicStudioRouter.post(
  '/music-studio/projects/:id/audio',
  audioUpload.single('audio'),
  musicStudioController.uploadAudio
);
musicStudioRouter.post('/music-studio/projects/:id/analyze-audio', musicStudioController.analyzeAudio);
musicStudioRouter.post('/music-studio/projects/:id/generate-storyboard', musicStudioController.generateStoryboard);
musicStudioRouter.patch('/music-studio/projects/:id/storyboard', musicStudioController.saveStoryboard);

musicStudioRouter.post(
  '/music-studio/projects/:id/assets',
  audioUpload.single('asset'),
  musicStudioController.uploadAsset
);
musicStudioRouter.patch('/music-studio/projects/:id/assets/assign', musicStudioController.assignAsset);
musicStudioRouter.delete('/music-studio/projects/:id/assets/:assetId', musicStudioController.deleteAsset);
musicStudioRouter.get('/music-studio/projects/:id/assets/:assetId/file', musicStudioController.serveAsset);

musicStudioRouter.post('/music-studio/projects/:id/render', musicStudioController.renderProject);
musicStudioRouter.get('/music-studio/projects/:id/render-status', musicStudioController.renderStatus);
musicStudioRouter.get('/music-studio/projects/:id/preview-video', musicStudioController.previewVideo);
musicStudioRouter.get('/music-studio/projects/:id/preview-cover', musicStudioController.previewCover);

musicStudioRouter.post('/music-studio/comfyui/validate-workflow', musicStudioController.validateComfyWorkflow);
musicStudioRouter.post('/music-studio/projects/:id/ai-media/estimate', musicStudioController.estimateAiMedia);
musicStudioRouter.post('/music-studio/projects/:id/ai-media/generate', musicStudioController.generateAiMedia);

musicStudioRouter.post('/music-studio/projects/:id/voiceover/synthesize', musicStudioController.synthesizeVoiceover);
musicStudioRouter.post(
  '/music-studio/projects/:id/voiceover/upload',
  audioUpload.single('voiceover'),
  musicStudioController.uploadVoiceover
);
musicStudioRouter.patch('/music-studio/projects/:id/voiceover/toggle', musicStudioController.toggleVoiceover);
musicStudioRouter.get('/music-studio/projects/:id/voiceover/audio', musicStudioController.serveVoiceoverAudio);
