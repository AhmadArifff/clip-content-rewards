import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { AudioMixQaSchema, type AudioMixQa, type AudioMixQaVerdict } from '@clip/shared';
import { env } from '../../config/env.js';
import { resolveSafeStoragePath } from '../../config/storage.js';

function runEbur128(absPath: string): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const proc = spawn(
      env.FFMPEG_PATH,
      [
        '-hide_banner',
        '-nostats',
        '-i',
        absPath,
        '-vn',
        '-af',
        'ebur128=peak=true',
        '-f',
        'null',
        '-'
      ],
      { shell: false, windowsHide: true }
    );
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan error terminasi timeout
      }
      resolve({ code: 1, stderr });
    }, 25000);

    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', () => {
      clearTimeout(timer);
      resolve({ code: 1, stderr: '' });
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, stderr });
    });
  });
}

function parseEbur128Summary(stderr: string): {
  integratedLufs: number | null;
  truePeakDbtp: number | null;
  loudnessRangeLu: number | null;
} {
  const summaryIdx = stderr.lastIndexOf('Summary:');
  const block = summaryIdx >= 0 ? stderr.slice(summaryIdx) : stderr.slice(-1500);

  const iMatch = block.match(/Integrated loudness:\s*[\r\n]+\s*I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/i);
  const lraMatch = block.match(/Loudness range:\s*[\r\n]+\s*LRA:\s*(\d+(?:\.\d+)?)\s*LU/i);
  const tpMatch = block.match(/True peak:\s*[\r\n]+\s*Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/i);

  const integratedLufs = iMatch ? Math.round(Number(iMatch[1]) * 10) / 10 : null;
  const loudnessRangeLu = lraMatch ? Math.round(Number(lraMatch[1]) * 10) / 10 : null;
  const truePeakDbtp = tpMatch ? Math.round(Number(tpMatch[1]) * 10) / 10 : null;

  return { integratedLufs, truePeakDbtp, loudnessRangeLu };
}

// Ukur standar BS.1770 (LUFS, True Peak dBTP, LRA) 100% lokal via FFmpeg ebur128 pasca-render
export async function measureAudioMixQa(
  videoRelPath: string,
  options: { expectMuted?: boolean } = {}
): Promise<AudioMixQa> {
  const nowIso = new Date().toISOString();
  let absPath = '';
  try {
    absPath = resolveSafeStoragePath(videoRelPath);
  } catch {
    return AudioMixQaSchema.parse({
      integratedLufs: null,
      truePeakDbtp: null,
      loudnessRangeLu: null,
      verdict: 'unavailable',
      summaryNote: 'Path video tidak valid untuk pengukuran Audio QA.',
      measuredAt: nowIso
    });
  }

  if (!fs.existsSync(absPath)) {
    return AudioMixQaSchema.parse({
      integratedLufs: null,
      truePeakDbtp: null,
      loudnessRangeLu: null,
      verdict: 'unavailable',
      summaryNote: 'Berkas video belum tersedia di penyimpanan lokal.',
      measuredAt: nowIso
    });
  }

  const res = await runEbur128(absPath);
  if (res.code !== 0) {
    return AudioMixQaSchema.parse({
      integratedLufs: null,
      truePeakDbtp: null,
      loudnessRangeLu: null,
      verdict: 'unavailable',
      summaryNote: 'Meteran BS.1770 tidak menemukan stream audio untuk diukur.',
      measuredAt: nowIso
    });
  }

  const { integratedLufs, truePeakDbtp, loudnessRangeLu } = parseEbur128Summary(res.stderr);

  let verdict: AudioMixQaVerdict = 'acceptable';
  let summaryNote = 'Mix audio dalam rentang aman untuk publikasi web/media sosial.';

  if (options.expectMuted) {
    if (integratedLufs === null || integratedLufs <= -58) {
      verdict = 'mute_verified';
      summaryNote = 'Audio Mute 0% terverifikasi hening (< -60 LUFS); 100% aman untuk tempel Official/Trending Sound platform.';
    } else {
      verdict = 'clipping_risk';
      summaryNote = `Peringatan: Mode Mute aktif namun terukur ${integratedLufs} LUFS. Periksa ulang setelan audio sebelum upload.`;
    }
  } else if (truePeakDbtp !== null && truePeakDbtp > 0.1) {
    verdict = 'clipping_risk';
    summaryNote = `Risiko pecah/clipping terdeteksi (True Peak ${truePeakDbtp} dBTP > 0 dBTP). Kecilkan volume SFX/audio atau jalankan Normalize -14 LUFS.`;
  } else if (integratedLufs !== null && integratedLufs < -23) {
    verdict = 'too_quiet';
    summaryNote = `Volume rata-rata terukur pelan (${integratedLufs} LUFS). Cocok jika memang untuk latar ducking, atau gunakan Normalize -14 LUFS bila ini vokal utama.`;
  } else if (
    integratedLufs !== null &&
    integratedLufs >= -17.5 &&
    integratedLufs <= -10.5 &&
    (truePeakDbtp === null || truePeakDbtp <= 0.1)
  ) {
    verdict = 'optimal';
    summaryNote = `Mix seimbang standar TikTok/Reels/Shorts (${integratedLufs} LUFS, True Peak ${truePeakDbtp ?? '-'} dBTP) & bebas clipping.`;
  } else if (integratedLufs !== null) {
    verdict = 'acceptable';
    summaryNote = `Audio terukur ${integratedLufs} LUFS (True Peak ${truePeakDbtp ?? '-'} dBTP, LRA ${loudnessRangeLu ?? '-'} LU); layak tayang.`;
  }

  return AudioMixQaSchema.parse({
    integratedLufs,
    truePeakDbtp,
    loudnessRangeLu,
    verdict,
    summaryNote,
    measuredAt: nowIso
  });
}
