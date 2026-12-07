import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { z } from 'zod';
import {
  AudioDiagnosticSchema,
  type AudioDiagnostic,
  type EmbeddedSubtitleSource
} from '@clip/shared';
import { env } from '../../config/env.js';
import { resolveSafeStoragePath } from '../../config/storage.js';
import { mediaRepository } from '../../repositories/media.repository.js';
import { generateStructuredJsonWithByok, getActiveKeyForRole } from '../ai/llm-json.adapter.js';
import { extractVideoStoryboards, type VideoStoryboard } from './vision-storyboard.service.js';

const VisionSubtitleDetectionSchema = z.object({
  hasBurnedInSubtitles: z.boolean(),
  confidence: z.number().min(0).max(1).default(0.5),
  detectedSampleText: z.string().max(180).optional().default(''),
  reason: z.string().max(260).optional().default('')
});

export interface EmbeddedSubtitleCheckResult {
  checked: boolean;
  cached: boolean;
  hasEmbeddedSubtitles: boolean;
  source: EmbeddedSubtitleSource;
  confidence: number;
  sampleText: string;
  note: string;
  updatedDiagnostic: AudioDiagnostic;
}

export function parseAudioDiagnosticSafe(rawJson: string | null | undefined, hasAudio: boolean): AudioDiagnostic {
  if (rawJson) {
    try {
      return AudioDiagnosticSchema.parse(JSON.parse(rawJson));
    } catch {
      // Fallback ke struktur default valid bila data lama tidak lengkap
    }
  }
  return AudioDiagnosticSchema.parse({
    hasAudio,
    meanVolumeDb: null,
    maxVolumeDb: null,
    loudnessLufs: null,
    recommendedAudioMode: hasAudio ? 'original_normalized' : 'mute_for_platform_sound',
    reason: hasAudio
      ? 'Audio terdeteksi pada video sumber.'
      : 'Video tanpa trek audio (Visual-Only).'
  });
}

export interface LocalSubtitleHeuristicResult {
  hasEmbeddedSubtitles: boolean;
  confidence: number;
  matchedFrames: number;
  sampledFrames: number;
  reason: string;
}

const HEURISTIC_W = 240;
const HEURISTIC_H = 320;

function extractRawRgbFrame(absPath: string, timestampSec: number): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const args = [
      '-v', 'error',
      '-ss', Math.max(0, timestampSec).toFixed(2),
      '-i', absPath,
      '-frames:v', '1',
      '-vf', `scale=${HEURISTIC_W}:${HEURISTIC_H}:flags=fast_bilinear`,
      '-pix_fmt', 'rgb24',
      '-f', 'rawvideo',
      'pipe:1'
    ];
    const proc = spawn(env.FFMPEG_PATH, args, { shell: false });
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      proc.kill();
      resolve(null);
    }, 8000);

    proc.stdout.on('data', (d: Buffer) => chunks.push(d));
    proc.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return resolve(null);
      const buf = Buffer.concat(chunks);
      const expected = HEURISTIC_W * HEURISTIC_H * 3;
      if (buf.length < expected) return resolve(null);
      resolve(buf.subarray(0, expected));
    });
  });
}

function analyzeFrameForBurnedCaptions(rgb: Buffer): {
  detected: boolean;
  strokeEdges: number;
  activeTextRows: number;
} {
  // Pindai pita caption umum Reels/TikTok/Shorts (40% - 86% tinggi frame, 10% - 90% lebar frame)
  const yStart = Math.floor(HEURISTIC_H * 0.40);
  const yEnd = Math.floor(HEURISTIC_H * 0.86);
  const xStart = Math.floor(HEURISTIC_W * 0.10);
  const xEnd = Math.floor(HEURISTIC_W * 0.90);

  const lumaAt = (x: number, y: number): number => {
    const off = (y * HEURISTIC_W + x) * 3;
    return 0.299 * rgb[off] + 0.587 * rgb[off + 1] + 0.114 * rgb[off + 2];
  };

  let strokeEdges = 0;
  let brightCount = 0;
  let activeTextRows = 0;
  const totalPixels = (yEnd - yStart) * (xEnd - xStart);

  for (let y = yStart; y < yEnd; y += 1) {
    let rowEdges = 0;
    for (let x = xStart; x < xEnd; x += 1) {
      const off = (y * HEURISTIC_W + x) * 3;
      const r = rgb[off];
      const g = rgb[off + 1];
      const b = rgb[off + 2];

      const isWhiteText = r >= 216 && g >= 216 && b >= 216;
      const isYellowText = r >= 212 && g >= 178 && b <= 125;
      if (!isWhiteText && !isYellowText) continue;

      brightCount += 1;

      // Periksa outline/bayangan gelap berjarak 1-2px (ciri khas teks subtitle burn-in kontras tinggi)
      const hasDarkBorder =
        lumaAt(x - 2, y) <= 65 ||
        lumaAt(x + 2, y) <= 65 ||
        lumaAt(x, y - 2) <= 65 ||
        lumaAt(x, y + 2) <= 65 ||
        lumaAt(x - 1, y) <= 65 ||
        lumaAt(x + 1, y) <= 65;

      if (hasDarkBorder) {
        strokeEdges += 1;
        rowEdges += 1;
      }
    }
    if (rowEdges >= 5) {
      activeTextRows += 1;
    }
  }

  const brightRatio = brightCount / Math.max(1, totalPixels);
  const detected = strokeEdges >= 50 && activeTextRows >= 5 && brightRatio <= 0.38;
  return { detected, strokeEdges, activeTextRows };
}

// Lapisan Fallback $0 CPU: mendeteksi teks subtitle tertanam (putih/kuning + outline gelap) pada 3 frame (25%, 50%, 75%)
export async function detectEmbeddedSubtitlesLocalHeuristic(
  filePathOrAbs: string,
  durationSec: number
): Promise<LocalSubtitleHeuristicResult> {
  const absPath = fs.existsSync(filePathOrAbs) ? filePathOrAbs : resolveSafeStoragePath(filePathOrAbs);
  if (!fs.existsSync(absPath)) {
    return {
      hasEmbeddedSubtitles: false,
      confidence: 0,
      matchedFrames: 0,
      sampledFrames: 0,
      reason: 'Berkas video tidak ditemukan untuk analisis lokal.'
    };
  }

  const safeDur = Math.max(1.0, durationSec || 5);
  const timestamps = [safeDur * 0.25, safeDur * 0.5, safeDur * 0.75];
  let sampledFrames = 0;
  let matchedFrames = 0;

  for (const ts of timestamps) {
    const frame = await extractRawRgbFrame(absPath, ts);
    if (!frame) continue;
    sampledFrames += 1;
    const stats = analyzeFrameForBurnedCaptions(frame);
    if (stats.detected) {
      matchedFrames += 1;
    }
  }

  const hasEmbeddedSubtitles = sampledFrames >= 2 && matchedFrames >= 2;
  const confidence = sampledFrames > 0 ? Math.round((matchedFrames / sampledFrames) * 100) / 100 : 0;
  return {
    hasEmbeddedSubtitles,
    confidence: hasEmbeddedSubtitles ? Math.max(0.7, confidence) : Math.min(0.35, confidence),
    matchedFrames,
    sampledFrames,
    reason: hasEmbeddedSubtitles
      ? `Detektor lokal $0 mendeteksi teks subtitle kontras tinggi pada ${matchedFrames}/${sampledFrames} frame.`
      : `Detektor lokal $0 tidak menemukan pola teks subtitle bawaan (${matchedFrames}/${sampledFrames} frame).`
  };
}

async function runAndPersistLocalHeuristicFallback(params: {
  mediaId: string;
  filePath: string;
  durationSec: number;
  currentDiag: AudioDiagnostic;
  fallbackReason?: string;
}): Promise<EmbeddedSubtitleCheckResult> {
  const localRes = await detectEmbeddedSubtitlesLocalHeuristic(params.filePath, params.durationSec);
  const detected = localRes.hasEmbeddedSubtitles;
  const nextDiag: AudioDiagnostic = AudioDiagnosticSchema.parse({
    ...params.currentDiag,
    hasEmbeddedSubtitles: detected,
    embeddedSubtitleSource: detected ? 'local_heuristic' : 'none',
    embeddedSubtitleConfidence: localRes.confidence,
    embeddedSubtitleCheckedAt: new Date().toISOString()
  });

  await mediaRepository.updateAnalysis(params.mediaId, {
    audioDiagnosticJson: JSON.stringify(nextDiag),
    status: 'ready'
  });

  const prefix = params.fallbackReason ? `Fallback detektor lokal $0 (${params.fallbackReason}): ` : '';
  return {
    checked: true,
    cached: false,
    hasEmbeddedSubtitles: detected,
    source: detected ? 'local_heuristic' : 'none',
    confidence: localRes.confidence,
    sampleText: '',
    note: detected
      ? `${prefix}Subtitle bawaan terdeteksi secara lokal (${localRes.matchedFrames}/${localRes.sampledFrames} frame). Subtitle baru otomatis dilewati.`
      : `${prefix}Video terverifikasi bersih secara lokal (${localRes.matchedFrames}/${localRes.sampledFrames} frame).`,
    updatedDiagnostic: nextDiag
  };
}

// Mendeteksi apakah video mentah sudah memiliki subtitle bawaan (trek soft-subtitle atau burned-in pixel)
// Hasil disimpan permanen di audioDiagnosticJson sehingga pemindaian Gemini Vision cukup 1x per video (100% gratis Free Tier)
export async function detectEmbeddedSubtitlesForMedia(params: {
  userId: string;
  media: {
    id: string;
    originalFilename: string;
    filePath: string;
    durationSec: number | null;
    hasAudio: boolean;
    audioDiagnosticJson: string | null;
  };
  preloadedStoryboard?: VideoStoryboard | null;
  force?: boolean;
}): Promise<EmbeddedSubtitleCheckResult> {
  const { userId, media, preloadedStoryboard, force = false } = params;
  const currentDiag = parseAudioDiagnosticSafe(media.audioDiagnosticJson, media.hasAudio);

  // Lapisan 0: Hormati keputusan manual pengguna kecuali pengguna menekan pindai ulang secara eksplisit
  if (!force && currentDiag.embeddedSubtitleSource === 'manual_override') {
    const flagged = Boolean(currentDiag.hasEmbeddedSubtitles);
    return {
      checked: true,
      cached: true,
      hasEmbeddedSubtitles: flagged,
      source: 'manual_override',
      confidence: 1,
      sampleText: currentDiag.embeddedSubtitleSample ?? '',
      note: flagged
        ? 'Ditandai manual memiliki subtitle bawaan (auto-skip aktif).'
        : 'Ditandai manual bersih tanpa subtitle bawaan.',
      updatedDiagnostic: currentDiag
    };
  }

  // Lapisan 1: Trek soft-subtitle dari FFprobe (0 token)
  if (!force && currentDiag.hasSoftSubtitleTrack) {
    const nextDiag: AudioDiagnostic = AudioDiagnosticSchema.parse({
      ...currentDiag,
      hasEmbeddedSubtitles: true,
      embeddedSubtitleSource: 'soft_stream',
      embeddedSubtitleConfidence: 1,
      embeddedSubtitleCheckedAt: currentDiag.embeddedSubtitleCheckedAt ?? new Date().toISOString()
    });
    if (!currentDiag.embeddedSubtitleCheckedAt || !currentDiag.hasEmbeddedSubtitles) {
      await mediaRepository.updateAnalysis(media.id, {
        audioDiagnosticJson: JSON.stringify(nextDiag),
        status: 'ready'
      });
    }
    return {
      checked: true,
      cached: Boolean(currentDiag.embeddedSubtitleCheckedAt),
      hasEmbeddedSubtitles: true,
      source: 'soft_stream',
      confidence: 1,
      sampleText: nextDiag.embeddedSubtitleSample ?? '',
      note: 'Trek subtitle tertanam (soft stream) terdeteksi langsung oleh FFprobe.',
      updatedDiagnostic: nextDiag
    };
  }

  // Lapisan cache: jangan ulangi pemanggilan AI untuk video yang sudah pernah dicek
  if (!force && currentDiag.embeddedSubtitleCheckedAt) {
    const flagged = Boolean(currentDiag.hasEmbeddedSubtitles);
    return {
      checked: true,
      cached: true,
      hasEmbeddedSubtitles: flagged,
      source: currentDiag.embeddedSubtitleSource ?? 'none',
      confidence: currentDiag.embeddedSubtitleConfidence ?? 0.8,
      sampleText: currentDiag.embeddedSubtitleSample ?? '',
      note: flagged
        ? 'Subtitle bawaan sudah terdeteksi sebelumnya (cache lokal).'
        : 'Video sudah diverifikasi bersih tanpa subtitle bawaan (cache lokal).',
      updatedDiagnostic: currentDiag
    };
  }

  // Lapisan 2: Gemini Vision pada 3x2 contact-sheet storyboard (6 frame merata sepanjang video)
  // Jika kunci Gemini tidak tersedia/tidak aktif, langsung gunakan Lapisan 3 (Detektor Lokal $0 CPU)
  const brainKey = await getActiveKeyForRole(userId, 'brain');
  if (!brainKey || brainKey.provider !== 'gemini') {
    return runAndPersistLocalHeuristicFallback({
      mediaId: media.id,
      filePath: media.filePath,
      durationSec: media.durationSec ?? 5,
      currentDiag,
      fallbackReason: 'tanpa Gemini Vision'
    });
  }

  let storyboard = preloadedStoryboard ?? null;
  if (!storyboard) {
    const extracted = await extractVideoStoryboards(
      [
        {
          id: media.id,
          originalFilename: media.originalFilename,
          filePath: media.filePath,
          durationSec: media.durationSec ?? 5
        }
      ],
      1
    );
    storyboard = extracted[0] ?? null;
  }

  if (!storyboard) {
    return runAndPersistLocalHeuristicFallback({
      mediaId: media.id,
      filePath: media.filePath,
      durationSec: media.durationSec ?? 5,
      currentDiag,
      fallbackReason: 'storyboard gagal diekstrak'
    });
  }

  const systemPrompt =
    'You are a precision video QC inspector. Examine the 3x2 storyboard image (6 frames sampled across a video) and decide if the video ALREADY has burned-in / hardcoded spoken speech subtitles or captions baked into the video pixels. ' +
    'IMPORTANT distinction: ongoing spoken dialogue captions (e.g. changing speech sentences like "I\'m not going to name names," near lower-middle/center across multiple frames) MUST return hasBurnedInSubtitles=true. ' +
    'By contrast, a static brand logo, single promo poster graphic, or breaking-news headline banner without spoken captions MUST return hasBurnedInSubtitles=false. ' +
    'Return strict valid JSON ONLY: {"hasBurnedInSubtitles":boolean,"confidence":number,"detectedSampleText":string,"reason":string}.';

  const userPrompt = JSON.stringify({
    filename: media.originalFilename,
    durationSec: storyboard.durationSec,
    frameTimestampsSec: storyboard.frameTimestampsSec
  });

  try {
    const aiRes = await generateStructuredJsonWithByok({
      key: brainKey,
      systemPrompt,
      userPrompt,
      images: [
        {
          label: `3x2 storyboard of "${media.originalFilename}" (timestamps sec: [${storyboard.frameTimestampsSec.join(', ')}])`,
          mimeType: storyboard.mimeType,
          dataBase64: storyboard.dataBase64
        }
      ],
      temperature: 0.1,
      maxOutputTokens: 280
    });

    const parsed = VisionSubtitleDetectionSchema.parse(aiRes.json);
    const detected = parsed.hasBurnedInSubtitles && parsed.confidence >= 0.65;
    const sampleText = parsed.detectedSampleText.trim().slice(0, 160);
    const nextDiag: AudioDiagnostic = AudioDiagnosticSchema.parse({
      ...currentDiag,
      hasEmbeddedSubtitles: detected,
      embeddedSubtitleSource: detected ? 'vision_ai' : 'none',
      embeddedSubtitleSample: detected ? sampleText : undefined,
      embeddedSubtitleConfidence: Math.round(parsed.confidence * 100) / 100,
      embeddedSubtitleCheckedAt: new Date().toISOString()
    });

    await mediaRepository.updateAnalysis(media.id, {
      audioDiagnosticJson: JSON.stringify(nextDiag),
      status: 'ready'
    });

    return {
      checked: true,
      cached: false,
      hasEmbeddedSubtitles: detected,
      source: detected ? 'vision_ai' : 'none',
      confidence: nextDiag.embeddedSubtitleConfidence ?? parsed.confidence,
      sampleText,
      note: detected
        ? `Subtitle bawaan terdeteksi oleh ${aiRes.usedModel} Vision AI${sampleText ? ` ("${sampleText}")` : ''}. Subtitle baru akan otomatis dilewati pada segmen video ini.`
        : `Terverifikasi bersih tanpa subtitle bawaan oleh ${aiRes.usedModel} Vision AI.`,
      updatedDiagnostic: nextDiag
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message.slice(0, 110) : 'Gemini Vision gagal';
    return runAndPersistLocalHeuristicFallback({
      mediaId: media.id,
      filePath: media.filePath,
      durationSec: media.durationSec ?? 5,
      currentDiag,
      fallbackReason: reason
    });
  }
}
