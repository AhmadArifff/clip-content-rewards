import { z } from 'zod';
import {
  type AffiliateAngleCode,
  type AffiliateCategory,
  type AffiliateMarketplace,
  type AffiliateProductBrief,
  type AffiliateRenderMarketplace,
  type AudioMixQa,
  type AuditCheckpointStage,
  type AuditVerdict,
  type RunVirtualTeamAuditInput,
  type ServiceResult,
  type SpawnNextSprintFromAuditInput,
  type StudioWorkspaceId,
  type VirtualTeamRoleCard
} from '@clip/shared';
import { prisma } from '../config/prisma.js';
import {
  auditAffiliateOverclaims,
  computeProductFinancials,
  parseAffiliateProductDeterministic
} from './affiliate-product-parser.service.js';
import {
  compactTextForTokenBudget,
  generateStructuredJsonWithByok,
  getActiveKeyForRole
} from './ai/llm-json.adapter.js';

const USD_TO_IDR_ESTIMATE = 16000;

const STAGE_LABELS: Record<AuditCheckpointStage, string> = {
  pre_flight: 'Pre-Flight (Sebelum Tayang)',
  h1: 'H+1 (24 Jam)',
  h3: 'H+3 (72 Jam)',
  h7: 'H+7 (Minggu 1)',
  h14: 'H+14 (Minggu 2)',
  h30: 'H+30 (Bulanan)'
};

const AiAuditSynthesisSchema = z.object({
  executiveSummary: z.string().min(10).max(420),
  priorityActions: z.array(z.string().min(6).max(200)).min(2).max(4)
});

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function clampScore(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function scoreToStatus(score: number): 'pass' | 'warn' | 'fail' {
  if (score >= 75) return 'pass';
  if (score >= 50) return 'warn';
  return 'fail';
}

function tomorrowLocalDateKey(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysToKey(dateKey: string, delta: number): string {
  const dt = new Date(`${dateKey}T12:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function computeCtrPct(views: number, clicks: number): number {
  if (views <= 0 || clicks <= 0) return 0;
  return Math.min(100, Math.round((clicks / views) * 10000) / 100);
}

function computeCvrPct(clicks: number, orders: number): number {
  if (clicks <= 0 || orders <= 0) return 0;
  return Math.min(100, Math.round((orders / clicks) * 10000) / 100);
}

function serializeAuditRecord(row: {
  id: string;
  workspaceType: string;
  entityId: string;
  parentId: string;
  entityTitle: string;
  parentTitle: string;
  platform: string;
  checkpointStage: string;
  views: number;
  stayedToWatchPct: number | null;
  engagementRatePct: number | null;
  productClicks: number;
  ordersCount: number;
  gmvIdr: number;
  estimatedPayoutIdr: number;
  overallScore: number;
  verdict: string;
  rolesJson: string;
  nextActionsJson: string;
  aiSummary: string | null;
  aiEnhanced: boolean;
  notes: string | null;
  spawnedSprintCount: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  const stage = (row.checkpointStage in STAGE_LABELS ? row.checkpointStage : 'h3') as AuditCheckpointStage;
  return {
    id: row.id,
    workspaceType: (row.workspaceType === 'clipper' ? 'clipper' : 'affiliate') as StudioWorkspaceId,
    entityId: row.entityId,
    parentId: row.parentId,
    entityTitle: row.entityTitle,
    parentTitle: row.parentTitle,
    platform: row.platform,
    checkpointStage: stage,
    checkpointLabel: STAGE_LABELS[stage],
    views: row.views,
    stayedToWatchPct: row.stayedToWatchPct,
    engagementRatePct: row.engagementRatePct,
    productClicks: row.productClicks,
    ordersCount: row.ordersCount,
    gmvIdr: row.gmvIdr,
    ctrPct: computeCtrPct(row.views, row.productClicks),
    cvrPct: computeCvrPct(row.productClicks, row.ordersCount),
    estimatedPayoutIdr: row.estimatedPayoutIdr,
    overallScore: row.overallScore,
    verdict: (row.verdict === 'SCALE' || row.verdict === 'KILL' ? row.verdict : 'ITERATE') as AuditVerdict,
    roles: safeJsonParse<VirtualTeamRoleCard[]>(row.rolesJson, []),
    nextActions: safeJsonParse<string[]>(row.nextActionsJson, []),
    aiSummary: row.aiSummary,
    aiEnhanced: row.aiEnhanced,
    notes: row.notes,
    spawnedSprintCount: row.spawnedSprintCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function buildExploitHookVariant(baseHook: string, variantIndex: number, productTitle: string): string {
  const cleanBase = baseHook.trim().replace(/[.!?]+$/, '');
  const prefixes = [
    `[Iterasi Juara #1] ${cleanBase}`,
    `Masih ragu sama ${productTitle}? ${cleanBase}`,
    `Update pemakaian rutin: ${cleanBase}`,
    `Alasan orang balik lagi ke ${productTitle}: ${cleanBase}`,
    `Ringkasan cepat sebelum promo habis: ${cleanBase}`
  ];
  return (prefixes[variantIndex % prefixes.length] ?? cleanBase).slice(0, 240);
}

export const virtualTeamAuditService = {
  async getAuditOverview(userId: string, workspaceType: StudioWorkspaceId) {
    const recordsRaw = await prisma.virtualTeamAuditRecord.findMany({
      where: { userId, workspaceType },
      orderBy: { updatedAt: 'desc' },
      take: 60
    });
    const records = recordsRaw.map(serializeAuditRecord);

    const latestByEntity = new Map<string, ReturnType<typeof serializeAuditRecord>>();
    const countByEntity = new Map<string, number>();
    for (const r of records) {
      if (!latestByEntity.has(r.entityId)) latestByEntity.set(r.entityId, r);
      countByEntity.set(r.entityId, (countByEntity.get(r.entityId) ?? 0) + 1);
    }

    const entities: Array<{
      entityId: string;
      parentId: string;
      entityTitle: string;
      parentTitle: string;
      platform: string;
      status: string;
      publishStatus: string;
      scheduledDate: string | null;
      deadlineDate: string | null;
      qualityHint: string;
      complianceRisk: 'safe' | 'warning' | 'high_risk';
      detailRoute: string;
      auditCount: number;
      latestAuditId: string | null;
      latestVerdict: AuditVerdict | null;
      latestScore: number | null;
      latestStage: AuditCheckpointStage | null;
      prefillMetrics: {
        views: number;
        stayedToWatchPct: number | null;
        engagementRatePct: number | null;
        productClicks: number;
        ordersCount: number;
        gmvIdr: number;
      };
    }> = [];

    if (workspaceType === 'affiliate') {
      const projects = await prisma.affiliateVideoProject.findMany({
        where: { userId },
        include: {
          product: {
            select: { id: true, title: true, priceIdr: true, promoPriceIdr: true, commissionPct: true }
          }
        },
        orderBy: [{ updatedAt: 'desc' }],
        take: 60
      });

      for (const p of projects) {
        const comp = safeJsonParse<AffiliateProductBrief['overclaimAudit'] | null>(p.complianceAuditJson, null);
        const audio = safeJsonParse<AudioMixQa | null>(p.audioQaJson, null);
        const latest = latestByEntity.get(p.id) ?? null;
        const risk = comp?.riskLevel ?? 'safe';
        const hintParts = [
          p.status === 'ready' ? 'Video Siap' : `Status ${p.status}`,
          audio ? `${audio.integratedLufs ?? '-'} LUFS` : 'Belum diukur audio',
          risk === 'safe' ? 'Compliance Aman' : `Risiko ${risk}`
        ];
        entities.push({
          entityId: p.id,
          parentId: p.productId,
          entityTitle: p.title,
          parentTitle: p.product.title,
          platform: p.targetMarketplace,
          status: p.status,
          publishStatus: p.publishStatus,
          scheduledDate: p.scheduledDate,
          deadlineDate: null,
          qualityHint: hintParts.join(' | '),
          complianceRisk: risk,
          detailRoute: `/affiliate/studio?projectId=${encodeURIComponent(p.id)}`,
          auditCount: countByEntity.get(p.id) ?? 0,
          latestAuditId: latest?.id ?? null,
          latestVerdict: latest?.verdict ?? null,
          latestScore: latest?.overallScore ?? null,
          latestStage: latest?.checkpointStage ?? null,
          prefillMetrics: {
            views: latest?.views ?? 0,
            stayedToWatchPct: latest?.stayedToWatchPct ?? null,
            engagementRatePct: latest?.engagementRatePct ?? null,
            productClicks: latest?.productClicks ?? 0,
            ordersCount: latest?.ordersCount ?? 0,
            gmvIdr: latest?.gmvIdr ?? 0
          }
        });
      }
    } else {
      const clips = await prisma.clip.findMany({
        where: {
          batch: { campaign: { userId } }
        },
        include: {
          batch: {
            include: {
              campaign: { select: { id: true, title: true, deadlineAt: true } }
            }
          },
          versions: { orderBy: { versionNumber: 'desc' }, take: 3 },
          performanceLogs: { orderBy: { updatedAt: 'desc' }, take: 1 }
        },
        orderBy: [{ updatedAt: 'desc' }],
        take: 60
      });

      for (const c of clips) {
        const activeVer =
          c.versions.find((v) => v.id === c.activeVersionId) ?? c.versions[0] ?? null;
        const perf = c.performanceLogs[0] ?? null;
        const latest = latestByEntity.get(c.id) ?? null;
        const scoreBreak = safeJsonParse<{ briefCompliance?: string } | null>(
          activeVer?.scoreBreakdownJson,
          null
        );
        const compliance = activeVer?.briefCompliance ?? scoreBreak?.briefCompliance ?? 'WARN';
        const risk: 'safe' | 'warning' | 'high_risk' =
          compliance === 'PASS' ? 'safe' : compliance === 'FAIL' ? 'high_risk' : 'warning';
        const deadlineDate = c.batch.campaign.deadlineAt
          ? c.batch.campaign.deadlineAt.toISOString().slice(0, 10)
          : null;
        const targetCfg = safeJsonParse<{ platform?: string }>(c.batch.targetConfigJson, {});
        const platform = targetCfg.platform || 'tiktok';
        const computedEr =
          perf && perf.views > 0
            ? Math.round(((perf.likes + perf.comments + perf.shares + perf.saves) / perf.views) * 10000) / 100
            : null;

        const clipScheduledDate = c.scheduledAt ? c.scheduledAt.toISOString().slice(0, 10) : null;
        entities.push({
          entityId: c.id,
          parentId: c.batch.campaign.id,
          entityTitle: c.angleTitle,
          parentTitle: c.batch.campaign.title,
          platform,
          status: c.status,
          publishStatus: c.publishStatus,
          scheduledDate: clipScheduledDate,
          deadlineDate,
          qualityHint: `Skor Viral: ${activeVer?.viralScoreTotal ?? '-'} | Brief: ${compliance}`,
          complianceRisk: risk,
          detailRoute: `/clips/${c.id}`,
          auditCount: countByEntity.get(c.id) ?? 0,
          latestAuditId: latest?.id ?? null,
          latestVerdict: latest?.verdict ?? null,
          latestScore: latest?.overallScore ?? null,
          latestStage: latest?.checkpointStage ?? null,
          prefillMetrics: {
            views: latest?.views ?? perf?.views ?? 0,
            stayedToWatchPct: latest?.stayedToWatchPct ?? perf?.stayedToWatchPct ?? null,
            engagementRatePct: latest?.engagementRatePct ?? computedEr,
            productClicks: latest?.productClicks ?? 0,
            ordersCount: latest?.ordersCount ?? 0,
            gmvIdr: latest?.gmvIdr ?? 0
          }
        });
      }
    }

    // Ringkasan KPI berbasis audit terbaru per entitas agar tidak terhitung ganda
    const latestList = Array.from(latestByEntity.values());
    const scaleCount = latestList.filter((r) => r.verdict === 'SCALE').length;
    const iterateCount = latestList.filter((r) => r.verdict === 'ITERATE').length;
    const killCount = latestList.filter((r) => r.verdict === 'KILL').length;
    const avgScore =
      latestList.length > 0
        ? Math.round(latestList.reduce((acc, r) => acc + r.overallScore, 0) / latestList.length)
        : 0;
    const totalEstimatedPayoutIdr = latestList.reduce((acc, r) => acc + r.estimatedPayoutIdr, 0);
    const totalGmvIdr = latestList.reduce((acc, r) => acc + r.gmvIdr, 0);

    return {
      ok: true as const,
      data: {
        workspaceType,
        summary: {
          totalEntities: entities.length,
          auditedCount: latestList.length,
          scaleCount,
          iterateCount,
          killCount,
          avgScore,
          totalEstimatedPayoutIdr,
          totalGmvIdr
        },
        entities,
        records
      }
    };
  },

  async evaluateVirtualTeamAudit(
    userId: string,
    input: RunVirtualTeamAuditInput
  ): Promise<ServiceResult<ReturnType<typeof serializeAuditRecord>>> {
    const views = Math.max(0, input.views ?? 0);
    const productClicks = Math.max(0, input.productClicks ?? 0);
    const ordersCount = Math.max(0, input.ordersCount ?? 0);
    const gmvIdr = Math.max(0, input.gmvIdr ?? 0);
    const stayedPct = typeof input.stayedToWatchPct === 'number' ? input.stayedToWatchPct : null;
    const erPct = typeof input.engagementRatePct === 'number' ? input.engagementRatePct : null;
    const stage = input.checkpointStage;
    const isEarlyStage = stage === 'pre_flight' || stage === 'h1';

    // Ambil audit sebelumnya pada entitas yang sama untuk deteksi tren naik/turun
    const previousRecord = await prisma.virtualTeamAuditRecord.findFirst({
      where: { userId, workspaceType: input.workspaceType, entityId: input.entityId },
      orderBy: { createdAt: 'desc' }
    });

    let parentId = '';
    let entityTitle = '';
    let parentTitle = '';
    let platform = '';
    let hasHardComplianceFail = false;
    let estimatedPayoutIdr = 0;

    let creativeCard: VirtualTeamRoleCard;
    let editorCard: VirtualTeamRoleCard;
    let growthCard: VirtualTeamRoleCard;
    let revenueCard: VirtualTeamRoleCard;

    if (input.workspaceType === 'affiliate') {
      const project = await prisma.affiliateVideoProject.findFirst({
        where: { id: input.entityId, userId },
        include: { product: true }
      });
      if (!project) {
        return {
          ok: false,
          code: 'AUDIT_ENTITY_NOT_FOUND',
          message: 'Proyek video affiliate tidak ditemukan untuk diaudit.',
          statusCode: 404
        };
      }

      parentId = project.productId;
      entityTitle = project.title;
      parentTitle = project.product.title;
      platform = project.targetMarketplace;

      const bodyLines = safeJsonParse<string[]>(project.bodyLinesJson, []);
      const compliance = auditAffiliateOverclaims(
        [project.hookText, ...bodyLines, project.ctaText].join('\n'),
        project.targetMarketplace as AffiliateRenderMarketplace
      );
      const audioQa = safeJsonParse<AudioMixQa | null>(project.audioQaJson, null);
      hasHardComplianceFail = compliance.riskLevel === 'high_risk';

      // Cek kejenuhan angle pada produk yang sama dalam 7 hari terakhir
      const sameAngleCount = await prisma.affiliateVideoProject.count({
        where: {
          userId,
          productId: project.productId,
          angleCode: project.angleCode,
          createdAt: { gte: new Date(Date.now() - 7 * 86400_000) }
        }
      });

      // 1. Creative & Hook Strategist
      let cScore = 68;
      const cFindings: string[] = [];
      if (project.hookText.trim().length >= 18 && project.hookText.trim().length <= 130) {
        cScore += 10;
        cFindings.push(`Hook 3 detik ringkas (${project.hookText.trim().length} karakter) dan langsung terbaca.`);
      } else {
        cScore -= 8;
        cFindings.push(`Panjang hook (${project.hookText.trim().length} karakter) kurang ideal; target 20-120 karakter.`);
      }
      if (sameAngleCount >= 4) {
        cScore -= 10;
        cFindings.push(`Sudut ${project.angleCode} sudah dipakai ${sameAngleCount}x minggu ini (mulai jenuh).`);
      } else {
        cScore += 6;
        cFindings.push(`Sudut ${project.angleCode} masih segar (${sameAngleCount}x dipakai 7 hari terakhir).`);
      }
      if (stayedPct !== null) {
        if (stayedPct >= 60) {
          cScore += 14;
          cFindings.push(`Retensi 3 detik sangat kuat (${stayedPct.toFixed(1)}%).`);
        } else if (stayedPct >= 42) {
          cScore += 5;
          cFindings.push(`Retensi 3 detik cukup baik (${stayedPct.toFixed(1)}%).`);
        } else {
          cScore -= 14;
          cFindings.push(`Retensi 3 detik lemah (${stayedPct.toFixed(1)}%), penonton cepat skip.`);
        }
      }
      cScore = clampScore(cScore);
      creativeCard = {
        roleId: 'creative_strategist',
        roleTitle: 'Creative & Hook Strategist',
        score: cScore,
        status: scoreToStatus(cScore),
        headline:
          cScore >= 75
            ? 'Hook awal & variasi sudut jualan kuat menahan perhatian'
            : 'Perlu penajaman hook 3 detik pertama atau rotasi sudut konten',
        findings: cFindings,
        recommendation:
          cScore >= 75
            ? 'Pertahankan pola kalimat pembuka ini sebagai jangkar Exploit (70%) di sprint berikutnya.'
            : 'Ganti kalimat 2 detik awal menjadi masalah spesifik pembeli + tunjukkan produk di frame ke-0.'
      };

      // 2. Editor & Compliance QA
      let eScore = 76;
      const eFindings: string[] = [];
      if (compliance.riskLevel === 'high_risk') {
        eScore = 25;
        eFindings.push(`PELANGGARAN TINGGI: ${compliance.safeSummary}`);
      } else if (compliance.riskLevel === 'warning') {
        eScore -= 14;
        eFindings.push(`Peringatan klaim: ${compliance.safeSummary}`);
      } else {
        eScore += 12;
        eFindings.push(`Naskah bersih dari overclaim BPOM/medis & bebas salah sebut kompetitor (${platform}).`);
      }

      if (project.status === 'ready' && project.outputVideoPath) {
        eScore += 8;
        eFindings.push(`Video 9:16 sudah dirender dengan Safe-Zone keranjang khusus ${platform}.`);
      } else {
        eScore -= 12;
        eFindings.push(`Video belum selesai dirender (status: ${project.status}).`);
      }

      if (audioQa) {
        if (audioQa.verdict === 'optimal' || audioQa.verdict === 'mute_verified') {
          eScore += 6;
          eFindings.push(`Audio QA BS.1770 lulus (${audioQa.verdict}: ${audioQa.integratedLufs ?? '-'} LUFS).`);
        } else {
          eScore -= 10;
          eFindings.push(`Audio QA butuh perhatian (${audioQa.summaryNote}).`);
        }
      } else {
        eFindings.push('Belum ada telemetri BS.1770 (lakukan render terlebih dahulu).');
      }
      eScore = clampScore(eScore);
      editorCard = {
        roleId: 'editor_qa',
        roleTitle: 'Editor & Compliance QA',
        score: eScore,
        status: scoreToStatus(eScore),
        headline:
          compliance.riskLevel === 'high_risk'
            ? 'DITAHAN: Terdapat risiko overclaim/kompetitor berbahaya'
            : eScore >= 75
              ? 'Fisik video, audio BS.1770, & kepatuhan marketplace aman tayang'
              : 'Ada celah teknis atau peringatan klaim yang perlu dirapikan',
        findings: eFindings,
        recommendation:
          compliance.riskLevel === 'high_risk'
            ? 'Buka Studio Affiliate, hapus frasa overclaim/kompetitor, lalu render ulang sebelum scale.'
            : 'Pertahankan preset Safe-Zone keranjang dan normalisasi loudness BS.1770 saat render batch.'
      };

      // 3. Algorithm & Growth Analyst
      const ctrPct = computeCtrPct(views, productClicks);
      const cvrPct = computeCvrPct(productClicks, ordersCount);
      let gScore = stage === 'pre_flight' ? 72 : 55;
      const gFindings: string[] = [];

      if (stage === 'pre_flight') {
        gFindings.push('Tahap Pre-Flight: belum ada metrik distribusi tayang; siap dipantau di H+1 & H+3.');
      } else {
        gFindings.push(`Checkpoint ${STAGE_LABELS[stage]}: ${views.toLocaleString('id-ID')} views, CTR keranjang ${ctrPct}%, CVR order ${cvrPct}%.`);
        if (views >= 5000) gScore += 18;
        else if (views >= 1500) gScore += 10;
        else if (views >= 400) gScore += 4;
        else if (!isEarlyStage) gScore -= 16;

        if (ctrPct >= 3.0) {
          gScore += 18;
          gFindings.push(`CTR klik keranjang ${ctrPct}% di atas ambang sehat (>= 3%).`);
        } else if (ctrPct >= 1.5) {
          gScore += 8;
          gFindings.push(`CTR klik keranjang ${ctrPct}% moderat; CTA keranjang bisa diperjelas.`);
        } else if (views >= 500) {
          gScore -= 12;
          gFindings.push(`CTR klik keranjang rendah (${ctrPct}%) meski views sudah berjalan.`);
        }

        if (cvrPct >= 3.0 || ordersCount >= 5) {
          gScore += 14;
          gFindings.push(`Konversi pembelian kuat (${ordersCount} order, CVR ${cvrPct}%).`);
        } else if (ordersCount >= 1) {
          gScore += 6;
          gFindings.push(`Sudah menghasilkan ${ordersCount} order awal.`);
        }

        if (previousRecord && views > previousRecord.views) {
          gScore += 6;
          gFindings.push(`Tren tumbuh positif (+${(views - previousRecord.views).toLocaleString('id-ID')} views sejak ${STAGE_LABELS[(previousRecord.checkpointStage as AuditCheckpointStage) || 'h1']}).`);
        }
      }
      gScore = clampScore(gScore);
      growthCard = {
        roleId: 'growth_analyst',
        roleTitle: 'Algorithm & Growth Analyst',
        score: gScore,
        status: scoreToStatus(gScore),
        headline:
          stage === 'pre_flight'
            ? 'Siap uji distribusi H+1 dan H+3'
            : gScore >= 75
              ? 'Sinyal algoritma & minat klik keranjang melaju positif'
              : 'Distribusi atau rasio klik keranjang masih perlu dorongan',
        findings: gFindings,
        recommendation:
          ctrPct < 2.0 && views >= 400
            ? 'Perkuat arahan CTA visual menunjuk keranjang dan tambahkan badge harga promo di detik ke-3.'
            : 'Catat ulang performa pada checkpoint berikutnya agar kurva 7 hari terbaca penuh.'
      };

      // 4. Revenue & Sprint Manager
      const fin = computeProductFinancials({
        priceIdr: project.product.priceIdr,
        promoPriceIdr: project.product.promoPriceIdr,
        commissionPct: project.product.commissionPct
      });
      const commPct = project.product.commissionPct ?? 0;
      if (gmvIdr > 0 && commPct > 0) {
        estimatedPayoutIdr = Math.round((gmvIdr * commPct) / 100);
      } else if (ordersCount > 0 && fin.estimatedCommissionIdr) {
        estimatedPayoutIdr = ordersCount * fin.estimatedCommissionIdr;
      }

      let rScore = Math.round(cScore * 0.25 + eScore * 0.25 + gScore * 0.35 + (ordersCount > 0 ? 15 : 8));
      if (estimatedPayoutIdr >= 100_000) rScore += 10;
      else if (estimatedPayoutIdr > 0) rScore += 5;
      if (hasHardComplianceFail) rScore = Math.min(rScore, 42);
      rScore = clampScore(rScore);

      const rFindings: string[] = [
        estimatedPayoutIdr > 0
          ? `Estimasi komisi terhitung: Rp${estimatedPayoutIdr.toLocaleString('id-ID')} (${ordersCount} order, GMV Rp${gmvIdr.toLocaleString('id-ID')}).`
          : `Belum ada komisi tercatat (estimasi per order produk ini: Rp${(fin.estimatedCommissionIdr ?? 0).toLocaleString('id-ID')}).`
      ];
      if (isEarlyStage && !hasHardComplianceFail) {
        rFindings.push('Early-Stage Guard aktif: konten Pre-Flight/H+1 tidak langsung divonis KILL agar algoritma diberi napas 72 jam.');
      }

      revenueCard = {
        roleId: 'revenue_manager',
        roleTitle: 'Revenue & Sprint Manager',
        score: rScore,
        status: scoreToStatus(rScore),
        headline: hasHardComplianceFail
          ? 'Tahan scaling sampai naskah bebas overclaim'
          : rScore >= 76
            ? 'Layak SCALE: Gandakan sudut ini ke Sprint 7 Hari berikutnya (70/30)'
            : rScore >= 48 || isEarlyStage
              ? 'ITERATE: Uji variasi hook baru dan pantau hingga H+3/H+7'
              : 'KILL: Hentikan angle ini dan alihkan slot jadwal ke sudut produk lain',
        findings: rFindings,
        recommendation: hasHardComplianceFail
          ? 'Perbaiki naskah overclaim di Studio Affiliate sebelum menggandakan sprint.'
          : rScore >= 76
            ? 'Klik tombol "Susun Sprint 7 Hari Berikutnya (70/30)" untuk memproduksi 5 variasi Exploit + 2 Explore.'
            : 'Ubah sudut jualan (misal dari review umum ke FAQ keberatan harga atau perbandingan sebelum/sesudah).'
      };
    } else {
      // WORKSPACE CLIPPER CONTENT REWARDS
      const clip = await prisma.clip.findFirst({
        where: { id: input.entityId, batch: { campaign: { userId } } },
        include: {
          batch: { include: { campaign: true } },
          versions: { orderBy: { versionNumber: 'desc' }, take: 3 }
        }
      });
      if (!clip) {
        return {
          ok: false,
          code: 'AUDIT_ENTITY_NOT_FOUND',
          message: 'Klip campaign tidak ditemukan untuk diaudit.',
          statusCode: 404
        };
      }

      const activeVer = clip.versions.find((v) => v.id === clip.activeVersionId) ?? clip.versions[0] ?? null;
      const targetCfg = safeJsonParse<{ platform?: string }>(clip.batch.targetConfigJson, {});
      const scoreBreak = safeJsonParse<{ briefCompliance?: string } | null>(
        activeVer?.scoreBreakdownJson,
        null
      );
      const impactCritique = safeJsonParse<{ audioMixQa?: AudioMixQa | null } | null>(
        activeVer?.impactCritiqueJson,
        null
      );
      const audioQa = impactCritique?.audioMixQa ?? null;
      const deadlineDate = clip.batch.campaign.deadlineAt
        ? clip.batch.campaign.deadlineAt.toISOString().slice(0, 10)
        : null;
      const clipScheduledDate = clip.scheduledAt ? clip.scheduledAt.toISOString().slice(0, 10) : null;
      const isAfterDeadline = Boolean(
        deadlineDate && clipScheduledDate && clipScheduledDate > deadlineDate
      );

      parentId = clip.batch.campaign.id;
      entityTitle = clip.angleTitle;
      parentTitle = clip.batch.campaign.title;
      platform = targetCfg.platform || 'tiktok';
      const briefCompliance = activeVer?.briefCompliance ?? scoreBreak?.briefCompliance ?? 'WARN';
      hasHardComplianceFail = briefCompliance === 'FAIL' || isAfterDeadline;

      // 1. Creative & Hook Strategist
      const viralScore = activeVer?.viralScoreTotal ?? 65;
      let cScore = Math.round(viralScore * 0.75 + 15);
      const cFindings: string[] = [`Skor Viral Studio: ${viralScore}/100 untuk sudut "${clip.angleTitle}".`];
      if (stayedPct !== null) {
        if (stayedPct >= 60) {
          cScore += 12;
          cFindings.push(`Retensi 3 detik kuat (${stayedPct.toFixed(1)}%).`);
        } else if (stayedPct < 40) {
          cScore -= 15;
          cFindings.push(`Retensi 3 detik rendah (${stayedPct.toFixed(1)}%); banyak penonton swipe.`);
        } else {
          cFindings.push(`Retensi 3 detik sedang (${stayedPct.toFixed(1)}%).`);
        }
      }
      cScore = clampScore(cScore);
      creativeCard = {
        roleId: 'creative_strategist',
        roleTitle: 'Creative & Hook Strategist',
        score: cScore,
        status: scoreToStatus(cScore),
        headline: cScore >= 75 ? 'Hook & struktur cerita klip kuat' : 'Hook pembuka klip masih bisa dipertajam',
        findings: cFindings,
        recommendation:
          cScore >= 75
            ? 'Gunakan gaya pacing & hook ini untuk variasi batch berikutnya di campaign yang sama.'
            : 'Buka Clip Inspector Tab Edit Prompt untuk memadatkan 3 detik awal langsung ke momen klimaks.'
      };

      // 2. Editor & Compliance QA
      let eScore = briefCompliance === 'PASS' ? 88 : briefCompliance === 'FAIL' ? 30 : 65;
      const eFindings: string[] = [`Kepatuhan Brief Campaign: ${briefCompliance}.`];
      if (isAfterDeadline) {
        eScore = Math.min(eScore, 35);
        eFindings.push(`BAHAYA TENGGAT: Jadwal tayang (${clipScheduledDate}) melewati tenggat campaign (${deadlineDate}).`);
      } else if (deadlineDate) {
        eFindings.push(`Aman terhadap tenggat campaign (${deadlineDate}).`);
      }
      if (audioQa) {
        if (audioQa.verdict === 'optimal' || audioQa.verdict === 'mute_verified') {
          eScore += 8;
          eFindings.push(`Audio QA BS.1770 lulus (${audioQa.verdict}: ${audioQa.integratedLufs ?? '-'} LUFS).`);
        } else {
          eScore -= 12;
          eFindings.push(`Audio QA bermasalah: ${audioQa.summaryNote}`);
        }
      }
      eScore = clampScore(eScore);
      editorCard = {
        roleId: 'editor_qa',
        roleTitle: 'Editor & Compliance QA',
        score: eScore,
        status: scoreToStatus(eScore),
        headline: hasHardComplianceFail
          ? 'Risiko gagal cair payout (brief/tenggat)'
          : 'Klip patuh aturan brief, safe-zone, dan audio QA',
        findings: eFindings,
        recommendation: isAfterDeadline
          ? 'Segera geser jadwal klip di /calendar ke tanggal sebelum tenggat campaign!'
          : briefCompliance === 'FAIL'
            ? 'Perbaiki syarat brief yang gagal melalui Tab Edit Prompt sebelum upload.'
            : 'Kualitas teknis sudah memenuhi syarat submit Content Rewards.'
      };

      // 3. Algorithm & Growth Analyst
      let gScore = stage === 'pre_flight' ? 74 : 58;
      const gFindings: string[] = [];
      if (stage === 'pre_flight') {
        gFindings.push('Pre-Flight Clipper: siap dipublikasikan dan dipantau pada H+1/H+3/H+7.');
      } else {
        gFindings.push(`Checkpoint ${STAGE_LABELS[stage]}: ${views.toLocaleString('id-ID')} views, ER ${erPct ?? 0}%.`);
        if (views >= 10_000) gScore += 22;
        else if (views >= 2_000) gScore += 14;
        else if (views >= 500) gScore += 5;
        else if (!isEarlyStage) gScore -= 18;

        if (erPct !== null) {
          if (erPct >= 5) {
            gScore += 16;
            gFindings.push(`Engagement Rate sangat sehat (${erPct.toFixed(2)}% >= 5%).`);
          } else if (erPct >= 2.5) {
            gScore += 8;
            gFindings.push(`Engagement Rate moderat (${erPct.toFixed(2)}%).`);
          } else {
            gScore -= 10;
            gFindings.push(`Engagement Rate rendah (${erPct.toFixed(2)}%); perkuat pertanyaan di pinned comment.`);
          }
        }
        if (previousRecord && views > previousRecord.views) {
          gScore += 6;
          gFindings.push(`Views meningkat +${(views - previousRecord.views).toLocaleString('id-ID')} dibanding audit sebelumnya.`);
        }
      }
      gScore = clampScore(gScore);
      growthCard = {
        roleId: 'growth_analyst',
        roleTitle: 'Algorithm & Growth Analyst',
        score: gScore,
        status: scoreToStatus(gScore),
        headline: gScore >= 75 ? 'Dorongan FYP & retensi organik kuat' : 'Jangkauan organik masih perlu pemicu interaksi',
        findings: gFindings,
        recommendation: 'Tempel pinned comment pemicu diskusi dari Upload Playbook dan pantau kembali di H+3/H+7.'
      };

      // 4. Revenue & Sprint Manager
      const cpmUsd = input.estimatedCpmUsd ?? 0;
      if (views > 0 && cpmUsd > 0) {
        estimatedPayoutIdr = Math.round((views / 1000) * cpmUsd * USD_TO_IDR_ESTIMATE);
      }
      let rScore = Math.round(cScore * 0.25 + eScore * 0.3 + gScore * 0.45);
      if (hasHardComplianceFail) rScore = Math.min(rScore, 42);
      rScore = clampScore(rScore);
      const rFindings: string[] = [
        estimatedPayoutIdr > 0
          ? `Proyeksi CPM transparan: Rp${estimatedPayoutIdr.toLocaleString('id-ID')} (${views.toLocaleString('id-ID')} views x $${cpmUsd}/1k x Rp16.000).`
          : views >= 2000
            ? `Sudah melampaui ambang umum 2.000 views submit payout (isi estimasi CPM USD bila ingin simulasi Rupiah).`
            : 'Belum mencapai ambang 2.000 views submit payout.'
      ];
      if (isEarlyStage && !hasHardComplianceFail) {
        rFindings.push('Early-Stage Guard aktif: klip Pre-Flight/H+1 diberi ruang evaluasi minimal hingga H+3.');
      }

      revenueCard = {
        roleId: 'revenue_manager',
        roleTitle: 'Revenue & Sprint Manager',
        score: rScore,
        status: scoreToStatus(rScore),
        headline: hasHardComplianceFail
          ? 'Tahan submit: bereskan brief/tenggat terlebih dahulu'
          : rScore >= 76
            ? 'SCALE: Buat batch variasi serupa dan ajukan klaim payout'
            : rScore >= 48 || isEarlyStage
              ? 'ITERATE: Perbaiki hook atau uji slot jam lain di Kalender'
              : 'KILL: Ganti angle klip baru pada campaign ini',
        findings: rFindings,
        recommendation:
          rScore >= 76
            ? 'Tandai Final, simpan bukti screen-record di Tab Autopsi, dan buat 3 variasi serupa sebelum tenggat.'
            : 'Buka Clip Inspector untuk memotong awal video lebih cepat atau ubah teks hook.'
      };
    }

    const roles: VirtualTeamRoleCard[] = [creativeCard, editorCard, growthCard, revenueCard];
    const overallScore = clampScore(
      creativeCard.score * 0.25 +
        editorCard.score * 0.25 +
        growthCard.score * 0.25 +
        revenueCard.score * 0.25
    );

    let verdict: AuditVerdict = 'ITERATE';
    if (hasHardComplianceFail) {
      verdict = isEarlyStage ? 'ITERATE' : overallScore < 45 ? 'KILL' : 'ITERATE';
    } else if (overallScore >= 76) {
      verdict = 'SCALE';
    } else if (overallScore < 48 && !isEarlyStage) {
      verdict = 'KILL';
    } else {
      verdict = 'ITERATE';
    }

    let nextActions: string[] = roles.map((r) => `[${r.roleTitle}] ${r.recommendation}`);
    let aiSummary: string | null = null;
    let aiEnhanced = false;

    // Opsional Opt-In AI BYOK (maks 1 panggilan ringkas, tidak pernah jalan otomatis)
    if (input.useAi) {
      const activeKey = await getActiveKeyForRole(userId, 'brain');
      if (activeKey) {
        const prompt = compactTextForTokenBudget(
          [
            `Ringkas rapat 4 peran Tim Audit Virtual (${input.workspaceType}) untuk "${entityTitle}" (${platform}, tahap ${STAGE_LABELS[stage]}).`,
            `Vonis deterministik: ${verdict} (${overallScore}/100). Views=${views}, Klik=${productClicks}, Order=${ordersCount}, EstPayout=Rp${estimatedPayoutIdr}.`,
            `Temuan 4 peran: ${roles.map((r) => `${r.roleTitle}(${r.score}): ${r.headline}`).join(' | ')}`,
            'Keluarkan JSON ketat { executiveSummary, priorityActions (2-4 langkah konkret bahasa Indonesia, tanpa em-dash, tanpa basa-basi) }.'
          ].join('\n'),
          1400
        );
        try {
          const aiRes = await generateStructuredJsonWithByok({
            key: activeKey,
            systemPrompt:
              'Kamu adalah koordinator rapat 4 peran agensi konten. Jawab ketat JSON dalam bahasa Indonesia praktis tanpa em-dash.',
            userPrompt: prompt,
            maxOutputTokens: 420
          });
          const parsedAi = AiAuditSynthesisSchema.safeParse(aiRes.json);
          if (parsedAi.success) {
            aiSummary = parsedAi.data.executiveSummary.replace(/\u2014/g, '-');
            nextActions = parsedAi.data.priorityActions.map((a) => a.replace(/\u2014/g, '-'));
            aiEnhanced = true;
          }
        } catch {
          // Fallback diam-diam ke hasil deterministik $0
        }
      }
    }

    const created = await prisma.virtualTeamAuditRecord.create({
      data: {
        userId,
        workspaceType: input.workspaceType,
        entityId: input.entityId,
        parentId,
        entityTitle,
        parentTitle,
        platform,
        checkpointStage: stage,
        views,
        stayedToWatchPct: stayedPct,
        engagementRatePct: erPct,
        productClicks,
        ordersCount,
        gmvIdr,
        estimatedPayoutIdr,
        overallScore,
        verdict,
        rolesJson: JSON.stringify(roles),
        nextActionsJson: JSON.stringify(nextActions),
        aiSummary,
        aiEnhanced,
        notes: input.notes ?? null
      }
    });

    return { ok: true, data: serializeAuditRecord(created) };
  },

  async spawnNextSprintFromAudit(
    userId: string,
    auditId: string,
    input: SpawnNextSprintFromAuditInput
  ): Promise<
    ServiceResult<{
      auditId: string;
      createdCount: number;
      exploitCount: number;
      exploreCount: number;
      startDate: string;
      projects: Array<{ id: string; title: string; angleCode: string; scheduledDate: string | null }>;
    }>
  > {
    const audit = await prisma.virtualTeamAuditRecord.findFirst({
      where: { id: auditId, userId }
    });
    if (!audit) {
      return {
        ok: false,
        code: 'AUDIT_RECORD_NOT_FOUND',
        message: 'Catatan rapat audit tidak ditemukan.',
        statusCode: 404
      };
    }

    if (audit.workspaceType !== 'affiliate') {
      return {
        ok: false,
        code: 'AUDIT_SPAWN_AFFILIATE_ONLY',
        message: 'Pembuatan otomatis Sprint 7 Hari berlaku untuk proyek Affiliate. Untuk Clipper, buka Studio Campaign.',
        statusCode: 400
      };
    }

    const sourceProject = await prisma.affiliateVideoProject.findFirst({
      where: { id: audit.entityId, userId },
      include: { product: true }
    });
    if (!sourceProject) {
      return {
        ok: false,
        code: 'AUDIT_SOURCE_PROJECT_MISSING',
        message: 'Proyek video affiliate sumber sudah dihapus.',
        statusCode: 404
      };
    }

    const sourceBody = safeJsonParse<string[]>(sourceProject.bodyLinesJson, []);
    const compliance = auditAffiliateOverclaims(
      [sourceProject.hookText, ...sourceBody, sourceProject.ctaText].join('\n'),
      sourceProject.targetMarketplace as AffiliateRenderMarketplace
    );
    if (compliance.riskLevel === 'high_risk') {
      return {
        ok: false,
        code: 'AUDIT_SPAWN_COMPLIANCE_BLOCKED',
        message: `Gagal menggandakan sprint: naskah sumber masih berisiko overclaim/kompetitor (${compliance.safeSummary}). Rapikan dulu di Studio Affiliate.`,
        statusCode: 400,
        details: compliance
      };
    }

    const parsedBrief =
      safeJsonParse<AffiliateProductBrief | null>(sourceProject.product.parsedBriefJson, null) ??
      parseAffiliateProductDeterministic({
        title: sourceProject.product.title,
        brandName: sourceProject.product.brandName,
        marketplace: sourceProject.product.marketplace as AffiliateMarketplace,
        category: sourceProject.product.category as AffiliateCategory,
        priceIdr: sourceProject.product.priceIdr,
        promoPriceIdr: sourceProject.product.promoPriceIdr,
        commissionPct: sourceProject.product.commissionPct,
        rawDescription: sourceProject.product.rawDescription
      });

    const startDate = input.startDate || tomorrowLocalDateKey();
    const defaultSlot = input.defaultSlot || '19:00-21:00 WIB';
    const exploreAngles = parsedBrief.hookAngles7Days.filter(
      (a) => a.angleCode !== sourceProject.angleCode
    );
    const createdSummary: Array<{ id: string; title: string; angleCode: string; scheduledDate: string | null }> = [];

    // 70/30 Strategy: 5 Exploit (variasi sudut pemenang) + 2 Explore (sudut segar produk)
    for (let i = 0; i < 7; i++) {
      const isExploit = i < 5;
      const scheduledDate = addDaysToKey(startDate, i);
      const explorePick = exploreAngles[(i - 5) % Math.max(1, exploreAngles.length)] ?? parsedBrief.hookAngles7Days[0];

      const angleCode = (isExploit ? sourceProject.angleCode : explorePick.angleCode) as AffiliateAngleCode;
      const hookText = isExploit
        ? buildExploitHookVariant(sourceProject.hookText, i, sourceProject.product.title)
        : explorePick.hookLine;
      const title = isExploit
        ? `Sprint 70% Exploit H${i + 1} - ${sourceProject.product.title}`.slice(0, 155)
        : `Sprint 30% Explore (${explorePick.angleLabel}) - ${sourceProject.product.title}`.slice(0, 155);
      const bodyLines = sourceBody.length > 0 ? sourceBody : parsedBrief.uspPoints.slice(0, 3);
      const itemCompliance = auditAffiliateOverclaims(
        [hookText, ...bodyLines, sourceProject.ctaText].join('\n'),
        sourceProject.targetMarketplace as AffiliateRenderMarketplace
      );

      const created = await prisma.affiliateVideoProject.create({
        data: {
          userId,
          productId: sourceProject.productId,
          talentId: sourceProject.talentId,
          targetMarketplace: sourceProject.targetMarketplace,
          angleCode,
          dayNumber: i + 1,
          ugcTier: sourceProject.ugcTier,
          layoutMode: sourceProject.layoutMode,
          voiceMode: sourceProject.voiceMode,
          sfxPackMode: sourceProject.sfxPackMode,
          targetDurationSec: sourceProject.targetDurationSec,
          title,
          hookText,
          bodyLinesJson: JSON.stringify(bodyLines),
          ctaText: sourceProject.ctaText,
          complianceAuditJson: JSON.stringify(itemCompliance),
          status: 'draft',
          scheduledDate,
          scheduledSlot: defaultSlot,
          publishStatus: 'scheduled',
          calendarNote: `Lahir dari Audit ${audit.verdict} (${STAGE_LABELS[(audit.checkpointStage as AuditCheckpointStage) || 'h3']})`
        }
      });

      createdSummary.push({
        id: created.id,
        title: created.title,
        angleCode: created.angleCode,
        scheduledDate: created.scheduledDate
      });
    }

    await prisma.virtualTeamAuditRecord.update({
      where: { id: audit.id },
      data: { spawnedSprintCount: audit.spawnedSprintCount + createdSummary.length }
    });

    return {
      ok: true,
      data: {
        auditId: audit.id,
        createdCount: createdSummary.length,
        exploitCount: 5,
        exploreCount: 2,
        startDate,
        projects: createdSummary
      }
    };
  },

  async deleteAuditRecord(userId: string, auditId: string): Promise<ServiceResult<{ deletedId: string }>> {
    const existing = await prisma.virtualTeamAuditRecord.findFirst({
      where: { id: auditId, userId }
    });
    if (!existing) {
      return {
        ok: false,
        code: 'AUDIT_RECORD_NOT_FOUND',
        message: 'Catatan audit tidak ditemukan.',
        statusCode: 404
      };
    }
    await prisma.virtualTeamAuditRecord.delete({ where: { id: existing.id } });
    return { ok: true, data: { deletedId: existing.id } };
  }
};
