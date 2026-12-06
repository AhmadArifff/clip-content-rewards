import type { NextFunction, Request, Response } from 'express';
import {
  RunVirtualTeamAuditInputSchema,
  SpawnNextSprintFromAuditInputSchema,
  StudioWorkspaceIdSchema
} from '@clip/shared';
import { virtualTeamAuditService } from '../services/virtual-team-audit.service.js';
import { sendServiceResult } from '../utils/http.js';

export const auditController = {
  async overview(req: Request, res: Response, next: NextFunction) {
    try {
      const workspace = StudioWorkspaceIdSchema.parse(
        req.query.workspace === 'clipper' ? 'clipper' : 'affiliate'
      );
      const result = await virtualTeamAuditService.getAuditOverview(req.user!.sub, workspace);
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  },

  async evaluate(req: Request, res: Response, next: NextFunction) {
    try {
      const input = RunVirtualTeamAuditInputSchema.parse(req.body);
      const result = await virtualTeamAuditService.evaluateVirtualTeamAudit(req.user!.sub, input);
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async spawnNextSprint(req: Request, res: Response, next: NextFunction) {
    try {
      const input = SpawnNextSprintFromAuditInputSchema.parse(req.body ?? {});
      const result = await virtualTeamAuditService.spawnNextSprintFromAudit(
        req.user!.sub,
        String(req.params.id),
        input
      );
      sendServiceResult(res, result, 201);
    } catch (err) {
      next(err);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await virtualTeamAuditService.deleteAuditRecord(
        req.user!.sub,
        String(req.params.id)
      );
      sendServiceResult(res, result);
    } catch (err) {
      next(err);
    }
  }
};
