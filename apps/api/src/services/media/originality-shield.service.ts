import { spawn } from 'node:child_process';
import fs from 'node:fs';
import {
  OriginalityAuditSchema,
  type BriefAudioPolicy,
  type EdlDocument,
  type OriginalityAudit
} from '@clip/shared';
import { env } from '../../config/env.js';
import { resolveSafeStoragePath } from '../../config/storage.js';
import { computeEdlSegmentTimeline } from './ass-subtitle.builder.js';

const DHASH_W = 9;
const DHASH_H = 8;
const DHASH_FRAME_BYTES = DHASH_W * DHASH_H;

function extractGrayFrame9x8(absVideoPath: string, timestampSec: number): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const safeT = Math.max(0.05, timestampSec);
    const proc = spawn(
      env.FFMPEG_PATH,
      [
        '-hide_banner',
        '-loglevel', 'error',
        '-ss', safeT.toFixed(2),
        '-i', absVideoPath,
        '-frames:v', '1',
        '-vf', `scale=${DHASH_W}:${DHASH_H}:flags=area,format=gray`,
        '-f', 'rawvideo',
        'pipe:1'
      ],
      { shell: false }
    );
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      proc.kill();
      resolve(null);
    }, 15000);

    proc.stdout.on('data', (d: Buffer) => chunks.push(d));
    proc.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        resolve(null);
        return;
      }
      const buf = Buffer.concat(chunks);
      resolve(buf.length >= DHASH_FRAME_BYTES ? buf.subarray(0, DHASH_FRAME_BYTES) : null);
    });
  });
}

// Hitung 64-bit perceptual difference hash (dHash) dari frame grayscale 9x8
function computeDHashBits(gray9x8: Buffer): Uint8Array {
  const bits = new Uint8Array(64);
  let k = 0;
  for (let y = 0; y < DHASH_H; y += 1) {
    for (let x = 0; x < DHASH_W - 1; x += 1) {
      const left = gray9x8[y * DHASH_W + x];
      const right = gray9x8[y * DHASH_W + x + 1];
      bits[k] = left > right ? 1 : 0;
      k += 1;
    }
  }
  return bits;
}

function compareGrayFrames(rawGray: Buffer, renderedGray: Buffer): { dhashDiffPct: number; pixelMadPct: number } {
  const bitsA = computeDHashBits(rawGray);
  const bitsB = computeDHashBits(renderedGray);
  let hamming = 0;
  for (let i = 0; i < 64; i += 1) {
    if (bitsA[i] !== bitsB[i]) hamming += 1;
  }

  let absDiffSum = 0;
  for (let i = 0; i < DHASH_FRAME_BYTES; i += 1) {
    absDiffSum += Math.abs(rawGray[i] - renderedGray[i]);
  }
  const pixelMadPct = (absDiffSum / (DHASH_FRAME_BYTES * 255)) * 100;
  const dhashDiffPct = (hamming / 64) * 100;
  return { dhashDiffPct, pixelMadPct };
}

// Mengukur risiko duplikasi Content Rewards secara menyeluruh:
// 1. Visual perceptual dHash + pixel delta (frame rendered vs frame raw sumber)
// 2. Transformasi struktur edit (multi-video remix, ritme cut, framing/zoom/motion, color grade, transisi, overlay)
// 3. Transformasi sidik jari audio (mute 0% untuk sound platform, ducking <=30%, speed shift, acrossfade multi-sumber)
// Output bersifat advisory (skor + saran perbaikan 1-klik), TIDAK pernah memblokir ekspor!
export async function auditClipOriginality(params: {
  edl: EdlDocument;
  renderedVideoRelPath: string | null;
  sourceFilePathById: Record<string, string>;
  audioPolicy?: BriefAudioPolicy;
}): Promise<OriginalityAudit> {
  const { edl, renderedVideoRelPath, sourceFilePathById, audioPolicy } = params;
  const musicLiveSafeMode = audioPolicy === 'strict_keep_original';
  const timeline = computeEdlSegmentTimeline(edl.segments);
  const uniqueSourcesCount = new Set(edl.segments.map((s) => s.mediaAssetId)).size;
  const segmentCount = edl.segments.length;

  // 1. Cek Visual Perceptual dHash & Pixel Delta lokal via FFmpeg pipe (3 sampel frame)
  let visualCheckedAgainstRaw = false;
  let visualPhashDeltaPct = 0;

  if (renderedVideoRelPath) {
    try {
      const absRendered = resolveSafeStoragePath(renderedVideoRelPath);
      if (fs.existsSync(absRendered) && timeline.slots.length > 0) {
        const sampleIndices = Array.from(
          new Set([
            0,
            Math.floor(timeline.slots.length / 2),
            timeline.slots.length - 1
          ])
        ).slice(0, 3);

        const deltas: number[] = [];
        for (const sIdx of sampleIndices) {
          const slot = timeline.slots[sIdx];
          const rawRel = sourceFilePathById[slot.mediaAssetId];
          if (!rawRel) continue;
          const absRaw = resolveSafeStoragePath(rawRel);
          if (!fs.existsSync(absRaw)) continue;

          const midRel = Math.min(slot.effDurSec * 0.5, Math.max(0.15, slot.effDurSec - 0.15));
          const rawTs = Math.max(0.05, slot.sourceStartSec + midRel * slot.speed);
          const renTs = Math.max(0.05, slot.timelineStartSec + midRel);

          const [rawGray, renGray] = await Promise.all([
            extractGrayFrame9x8(absRaw, rawTs),
            extractGrayFrame9x8(absRendered, renTs)
          ]);

          if (rawGray && renGray) {
            const cmp = compareGrayFrames(rawGray, renGray);
            // Gabungkan dHash (64-bit struktur gradien) dan MAD (kontras/color grade/framing)
            const combined = Math.min(
              100,
              Math.max(cmp.dhashDiffPct * 1.45, cmp.pixelMadPct * 2.1) + Math.min(18, cmp.pixelMadPct * 0.45)
            );
            deltas.push(combined);
          }
        }

        if (deltas.length > 0) {
          visualCheckedAgainstRaw = true;
          visualPhashDeltaPct = Math.round((deltas.reduce((a, b) => a + b, 0) / deltas.length) * 10) / 10;
        }
      }
    } catch {
      visualCheckedAgainstRaw = false;
    }
  }

  // 2. Skor Transformasi Struktur Edit (0-100)
  const hasDynamicFramingOrZoom =
    edl.framingMode === 'auto_face_track' ||
    edl.framingMode === 'split_screen' ||
    edl.segments.some((s) => (s.zoom ?? 1) > 1.03 || (s.motion && s.motion !== 'none'));
  const hasColorGrade = Boolean(edl.colorGrade && edl.colorGrade !== 'natural');
  const hasCinemaTransitions = edl.segments.some((s, idx) => idx > 0 && s.transition && s.transition !== 'cut');
  const hasSpeedVariation = edl.segments.some((s) => Math.abs((s.speed ?? 1) - 1) >= 0.04);

  let structuralEditScore = 15;
  if (uniqueSourcesCount >= 3) structuralEditScore += 32;
  else if (uniqueSourcesCount === 2) structuralEditScore += 24;
  if (segmentCount >= 5) structuralEditScore += 16;
  else if (segmentCount >= 3) structuralEditScore += 11;
  else if (segmentCount === 2) structuralEditScore += 6;
  if (hasDynamicFramingOrZoom) structuralEditScore += 14;
  if (hasColorGrade) structuralEditScore += 12;
  if (hasCinemaTransitions) structuralEditScore += 8;
  if (hasSpeedVariation) structuralEditScore += 6;
  if (edl.hookBanner.enabled && edl.hookBanner.text.trim()) structuralEditScore += 4;
  if (edl.captions.enabled && edl.captions.style !== 'off') structuralEditScore += 4;
  if (edl.supportingOverlays.watermarkAssetId || edl.supportingOverlays.brandKitId) structuralEditScore += 4;
  structuralEditScore = Math.min(100, structuralEditScore);

  // 3. Skor Transformasi Sidik Jari Audio (0-100)
  // Saat Mode Aman Musik Live aktif (brief mewajibkan pertahankan audio live asli), audio 100% utuh dinilai AMAN (tidak dihukum!)
  let audioTransformScore = 25;
  let audioModeSummary = 'Original 100% tunggal (identik raw)';
  if (musicLiveSafeMode) {
    const keptLiveClean = !edl.audio.muteOriginal && edl.audio.originalVolume >= 0.95 && !hasSpeedVariation;
    audioTransformScore = keptLiveClean ? 88 : 40;
    audioModeSummary = keptLiveClean
      ? 'Mode Aman Musik Live: Audio asli 100% & tempo 1.0x dikunci sesuai syarat brief'
      : 'PERINGATAN BRIEF MUSIK: Audio atau speed berubah padahal brief melarang ubah audio live';
  } else if (edl.audio.muteOriginal || edl.audio.originalVolume <= 0) {
    audioTransformScore = 95;
    audioModeSummary = 'Mute 0% (diganti Trending Sound platform)';
  } else if (edl.audio.originalVolume <= 0.35) {
    audioTransformScore = 82;
    audioModeSummary = `Ducking ${Math.round(edl.audio.originalVolume * 100)}% + lapisan sound platform`;
  } else {
    if (uniqueSourcesCount >= 2) audioTransformScore += 22;
    if (hasSpeedVariation) audioTransformScore += 22;
    if (hasCinemaTransitions) audioTransformScore += 10;
    audioModeSummary =
      uniqueSourcesCount >= 2 || hasSpeedVariation
        ? 'Original 100% ter-splice/speed-shifted lintas segmen'
        : 'Original 100% tunggal tanpa perubahan tempo (risiko sidik jari audio mirip raw)';
  }
  audioTransformScore = Math.min(100, audioTransformScore);

  // Skor Gabungan (Visual dHash + Struktur + Audio)
  const visualScore = Math.min(100, Math.round(visualPhashDeltaPct * 1.15 + (hasColorGrade ? 12 : 0) + (hasDynamicFramingOrZoom ? 10 : 0)));
  const originalityScore = visualCheckedAgainstRaw
    ? Math.min(100, Math.max(10, Math.round(visualScore * 0.4 + structuralEditScore * 0.35 + audioTransformScore * 0.25)))
    : Math.min(100, Math.max(10, Math.round(structuralEditScore * 0.58 + audioTransformScore * 0.42)));

  const riskLevel = originalityScore >= 70 ? 'low' : originalityScore >= 45 ? 'medium' : 'high';

  const recommendations: string[] = [];
  const promptFixes: string[] = [];

  if (uniqueSourcesCount === 1 && segmentCount <= 2 && !musicLiveSafeMode) {
    recommendations.push('Video hanya memakai 1 sumber mentah utuh; gabungkan B-Roll lewat mode Cinema AI Remix atau pecah jadi beberapa potongan cepat agar berbeda dari clipper lain.');
  }
  if (!hasColorGrade) {
    recommendations.push('Color grading masih natural polos; terapkan preset warna (viral_high_contrast / warm_holiday_film) untuk mengubah sidik jari piksel visual.');
    promptFixes.push('Ubah colorGrade ke viral_high_contrast');
  }
  if (!hasDynamicFramingOrZoom) {
    recommendations.push('Frame masih statis; tambahkan dynamic crop (auto_face_track), zoom 1.15x, atau gerak kamera push_in agar perceptual hash berbeda nyata dari raw.');
    promptFixes.push('terapkan zoom 1.15x dan gerak kamera push_in');
  }
  if (musicLiveSafeMode) {
    if (edl.audio.muteOriginal || edl.audio.originalVolume < 0.95 || hasSpeedVariation) {
      recommendations.push('Brief ini MEWAJIBKAN audio live asli 100% tanpa perubahan tempo. Kembalikan audio ke 100% dan speed 1.0x agar tidak ditolak payout!');
      promptFixes.push('kembalikan audio asli 100% tanpa mute dan kunci speed ke 1.0x');
    }
  } else if (audioTransformScore < 60) {
    recommendations.push('Audio asli 100% tanpa perubahan tempo sangat mudah terbaca sama oleh audio fingerprinting; kecilkan ke Ducking 15% untuk ditambah Trending Sound atau ubah tempo 1.08x.');
    promptFixes.push('kecilkan audio asli ke Ducking 15% dan percepat pacing ke 1.08x');
  }
  if (visualCheckedAgainstRaw && visualPhashDeltaPct < 20) {
    recommendations.push(
      musicLiveSafeMode
        ? `Divergensi visual dHash terhadap raw masih rendah (${visualPhashDeltaPct.toFixed(0)}%); pilih momen puncak lagu yang berbeda & tambahkan zoom 1.12x atau teks on-screen khas brief tanpa mengubah audio.`
        : `Divergensi visual dHash terhadap raw masih rendah (${visualPhashDeltaPct.toFixed(0)}%); pertimbangkan ganti urutan hook pembuka & tambahkan transisi smoothleft.`
    );
    promptFixes.push(musicLiveSafeMode ? 'terapkan zoom 1.12x tanpa mengubah audio asli' : 'potong 1.5 detik awal dan gunakan transisi smoothleft');
  }

  const suggestedFixPrompt =
    promptFixes.length > 0
      ? `Tingkatkan keunikan anti-duplikat Content Rewards: ${promptFixes.join(', ')}.`
      : '';

  return OriginalityAuditSchema.parse({
    originalityScore,
    riskLevel,
    metadataStripped: true,
    musicLiveSafeMode,
    visualPhashDeltaPct,
    visualCheckedAgainstRaw,
    structuralEditScore,
    audioTransformScore,
    signalsSummary: {
      uniqueSourcesCount,
      segmentCount,
      hasDynamicFramingOrZoom,
      hasColorGrade,
      hasCinemaTransitions,
      audioModeSummary
    },
    recommendations,
    suggestedFixPrompt,
    checkedAt: new Date().toISOString()
  });
}
