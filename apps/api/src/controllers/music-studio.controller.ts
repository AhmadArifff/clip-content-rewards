import fs from 'node:fs';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  AnalyzeMusicManualInputSchema,
  AssignMusicAssetInputSchema,
  BriefAiVisualPolicySchema,
  CreateMusicProjectInputSchema,
  EstimateAiMediaInputSchema,
  GenerateAiMediaInputSchema,
  GenerateMusicStoryboardInputSchema,
  RenderMusicProjectInputSchema,
  SynthesizeMusicTtsInputSchema,
  ToggleMusicVoiceoverInputSchema,
  UpdateMusicProjectInputSchema,
  UpdateMusicStoryboardInputSchema,
  ValidateComfyWorkflowInputSchema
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
  },

  async uploadAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const rawShot = req.body?.assignedShotIndex;
      const parsedShot =
        rawShot !== undefined && rawShot !== '' && rawShot !== null
          ? Number.parseInt(String(rawShot), 10)
          : null;
      const result = await musicStudioService.uploadShotAsset(
        req.user!.sub,
        String(req.params.id),
        req.file,
        Number.isFinite(parsedShot) ? parsedShot : null
      );
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async assignAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = AssignMusicAssetInputSchema.parse(req.body);
      const result = await musicStudioService.assignShotAsset(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async deleteAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.deleteShotAsset(
        req.user!.sub,
        String(req.params.id),
        String(req.params.assetId)
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async serveAsset(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.resolveShotAssetFile(
        req.user!.sub,
        String(req.params.id),
        String(req.params.assetId)
      );
      if (!result.ok) {
        sendServiceResult(res, result);
        return;
      }
      res.setHeader('Content-Type', result.data.contentType);
      res.setHeader('Content-Length', String(result.data.sizeBytes));
      res.setHeader('Cache-Control', 'private, max-age=300');
      fs.createReadStream(result.data.absPath).pipe(res);
    } catch (err) {
      next(err);
    }
  },

  async renderProject(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = RenderMusicProjectInputSchema.parse(req.body ?? {});
      const result = await musicStudioService.startProjectRender(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result, 202);
    } catch (err) {
      next(err);
    }
  },

  async renderStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.getRenderStatus(
        req.user!.sub,
        String(req.params.id)
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async previewVideo(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.resolvePreviewFile(
        req.user!.sub,
        String(req.params.id),
        'video'
      );
      if (!result.ok) {
        sendServiceResult(res, result);
        return;
      }

      const { absPath, sizeBytes, filename } = result.data;
      const isDownload = req.query.download === '1' || req.query.download === 'true';
      if (isDownload) {
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Length', String(sizeBytes));
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        fs.createReadStream(absPath).pipe(res);
        return;
      }

      const rangeHeader = req.headers.range;
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Cache-Control', 'no-store');

      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
        const start = match?.[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match?.[2] ? Math.min(sizeBytes - 1, Number.parseInt(match[2], 10)) : sizeBytes - 1;
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= sizeBytes) {
          res.status(416).setHeader('Content-Range', `bytes */${sizeBytes}`).end();
          return;
        }
        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${sizeBytes}`);
        res.setHeader('Content-Length', String(chunkSize));
        fs.createReadStream(absPath, { start, end }).pipe(res);
        return;
      }

      res.status(200);
      res.setHeader('Content-Length', String(sizeBytes));
      fs.createReadStream(absPath).pipe(res);
    } catch (err) {
      next(err);
    }
  },

  async previewCover(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.resolvePreviewFile(
        req.user!.sub,
        String(req.params.id),
        'cover'
      );
      if (!result.ok) {
        sendServiceResult(res, result);
        return;
      }
      const isDownload = req.query.download === '1' || req.query.download === 'true';
      res.setHeader('Content-Type', result.data.contentType);
      res.setHeader('Content-Length', String(result.data.sizeBytes));
      res.setHeader('Cache-Control', 'no-store');
      if (isDownload) {
        res.setHeader('Content-Disposition', `attachment; filename="${result.data.filename}"`);
      }
      fs.createReadStream(result.data.absPath).pipe(res);
    } catch (err) {
      next(err);
    }
  },

  async validateComfyWorkflow(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = ValidateComfyWorkflowInputSchema.parse(req.body ?? {});
      const result = musicStudioService.validateComfyWorkflow(parsed.workflowJson);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async estimateAiMedia(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = EstimateAiMediaInputSchema.parse(req.body ?? {});
      const result = await musicStudioService.estimateAiMedia(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async generateAiMedia(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = GenerateAiMediaInputSchema.parse(req.body ?? {});
      const result = await musicStudioService.generateAiMedia(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async synthesizeVoiceover(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = SynthesizeMusicTtsInputSchema.parse(req.body ?? {});
      const result = await musicStudioService.synthesizeVoiceover(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async uploadVoiceover(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.uploadVoiceover(
        req.user!.sub,
        String(req.params.id),
        req.file
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async toggleVoiceover(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = ToggleMusicVoiceoverInputSchema.parse(req.body ?? {});
      const result = await musicStudioService.toggleVoiceover(
        req.user!.sub,
        String(req.params.id),
        parsed
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async serveVoiceoverAudio(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await musicStudioService.resolveVoiceoverAudioFile(
        req.user!.sub,
        String(req.params.id)
      );
      if (!result.ok) {
        sendServiceResult(res, result);
        return;
      }
      res.setHeader('Content-Type', result.data.contentType);
      res.setHeader('Content-Length', String(result.data.sizeBytes));
      res.setHeader('Cache-Control', 'no-store');
      fs.createReadStream(result.data.absPath).pipe(res);
    } catch (err) {
      next(err);
    }
  }
};
