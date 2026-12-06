import fs from 'node:fs';
import path from 'node:path';
import type {
  AffiliateAngleCode,
  AffiliateCategory,
  AffiliateLayoutMode,
  AffiliateMarketplace,
  AffiliateProductAsset,
  AffiliateProductBrief,
  AffiliateRenderMarketplace,
  AffiliateUgcTier,
  AffiliateVoiceMode,
  AudioMixQa,
  CreateAffiliateVideoProjectInput,
  GenerateAffiliateSprintInput,
  PublishStatus,
  ServiceResult,
  SfxPackMode,
  UgcReferenceClip,
  UpdateAffiliateVideoProjectInput,
  UpdateClipScheduleInput
} from '@clip/shared';
import { prisma } from '../config/prisma.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import { renderQueueWorker } from '../workers/render-queue.worker.js';
import {
  auditAffiliateOverclaims,
  computeProductFinancials,
  parseAffiliateProductDeterministic
} from './affiliate-product-parser.service.js';
import { probeDeviceHardwareProfile } from './device-profiler.service.js';
import { renderAffiliateVideoToMp4, type AffiliateRenderVisualSource } from './media/affiliate-video-renderer.service.js';

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function todayLocalKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysToKey(dateKey: string, delta: number): string {
  const dt = new Date(`${dateKey}T12:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function formatRupiahCompact(val: number): string {
  return `Rp${val.toLocaleString('id-ID')}`;
}

function defaultMarketplaceCta(marketplace: AffiliateRenderMarketplace): string {
  if (marketplace === 'shopee_video') return 'Klik keranjang oranye kiri bawah untuk cek voucher & stok hari ini.';
  if (marketplace === 'tokopedia') return 'Klik tautan produk resmi di bawah layar sebelum promo habis.';
  return 'Cek promo & stok aktif di keranjang kuning pojok kiri bawah.';
}

function buildPriceBadgeText(product: { priceIdr: number | null; promoPriceIdr: number | null }): string | null {
  const fin = computeProductFinancials(product);
  if (!fin.effectivePriceIdr) return null;
  if (fin.discountPct && fin.discountPct >= 5) {
    return `PROMO ${formatRupiahCompact(fin.effectivePriceIdr)} (Hemat ${fin.discountPct}%)`;
  }
  return `HARGA ${formatRupiahCompact(fin.effectivePriceIdr)}`;
}

function serializeProject(row: {
  id: string;
  productId: string;
  talentId: string | null;
  targetMarketplace: string;
  angleCode: string;
  dayNumber: number;
  ugcTier: string;
  layoutMode: string;
  voiceMode: string;
  sfxPackMode: string;
  targetDurationSec: number;
  title: string;
  hookText: string;
  bodyLinesJson: string;
  ctaText: string;
  complianceAuditJson: string | null;
  audioQaJson: string | null;
  outputVideoPath: string | null;
  coverImagePath: string | null;
  actualDurationSec: number | null;
  renderDurationMs: number | null;
  renderNote: string | null;
  renderError: string | null;
  status: string;
  isApproved: boolean;
  scheduledDate: string | null;
  scheduledSlot: string | null;
  publishStatus: string;
  publishedUrl: string | null;
  calendarNote: string | null;
  createdAt: Date;
  updatedAt: Date;
  product?: { id: string; title: string; brandName: string | null; marketplace: string; priceIdr: number | null; promoPriceIdr: number | null; commissionPct: number | null };
  talent?: { id: string; name: string } | null;
}) {
  return {
    id: row.id,
    productId: row.productId,
    productTitle: row.product?.title ?? '',
    talentId: row.talentId,
    talentName: row.talent?.name ?? null,
    targetMarketplace: row.targetMarketplace as AffiliateRenderMarketplace,
    angleCode: row.angleCode as AffiliateAngleCode,
    dayNumber: row.dayNumber,
    ugcTier: row.ugcTier as AffiliateUgcTier,
    layoutMode: row.layoutMode as AffiliateLayoutMode,
    voiceMode: row.voiceMode as AffiliateVoiceMode,
    sfxPackMode: row.sfxPackMode as SfxPackMode,
    targetDurationSec: row.targetDurationSec,
    title: row.title,
    hookText: row.hookText,
    bodyLines: safeJsonParse<string[]>(row.bodyLinesJson, []),
    ctaText: row.ctaText,
    complianceAudit: safeJsonParse<AffiliateProductBrief['overclaimAudit'] | null>(row.complianceAuditJson, null),
    audioQa: safeJsonParse<AudioMixQa | null>(row.audioQaJson, null),
    hasVideo: Boolean(row.outputVideoPath),
    videoPreviewUrl: row.outputVideoPath ? `/api/affiliate/projects/${row.id}/video` : null,
    videoDownloadUrl: row.outputVideoPath ? `/api/affiliate/projects/${row.id}/video?download=1` : null,
    coverUrl: row.coverImagePath ? `/api/affiliate/projects/${row.id}/cover` : null,
    actualDurationSec: row.actualDurationSec,
    renderDurationMs: row.renderDurationMs,
    renderNote: row.renderNote,
    renderError: row.renderError,
    status: row.status,
    isApproved: row.isApproved,
    scheduledDate: row.scheduledDate,
    scheduledSlot: row.scheduledSlot,
    publishStatus: row.publishStatus as PublishStatus,
    publishedUrl: row.publishedUrl,
    calendarNote: row.calendarNote,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

function resolveProductBrief(product: {
  title: string;
  brandName: string | null;
  marketplace: string;
  category: string;
  priceIdr: number | null;
  promoPriceIdr: number | null;
  commissionPct: number | null;
  rawDescription: string;
  parsedBriefJson: string | null;
}): AffiliateProductBrief {
  const existing = safeJsonParse<AffiliateProductBrief | null>(product.parsedBriefJson, null);
  if (existing && existing.hookAngles7Days.length === 7) return existing;
  return parseAffiliateProductDeterministic({
    title: product.title,
    brandName: product.brandName,
    marketplace: product.marketplace as AffiliateMarketplace,
    category: product.category as AffiliateCategory,
    priceIdr: product.priceIdr,
    promoPriceIdr: product.promoPriceIdr,
    commissionPct: product.commissionPct,
    rawDescription: product.rawDescription
  });
}

export const affiliateStudioService = {
  async listProjects(
    userId: string,
    filters: { productId?: string } = {}
  ): Promise<ServiceResult<ReturnType<typeof serializeProject>[]>> {
    const rows = await prisma.affiliateVideoProject.findMany({
      where: {
        userId,
        ...(filters.productId ? { productId: filters.productId } : {})
      },
      include: {
        product: {
          select: { id: true, title: true, brandName: true, marketplace: true, priceIdr: true, promoPriceIdr: true, commissionPct: true }
        },
        talent: { select: { id: true, name: true } }
      },
      orderBy: [{ scheduledDate: 'asc' }, { dayNumber: 'asc' }, { createdAt: 'desc' }]
    });

    return { ok: true, data: rows.map(serializeProject) };
  },

  async getProject(userId: string, projectId: string): Promise<ServiceResult<ReturnType<typeof serializeProject>>> {
    const row = await prisma.affiliateVideoProject.findFirst({
      where: { id: projectId, userId },
      include: {
        product: {
          select: { id: true, title: true, brandName: true, marketplace: true, priceIdr: true, promoPriceIdr: true, commissionPct: true }
        },
        talent: { select: { id: true, name: true } }
      }
    });
    if (!row) {
      return { ok: false, code: 'AFFILIATE_PROJECT_NOT_FOUND', message: 'Proyek video affiliate tidak ditemukan.', statusCode: 404 };
    }
    return { ok: true, data: serializeProject(row) };
  },

  async createProject(
    userId: string,
    input: CreateAffiliateVideoProjectInput
  ): Promise<ServiceResult<ReturnType<typeof serializeProject>>> {
    const product = await prisma.affiliateProduct.findFirst({
      where: { id: input.productId, userId }
    });
    if (!product) {
      return { ok: false, code: 'PRODUCT_NOT_FOUND', message: 'Produk affiliate tidak ditemukan.', statusCode: 404 };
    }

    if (input.talentId) {
      const talent = await prisma.ugcTalentProfile.findFirst({
        where: { id: input.talentId, userId }
      });
      if (!talent) {
        return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
      }
    }

    const brief = resolveProductBrief(product);
    const matchedAngle =
      brief.hookAngles7Days.find((a) => a.angleCode === input.angleCode) ??
      brief.hookAngles7Days[(input.dayNumber - 1) % 7] ??
      brief.hookAngles7Days[0];

    const title = input.title || `${matchedAngle.angleLabel} - ${product.title}`.slice(0, 155);
    const hookText = input.hookText || matchedAngle.hookLine;
    const bodyLines = input.bodyLines && input.bodyLines.length > 0 ? input.bodyLines : brief.uspPoints.slice(0, 3);
    const ctaText = input.ctaText || defaultMarketplaceCta(input.targetMarketplace);

    const compliance = auditAffiliateOverclaims([hookText, ...bodyLines, ctaText].join('\n'), input.targetMarketplace);

    const created = await prisma.affiliateVideoProject.create({
      data: {
        userId,
        productId: product.id,
        talentId: input.talentId ?? null,
        targetMarketplace: input.targetMarketplace,
        angleCode: input.angleCode,
        dayNumber: input.dayNumber,
        ugcTier: input.ugcTier,
        layoutMode: input.layoutMode,
        voiceMode: input.voiceMode,
        sfxPackMode: input.sfxPackMode,
        targetDurationSec: input.targetDurationSec,
        title,
        hookText,
        bodyLinesJson: JSON.stringify(bodyLines),
        ctaText,
        complianceAuditJson: JSON.stringify(compliance),
        status: 'draft',
        scheduledDate: input.scheduledDate ?? null,
        scheduledSlot: input.scheduledSlot ?? (input.scheduledDate ? '19:00-21:00 WIB' : null),
        publishStatus: input.scheduledDate ? 'scheduled' : 'unscheduled'
      },
      include: {
        product: {
          select: { id: true, title: true, brandName: true, marketplace: true, priceIdr: true, promoPriceIdr: true, commissionPct: true }
        },
        talent: { select: { id: true, name: true } }
      }
    });

    return { ok: true, data: serializeProject(created) };
  },

  async generateSprint7Days(
    userId: string,
    input: GenerateAffiliateSprintInput
  ): Promise<ServiceResult<{ createdCount: number; startDate: string; projects: ReturnType<typeof serializeProject>[] }>> {
    const product = await prisma.affiliateProduct.findFirst({
      where: { id: input.productId, userId }
    });
    if (!product) {
      return { ok: false, code: 'PRODUCT_NOT_FOUND', message: 'Produk affiliate tidak ditemukan.', statusCode: 404 };
    }

    if (input.talentId) {
      const talent = await prisma.ugcTalentProfile.findFirst({
        where: { id: input.talentId, userId }
      });
      if (!talent) {
        return { ok: false, code: 'UGC_TALENT_NOT_FOUND', message: 'Profil Talent UGC tidak ditemukan.', statusCode: 404 };
      }
    }

    const brief = resolveProductBrief(product);
    const startDate = input.startDate || todayLocalKey();
    const ctaText = defaultMarketplaceCta(input.targetMarketplace);
    const createdProjects: ReturnType<typeof serializeProject>[] = [];

    for (let i = 0; i < 7; i++) {
      const angle = brief.hookAngles7Days[i] ?? brief.hookAngles7Days[0];
      const scheduledDate = addDaysToKey(startDate, i);
      const bodyLines = brief.uspPoints.slice(0, 3);
      const compliance = auditAffiliateOverclaims([angle.hookLine, ...bodyLines, ctaText].join('\n'), input.targetMarketplace);

      const row = await prisma.affiliateVideoProject.create({
        data: {
          userId,
          productId: product.id,
          talentId: input.talentId ?? null,
          targetMarketplace: input.targetMarketplace,
          angleCode: angle.angleCode,
          dayNumber: angle.dayNumber,
          ugcTier: input.ugcTier,
          layoutMode: input.layoutMode,
          voiceMode: input.voiceMode,
          sfxPackMode: input.sfxPackMode,
          targetDurationSec: input.targetDurationSec,
          title: `${angle.angleLabel} - ${product.title}`.slice(0, 155),
          hookText: angle.hookLine,
          bodyLinesJson: JSON.stringify(bodyLines),
          ctaText,
          complianceAuditJson: JSON.stringify(compliance),
          status: 'draft',
          scheduledDate,
          scheduledSlot: input.defaultSlot || '19:00-21:00 WIB',
          publishStatus: 'scheduled'
        },
        include: {
          product: {
            select: { id: true, title: true, brandName: true, marketplace: true, priceIdr: true, promoPriceIdr: true, commissionPct: true }
          },
          talent: { select: { id: true, name: true } }
        }
      });
      createdProjects.push(serializeProject(row));
    }

    return {
      ok: true,
      data: {
        createdCount: createdProjects.length,
        startDate,
        projects: createdProjects
      }
    };
  },

  async updateProject(
    userId: string,
    projectId: string,
    input: UpdateAffiliateVideoProjectInput
  ): Promise<ServiceResult<ReturnType<typeof serializeProject>>> {
    const existing = await prisma.affiliateVideoProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing) {
      return { ok: false, code: 'AFFILIATE_PROJECT_NOT_FOUND', message: 'Proyek video affiliate tidak ditemukan.', statusCode: 404 };
    }

    const nextMarket = (input.targetMarketplace ?? existing.targetMarketplace) as AffiliateRenderMarketplace;
    const nextHook = input.hookText ?? existing.hookText;
    const nextBody = input.bodyLines ?? safeJsonParse<string[]>(existing.bodyLinesJson, []);
    const nextCta = input.ctaText ?? existing.ctaText;
    const compliance = auditAffiliateOverclaims([nextHook, ...nextBody, nextCta].join('\n'), nextMarket);

    const updated = await prisma.affiliateVideoProject.update({
      where: { id: existing.id },
      data: {
        ...(input.talentId !== undefined ? { talentId: input.talentId } : {}),
        ...(input.targetMarketplace !== undefined ? { targetMarketplace: input.targetMarketplace } : {}),
        ...(input.ugcTier !== undefined ? { ugcTier: input.ugcTier } : {}),
        ...(input.layoutMode !== undefined ? { layoutMode: input.layoutMode } : {}),
        ...(input.voiceMode !== undefined ? { voiceMode: input.voiceMode } : {}),
        ...(input.sfxPackMode !== undefined ? { sfxPackMode: input.sfxPackMode } : {}),
        ...(input.targetDurationSec !== undefined ? { targetDurationSec: input.targetDurationSec } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        hookText: nextHook,
        bodyLinesJson: JSON.stringify(nextBody),
        ctaText: nextCta,
        complianceAuditJson: JSON.stringify(compliance),
        ...(input.isApproved !== undefined ? { isApproved: input.isApproved } : {})
      },
      include: {
        product: {
          select: { id: true, title: true, brandName: true, marketplace: true, priceIdr: true, promoPriceIdr: true, commissionPct: true }
        },
        talent: { select: { id: true, name: true } }
      }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async updateProjectSchedule(
    userId: string,
    projectId: string,
    input: UpdateClipScheduleInput
  ): Promise<ServiceResult<ReturnType<typeof serializeProject>>> {
    const existing = await prisma.affiliateVideoProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing) {
      return { ok: false, code: 'AFFILIATE_PROJECT_NOT_FOUND', message: 'Proyek video affiliate tidak ditemukan.', statusCode: 404 };
    }

    const nextDate = input.scheduledDate === undefined ? existing.scheduledDate : input.scheduledDate;
    let nextStatus = input.publishStatus ?? existing.publishStatus;
    if (!input.publishStatus) {
      if (nextDate && existing.publishStatus === 'unscheduled') nextStatus = 'scheduled';
      else if (nextDate === null && existing.publishStatus === 'scheduled') nextStatus = 'unscheduled';
    }
    if (!nextDate && nextStatus === 'scheduled') {
      nextStatus = 'unscheduled';
    }

    const updated = await prisma.affiliateVideoProject.update({
      where: { id: existing.id },
      data: {
        scheduledDate: nextDate,
        scheduledSlot: input.scheduledSlot !== undefined ? input.scheduledSlot : existing.scheduledSlot,
        publishStatus: nextStatus,
        publishedUrl: input.publishedUrl !== undefined ? input.publishedUrl : existing.publishedUrl,
        calendarNote: input.calendarNote !== undefined ? input.calendarNote : existing.calendarNote
      },
      include: {
        product: {
          select: { id: true, title: true, brandName: true, marketplace: true, priceIdr: true, promoPriceIdr: true, commissionPct: true }
        },
        talent: { select: { id: true, name: true } }
      }
    });

    return { ok: true, data: serializeProject(updated) };
  },

  async enqueueProjectRender(
    userId: string,
    projectId: string,
    options: { allowComplianceOverride?: boolean } = {}
  ): Promise<ServiceResult<ReturnType<typeof serializeProject>>> {
    const project = await prisma.affiliateVideoProject.findFirst({
      where: { id: projectId, userId },
      include: { product: true, talent: true }
    });
    if (!project) {
      return { ok: false, code: 'AFFILIATE_PROJECT_NOT_FOUND', message: 'Proyek video affiliate tidak ditemukan.', statusCode: 404 };
    }

    if (project.status === 'queued' || project.status === 'rendering') {
      return {
        ok: false,
        code: 'RENDER_IN_PROGRESS',
        message: 'Video affiliate ini sedang berada dalam antrean atau proses render.',
        statusCode: 409
      };
    }

    // Tier 3 Hardware & Cost Hard-Guard
    if (project.ugcTier === 'tier3_cloud_avatar') {
      const device = await probeDeviceHardwareProfile();
      const hasEnoughCuda = device.isCudaCapable && device.gpuVramMB >= 8192;
      if (!hasEnoughCuda) {
        return {
          ok: false,
          code: 'AFFILIATE_TIER3_HARDWARE_OR_COST_GATE',
          message:
            'Tier 3 (AI Talking-Avatar) membutuhkan GPU NVIDIA CUDA >= 8 GB VRAM atau API Cloud berbayar. Untuk laptop CPU lokal ($0), gunakan Tier 1 (Real UGC) atau Tier 2 (Photo 2.5D).',
          statusCode: 400
        };
      }
    }

    // Pre-Flight Compliance Guard (Anti-Overclaim & Anti-Cross-Marketplace)
    const bodyLines = safeJsonParse<string[]>(project.bodyLinesJson, []);
    const compliance = auditAffiliateOverclaims(
      [project.hookText, ...bodyLines, project.ctaText].join('\n'),
      project.targetMarketplace as AffiliateRenderMarketplace
    );
    if (compliance.riskLevel === 'high_risk' && !options.allowComplianceOverride) {
      return {
        ok: false,
        code: 'AFFILIATE_COMPLIANCE_BLOCKED',
        message: `Render ditahan demi keamanan akun: ${compliance.safeSummary}`,
        statusCode: 400,
        details: compliance
      };
    }

    const queued = await prisma.affiliateVideoProject.update({
      where: { id: project.id },
      data: {
        status: 'queued',
        renderError: null,
        complianceAuditJson: JSON.stringify(compliance)
      },
      include: {
        product: {
          select: { id: true, title: true, brandName: true, marketplace: true, priceIdr: true, promoPriceIdr: true, commissionPct: true }
        },
        talent: { select: { id: true, name: true } }
      }
    });

    // Antrekan lewat renderQueueWorker bersama (concurrency = 1)
    renderQueueWorker.enqueueCustomRenderTask(async () => {
      await executeAffiliateProjectRenderJob(userId, project.id);
    });

    return { ok: true, data: serializeProject(queued) };
  },

  async enqueueBulkRenderForProduct(
    userId: string,
    productId: string,
    allowComplianceOverride = false
  ): Promise<ServiceResult<{ queuedCount: number; skippedCount: number }>> {
    const candidates = await prisma.affiliateVideoProject.findMany({
      where: {
        userId,
        productId,
        status: { in: ['draft', 'failed'] }
      },
      orderBy: [{ dayNumber: 'asc' }, { createdAt: 'asc' }]
    });

    let queuedCount = 0;
    let skippedCount = 0;
    for (const c of candidates) {
      const res = await this.enqueueProjectRender(userId, c.id, { allowComplianceOverride });
      if (res.ok) queuedCount += 1;
      else skippedCount += 1;
    }

    return { ok: true, data: { queuedCount, skippedCount } };
  },

  async resolveProjectMediaFile(
    userId: string,
    projectId: string,
    kind: 'video' | 'cover'
  ): Promise<ServiceResult<{ absPath: string; mimeType: string; sizeBytes: number; downloadFilename: string }>> {
    const project = await prisma.affiliateVideoProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!project) {
      return { ok: false, code: 'AFFILIATE_PROJECT_NOT_FOUND', message: 'Proyek video affiliate tidak ditemukan.', statusCode: 404 };
    }

    const relPath = kind === 'video' ? project.outputVideoPath : project.coverImagePath;
    if (!relPath) {
      return { ok: false, code: 'RENDER_OUTPUT_MISSING', message: 'Video belum selesai dirender.', statusCode: 404 };
    }

    const absPath = resolveSafeStoragePath(relPath);
    if (!fs.existsSync(absPath)) {
      return { ok: false, code: 'ASSET_FILE_MISSING', message: 'Berkas hasil render tidak ditemukan di disk lokal.', statusCode: 404 };
    }

    const slug = project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'affiliate-video';

    return {
      ok: true,
      data: {
        absPath,
        mimeType: kind === 'video' ? 'video/mp4' : 'image/jpeg',
        sizeBytes: fs.statSync(absPath).size,
        downloadFilename: kind === 'video' ? `${slug}-${project.targetMarketplace}.mp4` : `${slug}-cover.jpg`
      }
    };
  },

  async deleteProject(userId: string, projectId: string): Promise<ServiceResult<{ deletedId: string }>> {
    const existing = await prisma.affiliateVideoProject.findFirst({
      where: { id: projectId, userId }
    });
    if (!existing) {
      return { ok: false, code: 'AFFILIATE_PROJECT_NOT_FOUND', message: 'Proyek video affiliate tidak ditemukan.', statusCode: 404 };
    }

    await prisma.affiliateVideoProject.delete({ where: { id: existing.id } });
    try {
      fs.rmSync(resolveSafeStoragePath(`affiliate/renders/${existing.id}`), { recursive: true, force: true });
    } catch {
      // Abaikan jika folder belum dibuat
    }
    return { ok: true, data: { deletedId: existing.id } };
  }
};

async function executeAffiliateProjectRenderJob(userId: string, projectId: string): Promise<void> {
  const project = await prisma.affiliateVideoProject.findFirst({
    where: { id: projectId, userId },
    include: { product: true, talent: true }
  });
  if (!project) return;

  await prisma.affiliateVideoProject.update({
    where: { id: project.id },
    data: { status: 'rendering', renderError: null }
  });

  try {
    const productAssets = safeJsonParse<AffiliateProductAsset[]>(project.product.assetsJson, []);
    const productVisuals: AffiliateRenderVisualSource[] = productAssets
      .map((a) => {
        try {
          return {
            absPath: resolveSafeStoragePath(a.relativePath),
            isVideo: a.role === 'product_video'
          };
        } catch {
          return null;
        }
      })
      .filter((x): x is AffiliateRenderVisualSource => Boolean(x && fs.existsSync(x.absPath)));

    let talentClip: { absPath: string; hasAudio: boolean } | null = null;
    let talentPhotoAbsPath: string | null = null;

    if (project.talent) {
      const clips = safeJsonParse<UgcReferenceClip[]>(project.talent.referenceClipsJson, []);
      if (clips.length > 0) {
        const picked = clips[(project.dayNumber - 1) % clips.length] ?? clips[0];
        const absClip = resolveSafeStoragePath(picked.relativePath);
        if (fs.existsSync(absClip)) {
          talentClip = { absPath: absClip, hasAudio: Boolean(picked.hasAudio) };
        }
      }
      const photoRel = project.talent.faceImagePath || project.talent.bodyImagePath;
      if (photoRel) {
        const absPhoto = resolveSafeStoragePath(photoRel);
        if (fs.existsSync(absPhoto)) {
          talentPhotoAbsPath = absPhoto;
        }
      }
    }

    const result = await renderAffiliateVideoToMp4({
      userId,
      projectId: project.id,
      targetMarketplace: project.targetMarketplace as AffiliateRenderMarketplace,
      ugcTier: project.ugcTier as AffiliateUgcTier,
      layoutMode: project.layoutMode as AffiliateLayoutMode,
      voiceMode: project.voiceMode as AffiliateVoiceMode,
      sfxPackMode: project.sfxPackMode as SfxPackMode,
      targetDurationSec: project.targetDurationSec,
      hookText: project.hookText,
      bodyLines: safeJsonParse<string[]>(project.bodyLinesJson, []),
      ctaText: project.ctaText,
      priceBadgeText: buildPriceBadgeText(project.product),
      talentClip,
      talentPhotoAbsPath,
      productVisuals
    });

    await prisma.affiliateVideoProject.update({
      where: { id: project.id },
      data: {
        status: 'ready',
        outputVideoPath: result.outputVideoRelPath,
        coverImagePath: result.coverImageRelPath,
        outputAssPath: result.outputAssRelPath,
        actualDurationSec: result.actualDurationSec,
        renderDurationMs: result.renderDurationMs,
        renderNote: result.renderNote,
        renderError: null,
        audioQaJson: JSON.stringify(result.audioMixQa)
      }
    });
  } catch (err) {
    await prisma.affiliateVideoProject.update({
      where: { id: project.id },
      data: {
        status: 'failed',
        renderError: err instanceof Error ? err.message.slice(0, 420) : 'Render video affiliate gagal.'
      }
    });
  }
}
