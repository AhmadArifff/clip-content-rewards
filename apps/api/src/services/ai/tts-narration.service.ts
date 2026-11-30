import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { SynthesizeMusicTtsInput } from '@clip/shared';
import { env } from '../../config/env.js';
import { resolveSafeStoragePath } from '../../config/storage.js';
import { apiKeyRepository } from '../../repositories/api-key.repository.js';
import { decryptSecret, sanitizeSecretFromText } from '../../utils/crypto.js';
import { probeAudioDurationSec } from '../music-semantic-analyzer.service.js';
import { validateLocalOrLanEndpointUrl } from './ai-media-bridge.service.js';

const AUDIO8_MAX_CHUNK_CHARS = 150;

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
