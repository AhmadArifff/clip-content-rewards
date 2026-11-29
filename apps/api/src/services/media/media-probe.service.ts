import { spawn } from 'node:child_process';
import {
  AudioDiagnosticSchema,
  type AudioDiagnostic,
  type AudioEnergyPeak,
  type SilenceInterval
} from '@clip/shared';
import { env } from '../../config/env.js';
import { resolveSafeStoragePath } from '../../config/storage.js';

export interface MediaProbeResult {
  durationSec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  hasAudio: boolean;
  audioDiagnostic: AudioDiagnostic | null;
  silences: SilenceInterval[];
}

function parseFrameRate(raw?: string): number | null {
  if (!raw) return null;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (den > 0 && Number.isFinite(num / den)) {
      return Math.round((num / den) * 100) / 100;
    }
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function runProcessCapture(bin: string, args: string[], timeoutMs = 45000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { shell: false });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error(`Timeout menjalankan ${bin}`));
    }, timeoutMs);

    proc.stdout.on('data', (d) => {
      stdout += String(d);
    });
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

function runProcessBuffer(bin: string, args: string[], timeoutMs = 45000): Promise<{ code: number; stdout: Buffer }> {
  return new Promise((resolve) => {
    const proc = spawn(bin, args, { shell: false });
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      proc.kill();
      resolve({ code: 1, stdout: Buffer.alloc(0) });
    }, timeoutMs);

    proc.stdout.on('data', (d: Buffer) => {
      chunks.push(d);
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

// Deteksi puncak energi musik/klimaks audio lokal gratis lewat windowed RMS PCM 8kHz mono (maks 5 menit pertama)
export async function detectAudioEnergyPeaks(
  absPath: string,
  durationSec: number | null
): Promise<AudioEnergyPeak[]> {
  const sampleRate = 8000;
  const maxAnalyzeSec = Math.min(300, Math.max(4, Math.ceil(durationSec ?? 180)));
  const res = await runProcessBuffer(
    env.FFMPEG_PATH,
    [
      '-hide_banner',
      '-loglevel', 'error',
      '-t', String(maxAnalyzeSec),
      '-i', absPath,
      '-vn',
      '-ac', '1',
      '-ar', String(sampleRate),
      '-f', 's16le',
      'pipe:1'
    ],
    40000
  );

  if (res.code !== 0 || res.stdout.length < sampleRate * 2) {
    return [];
  }

  const bytesPerSec = sampleRate * 2;
  const totalWholeSec = Math.floor(res.stdout.length / bytesPerSec);
  if (totalWholeSec < 2) return [];

  const secRmsDb: number[] = [];
  for (let sec = 0; sec < totalWholeSec; sec += 1) {
    const byteOffset = sec * bytesPerSec;
    let sumSq = 0;
    for (let i = 0; i < sampleRate; i += 1) {
      const sample = res.stdout.readInt16LE(byteOffset + i * 2) / 32768;
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / sampleRate);
    const db = rms > 1e-6 ? 20 * Math.log10(rms) : -90;
    secRmsDb.push(Math.round(db * 10) / 10);
  }

  // Hitung skor energi jendela 2 detik (memadukan kekerasan mutlak + lonjakan dinamis dari rata-rata lagu)
  const validDb = secRmsDb.filter((d) => d > -80);
  if (validDb.length === 0) return [];
  const minDb = Math.min(...validDb);
  const maxDb = Math.max(...validDb);
  const spread = Math.max(3, maxDb - minDb);

  const windowDur = Math.min(3, Math.max(2, Math.floor(totalWholeSec / 4) || 2));
  const candidates: Array<{ startSec: number; endSec: number; rmsDb: number; energyScore: number }> = [];

  for (let sec = 0; sec <= totalWholeSec - 1; sec += 1) {
    const endIdx = Math.min(totalWholeSec, sec + windowDur);
    let sumDb = 0;
    for (let j = sec; j < endIdx; j += 1) sumDb += secRmsDb[j];
    const avgDb = sumDb / Math.max(1, endIdx - sec);
    if (avgDb <= -60) continue;

    const normalized = Math.max(0, Math.min(1, (avgDb - minDb) / spread));
    // Sedikit bonus bila terjadi kenaikan energi dari detik sebelumnya (transisi ke chorus/harmoni/sorakan)
    const prevDb = sec > 0 ? secRmsDb[sec - 1] : avgDb;
    const onsetBoost = avgDb - prevDb >= 2.5 ? 0.12 : 0;
    const energyScore = Math.max(10, Math.min(100, Math.round((normalized * 0.88 + onsetBoost) * 100)));
    candidates.push({
      startSec: sec,
      endSec: Math.min(durationSec ?? totalWholeSec, sec + windowDur),
      rmsDb: Math.round(avgDb * 10) / 10,
      energyScore
    });
  }

  candidates.sort((a, b) => b.energyScore - a.energyScore || b.rmsDb - a.rmsDb);

  const minSpacingSec = Math.max(3, Math.min(8, Math.floor(totalWholeSec / 6)));
  const selected: AudioEnergyPeak[] = [];
  for (const cand of candidates) {
    if (selected.some((s) => Math.abs(s.startSec - cand.startSec) < minSpacingSec)) continue;
    const rank = selected.length + 1;
    selected.push({
      startSec: cand.startSec,
      endSec: Math.round(cand.endSec * 10) / 10,
      rmsDb: cand.rmsDb,
      energyScore: cand.energyScore,
      label: rank === 1 ? 'Klimaks Audio Utama' : `Puncak Energi Audio #${rank}`
    });
    if (selected.length >= 5) break;
  }

  return selected;
}

export async function probeMediaAsset(relativePath: string, assetType: string): Promise<MediaProbeResult> {
  const absPath = resolveSafeStoragePath(relativePath);
  const probe = await runProcessCapture(env.FFPROBE_PATH, [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    absPath
  ]);

  if (probe.code !== 0) {
    throw new Error('File media tidak valid atau rusak saat diperiksa FFprobe.');
  }

  const parsed = JSON.parse(probe.stdout) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      width?: number;
      height?: number;
      avg_frame_rate?: string;
      r_frame_rate?: string;
    }>;
  };

  const streams = parsed.streams ?? [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');
  const hasSoftSubtitleTrack = streams.some((s) => s.codec_type === 'subtitle');
  const softSubMeta = hasSoftSubtitleTrack
    ? {
        hasSoftSubtitleTrack: true,
        hasEmbeddedSubtitles: true,
        embeddedSubtitleSource: 'soft_stream' as const,
        embeddedSubtitleConfidence: 1,
        embeddedSubtitleCheckedAt: new Date().toISOString()
      }
    : {
        hasSoftSubtitleTrack: false
      };

  const durationSec = parsed.format?.duration ? Math.round(Number(parsed.format.duration) * 100) / 100 : null;
  const width = videoStream?.width ?? null;
  const height = videoStream?.height ?? null;
  const fps = parseFrameRate(videoStream?.avg_frame_rate || videoStream?.r_frame_rate);
  const hasAudio = Boolean(audioStream);

  if (assetType === 'watermark') {
    return {
      durationSec: null,
      width,
      height,
      fps: null,
      hasAudio: false,
      audioDiagnostic: null,
      silences: []
    };
  }

  if (!hasAudio) {
    return {
      durationSec,
      width,
      height,
      fps,
      hasAudio: false,
      audioDiagnostic: AudioDiagnosticSchema.parse({
        hasAudio: false,
        meanVolumeDb: null,
        maxVolumeDb: null,
        loudnessLufs: null,
        recommendedAudioMode: 'mute_for_platform_sound',
        reason: 'Video mentah tidak memiliki trek audio (Visual-Only). Disarankan mode Mute 0% dan gunakan Trending Sound saat upload di TikTok/YouTube.',
        ...softSubMeta
      }),
      silences: []
    };
  }

  // Analisis volume & jeda hening (maks 10 menit pertama agar cepat di laptop lokal)
  const audioPass = await runProcessCapture(
    env.FFMPEG_PATH,
    [
      '-t',
      '600',
      '-i',
      absPath,
      '-vn',
      '-af',
      'silencedetect=noise=-35dB:d=0.45,volumedetect',
      '-f',
      'null',
      '-'
    ],
    60000
  );

  const stderr = audioPass.stderr;
  const meanMatch = stderr.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/i);
  const maxMatch = stderr.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/i);
  const meanVolumeDb = meanMatch ? Number(meanMatch[1]) : null;
  const maxVolumeDb = maxMatch ? Number(maxMatch[1]) : null;

  const silences: SilenceInterval[] = [];
  const silenceRegex = /silence_start:\s*(\d+(?:\.\d+)?)[\s\S]*?silence_end:\s*(\d+(?:\.\d+)?)\s*\|\s*silence_duration:\s*(\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = silenceRegex.exec(stderr)) !== null) {
    silences.push({
      startSec: Math.round(Number(m[1]) * 100) / 100,
      endSec: Math.round(Number(m[2]) * 100) / 100,
      durationSec: Math.round(Number(m[3]) * 100) / 100
    });
  }

  let recommendedAudioMode: AudioDiagnostic['recommendedAudioMode'] = 'original_normalized';
  let reason = 'Audio vokal terdeteksi normal. Disarankan Original Normalized (-14 LUFS) atau Ducking 20% bila ingin menambah musik latar TikTok.';

  if (meanVolumeDb !== null && meanVolumeDb < -52) {
    recommendedAudioMode = 'mute_for_platform_sound';
    reason = `Audio asli sangat sunyi (${meanVolumeDb} dB). Disarankan Mute 0% agar bersih diisi Trending Sound TikTok/YouTube.`;
  } else if (meanVolumeDb !== null && meanVolumeDb > -12) {
    recommendedAudioMode = 'ducking_20';
    reason = `Audio asli cukup padat/keras (${meanVolumeDb} dB, indikasi musik latar kuat). Pertimbangkan Ducking 20% atau Mute 0% jika akan memakai sound platform.`;
  }

  const energyPeaks = await detectAudioEnergyPeaks(absPath, durationSec).catch(() => []);

  const audioDiagnostic = AudioDiagnosticSchema.parse({
    hasAudio: true,
    meanVolumeDb,
    maxVolumeDb,
    loudnessLufs: meanVolumeDb,
    recommendedAudioMode,
    reason,
    energyPeaks,
    ...softSubMeta
  });

  return {
    durationSec,
    width,
    height,
    fps,
    hasAudio: true,
    audioDiagnostic,
    silences: silences.slice(0, 300)
  };
}
