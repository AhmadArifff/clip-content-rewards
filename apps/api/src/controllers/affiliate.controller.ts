import fs from 'node:fs';
import type { NextFunction, Request, Response } from 'express';
import {
  AffiliateAssetRoleSchema,
  AutofillAffiliateProductInputSchema,
  CreateAffiliateProductInputSchema,
  CreateAffiliateVideoProjectInputSchema,
  CreateUgcTalentInputSchema,
  GenerateAffiliateSprintInputSchema,
  PreviewVoiceCloneInputSchema,
  RenderAffiliateProjectInputSchema,
  UpdateAffiliateProductInputSchema,
  UpdateAffiliateVideoProjectInputSchema,
  UpdateClipScheduleInputSchema,
  UpdateUgcTalentInputSchema
} from '@clip/shared';
import { z } from 'zod';
import { affiliateAutofillService } from '../services/affiliate-autofill-sanitizer.service.js';
import { affiliateStudioService } from '../services/affiliate-studio.service.js';
import { affiliateVaultService } from '../services/affiliate-vault.service.js';
import { affiliateVoiceCloneService } from '../services/affiliate-voice-clone.service.js';
import { sendServiceResult } from '../utils/http.js';

const UgcSlotSchema = z.enum(['face_image', 'body_image', 'reference_clip', 'voice_sample']);

function streamSafeLocalFile(
  req: Request,
  res: Response,
  file: { absPath: string; mimeType: string; sizeBytes: number }
) {
  const { absPath, mimeType, sizeBytes } = file;
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Accept-Ranges', 'bytes');

  const range = req.headers.range;
  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (match) {
      const start = Math.min(Number(match[1]), Math.max(0, sizeBytes - 1));
      const end = match[2] ? Math.min(Number(match[2]), sizeBytes - 1) : sizeBytes - 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${sizeBytes}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(absPath, { start, end }).pipe(res);
      return;
    }
  }

  res.status(200);
  res.setHeader('Content-Length', String(sizeBytes));
  fs.createReadStream(absPath).pipe(res);
}

export const affiliateController = {
  async listProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateVaultService.listProducts(req.user!.sub, {
        marketplace: typeof req.query.marketplace === 'string' ? req.query.marketplace : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined
      });
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async getProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateVaultService.getProduct(req.user!.sub, String(req.params.id));
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async createProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = CreateAffiliateProductInputSchema.parse(req.body ?? {});
      const result = await affiliateVaultService.createProduct(req.user!.sub, parsed);
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async autofillProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = AutofillAffiliateProductInputSchema.parse(req.body ?? {});
      const result = await affiliateAutofillService.extractAutofillFromRawCatalog(req.user!.sub, parsed);
      sendServiceResult(res, result, 200);
    } catch (err) {
      next(err);
    }
  },

  async updateProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = UpdateAffiliateProductInputSchema.parse(req.body ?? {});
      const result = await affiliateVaultService.updateProduct(req.user!.sub, String(req.params.id), parsed);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async parseProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const useAi = req.body?.useAi === true || req.query.useAi === 'true';
      const result = await affiliateVaultService.parseProduct(req.user!.sub, String(req.params.id), useAi);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async uploadProductAsset(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file) {
        sendServiceResult(res, {
          ok: false,
          code: 'FILE_REQUIRED',
          message: 'Silakan pilih berkas foto atau video produk untuk diunggah.',
          statusCode: 400
        });
        return;
      }
      const role = AffiliateAssetRoleSchema.parse(req.body?.role ?? 'product_photo');
      const result = await affiliateVaultService.uploadProductAsset({
        userId: req.user!.sub,
        productId: String(req.params.id),
        role,
        tempFilePath: req.file.path,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype
      });
      sendServiceResult(res, result, 201);
    } catch (err) {
      if (req.file?.path) fs.rmSync(req.file.path, { force: true });
      next(err);
    }
  },

  async removeProductAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateVaultService.removeProductAsset(
        req.user!.sub,
        String(req.params.id),
        String(req.params.assetId)
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async serveProductAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const resolved = await affiliateVaultService.resolveProductAssetFile(
        req.user!.sub,
        String(req.params.id),
        String(req.params.assetId)
      );
      if (!resolved.ok) {
        sendServiceResult(res, resolved);
        return;
      }
      streamSafeLocalFile(req, res, resolved.data);
    } catch (err) {
      next(err);
    }
  },

  async deleteProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateVaultService.deleteProduct(req.user!.sub, String(req.params.id));
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  // UGC Talent Vault
  async listUgcTalents(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateVaultService.listUgcTalents(req.user!.sub);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async createUgcTalent(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = CreateUgcTalentInputSchema.parse(req.body ?? {});
      const result = await affiliateVaultService.createUgcTalent(req.user!.sub, parsed);
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async updateUgcTalent(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = UpdateUgcTalentInputSchema.parse(req.body ?? {});
      const result = await affiliateVaultService.updateUgcTalent(req.user!.sub, String(req.params.id), parsed);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async uploadUgcAsset(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file) {
        sendServiceResult(res, {
          ok: false,
          code: 'FILE_REQUIRED',
          message: 'Silakan pilih foto, klip video, atau sampel suara UGC terlebih dahulu.',
          statusCode: 400
        });
        return;
      }
      const slot = UgcSlotSchema.parse(req.body?.slot ?? 'face_image');
      const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
      const result = await affiliateVaultService.uploadUgcAsset({
        userId: req.user!.sub,
        talentId: String(req.params.id),
        slot,
        tempFilePath: req.file.path,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        label
      });
      sendServiceResult(res, result, 201);
    } catch (err) {
      if (req.file?.path) fs.rmSync(req.file.path, { force: true });
      next(err);
    }
  },

  async removeUgcAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const slot = UgcSlotSchema.parse(req.params.slot);
      const clipId = typeof req.query.clipId === 'string' ? req.query.clipId : undefined;
      const result = await affiliateVaultService.removeUgcAsset(
        req.user!.sub,
        String(req.params.id),
        slot,
        clipId
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async serveUgcAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const slot = UgcSlotSchema.parse(req.params.slot);
      const clipId = typeof req.query.clipId === 'string' ? req.query.clipId : undefined;
      const resolved = await affiliateVaultService.resolveUgcAssetFile(
        req.user!.sub,
        String(req.params.id),
        slot,
        clipId
      );
      if (!resolved.ok) {
        sendServiceResult(res, resolved);
        return;
      }
      streamSafeLocalFile(req, res, resolved.data);
    } catch (err) {
      next(err);
    }
  },

  async deleteUgcTalent(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateVaultService.deleteUgcTalent(req.user!.sub, String(req.params.id));
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  // M30A: Affiliate Voice Cloning (VoxCPM2 & Audio8)
  async getVoiceCloneRuntimeStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateVoiceCloneService.getRuntimeStatus(req.user!.sub);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async transcribeTalentVoiceSample(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateVoiceCloneService.transcribeTalentVoiceSample(
        req.user!.sub,
        String(req.params.id)
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async previewTalentVoiceClone(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = PreviewVoiceCloneInputSchema.parse(req.body ?? {});
      const result = await affiliateVoiceCloneService.previewTalentVoiceClone(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async serveTalentVoicePreview(req: Request, res: Response, next: NextFunction) {
    try {
      const resolved = await affiliateVoiceCloneService.resolveTalentVoicePreviewFile(
        req.user!.sub,
        String(req.params.id)
      );
      if (!resolved.ok) {
        sendServiceResult(res, resolved);
        return;
      }
      streamSafeLocalFile(req, res, resolved.data);
    } catch (err) {
      next(err);
    }
  },

  // =========================================================================
  // M26D: AFFILIATE VIDEO GENERATOR 3-TIER & 7-DAY SPRINT
  // =========================================================================
  async listProjects(req: Request, res: Response, next: NextFunction) {
    try {
      const productId = typeof req.query.productId === 'string' && req.query.productId ? req.query.productId : undefined;
      const result = await affiliateStudioService.listProjects(req.user!.sub, { productId });
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async getProject(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateStudioService.getProject(req.user!.sub, String(req.params.id));
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async createProject(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = CreateAffiliateVideoProjectInputSchema.parse(req.body ?? {});
      const result = await affiliateStudioService.createProject(req.user!.sub, parsed);
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async generateSprint(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = GenerateAffiliateSprintInputSchema.parse(req.body ?? {});
      const result = await affiliateStudioService.generateSprint7Days(req.user!.sub, parsed);
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async updateProject(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = UpdateAffiliateVideoProjectInputSchema.parse(req.body ?? {});
      const result = await affiliateStudioService.updateProject(req.user!.sub, String(req.params.id), parsed);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async updateProjectSchedule(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = UpdateClipScheduleInputSchema.parse(req.body ?? {});
      const result = await affiliateStudioService.updateProjectSchedule(req.user!.sub, String(req.params.id), parsed);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async renderProject(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = RenderAffiliateProjectInputSchema.parse(req.body ?? {});
      const result = await affiliateStudioService.enqueueProjectRender(req.user!.sub, String(req.params.id), parsed);
      sendServiceResult(res, result, 202);
    } catch (err) {
      next(err);
    }
  },

  async renderBulkProductSprint(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = RenderAffiliateProjectInputSchema.parse(req.body ?? {});
      const result = await affiliateStudioService.enqueueBulkRenderForProduct(
        req.user!.sub,
        String(req.params.productId),
        parsed.allowComplianceOverride
      );
      sendServiceResult(res, result, 202);
    } catch (err) {
      next(err);
    }
  },

  async serveProjectVideo(req: Request, res: Response, next: NextFunction) {
    try {
      const resolved = await affiliateStudioService.resolveProjectMediaFile(
        req.user!.sub,
        String(req.params.id),
        'video'
      );
      if (!resolved.ok) {
        sendServiceResult(res, resolved);
        return;
      }
      if (req.query.download === '1' || req.query.download === 'true') {
        res.setHeader('Content-Disposition', `attachment; filename="${resolved.data.downloadFilename}"`);
      }
      streamSafeLocalFile(req, res, resolved.data);
    } catch (err) {
      next(err);
    }
  },

  async serveProjectCover(req: Request, res: Response, next: NextFunction) {
    try {
      const resolved = await affiliateStudioService.resolveProjectMediaFile(
        req.user!.sub,
        String(req.params.id),
        'cover'
      );
      if (!resolved.ok) {
        sendServiceResult(res, resolved);
        return;
      }
      streamSafeLocalFile(req, res, resolved.data);
    } catch (err) {
      next(err);
    }
  },

  async deleteProject(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await affiliateStudioService.deleteProject(req.user!.sub, String(req.params.id));
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  }
};
