import {
  type BriefRulebook,
  type EdlDocument,
  type OriginalityAudit,
  type PerformanceMetricInput,
  type PerformancePlatform,
  type ServiceResult,
  type TargetConfig
} from '@clip/shared';
import { prisma } from '../config/prisma.js';
import { batchRepository } from '../repositories/batch.repository.js';
import { campaignRepository } from '../repositories/campaign.repository.js';
import {
  getCampaignLearningPlaybook,
  rebuildCampaignLearningPlaybook
} from './ai/campaign-memory.service.js';
import {
  extractAnalyticsFromScreenshot,
  parseYoutubeStudioCsv,
  runPerformanceAutopsy
} from './ai/performance-autopsy.service.js';
import { auditClipOriginality } from './media/originality-shield.service.js';

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function serializePerformanceLog(row: {
  id: string;
  campaignId: string;
  clipId: string | null;
  clipVersionId: string | null;
  platform: string;
  externalVideoId: string | null;
  externalTitle: string | null;
  sourceMethod: string;
  snapshotDate: string;
  views: number;
  stayedToWatchPct: number | null;
  avgViewDurationSec: number | null;
  avgPctViewed: number | null;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  trafficFypPct: number | null;
  topCountryCode: string | null;
  retentionDropSec: number | null;
  estimatedCpmUsd: number | null;
  verdict: string;
  rootCauseCategory: string;
  autopsyJson: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    campaignId: row.campaignId,
    clipId: row.clipId,
    clipVersionId: row.clipVersionId,
    platform: row.platform,
    externalVideoId: row.externalVideoId,
    externalTitle: row.externalTitle,
    sourceMethod: row.sourceMethod,
    snapshotDate: row.snapshotDate,
    views: row.views,
    stayedToWatchPct: row.stayedToWatchPct,
    avgViewDurationSec: row.avgViewDurationSec,
    avgPctViewed: row.avgPctViewed,
    likes: row.likes,
    comments: row.comments,
    shares: row.shares,
    saves: row.saves,
    trafficFypPct: row.trafficFypPct,
    topCountryCode: row.topCountryCode,
    retentionDropSec: row.retentionDropSec,
    estimatedCpmUsd: row.estimatedCpmUsd,
    verdict: row.verdict,
    rootCauseCategory: row.rootCauseCategory,
    autopsy: safeJson(row.autopsyJson, null),
    notes: row.notes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

export const performanceService = {
  async extractClipScreenshotPrefill(params: {
    userId: string;
    clipId: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<ServiceResult<unknown>> {
    const clip = await batchRepository.findClipForUser(params.clipId, params.userId);
    if (!clip) {
      return { ok: false, code: 'CLIP_NOT_FOUND', message: 'Klip video tidak ditemukan.', statusCode: 404 };
    }

    const targetConfig = safeJson<TargetConfig | null>(clip.batch.targetConfigJson, null);
    const defaultPlatform: PerformancePlatform = targetConfig?.platform ?? 'tiktok';

    const result = await extractAnalyticsFromScreenshot({
      userId: params.userId,
      imageBuffer: params.buffer,
      mimeType: params.mimeType,
      defaultPlatform
    });

    return { ok: true, data: result };
  },

  async saveClipPerformanceAndAutopsy(
    userId: string,
    clipId: string,
    input: PerformanceMetricInput
  ): Promise<ServiceResult<unknown>> {
    const clip = await batchRepository.findClipForUser(clipId, userId);
    if (!clip) {
      return { ok: false, code: 'CLIP_NOT_FOUND', message: 'Klip video tidak ditemukan.', statusCode: 404 };
    }

    const ver =
      (input.versionId ? clip.versions.find((v) => v.id === input.versionId) : null) ??
      clip.versions.find((v) => v.id === clip.activeVersionId) ??
      clip.versions[0] ??
      null;

    const edl = ver ? safeJson<EdlDocument | null>(ver.edlJson, null) : null;
    const targetConfig = safeJson<TargetConfig | null>(clip.batch.targetConfigJson, null);
    const rulebook = safeJson<BriefRulebook | null>(clip.batch.campaign.brief?.parsedRulebookJson, null);
    let originalityAudit = ver ? safeJson<OriginalityAudit | null>(ver.originalityAuditJson, null) : null;

    if (!originalityAudit && ver && edl) {
      const sourcePathById: Record<string, string> = {};
      for (const m of clip.batch.campaign.mediaAssets) {
        if (m.assetType === 'raw_video') sourcePathById[m.id] = m.filePath;
      }
      originalityAudit = await auditClipOriginality({
        edl,
        renderedVideoRelPath: ver.outputVideoPath,
        sourceFilePathById: sourcePathById,
        audioPolicy: rulebook?.audioPolicy
      });
      await batchRepository.updateClipVersion(ver.id, {
        originalityAuditJson: JSON.stringify(originalityAudit)
      });
    }

    const autopsy = await runPerformanceAutopsy({
      userId,
      input,
      edl,
      actualDurationSec: ver?.actualDurationSec ?? 15,
      targetConfig,
      rulebook,
      originalityAudit,
      angleTitle: clip.angleTitle
    });

    const campaignId = clip.batch.campaignId;
    const snapshotDate = input.snapshotDate ?? todayIsoDate();
    const extId = input.externalVideoId?.trim() || null;

    // Upsert idempoten: jika externalVideoId sama atau (clipId + platform) sudah ada, perbarui metrik terbaru tanpa duplikat
    const existing = extId
      ? await prisma.clipPerformanceLog.findFirst({
          where: { campaignId, platform: input.platform, externalVideoId: extId }
        })
      : await prisma.clipPerformanceLog.findFirst({
          where: { campaignId, clipId: clip.id, platform: input.platform }
        });

    const payload = {
      campaignId,
      clipId: clip.id,
      clipVersionId: ver?.id ?? null,
      platform: input.platform,
      externalVideoId: extId,
      externalTitle: input.externalTitle?.trim() || clip.angleTitle,
      sourceMethod: input.sourceMethod,
      snapshotDate,
      views: input.views,
      stayedToWatchPct: input.stayedToWatchPct ?? null,
      avgViewDurationSec: input.avgViewDurationSec ?? null,
      avgPctViewed: input.avgPctViewed ?? null,
      likes: input.likes,
      comments: input.comments,
      shares: input.shares,
      saves: input.saves,
      trafficFypPct: input.trafficFypPct ?? null,
      topCountryCode: input.topCountryCode?.trim().toUpperCase() || null,
      retentionDropSec: input.retentionDropSec ?? null,
      estimatedCpmUsd: input.estimatedCpmUsd ?? null,
      verdict: autopsy.verdict,
      rootCauseCategory: autopsy.rootCauseCategory,
      autopsyJson: JSON.stringify(autopsy),
      notes: input.notes?.trim() || null
    };

    const saved = existing
      ? await prisma.clipPerformanceLog.update({ where: { id: existing.id }, data: payload })
      : await prisma.clipPerformanceLog.create({ data: payload });

    // Sinkronkan status tayang jika user sudah mencatat performa nyata pasca-upload
    if (clip.publishStatus !== 'published') {
      await prisma.clip.update({
        where: { id: clip.id },
        data: { publishStatus: 'published' }
      }).catch(() => {});
    }

    const playbook = await rebuildCampaignLearningPlaybook(campaignId);

    return {
      ok: true,
      data: {
        log: serializePerformanceLog(saved),
        autopsy,
        originalityAudit,
        playbook
      }
    };
  },

  async listClipPerformance(userId: string, clipId: string): Promise<ServiceResult<unknown>> {
    const clip = await batchRepository.findClipForUser(clipId, userId);
    if (!clip) {
      return { ok: false, code: 'CLIP_NOT_FOUND', message: 'Klip video tidak ditemukan.', statusCode: 404 };
    }

    const logs = await prisma.clipPerformanceLog.findMany({
      where: { clipId: clip.id },
      orderBy: { updatedAt: 'desc' }
    });
    const playbook = await getCampaignLearningPlaybook(clip.batch.campaignId);

    return {
      ok: true,
      data: {
        logs: logs.map(serializePerformanceLog),
        playbook
      }
    };
  },

  async auditClipOriginalityOnDemand(
    userId: string,
    clipId: string,
    versionId?: string
  ): Promise<ServiceResult<unknown>> {
    const clip = await batchRepository.findClipForUser(clipId, userId);
    if (!clip) {
      return { ok: false, code: 'CLIP_NOT_FOUND', message: 'Klip video tidak ditemukan.', statusCode: 404 };
    }

    const ver =
      (versionId ? clip.versions.find((v) => v.id === versionId) : null) ??
      clip.versions.find((v) => v.id === clip.activeVersionId) ??
      clip.versions[0];

    if (!ver) {
      return { ok: false, code: 'VERSION_NOT_FOUND', message: 'Versi klip tidak ditemukan.', statusCode: 404 };
    }

    const edl = safeJson<EdlDocument | null>(ver.edlJson, null);
    if (!edl) {
      return { ok: false, code: 'EDL_MISSING', message: 'Data EDL klip tidak tersedia.', statusCode: 400 };
    }

    const sourceFilePathById: Record<string, string> = {};
    for (const m of clip.batch.campaign.mediaAssets) {
      if (m.assetType === 'raw_video') sourceFilePathById[m.id] = m.filePath;
    }

    const rulebook = safeJson<BriefRulebook | null>(clip.batch.campaign.brief?.parsedRulebookJson, null);
    const audit = await auditClipOriginality({
      edl,
      renderedVideoRelPath: ver.outputVideoPath,
      sourceFilePathById,
      audioPolicy: rulebook?.audioPolicy
    });

    await batchRepository.updateClipVersion(ver.id, {
      originalityAuditJson: JSON.stringify(audit)
    });

    return { ok: true, data: audit };
  },

  async getCampaignMemoryOverview(userId: string, campaignId: string): Promise<ServiceResult<unknown>> {
    const owned = await campaignRepository.findOwnership(campaignId, userId);
    if (!owned) {
      return { ok: false, code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign tidak ditemukan.', statusCode: 404 };
    }

    const playbook = await getCampaignLearningPlaybook(campaignId);
    const logs = await prisma.clipPerformanceLog.findMany({
      where: { campaignId },
      orderBy: { updatedAt: 'desc' },
      take: 30
    });

    return {
      ok: true,
      data: {
        playbook,
        recentLogs: logs.map(serializePerformanceLog)
      }
    };
  },

  async importYoutubeStudioCsv(params: {
    userId: string;
    campaignId: string;
    csvText: string;
    platform?: PerformancePlatform;
  }): Promise<ServiceResult<unknown>> {
    const owned = await campaignRepository.findOwnership(params.campaignId, params.userId);
    if (!owned) {
      return { ok: false, code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign tidak ditemukan.', statusCode: 404 };
    }

    const rows = parseYoutubeStudioCsv(params.csvText);
    if (rows.length === 0) {
      return {
        ok: false,
        code: 'EMPTY_CSV_ROWS',
        message: 'Tidak ditemukan baris data video valid pada berkas CSV YouTube Studio.',
        statusCode: 400
      };
    }

    const platform: PerformancePlatform = params.platform ?? 'youtube_shorts';
    const campaignClips = await prisma.clip.findMany({
      where: { batch: { campaignId: params.campaignId } },
      include: {
        batch: true,
        versions: { orderBy: { versionNumber: 'desc' }, take: 2 }
      }
    });
    const brief = await prisma.campaignBrief.findUnique({ where: { campaignId: params.campaignId } });
    const rulebook = safeJson<BriefRulebook | null>(brief?.parsedRulebookJson, null);

    let insertedCount = 0;
    let updatedCount = 0;
    let matchedClipCount = 0;
    let unmatchedCount = 0;
    const snapshotDate = todayIsoDate();

    for (const row of rows) {
      // Cocokkan baris CSV dengan klip lokal berdasarkan Video ID pada publishedUrl atau kemiripan judul
      const normTitle = row.externalTitle.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const matchedClip = campaignClips.find((c) => {
        if (row.externalVideoId && c.publishedUrl && c.publishedUrl.includes(row.externalVideoId)) {
          return true;
        }
        const cTitle = c.angleTitle.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        return Boolean(normTitle && cTitle && (normTitle.includes(cTitle) || cTitle.includes(normTitle)));
      });

      if (matchedClip) matchedClipCount += 1;
      else unmatchedCount += 1;

      const activeVer = matchedClip
        ? matchedClip.versions.find((v) => v.id === matchedClip.activeVersionId) ?? matchedClip.versions[0]
        : null;
      const edl = activeVer ? safeJson<EdlDocument | null>(activeVer.edlJson, null) : null;
      const targetConfig = matchedClip ? safeJson<TargetConfig | null>(matchedClip.batch.targetConfigJson, null) : null;
      const origAudit = activeVer ? safeJson<OriginalityAudit | null>(activeVer.originalityAuditJson, null) : null;

      const metricInput: PerformanceMetricInput = {
        platform,
        sourceMethod: 'csv_import',
        snapshotDate,
        externalVideoId: row.externalVideoId,
        externalTitle: row.externalTitle,
        views: row.views,
        stayedToWatchPct: row.stayedToWatchPct,
        avgViewDurationSec: row.avgViewDurationSec,
        avgPctViewed: row.avgPctViewed,
        likes: row.likes,
        comments: row.comments,
        shares: row.shares,
        saves: row.saves,
        estimatedCpmUsd: row.estimatedCpmUsd
      };

      const autopsy = await runPerformanceAutopsy({
        userId: params.userId,
        input: metricInput,
        edl,
        actualDurationSec: activeVer?.actualDurationSec ?? 25,
        targetConfig,
        rulebook,
        originalityAudit: origAudit,
        angleTitle: matchedClip?.angleTitle ?? row.externalTitle
      });

      // Bulk Upsert aman (anti-duplikat saat evaluasi mingguan berulang)
      const existing = row.externalVideoId
        ? await prisma.clipPerformanceLog.findFirst({
            where: { campaignId: params.campaignId, platform, externalVideoId: row.externalVideoId }
          })
        : await prisma.clipPerformanceLog.findFirst({
            where: { campaignId: params.campaignId, platform, externalTitle: row.externalTitle }
          });

      const dbPayload = {
        campaignId: params.campaignId,
        clipId: matchedClip?.id ?? null,
        clipVersionId: activeVer?.id ?? null,
        platform,
        externalVideoId: row.externalVideoId,
        externalTitle: row.externalTitle,
        sourceMethod: 'csv_import',
        snapshotDate,
        views: row.views,
        stayedToWatchPct: row.stayedToWatchPct,
        avgViewDurationSec: row.avgViewDurationSec,
        avgPctViewed: row.avgPctViewed,
        likes: row.likes,
        comments: row.comments,
        shares: row.shares,
        saves: row.saves,
        estimatedCpmUsd: row.estimatedCpmUsd,
        verdict: autopsy.verdict,
        rootCauseCategory: autopsy.rootCauseCategory,
        autopsyJson: JSON.stringify(autopsy)
      };

      if (existing) {
        await prisma.clipPerformanceLog.update({ where: { id: existing.id }, data: dbPayload });
        updatedCount += 1;
      } else {
        await prisma.clipPerformanceLog.create({ data: dbPayload });
        insertedCount += 1;
      }
    }

    const playbook = await rebuildCampaignLearningPlaybook(params.campaignId);

    return {
      ok: true,
      data: {
        totalRowsProcessed: rows.length,
        insertedCount,
        updatedCount,
        matchedClipCount,
        unmatchedCount,
        playbook
      }
    };
  }
};
