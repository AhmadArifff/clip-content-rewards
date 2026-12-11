import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories, resolveSafeStoragePath } from '../config/storage.js';
import {
  buildVoxCpmSpeechPayload,
  inspectVoiceReferenceAudio,
  validateVoiceServerEndpointUrl
} from '../services/ai/tts-narration.service.js';

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH, args, { shell: false });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', reject);
    proc.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`ffmpeg gagal (${code}): ${stderr.slice(-200)}`))
    );
  });
}

describe('M30A - Affiliate Voice Cloning Vault (VoxCPM2 48kHz & Audio8 Clone)', () => {
  const app = createApp();
  const qaEmail = `qa-m30a-${Date.now()}@clipstudio.local`;
  let authCookie = '';
  let qaUserId = '';
  let idealSampleWav = '';
  let shortLowRateWav = '';
  let mockSpeechWavBuf: Buffer;

  let mockServer: http.Server;
  let mockServerUrl = '';
  const capturedPayloads: Array<{ path: string; body: Record<string, unknown> }> = [];

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const hash = await bcrypt.hash('PasswordKuat123!', 10);
    const user = await prisma.user.create({
      data: { name: 'QA M30A Voice Clone', email: qaEmail, passwordHash: hash, role: 'admin' }
    });
    qaUserId = user.id;

    const loginRes = await request(app).post('/api/auth/login').send({
      email: qaEmail,
      password: 'PasswordKuat123!'
    });
    expect(loginRes.status).toBe(200);
    authCookie = loginRes.headers['set-cookie'][0];

    idealSampleWav = resolveSafeStoragePath(`temp/qa_m30a_ideal_${Date.now()}.wav`);
    shortLowRateWav = resolveSafeStoragePath(`temp/qa_m30a_short_${Date.now()}.wav`);
    const mockOutWav = resolveSafeStoragePath(`temp/qa_m30a_mock_${Date.now()}.wav`);

    await runFfmpeg([
      '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=5',
      '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', idealSampleWav
    ]);
    await runFfmpeg([
      '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=8000:duration=1.2',
      '-ac', '1', '-ar', '8000', '-c:a', 'pcm_s16le', shortLowRateWav
    ]);
    await runFfmpeg([
      '-y', '-f', 'lavfi', '-i', 'sine=frequency=520:sample_rate=48000:duration=1.5',
      '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', mockOutWav
    ]);
    mockSpeechWavBuf = fs.readFileSync(mockOutWav);
    fs.rmSync(mockOutWav, { force: true });

    // Server HTTP OpenAI-compatible lokal untuk menguji VoxCPM2 & Audio8 secara end-to-end tanpa internet
    mockServer = http.createServer((req, res) => {
      if (req.method === 'GET' && (req.url === '/v1/models' || req.url === '/health')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ object: 'list', data: [{ id: 'openbmb/VoxCPM2' }, { id: 'audio8/tts-0.6b' }] }));
        return;
      }
      if (req.method === 'POST' && req.url === '/v1/audio/speech') {
        let raw = '';
        req.on('data', (chunk) => {
          raw += String(chunk);
        });
        req.on('end', () => {
          try {
            capturedPayloads.push({ path: req.url || '', body: JSON.parse(raw) });
          } catch {
            // Abaikan
          }
          res.writeHead(200, { 'Content-Type': 'audio/wav' });
          res.end(mockSpeechWavBuf);
        });
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });

    await new Promise<void>((resolve) => {
      mockServer.listen(0, '127.0.0.1', () => {
        const addr = mockServer.address() as AddressInfo;
        mockServerUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  }, 30000);

  afterAll(async () => {
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
    fs.rmSync(idealSampleWav, { force: true });
    fs.rmSync(shortLowRateWav, { force: true });
    await prisma.user.deleteMany({ where: { id: qaUserId } });
  });

  it('memvalidasi URL server suara (anti-SSRF metadata & plaintext publik) serta aturan mutual-exclusion VoxCPM2', () => {
    expect(validateVoiceServerEndpointUrl('http://127.0.0.1:8000').ok).toBe(true);
    expect(validateVoiceServerEndpointUrl('http://192.168.1.50:8010').ok).toBe(true);
    expect(validateVoiceServerEndpointUrl('https://colab-gpu.trycloudflare.com').ok).toBe(true);

    expect(validateVoiceServerEndpointUrl('http://169.254.169.254/latest').ok).toBe(false);
    expect(validateVoiceServerEndpointUrl('http://0.0.0.0:8000').ok).toBe(false);
    expect(validateVoiceServerEndpointUrl('http://public-gpu.example.com:8000').ok).toBe(false);
    expect(validateVoiceServerEndpointUrl('file:///etc/passwd').ok).toBe(false);

    // Mode 1: Voice Design -> control saja, tanpa reference_audio / prompt_text
    const designPayload = buildVoxCpmSpeechPayload({
      mode: 'voxcpm_design',
      model: 'openbmb/VoxCPM2',
      text: 'Halo semuanya!',
      speed: 1.0,
      stylePrompt: 'Suara pria muda Indonesia ramah'
    });
    expect(designPayload.control).toBe('Suara pria muda Indonesia ramah');
    expect(designPayload.reference_audio).toBeUndefined();
    expect(designPayload.prompt_text).toBeUndefined();

    // Mode 2: Ultimate Cloning (ada transkrip verbatim) -> WAJIB tanpa `control` meski stylePrompt diisi
    const ultimatePayload = buildVoxCpmSpeechPayload({
      mode: 'voxcpm_clone',
      model: 'openbmb/VoxCPM2',
      text: 'Promo hari ini sangat hemat.',
      speed: 1.0,
      referenceAudioBase64: 'UklGRg==',
      referenceTranscript: 'Halo nama saya Arif.',
      stylePrompt: 'Harus diabaikan pada Ultimate Clone'
    });
    expect(ultimatePayload.prompt_text).toBe('Halo nama saya Arif.');
    expect(ultimatePayload.reference_audio).toContain('data:audio/wav;base64,');
    expect(ultimatePayload.control).toBeUndefined();

    // Mode 3: Controllable Cloning (tanpa transkrip) -> boleh `control`, tanpa `prompt_text`
    const controllablePayload = buildVoxCpmSpeechPayload({
      mode: 'voxcpm_clone',
      model: 'openbmb/VoxCPM2',
      text: 'Cek keranjang kuning sekarang.',
      speed: 1.05,
      referenceAudioBase64: 'UklGRg==',
      stylePrompt: 'Antusias dan cepat'
    });
    expect(controllablePayload.control).toBe('Antusias dan cepat');
    expect(controllablePayload.prompt_text).toBeUndefined();
    expect(controllablePayload.reference_audio).toContain('data:audio/wav;base64,');
  });

  it('memeriksa kualitas sampel audio FFprobe secara akurat (durasi & sample rate)', async () => {
    const good = await inspectVoiceReferenceAudio(idealSampleWav);
    expect(good.durationSec).toBeGreaterThanOrEqual(4.8);
    expect(good.sampleRateHz).toBe(48000);
    expect(good.isIdealDuration).toBe(true);
    expect(good.isCleanSampleRate).toBe(true);

    const weak = await inspectVoiceReferenceAudio(shortLowRateWav);
    expect(weak.durationSec).toBeLessThan(3);
    expect(weak.sampleRateHz).toBe(8000);
    expect(weak.isIdealDuration).toBe(false);
    expect(weak.isCleanSampleRate).toBe(false);
  });

  it('menjalankan alur penuh Vault Kloning Suara: Auth 401, Guard Tanpa Sampel, Ping API Key, VoxCPM2 Ultimate Clone, Audio8 Chunked Clone & HTTP 206 Preview', async () => {
    // 1. Auth guard 401
    const unauthStatus = await request(app).get('/api/affiliate/ugc-talents/voice-clone-status');
    expect(unauthStatus.status).toBe(401);

    // 2. Daftarkan server voxcpm_tts & audio8_tts ke Brankas API + uji koneksi
    const voxKeyRes = await request(app)
      .post('/api/api-keys')
      .set('Cookie', authCookie)
      .send({
        provider: 'voxcpm_tts',
        role: 'tts',
        label: 'VoxCPM2 Mock Lokal',
        apiKey: mockServerUrl,
        defaultModel: 'openbmb/VoxCPM2'
      });
    expect(voxKeyRes.status).toBe(201);
    const voxKeyId = voxKeyRes.body.data.id as string;

    const pingRes = await request(app)
      .post(`/api/api-keys/${voxKeyId}/test`)
      .set('Cookie', authCookie);
    expect(pingRes.status).toBe(200);
    expect(pingRes.body.data.ping.ok).toBe(true);

    const audio8KeyRes = await request(app)
      .post('/api/api-keys')
      .set('Cookie', authCookie)
      .send({
        provider: 'audio8_tts',
        role: 'tts',
        label: 'Audio8 Mock Lokal',
        apiKey: mockServerUrl,
        defaultModel: 'audio8/tts-0.6b'
      });
    expect(audio8KeyRes.status).toBe(201);

    // 3. Cek runtime status
    const statusRes = await request(app)
      .get('/api/affiliate/ugc-talents/voice-clone-status')
      .set('Cookie', authCookie);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.voxcpmServerConfigured).toBe(true);
    expect(statusRes.body.data.audio8ServerConfigured).toBe(true);

    // 4. Buat Talent UGC dengan consentConfirmed = true
    const createRes = await request(app)
      .post('/api/affiliate/ugc-talents')
      .set('Cookie', authCookie)
      .send({
        name: 'Arif Voice Clone QA',
        personaStyle: 'friendly_reviewer',
        poseFramingPreset: 'half_body_demo',
        lightingPreset: 'natural_window',
        voiceProvider: 'voxcpm_clone',
        voiceStylePrompt: 'Santai dan antusias',
        consentConfirmed: true
      });
    expect(createRes.status).toBe(201);
    const talentId = createRes.body.data.id as string;
    expect(createRes.body.data.voiceCloneReady).toBe(false);

    // 5. Coba preview voxcpm_clone tanpa sampel suara -> wajib ditolak 400 VOICE_SAMPLE_REQUIRED
    const noSampleRes = await request(app)
      .post(`/api/affiliate/ugc-talents/${talentId}/preview-voice-clone`)
      .set('Cookie', authCookie)
      .send({
        engine: 'voxcpm_clone',
        text: 'Halo ini tes sebelum unggah sampel suara.'
      });
    expect(noSampleRes.status).toBe(400);
    expect(noSampleRes.body.error.code).toBe('VOICE_SAMPLE_REQUIRED');

    // 6. Unggah sampel suara 5 detik 48kHz + simpan transkrip verbatim
    const uploadRes = await request(app)
      .post(`/api/affiliate/ugc-talents/${talentId}/assets`)
      .set('Cookie', authCookie)
      .field('slot', 'voice_sample')
      .attach('file', idealSampleWav);
    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.data.voiceCloneReady).toBe(true);

    const patchRes = await request(app)
      .patch(`/api/affiliate/ugc-talents/${talentId}`)
      .set('Cookie', authCookie)
      .send({
        voiceSampleTranscript: 'Halo teman-teman, kali ini aku mau kasih rekomendasi jujur banget.'
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.voiceSampleTranscript).toContain('rekomendasi jujur');

    // 7. Generate pratinjau VoxCPM2 Ultimate Clone & verifikasi mutual exclusion
    capturedPayloads.length = 0;
    const voxPreviewRes = await request(app)
      .post(`/api/affiliate/ugc-talents/${talentId}/preview-voice-clone`)
      .set('Cookie', authCookie)
      .send({
        engine: 'voxcpm_clone',
        text: 'Jujur produk ini bikin kerjaan konten jauh lebih cepat!'
      });
    expect(voxPreviewRes.status).toBe(200);
    expect(voxPreviewRes.body.data.modeLabel).toContain('Ultimate Clone');
    expect(voxPreviewRes.body.data.durationSec).toBeGreaterThan(0.5);
    expect(capturedPayloads.length).toBe(1);
    expect(capturedPayloads[0].body.prompt_text).toBe(
      'Halo teman-teman, kali ini aku mau kasih rekomendasi jujur banget.'
    );
    expect(capturedPayloads[0].body.control).toBeUndefined();

    // 8. Verifikasi stream HTTP 206 Partial Content pada hasil WAV
    const streamRes = await request(app)
      .get(`/api/affiliate/ugc-talents/${talentId}/voice-preview`)
      .set('Cookie', authCookie)
      .set('Range', 'bytes=0-43')
      .buffer(true);
    expect(streamRes.status).toBe(206);
    expect(streamRes.headers['content-type']).toContain('audio/wav');
    expect(Buffer.from(streamRes.body).subarray(0, 4).toString('ascii')).toBe('RIFF');

    // 9. Generate pratinjau Audio8 Clone dengan teks > 180 karakter -> pastikan terpecah chunk <= 150 karakter
    capturedPayloads.length = 0;
    const longScript =
      'Jujur aku kaget banget pas pertama kali coba produk ini di rumah. Bahannya kokoh, harganya lagi promo gede hari ini, dan pengirimannya super cepat. Buruan cek keranjang kuning kiri bawah sebelum stok promo habis!';
    const audio8PreviewRes = await request(app)
      .post(`/api/affiliate/ugc-talents/${talentId}/preview-voice-clone`)
      .set('Cookie', authCookie)
      .send({
        engine: 'audio8_clone',
        text: longScript,
        speed: 1.1
      });
    expect(audio8PreviewRes.status).toBe(200);
    expect(audio8PreviewRes.body.data.chunkCount).toBeGreaterThanOrEqual(2);
    expect(capturedPayloads.length).toBeGreaterThanOrEqual(2);
    for (const p of capturedPayloads) {
      expect(String(p.body.input ?? '').length).toBeLessThanOrEqual(150);
      expect(p.body.reference_text).toContain('rekomendasi jujur');
    }

    // 10. Hapus sampel suara -> membersihkan transkrip & file preview
    const delSampleRes = await request(app)
      .delete(`/api/affiliate/ugc-talents/${talentId}/assets/voice_sample`)
      .set('Cookie', authCookie);
    expect(delSampleRes.status).toBe(200);
    expect(delSampleRes.body.data.voiceCloneReady).toBe(false);
    expect(delSampleRes.body.data.voiceSampleTranscript).toBe('');

    const missingPreview = await request(app)
      .get(`/api/affiliate/ugc-talents/${talentId}/voice-preview`)
      .set('Cookie', authCookie);
    expect(missingPreview.status).toBe(404);
  }, 30000);
});
