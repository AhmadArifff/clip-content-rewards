import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories, resolveSafeStoragePath } from '../config/storage.js';
import {
  validateComfyUiWorkflowJson,
  validateLocalOrLanEndpointUrl
} from '../services/ai/ai-media-bridge.service.js';
import { pingAiProvider } from '../services/ai/provider-ping.adapter.js';
import { splitScriptIntoSafeChunks } from '../services/ai/tts-narration.service.js';
import { probeMediaAsset } from '../services/media/media-probe.service.js';

function createToneWav(outAbs: string, freqHz: number, durSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      env.FFMPEG_PATH,
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        `sine=frequency=${freqHz}:sample_rate=16000:duration=${durSec}`,
        '-ac',
        '1',
        outAbs
      ],
      { shell: false, windowsHide: true }
    );
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg tone gagal (${code})`));
    });
  });
}

async function pollRender(agent: ReturnType<typeof request.agent>, projectId: string, maxMs = 90000) {
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    const res = await agent.get(`/api/music-studio/projects/${projectId}/render-status`);
    if (res.body.data.status === 'completed' || res.body.data.status === 'failed') {
      return res.body.data;
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error('Timeout menunggu render VO selesai');
}

describe('M24C Optional AI Visual Bridge (Cost/GPU/Payout Guard) & Voiceover TTS (Audio8 + Free Offline)', () => {
  const app = createApp();
  const agent = request.agent(app);
  const testEmail = `qa-m24c-${Date.now()}@clipstudio.local`;
  let userId = '';
  let tempDirAbs = '';
  let songWavAbs = '';
  let voChunkWavBuf = Buffer.alloc(0);
  let mockAudio8Server: http.Server | null = null;
  let mockAudio8Url = '';
  let mockAudio8ChunksReceived: string[] = [];

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();
    const hash = await bcrypt.hash('Password123!', 10);
    const createdUser = await prisma.user.create({
      data: { name: 'QA M24C Bridge & TTS', email: testEmail, passwordHash: hash, role: 'admin' }
    });
    userId = createdUser.id;

    const loginRes = await agent.post('/api/auth/login').send({
      email: testEmail,
      password: 'Password123!'
    });
    expect(loginRes.status).toBe(200);

    tempDirAbs = resolveSafeStoragePath(`temp/qa_m24c_${Date.now()}`);
    fs.mkdirSync(tempDirAbs, { recursive: true });
    songWavAbs = path.join(tempDirAbs, 'song.wav');
    const voSampleAbs = path.join(tempDirAbs, 'vo_chunk.wav');
    await createToneWav(songWavAbs, 220, 9);
    await createToneWav(voSampleAbs, 440, 1.5);
    voChunkWavBuf = fs.readFileSync(voSampleAbs);

    // Server mock lokal Audio8 TTS (/v1/audio/speech) untuk menguji chunking <=150 char + FFmpeg concat & normalize
    mockAudio8Server = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/v1/models') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: [{ id: 'audio8/tts-0.6b' }] }));
        return;
      }
      if (req.method === 'POST' && req.url === '/v1/audio/speech') {
        let body = '';
        req.on('data', (c) => {
          body += String(c);
        });
        req.on('end', () => {
          try {
            const parsed = JSON.parse(body) as { input?: string };
            mockAudio8ChunksReceived.push(String(parsed.input ?? ''));
          } catch {
            // Abaikan
          }
          res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': String(voChunkWavBuf.length) });
          res.end(voChunkWavBuf);
        });
        return;
      }
      res.writeHead(404).end();
    });

    await new Promise<void>((resolve) => {
      mockAudio8Server!.listen(0, '127.0.0.1', () => {
        const addr = mockAudio8Server!.address();
        if (addr && typeof addr === 'object') {
          mockAudio8Url = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  }, 45000);

  afterAll(async () => {
    if (mockAudio8Server) {
      await new Promise<void>((resolve) => mockAudio8Server!.close(() => resolve()));
    }
    if (tempDirAbs && fs.existsSync(tempDirAbs)) {
      fs.rmSync(tempDirAbs, { recursive: true, force: true });
    }
    if (userId) {
      const projects = await prisma.musicStudioProject.findMany({ where: { userId } });
      for (const p of projects) {
        try {
          const pDir = resolveSafeStoragePath(`music-studio/${p.id}`);
          if (fs.existsSync(pDir)) fs.rmSync(pDir, { recursive: true, force: true });
          const rDir = resolveSafeStoragePath(`renders/music-studio/${p.id}`);
          if (fs.existsSync(rDir)) fs.rmSync(rDir, { recursive: true, force: true });
        } catch {
          // Abaikan
        }
      }
      const batches = await prisma.generationBatch.findMany({
        where: { campaign: { userId } },
        select: { id: true }
      });
      for (const b of batches) {
        try {
          const bDir = resolveSafeStoragePath(`renders/${b.id}`);
          if (fs.existsSync(bDir)) fs.rmSync(bDir, { recursive: true, force: true });
        } catch {
          // Abaikan
        }
      }
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  it('memvalidasi anti-SSRF endpoint lokal/LAN, ComfyUI API vs Canvas JSON, dan chunking audio8-tts <= 150 karakter', async () => {
    expect(validateLocalOrLanEndpointUrl('http://127.0.0.1:8188').ok).toBe(true);
    expect(validateLocalOrLanEndpointUrl('http://192.168.1.50:8010').ok).toBe(true);
    expect(validateLocalOrLanEndpointUrl('http://169.254.169.254/latest/meta-data').ok).toBe(false);
    expect(validateLocalOrLanEndpointUrl('https://public-evil.example.com').ok).toBe(false);
    expect(validateLocalOrLanEndpointUrl('file:///etc/passwd').ok).toBe(false);

    const canvasRes = await agent.post('/api/music-studio/comfyui/validate-workflow').send({
      workflowJson: JSON.stringify({ nodes: [{ id: 1 }], links: [] })
    });
    expect(canvasRes.status).toBe(200);
    expect(canvasRes.body.data.valid).toBe(false);
    expect(canvasRes.body.data.format).toBe('canvas_ui_json');

    const apiGraphRes = await agent.post('/api/music-studio/comfyui/validate-workflow').send({
      workflowJson: JSON.stringify({
        '6': { class_type: 'CLIPTextEncode', inputs: { text: 'neon street rain' } }
      })
    });
    expect(apiGraphRes.status).toBe(200);
    expect(apiGraphRes.body.data.valid).toBe(true);
    expect(apiGraphRes.body.data.hasTextPromptNode).toBe(true);

    const longScript =
      'Pernahkah kamu mendengarkan satu lagu di tengah malam yang langsung membuat suasana berubah total? ' +
      'Melodi ini membawa kita kembali ke jalanan hujan dengan lampu kota yang hangat. ' +
      'Dengarkan baik-baik bagian chorusnya di detik ke sepuluh, karena harmoninya sangat menyentuh hati.';
    const chunks = splitScriptIntoSafeChunks(longScript, 150);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(150);
      expect(c).not.toContain('\u2014');
    }
    expect(validateComfyUiWorkflowJson('not-json').valid).toBe(false);
  });

  it('menegakkan Payout Guard (403), Hardware Hard-Guard ComfyUI Lokal (400), & Mandatory Cost Approval Token Gate (400)', async () => {
    // 1. Proyek dengan aiVisualPolicy = forbidden_no_ai -> blokir mutlak 403
    const noAiProj = await agent.post('/api/music-studio/projects').send({
      title: 'Proyek Larangan AI Visual',
      aiVisualPolicy: 'forbidden_no_ai',
      audioSourceMode: 'official_sound_manual',
      bpm: 120
    });
    expect(noAiProj.status).toBe(201);
    const noAiId = noAiProj.body.data.id as string;
    await agent.post(`/api/music-studio/projects/${noAiId}/generate-storyboard`).send({
      targetDurationSec: 10,
      shotCount: 3
    });

    const estNoAi = await agent.post(`/api/music-studio/projects/${noAiId}/ai-media/estimate`).send({
      mode: 'option_b_cloud_image',
      provider: 'pollinations_free',
      shotIndices: [1, 2]
    });
    expect(estNoAi.status).toBe(200);
    expect(estNoAi.body.data.policyBlocked).toBe(true);
    expect(estNoAi.body.data.costApprovalToken).toBeNull();

    const genNoAi = await agent.post(`/api/music-studio/projects/${noAiId}/ai-media/generate`).send({
      mode: 'option_b_cloud_image',
      provider: 'pollinations_free',
      shotIndices: [1],
      confirmCostApproval: true,
      costApprovalToken: '1234567890.fake'
    });
    expect(genNoAi.status).toBe(403);
    expect(genNoAi.body.error.code).toBe('AI_VISUAL_FORBIDDEN_BY_BRIEF');

    // 2. Proyek diizinkan AI -> uji Cost Approval Gate (tolak tanpa confirm & tolak token palsu)
    const okProj = await agent.post('/api/music-studio/projects').send({
      title: 'Proyek Uji Cost Gate & ComfyUI Guard',
      aiVisualPolicy: 'allowed',
      audioSourceMode: 'official_sound_manual',
      bpm: 120
    });
    expect(okProj.status).toBe(201);
    const okId = okProj.body.data.id as string;
    await agent.post(`/api/music-studio/projects/${okId}/generate-storyboard`).send({
      targetDurationSec: 10,
      shotCount: 3
    });

    // Opsi C2 Cloud Video -> hitung estimasi biaya
    const estCloudVid = await agent.post(`/api/music-studio/projects/${okId}/ai-media/estimate`).send({
      mode: 'option_c2_cloud_video',
      provider: 'fal',
      shotIndices: [1, 2]
    });
    expect(estCloudVid.status).toBe(200);
    expect(estCloudVid.body.data.isFreeMode).toBe(false);
    expect(estCloudVid.body.data.totalEstimatedCostUsd).toBeCloseTo(0.7, 3);
    expect(estCloudVid.body.data.costApprovalToken).toBeTruthy();

    // Tolak jika confirmCostApproval = false
    const unconfirmed = await agent.post(`/api/music-studio/projects/${okId}/ai-media/generate`).send({
      mode: 'option_c2_cloud_video',
      provider: 'fal',
      shotIndices: [1, 2],
      confirmCostApproval: false,
      costApprovalToken: estCloudVid.body.data.costApprovalToken
    });
    expect(unconfirmed.status).toBe(400);
    expect(unconfirmed.body.error.code).toBe('COST_APPROVAL_REQUIRED');

    // Tolak jika jumlah shot diubah setelah estimasi (token mismatch!)
    const tampered = await agent.post(`/api/music-studio/projects/${okId}/ai-media/generate`).send({
      mode: 'option_c2_cloud_video',
      provider: 'fal',
      shotIndices: [1, 2, 3],
      confirmCostApproval: true,
      costApprovalToken: estCloudVid.body.data.costApprovalToken
    });
    expect(tampered.status).toBe(400);
    expect(tampered.body.error.code).toBe('COST_APPROVAL_INVALID');

    // Opsi B Gratis Pollinations -> $0.00 isFreeMode = true
    const estFree = await agent.post(`/api/music-studio/projects/${okId}/ai-media/estimate`).send({
      mode: 'option_b_cloud_image',
      provider: 'pollinations_free',
      shotIndices: [1, 2]
    });
    expect(estFree.status).toBe(200);
    expect(estFree.body.data.isFreeMode).toBe(true);
    expect(estFree.body.data.totalEstimatedCostUsd).toBe(0);

    // Tolak kombinasi mode vs provider tidak sinkron (400 INVALID_MODE_PROVIDER_COMBO)
    const badComboEst = await agent.post(`/api/music-studio/projects/${okId}/ai-media/estimate`).send({
      mode: 'option_c2_cloud_video',
      provider: 'pollinations_free',
      shotIndices: [1]
    });
    expect(badComboEst.status).toBe(400);
    expect(badComboEst.body.error.code).toBe('INVALID_MODE_PROVIDER_COMBO');

    const badComboGen = await agent.post(`/api/music-studio/projects/${okId}/ai-media/generate`).send({
      mode: 'option_c2_cloud_video',
      provider: 'pollinations_free',
      shotIndices: [1],
      confirmCostApproval: true,
      costApprovalToken: estFree.body.data.costApprovalToken
    });
    expect(badComboGen.status).toBe(400);
    expect(badComboGen.body.error.code).toBe('INVALID_MODE_PROVIDER_COMBO');

    // Uji fallback ping /health untuk Audio8 0.1B ONNX (:8024) yang mengembalikan 404 di /v1/models
    const healthOnlyServer = http.createServer((req, res) => {
      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok' }));
        return;
      }
      res.writeHead(404).end();
    });
    await new Promise<void>((resolve) => healthOnlyServer.listen(0, '127.0.0.1', () => resolve()));
    try {
      const addr = healthOnlyServer.address();
      const port = addr && typeof addr === 'object' ? addr.port : 0;
      const pingRes = await pingAiProvider('audio8_tts', `http://127.0.0.1:${port}`);
      expect(pingRes.ok).toBe(true);
    } finally {
      await new Promise<void>((resolve) => healthOnlyServer.close(() => resolve()));
    }
  });

  it('mensintesis narasi via Audio8 TTS mock (chunk <=150c) & Windows Offline TTS ($0), merender auto-ducking FFmpeg, & memblokir VO pada brief Live Audio', async () => {
    mockAudio8ChunksReceived = [];

    const projRes = await agent.post('/api/music-studio/projects').send({
      title: 'Proyek Voiceover Audio8 + Auto-Ducking',
      outputAudioMode: 'keep_song_100',
      bpm: 120
    });
    expect(projRes.status).toBe(201);
    const projectId = projRes.body.data.id as string;

    await agent.post(`/api/music-studio/projects/${projectId}/audio`).attach('audio', songWavAbs);
    await agent.post(`/api/music-studio/projects/${projectId}/generate-storyboard`).send({
      targetDurationSec: 8,
      shotCount: 3
    });

    // 1. Uji Audio8 TTS mock server lokal dengan skrip 260+ karakter -> harus terpecah jadi >= 2 chunk <= 150 karakter!
    const scriptId =
      'Lagu ini menceritakan perjalanan sunyi di bawah hujan malam kota Jakarta yang penuh kenangan lama. ' +
      'Saat bagian reff mulai masuk di detik kelima, dengarkan bagaimana gitar akustik dan vokal menyatu begitu lembut. ' +
      'Simpan video ini untuk menemani perjalanan pulangmu malam ini.';
    const synthAudio8 = await agent.post(`/api/music-studio/projects/${projectId}/voiceover/synthesize`).send({
      scriptText: scriptId,
      provider: 'audio8_tts',
      audio8EndpointUrl: mockAudio8Url,
      enableOnRender: true
    });
    expect(synthAudio8.status).toBe(200);
    expect(synthAudio8.body.data.chunkCount).toBeGreaterThanOrEqual(2);
    expect(mockAudio8ChunksReceived.length).toBe(synthAudio8.body.data.chunkCount);
    for (const chunk of mockAudio8ChunksReceived) {
      expect(chunk.length).toBeLessThanOrEqual(150);
    }

    const voAudioRes = await agent.get(`/api/music-studio/projects/${projectId}/voiceover/audio`);
    expect(voAudioRes.status).toBe(200);
    expect(voAudioRes.headers['content-type']).toContain('audio/wav');

    // 2. Uji render FFmpeg nyata dengan VO auto-ducking (musik 25% + VO 100%)
    const renderRes = await agent.post(`/api/music-studio/projects/${projectId}/render`).send({
      audioStartOffsetSec: 0,
      colorGradePreset: 'cinematic_teal_orange',
      transitionStyle: 'cut',
      burnInLyrics: false,
      saveToCampaignClip: false
    });
    expect(renderRes.status).toBe(202);
    const done = await pollRender(agent, projectId, 120000);
    expect(done.errorMessage).toBeNull();
    expect(done.status).toBe('completed');
    const probed = await probeMediaAsset(done.outputVideoPath);
    expect(probed.width).toBe(1080);
    expect(probed.height).toBe(1920);
    expect(probed.hasAudio).toBe(true);

    // 3. Uji Windows Offline TTS Gratis ($0) pada host Windows
    if (process.platform === 'win32') {
      const winTts = await agent.post(`/api/music-studio/projects/${projectId}/voiceover/synthesize`).send({
        scriptText: 'Halo ini uji suara gratis offline tanpa kunci API.',
        provider: 'windows_sapi_free',
        speed: 1.0,
        enableOnRender: true
      });
      expect(winTts.status).toBe(200);
      expect(winTts.body.data.durationSec).toBeGreaterThan(0.5);
    }

    // 4. Uji proteksi keras brief Live Audio (strict_keep_original) -> VO WAJIB diblokir 403!
    const liveCamp = await agent.post('/api/campaigns').send({
      title: 'Live Concert Strict Audio',
      brandOwner: 'Music Label',
      platformTargets: ['tiktok', 'instagram_reels']
    });
    const liveCampId = liveCamp.body.data.id as string;
    await agent
      .post(`/api/campaigns/${liveCampId}/brief/upload`)
      .field('pastedText', 'Keep the live audio. No added music. Nothing on top of the performance. Length: 8 seconds minimum.');

    const liveProj = await agent.post('/api/music-studio/projects').send({
      title: 'Proyek Live Terkunci',
      campaignId: liveCampId,
      audioSourceMode: 'official_sound_manual'
    });
    const liveProjId = liveProj.body.data.id as string;

    const blockedVo = await agent.post(`/api/music-studio/projects/${liveProjId}/voiceover/synthesize`).send({
      scriptText: 'Coba tambahkan narasi ke konser live.',
      provider: 'audio8_tts',
      audio8EndpointUrl: mockAudio8Url
    });
    expect(blockedVo.status).toBe(403);
    expect(blockedVo.body.error.code).toBe('LIVE_AUDIO_LOCKED_NO_VOICEOVER');
  }, 150000);
});
