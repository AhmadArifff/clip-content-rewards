import { Router } from 'express';
import { sfxController } from '../controllers/sfx.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

export const sfxRouter = Router();

sfxRouter.get('/sfx/catalog', requireAuth, sfxController.getCatalog);
sfxRouter.get('/sfx/preview/:presetId', requireAuth, sfxController.previewPreset);
