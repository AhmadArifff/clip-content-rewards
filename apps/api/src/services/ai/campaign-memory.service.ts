import {
  CampaignLearningPlaybookDataSchema,
  type CampaignLearningPlaybookData,
  type CampaignPlaybookRule,
  type EdlDocument
} from '@clip/shared';
import { prisma } from '../../config/prisma.js';

const MIN_SAMPLES_STRONG_RULE = 3;
const PROVEN_SAMPLES_THRESHOLD = 5;
const DEFAULT_EXPLORATION_RATIO_PCT = 30;

interface PatternAccumulator {
  pattern: string;
  sampleCount: number;
  totalViews: number;
  evidences: string[];
}

function addPattern(map: Map<string, PatternAccumulator>, key: string, pattern: string, views: number, evidence: string) {
  const cur = map.get(key) ?? { pattern, sampleCount: 0, totalViews: 0, evidences: [] };
  cur.sampleCount += 1;
  cur.totalViews += views;
  if (cur.evidences.length < 3) cur.evidences.push(evidence);
  map.set(key, cur);
}

function toSortedRules(map: Map<string, PatternAccumulator>, limit = 3): CampaignPlaybookRule[] {
  return Array.from(map.values())
    .sort((a, b) => b.sampleCount - a.sampleCount || b.totalViews - a.totalViews)
    .slice(0, limit)
    .map((item) => ({
      pattern: item.pattern,
      evidence: item.evidences.join('; '),
      sampleCount: item.sampleCount,
      avgViews: Math.round(item.totalViews / Math.max(1, item.sampleCount)),
      status: item.sampleCount >= MIN_SAMPLES_STRONG_RULE ? ('strong_rule' as const) : ('hypothesis' as const)
    }));
}

// Distilasi Rolling Campaign Playbook (hemat token ~200 token, ambang >= 3 sampel untuk Aturan Kuat, rasio 70/30)
export async function rebuildCampaignLearningPlaybook(campaignId: string): Promise<CampaignLearningPlaybookData> {
  const logs = await prisma.clipPerformanceLog.findMany({
    where: { campaignId },
    orderBy: { updatedAt: 'desc' },
    include: {
      clip: {
        include: {
          versions: { orderBy: { versionNumber: 'desc' }, take: 3 }
        }
      }
    }
  });

  const totalSamples = logs.length;
  const winnerLogs = logs.filter((l) => l.verdict === 'winner');
  const underperformLogs = logs.filter((l) => l.verdict !== 'winner');
  const maturityLevel =
    totalSamples >= PROVEN_SAMPLES_THRESHOLD
      ? ('proven' as const)
      : totalSamples >= MIN_SAMPLES_STRONG_RULE
        ? ('emerging' as const)
        : ('collecting' as const);

  const winningMap = new Map<string, PatternAccumulator>();
  const killerMap = new Map<string, PatternAccumulator>();
  const guardrailMap = new Map<string, PatternAccumulator>();

  for (const log of logs) {
    const activeVer =
      log.clip?.versions.find((v) => v.id === log.clipVersionId) ??
      log.clip?.versions.find((v) => v.id === log.clip?.activeVersionId) ??
      log.clip?.versions[0];
    let edl: EdlDocument | null = null;
    if (activeVer?.edlJson) {
      try {
        edl = JSON.parse(activeVer.edlJson) as EdlDocument;
      } catch {
        edl = null;
      }
    }

    const labelRef = log.clip?.angleTitle || log.externalTitle || 'Klip';

    if (log.verdict === 'winner') {
      const uniqueSrc = edl ? new Set(edl.segments.map((s) => s.mediaAssetId)).size : 1;
      const grade = edl?.colorGrade ?? 'natural';
      if (uniqueSrc >= 2) {
        addPattern(
          winningMap,
          'multi_video_remix',
          `Cinema Multi-Video Remix (${uniqueSrc} video digabung) + transisi cepat`,
          log.views,
          `${labelRef} (${log.views.toLocaleString('id-ID')} views)`
        );
        addPattern(
          guardrailMap,
          'keep_multi_video_remix',
          'Pertahankan penggabungan minimal 2 sumber video + transisi xfade untuk lolos anti-duplikat',
          log.views,
          `${labelRef} (${log.views.toLocaleString('id-ID')} views)`
        );
      }
      if (grade !== 'natural') {
        addPattern(
          winningMap,
          `grade_${grade}`,
          `Color grading ${grade} dengan hook visual padat di 3 detik pertama`,
          log.views,
          `${labelRef} (${log.views.toLocaleString('id-ID')} views)`
        );
      }
      if (edl?.hookBanner?.enabled && edl.hookBanner.text) {
        addPattern(
          winningMap,
          'punchy_hook_banner',
          `Hook Banner langsung to-the-point di 0-3s (contoh: "${edl.hookBanner.text.slice(0, 48)}")`,
          log.views,
          `${labelRef} (${log.views.toLocaleString('id-ID')} views)`
        );
      } else {
        addPattern(
          winningMap,
          'organic_visual_hook',
          `Pembukaan organik kuat (${log.platform.toUpperCase()}) dengan retensi tinggi`,
          log.views,
          `${labelRef} (${log.views.toLocaleString('id-ID')} views)`
        );
      }
    } else {
      if (log.rootCauseCategory === 'hook_scroll_stop') {
        addPattern(
          killerMap,
          'slow_opening_hook',
          'Pembukaan 0-3 detik terlalu lambat / pasif memicu Swipe-Away tinggi',
          log.views,
          `${labelRef} (${log.views} views${log.stayedToWatchPct !== null ? `, Stayed ${log.stayedToWatchPct}%` : ''})`
        );
        addPattern(
          guardrailMap,
          'guard_fast_hook_under_2_5s',
          'Wajib buka langsung dengan aksi/klimaks di bawah 2.5 detik (hindari intro pasif)',
          log.views,
          `${labelRef} (drop hook)`
        );
      } else if (log.rootCauseCategory === 'duplicate_originality') {
        addPattern(
          killerMap,
          'duplicate_filter_risk',
          'Visual/audio terlalu mirip raw video memicu filter Unoriginal Content (views < 200)',
          log.views,
          `${labelRef} (${log.views} views)`
        );
        addPattern(
          guardrailMap,
          'guard_high_originality',
          'Wajib naikkan transformasi anti-duplikat (multi-video remix + colorGrade non-natural + zoom/push_in + ducking/mute sound platform)',
          log.views,
          `${labelRef} (blocked/low views)`
        );
      } else if (log.rootCauseCategory === 'mid_retention_pacing') {
        addPattern(
          killerMap,
          'mid_pacing_drag',
          'Pacing tengah terlalu panjang/statis membuat rata-rata tonton anjlok',
          log.views,
          `${labelRef} (${log.avgPctViewed !== null ? `${log.avgPctViewed}% viewed` : `${log.views} views`})`
        );
        addPattern(
          guardrailMap,
          'guard_tight_mid_cuts',
          'Wajib ganti visual/cutaway setiap 2.5-4 detik dengan pacing 1.05x-1.15x',
          log.views,
          `${labelRef} (drop tengah)`
        );
      } else {
        addPattern(
          killerMap,
          'weak_engagement_or_geo',
          'Interaksi Share/Comment lemah atau sinyal bahasa/geo kurang tajam',
          log.views,
          `${labelRef} (${log.views} views, ${log.comments} komen, ${log.shares} share)`
        );
        addPattern(
          guardrailMap,
          'guard_cta_and_geo_lock',
          'Wajib kunci bahasa target negara 100% dan tutup dengan CTA pemicu komentar',
          log.views,
          `${labelRef} (low engagement)`
        );
      }
    }
  }

  const winningHooks = toSortedRules(winningMap, 3);
  const retentionKillers = toSortedRules(killerMap, 3);
  // Ambang sampel ketat: activeGuardrails HANYA berisi pola yang konsisten muncul di >= 3 video!
  const activeGuardrails = toSortedRules(guardrailMap, 6)
    .filter((r) => r.status === 'strong_rule')
    .slice(0, 3);

  const directorSummary =
    totalSamples === 0
      ? 'Belum ada data performa pasca-upload pada campaign ini.'
      : maturityLevel === 'collecting'
        ? `Tahap Pengumpulan (${totalSamples}/${MIN_SAMPLES_STRONG_RULE} sampel). Pola masih berupa hipotesis awal; hindari overfitting, tetap eksplorasi beragam hook.`
        : `Rolling Campaign Playbook (${maturityLevel.toUpperCase()} | ${totalSamples} sampel: ${winnerLogs.length} Winner, ${underperformLogs.length} Underperform). Terapkan rasio 70% Eksploitasi pola pemenang + ${DEFAULT_EXPLORATION_RATIO_PCT}% Eksplorasi angle baru.`;

  const data: CampaignLearningPlaybookData = CampaignLearningPlaybookDataSchema.parse({
    campaignId,
    totalSamples,
    winnerCount: winnerLogs.length,
    underperformCount: underperformLogs.length,
    maturityLevel,
    minSamplesForStrongRule: MIN_SAMPLES_STRONG_RULE,
    provenSamplesThreshold: PROVEN_SAMPLES_THRESHOLD,
    explorationRatioPct: DEFAULT_EXPLORATION_RATIO_PCT,
    winningHooks,
    retentionKillers,
    activeGuardrails,
    directorSummary,
    updatedAt: new Date().toISOString()
  });

  await prisma.campaignLearningPlaybook.upsert({
    where: { campaignId },
    create: {
      campaignId,
      totalSamples: data.totalSamples,
      winnerCount: data.winnerCount,
      underperformCount: data.underperformCount,
      maturityLevel: data.maturityLevel,
      explorationRatioPct: data.explorationRatioPct,
      playbookJson: JSON.stringify(data)
    },
    update: {
      totalSamples: data.totalSamples,
      winnerCount: data.winnerCount,
      underperformCount: data.underperformCount,
      maturityLevel: data.maturityLevel,
      explorationRatioPct: data.explorationRatioPct,
      playbookJson: JSON.stringify(data)
    }
  });

  return data;
}

export async function getCampaignLearningPlaybook(campaignId: string): Promise<CampaignLearningPlaybookData> {
  const row = await prisma.campaignLearningPlaybook.findUnique({ where: { campaignId } });
  if (row?.playbookJson) {
    try {
      return CampaignLearningPlaybookDataSchema.parse(JSON.parse(row.playbookJson));
    } catch {
      // Rebuild bila JSON usang
    }
  }
  return rebuildCampaignLearningPlaybook(campaignId);
}
