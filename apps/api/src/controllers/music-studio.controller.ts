import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  AnalyzeMusicManualInputSchema,
  BriefAiVisualPolicySchema,
  CreateMusicProjectInputSchema,
  GenerateMusicStoryboardInputSchema,
  UpdateMusicProjectInputSchema,
  UpdateMusicStoryboardInputSchema
} from '@clip/shared';
import { musicStudioService } from '../services/music-studio.service.js';
import { sendServiceResult } from '../utils/http.js';

const FeasibilityAiBodySchema = z.object({
  forceRefresh: z.boolean().optional().default(false),
  aiVisualPolicy: BriefAiVisualPolicySchema.optional(),
  campaignId: z.string().trim().min(1).optional()
});

export const musicStudioController = {
  async deviceReadiness(req: Request, res: Response, next: NextFunction) {
    try {
      const forceRefresh = String(req.query.refresh ?? '') === '1';
      const rawPolicy = String(req.query.aiVisualPolicy ?? '').trim();
      const aiVisualPolicy = rawPolicy ? BriefAiVisualPolicySchema.parse(rawPolicy) : undefined;
      const campaignId = String(req.query.campaignId ?? '').trim() || undefined;

      const result = await musicStudioService.getDeviceReadiness({
        userId: req.user!.sub,
        forceRefresh,
        aiVisualPolicy,
        campaignId,
        useAiDeepExplanation: false
      });
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async deviceFeasibilityAi(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = FeasibilityAiBodySchema.parse(req.body ?? {});
      const result = await musicStudioService.getDeviceReadiness({
        userId: req.user!.sub,
        forceRefresh: parsed.forceRefresh,
        aiVisualPolicy: parsed.aiVisualPolicy,
        campaignId: parsed.campaignId,
        useAiDeepExplanation: true
      });
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async listProjects(req: Request, res: Response, next: NextFunction) {
    try {
      const campaignId = String(req.query.campaignId ?? '').trim() || undefined;
      const result = await musicStudioService.listProjects(req.user!.sub, campaignId);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async getProject(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.getProject(req.user!.sub, String(req.params.id));
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async createProject(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = CreateMusicProjectInputSchema.parse(req.body);
      const result = await musicStudioService.createProject(req.user!.sub, parsed);
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async updateProject(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = UpdateMusicProjectInputSchema.parse(req.body);
      const result = await musicStudioService.updateProject(req.user!.sub, String(req.params.id), parsed);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async deleteProject(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.deleteProject(req.user!.sub, String(req.params.id));
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async uploadAudio(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.uploadProjectAudio(
        req.user!.sub,
        String(req.params.id),
        req.file
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async analyzeAudio(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = AnalyzeMusicManualInputSchema.parse(req.body ?? {});
      const result = await musicStudioService.analyzeProjectAudio(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async generateStoryboard(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = GenerateMusicStoryboardInputSchema.parse(req.body ?? {});
      const result = await musicStudioService.generateStoryboard(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async saveStoryboard(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = UpdateMusicStoryboardInputSchema.parse(req.body);
      const result = await musicStudioService.saveStoryboard(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  }
};
