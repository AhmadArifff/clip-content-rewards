import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {
  SynthesizeMusicTtsInput,
  VoiceCloneEngine,
  VoiceSampleQuality
} from '@clip/shared';
import { env } from '../../config/env.js';
import { resolveSafeStoragePath } from '../../config/storage.js';
import { apiKeyRepository } from '../../repositories/api-key.repository.js';
import { decryptSecret, sanitizeSecretFromText } from '../../utils/crypto.js';
import { probeAudioDurationSec } from '../music-semantic-analyzer.service.js';
import { validateLocalOrLanEndpointUrl } from './ai-media-bridge.service.js';

const AUDIO8_MAX_CHUNK_CHARS = 150;
const VOXCPM_MAX_CHUNK_CHARS = 280;

export type ValidatedVoiceEndpoint =
  | { ok: true; normalizedUrl: string; isLocalOrLan: boolean }
  | { ok: false; reason: string };

// Validasi URL server TTS/Voice Clone (VoxCPM2 & Audio8): izinkan localhost, LAN privat, atau HTTPS GPU remote; blokir metadata cloud & protokol tak aman
export function validateVoiceServerEndpointUrl(rawUrl: string): ValidatedVoiceEndpoint {
  const trimmed = String(rawUrl ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { ok: false, reason: 'Alamat URL server suara tidak boleh kosong.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      reason: 'Format URL server suara tidak valid. Contoh: http://127.0.0.1:8000 atau https://gpu-anda.trycloudflare.com.'
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Hanya protokol http:// atau https:// yang diizinkan untuk server suara.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === '0.0.0.0' || /^169\.254\.\d{1,3}\.\d{1,3}$/.test(host) || host === 'metadata.google.internal') {
    return {
      ok: false,
      reason: 'Alamat IP metadata atau 0.0.0.0 diblokir demi keamanan jaringan lokal.'
    };
  }

  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  const isPrivateLan =
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(host);

  const isLocalOrLan = isLocalhost || isPrivateLan;

  if (!isLocalOrLan && parsed.protocol !== 'https:') {
    return {
      ok: false,
      reason: 'Server GPU remote di luar jaringan lokal/LAN wajib menggunakan protokol https:// terenkripsi.'
    };
  }

  const pathname = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname.replace(/\/+$/, '') : '';
  return {
    ok: true,
    normalizedUrl: `${parsed.protocol}//${parsed.host}${pathname}`,
    isLocalOrLan
  };
}

// Periksa kualitas sampel suara referensi (durasi, sample rate, channel) dengan ffprobe
export function inspectVoiceReferenceAudio(relPathOrAbs: string): Promise<VoiceSampleQuality> {
  const absPath = path.isAbsolute(relPathOrAbs) ? relPathOrAbs : resolveSafeStoragePath(relPathOrAbs);
  return new Promise((resolve) => {
    const proc = spawn(
      env.FFPROBE_PATH,
      ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate,channels:format=duration', '-of', 'json', absPath],
      { shell: false, windowsHide: true }
    );
    let stdout = '';
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan
      }
      resolve({
        durationSec: 0,
        sampleRateHz: 0,
        channels: 0,
        isIdealDuration: false,
        isCleanSampleRate: false,
        note: 'Gagal membaca metadata sampel suara dalam batas waktu.'
      });
    }, 8000);

    proc.stdout.on('data', (d) => {
      stdout += String(d);
    });
    proc.on('error', () => {
      clearTimeout(timer);
      resolve({
        durationSec: 0,
        sampleRateHz: 0,
        channels: 0,
        isIdealDuration: false,
        isCleanSampleRate: false,
        note: 'Gagal menjalankan pemeriksa audio lokal.'
      });
    });
    proc.on('close', () => {
      clearTimeout(timer);
      try {
        const parsed = JSON.parse(stdout || '{}') as {
          streams?: Array<{ sample_rate?: string; channels?: number }>;
          format?: { duration?: string };
        };
        const stream = parsed.streams?.[0];
        const durationSec = Math.round((Number(parsed.format?.duration ?? 0) || 0) * 100) / 100;
        const sampleRateHz = Number(stream?.sample_rate ?? 0) || 0;
        const channels = Number(stream?.channels ?? 0) || 0;
        const isIdealDuration = durationSec >= 3 && durationSec <= 15;
        const isCleanSampleRate = sampleRateHz >= 16000;

        let note = 'Sampel suara ideal (3-15 detik, >=16kHz) dan siap untuk kloning VoxCPM2 / Audio8.';
        if (durationSec < 3) {
          note = `Durasi sampel terlalu singkat (${durationSec} dtk). Disarankan rekam 5-10 detik agar warna suara Anda tertangkap akurat.`;
        } else if (durationSec > 15) {
          note = `Durasi sampel cukup panjang (${durationSec} dtk). Disarankan 5-12 detik bicara bersih tanpa musik latar agar kloning lebih cepat & konsisten.`;
        } else if (!isCleanSampleRate) {
          note = `Sample rate audio rendah (${sampleRateHz} Hz). Disarankan minimal 16kHz atau 44.1kHz agar hasil suara 48kHz jernih.`;
        }

        resolve({
          durationSec,
          sampleRateHz,
          channels,
          isIdealDuration,
          isCleanSampleRate,
          note
        });
      } catch {
        resolve({
          durationSec: 0,
          sampleRateHz: 0,
          channels: 0,
          isIdealDuration: false,
          isCleanSampleRate: false,
          note: 'Metadata berkas audio tidak dapat dibaca.'
        });
      }
    });
  });
}

// Bangun payload OpenAI-compatible untuk VoxCPM2 vLLM-Omni sambil mematuhi aturan mutual-exclusion upstream:
// - Voice Design: control saja (tanpa reference_audio / prompt_text)
// - Ultimate Cloning (ada transkrip verbatim): reference_audio + prompt_audio + prompt_text (DILARANG kirim control)
// - Controllable Cloning (tanpa transkrip): reference_audio + control (DILARANG kirim prompt_text)
export function buildVoxCpmSpeechPayload(params: {
  mode: 'voxcpm_clone' | 'voxcpm_design';
  model: string;
  text: string;
  speed: number;
  referenceAudioBase64?: string;
  referenceTranscript?: string;
  stylePrompt?: string;
}): Record<string, unknown> {
  const cleanText = params.text.trim();
  const cleanTranscript = (params.referenceTranscript ?? '').trim();
  const cleanStyle = (params.stylePrompt ?? '').trim();

  if (params.mode === 'voxcpm_design') {
    const payload: Record<string, unknown> = {
      model: params.model,
      input: cleanText,
      response_format: 'wav',
      speed: params.speed
    };
    if (cleanStyle) {
      payload.control = cleanStyle;
    }
    return payload;
  }

  if (!params.referenceAudioBase64) {
    throw new Error('Sampel suara referensi wajib tersedia untuk mode VoxCPM2 Voice Clone.');
  }

  const dataUri = `data:audio/wav;base64,${params.referenceAudioBase64}`;

  if (cleanTranscript.length > 0) {
    // Ultimate Cloning (fidelity tertinggi): wajib tanpa field `control`
    return {
      model: params.model,
      input: cleanText,
      reference_audio: dataUri,
      prompt_audio: dataUri,
      prompt_text: cleanTranscript,
      response_format: 'wav',
      speed: params.speed
    };
  }

  // Controllable Cloning (tanpa transkrip): boleh sertakan `control`, dilarang kirim `prompt_text`
  const controllable: Record<string, unknown> = {
    model: params.model,
    input: cleanText,
    reference_audio: dataUri,
    response_format: 'wav',
    speed: params.speed
  };
  if (cleanStyle) {
    controllable.control = cleanStyle;
  }
  return controllable;
}

// Pecah naskah panjang menjadi chunk <= 150 karakter pada batas kalimat/klausa alami (aturan upstream audio8-tts)
export function splitScriptIntoSafeChunks(rawText: string, maxChars = AUDIO8_MAX_CHUNK_CHARS): string[] {
  const normalized = String(rawText ?? '')
    .replace(/\u2014/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return [];

  const sentences = normalized
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];

  const pushSplittingLong = (segment: string) => {
    if (segment.length <= maxChars) {
      chunks.push(segment);
      return;
    }
    const clauses = segment.split(/(?<=[,;:])\s+/).filter(Boolean);
    let current = '';
    for (const clause of clauses) {
      if (clause.length > maxChars) {
        if (current) {
          chunks.push(current.trim());
          current = '';
        }
        const words = clause.split(/\s+/).filter(Boolean);
        let wordBuf = '';
        for (const w of words) {
          if (!wordBuf) {
            wordBuf = w.slice(0, maxChars);
          } else if (wordBuf.length + 1 + w.length <= maxChars) {
            wordBuf += ` ${w}`;
          } else {
            chunks.push(wordBuf.trim());
            wordBuf = w.slice(0, maxChars);
          }
        }
        if (wordBuf) chunks.push(wordBuf.trim());
        continue;
      }

      if (!current) {
        current = clause;
      } else if (current.length + 1 + clause.length <= maxChars) {
        current += ` ${clause}`;
      } else {
        chunks.push(current.trim());
        current = clause;
      }
    }
    if (current) chunks.push(current.trim());
  };

  let acc = '';
  for (const s of sentences) {
    if (s.length > maxChars) {
      if (acc) {
        chunks.push(acc.trim());
        acc = '';
      }
      pushSplittingLong(s);
    } else if (!acc) {
      acc = s;
    } else if (acc.length + 1 + s.length <= maxChars) {
      acc += ` ${s}`;
    } else {
      chunks.push(acc.trim());
      acc = s;
    }
  }
  if (acc) chunks.push(acc.trim());

  return chunks;
}

function runFfmpegSafe(args: string[], cwd: string, timeoutMs = 45000): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH, args, { cwd, shell: false, windowsHide: true });
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan error kill
      }
      reject(new Error('Timeout saat memproses audio narasi TTS di FFmpeg.'));
    }, timeoutMs);

    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg TTS audio gagal (${code}): ${stderr.slice(-260)}`));
    });
  });
}

function synthesizeWindowsSapiChunk(text: string, outWavAbs: string, speed: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') {
      reject(new Error('Mode Windows Offline TTS hanya tersedia pada sistem operasi Windows.'));
      return;
    }
    const rate = Math.max(-4, Math.min(4, Math.round((speed - 1.0) * 10)));
    const psScript =
      'Add-Type -AssemblyName System.Speech; ' +
      '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ' +
      `$s.Rate = ${rate}; ` +
      '$s.SetOutputToWaveFile($env:CLIP_TTS_OUT); ' +
      '$s.Speak($env:CLIP_TTS_TEXT); ' +
      '$s.Dispose();';

    // Kirim teks via environment variable agar 100% kebal command injection & karakter tanda kutip
    const proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      {
        shell: false,
        windowsHide: true,
        env: {
          ...process.env,
          CLIP_TTS_TEXT: text,
          CLIP_TTS_OUT: outWavAbs
        }
      }
    );

    let stderr = '';
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan
      }
      reject(new Error('Timeout saat menjalankan Windows Offline Speech Synthesizer.'));
    }, 25000);

    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && fs.existsSync(outWavAbs) && fs.statSync(outWavAbs).size > 100) {
        resolve();
      } else {
        reject(new Error(`Windows Offline TTS gagal (${code}): ${stderr.slice(-200)}`));
      }
    });
  });
}

async function synthesizeOpenAiCompatibleSpeechChunk(params: {
  endpointUrl: string;
  apiKey?: string;
  model: string;
  voice: string;
  speed: number;
  text: string;
  responseFormat: 'wav' | 'mp3';
}): Promise<Buffer> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (params.apiKey) {
    headers.Authorization = `Bearer ${params.apiKey}`;
  }

  const resp = await fetch(`${params.endpointUrl.replace(/\/+$/, '')}/v1/audio/speech`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: params.model,
      input: params.text,
      voice: params.voice,
      speed: params.speed,
      response_format: params.responseFormat
    }),
    signal: AbortSignal.timeout(45000)
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const safeMsg = sanitizeSecretFromText(
      `Server TTS gagal (HTTP ${resp.status}): ${errText.slice(0, 180)}`,
      params.apiKey ? [params.apiKey] : []
    );
    throw new Error(safeMsg);
  }

  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.length < 128) {
    throw new Error('Server TTS mengembalikan berkas audio kosong.');
  }
  return buf;
}

export async function synthesizeMusicProjectVoiceover(params: {
  userId: string;
  projectId: string;
  input: SynthesizeMusicTtsInput;
}): Promise<{
  voiceoverRelPath: string;
  durationSec: number;
  chunkCount: number;
  providerUsed: string;
}> {
  const chunks = splitScriptIntoSafeChunks(params.input.scriptText, AUDIO8_MAX_CHUNK_CHARS);
  if (chunks.length === 0) {
    throw new Error('Naskah narasi TTS tidak boleh kosong.');
  }

  const tempDirRel = `temp/tts_${params.projectId}_${Date.now()}`;
  const tempDirAbs = resolveSafeStoragePath(tempDirRel);
  const outDirRel = `music-studio/${params.projectId}/voiceover`;
  const outDirAbs = resolveSafeStoragePath(outDirRel);
  fs.mkdirSync(tempDirAbs, { recursive: true });
  fs.mkdirSync(outDirAbs, { recursive: true });

  const chunkFiles: string[] = [];

  try {
    if (params.input.provider === 'windows_sapi_free') {
      for (let i = 0; i < chunks.length; i += 1) {
        const chunkAbs = path.join(tempDirAbs, `chunk_${i}.wav`);
        await synthesizeWindowsSapiChunk(chunks[i], chunkAbs, params.input.speed);
        chunkFiles.push(chunkAbs);
      }
    } else if (params.input.provider === 'audio8_tts') {
      const keys = await apiKeyRepository.listRawActiveByUser(params.userId);
      const savedAudio8 = keys.find((k) => k.provider === 'audio8_tts');
      const savedUrl = savedAudio8
        ? decryptSecret({
            encryptedKey: savedAudio8.encryptedKey,
            iv: savedAudio8.iv,
            authTag: savedAudio8.authTag
          })
        : '';
      const targetUrl = params.input.audio8EndpointUrl?.trim() || savedUrl || 'http://127.0.0.1:8010';
      const urlCheck = validateLocalOrLanEndpointUrl(targetUrl);
      if (!urlCheck.ok) {
        throw new Error(urlCheck.reason);
      }

      const model = savedAudio8?.defaultModel || 'audio8/tts-0.6b';
      for (let i = 0; i < chunks.length; i += 1) {
        const audioBuf = await synthesizeOpenAiCompatibleSpeechChunk({
          endpointUrl: urlCheck.normalizedUrl,
          model,
          voice: params.input.voiceName || 'default',
          speed: params.input.speed,
          text: chunks[i],
          responseFormat: 'wav'
        });
        const chunkAbs = path.join(tempDirAbs, `chunk_${i}.wav`);
        fs.writeFileSync(chunkAbs, audioBuf);
        chunkFiles.push(chunkAbs);
      }
    } else {
      const keys = await apiKeyRepository.listRawActiveByUser(params.userId);
      const savedOpenAi =
        keys.find((k) => k.provider === 'openai' && k.role === 'tts') ??
        keys.find((k) => k.provider === 'openai');
      if (!savedOpenAi) {
        throw new Error(
          'Belum ada kunci API OpenAI aktif di Brankas API. Tambahkan kunci OpenAI atau pilih mode Gratis 100% Windows Offline TTS / Audio8 TTS.'
        );
      }
      const rawKey = decryptSecret({
        encryptedKey: savedOpenAi.encryptedKey,
        iv: savedOpenAi.iv,
        authTag: savedOpenAi.authTag
      });
      const model = /tts/i.test(savedOpenAi.defaultModel) ? savedOpenAi.defaultModel : 'tts-1';

      for (let i = 0; i < chunks.length; i += 1) {
        const audioBuf = await synthesizeOpenAiCompatibleSpeechChunk({
          endpointUrl: 'https://api.openai.com',
          apiKey: rawKey,
          model,
          voice: params.input.voiceName || 'alloy',
          speed: params.input.speed,
          text: chunks[i],
          responseFormat: 'mp3'
        });
        const chunkAbs = path.join(tempDirAbs, `chunk_${i}.mp3`);
        fs.writeFileSync(chunkAbs, audioBuf);
        chunkFiles.push(chunkAbs);
      }
    }

    // Gabungkan seluruh chunk dan normalisasi ke -14 LUFS stereo 44.1kHz WAV menggunakan FFmpeg
    const outFilename = `narration_${Date.now()}.wav`;
    const voiceoverRelPath = `${outDirRel}/${outFilename}`;
    const outAbsPath = resolveSafeStoragePath(voiceoverRelPath);

    const ffArgs: string[] = ['-y', '-hide_banner'];
    for (const fileAbs of chunkFiles) {
      ffArgs.push('-i', fileAbs);
    }

    const filterInputs = chunkFiles.map((_, idx) => `[${idx}:a]aformat=sample_rates=44100:channel_layouts=stereo[a${idx}]`);
    const concatRefs = chunkFiles.map((_, idx) => `[a${idx}]`).join('');
    const filterComplex =
      chunkFiles.length > 1
        ? `${filterInputs.join(';')};${concatRefs}concat=n=${chunkFiles.length}:v=0:a=1,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`
        : `[0:a]aformat=sample_rates=44100:channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`;

    ffArgs.push('-filter_complex', filterComplex, '-map', '[aout]', '-c:a', 'pcm_s16le', outAbsPath);
    await runFfmpegSafe(ffArgs, tempDirAbs, 45000);

    const durationSec = (await probeAudioDurationSec(voiceoverRelPath)) ?? 2;
    return {
      voiceoverRelPath,
      durationSec,
      chunkCount: chunks.length,
      providerUsed: params.input.provider
    };
  } finally {
    fs.rmSync(tempDirAbs, { recursive: true, force: true });
  }
}

function checkLocalBinaryAvailable(binPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn(binPath, ['--help'], { shell: false, windowsHide: true });
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan
      }
      resolve(false);
    }, 2000);
    proc.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
    proc.on('close', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

function runVoxCpmLocalGgufCli(params: {
  binPath: string;
  modelDir: string;
  text: string;
  outWavAbs: string;
  referenceWavAbs?: string;
  referenceTranscript?: string;
  stylePrompt?: string;
  cwd: string;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const args: string[] = ['-m', params.modelDir, '-t', params.text, '-o', params.outWavAbs];
    const cleanTranscript = (params.referenceTranscript ?? '').trim();
    const cleanStyle = (params.stylePrompt ?? '').trim();

    if (params.referenceWavAbs) {
      args.push('--ref-audio', params.referenceWavAbs);
      if (cleanTranscript) {
        args.push('--ref-text', cleanTranscript);
      } else if (cleanStyle) {
        args.push('--control', cleanStyle);
      }
    } else if (cleanStyle) {
      args.push('--control', cleanStyle);
    }

    const proc = spawn(params.binPath, args, { cwd: params.cwd, shell: false, windowsHide: true });
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan
      }
      reject(new Error('Timeout saat menjalankan VoxCPM2 GGUF lokal (batas 90 detik).'));
    }, 90000);

    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Gagal menjalankan binary VoxCPM2 GGUF lokal: ${err.message}`));
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && fs.existsSync(params.outWavAbs) && fs.statSync(params.outWavAbs).size > 128) {
        resolve();
      } else {
        reject(new Error(`VoxCPM2 GGUF lokal gagal (${code}): ${stderr.slice(-240)}`));
      }
    });
  });
}

export async function probeVoiceCloneRuntime(userId: string): Promise<{
  voxcpmServerConfigured: boolean;
  voxcpmServerPreview: string | null;
  voxcpmModel: string | null;
  voxcpmLocalGgufReady: boolean;
  audio8ServerConfigured: boolean;
  audio8ServerPreview: string | null;
  audio8Model: string | null;
  sttAutoTranscribeReady: boolean;
  sttProviderLabel: string | null;
  recommendedAction: string;
}> {
  const keys = await apiKeyRepository.listRawActiveByUser(userId);
  const voxKey = keys.find((k) => k.provider === 'voxcpm_tts');
  const audio8Key = keys.find((k) => k.provider === 'audio8_tts');
  const sttKey =
    keys.find((k) => k.role === 'stt') ??
    keys.find((k) => k.provider === 'groq') ??
    keys.find((k) => k.provider === 'gemini');

  const ggufBin = env.VOXCPM_GGUF_BIN?.trim() || 'voxcpm2-cli';
  const ggufModelDir = env.VOXCPM_GGUF_MODEL_DIR?.trim() || '';
  const hasGgufBin = Boolean(ggufModelDir) && (await checkLocalBinaryAvailable(ggufBin));

  const readyAny = Boolean(voxKey || audio8Key || hasGgufBin);
  const recommendedAction = readyAny
    ? 'Mesin kloning suara siap dipakai. Unggah sampel suara bersih 5-10 detik lalu klik Auto-Transkrip dan Tes Pratinjau.'
    : 'Belum ada server VoxCPM2 / Audio8 aktif di Brankas API. Tambahkan URL server VoxCPM2 (vLLM-Omni :8000 / Colab T4 HTTPS) atau Audio8 (:8010) di menu Kunci API.';

  return {
    voxcpmServerConfigured: Boolean(voxKey),
    voxcpmServerPreview: voxKey ? voxKey.maskedPreview : null,
    voxcpmModel: voxKey ? voxKey.defaultModel : null,
    voxcpmLocalGgufReady: hasGgufBin,
    audio8ServerConfigured: Boolean(audio8Key),
    audio8ServerPreview: audio8Key ? audio8Key.maskedPreview : null,
    audio8Model: audio8Key ? audio8Key.defaultModel : null,
    sttAutoTranscribeReady: Boolean(sttKey),
    sttProviderLabel: sttKey ? `${sttKey.provider.toUpperCase()} (${sttKey.defaultModel})` : null,
    recommendedAction
  };
}

export async function synthesizeVoiceClone(params: {
  userId: string;
  engine: VoiceCloneEngine;
  text: string;
  outputRelPath: string;
  referenceAudioRelPath?: string | null;
  referenceTranscript?: string | null;
  stylePrompt?: string | null;
  speed?: number;
  endpointUrlOverride?: string;
}): Promise<{
  outputRelPath: string;
  durationSec: number;
  chunkCount: number;
  engineUsed: VoiceCloneEngine;
  modeLabel: string;
}> {
  const speed = Math.max(0.75, Math.min(1.4, params.speed ?? 1.0));
  const maxChars = params.engine === 'audio8_clone' ? AUDIO8_MAX_CHUNK_CHARS : VOXCPM_MAX_CHUNK_CHARS;
  const chunks = splitScriptIntoSafeChunks(params.text, maxChars);
  if (chunks.length === 0) {
    throw new Error('Teks yang akan diubah menjadi suara tidak boleh kosong.');
  }

  if (params.engine !== 'voxcpm_design' && !params.referenceAudioRelPath) {
    throw new Error('Unggah sampel suara referensi Anda terlebih dahulu sebelum menjalankan kloning suara.');
  }

  const tempDirRel = `temp/vclone_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const tempDirAbs = resolveSafeStoragePath(tempDirRel);
  const outAbsPath = resolveSafeStoragePath(params.outputRelPath);
  fs.mkdirSync(tempDirAbs, { recursive: true });
  fs.mkdirSync(path.dirname(outAbsPath), { recursive: true });

  const chunkFiles: string[] = [];

  try {
    // Konversi sampel referensi (.mp3/.m4a/.ogg/.wav) menjadi WAV mono 16kHz bersih agar kompatibel 100% dengan VoxCPM2 & Audio8
    let cleanRefWavAbs: string | undefined;
    let cleanRefBase64: string | undefined;
    if (params.referenceAudioRelPath && params.engine !== 'voxcpm_design') {
      const rawRefAbs = resolveSafeStoragePath(params.referenceAudioRelPath);
      if (!fs.existsSync(rawRefAbs)) {
        throw new Error('Berkas sampel suara referensi tidak ditemukan di penyimpanan lokal.');
      }
      cleanRefWavAbs = path.join(tempDirAbs, 'reference_16k.wav');
      await runFfmpegSafe(
        ['-y', '-hide_banner', '-i', rawRefAbs, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', cleanRefWavAbs],
        tempDirAbs,
        25000
      );
      cleanRefBase64 = fs.readFileSync(cleanRefWavAbs).toString('base64');
    }

    const keys = await apiKeyRepository.listRawActiveByUser(params.userId);
    let modeLabel = '';

    if (params.engine === 'voxcpm_clone' || params.engine === 'voxcpm_design') {
      const savedVox = keys.find((k) => k.provider === 'voxcpm_tts');
      const savedUrl = savedVox
        ? decryptSecret({
            encryptedKey: savedVox.encryptedKey,
            iv: savedVox.iv,
            authTag: savedVox.authTag
          })
        : '';
      const targetUrl = params.endpointUrlOverride?.trim() || savedUrl;

      if (targetUrl) {
        const urlCheck = validateVoiceServerEndpointUrl(targetUrl);
        if (!urlCheck.ok) {
          throw new Error(urlCheck.reason);
        }
        const model = savedVox?.defaultModel || 'openbmb/VoxCPM2';
        modeLabel =
          params.engine === 'voxcpm_design'
            ? 'VoxCPM2 Voice Design (HTTP)'
            : (params.referenceTranscript ?? '').trim().length > 0
              ? 'VoxCPM2 Ultimate Clone 48kHz (HTTP)'
              : 'VoxCPM2 Controllable Clone (HTTP)';

        for (let i = 0; i < chunks.length; i += 1) {
          const payload = buildVoxCpmSpeechPayload({
            mode: params.engine,
            model,
            text: chunks[i],
            speed,
            referenceAudioBase64: cleanRefBase64,
            referenceTranscript: params.referenceTranscript ?? undefined,
            stylePrompt: params.stylePrompt ?? undefined
          });

          const resp = await fetch(`${urlCheck.normalizedUrl}/v1/audio/speech`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(60000)
          });

          if (!resp.ok) {
            const errText = await resp.text().catch(() => '');
            throw new Error(
              sanitizeSecretFromText(
                `Server VoxCPM2 mengembalikan error HTTP ${resp.status}: ${errText.slice(0, 180)}`,
                targetUrl ? [targetUrl] : []
              )
            );
          }

          const buf = Buffer.from(await resp.arrayBuffer());
          if (buf.length < 128) {
            throw new Error('Server VoxCPM2 mengembalikan berkas audio kosong.');
          }
          const chunkAbs = path.join(tempDirAbs, `chunk_${i}.wav`);
          fs.writeFileSync(chunkAbs, buf);
          chunkFiles.push(chunkAbs);
        }
      } else {
        const ggufBin = env.VOXCPM_GGUF_BIN?.trim() || 'voxcpm2-cli';
        const ggufModelDir = env.VOXCPM_GGUF_MODEL_DIR?.trim() || '';
        const canRunGguf = Boolean(ggufModelDir) && (await checkLocalBinaryAvailable(ggufBin));
        if (!canRunGguf) {
          throw new Error(
            'Server VoxCPM2 belum terhubung. Daftarkan alamat server VoxCPM2 (mis. http://127.0.0.1:8000 atau URL HTTPS Colab T4/VPS) di menu Pengaturan > Kunci API (penyedia VoxCPM2 TTS), atau pasang binary lokal voxcpm2-cli GGUF.'
          );
        }

        modeLabel =
          params.engine === 'voxcpm_design'
            ? 'VoxCPM2 Voice Design (GGUF Lokal)'
            : 'VoxCPM2 Voice Clone (GGUF Lokal)';

        for (let i = 0; i < chunks.length; i += 1) {
          const chunkAbs = path.join(tempDirAbs, `chunk_${i}.wav`);
          await runVoxCpmLocalGgufCli({
            binPath: ggufBin,
            modelDir: ggufModelDir,
            text: chunks[i],
            outWavAbs: chunkAbs,
            referenceWavAbs: cleanRefWavAbs,
            referenceTranscript: params.referenceTranscript ?? undefined,
            stylePrompt: params.stylePrompt ?? undefined,
            cwd: tempDirAbs
          });
          chunkFiles.push(chunkAbs);
        }
      }
    } else {
      // audio8_clone (Audio8-TTS Realistic Air 0.6B zero-shot clone, strict <= 150 char chunks)
      const savedAudio8 = keys.find((k) => k.provider === 'audio8_tts');
      const savedUrl = savedAudio8
        ? decryptSecret({
            encryptedKey: savedAudio8.encryptedKey,
            iv: savedAudio8.iv,
            authTag: savedAudio8.authTag
          })
        : '';
      const targetUrl = params.endpointUrlOverride?.trim() || savedUrl;
      if (!targetUrl) {
        throw new Error(
          'Server Audio8 TTS belum terdaftar di Brankas API. Tambahkan URL server Audio8 Realistic Air 0.6B (mis. http://127.0.0.1:8010 atau URL HTTPS GPU) di menu Pengaturan > Kunci API.'
        );
      }

      const urlCheck = validateVoiceServerEndpointUrl(targetUrl);
      if (!urlCheck.ok) {
        throw new Error(urlCheck.reason);
      }

      const model = savedAudio8?.defaultModel || 'audio8/tts-0.6b';
      modeLabel = 'Audio8 Realistic Air Clone (HTTP)';
      const refDataUri = `data:audio/wav;base64,${cleanRefBase64}`;

      for (let i = 0; i < chunks.length; i += 1) {
        const body: Record<string, unknown> = {
          model,
          input: chunks[i],
          voice: 'clone',
          reference_audio: refDataUri,
          speed,
          response_format: 'wav'
        };
        if ((params.referenceTranscript ?? '').trim()) {
          body.reference_text = params.referenceTranscript!.trim();
        }

        const resp = await fetch(`${urlCheck.normalizedUrl}/v1/audio/speech`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(60000)
        });

        if (!resp.ok) {
          const errText = await resp.text().catch(() => '');
          throw new Error(
            sanitizeSecretFromText(
              `Server Audio8 mengembalikan error HTTP ${resp.status}: ${errText.slice(0, 180)}`,
              targetUrl ? [targetUrl] : []
            )
          );
        }

        const buf = Buffer.from(await resp.arrayBuffer());
        if (buf.length < 128) {
          throw new Error('Server Audio8 mengembalikan berkas audio kosong.');
        }
        const chunkAbs = path.join(tempDirAbs, `chunk_${i}.wav`);
        fs.writeFileSync(chunkAbs, buf);
        chunkFiles.push(chunkAbs);
      }
    }

    // Gabungkan chunk & normalisasi ke 48kHz stereo -14 LUFS PCM WAV
    const ffArgs: string[] = ['-y', '-hide_banner'];
    for (const fileAbs of chunkFiles) {
      ffArgs.push('-i', fileAbs);
    }
    const filterInputs = chunkFiles.map((_, idx) => `[${idx}:a]aformat=sample_rates=48000:channel_layouts=stereo[a${idx}]`);
    const concatRefs = chunkFiles.map((_, idx) => `[a${idx}]`).join('');
    const filterComplex =
      chunkFiles.length > 1
        ? `${filterInputs.join(';')};${concatRefs}concat=n=${chunkFiles.length}:v=0:a=1,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`
        : `[0:a]aformat=sample_rates=48000:channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`;

    ffArgs.push('-filter_complex', filterComplex, '-map', '[aout]', '-c:a', 'pcm_s16le', outAbsPath);
    await runFfmpegSafe(ffArgs, tempDirAbs, 45000);

    const durationSec = (await probeAudioDurationSec(params.outputRelPath)) ?? 2;
    return {
      outputRelPath: params.outputRelPath,
      durationSec,
      chunkCount: chunks.length,
      engineUsed: params.engine,
      modeLabel
    };
  } finally {
    fs.rmSync(tempDirAbs, { recursive: true, force: true });
  }
}
