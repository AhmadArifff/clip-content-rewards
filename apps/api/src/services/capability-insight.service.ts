import type {
  BriefCapabilityAudit,
  CreateFeatureInsightInput,
  InsightSourceCampaign,
  ServiceResult,
  UpdateFeatureInsightInput
} from '@clip/shared';
import { prisma } from '../config/prisma.js';
import { loadSystemCapabilitySnapshot } from './system-capability-registry.js';

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function slugifyCapabilityKey(text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned.length >= 2 ? cleaned : `insight_${Date.now()}`;
}

function serializeInsight(
  row: {
    id: string;
    capabilityKey: string;
    title: string;
    category: string;
    severity: string;
    status: string;
    gapSummary: string;
    proposedSolution: string;
    sourceCampaignsJson: string;
    sampleExcerptsJson: string;
    demandCount: number;
    targetMilestone: string | null;
    shippedVersion: string | null;
    userNotes: string | null;
    isManual: boolean;
    lastDetectedAt: Date;
    createdAt: Date;
    updatedAt: Date;
  },
  liveCampaignIds?: Set<string>
) {
  const rawSources = safeJsonParse<InsightSourceCampaign[]>(row.sourceCampaignsJson, []);
  const sourceCampaigns = rawSources.map((src) => ({
    ...src,
    campaignExists: liveCampaignIds ? liveCampaignIds.has(src.campaignId) : true
  }));

  return {
    id: row.id,
    capabilityKey: row.capabilityKey,
    title: row.title,
    category: row.category,
    severity: row.severity,
    status: row.status,
    gapSummary: row.gapSummary,
    proposedSolution: row.proposedSolution,
    sourceCampaigns,
    sampleExcerpts: safeJsonParse<string[]>(row.sampleExcerptsJson, []),
    demandCount: row.demandCount,
    targetMilestone: row.targetMilestone,
    shippedVersion: row.shippedVersion,
    userNotes: row.userNotes,
    isManual: row.isManual,
    lastDetectedAt: row.lastDetectedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  };
}

const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3
};

export const capabilityInsightService = {
  // Sinkronisasi otomatis setiap gap/partial dari audit brief ke backlog feature insights (terdeduplikasi per campaign)
  async syncAuditInsightsForCampaign(params: {
    userId: string;
    campaignId: string;
    campaignTitle: string;
    audit: BriefCapabilityAudit;
  }): Promise<{ syncedCount: number; newInsightsCount: number }> {
    const { userId, campaignId, campaignTitle, audit } = params;
    const actionableFindings = audit.findings.filter((f) => f.status === 'gap' || f.status === 'partial');
    let syncedCount = 0;
    let newInsightsCount = 0;
    const nowIso = new Date().toISOString();

    for (const f of actionableFindings) {
      const existing = await prisma.systemFeatureInsight.findUnique({
        where: {
          userId_capabilityKey: {
            userId,
            capabilityKey: f.capabilityKey
          }
        }
      });

      const gapSummary = [f.systemFact, f.payoutRiskNote].filter(Boolean).join(' ').slice(0, 500);
      const proposedSolution = (
        f.proposedUpgrade ||
        `Tambahkan dukungan penuh untuk ${f.requirementTitle} pada pipeline studio.`
      ).slice(0, 600);

      if (!existing) {
        const sources: InsightSourceCampaign[] = [
          { campaignId, campaignTitle, detectedAt: nowIso }
        ];
        const excerpts = f.briefEvidence.trim() ? [f.briefEvidence.trim()] : [];
        await prisma.systemFeatureInsight.create({
          data: {
            userId,
            capabilityKey: f.capabilityKey,
            title: f.requirementTitle,
            category: f.category,
            severity: f.severity,
            status: 'discovered',
            gapSummary,
            proposedSolution,
            sourceCampaignsJson: JSON.stringify(sources),
            sampleExcerptsJson: JSON.stringify(excerpts),
            demandCount: 1,
            isManual: false,
            lastDetectedAt: new Date()
          }
        });
        syncedCount += 1;
        newInsightsCount += 1;
        continue;
      }

      // Deduplikasi campaign sumber agar scan ulang brief yang sama tidak menggembungkan demandCount
      const prevSources = safeJsonParse<InsightSourceCampaign[]>(existing.sourceCampaignsJson, []);
      const filteredSources = prevSources.filter((s) => s.campaignId !== campaignId);
      const mergedSources: InsightSourceCampaign[] = [
        { campaignId, campaignTitle, detectedAt: nowIso },
        ...filteredSources
      ].slice(0, 25);

      const prevExcerpts = safeJsonParse<string[]>(existing.sampleExcerptsJson, []);
      const nextExcerpt = f.briefEvidence.trim();
      const mergedExcerpts = nextExcerpt && !prevExcerpts.includes(nextExcerpt)
        ? [nextExcerpt, ...prevExcerpts].slice(0, 4)
        : prevExcerpts;

      // Naikkan severity bila temuan terbaru lebih kritis, tetapi jangan timpa status kurasi user (planned/in_progress/shipped)
      const nextSeverity =
        (SEVERITY_ORDER[f.severity] ?? 3) < (SEVERITY_ORDER[existing.severity] ?? 3)
          ? f.severity
          : existing.severity;

      await prisma.systemFeatureInsight.update({
        where: { id: existing.id },
        data: {
          severity: nextSeverity,
          gapSummary: existing.isManual ? existing.gapSummary : gapSummary,
          proposedSolution: existing.isManual ? existing.proposedSolution : proposedSolution,
          sourceCampaignsJson: JSON.stringify(mergedSources),
          sampleExcerptsJson: JSON.stringify(mergedExcerpts),
          demandCount: Math.max(1, mergedSources.length),
          lastDetectedAt: new Date()
        }
      });
      syncedCount += 1;
    }

    const syncedKeys = new Set(actionableFindings.map((f) => f.capabilityKey));
    const snapshot = loadSystemCapabilitySnapshot();
    const supportedKeys = new Set(
      snapshot.engineSpecs.filter((s) => s.status === 'supported').map((s) => s.key)
    );
    // Tandai otomatis insight lama sebagai 'shipped' bila kapabilitasnya kini sudah terakomodir penuh di versi engine terbaru
    const upgradedRows = await prisma.systemFeatureInsight.findMany({
      where: {
        userId,
        status: { in: ['discovered', 'planned', 'in_progress'] }
      }
    });
    for (const row of upgradedRows) {
      if (supportedKeys.has(row.capabilityKey) && !syncedKeys.has(row.capabilityKey)) {
        await prisma.systemFeatureInsight.update({
          where: { id: row.id },
          data: {
            status: 'shipped',
            shippedVersion: snapshot.systemVersion
          }
        });
      }
    }

    return { syncedCount, newInsightsCount };
  },

  async getOverview(userId: string, forceReloadDocs = false): Promise<ServiceResult<unknown>> {
    const registry = loadSystemCapabilitySnapshot(forceReloadDocs);
    const [rows, liveCampaigns] = await Promise.all([
      prisma.systemFeatureInsight.findMany({
        where: { userId },
        orderBy: [{ demandCount: 'desc' }, { lastDetectedAt: 'desc' }]
      }),
      prisma.campaign.findMany({
        where: { userId },
        select: { id: true }
      })
    ]);
    const liveCampaignIds = new Set(liveCampaigns.map((c) => c.id));

    const insights = rows.map((row) => serializeInsight(row, liveCampaignIds)).sort((a, b) => {
      const doneA = a.status === 'shipped' || a.status === 'wont_do' ? 1 : 0;
      const doneB = b.status === 'shipped' || b.status === 'wont_do' ? 1 : 0;
      if (doneA !== doneB) return doneA - doneB;
      const sevDiff = (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3);
      if (sevDiff !== 0) return sevDiff;
      return b.demandCount - a.demandCount;
    });

    const openInsights = insights.filter((i) => i.status === 'discovered' || i.status === 'planned' || i.status === 'in_progress');
    const summary = {
      docsIndexedCount: registry.docsIndexedCount,
      supportedSpecsCount: registry.engineSpecs.filter((s) => s.status === 'supported').length,
      partialSpecsCount: registry.engineSpecs.filter((s) => s.status === 'partial').length,
      gapSpecsCount: registry.engineSpecs.filter((s) => s.status === 'gap').length,
      totalInsights: insights.length,
      discoveredCount: insights.filter((i) => i.status === 'discovered').length,
      plannedCount: insights.filter((i) => i.status === 'planned' || i.status === 'in_progress').length,
      shippedCount: insights.filter((i) => i.status === 'shipped').length,
      criticalOpenCount: openInsights.filter((i) => i.severity === 'critical').length,
      highOpenCount: openInsights.filter((i) => i.severity === 'high').length
    };

    return {
      ok: true,
      data: {
        registry,
        summary,
        insights
      }
    };
  },

  async getAlertSummary(userId: string): Promise<ServiceResult<{ criticalCount: number; openDiscoveredCount: number }>> {
    const openRows = await prisma.systemFeatureInsight.findMany({
      where: {
        userId,
        status: 'discovered'
      },
      select: { severity: true }
    });
    const criticalCount = openRows.filter((r) => r.severity === 'critical').length;
    return {
      ok: true,
      data: {
        criticalCount,
        openDiscoveredCount: openRows.length
      }
    };
  },

  async createManualInsight(userId: string, input: CreateFeatureInsightInput): Promise<ServiceResult<unknown>> {
    const key = slugifyCapabilityKey(input.capabilityKey || input.title);
    const existing = await prisma.systemFeatureInsight.findUnique({
      where: { userId_capabilityKey: { userId, capabilityKey: key } }
    });
    if (existing) {
      return {
        ok: false,
        code: 'INSIGHT_ALREADY_EXISTS',
        message: `Insight dengan kode '${key}' sudah tercatat di Radar Fitur. Silakan perbarui kartu yang sudah ada.`,
        statusCode: 409
      };
    }

    const created = await prisma.systemFeatureInsight.create({
      data: {
        userId,
        capabilityKey: key,
        title: input.title,
        category: input.category,
        severity: input.severity,
        status: input.status,
        gapSummary: input.gapSummary,
        proposedSolution: input.proposedSolution,
        targetMilestone: input.targetMilestone || null,
        userNotes: input.userNotes || null,
        demandCount: 1,
        isManual: true,
        sourceCampaignsJson: '[]',
        sampleExcerptsJson: '[]'
      }
    });

    return { ok: true, data: serializeInsight(created) };
  },

  async updateInsight(
    userId: string,
    insightId: string,
    input: UpdateFeatureInsightInput
  ): Promise<ServiceResult<unknown>> {
    const existing = await prisma.systemFeatureInsight.findFirst({
      where: { id: insightId, userId }
    });
    if (!existing) {
      return {
        ok: false,
        code: 'INSIGHT_NOT_FOUND',
        message: 'Data insight fitur tidak ditemukan.',
        statusCode: 404
      };
    }

    const updated = await prisma.systemFeatureInsight.update({
      where: { id: insightId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.severity !== undefined ? { severity: input.severity } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.gapSummary !== undefined ? { gapSummary: input.gapSummary } : {}),
        ...(input.proposedSolution !== undefined ? { proposedSolution: input.proposedSolution } : {}),
        ...(input.targetMilestone !== undefined ? { targetMilestone: input.targetMilestone || null } : {}),
        ...(input.shippedVersion !== undefined ? { shippedVersion: input.shippedVersion || null } : {}),
        ...(input.userNotes !== undefined ? { userNotes: input.userNotes || null } : {})
      }
    });

    return { ok: true, data: serializeInsight(updated) };
  },

  async deleteInsight(userId: string, insightId: string): Promise<ServiceResult<{ deletedId: string }>> {
    const existing = await prisma.systemFeatureInsight.findFirst({
      where: { id: insightId, userId }
    });
    if (!existing) {
      return {
        ok: false,
        code: 'INSIGHT_NOT_FOUND',
        message: 'Data insight fitur tidak ditemukan.',
        statusCode: 404
      };
    }
    await prisma.systemFeatureInsight.delete({ where: { id: insightId } });
    return { ok: true, data: { deletedId: insightId } };
  },

  async exportMilestoneBlueprint(
    userId: string,
    insightIds?: string[]
  ): Promise<ServiceResult<{ markdown: string; includedCount: number }>> {
    const whereClause = insightIds && insightIds.length > 0
      ? { userId, id: { in: insightIds } }
      : { userId, status: { in: ['discovered', 'planned', 'in_progress'] } };

    const rows = await prisma.systemFeatureInsight.findMany({
      where: whereClause,
      orderBy: [{ demandCount: 'desc' }, { updatedAt: 'desc' }]
    });

    const items = rows.map((r) => serializeInsight(r)).sort((a, b) => {
      const sevDiff = (SEVERITY_ORDER[a.severity] ?? 3) - (SEVERITY_ORDER[b.severity] ?? 3);
      if (sevDiff !== 0) return sevDiff;
      return b.demandCount - a.demandCount;
    });

    const registry = loadSystemCapabilitySnapshot();
    const lines: string[] = [
      `# Usulan Upgrade Versi Berikutnya (Dari Radar Kapabilitas ${registry.systemVersion})`,
      '',
      `Tanggal Ekspor: ${new Date().toISOString().slice(0, 10)}`,
      `Total Insight Terpilih: ${items.length} kebutuhan fitur dari brief nyata`,
      ''
    ];

    if (items.length === 0) {
      lines.push('Belum ada celah fitur aktif untuk diekspor. Seluruh kebutuhan brief saat ini sudah terakomodir.');
    } else {
      items.forEach((item, idx) => {
        const campaignNames = item.sourceCampaigns.map((c) => c.campaignTitle).join(', ') || 'Catatan Manual';
        lines.push(`## ${idx + 1}. [${item.severity.toUpperCase()}] ${item.title}`);
        lines.push(`- **Kode Kapabilitas:** \`${item.capabilityKey}\` | **Kategori:** ${item.category} | **Permintaan:** ${item.demandCount} campaign (${campaignNames})`);
        if (item.targetMilestone) {
          lines.push(`- **Target Milestone:** ${item.targetMilestone}`);
        }
        lines.push(`- **Celah Saat Ini:** ${item.gapSummary}`);
        lines.push(`- **Rencana Solusi:** ${item.proposedSolution}`);
        if (item.sampleExcerpts.length > 0) {
          lines.push(`- **Bukti Kutipan Brief:** "${item.sampleExcerpts[0]}"`);
        }
        if (item.userNotes) {
          lines.push(`- **Catatan Kreator:** ${item.userNotes}`);
        }
        lines.push('');
      });
    }

    return {
      ok: true,
      data: {
        markdown: lines.join('\n'),
        includedCount: items.length
      }
    };
  }
};
