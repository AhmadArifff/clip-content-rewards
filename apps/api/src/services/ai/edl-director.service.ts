import { z } from 'zod';
import {
  EdlBRollCutawaySchema,
  EdlSchema,
  isExternalVisualBlockedByRulebook,
  SegmentMotionSchema,
  SegmentTransitionSchema,
  type AiSupplementaryVisualMode,
  type AudioEnergyPeak,
  type BriefRulebook,
  type CampaignLearningPlaybookData,
  type CinemaColorGrade,
  type ClipEndingMode,
  type EditAssemblyMode,
  type EdlAiVisualInsert,
  type EdlBRollCutaway,
  type EdlDocument,
  type EdlMemeInsert,
  type MemeClipCategory,
  type PacingBlueprint,
  type SegmentMotion,
  type SegmentTransition,
  type SfxPresetId,
  type SilenceInterval,
  type TargetConfig,
  type TranscriptPayload
} from '@clip/shared';
import { generateStructuredJsonWithByok, getActiveKeyForRole, type MultimodalImagePart } from './llm-json.adapter.js';
import {
  resolveContentLanguage,
  snapSegmentToSpeechBoundary
} from './content-language.helper.js';
import type { VideoStoryboard } from '../media/vision-storyboard.service.js';
import {
  splitSegmentsExcludingCuts,
  type ApprovedCutInterval
} from '../media/retake-detector.service.js';

export interface DirectorRawSource {
  id: string;
  originalFilename?: string;
  durationSec: number;
  transcript: TranscriptPayload | null;
  silences: SilenceInterval[];
  energyPeaks?: AudioEnergyPeak[];
  approvedRetakeCuts?: ApprovedCutInterval[];
}

export interface DirectorMemeClipInput {
  id: string;
  title: string;
  category: MemeClipCategory;
  durationSec: number;
}

export interface PlannedClipDraft {
  sequenceIndex: number;
  angleTitle: string;
  hookSummary: string;
  edl: EdlDocument;
}

export interface BatchEstimate {
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedTotalTokens: number;
  estimatedRenderSeconds: number;
  hasActiveBrainKey: boolean;
  activeBrainProvider: string | null;
}

const AiCompactSegmentSchema = z.object({
  mediaAssetId: z.string().min(1),
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  zoom: z.number().min(1).max(2.5).optional(),
  cropX: z.enum(['left', 'center', 'right']).optional(),
  transition: SegmentTransitionSchema.optional(),
  transitionDurationSec: z.number().min(0.1).max(0.8).optional(),
  speed: z.number().min(0.6).max(1.6).optional(),
  motion: SegmentMotionSchema.optional()
});

const AiCompactClipSchema = z.object({
  angleTitle: z.string().min(2).max(140),
  hookSummary: z.string().min(2).max(220),
  hookBannerText: z.string().max(120).optional(),
  ctaText: z.string().max(120).optional(),
  segments: z.array(AiCompactSegmentSchema).min(1).optional(),
  bRollCutaways: z.array(EdlBRollCutawaySchema).max(6).optional(),
  edl: z.object({
    segments: z.array(AiCompactSegmentSchema).min(1),
    bRollCutaways: z.array(EdlBRollCutawaySchema).max(6).optional(),
    hookBanner: z.object({ text: z.string().max(120).optional() }).optional(),
    complianceOverlays: z.object({ ctaText: z.string().max(120).optional() }).optional()
  }).optional()
});

const AiDirectorResponseSchema = z.object({
  clips: z.array(AiCompactClipSchema).min(1)
});

const INDONESIAN_LEAK_REGEX = /\b(ikuti|simpan untuk|kebanyakan orang|wajib tahu|jangan lewatkan|langkah di sini|cek detail sekarang|sudut kontras|hook langsung|poin cepat|pemancing diskusi)\b/i;

// Alokasi rasio 70% Eksploitasi pola pemenang vs 30% Eksplorasi angle baru (anti-kejenuhan audiens)
export function computeExploitExploreAllocation(
  batchCount: number,
  explorationRatioPct = 30
): { exploitCount: number; exploreCount: number } {
  if (batchCount <= 1) return { exploitCount: Math.max(0, batchCount), exploreCount: 0 };
  const exploreCount = Math.max(1, Math.round(batchCount * (explorationRatioPct / 100)));
  const exploitCount = Math.max(1, batchCount - exploreCount);
  return { exploitCount, exploreCount: batchCount - exploitCount };
}

export async function estimateBatchCost(params: {
  userId: string;
  briefTextLength: number;
  transcriptWordCount: number;
  batchCount: number;
  targetDurationSec: number;
}): Promise<BatchEstimate> {
  const brainKey = await getActiveKeyForRole(params.userId, 'brain');
  const briefTokens = Math.ceil(params.briefTextLength / 4);
  const transcriptTokens = Math.ceil(params.transcriptWordCount * 1.4);
  const estimatedInputTokens = 1100 + briefTokens + Math.min(transcriptTokens, 8000);
  const estimatedOutputTokens = params.batchCount * 650;
  const estimatedRenderSeconds = Math.max(10, params.batchCount * Math.ceil(params.targetDurationSec * 0.55));

  return {
    estimatedInputTokens,
    estimatedOutputTokens,
    estimatedTotalTokens: estimatedInputTokens + estimatedOutputTokens,
    estimatedRenderSeconds,
    hasActiveBrainKey: Boolean(brainKey),
    activeBrainProvider: brainKey ? `${brainKey.provider.toUpperCase()} (${brainKey.defaultModel})` : null
  };
}

function buildAudioConfig(mode: TargetConfig['initialAudioMode'], platform: TargetConfig['platform']) {
  const platformSound =
    platform === 'tiktok'
      ? 'tiktok_trending_overlay' as const
      : platform === 'youtube_shorts'
        ? 'youtube_shorts_sound_overlay' as const
        : 'none' as const;

  if (mode === 'mute_for_platform_sound') {
    return {
      originalVolume: 0,
      muteOriginal: true,
      normalizeLufs: -14,
      intendedPlatformSound: platformSound
    };
  }
  if (mode === 'ducking_20') {
    return {
      originalVolume: 0.2,
      muteOriginal: false,
      normalizeLufs: -14,
      intendedPlatformSound: platformSound
    };
  }
  return {
    originalVolume: 1.0,
    muteOriginal: false,
    normalizeLufs: -14,
    intendedPlatformSound: 'none' as const
  };
}

function resolveRawSources(params: {
  mediaAssetId: string;
  mediaDurationSec: number;
  rawVideos?: DirectorRawSource[];
  transcript?: TranscriptPayload | null;
  silences?: SilenceInterval[];
}): DirectorRawSource[] {
  if (params.rawVideos && params.rawVideos.length > 0) {
    return params.rawVideos.map((v) => ({
      id: v.id,
      originalFilename: v.originalFilename,
      durationSec: Math.max(1.2, v.durationSec),
      transcript: v.transcript ?? null,
      silences: v.silences ?? [],
      energyPeaks: v.energyPeaks ?? [],
      approvedRetakeCuts: v.approvedRetakeCuts ?? []
    }));
  }
  return [
    {
      id: params.mediaAssetId,
      durationSec: Math.max(1.2, params.mediaDurationSec),
      transcript: params.transcript ?? null,
      silences: params.silences ?? [],
      energyPeaks: []
    }
  ];
}

function buildPacedSegmentsFromBlueprint(params: {
  mediaAssetId: string;
  windowStartSec: number;
  windowEndSec: number;
  mediaDurationSec: number;
  blueprint: PacingBlueprint;
  variantIdx: number;
}): EdlDocument['segments'] {
  const { mediaAssetId, windowStartSec, windowEndSec, mediaDurationSec, blueprint, variantIdx } = params;
  const availableDur = Math.max(0.8, windowEndSec - windowStartSec);
  const maxCuts = Math.min(8, Math.max(2, Math.floor(availableDur / 0.6)));
  const sourceShots = blueprint.shots.slice(0, maxCuts);

  if (sourceShots.length <= 1 || availableDur < 1.5) {
    return [
      {
        mediaAssetId,
        startSec: Math.round(windowStartSec * 100) / 100,
        endSec: Math.round(Math.min(mediaDurationSec, Math.max(windowStartSec + 0.6, windowEndSec)) * 100) / 100,
        zoom: variantIdx % 2 === 1 ? 1.1 : 1.0,
        cropX: 'center',
        transition: 'cut',
        transitionDurationSec: 0.3,
        speed: 1.0,
        motion: 'none'
      }
    ];
  }

  const totalRefDur = sourceShots.reduce((sum, s) => sum + s.durationSec, 0) || 1;
  const segments: EdlDocument['segments'] = [];
  let cursor = windowStartSec;

  for (let i = 0; i < sourceShots.length; i += 1) {
    const shot = sourceShots[i];
    const isLast = i === sourceShots.length - 1;
    const scaledDur = isLast
      ? Math.max(0.45, windowEndSec - cursor)
      : Math.max(0.45, (shot.durationSec / totalRefDur) * availableDur);

    const segStart = Math.min(Math.max(0, cursor), Math.max(0, mediaDurationSec - 0.5));
    const segEnd = Math.min(mediaDurationSec, Math.max(segStart + 0.45, segStart + scaledDur));
    const baseZoom = shot.suggestedZoom;
    const zoom = variantIdx % 2 === 1 && baseZoom <= 1.01 ? 1.06 : baseZoom;

    segments.push({
      mediaAssetId,
      startSec: Math.round(segStart * 100) / 100,
      endSec: Math.round(segEnd * 100) / 100,
      zoom: Math.round(Math.min(1.5, Math.max(1.0, zoom)) * 100) / 100,
      cropX: 'center',
      transition: 'cut',
      transitionDurationSec: 0.3,
      speed: 1.0,
      motion: 'none'
    });

    cursor = segEnd;
    if (cursor >= Math.min(windowEndSec, mediaDurationSec) - 0.45) break;
  }

  return segments;
}

function getLocalizedTemplates(targetConfig: TargetConfig, rulebook: BriefRulebook | null) {
  const lang = resolveContentLanguage(targetConfig);
  const hashtagsSnippet = rulebook?.requiredHashtags?.slice(0, 2).join(' ') ?? '';

  if (lang.code === 'en') {
    return {
      lang,
      cinemaAngles: [
        { title: 'Cinema Trailer Remix', hook: 'Wait until you see how this unfolds' },
        { title: 'A-Roll + B-Roll Story Cut', hook: 'Behind the scenes nobody expected' },
        { title: 'Flash-Forward Climax Edit', hook: 'Watch the ending first, then see how it started' },
        { title: 'High-Energy Commercial Cut', hook: 'Blink and you will miss the best moment' },
        { title: 'Cinematic Showcase Montage', hook: 'Every angle brought together in one reel' }
      ],
      singleAngles: [
        { title: 'Direct Hook Cut', hook: 'Wait until you see this' },
        { title: 'Contrast Angle', hook: 'Most people get this completely wrong' },
        { title: 'Key Takeaway', hook: 'Watch this before you scroll past' },
        { title: 'Debate Opener', hook: 'Do you agree with this take?' },
        { title: 'Result Spotlight', hook: 'Watch what happens in the final seconds' }
      ],
      defaultCta: hashtagsSnippet ? `Check details now ${hashtagsSnippet}` : 'Follow & save for later!',
      partTeaserCta: (nextPart: number) =>
        hashtagsSnippet ? `Follow for Part ${nextPart}! ${hashtagsSnippet}` : `Follow for Part ${nextPart}!`,
      partFinalCta: hashtagsSnippet ? `Watch Part 1 on profile! ${hashtagsSnippet}` : 'Watch Part 1 on profile & follow for more!'
    };
  }

  return {
    lang,
    cinemaAngles: [
      { title: 'Remix Trailer Sinematik', hook: 'Tunggu sampai akhir, begini gabungannya!' },
      { title: 'Cerita A-Roll + B-Roll', hook: 'Momen di balik layar yang bikin nagih' },
      { title: 'Hook Flash-Forward Klimaks', hook: 'Lihat puncaknya dulu, baru awal ceritanya' },
      { title: 'Komersial Cepat Multi-Angle', hook: 'Jangan kedip, semua momen terbaik disatukan' },
      { title: 'Montage Sinematik Penuh', hook: 'Gabungan sudut terbaik dalam satu tayangan' }
    ],
    singleAngles: [
      { title: 'Angle Hook Langsung', hook: 'Stop scroll! Kamu wajib lihat bagian ini' },
      { title: 'Angle Sudut Kontras', hook: 'Kebanyakan orang masih salah langkah di sini' },
      { title: 'Angle Poin Cepat', hook: 'Wajib tahu sebelum kamu lewatkan' },
      { title: 'Angle Pemancing Diskusi', hook: 'Setuju atau tidak dengan cara ini?' },
      { title: 'Angle Bukti & Hasil', hook: 'Lihat perbedaannya dalam hitungan detik' }
    ],
    defaultCta: hashtagsSnippet ? `Cek detail sekarang ${hashtagsSnippet}` : 'Ikuti dan simpan untuk referensi!',
    partTeaserCta: (nextPart: number) =>
      hashtagsSnippet ? `Lanjut ke Part ${nextPart}! ${hashtagsSnippet}` : `Ikuti untuk lanjut ke Part ${nextPart}!`,
    partFinalCta: hashtagsSnippet ? `Tonton Part 1 di profil! ${hashtagsSnippet}` : 'Tonton Part 1 di profil & simpan video ini!'
  };
}

function clampSlice(src: DirectorRawSource, start: number, len: number): { startSec: number; endSec: number } {
  const dur = Math.max(1.2, src.durationSec);
  const safeStart = Math.max(0, Math.min(start, Math.max(0, dur - 0.8)));
  const safeEnd = Math.min(dur, Math.max(safeStart + 0.7, safeStart + len));
  return {
    startSec: Math.round(safeStart * 100) / 100,
    endSec: Math.round(safeEnd * 100) / 100
  };
}

export const A_ROLL_MIN_SPOKEN_WORDS = 12;

export function countSpokenWords(transcript: TranscriptPayload | null | undefined): number {
  const words = transcript?.words ?? [];
  let count = 0;
  for (const w of words) {
    if (w.word.replace(/[^\p{L}\p{N}]/gu, '').length > 0) {
      count += 1;
    }
  }
  return count;
}

// Pisahkan video kreator berbicara (A-Roll) vs video visual/produk (B-Roll) agar tidak terjadi tabrakan 2 suara kreator dalam 1 klip
export function classifyRawSources<T extends { id: string; durationSec: number; transcript?: TranscriptPayload | null }>(
  rawSources: T[]
): { aRollCreators: T[]; bRollVisuals: T[]; spokenCountById: Map<string, number> } {
  const spokenCountById = new Map<string, number>();
  const aRollCreators: T[] = [];
  const bRollVisuals: T[] = [];

  for (const src of rawSources) {
    const count = countSpokenWords(src.transcript);
    spokenCountById.set(src.id, count);
    if (count >= A_ROLL_MIN_SPOKEN_WORDS) {
      aRollCreators.push(src);
    } else {
      bRollVisuals.push(src);
    }
  }

  aRollCreators.sort((a, b) => {
    const diffWords = (spokenCountById.get(b.id) ?? 0) - (spokenCountById.get(a.id) ?? 0);
    if (diffWords !== 0) return diffWords;
    return b.durationSec - a.durationSec;
  });
  bRollVisuals.sort((a, b) => b.durationSec - a.durationSec);

  return { aRollCreators, bRollVisuals, spokenCountById };
}

function extractProductSubjectHint(rulebook: BriefRulebook | null): string {
  const genericTagRe = /^(ad|partner|fyp|viral|shorts|reels|tiktok|trending|promo|campaign|clipping)$/i;
  const leadingVerbRe = /^(explore|discover|try|buy|shop|watch|follow|join|win|get|experience|meet)\s+/i;

  const candidates = (rulebook?.requiredHashtags ?? [])
    .map((h) => h.replace(/^#/, '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim())
    .map((h) => h.replace(leadingVerbRe, '').trim())
    .filter((h) => h.length >= 3 && !genericTagRe.test(h));

  // Utamakan nama produk spesifik (punya angka/model atau multi-kata seperti "Galaxy Z Fold8")
  const bestTag = candidates.find((c) => /\d/.test(c) || c.split(/\s+/).length >= 2) ?? candidates[0];
  if (bestTag) {
    return bestTag.slice(0, 32);
  }
  const goalText = (rulebook?.campaignGoal ?? '').trim();
  if (goalText.length >= 6) {
    return goalText.split(/\s+/).slice(0, 5).join(' ').slice(0, 36);
  }
  return '';
}

function buildCoherentHookText(params: {
  aRoll: DirectorRawSource | null;
  rulebook: BriefRulebook | null;
  targetConfig: TargetConfig;
  langCode: 'en' | 'id';
  variantIdx: number;
  fallbackHook: string;
}): string {
  const { aRoll, rulebook, targetConfig, langCode, variantIdx, fallbackHook } = params;
  const subject = extractProductSubjectHint(rulebook);

  // Ambil kalimat pembuka riil dari transkrip A-Roll bila cukup pendek & tajam
  const words = (aRoll?.transcript?.words ?? []).slice(0, 11).map((w) => w.word.trim()).filter(Boolean);
  const openingSnippet = words.length >= 4 ? words.slice(0, 8).join(' ').replace(/[.,;:]+$/, '') : '';

  if (langCode === 'en') {
    if (subject) {
      const variants = [
        `Why everyone is switching to ${subject}`,
        `Wait until you see ${subject} in action`,
        `Honest breakdown of ${subject} in 30 seconds`,
        `The ${subject} detail most people miss`,
        `Is ${subject} actually worth the hype?`
      ];
      if (targetConfig.hookType === 'controversial_question') {
        return `Is ${subject} actually worth it?`;
      }
      if (targetConfig.hookType === 'data_shock') {
        return `The ${subject} spec nobody talks about`;
      }
      return variants[variantIdx % variants.length];
    }
    if (openingSnippet.length >= 16 && openingSnippet.length <= 72) {
      return `${openingSnippet}...`;
    }
    return fallbackHook;
  }

  if (subject) {
    const variantsId = [
      `Kenapa banyak orang pindah ke ${subject}`,
      `Lihat detail ${subject} yang jarang dibahas`,
      `Review jujur ${subject} dalam 30 detik`,
      `Fakta ${subject} yang bikin kaget di akhir`,
      `Apakah ${subject} benar-benar sepadan?`
    ];
    if (targetConfig.hookType === 'controversial_question') {
      return `Apakah ${subject} benar-benar sepadan?`;
    }
    return variantsId[variantIdx % variantsId.length];
  }
  if (openingSnippet.length >= 16 && openingSnippet.length <= 72) {
    return `${openingSnippet}...`;
  }
  return fallbackHook;
}

function buildBRollCutawaysForTimeline(params: {
  bRollVisuals: DirectorRawSource[];
  totalClipDur: number;
  variantIdx: number;
  isLiveMusicBrief: boolean;
}): EdlBRollCutaway[] {
  const { bRollVisuals, totalClipDur, variantIdx, isLiveMusicBrief } = params;
  if (isLiveMusicBrief || bRollVisuals.length === 0 || totalClipDur < 9.0) {
    return [];
  }

  const anchors = totalClipDur >= 24 ? [0.24, 0.54, 0.78] : [0.28, 0.64];
  const cutaways: EdlBRollCutaway[] = [];
  let prevEnd = 3.2; // Lindungi 3.2 detik awal agar hook kreator tampil penuh

  for (let k = 0; k < anchors.length; k += 1) {
    const bSrc = bRollVisuals[(variantIdx + k) % bRollVisuals.length];
    const desiredLen = Math.min(2.8, Math.max(1.8, bSrc.durationSec * 0.45));
    const tStart = Math.max(prevEnd + 1.4, Math.round(totalClipDur * anchors[k] * 100) / 100);
    const maxTimelineEnd = totalClipDur - 2.2;
    const tEnd = Math.min(maxTimelineEnd, Math.round((tStart + desiredLen) * 100) / 100);

    if (tEnd - tStart < 1.2) continue;

    const cutLen = tEnd - tStart;
    const maxSrcStart = Math.max(0, bSrc.durationSec - cutLen - 0.1);
    const srcStart = maxSrcStart > 0.2
      ? Math.round((((variantIdx + k * 2) % 3) * 0.28 * maxSrcStart) * 100) / 100
      : 0;
    const srcEnd = Math.min(bSrc.durationSec, Math.round((srcStart + cutLen) * 100) / 100);

    if (srcEnd - srcStart < 0.8) continue;

    cutaways.push({
      mediaAssetId: bSrc.id,
      sourceStartSec: srcStart,
      sourceEndSec: srcEnd,
      timelineStartSec: tStart,
      timelineEndSec: Math.round((tStart + (srcEnd - srcStart)) * 100) / 100,
      zoom: k % 2 === 0 ? 1.04 : 1.0
    });
    prevEnd = tStart + (srcEnd - srcStart);
  }

  return cutaways;
}

function buildCoherentARollSegments(params: {
  aRoll: DirectorRawSource;
  variantIdx: number;
  aRollReuseIdx: number;
  minRuleDur: number;
  maxRuleDur: number;
  endingMode: ClipEndingMode;
}): EdlDocument['segments'] {
  const { aRoll, variantIdx, aRollReuseIdx, minRuleDur, maxRuleDur, endingMode } = params;
  const dur = Math.max(1.2, aRoll.durationSec);
  const idealMax = Math.max(minRuleDur, Math.min(maxRuleDur - 2, 42));
  const targetLen = Math.min(dur, Math.max(minRuleDur, idealMax));

  let rawStart = 0;
  let rawEnd = Math.min(dur, targetLen);

  // Jika 1 kreator yang sama dipakai ulang pada variasi lain dan videonya cukup panjang, geser titik awal agar variasi berbeda
  if (aRollReuseIdx > 0 && dur > targetLen + 4) {
    const maxShift = dur - targetLen;
    rawStart = Math.min(maxShift, Math.round((maxShift * ((aRollReuseIdx % 3) * 0.45)) * 100) / 100);
    rawEnd = Math.min(dur, rawStart + targetLen);
  }

  const snapped = snapSegmentToSpeechBoundary({
    startSec: rawStart,
    endSec: rawEnd,
    mediaDurationSec: dur,
    words: aRoll.transcript?.words ?? [],
    silences: aRoll.silences,
    mode: endingMode === 'full_source' ? 'complete_story' : endingMode,
    maxAllowedEndSec: Math.min(dur, rawStart + (endingMode === 'full_source' ? maxRuleDur : Math.min(maxRuleDur, 58)))
  });

  const startSec = snapped.startSec;
  const endSec = Math.max(startSec + 0.8, snapped.endSec);
  const clipDur = endSec - startSec;

  // Bagi menjadi 2-3 beat berurutan pada jeda bicara (punch-zoom halus 1.0 -> 1.06 -> 1.0) tanpa memutus aliran suara
  if (clipDur < 10) {
    return [
      {
        mediaAssetId: aRoll.id,
        startSec,
        endSec,
        zoom: variantIdx % 2 === 1 ? 1.05 : 1.0,
        cropX: 'center',
        transition: 'cut',
        transitionDurationSec: 0.3,
        speed: 1.0,
        motion: 'none'
      }
    ];
  }

  const splitTargets = clipDur >= 24 ? [startSec + clipDur * 0.34, startSec + clipDur * 0.68] : [startSec + clipDur * 0.5];
  const splitPoints: number[] = [];
  const words = aRoll.transcript?.words ?? [];

  for (const targetT of splitTargets) {
    let bestT = targetT;
    let bestDist = 2.0;
    for (let wIdx = 0; wIdx < words.length - 1; wIdx += 1) {
      const gapStart = words[wIdx].endSec;
      const gap = words[wIdx + 1].startSec - gapStart;
      if (gap >= 0.18 && gapStart > startSec + 3.0 && gapStart < endSec - 3.0) {
        const dist = Math.abs(gapStart - targetT);
        if (dist < bestDist) {
          bestDist = dist;
          bestT = Math.round((gapStart + Math.min(0.08, gap / 2)) * 100) / 100;
        }
      }
    }
    if (splitPoints.length === 0 || bestT - splitPoints[splitPoints.length - 1] >= 3.0) {
      splitPoints.push(bestT);
    }
  }

  const boundaries = [startSec, ...splitPoints, endSec];
  const segments: EdlDocument['segments'] = [];
  for (let bIdx = 0; bIdx < boundaries.length - 1; bIdx += 1) {
    const s = Math.round(boundaries[bIdx] * 100) / 100;
    const e = Math.round(boundaries[bIdx + 1] * 100) / 100;
    if (e - s < 0.8) continue;
    const isPunchBeat = (bIdx + variantIdx) % 2 === 1;
    segments.push({
      mediaAssetId: aRoll.id,
      startSec: s,
      endSec: e,
      zoom: isPunchBeat ? 1.06 : 1.0,
      cropX: 'center',
      transition: 'cut',
      transitionDurationSec: 0.3,
      speed: 1.0,
      motion: 'none'
    });
  }

  return segments.length > 0
    ? segments
    : [
        {
          mediaAssetId: aRoll.id,
          startSec,
          endSec,
          zoom: 1.0,
          cropX: 'center',
          transition: 'cut',
          transitionDurationSec: 0.3,
          speed: 1.0,
          motion: 'none'
        }
      ];
}

function mapMemeCategoryToSfx(category: MemeClipCategory): SfxPresetId {
  switch (category) {
    case 'shock':
      return 'vine_boom';
    case 'laugh':
      return 'cartoon_boing';
    case 'money':
      return 'cash_register';
    case 'transition':
      return 'record_scratch';
    default:
      return 'hook_pop';
  }
}

function buildMemeInsertsForTimeline(params: {
  memeClips: DirectorMemeClipInput[];
  totalClipDur: number;
  bRollCutaways: EdlBRollCutaway[];
  variantIdx: number;
  rulebook: BriefRulebook | null;
  isLiveMusicBrief: boolean;
}): EdlMemeInsert[] {
  const { memeClips, totalClipDur, bRollCutaways, variantIdx, rulebook, isLiveMusicBrief } = params;
  // Double-Guard Payout Compliance: 0 meme luar pada brief yang melarang footage eksternal atau live music
  if (
    isLiveMusicBrief ||
    isExternalVisualBlockedByRulebook(rulebook) ||
    memeClips.length === 0 ||
    totalClipDur < 7.0
  ) {
    return [];
  }

  const anchors = totalClipDur >= 24 && memeClips.length >= 2 ? [0.39, 0.71] : [0.42];
  const inserts: EdlMemeInsert[] = [];

  for (let k = 0; k < anchors.length; k += 1) {
    const clip = memeClips[(variantIdx + k) % memeClips.length];
    const insertLen = Math.min(2.2, Math.max(1.0, Math.min(clip.durationSec, 1.8)));
    let tStart = Math.max(3.2, Math.round(totalClipDur * anchors[k] * 100) / 100);
    const maxEnd = totalClipDur - 2.0;

    // Geser tipis bila bertabrakan dengan bRollCutaways agar tidak saling menimpa
    for (const cut of bRollCutaways) {
      if (tStart < cut.timelineEndSec + 0.5 && tStart + insertLen > cut.timelineStartSec - 0.5) {
        tStart = Math.round((cut.timelineEndSec + 0.8) * 100) / 100;
      }
    }
    const tEnd = Math.min(maxEnd, Math.round((tStart + insertLen) * 100) / 100);
    if (tEnd - tStart < 0.8) continue;

    const finalLen = Math.round((tEnd - tStart) * 100) / 100;
    inserts.push({
      memeClipId: clip.id,
      sourceStartSec: 0,
      sourceEndSec: Math.min(clip.durationSec, finalLen),
      timelineStartSec: tStart,
      timelineEndSec: Math.round((tStart + Math.min(clip.durationSec, finalLen)) * 100) / 100,
      zoom: 1.02,
      sfxPresetId: mapMemeCategoryToSfx(clip.category)
    });
  }

  return inserts;
}

function buildAiVisualInsertsForTimeline(params: {
  mode: AiSupplementaryVisualMode | undefined;
  rulebook: BriefRulebook | null;
  targetConfig: TargetConfig;
  totalClipDur: number;
  bRollCutaways: EdlBRollCutaway[];
  memeInserts: EdlMemeInsert[];
  variantIdx: number;
  isLiveMusicBrief: boolean;
}): EdlAiVisualInsert[] {
  const { mode, rulebook, targetConfig, totalClipDur, bRollCutaways, memeInserts, variantIdx, isLiveMusicBrief } = params;
  if (
    !mode ||
    mode === 'off' ||
    isLiveMusicBrief ||
    isExternalVisualBlockedByRulebook(rulebook) ||
    totalClipDur < 7.0
  ) {
    return [];
  }

  const subject = extractProductSubjectHint(rulebook) || targetConfig.personaNiche || 'modern lifestyle product';
  const styles = [
    `Vertical 9:16 commercial macro studio shot showcasing ${subject}, dramatic rim lighting, crisp shallow depth of field, clean modern aesthetic, no text`,
    `Vertical 9:16 editorial lifestyle showcase featuring ${subject}, vibrant high-contrast cinema color grading, sleek composition, ultra sharp, no watermark`
  ];
  const anchors = totalClipDur >= 24 ? [0.34, 0.66] : [0.46];
  const occupied = [
    ...bRollCutaways.map((c) => ({ s: c.timelineStartSec, e: c.timelineEndSec })),
    ...memeInserts.map((m) => ({ s: m.timelineStartSec, e: m.timelineEndSec }))
  ];
  const inserts: EdlAiVisualInsert[] = [];

  for (let k = 0; k < anchors.length; k += 1) {
    const insertLen = 2.4;
    let tStart = Math.max(3.2, Math.round(totalClipDur * anchors[k] * 100) / 100);
    const maxEnd = totalClipDur - 2.2;

    for (const occ of occupied) {
      if (tStart < occ.e + 0.5 && tStart + insertLen > occ.s - 0.5) {
        tStart = Math.round((occ.e + 0.7) * 100) / 100;
      }
    }
    const tEnd = Math.min(maxEnd, Math.round((tStart + insertLen) * 100) / 100);
    if (tEnd - tStart < 1.2) continue;

    inserts.push({
      id: `aivis-v${variantIdx + 1}-s${k + 1}`,
      prompt: styles[(variantIdx + k) % styles.length].slice(0, 310),
      headline: subject.slice(0, 80),
      timelineStartSec: tStart,
      timelineEndSec: tEnd,
      motion: k % 2 === 0 ? 'zoom_in' : 'zoom_out'
    });
    occupied.push({ s: tStart, e: tEnd });
  }

  return inserts;
}

function buildCompleteEdl(params: {
  targetConfig: TargetConfig;
  rulebook?: BriefRulebook | null;
  segments: EdlDocument['segments'];
  bRollCutaways?: EdlBRollCutaway[];
  memeInserts?: EdlMemeInsert[];
  aiVisualInserts?: EdlAiVisualInsert[];
  hookText: string;
  ctaText: string;
  colorGrade?: CinemaColorGrade;
  directorMode?: 'ai_vision' | 'ai_text' | 'local_cinema_heuristic';
  directorNote?: string;
}): EdlDocument {
  const { targetConfig, rulebook, segments, bRollCutaways, memeInserts, aiVisualInserts, hookText, ctaText, colorGrade, directorMode, directorNote } = params;
  const isVertical = targetConfig.platform !== 'youtube_long';
  const resolution = isVertical
    ? { width: 1080, height: 1920, fps: 30 }
    : { width: 1920, height: 1080, fps: 30 };

  const safeZonePreset =
    targetConfig.platform === 'tiktok' || targetConfig.platform === 'instagram_reels'
      ? 'tiktok_9_16'
      : targetConfig.platform === 'youtube_shorts'
        ? 'youtube_shorts_9_16'
        : 'youtube_16_9';

  const strictLiveAudio = rulebook?.audioPolicy === 'strict_keep_original';
  const isLiveMusic = rulebook?.contentCategory === 'music_live_performance';
  const onScreenRule = rulebook?.onScreenTextRule;

  // Kunci kecepatan 1.0x saat brief melarang modifikasi audio live agar nada & tempo musik tidak fals
  const safeSegments = strictLiveAudio
    ? segments.map((s) => ({ ...s, speed: 1.0 }))
    : segments;

  const totalClipDur = safeSegments.reduce((sum, s) => sum + Math.max(0.5, (s.endSec - s.startSec) / (s.speed ?? 1.0)), 0);

  const effectiveSfxPack =
    strictLiveAudio || targetConfig.initialAudioMode === 'mute_for_platform_sound'
      ? ('off' as const)
      : (targetConfig.sfxPack ?? 'off');

  const baseAudioConfig = strictLiveAudio
    ? {
        originalVolume: 1.0,
        muteOriginal: false,
        normalizeLufs: -14,
        intendedPlatformSound: 'none' as const
      }
    : buildAudioConfig(targetConfig.initialAudioMode, targetConfig.platform);

  const audioConfig = {
    ...baseAudioConfig,
    sfxPack: effectiveSfxPack,
    sfxVolume: 0.35,
    sfxCues: []
  };

  const hookTextCase = onScreenRule?.textCase ?? 'uppercase';
  const hookDisplayStyle = onScreenRule?.required || isLiveMusic ? 'clean_caption' as const : 'banner_box' as const;
  const hookEndSec =
    onScreenRule?.required || isLiveMusic
      ? Math.min(totalClipDur, Math.max(4.0, Math.min(7.0, totalClipDur * 0.72)))
      : Math.min(3.0, Math.max(1.0, totalClipDur * 0.4));

  // Pada brief live performance musik yang mewajibkan on-screen text, matikan burn-in STT nyanyian agar tidak menutupi panggung
  const captionsEnabled =
    isLiveMusic && onScreenRule?.required
      ? false
      : targetConfig.captionStyle !== 'off';
  const captionStyle = captionsEnabled ? targetConfig.captionStyle : ('off' as const);

  return EdlSchema.parse({
    schemaVersion: '1.1',
    aspectRatio: isVertical ? '9:16' : '16:9',
    framingMode: targetConfig.framingMode,
    resolution,
    segments: safeSegments,
    bRollCutaways: bRollCutaways ?? [],
    memeInserts: memeInserts ?? [],
    aiVisualInserts: aiVisualInserts ?? [],
    audio: audioConfig,
    hookBanner: {
      enabled: Boolean(hookText.trim()),
      text: hookText.trim().slice(0, 115),
      startSec: 0,
      endSec: Math.round(hookEndSec * 100) / 100,
      position: 'top_safe_zone',
      textCase: hookTextCase,
      displayStyle: hookDisplayStyle
    },
    captions: {
      enabled: captionsEnabled,
      style: captionStyle,
      fontFamily: 'Segoe UI',
      safeZonePreset,
      verticalOffsetPct: targetConfig.platform === 'tiktok' || targetConfig.platform === 'instagram_reels' ? 66 : 72,
      overrides: []
    },
    supportingOverlays: {
      watermarkAssetId: targetConfig.supportingAssets?.watermarkAssetId ?? null,
      watermarkPosition: 'top_left_safe',
      watermarkOpacity: 0.85,
      outroAssetId: targetConfig.supportingAssets?.outroAssetId ?? null
    },
    complianceOverlays: {
      ctaText: isLiveMusic ? '' : ctaText.trim().slice(0, 110),
      ctaStartSec: Math.max(0, Math.round((totalClipDur - 3.5) * 100) / 100),
      disclosureText: ''
    },
    colorGrade: colorGrade ?? targetConfig.colorGrade ?? 'natural',
    cinemaSfx: effectiveSfxPack !== 'off',
    directorMode,
    directorNote
  });
}

// Merakit 5 struktur film Cinema Multi-Video Remix yang benar-benar menggabungkan momen Video 1 + 2 + 3
// ke dalam SATU hasil video baru (bukan 1 video utuh ditempel teks saja!)
function buildCinemaMultiVideoRemixSegments(params: {
  rawSources: DirectorRawSource[];
  variantIdx: number;
  maxRuleDur: number;
  enableTransitions: boolean;
  endingMode: ClipEndingMode;
}): EdlDocument['segments'] {
  const { rawSources, variantIdx, maxRuleDur, enableTransitions, endingMode } = params;
  const sortedByDur = [...rawSources].sort((a, b) => b.durationSec - a.durationSec);
  const mainVid = sortedByDur[0];
  const secondaryVids = sortedByDur.slice(1);
  const tr = (name: SegmentTransition): SegmentTransition => (enableTransitions ? name : 'cut');

  const mkSeg = (
    src: DirectorRawSource,
    rawStart: number,
    len: number,
    opts: {
      zoom?: number;
      transition?: SegmentTransition;
      speed?: number;
      motion?: SegmentMotion;
      snapSpeech?: boolean;
    } = {}
  ): EdlDocument['segments'][number] => {
    const sliced = clampSlice(src, rawStart, len);
    const finalRange = opts.snapSpeech
      ? snapSegmentToSpeechBoundary({
          startSec: sliced.startSec,
          endSec: sliced.endSec,
          mediaDurationSec: src.durationSec,
          words: src.transcript?.words ?? [],
          silences: src.silences,
          mode: endingMode === 'full_source' ? 'complete_story' : endingMode,
          maxAllowedEndSec: Math.min(src.durationSec, sliced.startSec + len + 2.5)
        })
      : sliced;

    return {
      mediaAssetId: src.id,
      startSec: finalRange.startSec,
      endSec: finalRange.endSec,
      zoom: opts.zoom ?? 1.0,
      cropX: 'center',
      transition: opts.transition ?? 'cut',
      transitionDurationSec: 0.3,
      speed: opts.speed ?? 1.0,
      motion: opts.motion ?? 'none'
    };
  };

  // Jika hanya ada 1 video mentah, buat potongan non-linear cinema (Flash-Forward Hook -> Core -> Payoff)
  if (secondaryVids.length === 0) {
    const dur = mainVid.durationSec;
    if (dur < 6) {
      return [mkSeg(mainVid, 0, dur, { zoom: variantIdx % 2 === 1 ? 1.06 : 1.0, motion: 'push_in' })];
    }
    const targetDur = Math.min(dur, Math.max(12, Math.min(maxRuleDur - 2, 34)));
    const climaxStart = Math.max(2, dur * (0.55 + (variantIdx % 3) * 0.1));
    const hookLen = Math.min(2.8, dur * 0.18);
    const bodyLen = Math.max(3, (targetDur - hookLen) * 0.65);
    const outroLen = Math.max(2.5, targetDur - hookLen - bodyLen);

    return [
      mkSeg(mainVid, climaxStart, hookLen, { zoom: 1.06, motion: 'push_in', speed: 1.05 }),
      mkSeg(mainVid, 0, bodyLen, { transition: tr('smoothleft'), snapSpeech: true }),
      mkSeg(mainVid, Math.max(bodyLen, dur - outroLen), outroLen, { transition: tr('dissolve'), motion: 'push_in', snapSpeech: true })
    ];
  }

  const v2 = secondaryVids[0];
  const v3 = secondaryVids[1] ?? secondaryVids[0];
  const budget = Math.max(12, Math.min(maxRuleDur - 2, 42));
  const style = variantIdx % 5;

  if (style === 0) {
    // 1. Movie Trailer Remix: Flash-Forward V2 -> Intro V1 -> Action Cutaway V3 -> Core V1 -> Climax V2 -> Payoff V1
    const segs = [
      mkSeg(v2, Math.min(1.0, v2.durationSec * 0.15), Math.min(2.6, v2.durationSec * 0.45), { zoom: 1.05, motion: 'push_in', speed: 1.05 }),
      mkSeg(mainVid, 0, Math.min(7.5, mainVid.durationSec * 0.25, budget * 0.22), { transition: tr('smoothleft'), snapSpeech: true }),
      mkSeg(v3, Math.min(2.0, v3.durationSec * 0.25), Math.min(3.2, v3.durationSec * 0.45), { transition: tr('wipeleft'), speed: 1.12, motion: 'push_in' }),
      mkSeg(mainVid, mainVid.durationSec * 0.35, Math.min(9.5, mainVid.durationSec * 0.25, budget * 0.26), { transition: tr('dissolve'), snapSpeech: true }),
      mkSeg(v2, Math.max(0, v2.durationSec - 3.2), Math.min(3.0, v2.durationSec * 0.45), { transition: tr('fade'), speed: 0.9, motion: 'push_in' }),
      mkSeg(mainVid, Math.max(0, mainVid.durationSec - Math.min(7.0, mainVid.durationSec * 0.22)), Math.min(6.8, mainVid.durationSec * 0.22), { transition: tr('dissolve'), snapSpeech: true })
    ];
    return segs;
  }

  if (style === 1) {
    // 2. Story A-Roll + B-Roll Intercut: Alur utama V1 disisipi B-Roll dinamis V2 & V3
    return [
      mkSeg(mainVid, 0, Math.min(6.5, mainVid.durationSec * 0.28), { motion: 'push_in', snapSpeech: true }),
      mkSeg(v2, 0.5, Math.min(3.5, v2.durationSec * 0.55), { transition: tr('fade'), zoom: 1.05 }),
      mkSeg(mainVid, mainVid.durationSec * 0.32, Math.min(8.5, mainVid.durationSec * 0.26), { transition: tr('dissolve'), snapSpeech: true }),
      mkSeg(v3, Math.min(1.5, v3.durationSec * 0.2), Math.min(3.5, v3.durationSec * 0.5), { transition: tr('smoothright'), motion: 'push_in', speed: 1.08 }),
      mkSeg(mainVid, Math.max(0, mainVid.durationSec - Math.min(8.0, mainVid.durationSec * 0.25)), Math.min(7.8, mainVid.durationSec * 0.25), { transition: tr('fade'), snapSpeech: true })
    ];
  }

  if (style === 2) {
    // 3. Flash-Forward Climax Edit: Buka momen klimaks V3 -> dip-to-black -> bangun cerita V1 + V2
    return [
      mkSeg(v3, Math.max(0, v3.durationSec * 0.4), Math.min(2.8, v3.durationSec * 0.45), { zoom: 1.08, motion: 'push_in' }),
      mkSeg(mainVid, mainVid.durationSec * 0.12, Math.min(8.0, mainVid.durationSec * 0.25), { transition: tr('fadeblack'), snapSpeech: true }),
      mkSeg(v2, Math.min(2.5, v2.durationSec * 0.3), Math.min(3.5, v2.durationSec * 0.5), { transition: tr('smoothleft'), speed: 1.1 }),
      mkSeg(mainVid, mainVid.durationSec * 0.62, Math.min(8.5, mainVid.durationSec * 0.28), { transition: tr('dissolve'), motion: 'push_in', snapSpeech: true })
    ];
  }

  if (style === 3) {
    // 4. High-Energy Commercial Cut (Padat 16-24s, pergantian cepat lintas semua video!)
    return [
      mkSeg(v2, 0, Math.min(2.5, v2.durationSec * 0.4), { zoom: 1.06, speed: 1.12 }),
      mkSeg(mainVid, mainVid.durationSec * 0.08, Math.min(4.2, mainVid.durationSec * 0.2), { transition: tr('smoothleft'), speed: 1.05 }),
      mkSeg(v3, Math.min(1.2, v3.durationSec * 0.2), Math.min(2.8, v3.durationSec * 0.45), { transition: tr('circleopen'), speed: 1.15, motion: 'push_in' }),
      mkSeg(mainVid, mainVid.durationSec * 0.45, Math.min(4.5, mainVid.durationSec * 0.2), { transition: tr('wipeleft'), speed: 1.05 }),
      mkSeg(v2, Math.max(0, v2.durationSec - 3.0), Math.min(2.8, v2.durationSec * 0.45), { transition: tr('smoothright'), speed: 0.92, motion: 'push_in' }),
      mkSeg(v3, Math.max(0, v3.durationSec - 2.6), Math.min(2.5, v3.durationSec * 0.45), { transition: tr('fade'), zoom: 1.05 })
    ];
  }

  // 5. Cinematic Showcase Montage: Tempo elegan dissolve lintas semua video
  return [
    mkSeg(v2, 0.4, Math.min(3.6, v2.durationSec * 0.55), { motion: 'push_in', speed: 0.92 }),
    mkSeg(mainVid, mainVid.durationSec * 0.18, Math.min(8.0, mainVid.durationSec * 0.26), { transition: tr('dissolve'), snapSpeech: true }),
    mkSeg(v3, 0.5, Math.min(4.0, v3.durationSec * 0.55), { transition: tr('fade'), motion: 'pull_out', speed: 0.95 }),
    mkSeg(mainVid, Math.max(0, mainVid.durationSec - Math.min(7.5, mainVid.durationSec * 0.24)), Math.min(7.2, mainVid.durationSec * 0.24), { transition: tr('dissolve'), motion: 'push_in', snapSpeech: true })
  ];
}

export function buildHeuristicMultiVariantEdls(params: {
  mediaAssetId: string;
  mediaDurationSec: number;
  rawVideos?: DirectorRawSource[];
  memeClips?: DirectorMemeClipInput[];
  rulebook: BriefRulebook | null;
  targetConfig: TargetConfig;
  variantTargetConfigs?: TargetConfig[];
  transcript?: TranscriptPayload | null;
  silences: SilenceInterval[];
  pacingBlueprint?: PacingBlueprint | null;
  directorNote?: string;
}): PlannedClipDraft[] {
  const { rulebook, targetConfig, pacingBlueprint } = params;
  const memeClips = params.memeClips ?? [];
  const variantConfigs = params.variantTargetConfigs;
  const resolveVariantConfig = (idx: number): TargetConfig => variantConfigs?.[idx] ?? targetConfig;
  const rawSources = resolveRawSources(params);
  const count = targetConfig.batchCount;
  const endingMode: ClipEndingMode = targetConfig.clipEndingMode ?? 'complete_story';
  const assemblyMode: EditAssemblyMode = targetConfig.editAssemblyMode ?? 'cinema_remix';
  const enableTransitions = targetConfig.enableCinemaTransitions ?? true;
  const localized = getLocalizedTemplates(targetConfig, rulebook);
  const maxRuleDur = rulebook?.durationRules.maxSec ?? 60;

  // Kumpulkan bank teks on-screen dari brief (jika ada) untuk rotasi tiap variasi secara otentik
  const briefBankEntries: Array<{ angle: string; text: string }> = [];
  for (const bankItem of rulebook?.onScreenTextRule?.angleTextBank ?? []) {
    for (const ex of bankItem.examples) {
      briefBankEntries.push({ angle: bankItem.angle, text: ex });
    }
  }
  const isLiveMusicBrief =
    rulebook?.contentCategory === 'music_live_performance' || rulebook?.audioPolicy === 'strict_keep_original';

  const approvedCutsByMediaId = new Map<string, ApprovedCutInterval[]>();
  for (const s of rawSources) {
    if (s.approvedRetakeCuts && s.approvedRetakeCuts.length > 0) {
      approvedCutsByMediaId.set(s.id, s.approvedRetakeCuts);
    }
  }
  const applyRetakeCuts = (draftsList: PlannedClipDraft[]): PlannedClipDraft[] => {
    if (rulebook?.audioPolicy === 'strict_keep_original' || approvedCutsByMediaId.size === 0) {
      return draftsList;
    }
    return draftsList.map((d) => ({
      ...d,
      edl: {
        ...d.edl,
        segments: splitSegmentsExcludingCuts(d.edl.segments, approvedCutsByMediaId)
      }
    }));
  };

  // MODE 1: STORY-COHERENT A-ROLL + L-CUT B-ROLL (atau Cinema Visual Montage bila semua mentahan visual-only)
  const { aRollCreators, bRollVisuals } = classifyRawSources(rawSources);
  const minRuleDur = rulebook?.durationRules.minSec ?? 15;

  if (
    assemblyMode === 'cinema_remix' &&
    endingMode === 'complete_story' &&
    !pacingBlueprint &&
    !isLiveMusicBrief &&
    rawSources.length >= 2
  ) {
    const drafts: PlannedClipDraft[] = [];
    const aRollUseCounter = new Map<string, number>();

    for (let i = 0; i < count; i += 1) {
      const clipTarget = resolveVariantConfig(i);
      const clipLocalized = clipTarget === targetConfig ? localized : getLocalizedTemplates(clipTarget, rulebook);
      const tpl = clipLocalized.cinemaAngles[i % clipLocalized.cinemaAngles.length];
      const bankPick = briefBankEntries.length > 0 ? briefBankEntries[i % briefBankEntries.length] : null;

      if (aRollCreators.length >= 1) {
        // 1 kreator berbicara utuh per klip + True L-Cut B-Roll visual overlay (0 tabrakan suara lintas kreator!)
        const aRoll = aRollCreators[i % aRollCreators.length];
        const reuseIdx = aRollUseCounter.get(aRoll.id) ?? 0;
        aRollUseCounter.set(aRoll.id, reuseIdx + 1);

        const segments = buildCoherentARollSegments({
          aRoll,
          variantIdx: i,
          aRollReuseIdx: reuseIdx,
          minRuleDur,
          maxRuleDur,
          endingMode: clipTarget.clipEndingMode ?? endingMode
        });
        const totalDur = segments.reduce((sum, s) => sum + (s.endSec - s.startSec) / (s.speed ?? 1.0), 0);
        const bRollCutaways = buildBRollCutawaysForTimeline({
          bRollVisuals,
          totalClipDur: totalDur,
          variantIdx: i,
          isLiveMusicBrief
        });
        const memeInserts = buildMemeInsertsForTimeline({
          memeClips,
          totalClipDur: totalDur,
          bRollCutaways,
          variantIdx: i,
          rulebook,
          isLiveMusicBrief
        });
        const aiVisualInserts = buildAiVisualInsertsForTimeline({
          mode: clipTarget.aiVisualInsertMode,
          rulebook,
          targetConfig: clipTarget,
          totalClipDur: totalDur,
          bRollCutaways,
          memeInserts,
          variantIdx: i,
          isLiveMusicBrief
        });
        const coherentHook =
          bankPick?.text ??
          buildCoherentHookText({
            aRoll,
            rulebook,
            targetConfig: clipTarget,
            langCode: clipLocalized.lang.code,
            variantIdx: i,
            fallbackHook: tpl.hook
          });
        const creatorLabel = (aRoll.originalFilename ?? `Kreator ${i + 1}`).replace(/\.[^.]+$/, '').slice(0, 28);
        const edl = buildCompleteEdl({
          targetConfig: clipTarget,
          rulebook,
          segments,
          bRollCutaways,
          memeInserts,
          aiVisualInserts,
          hookText: coherentHook,
          ctaText: clipLocalized.defaultCta,
          colorGrade: clipTarget.colorGrade ?? 'viral_high_contrast',
          directorMode: 'local_cinema_heuristic',
          directorNote:
            params.directorNote ??
            `Story-Coherent A-Roll lokal (${creatorLabel}) + ${bRollCutaways.length} B-Roll L-Cut (0 tabrakan suara kreator).`
        });
        drafts.push({
          sequenceIndex: i + 1,
          angleTitle: bankPick ? `${bankPick.angle} #${i + 1}` : `${tpl.title} (${creatorLabel}) #${i + 1}`,
          hookSummary: coherentHook,
          edl
        });
      } else {
        // Semua video mentah adalah visual-only / B-Roll tanpa dialog -> aman melakukan montage multi-video penuh
        const segments = buildCinemaMultiVideoRemixSegments({
          rawSources,
          variantIdx: i,
          maxRuleDur,
          enableTransitions: clipTarget.enableCinemaTransitions ?? enableTransitions,
          endingMode: clipTarget.clipEndingMode ?? endingMode
        });
        const coherentHook =
          bankPick?.text ??
          buildCoherentHookText({
            aRoll: null,
            rulebook,
            targetConfig: clipTarget,
            langCode: clipLocalized.lang.code,
            variantIdx: i,
            fallbackHook: tpl.hook
          });
        const edl = buildCompleteEdl({
          targetConfig: clipTarget,
          rulebook,
          segments,
          hookText: coherentHook,
          ctaText: clipLocalized.defaultCta,
          colorGrade: clipTarget.colorGrade ?? 'viral_high_contrast',
          directorMode: 'local_cinema_heuristic',
          directorNote: params.directorNote ?? `Cinema Visual Montage lokal menggabungkan ${rawSources.length} sumber B-Roll dengan transisi sinematik.`
        });
        drafts.push({
          sequenceIndex: i + 1,
          angleTitle: bankPick ? `${bankPick.angle} #${i + 1}` : `${tpl.title} #${i + 1}`,
          hookSummary: coherentHook,
          edl
        });
      }
    }
    return applyRetakeCuts(drafts);
  }

  // MODE 2: SINGLE-SOURCE CLIPS / PART SERIES / FULL SOURCE / PACING CLONER
  const assignedSourceByIdx = Array.from({ length: count }, (_, i) => rawSources[i % rawSources.length]);
  const totalUsesPerSource = new Map<string, number>();
  for (const src of assignedSourceByIdx) {
    totalUsesPerSource.set(src.id, (totalUsesPerSource.get(src.id) ?? 0) + 1);
  }
  const seenCountPerSource = new Map<string, number>();
  const lastEndBySource = new Map<string, number>();
  const drafts: PlannedClipDraft[] = [];

  for (let i = 0; i < count; i += 1) {
    const src = assignedSourceByIdx[i];
    const sourceUseIdx = seenCountPerSource.get(src.id) ?? 0;
    const sourceTotalUses = totalUsesPerSource.get(src.id) ?? 1;
    seenCountPerSource.set(src.id, sourceUseIdx + 1);

    const totalDur = Math.max(1.2, src.durationSec);
    const tpl = localized.singleAngles[i % localized.singleAngles.length];

    let rawStart = 0;
    let rawEnd = totalDur;

    if (endingMode === 'full_source') {
      rawStart = 0;
      rawEnd = totalDur;
    } else if (isLiveMusicBrief && (src.energyPeaks?.length ?? 0) > 0 && totalDur > (rulebook?.durationRules.minSec ?? 8) + 1) {
      // Buka tepat pada puncak klimaks energi musik/harmoni yang terdeteksi FFmpeg (setiap variasi mendapat puncak berbeda)
      const peak = src.energyPeaks![sourceUseIdx % src.energyPeaks!.length];
      const minMusicDur = Math.max(8, rulebook?.durationRules.minSec ?? 8);
      const idealMusicDur = Math.min(totalDur, maxRuleDur, Math.max(minMusicDur + 4, rulebook?.durationRules.idealSec ?? 16));
      rawStart = Math.max(0, Math.min(peak.startSec, Math.max(0, totalDur - minMusicDur)));
      rawEnd = Math.min(totalDur, Math.max(rawStart + minMusicDur, rawStart + idealMusicDur));
    } else if (endingMode === 'part_series' && sourceTotalUses > 1 && totalDur >= 4) {
      const prevEnd = lastEndBySource.get(src.id) ?? 0;
      const remaining = Math.max(1.2, totalDur - prevEnd);
      const partsLeft = sourceTotalUses - sourceUseIdx;
      const targetPartLen = Math.min(maxRuleDur, Math.max(1.2, remaining / partsLeft));
      rawStart = prevEnd;
      rawEnd = sourceUseIdx === sourceTotalUses - 1 ? totalDur : Math.min(totalDur, prevEnd + targetPartLen);
    } else if (sourceTotalUses === 1 && totalDur <= maxRuleDur + 5) {
      rawStart = 0;
      rawEnd = totalDur;
    } else if (targetConfig.batchDiversityMode === 'distinct_moments' && totalDur > 6) {
      const targetLen = Math.min(
        totalDur,
        maxRuleDur,
        Math.max(rulebook?.durationRules.minSec ?? 15, Math.round(totalDur / Math.max(1, sourceTotalUses)))
      );
      const maxStart = Math.max(0, totalDur - targetLen);
      const step = sourceTotalUses > 1 ? maxStart / (sourceTotalUses - 1) : 0;
      rawStart = step * sourceUseIdx;
      rawEnd = Math.min(totalDur, rawStart + targetLen);
    } else {
      const sliceLen = Math.min(totalDur, maxRuleDur);
      rawStart = totalDur > sliceLen + 1 ? Math.min(totalDur - sliceLen, sourceUseIdx * 0.35) : 0;
      rawEnd = Math.min(totalDur, rawStart + sliceLen);
    }

    const snapped = snapSegmentToSpeechBoundary({
      startSec: rawStart,
      endSec: rawEnd,
      mediaDurationSec: totalDur,
      words: src.transcript?.words ?? [],
      silences: src.silences,
      mode: endingMode,
      maxAllowedEndSec: endingMode === 'full_source' ? totalDur : Math.min(totalDur, rawStart + maxRuleDur + 4)
    });

    lastEndBySource.set(src.id, snapped.endSec);

    const startSec = snapped.startSec;
    const endSec = snapped.endSec;
    const sliceDur = Math.max(0.6, endSec - startSec);

    let segments: EdlDocument['segments'];
    if (pacingBlueprint) {
      segments = buildPacedSegmentsFromBlueprint({
        mediaAssetId: src.id,
        windowStartSec: startSec,
        windowEndSec: endSec,
        mediaDurationSec: totalDur,
        blueprint: pacingBlueprint,
        variantIdx: i
      });
    } else if (targetConfig.framingMode === 'auto_face_track' && sliceDur >= 3.5) {
      const winCount = Math.min(4, Math.max(2, Math.round(sliceDur / 2.8)));
      const winLen = sliceDur / winCount;
      segments = Array.from({ length: winCount }, (_, wIdx) => {
        const s = Math.round((startSec + wIdx * winLen) * 100) / 100;
        const e = wIdx === winCount - 1
          ? Math.round(endSec * 100) / 100
          : Math.round((startSec + (wIdx + 1) * winLen) * 100) / 100;
        return {
          mediaAssetId: src.id,
          startSec: s,
          endSec: Math.max(s + 0.5, e),
          zoom: i % 2 === 1 && wIdx % 2 === 1 ? 1.08 : 1.0,
          cropX: 'center' as const,
          focusX: 0.5,
          transition: 'cut' as const,
          transitionDurationSec: 0.3,
          speed: 1.0,
          motion: 'none' as const
        };
      });
    } else {
      segments = [
        {
          mediaAssetId: src.id,
          startSec,
          endSec: Math.max(startSec + 0.6, endSec),
          zoom: i % 2 === 1 ? 1.06 : 1.0,
          cropX: 'center' as const,
          transition: 'cut' as const,
          transitionDurationSec: 0.3,
          speed: 1.0,
          motion: 'none' as const
        }
      ];
    }

    const clipTarget = resolveVariantConfig(i);
    const clipLocalized = clipTarget === targetConfig ? localized : getLocalizedTemplates(clipTarget, rulebook);
    const isPartSeries = (clipTarget.clipEndingMode ?? endingMode) === 'part_series' && count > 1;
    const isLastPart = i === count - 1;
    const ctaText = isPartSeries
      ? (isLastPart ? clipLocalized.partFinalCta : clipLocalized.partTeaserCta(i + 2))
      : clipLocalized.defaultCta;

    const bankPick = briefBankEntries.length > 0 ? briefBankEntries[i % briefBankEntries.length] : null;
    const partLabel = isPartSeries ? `Part ${i + 1}` : `#${i + 1}`;
    const angleTitle = bankPick ? `${bankPick.angle} ${partLabel}` : `${tpl.title} ${partLabel}`;
    const chosenHook = bankPick?.text ?? tpl.hook;
    const hookText = isPartSeries && i > 0 ? `Part ${i + 1}: ${chosenHook}` : chosenHook;

    const singleMemeInserts = buildMemeInsertsForTimeline({
      memeClips,
      totalClipDur: sliceDur,
      bRollCutaways: [],
      variantIdx: i,
      rulebook,
      isLiveMusicBrief
    });
    const singleAiVisualInserts = buildAiVisualInsertsForTimeline({
      mode: clipTarget.aiVisualInsertMode,
      rulebook,
      targetConfig: clipTarget,
      totalClipDur: sliceDur,
      bRollCutaways: [],
      memeInserts: singleMemeInserts,
      variantIdx: i,
      isLiveMusicBrief
    });

    const edl = buildCompleteEdl({
      targetConfig: clipTarget,
      rulebook,
      segments,
      memeInserts: singleMemeInserts,
      aiVisualInserts: singleAiVisualInserts,
      hookText,
      ctaText,
      colorGrade: clipTarget.colorGrade ?? 'natural',
      directorMode: 'local_cinema_heuristic',
      directorNote: params.directorNote
    });

    drafts.push({
      sequenceIndex: i + 1,
      angleTitle,
      hookSummary: hookText,
      edl
    });
  }

  return applyRetakeCuts(drafts);
}

export async function planMultiVariantEdls(params: {
  userId: string;
  mediaAssetId: string;
  mediaDurationSec: number;
  rawVideos?: DirectorRawSource[];
  memeClips?: DirectorMemeClipInput[];
  storyboards?: VideoStoryboard[];
  rulebook: BriefRulebook | null;
  targetConfig: TargetConfig;
  variantTargetConfigs?: TargetConfig[];
  transcript: TranscriptPayload | null;
  silences: SilenceInterval[];
  pacingBlueprint?: PacingBlueprint | null;
  campaignPlaybook?: CampaignLearningPlaybookData | null;
}): Promise<{
  drafts: PlannedClipDraft[];
  tokensUsed: number;
  mode: 'ai_vision' | 'ai_text' | 'local_cinema_heuristic';
  usedModel?: string;
  directorNote?: string;
}> {
  const rawSources = resolveRawSources(params);
  const playbook = params.campaignPlaybook && params.campaignPlaybook.totalSamples > 0 ? params.campaignPlaybook : null;
  const alloc = computeExploitExploreAllocation(params.targetConfig.batchCount, playbook?.explorationRatioPct ?? 30);
  const memoryTag =
    playbook && playbook.maturityLevel !== 'collecting'
      ? ` | Memori Campaign 70/30 (${alloc.exploitCount} Exploit / ${alloc.exploreCount} Explore dari ${playbook.totalSamples} sampel)`
      : playbook
        ? ` | Memori Hipotesis Awal (${playbook.totalSamples}/3 sampel)`
        : '';

  const heuristicDrafts = buildHeuristicMultiVariantEdls({
    ...params,
    rawVideos: rawSources,
    directorNote: memoryTag
      ? `Cinema Multi-Video Remix lokal${memoryTag}.`
      : undefined
  });
  const brainKey = await getActiveKeyForRole(params.userId, 'brain');
  if (!brainKey) {
    return {
      drafts: heuristicDrafts,
      tokensUsed: 0,
      mode: 'local_cinema_heuristic',
      directorNote: `Tidak ada kunci Brain aktif; menggunakan Cinema Remix Engine lokal${memoryTag}.`
    };
  }

  const localized = getLocalizedTemplates(params.targetConfig, params.rulebook);
  const endingMode: ClipEndingMode = params.targetConfig.clipEndingMode ?? 'complete_story';
  const assemblyMode: EditAssemblyMode = params.targetConfig.editAssemblyMode ?? 'cinema_remix';
  const enableTransitions = params.targetConfig.enableCinemaTransitions ?? true;
  const maxRuleDur = params.rulebook?.durationRules.maxSec ?? 60;
  const minRuleDur = params.rulebook?.durationRules.minSec ?? 15;
  const hasVisionImages = Boolean(params.storyboards && params.storyboards.length > 0);

  const { aRollCreators, bRollVisuals, spokenCountById } = classifyRawSources(rawSources);
  const aRollIdSet = new Set(aRollCreators.map((s) => s.id));
  const bRollIdSet = new Set(bRollVisuals.map((s) => s.id));
  const isLiveMusicBrief =
    params.rulebook?.contentCategory === 'music_live_performance' || params.rulebook?.audioPolicy === 'strict_keep_original';

  const remixDirective =
    assemblyMode === 'cinema_remix' && rawSources.length >= 2 && aRollCreators.length >= 1
      ? 'STORY-COHERENT A-ROLL + TRUE L-CUT B-ROLL MODE (CRITICAL QUALITY RULE): ' +
        'Each clip MUST select EXACTLY ONE "a_roll_creator" video for segments[] so ONE single speaker delivers ONE coherent story from start to finish. ' +
        'NEVER splice two different "a_roll_creator" videos into segments[] of the same clip (that causes jarring creator voice collisions!). ' +
        'Use different "a_roll_creator" videos across the N variations when available. ' +
        'Within that single A-Roll, use 1-3 chronological jump/punch-zoom beats (transition:"cut", zoom 1.0 or 1.06) snapped cleanly to pauses. ' +
        (bRollVisuals.length >= 1
          ? 'To keep visual retention high, add 2-3 short visual cutaways (2.0-3.0s each) from "b_roll_visual" sources into bRollCutaways[] ({"mediaAssetId","sourceStartSec","sourceEndSec","timelineStartSec","timelineEndSec","zoom"}) so product shots overlay visually while the A-Roll voice continues uninterrupted (True L-Cut)! '
          : '') +
        `Keep total clip duration strictly between ${minRuleDur}s and ${maxRuleDur}s so Brief Compliance PASSES!`
      : assemblyMode === 'cinema_remix' && rawSources.length >= 2
        ? 'CINEMA VISUAL MONTAGE MODE (ALL SOURCES VISUAL-ONLY): Combine the best shots across MULTIPLE rawVideos[] (2-3 mediaAssetIds per clip) with smooth transitions ("fade","dissolve","smoothleft","smoothright","wipeleft","fadeblack") and camera motion ("push_in","pull_out","none"). ' +
          `Keep total clip duration strictly between ${minRuleDur}s and ${maxRuleDur}s so Brief Compliance PASSES!`
        : `MULTI-VIDEO RULE: You are provided ${rawSources.length} raw source video(s). Distribute clips across ALL uploaded rawVideos and keep total duration between ${minRuleDur}s and ${maxRuleDur}s.`;

  const endingInstruction =
    endingMode === 'full_source'
      ? 'MODE FULL_SOURCE: Keep source videos complete without cutting off the ending.'
      : endingMode === 'part_series'
        ? 'MODE PART_SERIES: Structure sequential Part 1, Part 2, ... with Part 2 teaser in ctaText.'
        : 'MODE COMPLETE_STORY: NEVER cut a speaker mid-sentence! Align startSec & endSec to complete thoughts/pauses.';

  const languageRule =
    localized.lang.code === 'en'
      ? `STRICT LANGUAGE LOCK (${localized.lang.label} for country ${params.targetConfig.countryCode}): ALL angleTitle, hookSummary, hookBannerText, and ctaText MUST be 100% written in natural ${localized.lang.label}. ZERO Indonesian words allowed!`
      : 'BAHASA KONTEN: Tulis angleTitle, hookSummary, hookBannerText, dan ctaText dalam Bahasa Indonesia santai dan tajam tanpa em-dash.';

  const memoryDirective =
    playbook && playbook.maturityLevel !== 'collecting'
      ? `ROLLING CAMPAIGN PLAYBOOK (70/30 RULE): Follow winningHooks & activeGuardrails and strictly avoid retentionKillers for the first ${alloc.exploitCount} clip(s) (EXPLOIT ~70%). Reserve the remaining ${alloc.exploreCount} clip(s) (EXPLORE ~30%) for bold fresh experimental hooks/angles so content stays fresh.`
      : playbook
        ? 'CAMPAIGN MEMORY (COLLECTING < 3 SAMPLES): Treat campaignMemory hints as light hypotheses only; do NOT overfit to 1-2 videos.'
        : '';

  const musicLiveDirective =
    params.rulebook?.audioPolicy === 'strict_keep_original' ||
    params.rulebook?.contentCategory === 'music_live_performance'
      ? `LIVE MUSIC PERFORMANCE LOCK (CRITICAL PAYOUT RULE): Keep 100% original live performance audio! Set speed=1.0 on EVERY segment (never speed-ramp live music). Open each clip directly on one of the detected audioEnergyPeaksSec (strongest musical moment / harmony / crowd reaction) for at least ${minRuleDur}s continuous musical flow (do NOT chop mid-bar across random videos). ` +
        (params.rulebook?.onScreenTextRule?.textCase === 'lowercase'
          ? 'Format hookBannerText strictly in natural lowercase, short, punchy, inspired by briefRulebook.onScreenTextRule.angleTextBank.'
          : '')
      : '';

  const systemPrompt =
    'You are an award-winning Viral Cinema Video Director for TikTok, Instagram Reels & YouTube Shorts. ' +
    'Return compact valid JSON ONLY: {"clips":[{"angleTitle":string,"hookSummary":string,"hookBannerText":string,"ctaText":string,"segments":[{"mediaAssetId":string,"startSec":number,"endSec":number,"zoom":number,"cropX":"center"|"left"|"right","transition":"cut"|"fade"|"dissolve"|"smoothleft"|"smoothright"|"wipeleft"|"fadeblack"|"circleopen","speed":number,"motion":"none"|"push_in"|"pull_out"}],"bRollCutaways":[{"mediaAssetId":string,"sourceStartSec":number,"sourceEndSec":number,"timelineStartSec":number,"timelineEndSec":number,"zoom":number}]}]}. ' +
    `Create EXACTLY ${params.targetConfig.batchCount} clips. ` +
    'Use ONLY exact mediaAssetId values from rawVideos[] with 0 <= startSec < endSec <= durationSec and speed between 0.8 and 1.25. ' +
    'Write specific, high-retention hookBannerText referencing the actual product/story from the brief or transcript (NEVER generic filler like "Behind the scenes nobody expected"). ' +
    'NEVER put audience demographics, country codes, or parenthetical tags like "(US)" or "(Young Creators & Professionals)" inside hookBannerText or ctaText. ' +
    `${remixDirective} ${endingInstruction} ${languageRule} ${memoryDirective} ${musicLiveDirective}`.trim();

  const wordsPerVideoBudget = Math.max(55, Math.floor(220 / Math.max(1, rawSources.length)));
  const rawVideosPayload = rawSources.map((src, idx) => {
    const words = src.transcript?.words ?? [];
    const spokenWordCount = spokenCountById.get(src.id) ?? 0;
    const role = aRollIdSet.has(src.id) ? 'a_roll_creator' : 'b_roll_visual';
    const sample = words
      .slice(0, wordsPerVideoBudget)
      .map((w) => `[${w.startSec.toFixed(1)}]${w.word}`)
      .join(' ');
    const sb = params.storyboards?.find((s) => s.mediaAssetId === src.id);
    return {
      index: idx + 1,
      mediaAssetId: src.id,
      role,
      spokenWordCount,
      filename: src.originalFilename ?? `raw-${idx + 1}.mp4`,
      durationSec: Math.round(src.durationSec * 100) / 100,
      storyboardGridTimestampsSec: sb?.frameTimestampsSec ?? null,
      audioEnergyPeaksSec: (src.energyPeaks ?? []).map((p) => ({
        startSec: p.startSec,
        endSec: p.endSec,
        energyScore: p.energyScore,
        label: p.label
      })),
      transcriptSample: sample || '(visual-only B-roll / product footage; ideal for bRollCutaways)'
    };
  });

  const images: MultimodalImagePart[] = (params.storyboards ?? []).map((sb, idx) => ({
    label: `Storyboard Contact Sheet #${idx + 1} for mediaAssetId="${sb.mediaAssetId}" (${sb.filename}, duration ${sb.durationSec}s). Grid 3x2 left-to-right, top-to-bottom timestamps (sec): [${sb.frameTimestampsSec.join(', ')}]`,
    mimeType: sb.mimeType,
    dataBase64: sb.dataBase64
  }));

  const userPrompt = JSON.stringify({
    requestedCount: params.targetConfig.batchCount,
    editAssemblyMode: assemblyMode,
    clipEndingMode: endingMode,
    enableCinemaTransitions: enableTransitions,
    targetLanguage: localized.lang.label,
    briefDurationRangeSec: { minSec: minRuleDur, maxSec: maxRuleDur },
    targetConfig: {
      platform: params.targetConfig.platform,
      countryCode: params.targetConfig.countryCode,
      languageStyle: params.targetConfig.languageStyle,
      ageGroup: params.targetConfig.ageGroup,
      personaNiche: params.targetConfig.personaNiche,
      controversyLevel: params.targetConfig.controversyLevel,
      hookType: params.targetConfig.hookType,
      emotionalTrigger: params.targetConfig.emotionalTrigger,
      primaryKpi: params.targetConfig.primaryKpi,
      editingStyle: params.targetConfig.editingStyle
    },
    variantStrategies:
      params.variantTargetConfigs && params.variantTargetConfigs.length > 0
        ? params.variantTargetConfigs.map((vc, idx) => ({
            clipIndex: idx + 1,
            hookType: vc.hookType,
            controversyLevel: vc.controversyLevel,
            primaryKpi: vc.primaryKpi,
            editingStyle: vc.editingStyle,
            audioMode: vc.initialAudioMode,
            colorGrade: vc.colorGrade
          }))
        : null,
    briefRulebook: params.rulebook,
    campaignMemory: playbook
      ? {
          maturityLevel: playbook.maturityLevel,
          totalSamples: playbook.totalSamples,
          allocation: alloc,
          winningHooks: playbook.winningHooks.map((w) => `${w.pattern} (${w.sampleCount}x, avg ${w.avgViews} views)`),
          retentionKillers: playbook.retentionKillers.map((k) => `${k.pattern} (${k.sampleCount}x)`),
          activeGuardrails: playbook.activeGuardrails.map((g) => `${g.pattern} (${g.sampleCount}x strong)`)
        }
      : null,
    rawVideos: rawVideosPayload
  });

  try {
    const res = await generateStructuredJsonWithByok({
      key: brainKey,
      systemPrompt,
      userPrompt,
      images: images.length > 0 ? images : undefined,
      temperature: 0.45,
      maxOutputTokens: Math.min(6144, Math.max(2048, params.targetConfig.batchCount * 720))
    });
    const parsed = AiDirectorResponseSchema.parse(res.json);
    const sourceMap = new Map(rawSources.map((s) => [s.id, s]));
    const modeTag = hasVisionImages ? 'ai_vision' as const : 'ai_text' as const;
    const note = hasVisionImages
      ? `Disutradarai ${res.usedModel} Vision AI (melihat ${images.length} storyboard video | ${res.tokensUsed} token)`
      : `Disutradarai ${res.usedModel} AI (${res.tokensUsed} token)`;

    const normalized: PlannedClipDraft[] = [];
    const targetCount = params.targetConfig.batchCount;

    for (let idx = 0; idx < targetCount; idx += 1) {
      const aiClip = parsed.clips[idx];
      const fallback = heuristicDrafts[idx];
      if (!aiClip) {
        if (fallback) normalized.push(fallback);
        continue;
      }

      const rawSegs = aiClip.segments ?? aiClip.edl?.segments ?? [];
      const sanitizedSegments: EdlDocument['segments'] = [];

      for (let sIdx = 0; sIdx < rawSegs.length; sIdx += 1) {
        const seg = rawSegs[sIdx];
        const src = sourceMap.get(seg.mediaAssetId) ?? rawSources[(idx + sIdx) % rawSources.length];
        const shouldSnap = (src.transcript?.words?.length ?? 0) > 0 && (seg.endSec - seg.startSec) >= 4.0;
        const boundedStart = Math.max(0, Math.min(seg.startSec, Math.max(0, src.durationSec - 0.8)));
        const boundedEnd = Math.min(src.durationSec, Math.max(boundedStart + 0.7, seg.endSec));
        const snapped = shouldSnap
          ? snapSegmentToSpeechBoundary({
              startSec: boundedStart,
              endSec: boundedEnd,
              mediaDurationSec: src.durationSec,
              words: src.transcript?.words ?? [],
              silences: src.silences,
              mode: endingMode === 'full_source' ? 'complete_story' : endingMode,
              maxAllowedEndSec: Math.min(src.durationSec, boundedStart + maxRuleDur)
            })
          : { startSec: Math.round(boundedStart * 100) / 100, endSec: Math.round(boundedEnd * 100) / 100 };

        sanitizedSegments.push({
          mediaAssetId: src.id,
          startSec: snapped.startSec,
          endSec: snapped.endSec,
          zoom: Math.round(Math.min(2.5, Math.max(1.0, seg.zoom ?? 1.0)) * 100) / 100,
          cropX: seg.cropX ?? 'center',
          transition: sIdx === 0 ? 'cut' : (enableTransitions ? (seg.transition ?? 'fade') : 'cut'),
          transitionDurationSec: Math.min(0.45, Math.max(0.18, seg.transitionDurationSec ?? 0.3)),
          speed: Math.round(Math.min(1.5, Math.max(0.75, seg.speed ?? 1.0)) * 100) / 100,
          motion: seg.motion ?? 'none'
        });
      }

      // Guard Koherensi Cerita (M29A):
      // 1) Jika ada A-Roll kreator berbicara, dilarang mencampur >= 2 kreator berbeda pada segments[] dalam 1 klip!
      // 2) Jika seluruh video visual-only (B-Roll) pada mode cinema_remix, pastikan tetap menggabungkan >= 2 sumber visual.
      const distinctARollIdsInClip = Array.from(
        new Set(sanitizedSegments.map((s) => s.mediaAssetId).filter((id) => aRollIdSet.has(id)))
      );
      const uniqueInClip = new Set(sanitizedSegments.map((s) => s.mediaAssetId));
      let finalSegments = sanitizedSegments;
      if (sanitizedSegments.length === 0) {
        finalSegments = fallback.edl.segments;
      } else if (aRollCreators.length >= 1 && distinctARollIdsInClip.length > 1) {
        // AI tidak sengaja mencampur > 1 kreator berbicara -> pakai rencana A-Roll koheren lokal agar suara tidak tabrakan
        finalSegments = fallback.edl.segments;
      } else if (
        aRollCreators.length === 0 &&
        assemblyMode === 'cinema_remix' &&
        rawSources.length >= 2 &&
        uniqueInClip.size < 2
      ) {
        finalSegments = fallback.edl.segments;
      }

      const finalTimelineDur = finalSegments.reduce(
        (sum, s) => sum + Math.max(0.5, (s.endSec - s.startSec) / (s.speed ?? 1.0)),
        0
      );

      // Validasi & sanitasi True L-Cut bRollCutaways dari AI (utamakan sumber b_roll_visual, non-overlap)
      const rawAiCutaways = aiClip.bRollCutaways ?? aiClip.edl?.bRollCutaways ?? [];
      const sanitizedCutaways: EdlBRollCutaway[] = [];
      let lastCutawayEnd = 0;
      for (const cut of rawAiCutaways) {
        const bSrc = sourceMap.get(cut.mediaAssetId);
        if (!bSrc) continue;
        // Jika tersedia b_roll_visual, pastikan cutaway berasal dari b_roll_visual agar tidak menimpa wajah kreator lain
        if (bRollIdSet.size > 0 && !bRollIdSet.has(bSrc.id)) continue;
        const srcStart = Math.max(0, Math.min(cut.sourceStartSec, Math.max(0, bSrc.durationSec - 0.6)));
        const srcEnd = Math.min(bSrc.durationSec, Math.max(srcStart + 0.6, cut.sourceEndSec));
        const tStart = Math.max(lastCutawayEnd + 0.5, Math.min(cut.timelineStartSec, Math.max(0, finalTimelineDur - 1.0)));
        const desiredDur = Math.min(srcEnd - srcStart, Math.max(0.6, cut.timelineEndSec - cut.timelineStartSec));
        const tEnd = Math.min(finalTimelineDur - 0.3, tStart + desiredDur);
        if (tEnd - tStart < 0.6) continue;
        const actualDur = tEnd - tStart;
        sanitizedCutaways.push({
          mediaAssetId: bSrc.id,
          sourceStartSec: Math.round(srcStart * 100) / 100,
          sourceEndSec: Math.round(Math.min(bSrc.durationSec, srcStart + actualDur) * 100) / 100,
          timelineStartSec: Math.round(tStart * 100) / 100,
          timelineEndSec: Math.round(tEnd * 100) / 100,
          zoom: Math.round(Math.min(1.5, Math.max(1.0, cut.zoom ?? 1.02)) * 100) / 100
        });
        lastCutawayEnd = tEnd;
      }

      const finalCutaways =
        sanitizedCutaways.length > 0
          ? sanitizedCutaways
          : aRollCreators.length >= 1 && bRollVisuals.length >= 1 && !isLiveMusicBrief
            ? buildBRollCutawaysForTimeline({
                bRollVisuals,
                totalClipDur: finalTimelineDur,
                variantIdx: idx,
                isLiveMusicBrief
              })
            : [];

      const sanitizeCopy = (text: string | undefined, backup: string): string => {
        const cleaned = (text ?? '').trim();
        if (!cleaned) return backup;
        if (localized.lang.code === 'en' && INDONESIAN_LEAK_REGEX.test(cleaned)) {
          return backup;
        }
        return cleaned;
      };

      const angleTitle = sanitizeCopy(aiClip.angleTitle, fallback.angleTitle);
      const hookSummary = sanitizeCopy(aiClip.hookSummary, fallback.hookSummary);
      const hookBannerText = sanitizeCopy(
        aiClip.hookBannerText ?? aiClip.edl?.hookBanner?.text ?? aiClip.hookSummary,
        fallback.edl.hookBanner.text
      );
      const ctaText = sanitizeCopy(
        aiClip.ctaText ?? aiClip.edl?.complianceOverlays?.ctaText,
        fallback.edl.complianceOverlays.ctaText
      );

      const aiApprovedCutsByMedia = new Map<string, ApprovedCutInterval[]>();
      for (const s of rawSources) {
        if (s.approvedRetakeCuts && s.approvedRetakeCuts.length > 0) {
          aiApprovedCutsByMedia.set(s.id, s.approvedRetakeCuts);
        }
      }
      const retakeCleanedSegments =
        params.rulebook?.audioPolicy === 'strict_keep_original' || aiApprovedCutsByMedia.size === 0
          ? finalSegments
          : splitSegmentsExcludingCuts(finalSegments, aiApprovedCutsByMedia);

      const clipTarget = params.variantTargetConfigs?.[idx] ?? params.targetConfig;
      const aiMemeInserts = buildMemeInsertsForTimeline({
        memeClips: params.memeClips ?? [],
        totalClipDur: finalTimelineDur,
        bRollCutaways: finalCutaways,
        variantIdx: idx,
        rulebook: params.rulebook,
        isLiveMusicBrief
      });
      const aiVisualInserts = buildAiVisualInsertsForTimeline({
        mode: clipTarget.aiVisualInsertMode,
        rulebook: params.rulebook,
        targetConfig: clipTarget,
        totalClipDur: finalTimelineDur,
        bRollCutaways: finalCutaways,
        memeInserts: aiMemeInserts,
        variantIdx: idx,
        isLiveMusicBrief
      });
      normalized.push({
        sequenceIndex: idx + 1,
        angleTitle,
        hookSummary,
        edl: buildCompleteEdl({
          targetConfig: clipTarget,
          rulebook: params.rulebook,
          segments: retakeCleanedSegments,
          bRollCutaways: finalCutaways,
          memeInserts: aiMemeInserts,
          aiVisualInserts,
          hookText: hookBannerText,
          ctaText,
          colorGrade: clipTarget.colorGrade ?? 'viral_high_contrast',
          directorMode: modeTag,
          directorNote: note
        })
      });
    }

    return {
      drafts: normalized.length > 0 ? normalized : heuristicDrafts,
      tokensUsed: res.tokensUsed,
      mode: modeTag,
      usedModel: res.usedModel,
      directorNote: note
    };
  } catch (err) {
    const errReason = err instanceof Error ? err.message.slice(0, 140) : 'Respons AI tidak valid';
    console.warn(`[EdlDirector] Fallback ke Cinema Lokal (${brainKey.provider}/${brainKey.defaultModel}): ${errReason}`);
    const note = `Mode Cinema Lokal aktif (AI fallback: ${errReason})`;
    const annotatedDrafts = heuristicDrafts.map((d) => ({
      ...d,
      edl: {
        ...d.edl,
        directorMode: 'local_cinema_heuristic' as const,
        directorNote: note
      }
    }));
    return {
      drafts: annotatedDrafts,
      tokensUsed: 0,
      mode: 'local_cinema_heuristic',
      directorNote: note
    };
  }
}
