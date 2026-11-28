import type { NextFunction, Request, Response } from 'express';
import {
  PerformanceMetricInputSchema,
  PerformancePlatformSchema
} from '@clip/shared';
import { z } from 'zod';
import { performanceService } from '../services/performance.service.js';
import { sendServiceResult } from '../utils/http.js';

const CsvImportJsonBodySchema = z.object({
  csvText: z.string().min(5),
  platform: PerformancePlatformSchema.optional().default('youtube_shorts')
});

const ALLOWED_SCREENSHOT_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const performanceController = {
  async listClipLogs(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await performanceService.listClipPerformance(req.user!.sub, String(req.params.clipId));
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async extractScreenshot(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file) {
        sendServiceResult(res, {
          ok: false,
          code: 'SCREENSHOT_REQUIRED',
          message: 'Unggah gambar screenshot analytics (.png/.jpg/.webp) terlebih dahulu.',
          statusCode: 400
        });
        return;
      }
      if (!ALLOWED_SCREENSHOT_MIMES.has(req.file.mimetype)) {
        sendServiceResult(res, {
          ok: false,
          code: 'INVALID_SCREENSHOT_FORMAT',
          message: 'Format screenshot harus PNG, JPG, atau WEBP.',
          statusCode: 400
        });
        return;
      }

      const result = await performanceService.extractClipScreenshotPrefill({
        userId: req.user!.sub,
        clipId: String(req.params.clipId),
        buffer: req.file.buffer,
        mimeType: req.file.mimetype
      });
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async saveClipPerformance(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = PerformanceMetricInputSchema.parse(req.body ?? {});
      const result = await performanceService.saveClipPerformanceAndAutopsy(
        req.user!.sub,
        String(req.params.clipId),
        parsed
      );
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async auditOriginality(req: Request, res: Response, next: NextFunction) {
    try {
      const versionId = typeof req.body?.versionId === 'string' ? req.body.versionId : undefined;
      const result = await performanceService.auditClipOriginalityOnDemand(
        req.user!.sub,
        String(req.params.clipId),
        versionId
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async getCampaignMemory(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await performanceService.getCampaignMemoryOverview(
        req.user!.sub,
        String(req.params.campaignId)
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async importCsv(req: Request, res: Response, next: NextFunction) {
    try {
      let csvText = '';
      let platform = PerformancePlatformSchema.catch('youtube_shorts').parse(req.body?.platform ?? 'youtube_shorts');
      if (req.file) {
        csvText = req.file.buffer.toString('utf8');
      } else {
        const parsed = CsvImportJsonBodySchema.parse(req.body ?? {});
        csvText = parsed.csvText;
        platform = parsed.platform;
      }

      const result = await performanceService.importYoutubeStudioCsv({
        userId: req.user!.sub,
        campaignId: String(req.params.campaignId),
        csvText,
        platform
      });
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  }
};
