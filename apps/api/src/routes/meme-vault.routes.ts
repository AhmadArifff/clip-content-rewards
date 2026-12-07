import fs from 'node:fs';
import { Router } from 'express';
import multer from 'multer';
import { resolveSafeStoragePath } from '../config/storage.js';
import { memeVaultController } from '../controllers/meme-vault.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

const uploadTempDir = resolveSafeStoragePath('temp');
fs.mkdirSync(uploadTempDir, { recursive: true });

const memeUpload = multer({
  dest: uploadTempDir,
  limits: {
    fileSize: 25 * 1024 * 1024
  }
});

export const memeVaultRouter = Router();

memeVaultRouter.get('/meme-vault', requireAuth, memeVaultController.list);
memeVaultRouter.post('/meme-vault/upload', requireAuth, memeUpload.single('file'), memeVaultController.upload);
memeVaultRouter.get('/meme-vault/:id/stream', requireAuth, memeVaultController.stream);
memeVaultRouter.delete('/meme-vault/:id', requireAuth, memeVaultController.remove);
