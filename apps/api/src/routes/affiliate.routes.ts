import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { resolveSafeStoragePath } from '../config/storage.js';
import { affiliateController } from '../controllers/affiliate.controller.js';
import { requireAuth } from '../middlewares/auth.middleware.js';

// Simpan sementara di storage/temp agar upload video UGC/produk tidak membebani RAM 8 GB
const diskUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dir = resolveSafeStoragePath('temp');
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
      cb(null, `aff_up_${crypto.randomUUID()}${ext}`);
    }
  }),
  limits: { fileSize: 120 * 1024 * 1024 } // Maks 120 MB per berkas produk/klip UGC
});

export const affiliateRouter = Router();

affiliateRouter.use(requireAuth);

// Brankas Produk Affiliate
affiliateRouter.get('/products', affiliateController.listProducts);
affiliateRouter.post('/products', affiliateController.createProduct);
affiliateRouter.get('/products/:id', affiliateController.getProduct);
affiliateRouter.patch('/products/:id', affiliateController.updateProduct);
affiliateRouter.delete('/products/:id', affiliateController.deleteProduct);
affiliateRouter.post('/products/:id/parse', affiliateController.parseProduct);
affiliateRouter.post('/products/:id/assets', diskUpload.single('file'), affiliateController.uploadProductAsset);
affiliateRouter.delete('/products/:id/assets/:assetId', affiliateController.removeProductAsset);
affiliateRouter.get('/products/:id/assets/:assetId/file', affiliateController.serveProductAsset);

// Brankas Talent UGC (Wajah, Tubuh, Klip & Suara User)
affiliateRouter.get('/ugc-talents', affiliateController.listUgcTalents);
affiliateRouter.post('/ugc-talents', affiliateController.createUgcTalent);
affiliateRouter.patch('/ugc-talents/:id', affiliateController.updateUgcTalent);
affiliateRouter.delete('/ugc-talents/:id', affiliateController.deleteUgcTalent);
affiliateRouter.post('/ugc-talents/:id/assets', diskUpload.single('file'), affiliateController.uploadUgcAsset);
affiliateRouter.delete('/ugc-talents/:id/assets/:slot', affiliateController.removeUgcAsset);
affiliateRouter.get('/ugc-talents/:id/assets/:slot/file', affiliateController.serveUgcAsset);
