import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { EdlSfxCue, SfxCatalogItem, SfxPackMode, SfxPresetId } from '@clip/shared';
import { resolveSafeStoragePath } from '../../config/storage.js';

const SFX_SAMPLE_RATE = 48000;
const SFX_CACHE_PREFIX = 'v1_';

export const SFX_CATALOG: readonly SfxCatalogItem[] = [
  {
    id: 'whoosh_transition',
    label: 'Whoosh Transisi',
    category: 'transition',
    durationSec: 0.44,
    peakOffsetSec: 0.28,
    defaultVolume: 0.36,
    description: 'Sapuan udara stereo halus yang memuncak tepat di titik potong xfade/cut.'
  },
  {
    id: 'cinematic_riser',
    label: 'Cinematic Riser',
    category: 'transition',
    durationSec: 1.8,
    peakOffsetSec: 1.72,
    defaultVolume: 0.32,
    description: 'Ketegangan naik 1.8 detik yang berhenti tepat sebelum momen klimaks atau drop.'
  },
  {
    id: 'impact_boom',
    label: 'Impact Sub-Boom',
    category: 'impact',
    durationSec: 0.68,
    peakOffsetSec: 0.025,
    defaultVolume: 0.4,
    description: 'Hentakan sub-bass punchy dan bersih untuk pembuka drop atau reveal utama.'
  },
  {
    id: 'hook_pop',
    label: 'Hook Pop Modern',
    category: 'hook',
    durationSec: 0.18,
    peakOffsetSec: 0.025,
    defaultVolume: 0.34,
    description: 'Bunyi pop hangat untuk kemunculan teks Hook Banner 3 detik pertama.'
  },
  {
    id: 'camera_shutter',
    label: 'Camera Shutter',
    category: 'accent',
    durationSec: 0.26,
    peakOffsetSec: 0.085,
    defaultVolume: 0.32,
    description: 'Klik mekanis rana kamera ganda yang tajam untuk perpindahan foto atau shot cepat.'
  },
  {
    id: 'subtle_tick',
    label: 'Subtle Wood Tick',
    category: 'accent',
    durationSec: 0.1,
    peakOffsetSec: 0.015,
    defaultVolume: 0.28,
    description: 'Ketukan kayu lembut dan kering untuk aksen pacing atau teks poin penting.'
  },
  {
    id: 'vine_boom',
    label: 'Vine Boom (Dramatis)',
    category: 'meme',
    durationSec: 0.78,
    peakOffsetSec: 0.02,
    defaultVolume: 0.44,
    description: 'Dentuman sub-bass ikonik untuk momen plot-twist, fakta mengejutkan, atau punchline meme.'
  },
  {
    id: 'record_scratch',
    label: 'Record Scratch (Stop)',
    category: 'meme',
    durationSec: 0.42,
    peakOffsetSec: 0.14,
    defaultVolume: 0.36,
    description: 'Gesekan piringan hitam cepat untuk memotong momen canggung atau transisi komedi.'
  },
  {
    id: 'cash_register',
    label: 'Cha-Ching (Kasir Promo)',
    category: 'promo',
    durationSec: 0.62,
    peakOffsetSec: 0.12,
    defaultVolume: 0.36,
    description: 'Bunyi lonceng kasir berkilau saat menyebut harga promo, diskon, atau komisi.'
  },
  {
    id: 'cartoon_boing',
    label: 'Cartoon Boing (Pegas)',
    category: 'meme',
    durationSec: 0.52,
    peakOffsetSec: 0.04,
    defaultVolume: 0.34,
    description: 'Lantunan per kartun lucu untuk reaksi konyol, fail ringan, atau pop-up stiker.'
  },
  {
    id: 'bruh_horn',
    label: 'Comic Brass Fail',
    category: 'meme',
    durationSec: 0.64,
    peakOffsetSec: 0.05,
    defaultVolume: 0.35,
    description: 'Tiupan brass menurun bergaya komedi untuk momen ekspektasi vs realita.'
  },
  {
    id: 'glitch_zap',
    label: 'Digital Glitch Zap',
    category: 'promo',
    durationSec: 0.28,
    peakOffsetSec: 0.03,
    defaultVolume: 0.34,
    description: 'Sengatan glitch elektronik tajam untuk perpindahan shot gadget, AI, dan promo cepat.'
  }
] as const;

export const SFX_PACK_DEFINITIONS: ReadonlyArray<{
  id: SfxPackMode;
  label: string;
  description: string;
  maxCues: number;
  previewPresets: SfxPresetId[];
}> = [
  {
    id: 'off',
    label: 'Mati (Tanpa SFX)',
    description: 'Audio murni tanpa efek suara tambahan.',
    maxCues: 0,
    previewPresets: []
  },
  {
    id: 'minimal_pro',
    label: 'Minimal Pro (2-3 SFX)',
    description: 'Hook Pop lembut + Whoosh di 1-2 transisi utama; rapi & tidak bising.',
    maxCues: 3,
    previewPresets: ['hook_pop', 'whoosh_transition']
  },
  {
    id: 'energetic_shorts',
    label: 'Shorts Energik (3-5 SFX)',
    description: 'Kombinasi Hook Pop, Whoosh, Camera Shutter & Wood Tick untuk retensi cepat.',
    maxCues: 5,
    previewPresets: ['hook_pop', 'whoosh_transition', 'camera_shutter', 'subtle_tick']
  },
  {
    id: 'cinematic_build',
    label: 'Sinematik Build (Riser + Boom)',
    description: 'Cinematic Riser mengarah ke Impact Sub-Boom klimaks + Whoosh halus.',
    maxCues: 4,
    previewPresets: ['cinematic_riser', 'impact_boom', 'whoosh_transition']
  },
  {
    id: 'viral_meme_comedy',
    label: 'Viral Meme & Komedi (Vine Boom + Scratch)',
    description: 'Efek suara reaksi meme ikonik (Vine Boom, Record Scratch, Boing, Brass Fail) untuk retensi komedi.',
    maxCues: 5,
    previewPresets: ['vine_boom', 'record_scratch', 'cartoon_boing', 'bruh_horn']
  },
  {
    id: 'sales_hype_promo',
    label: 'Promo & Jualan Hype (Cha-Ching + Glitch)',
    description: 'Kombinasi Glitch Zap, Cha-Ching Kasir, Whoosh & Impact Boom untuk video produk dan affiliate.',
    maxCues: 5,
    previewPresets: ['glitch_zap', 'cash_register', 'whoosh_transition', 'impact_boom']
  }
];

export interface EarshotCliProbeResult {
  available: boolean;
  engineLabel: string;
  versionLine: string;
  checkedAt: string;
}

let cachedEarshotProbe: { result: EarshotCliProbeResult; expiresAt: number } | null = null;

export function getSfxPresetMeta(presetId: SfxPresetId): SfxCatalogItem {
  const found = SFX_CATALOG.find((item) => item.id === presetId);
  return found ?? SFX_CATALOG[0];
}

// Cek opsional apakah CLI earshot (922 desain CC0) terpasang di PATH lokal tanpa memblokir startup
export async function probeEarshotCli(forceRefresh = false): Promise<EarshotCliProbeResult> {
  if (!forceRefresh && cachedEarshotProbe && cachedEarshotProbe.expiresAt > Date.now()) {
    return cachedEarshotProbe.result;
  }

  const bin = process.env.EARSHOT_BIN?.trim() || 'earshot';
  const result = await new Promise<EarshotCliProbeResult>((resolve) => {
    const proc = spawn(bin, ['--version'], { shell: false, windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan error kill timeout
      }
      resolve({
        available: false,
        engineLabel: 'Built-In Procedural SFX ($0)',
        versionLine: 'CLI earshot timeout; memakai mesin SFX prosedural bawaan ($0).',
        checkedAt: new Date().toISOString()
      });
    }, 3000);

    proc.stdout.on('data', (d) => {
      stdout += String(d);
    });
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', () => {
      clearTimeout(timer);
      resolve({
        available: false,
        engineLabel: 'Built-In Procedural SFX ($0)',
        versionLine: 'Mesin SFX bawaan aktif 100% gratis (CLI earshot opsional belum terpasang).',
        checkedAt: new Date().toISOString()
      });
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      const firstLine = (stdout || stderr).split(/\r?\n/)[0]?.trim() || '';
      if (code === 0) {
        resolve({
          available: true,
          engineLabel: 'Built-In Procedural + earshot CLI',
          versionLine: firstLine || 'earshot CLI aktif',
          checkedAt: new Date().toISOString()
        });
      } else {
        resolve({
          available: false,
          engineLabel: 'Built-In Procedural SFX ($0)',
          versionLine: 'Mesin SFX bawaan aktif 100% gratis (CLI earshot opsional belum terpasang).',
          checkedAt: new Date().toISOString()
        });
      }
    });
  });

  cachedEarshotProbe = {
    result,
    expiresAt: Date.now() + 5 * 60 * 1000
  };
  return result;
}

// PRNG deterministik agar bunyi SFX selalu konsisten, bersih, dan bebas artefak acak
function createDeterministicNoise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state / 0xffffffff) * 2 - 1;
  };
}

// Filter biquad band-pass sederhana untuk membentuk sweep udara whoosh/riser/shutter yang natural
function makeBandpassState() {
  return { x1: 0, x2: 0, y1: 0, y2: 0 };
}

function stepBandpass(
  st: { x1: number; x2: number; y1: number; y2: number },
  x0: number,
  freqHz: number,
  q: number,
  sampleRate: number
): number {
  const f = Math.max(40, Math.min(sampleRate * 0.42, freqHz));
  const w0 = (2 * Math.PI * f) / sampleRate;
  const sinW = Math.sin(w0);
  const cosW = Math.cos(w0);
  const alpha = sinW / (2 * Math.max(0.3, q));
  const b0 = alpha;
  const b1 = 0;
  const b2 = -alpha;
  const a0 = 1 + alpha;
  const a1 = -2 * cosW;
  const a2 = 1 - alpha;

  const y0 = (b0 * x0 + b1 * st.x1 + b2 * st.x2 - a1 * st.y1 - a2 * st.y2) / a0;
  st.x2 = st.x1;
  st.x1 = x0;
  st.y2 = st.y1;
  st.y1 = y0;
  return y0;
}

function encodeStereoWav16(left: Float32Array, right: Float32Array, sampleRate: number): Buffer {
  const numSamples = left.length;
  // Normalisasi puncak aman ke -1.5 dBFS (~0.84) + soft clip agar bebas distorsi
  let peak = 1e-6;
  for (let i = 0; i < numSamples; i += 1) {
    const al = Math.abs(left[i]);
    const ar = Math.abs(right[i]);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
  }
  const gain = 0.84 / peak;

  const dataByteLen = numSamples * 2 * 2;
  const buf = Buffer.alloc(44 + dataByteLen);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataByteLen, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(2, 22); // Stereo
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataByteLen, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const sl = Math.tanh(left[i] * gain);
    const sr = Math.tanh(right[i] * gain);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sl * 32767))), offset);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sr * 32767))), offset + 2);
    offset += 4;
  }
  return buf;
}

function synthesizePresetWavBuffer(presetId: SfxPresetId): Buffer {
  const meta = getSfxPresetMeta(presetId);
  const totalSamples = Math.max(1024, Math.round(meta.durationSec * SFX_SAMPLE_RATE));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const randL = createDeterministicNoise(10007 + presetId.length * 131);
  const randR = createDeterministicNoise(20011 + presetId.length * 257);

  if (presetId === 'whoosh_transition') {
    const bpL = makeBandpassState();
    const bpR = makeBandpassState();
    const peakNorm = meta.peakOffsetSec / meta.durationSec;
    for (let i = 0; i < totalSamples; i += 1) {
      const p = i / totalSamples;
      const t = i / SFX_SAMPLE_RATE;
      const env =
        p < peakNorm
          ? Math.pow(p / peakNorm, 1.8)
          : Math.pow(Math.max(0, 1 - (p - peakNorm) / (1 - peakNorm)), 2.2);
      const centerHz = 220 + 2100 * Math.pow(env, 1.15);
      const airL = stepBandpass(bpL, randL(), centerHz, 1.35, SFX_SAMPLE_RATE);
      const airR = stepBandpass(bpR, randR(), centerHz * 1.04, 1.35, SFX_SAMPLE_RATE);
      const subBody = Math.sin(2 * Math.PI * (75 + 55 * env) * t) * env * 0.25;
      // Sapuan stereo lembut dari kiri ke kanan
      const panL = 0.72 + 0.28 * (1 - p);
      const panR = 0.72 + 0.28 * p;
      left[i] = (airL * 1.35 + subBody) * env * panL;
      right[i] = (airR * 1.35 + subBody) * env * panR;
    }
  } else if (presetId === 'cinematic_riser') {
    const bpL = makeBandpassState();
    const bpR = makeBandpassState();
    let phase1 = 0;
    let phase2 = 0;
    const peakNorm = meta.peakOffsetSec / meta.durationSec;
    for (let i = 0; i < totalSamples; i += 1) {
      const p = i / totalSamples;
      const env =
        p < peakNorm
          ? Math.pow(p / peakNorm, 2.4)
          : Math.max(0, 1 - (p - peakNorm) / Math.max(0.01, 1 - peakNorm));
      const freq1 = 95 * Math.pow(4.2, p);
      const freq2 = freq1 * 1.498; // interval fifth hangat
      phase1 += (2 * Math.PI * freq1) / SFX_SAMPLE_RATE;
      phase2 += (2 * Math.PI * freq2) / SFX_SAMPLE_RATE;
      const noiseHz = 180 + 3400 * Math.pow(p, 2.2);
      const airL = stepBandpass(bpL, randL(), noiseHz, 1.9, SFX_SAMPLE_RATE);
      const airR = stepBandpass(bpR, randR(), noiseHz * 1.06, 1.9, SFX_SAMPLE_RATE);
      const tone = (Math.sin(phase1) * 0.45 + Math.sin(phase2) * 0.22) * env;
      left[i] = (airL * 0.9 + tone) * env;
      right[i] = (airR * 0.9 + tone * 0.96) * env;
    }
  } else if (presetId === 'impact_boom') {
    const bpL = makeBandpassState();
    const bpR = makeBandpassState();
    let subPhase = 0;
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / SFX_SAMPLE_RATE;
      const attack = Math.min(1, t / 0.008);
      const subEnv = attack * Math.exp(-t * 5.2);
      const subFreq = 42 + 88 * Math.exp(-t * 28);
      subPhase += (2 * Math.PI * subFreq) / SFX_SAMPLE_RATE;
      const subWave = Math.sin(subPhase) + 0.22 * Math.sin(subPhase * 2);
      const punchEnv = t < 0.09 ? Math.exp(-t * 42) : 0;
      const punchL = stepBandpass(bpL, randL(), 850, 1.1, SFX_SAMPLE_RATE) * punchEnv;
      const punchR = stepBandpass(bpR, randR(), 920, 1.1, SFX_SAMPLE_RATE) * punchEnv;
      left[i] = subWave * subEnv * 0.95 + punchL * 0.7;
      right[i] = subWave * subEnv * 0.95 + punchR * 0.7;
    }
  } else if (presetId === 'hook_pop') {
    const bp = makeBandpassState();
    let phase = 0;
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / SFX_SAMPLE_RATE;
      const attack = Math.min(1, t / 0.004);
      const env = attack * Math.exp(-t * 24);
      const freq = 250 + 480 * Math.exp(-t * 36);
      phase += (2 * Math.PI * freq) / SFX_SAMPLE_RATE;
      const body = Math.sin(phase) * 0.85 + Math.sin(phase * 2) * 0.18;
      const click = stepBandpass(bp, randL(), 2400, 1.6, SFX_SAMPLE_RATE) * Math.exp(-t * 95) * 0.35;
      const sample = (body + click) * env;
      left[i] = sample;
      right[i] = sample * 0.98;
    }
  } else if (presetId === 'camera_shutter') {
    const bpL = makeBandpassState();
    const bpR = makeBandpassState();
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / SFX_SAMPLE_RATE;
      const c1 = t >= 0.015 ? Math.exp(-(t - 0.015) * 95) : 0;
      const c2 = t >= 0.08 ? Math.exp(-(t - 0.08) * 75) : 0;
      const n1L = stepBandpass(bpL, randL(), 2600, 1.8, SFX_SAMPLE_RATE) * c1;
      const n2R = stepBandpass(bpR, randR(), 1850, 1.6, SFX_SAMPLE_RATE) * c2;
      const mech = Math.sin(2 * Math.PI * 460 * t) * (c1 * 0.25 + c2 * 0.35);
      left[i] = n1L * 0.85 + n2R * 0.7 + mech;
      right[i] = n1L * 0.7 + n2R * 0.85 + mech;
    }
  } else if (presetId === 'vine_boom') {
    const bpL = makeBandpassState();
    const bpR = makeBandpassState();
    let subPhase = 0;
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / SFX_SAMPLE_RATE;
      const attack = Math.min(1, t / 0.006);
      const env = attack * Math.exp(-t * 3.8);
      const freq = 34 + 92 * Math.exp(-t * 16);
      subPhase += (2 * Math.PI * freq) / SFX_SAMPLE_RATE;
      const body = Math.tanh((Math.sin(subPhase) * 1.6 + Math.sin(subPhase * 2) * 0.45 + Math.sin(subPhase * 3) * 0.2) * 1.4);
      const slamEnv = t < 0.14 ? Math.exp(-t * 28) : 0;
      const slamL = stepBandpass(bpL, randL(), 520, 0.9, SFX_SAMPLE_RATE) * slamEnv;
      const slamR = stepBandpass(bpR, randR(), 560, 0.9, SFX_SAMPLE_RATE) * slamEnv;
      left[i] = body * env * 0.95 + slamL * 0.55;
      right[i] = body * env * 0.95 + slamR * 0.55;
    }
  } else if (presetId === 'record_scratch') {
    const bpL = makeBandpassState();
    const bpR = makeBandpassState();
    let phase = 0;
    for (let i = 0; i < totalSamples; i += 1) {
      const p = i / totalSamples;
      const env = Math.sin(Math.PI * Math.min(1, p * 1.05)) * Math.exp(-Math.max(0, p - 0.65) * 4);
      // Sapuan naik lalu turun tajam seperti piringan vinyl ditarik mundur
      const freq = p < 0.35 ? 380 + 1850 * (p / 0.35) : 2230 - 1920 * ((p - 0.35) / 0.65);
      phase += (2 * Math.PI * Math.max(120, freq)) / SFX_SAMPLE_RATE;
      const tone = Math.tanh(Math.sin(phase) * 2.2) * 0.55;
      const gritL = stepBandpass(bpL, randL(), Math.max(400, freq * 1.2), 2.4, SFX_SAMPLE_RATE);
      const gritR = stepBandpass(bpR, randR(), Math.max(400, freq * 1.26), 2.4, SFX_SAMPLE_RATE);
      left[i] = (tone + gritL * 0.9) * env;
      right[i] = (tone + gritR * 0.9) * env;
    }
  } else if (presetId === 'cash_register') {
    const bp = makeBandpassState();
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / SFX_SAMPLE_RATE;
      // 1) Klik mekanis laci (0.00-0.09s), 2) Lonceng metalik "cha-ching!" (mulai 0.08s)
      const drawerEnv = t < 0.12 ? Math.exp(-t * 42) : 0;
      const drawer = stepBandpass(bp, randL(), 1650, 1.4, SFX_SAMPLE_RATE) * drawerEnv * 0.7;
      let bell = 0;
      if (t >= 0.08) {
        const tb = t - 0.08;
        const bEnv = Math.min(1, tb / 0.004) * Math.exp(-tb * 5.8);
        bell =
          (Math.sin(2 * Math.PI * 2489 * tb) * 0.55 +
            Math.sin(2 * Math.PI * 3729 * tb) * 0.35 +
            Math.sin(2 * Math.PI * 4978 * tb) * 0.25 +
            Math.sin(2 * Math.PI * 7458 * tb) * 0.14) *
          bEnv;
      }
      left[i] = drawer + bell * 0.95;
      right[i] = drawer * 0.9 + bell;
    }
  } else if (presetId === 'cartoon_boing') {
    let phase = 0;
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / SFX_SAMPLE_RATE;
      const env = Math.min(1, t / 0.006) * Math.exp(-t * 5.5);
      const baseFreq = 185 + 310 * (1 - Math.exp(-t * 14));
      const wobble = Math.sin(2 * Math.PI * 22 * t) * 95 * Math.exp(-t * 4.5);
      phase += (2 * Math.PI * Math.max(90, baseFreq + wobble)) / SFX_SAMPLE_RATE;
      const sample = (Math.sin(phase) * 0.75 + Math.sin(phase * 2) * 0.25) * env;
      left[i] = sample;
      right[i] = sample * 0.96;
    }
  } else if (presetId === 'bruh_horn') {
    let p1 = 0;
    let p2 = 0;
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / SFX_SAMPLE_RATE;
      const env = Math.min(1, t / 0.015) * Math.exp(-Math.max(0, t - 0.18) * 4.8);
      const f1 = 233 - 92 * Math.min(1, t / 0.55);
      const f2 = f1 * 0.749;
      p1 += (2 * Math.PI * f1) / SFX_SAMPLE_RATE;
      p2 += (2 * Math.PI * f2) / SFX_SAMPLE_RATE;
      const brass = Math.tanh((Math.sin(p1) + 0.5 * Math.sin(p1 * 2) + 0.3 * Math.sin(p1 * 3) + 0.6 * Math.sin(p2)) * 1.1);
      left[i] = brass * env * 0.85;
      right[i] = brass * env * 0.82;
    }
  } else if (presetId === 'glitch_zap') {
    const bpL = makeBandpassState();
    const bpR = makeBandpassState();
    let phase = 0;
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / SFX_SAMPLE_RATE;
      const p = i / totalSamples;
      const env = Math.min(1, t / 0.003) * Math.exp(-t * 13);
      const freq = 2600 * Math.pow(0.11, p);
      phase += (2 * Math.PI * freq) / SFX_SAMPLE_RATE;
      const rawSq = Math.sin(phase) >= 0 ? 0.65 : -0.65;
      const quant = Math.round(rawSq * 4) / 4;
      const sparkL = stepBandpass(bpL, randL(), 3800 - 2400 * p, 2.2, SFX_SAMPLE_RATE);
      const sparkR = stepBandpass(bpR, randR(), 4100 - 2500 * p, 2.2, SFX_SAMPLE_RATE);
      left[i] = (quant * 0.55 + sparkL * 0.75) * env;
      right[i] = (quant * 0.55 + sparkR * 0.75) * env;
    }
  } else {
    // subtle_tick
    const bp = makeBandpassState();
    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / SFX_SAMPLE_RATE;
      const attack = Math.min(1, t / 0.002);
      const env = attack * Math.exp(-t * 58);
      const wood = Math.sin(2 * Math.PI * 1180 * t) * 0.7 + Math.sin(2 * Math.PI * 2340 * t) * 0.25;
      const tap = stepBandpass(bp, randL(), 3100, 2.0, SFX_SAMPLE_RATE) * Math.exp(-t * 140) * 0.45;
      const sample = (wood + tap) * env;
      left[i] = sample;
      right[i] = sample;
    }
  }

  return encodeStereoWav16(left, right, SFX_SAMPLE_RATE);
}

// Pastikan berkas WAV preset tersedia di cache storage/cache/sfx/ secara aman & deterministik
export function ensureSfxPresetWavFile(presetId: SfxPresetId): {
  relPath: string;
  absPath: string;
  meta: SfxCatalogItem;
} {
  const meta = getSfxPresetMeta(presetId);
  const relPath = `cache/sfx/${SFX_CACHE_PREFIX}${meta.id}.wav`;
  const absPath = resolveSafeStoragePath(relPath);
  if (!fs.existsSync(absPath) || fs.statSync(absPath).size < 1000) {
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    const wavBuf = synthesizePresetWavBuffer(meta.id);
    fs.writeFileSync(absPath, wavBuf);
  }
  return { relPath, absPath, meta };
}

export interface PlannedSfxCue {
  presetId: SfxPresetId;
  targetTimeSec: number;
  cueStartMs: number;
  volume: number;
  role: EdlSfxCue['role'];
  wavAbsPath: string;
  peakOffsetSec: number;
}

// Susun daftar cue SFX terkalibrasi (t - peak_s) dengan aturan anti-spam & Payout Guard ketat
export function buildSmartSfxCues(params: {
  sfxPack: SfxPackMode | undefined;
  sfxVolume?: number;
  customCues?: EdlSfxCue[];
  totalDurationSec: number;
  transitionTimesSec: number[];
  hookEnabled?: boolean;
  hookStartSec?: number;
  climaxTimeSec?: number | null;
  blockedByLiveAudioPolicy?: boolean;
  blockedByMuteAudio?: boolean;
}): PlannedSfxCue[] {
  const pack = params.sfxPack ?? 'off';
  const hasCustom = Array.isArray(params.customCues) && params.customCues.length > 0;

  // Hard Guard 2 Lapis: DILARANG keras menambahkan SFX pada brief Live Audio atau mode Mute 0%
  if (params.blockedByLiveAudioPolicy || params.blockedByMuteAudio) {
    return [];
  }
  if ((pack === 'off' && !hasCustom) || params.totalDurationSec < 2.0) {
    return [];
  }

  const baseVolume = Math.max(0.1, Math.min(0.75, params.sfxVolume ?? 0.35));
  const rawCues: EdlSfxCue[] = [];

  if (hasCustom) {
    rawCues.push(...params.customCues!);
  } else {
    const cleanTransitions = [...params.transitionTimesSec]
      .filter((t) => Number.isFinite(t) && t >= 0.8 && t <= params.totalDurationSec - 0.5)
      .sort((a, b) => a - b);

    if (pack === 'minimal_pro') {
      if (params.hookEnabled !== false) {
        rawCues.push({
          presetId: 'hook_pop',
          targetTimeSec: Math.max(0.08, params.hookStartSec ?? 0.15),
          volume: baseVolume * 0.9,
          role: 'hook'
        });
      }
      for (const t of cleanTransitions.slice(0, 2)) {
        rawCues.push({
          presetId: 'whoosh_transition',
          targetTimeSec: t,
          volume: baseVolume,
          role: 'transition'
        });
      }
      // Jika video 1 segmen tanpa transisi internal, beri 1 whoosh halus di sepertiga durasi
      if (cleanTransitions.length === 0 && params.totalDurationSec >= 5.5) {
        rawCues.push({
          presetId: 'whoosh_transition',
          targetTimeSec: Math.round(params.totalDurationSec * 0.45 * 100) / 100,
          volume: baseVolume * 0.85,
          role: 'accent'
        });
      }
    } else if (pack === 'energetic_shorts') {
      if (params.hookEnabled !== false) {
        rawCues.push({
          presetId: 'hook_pop',
          targetTimeSec: Math.max(0.08, params.hookStartSec ?? 0.12),
          volume: baseVolume * 0.95,
          role: 'hook'
        });
      }
      const cycle: SfxPresetId[] = ['whoosh_transition', 'camera_shutter', 'whoosh_transition', 'subtle_tick'];
      cleanTransitions.slice(0, 4).forEach((t, idx) => {
        rawCues.push({
          presetId: cycle[idx % cycle.length],
          targetTimeSec: t,
          volume: baseVolume,
          role: 'transition'
        });
      });
      if (cleanTransitions.length === 0 && params.totalDurationSec >= 5) {
        rawCues.push(
          {
            presetId: 'camera_shutter',
            targetTimeSec: Math.round(params.totalDurationSec * 0.35 * 100) / 100,
            volume: baseVolume * 0.85,
            role: 'accent'
          },
          {
            presetId: 'subtle_tick',
            targetTimeSec: Math.round(params.totalDurationSec * 0.68 * 100) / 100,
            volume: baseVolume * 0.8,
            role: 'accent'
          }
        );
      }
    } else if (pack === 'cinematic_build') {
      const climaxT =
        typeof params.climaxTimeSec === 'number' &&
        params.climaxTimeSec >= 2.0 &&
        params.climaxTimeSec <= params.totalDurationSec - 0.8
          ? params.climaxTimeSec
          : cleanTransitions.find((t) => t >= 2.0) ??
            (params.totalDurationSec >= 4.2 ? Math.round(params.totalDurationSec * 0.38 * 100) / 100 : null);

      if (climaxT !== null) {
        // Riser berakhir tepat di puncak klimaks, diikuti impact sub-boom pada titik drop!
        rawCues.push({
          presetId: 'cinematic_riser',
          targetTimeSec: climaxT,
          volume: baseVolume * 0.88,
          role: 'climax'
        });
        rawCues.push({
          presetId: 'impact_boom',
          targetTimeSec: climaxT,
          volume: Math.min(0.68, baseVolume * 1.1),
          role: 'climax'
        });
      }
      for (const t of cleanTransitions) {
        if (climaxT !== null && Math.abs(t - climaxT) < 2.2) continue;
        rawCues.push({
          presetId: 'whoosh_transition',
          targetTimeSec: t,
          volume: baseVolume * 0.9,
          role: 'transition'
        });
      }
    } else if (pack === 'viral_meme_comedy') {
      if (params.hookEnabled !== false) {
        rawCues.push({
          presetId: 'vine_boom',
          targetTimeSec: Math.max(0.08, params.hookStartSec ?? 0.14),
          volume: Math.min(0.65, baseVolume * 1.05),
          role: 'hook'
        });
      }
      const memeCycle: SfxPresetId[] = ['record_scratch', 'vine_boom', 'cartoon_boing', 'bruh_horn'];
      cleanTransitions.slice(0, 4).forEach((t, idx) => {
        rawCues.push({
          presetId: memeCycle[idx % memeCycle.length],
          targetTimeSec: t,
          volume: baseVolume,
          role: 'transition'
        });
      });
      if (cleanTransitions.length === 0 && params.totalDurationSec >= 5) {
        rawCues.push(
          {
            presetId: 'record_scratch',
            targetTimeSec: Math.round(params.totalDurationSec * 0.36 * 100) / 100,
            volume: baseVolume * 0.9,
            role: 'accent'
          },
          {
            presetId: 'cartoon_boing',
            targetTimeSec: Math.round(params.totalDurationSec * 0.72 * 100) / 100,
            volume: baseVolume * 0.9,
            role: 'accent'
          }
        );
      }
    } else if (pack === 'sales_hype_promo') {
      if (params.hookEnabled !== false) {
        rawCues.push({
          presetId: 'glitch_zap',
          targetTimeSec: Math.max(0.08, params.hookStartSec ?? 0.12),
          volume: baseVolume * 0.95,
          role: 'hook'
        });
      }
      const promoCycle: SfxPresetId[] = ['cash_register', 'whoosh_transition', 'glitch_zap', 'impact_boom'];
      cleanTransitions.slice(0, 4).forEach((t, idx) => {
        rawCues.push({
          presetId: promoCycle[idx % promoCycle.length],
          targetTimeSec: t,
          volume: baseVolume,
          role: 'transition'
        });
      });
      if (cleanTransitions.length === 0 && params.totalDurationSec >= 5) {
        rawCues.push(
          {
            presetId: 'cash_register',
            targetTimeSec: Math.round(params.totalDurationSec * 0.42 * 100) / 100,
            volume: baseVolume * 0.95,
            role: 'accent'
          },
          {
            presetId: 'impact_boom',
            targetTimeSec: Math.round(params.totalDurationSec * 0.76 * 100) / 100,
            volume: baseVolume * 0.95,
            role: 'climax'
          }
        );
      }
    }
  }

  // Terapkan aturan earshot: maks 5 cue & jarak minimal 1.6s antar-event berbeda (kecuali pasangan riser+boom di titik klimaks sama)
  const maxCues = pack === 'minimal_pro' ? 3 : pack === 'cinematic_build' ? 4 : 5;
  const sorted = rawCues
    .filter((c) => c.targetTimeSec >= 0 && c.targetTimeSec <= params.totalDurationSec - 0.15)
    .sort((a, b) => a.targetTimeSec - b.targetTimeSec);

  const selected: EdlSfxCue[] = [];
  for (const cue of sorted) {
    if (selected.length >= maxCues) break;
    const prev = selected[selected.length - 1];
    const isPairedClimax =
      prev &&
      prev.presetId === 'cinematic_riser' &&
      cue.presetId === 'impact_boom' &&
      Math.abs(cue.targetTimeSec - prev.targetTimeSec) <= 0.15;
    if (prev && !isPairedClimax && cue.targetTimeSec - prev.targetTimeSec < 1.6) {
      continue;
    }
    selected.push(cue);
  }

  return selected.map((cue) => {
    const file = ensureSfxPresetWavFile(cue.presetId);
    // Formula presisi earshot: mulai file SFX pada t - peak_s agar puncak bunyi mendarat tepat di frame transisi
    const cueStartMs = Math.max(0, Math.round((cue.targetTimeSec - file.meta.peakOffsetSec) * 1000));
    return {
      presetId: cue.presetId,
      targetTimeSec: Math.round(cue.targetTimeSec * 1000) / 1000,
      cueStartMs,
      volume: Math.max(0.08, Math.min(0.75, cue.volume)),
      role: cue.role,
      wavAbsPath: file.absPath,
      peakOffsetSec: file.meta.peakOffsetSec
    };
  });
}

// Rangkai filter FFmpeg adelay + amix (normalize=0) + alimiter agar audio utama tidak mengecil & bebas clipping
export function appendSfxMixToFilterGraph(params: {
  ffmpegArgs: string[];
  filterParts: string[];
  nextInputIdx: number;
  baseAudioLabel: string;
  outAudioLabel: string;
  totalDurationSec: number;
  sampleRate: 44100 | 48000;
  cues: PlannedSfxCue[];
}): { nextInputIdx: number; appliedCueCount: number } {
  if (params.cues.length === 0) {
    params.filterParts.push(`${params.baseAudioLabel}anull${params.outAudioLabel}`);
    return { nextInputIdx: params.nextInputIdx, appliedCueCount: 0 };
  }

  let idx = params.nextInputIdx;
  const durStr = Math.max(0.5, params.totalDurationSec).toFixed(3);
  const mixInputs: string[] = [params.baseAudioLabel];

  params.cues.forEach((cue, i) => {
    const inIdx = idx;
    idx += 1;
    params.ffmpegArgs.push('-i', cue.wavAbsPath);
    const label = `[sfx_cue_${i}]`;
    const delayPart = cue.cueStartMs > 0 ? `,adelay=${cue.cueStartMs}|${cue.cueStartMs}` : '';
    params.filterParts.push(
      `[${inIdx}:a]aformat=sample_fmts=fltp:sample_rates=${params.sampleRate}:channel_layouts=stereo,volume=${cue.volume.toFixed(3)}${delayPart},apad=whole_dur=${durStr},atrim=duration=${durStr},asetpts=PTS-STARTPTS${label}`
    );
    mixInputs.push(label);
  });

  params.filterParts.push(
    `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:normalize=0,alimiter=limit=0.95:attack=5:release=50${params.outAudioLabel}`
  );

  return { nextInputIdx: idx, appliedCueCount: params.cues.length };
}
