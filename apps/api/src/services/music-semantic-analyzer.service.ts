import { spawn } from 'node:child_process';
import { z } from 'zod';
import {
  MusicBeatGridSchema,
  MusicHookCaptionKitSchema,
  MusicStoryboardSchema,
  ShotDirectorCameraMoveSchema,
  type BriefAiVisualPolicy,
  type BriefRulebook,
  type GenerateMusicStoryboardInput,
  type MusicBeatGrid,
  type MusicHookCaptionKit,
  type MusicOutputAudioMode,
  type MusicProjectEngineTier,
  type MusicSongSection,
  type MusicStoryboard,
  type MusicStoryboardShot,
  type ShotDirectorCameraMove
} from '@clip/shared';
import { env } from '../config/env.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import {
  compactTextForTokenBudget,
  generateStructuredJsonWithByok,
  getActiveKeyForRole
} from './ai/llm-json.adapter.js';

const AiStoryboardDraftSchema = z.object({
  themeConcept: z.string().min(3).max(260),
  visualStyleDirection: z.string().min(3).max(260),
  genre: z.string().min(2).max(80).optional(),
  mood: z.string().min(2).max(100).optional(),
  shots: z
    .array(
      z.object({
        cameraMove: ShotDirectorCameraMoveSchema.optional(),
        cameraLensAndFraming: z.string().min(2).max(160).optional(),
        visualSubjectPrompt: z.string().min(3).max(420),
        environmentAndLighting: z.string().min(2).max(240),
        moodColorPalette: z.string().min(2).max(140),
        lyricOrTextOverlay: z.string().max(180).optional().default(''),
        pacingNote: z.string().max(220).optional().default('')
      })
    )
    .min(2)
    .max(12),
  hookVariants: z.array(z.string().min(2).max(180)).min(1).max(5).optional(),
  captionFull: z.string().min(4).max(1000).optional(),
  hashtags: z.array(z.string().min(2).max(60)).max(10).optional()
});

const VERTICAL_CAMERA_CYCLE: ShotDirectorCameraMove[] = [
  'push_in',
  'pedestal_rise',
  'depth_parallax_drift',
  'tilt_up',
  'crane_reveal',
  'pull_out',
  'whip_vertical',
  'static_breathing'
];

const AI_SLOP_PATTERNS: Array<{ rx: RegExp; label: string }> = [
  { rx: /\u2014/, label: 'Tanda em-dash ditemukan dan dibersihkan otomatis.' },
  { rx: /[\u200B-\u200D\uFEFF]/, label: 'Karakter tak terlihat ditemukan dan dibersihkan.' },
  {
    rx: /\b(delve\s+into|tapestry\s+of|testament\s+to|elevate\s+your|unleash\s+the\s+power|game[\s-]changer)\b/i,
    label: 'Frasa generik AI terdeteksi; pertimbangkan ganti dengan bahasa yang lebih natural.'
  }
];

function sanitizeNoSlopText(raw: string): string {
  return raw
    .replace(/\u2014/g, ' - ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function runProcessOutput(bin: string, args: string[], timeoutMs = 30000): Promise<{ code: number; stdout: string }> {
  return new Promise((resolve) => {
    const proc = spawn(bin, args, { shell: false, windowsHide: true });
    let stdout = '';
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan error kill
      }
      resolve({ code: 1, stdout });
    }, timeoutMs);

    proc.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    proc.on('error', () => {
      clearTimeout(timer);
      resolve({ code: 1, stdout: '' });
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout });
    });
  });
}

function runProcessBinary(bin: string, args: string[], timeoutMs = 40000): Promise<{ code: number; stdout: Buffer }> {
  return new Promise((resolve) => {
    const proc = spawn(bin, args, { shell: false, windowsHide: true });
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan error kill
      }
      resolve({ code: 1, stdout: Buffer.alloc(0) });
    }, timeoutMs);

    proc.stdout.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });
    proc.on('error', () => {
      clearTimeout(timer);
      resolve({ code: 1, stdout: Buffer.alloc(0) });
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout: Buffer.concat(chunks) });
    });
  });
}

export async function probeAudioDurationSec(relativePath: string): Promise<number | null> {
  const absPath = resolveSafeStoragePath(relativePath);
  const res = await runProcessOutput(
    env.FFPROBE_PATH,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', absPath],
    15000
  );
  if (res.code !== 0) return null;
  const dur = Number(res.stdout.trim());
  if (!Number.isFinite(dur) || dur <= 0) return null;
  return Math.round(dur * 100) / 100;
}

function buildBeatTimestamps(bpm: number, durationSec: number): number[] {
  const beatSec = 60 / bpm;
  const maxBeats = 240;
  const timestamps: number[] = [];
  for (let t = 0; t <= durationSec && timestamps.length < maxBeats; t += beatSec) {
    timestamps.push(Math.round(t * 100) / 100);
  }
  return timestamps;
}

function buildSectionsFromEnergyCurve(
  windowRms: number[],
  windowSec: number,
  durationSec: number
): MusicSongSection[] {
  const safeDur = Math.max(8, durationSec);
  if (windowRms.length < 4) {
    return buildDefaultSongSections(safeDur);
  }

  const bucketCount = safeDur >= 45 ? 5 : safeDur >= 20 ? 4 : 3;
  const bucketDur = safeDur / bucketCount;
  const maxRms = Math.max(...windowRms, 0.0001);
  const buckets: Array<{ startSec: number; endSec: number; normEnergy: number }> = [];

  for (let i = 0; i < bucketCount; i++) {
    const startSec = Math.round(i * bucketDur * 100) / 100;
    const endSec = Math.round(Math.min(safeDur, (i + 1) * bucketDur) * 100) / 100;
    const idxStart = Math.floor(startSec / windowSec);
    const idxEnd = Math.max(idxStart + 1, Math.min(windowRms.length, Math.ceil(endSec / windowSec)));
    let sum = 0;
    for (let j = idxStart; j < idxEnd; j++) {
      sum += windowRms[j] ?? 0;
    }
    const avg = sum / Math.max(1, idxEnd - idxStart);
    buckets.push({
      startSec,
      endSec,
      normEnergy: avg / maxRms
    });
  }

  // Temukan indeks energi tertinggi sebagai puncak Chorus
  let peakIdx = 0;
  for (let i = 1; i < buckets.length; i++) {
    if (buckets[i].normEnergy > buckets[peakIdx].normEnergy) {
      peakIdx = i;
    }
  }

  return buckets.map((b, idx): MusicSongSection => {
    let label: MusicSongSection['label'] = 'Verse';
    let energyLevel: MusicSongSection['energyLevel'] = 'medium';
    let note = 'Transisi ritme stabil untuk membangun cerita visual.';

    if (idx === peakIdx) {
      label = 'Chorus';
      energyLevel = 'peak';
      note = 'Klimaks energi lagu: ideal untuk hook pembuka atau ledakan visual utama.';
    } else if (idx === 0) {
      label = 'Intro';
      energyLevel = b.normEnergy > 0.7 ? 'high' : 'low';
      note = 'Pembuka atmosfer lagu dan penetapan palet visual Frame 0.';
    } else if (idx === peakIdx - 1) {
      label = 'Build-Up';
      energyLevel = 'high';
      note = 'Kenaikan tensi menjelang puncak chorus; percepat ritme potongan.';
    } else if (idx === buckets.length - 1) {
      label = 'Outro';
      energyLevel = b.normEnergy > 0.65 ? 'medium' : 'low';
      note = 'Penutup lembut atau loop kembali ke awal agar retensi tonton ulang naik.';
    }

    return {
      label,
      startSec: b.startSec,
      endSec: b.endSec,
      energyLevel,
      note
    };
  });
}

function buildDefaultSongSections(durationSec: number): MusicSongSection[] {
  const dur = Math.max(8, durationSec);
  const introEnd = Math.round(dur * 0.2 * 100) / 100;
  const buildEnd = Math.round(dur * 0.45 * 100) / 100;
  const chorusEnd = Math.round(dur * 0.82 * 100) / 100;

  return [
    {
      label: 'Intro',
      startSec: 0,
      endSec: introEnd,
      energyLevel: 'low',
      note: 'Atmosfer pembuka dan pengenalan suasana lagu.'
    },
    {
      label: 'Build-Up',
      startSec: introEnd,
      endSec: buildEnd,
      energyLevel: 'medium',
      note: 'Tensi naik perlahan mengikuti ketukan menuju klimaks.'
    },
    {
      label: 'Chorus',
      startSec: buildEnd,
      endSec: chorusEnd,
      energyLevel: 'peak',
      note: 'Momen paling kuat dari lagu; cocok sebagai pusat emosi video.'
    },
    {
      label: 'Outro',
      startSec: chorusEnd,
      endSec: Math.round(dur * 100) / 100,
      energyLevel: 'medium',
      note: 'Resolusi visual atau loop mulus untuk memicu rewatch.'
    }
  ];
}

function estimateBpmFromOnsetEnvelope(onset: number[], hopSec: number, fallbackBpm: number): number {
  if (onset.length < 40) return fallbackBpm;
  const maxVal = Math.max(...onset);
  if (maxVal <= 1e-6) return fallbackBpm;

  // Autokorelasi onset flux dalam rentang realistis 65-175 BPM
  const minBpm = 65;
  const maxBpm = 175;
  const minLag = Math.max(2, Math.floor((60 / maxBpm) / hopSec));
  const maxLag = Math.min(Math.floor(onset.length / 2), Math.ceil((60 / minBpm) / hopSec));
  if (maxLag <= minLag) return fallbackBpm;

  let bestLag = -1;
  let bestScore = -1;
  const n = Math.min(onset.length, 1800); // Maks 90 detik pertama agar tetap super cepat di CPU

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    const limit = n - lag;
    for (let i = 0; i < limit; i++) {
      sum += onset[i] * onset[i + lag];
    }
    const normalized = sum / Math.max(1, limit);
    // Beri sedikit preferensi pada rentang musik populer 88-144 BPM untuk menghindari lipatan setengah/ganda palsu
    const candidateBpm = 60 / (lag * hopSec);
    const priorWeight = candidateBpm >= 88 && candidateBpm <= 144 ? 1.12 : 1.0;
    const score = normalized * priorWeight;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }

  if (bestLag <= 0 || bestScore <= 1e-7) return fallbackBpm;
  const detected = Math.round(60 / (bestLag * hopSec));
  return Math.max(60, Math.min(180, detected));
}

export async function analyzeUploadedAudioBeatGrid(params: {
  relativePath: string;
  fallbackBpm?: number;
}): Promise<MusicBeatGrid> {
  const absPath = resolveSafeStoragePath(params.relativePath);
  const fallbackBpm = Math.max(60, Math.min(180, Math.round(params.fallbackBpm ?? 120)));
  const probedDur = (await probeAudioDurationSec(params.relativePath)) ?? 20;
  const sampleRate = 8000;
  const hopSec = 0.05; // 50 ms frame = 20 Hz onset envelope
  const samplesPerFrame = Math.round(sampleRate * hopSec);

  const pcmRes = await runProcessBinary(
    env.FFMPEG_PATH,
    [
      '-v',
      'error',
      '-i',
      absPath,
      '-vn',
      '-ac',
      '1',
      '-ar',
      String(sampleRate),
      '-t',
      '180',
      '-f',
      's16le',
      'pipe:1'
    ],
    35000
  );

  if (pcmRes.code !== 0 || pcmRes.stdout.length < samplesPerFrame * 4) {
    return buildManualBeatGrid({ bpm: fallbackBpm, durationSec: probedDur });
  }

  const totalSamples = Math.floor(pcmRes.stdout.length / 2);
  const totalFrames = Math.floor(totalSamples / samplesPerFrame);
  const frameRms: number[] = new Array(totalFrames);
  const onsetFlux: number[] = new Array(totalFrames);

  let prevRms = 0;
  for (let f = 0; f < totalFrames; f++) {
    let sqSum = 0;
    const base = f * samplesPerFrame;
    for (let s = 0; s < samplesPerFrame; s++) {
      const sample = pcmRes.stdout.readInt16LE((base + s) * 2) / 32768;
      sqSum += sample * sample;
    }
    const rms = Math.sqrt(sqSum / samplesPerFrame);
    frameRms[f] = rms;
    onsetFlux[f] = Math.max(0, rms - prevRms);
    prevRms = rms;
  }

  const bpm = estimateBpmFromOnsetEnvelope(onsetFlux, hopSec, fallbackBpm);
  const beatIntervalSec = Math.round((60 / bpm) * 1000) / 1000;
  const barDurationSec = Math.round((240 / bpm) * 1000) / 1000;

  // Ekstrak Top 5 puncak energi berjarak minimal 2.5 detik
  const secFrames = Math.round(1 / hopSec);
  const perSecondEnergy: Array<{ sec: number; rms: number }> = [];
  for (let s = 0; s * secFrames < frameRms.length; s++) {
    const slice = frameRms.slice(s * secFrames, (s + 1) * secFrames);
    const avg = slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
    perSecondEnergy.push({ sec: s, rms: avg });
  }
  perSecondEnergy.sort((a, b) => b.rms - a.rms);

  const peaks: number[] = [];
  for (const item of perSecondEnergy) {
    if (peaks.length >= 5) break;
    if (peaks.every((p) => Math.abs(p - item.sec) >= 2.5)) {
      peaks.push(item.sec);
    }
  }
  peaks.sort((a, b) => a - b);

  const sections = buildSectionsFromEnergyCurve(frameRms, hopSec, probedDur);
  const beatTimestamps = buildBeatTimestamps(bpm, Math.min(probedDur, 120));

  return MusicBeatGridSchema.parse({
    bpm,
    beatIntervalSec,
    barDurationSec,
    durationSec: probedDur,
    beatTimestamps,
    energyPeakSeconds: peaks.length > 0 ? peaks : [Math.round(probedDur * 0.45)],
    sections,
    sourceMethod: 'ffmpeg_pcm_onset',
    analyzedAt: new Date().toISOString()
  });
}

export function buildManualBeatGrid(params: { bpm: number; durationSec: number }): MusicBeatGrid {
  const bpm = Math.max(55, Math.min(200, Math.round(params.bpm || 120)));
  const durationSec = Math.max(8, Math.min(360, Math.round((params.durationSec || 20) * 100) / 100));
  const beatIntervalSec = Math.round((60 / bpm) * 1000) / 1000;
  const barDurationSec = Math.round((240 / bpm) * 1000) / 1000;
  const beatTimestamps = buildBeatTimestamps(bpm, Math.min(durationSec, 120));
  const sections = buildDefaultSongSections(durationSec);
  const energyPeakSeconds = [
    Math.round(durationSec * 0.25 * 10) / 10,
    Math.round(durationSec * 0.5 * 10) / 10,
    Math.round(durationSec * 0.72 * 10) / 10
  ];

  return MusicBeatGridSchema.parse({
    bpm,
    beatIntervalSec,
    barDurationSec,
    durationSec,
    beatTimestamps,
    energyPeakSeconds,
    sections,
    sourceMethod: 'manual_bpm',
    analyzedAt: new Date().toISOString()
  });
}

export function lintInstagramAgentHookAndCaption(params: {
  hookVariants: string[];
  captionFull: string;
  hashtags: string[];
  requiredHashtags?: string[];
  outputAudioMode: MusicOutputAudioMode;
  officialSoundUrl?: string | null;
}): MusicHookCaptionKit {
  const warnings: string[] = [];
  const rawCaption = params.captionFull || '';
  for (const check of AI_SLOP_PATTERNS) {
    if (check.rx.test(rawCaption) || params.hookVariants.some((h) => check.rx.test(h))) {
      warnings.push(check.label);
    }
  }

  const cleanHooks = params.hookVariants
    .map((h) => sanitizeNoSlopText(h).slice(0, 180))
    .filter((h) => h.length >= 2)
    .slice(0, 5);
  const finalHooks =
    cleanHooks.length > 0 ? cleanHooks : ['detik ketika lirik ini langsung kena di hati'];

  const primaryHook = finalHooks[0];
  let hookScore = 68;
  const hookScoreNotes: string[] = [];

  const words = primaryHook.split(/\s+/).filter(Boolean);
  if (words.length >= 4 && words.length <= 12) {
    hookScore += 14;
    hookScoreNotes.push('Panjang hook ideal (4-12 kata), cepat terbaca dalam < 2 detik.');
  } else if (words.length > 15) {
    hookScore -= 10;
    hookScoreNotes.push('Hook terlalu panjang (>15 kata); ringkas agar terbaca sebelum penonton swipe.');
  }

  if (/^(hey\s+guys|halo\s+semua|in\s+this\s+video|di\s+video\s+ini|check\s+out)/i.test(primaryHook)) {
    hookScore -= 18;
    hookScoreNotes.push('Hindari pembuka pasif ("hey guys" / "di video ini"); langsung buka dengan emosi atau kontras.');
  } else {
    hookScore += 10;
    hookScoreNotes.push('Pembuka langsung ke inti emosi tanpa basa-basi.');
  }

  if (/(\d+|ketika|saat|when|pov|wait\s+for|tunggu|detik|drop|lirik|chord|malam|hujan)/i.test(primaryHook)) {
    hookScore += 8;
    hookScoreNotes.push('Memiliki pemicu rasa penasaran / konteks visual spesifik.');
  }

  hookScore = Math.max(25, Math.min(100, hookScore));
  const hookVerdict: MusicHookCaptionKit['hookVerdict'] =
    hookScore >= 82 ? 'strong' : hookScore >= 65 ? 'solid' : 'needs_punch';

  // Gabungkan hashtag wajib brief + hashtag saran, normalisasi # dan cek batas instagram-agent (maks 5)
  const normalizedTags = new Set<string>();
  for (const tag of [...(params.requiredHashtags ?? []), ...params.hashtags]) {
    const clean = tag
      .trim()
      .replace(/^#+/, '')
      .replace(/[^A-Za-z0-9_]/g, '');
    if (clean.length >= 2) {
      normalizedTags.add(`#${clean.toLowerCase()}`);
    }
  }
  const maxAllowed = Math.max(5, (params.requiredHashtags ?? []).length);
  const finalTags = Array.from(normalizedTags).slice(0, Math.min(10, maxAllowed));

  const cleanCaption = sanitizeNoSlopText(rawCaption);
  const foldPreview = cleanCaption.slice(0, 125).trim();
  const firstSentenceEnd = cleanCaption.search(/[.!?\n]/);
  const foldPasses125Rule =
    foldPreview.length >= 16 && (firstSentenceEnd === -1 ? cleanCaption.length <= 125 : firstSentenceEnd <= 125);

  const hashtagPassesCap = finalTags.length <= 5 || finalTags.length <= (params.requiredHashtags ?? []).length;

  const officialSoundSyncTip =
    params.outputAudioMode === 'mute_for_official_sound'
      ? params.officialSoundUrl
        ? `Mode Mute 0% aktif: tempel Official Sound dari tautan brief (${params.officialSoundUrl}) pada detik 00:00 saat upload agar ketukan visual tetap sinkron.`
        : 'Mode Mute 0% aktif: pilih Official Sound resmi dari brief di aplikasi TikTok/Reels mulai detik 00:00 agar ketukan visual tetap sinkron.'
      : 'Mode Audio Lagu 100% aktif: volume lagu asli terkunci 100% (speed 1.0x, tanpa tambahan BGM lain).';

  return MusicHookCaptionKitSchema.parse({
    hookScore,
    hookVerdict,
    hookScoreNotes: hookScoreNotes.slice(0, 5),
    hookVariants: finalHooks,
    captionFull: cleanCaption || `${primaryHook}\n\n${finalTags.join(' ')}`.trim(),
    captionFoldPreview125: foldPreview,
    foldPasses125Rule,
    hashtags: finalTags,
    hashtagCount: finalTags.length,
    hashtagPassesCap,
    antiSlopClean: warnings.length === 0,
    antiSlopWarnings: warnings.slice(0, 6),
    officialSoundSyncTip
  });
}

function buildBeatSnappedWindows(params: {
  beatGrid: MusicBeatGrid;
  targetDurationSec: number;
  shotCount: number;
}): Array<{ startSec: number; endSec: number; sectionLabel: string }> {
  const { beatGrid, targetDurationSec, shotCount } = params;
  const safeDuration = Math.max(8, Math.min(targetDurationSec, Math.max(8, beatGrid.durationSec)));
  const beatStep = Math.max(0.25, beatGrid.beatIntervalSec);
  const rawShotDur = safeDuration / shotCount;

  // Kunci durasi shot ke kelipatan ketukan tanpa pernah melewati durasi total audio (turun ke 1 beat bila klip singkat)
  let beatsPerShot = Math.max(2, Math.round(rawShotDur / beatStep));
  if (beatsPerShot * beatStep * shotCount > safeDuration + 0.05) {
    beatsPerShot = Math.max(1, Math.floor(rawShotDur / beatStep));
  }
  const snappedDur =
    beatsPerShot * beatStep * shotCount <= safeDuration + 0.05
      ? Math.round(beatsPerShot * beatStep * 100) / 100
      : Math.round(rawShotDur * 100) / 100;

  const minShotLen = Math.min(0.8, Math.max(0.4, rawShotDur * 0.75));
  const windows: Array<{ startSec: number; endSec: number; sectionLabel: string }> = [];
  let cursor = 0;

  for (let i = 0; i < shotCount; i++) {
    const isLast = i === shotCount - 1;
    const remainingSlots = shotCount - 1 - i;
    const maxEndForSlot = safeDuration - remainingSlots * minShotLen;
    const nextEnd = isLast
      ? safeDuration
      : Math.min(maxEndForSlot, cursor + snappedDur);
    const safeEnd = Math.round(Math.min(safeDuration, Math.max(cursor + minShotLen, nextEnd)) * 100) / 100;

    const mid = (cursor + safeEnd) / 2;
    const matchedSection =
      beatGrid.sections.find((s) => mid >= s.startSec && mid <= s.endSec)?.label ??
      (i === 0 ? 'Intro' : isLast ? 'Outro' : 'Chorus');

    windows.push({
      startSec: Math.round(cursor * 100) / 100,
      endSec: safeEnd,
      sectionLabel: matchedSection
    });
    cursor = safeEnd;
  }

  return windows;
}

function resolveDefaultAssetSource(
  tier: MusicProjectEngineTier,
  aiVisualPolicy: BriefAiVisualPolicy
): MusicStoryboardShot['suggestedAssetSource'] {
  if (aiVisualPolicy === 'forbidden_no_ai') {
    return tier === 'option_a_cpu' ? 'stock_broll' : 'code_canvas';
  }
  if (tier === 'option_b_still2film') return 'still_25d';
  if (tier === 'option_c_ai_video') return 'ai_video';
  return 'code_canvas';
}

function splitLyricLines(lyricsText: string | null | undefined, shotCount: number): string[] {
  const lines = (lyricsText ?? '')
    .split(/\r?\n/)
    .map((l) => sanitizeNoSlopText(l))
    .filter((l) => l.length >= 3);
  if (lines.length === 0) return [];
  const result: string[] = [];
  for (let i = 0; i < shotCount; i++) {
    const idx = Math.min(lines.length - 1, Math.floor((i * lines.length) / shotCount));
    result.push(lines[idx].slice(0, 120));
  }
  return result;
}

const STYLE_PALETTES: Record<
  GenerateMusicStoryboardInput['preferredStyle'],
  { direction: string; palette: string; env: string }
> = {
  cinematic_mood: {
    direction: 'Film anamorphic 35mm vertikal dengan kontras cahaya hangat-dingin dan kedalaman ruang dramatis.',
    palette: 'Deep Teal #0F2933, Warm Amber #F59E0B, Film Charcoal #121417',
    env: 'Cahaya senja menembus kabut tipis dengan siluet subjek dan bokeh latar belakang.'
  },
  anime_aesthetic: {
    direction: 'Ilustrasi anime cel-shaded atmosferik, langit senja detail awan lukisan, dan partikel cahaya lembut.',
    palette: 'Twilight Indigo #1E1B4B, Sunset Coral #FB7185, Soft Cream #FEF3C7',
    env: 'Kereta senja / atap kota hujan dengan pantulan lampu neon di kaca jendela.'
  },
  lyric_kinetic_minimal: {
    direction: 'Tipografi lirik kinetik minimalis bersih di atas tekstur kanvas bergerak sinkron ketukan beat.',
    palette: 'Editorial Ink #0F172A, Paper Sand #F8FAFC, Accent Gold #EAB308',
    env: 'Latar tekstur grain halus dengan gelombang cahaya reaktif terhadap ritme bass dan vokal.'
  },
  urban_night_neon: {
    direction: 'Sinematografi jalanan malam hujan berenergi tinggi dengan pantulan neon dan transisi cepat.',
    palette: 'Midnight Navy #090D1F, Electric Cyan #06B6D4, Magenta Pulse #EC4899',
    env: 'Aspal basah memantulkan lampu kota malam, kamera bergerak mendekat mengikuti beat.'
  },
  golden_hour_folk: {
    direction: 'Visual hangat natural bergaya film indie/folk dengan flare matahari sore dan ruang terbuka luas.',
    palette: 'Golden Honey #D97706, Forest Pine #14532D, Warm Ivory #FFFBEB',
    env: 'Padang terbuka atau jalan pedesaan saat golden hour dengan lens flare organik.'
  }
};

export async function generateSemanticMusicStoryboard(params: {
  userId: string;
  songTitle?: string | null;
  artistName?: string | null;
  genre?: string | null;
  mood?: string | null;
  lyricsText?: string | null;
  beatGrid: MusicBeatGrid;
  selectedEngineTier: MusicProjectEngineTier;
  outputAudioMode: MusicOutputAudioMode;
  officialSoundUrl?: string | null;
  aiVisualPolicy: BriefAiVisualPolicy;
  campaignRulebook?: BriefRulebook | null;
  input: GenerateMusicStoryboardInput;
}): Promise<{ storyboard: MusicStoryboard; hookCaptionKit: MusicHookCaptionKit }> {
  const {
    userId,
    songTitle,
    artistName,
    beatGrid,
    selectedEngineTier,
    outputAudioMode,
    officialSoundUrl,
    aiVisualPolicy,
    campaignRulebook,
    input
  } = params;

  const genre = params.genre?.trim() || 'Indie Cinematic Pop';
  const mood = params.mood?.trim() || 'Emosional, Atmosferik & Anthemic';
  const windows = buildBeatSnappedWindows({
    beatGrid,
    targetDurationSec: input.targetDurationSec,
    shotCount: input.shotCount
  });
  const lyricSlices = splitLyricLines(params.lyricsText, windows.length);
  const stylePreset = STYLE_PALETTES[input.preferredStyle];
  const defaultAssetSource = resolveDefaultAssetSource(selectedEngineTier, aiVisualPolicy);
  const requiredHashtags = campaignRulebook?.requiredHashtags ?? [];
  const lowercaseTextRequired = campaignRulebook?.onScreenTextRule?.textCase === 'lowercase';

  const formatOverlay = (text: string) => {
    const clean = sanitizeNoSlopText(text).slice(0, 160);
    return lowercaseTextRequired ? clean.toLowerCase() : clean;
  };

  // Fallback deterministik lengkap berbasis aturan shot-director + instagram-agent
  const buildFallback = (): { storyboard: MusicStoryboard; hookCaptionKit: MusicHookCaptionKit } => {
    const songLabel = [songTitle, artistName].filter(Boolean).join(' - ') || 'Lagu Campaign Musik';
    const themeHint = input.visualThemeHint ? ` (${sanitizeNoSlopText(input.visualThemeHint)})` : '';

    const shots: MusicStoryboardShot[] = windows.map((w, idx) => {
      const move = VERTICAL_CAMERA_CYCLE[idx % VERTICAL_CAMERA_CYCLE.length];
      const lyric = lyricSlices[idx] || (idx === 0 ? `suasana ${mood.toLowerCase()} di detik pembuka` : '');
      const isPoster = idx === 0;
      const lens = isPoster
        ? 'Medium Close-Up 9:16 (Aturan Frame 0 Poster: subjek terpusat di safe-zone tengah)'
        : idx === windows.length - 1
          ? 'Wide Environmental Pull-Out 9:16 (Resolusi & ruang teks penutup aman)'
          : 'Eye-Level Medium 9:16 (Gerak vertikal/kedalaman agar tajam tanpa blur horizontal)';

      return {
        shotIndex: idx + 1,
        startSec: w.startSec,
        endSec: w.endSec,
        sectionLabel: w.sectionLabel,
        isFrameZeroPoster: isPoster,
        beatAligned: true,
        cameraMove: move,
        cameraLensAndFraming: lens,
        visualSubjectPrompt: isPoster
          ? `Adegan pembuka ikonik untuk ${songLabel}${themeHint}: karakter/siluet emosional berdiri menatap cahaya saat ketukan pertama masuk.`
          : `Adegan ${w.sectionLabel} (#${idx + 1}) selaras genre ${genre}: visual naratif yang menggambarkan rasa "${lyric || mood}" dengan gerak ${move.replace(/_/g, ' ')}.`,
        environmentAndLighting: stylePreset.env,
        moodColorPalette: stylePreset.palette,
        lyricOrTextOverlay: formatOverlay(lyric || (isPoster ? `dengerin bagian ${w.sectionLabel.toLowerCase()} ini` : '')),
        suggestedAssetSource: defaultAssetSource,
        pacingNote: `Potong tepat pada beat ${w.startSec.toFixed(2)}s -> ${w.endSec.toFixed(2)}s (${beatGrid.bpm} BPM).`
      };
    });

    const hookBase = songTitle
      ? [
          formatOverlay(`bagian chorus ${songTitle} ini bikin merinding tiap malam`),
          formatOverlay(`pov: kamu lagi muter ${songTitle} pas hujan turun`),
          formatOverlay(`jangan skip sampai detik ${Math.round(windows[Math.min(2, windows.length - 1)].startSec)}`)
        ]
      : [
          formatOverlay('detik saat melodi ini langsung ngubah suasana hati'),
          formatOverlay('pov: lagu ini cocok banget buat perjalanan malam sendirian'),
          formatOverlay('tunggu sampai bagian chorus masuk di ketukan ini')
        ];

    const fallbackTags = [
      ...requiredHashtags,
      '#musicvideo',
      '#cinematicedit',
      `#${genre.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'music'}`,
      '#songseeding'
    ];
    const captionFull =
      `${hookBase[0]}. Nuansa ${mood.toLowerCase()} yang dirangkai pas di ketukan ${beatGrid.bpm} BPM.\n\n` +
      (artistName ? `Musik: ${songTitle || 'Track Resmi'} oleh ${artistName}.\n` : '') +
      `Simpan video ini kalau liriknya relate sama harimu.`;

    const storyboard = MusicStoryboardSchema.parse({
      themeConcept: `Narasi visual ${mood} untuk ${songLabel}${themeHint}`,
      visualStyleDirection: stylePreset.direction,
      genre,
      mood,
      bpm: beatGrid.bpm,
      targetDurationSec: windows[windows.length - 1].endSec,
      shots,
      generatedMode: 'deterministic_fallback',
      generatedAt: new Date().toISOString()
    });

    const hookCaptionKit = lintInstagramAgentHookAndCaption({
      hookVariants: hookBase,
      captionFull,
      hashtags: fallbackTags,
      requiredHashtags,
      outputAudioMode,
      officialSoundUrl
    });

    return { storyboard, hookCaptionKit };
  };

  const brainKey = await getActiveKeyForRole(userId, 'brain');
  if (!brainKey) {
    return buildFallback();
  }

  const systemPrompt =
    'Anda adalah Sutradara Film Musik Vertikal 9:16 (Shot-Director) sekaligus Strategis Reels/TikTok (Instagram-Agent). ' +
    'Susun storyboard sinematik yang 100% sinkron dengan genre, mood, lirik, dan jendela ketukan beat yang diberikan. ' +
    'ATURAN WAJIB SHOT-DIRECTOR: (1) Shot #1 WAJIB siap jadi poster Frame 0 yang langsung menarik dalam 0.5 detik. ' +
    '(2) Pada layar vertikal 9:16, gunakan HANYA gerak kamera ramah vertikal/kedalaman: push_in, pull_out, tilt_up, tilt_down, pedestal_rise, crane_reveal, depth_parallax_drift, static_breathing, whip_vertical. ' +
    '(3) Jumlah shots WAJIB persis sama dengan jumlah window yang diberikan. ' +
    'ATURAN WAJIB INSTAGRAM-AGENT: (4) Hook singkat 4-12 kata tanpa basa-basi. (5) Kalimat pertama caption WAJIB di bawah 125 karakter. (6) Maksimal 5 hashtag (pertahankan hashtag wajib brief). (7) DILARANG em-dash dan kata klise AI. ' +
    'Kembalikan HANYA JSON murni: { "themeConcept": string, "visualStyleDirection": string, "genre": string, "mood": string, ' +
    '"shots": [{ "cameraMove": enum, "cameraLensAndFraming": string, "visualSubjectPrompt": string, "environmentAndLighting": string, "moodColorPalette": string, "lyricOrTextOverlay": string, "pacingNote": string }], ' +
    '"hookVariants": string[], "captionFull": string, "hashtags": string[] }.';

  const userPrompt = JSON.stringify({
    songTitle: songTitle ?? '',
    artistName: artistName ?? '',
    genre,
    mood,
    bpm: beatGrid.bpm,
    preferredStyle: input.preferredStyle,
    visualThemeHint: input.visualThemeHint,
    aiVisualPolicy,
    lowercaseOnScreenTextRequired: lowercaseTextRequired,
    requiredHashtags,
    lyricsExcerpt: compactTextForTokenBudget(params.lyricsText ?? '', 2500),
    shotWindows: windows
  });

  try {
    const aiResp = await generateStructuredJsonWithByok({
      key: brainKey,
      systemPrompt,
      userPrompt,
      maxOutputTokens: 1600
    });
    const parsed = AiStoryboardDraftSchema.parse(aiResp.json);

    const mappedShots: MusicStoryboardShot[] = windows.map((w, idx) => {
      const draft = parsed.shots[idx] ?? parsed.shots[parsed.shots.length - 1];
      const cameraMove = draft.cameraMove ?? VERTICAL_CAMERA_CYCLE[idx % VERTICAL_CAMERA_CYCLE.length];
      return {
        shotIndex: idx + 1,
        startSec: w.startSec,
        endSec: w.endSec,
        sectionLabel: w.sectionLabel,
        isFrameZeroPoster: idx === 0,
        beatAligned: true,
        cameraMove,
        cameraLensAndFraming:
          sanitizeNoSlopText(draft.cameraLensAndFraming ?? '') ||
          (idx === 0 ? 'Medium Close-Up 9:16 (Frame 0 Poster)' : 'Medium Vertical 9:16'),
        visualSubjectPrompt: sanitizeNoSlopText(draft.visualSubjectPrompt).slice(0, 420),
        environmentAndLighting: sanitizeNoSlopText(draft.environmentAndLighting).slice(0, 240),
        moodColorPalette: sanitizeNoSlopText(draft.moodColorPalette).slice(0, 140),
        lyricOrTextOverlay: formatOverlay(draft.lyricOrTextOverlay || lyricSlices[idx] || ''),
        suggestedAssetSource: defaultAssetSource,
        pacingNote:
          sanitizeNoSlopText(draft.pacingNote ?? '') ||
          `Potong tepat pada beat ${w.startSec.toFixed(2)}s -> ${w.endSec.toFixed(2)}s (${beatGrid.bpm} BPM).`
      };
    });

    const storyboard = MusicStoryboardSchema.parse({
      themeConcept: sanitizeNoSlopText(parsed.themeConcept).slice(0, 260),
      visualStyleDirection: sanitizeNoSlopText(parsed.visualStyleDirection).slice(0, 260),
      genre: sanitizeNoSlopText(parsed.genre || genre).slice(0, 80),
      mood: sanitizeNoSlopText(parsed.mood || mood).slice(0, 100),
      bpm: beatGrid.bpm,
      targetDurationSec: windows[windows.length - 1].endSec,
      shots: mappedShots,
      generatedMode: 'byok_ai',
      generatedAt: new Date().toISOString()
    });

    const hookCaptionKit = lintInstagramAgentHookAndCaption({
      hookVariants: parsed.hookVariants ?? [formatOverlay(mappedShots[0]?.lyricOrTextOverlay || 'suasana lagu ini kena banget')],
      captionFull: parsed.captionFull ?? `${storyboard.themeConcept}.`,
      hashtags: parsed.hashtags ?? requiredHashtags,
      requiredHashtags,
      outputAudioMode,
      officialSoundUrl
    });

    return { storyboard, hookCaptionKit };
  } catch {
    return buildFallback();
  }
}
