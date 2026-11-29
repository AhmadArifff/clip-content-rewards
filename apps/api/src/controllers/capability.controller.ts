import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  CreateFeatureInsightInputSchema,
  UpdateFeatureInsightInputSchema
} from '@clip/shared';
import { capabilityInsightService } from '../services/capability-insight.service.js';
import { sendServiceResult } from '../utils/http.js';

const ExportBlueprintBodySchema = z.object({
  insightIds: z.array(z.string().min(1)).max(50).optional()
});

export const capabilityController = {
  async overview(req: Request, res: Response, next: NextFunction) {
    try {
      const forceReload = String(req.query.refresh ?? '') === '1';
      const result = await capabilityInsightService.getOverview(req.user!.sub, forceReload);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async alertSummary(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await capabilityInsightService.getAlertSummary(req.user!.sub);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async createInsight(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = CreateFeatureInsightInputSchema.parse(req.body);
      const result = await capabilityInsightService.createManualInsight(req.user!.sub, parsed);
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async updateInsight(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = UpdateFeatureInsightInputSchema.parse(req.body);
      const result = await capabilityInsightService.updateInsight(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async deleteInsight(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await capabilityInsightService.deleteInsight(
        req.user!.sub,
        String(req.params.id)
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async exportBlueprint(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = ExportBlueprintBodySchema.parse(req.body ?? {});
      const result = await capabilityInsightService.exportMilestoneBlueprint(
        req.user!.sub,
        parsed.insightIds
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  }
};
