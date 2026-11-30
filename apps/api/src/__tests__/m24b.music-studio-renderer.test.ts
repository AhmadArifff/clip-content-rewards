import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories, resolveSafeStoragePath } from '../config/storage.js';
import { probeMediaAsset } from '../services/media/media-probe.service.js';

function runFfmpegSyncHelper(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH, args, { shell: false, windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg helper gagal (${code}): ${stderr.slice(-240)}`));
    });
  });
}

async function pollRenderUntilDone(
  agent: ReturnType<typeof request.agent>,
  projectId: string,
  maxWaitMs = 90000
): Promise<{
  status: string;
  progressPct: number;
  stageLabel: string;
  errorMessage: string | null;
  clipId: string | null;
  outputVideoPath: string | null;
  coverImagePath: string | null;
}> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const res = await agent.get(`/api/music-studio/projects/${projectId}/render-status`);
    expect(res.status).toBe(200);
    const st = res.body.data;
    if (st.status === 'completed' || st.status === 'failed') {
      return st;
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error('Timeout menunggu render music studio selesai.');
}

describe('M24B Local CPU Cinematic Renderer (Opsi A1/A2), Still-to-Film 2.5D (Opsi B) & Clip Pipeline', () => {
  const app = createApp();
  const agent = request.agent(app);
  const testEmail = `qa-m24b-${Date.now()}@clipstudio.local`;
  let userId = '';
  let tempDirAbs = '';
  let beatWavAbs = '';
  let landscapeJpgAbs = '';
  let brollMp4Abs = '';

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();
    const hash = await bcrypt.hash('Password123!', 10);
    const createdUser = await prisma.user.create({
      data: { name: 'QA M24B Renderer', email: testEmail, passwordHash: hash, role: 'admin' }
    });
    userId = createdUser.id;

    const loginRes = await agent.post('/api/auth/login').send({
      email: testEmail,
      password: 'Password123!'
    });
    expect(loginRes.status).toBe(200);

    tempDirAbs = resolveSafeStoragePath(`temp/qa_m24b_${Date.now()}`);
    fs.mkdirSync(tempDirAbs, { recursive: true });
    beatWavAbs = path.join(tempDirAbs, 'beat.wav');
    landscapeJpgAbs = path.join(tempDirAbs, 'landscape_photo.jpg');
    brollMp4Abs = path.join(tempDirAbs, 'broll_short.mp4');

    // 1. Audio ritmis 10 detik 120 BPM
    await runFfmpegSyncHelper([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'aevalsrc=0.45*sin(2*PI*220*t)*sin(2*PI*1*t)*sin(2*PI*1*t):s=16000:d=10',
      '-ac',
      '1',
      beatWavAbs
    ]);

    // 2. Gambar foto landscape 1280x720 untuk uji crop 9:16 + kamera 2.5D Opsi B
    await runFfmpegSyncHelper([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=1280x720:rate=1',
      '-frames:v',
      '1',
      landscapeJpgAbs
    ]);

    // 3. Video B-Roll singkat 2.5 detik 640x360 untuk uji looping & beat-sync Opsi A2
    await runFfmpegSyncHelper([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'smptebars=size=640x360:rate=30:duration=2.5',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      brollMp4Abs
    ]);
  }, 60000);

  afterAll(async () => {
    if (tempDirAbs && fs.existsSync(tempDirAbs)) {
      fs.rmSync(tempDirAbs, { recursive: true, force: true });
    }
    if (userId) {
      // Hapus folder render & proyek test agar storage tetap bersih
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

  it('merender MP4 1080x1920 hybrid (Opsi B 2.5D + Opsi A2 B-Roll + Opsi A1 Canvas) dengan Audio 100%, HTTP 206 & menyatu ke Clip Campaign', async () => {
    const campRes = await agent.post('/api/campaigns').send({
      title: 'Campaign M24B Music Seeding',
      brandOwner: 'Indie Label',
      platformTargets: ['tiktok', 'instagram_reels']
    });
    expect(campRes.status).toBe(201);
    const campaignId = campRes.body.data.id as string;

    await agent
      .post(`/api/campaigns/${campaignId}/brief/upload`)
      .field(
        'pastedText',
        'SONG SEEDING BRIEF: Use this sound on TikTok and Instagram Reels. Free visuals! Length: 8 seconds minimum. Hashtags: #midnighthorizon #indiepop'
      );

    const projRes = await agent.post('/api/music-studio/projects').send({
      title: 'MV Hybrid Midnight Horizon',
      campaignId,
      songTitle: 'Midnight Horizon',
      artistName: 'Luna Echo',
      genre: 'Dream Pop',
      mood: 'Nostalgic Night',
      outputAudioMode: 'keep_song_100',
      lyricsText: 'walking under neon sky\nhearing echoes pass us by\nholding onto golden light\nchasing shadows in the night'
    });
    expect(projRes.status).toBe(201);
    const projectId = projRes.body.data.id as string;

    // Upload audio 10 detik
    const audioRes = await agent
      .post(`/api/music-studio/projects/${projectId}/audio`)
      .attach('audio', beatWavAbs);
    expect(audioRes.status).toBe(200);

    // Generate storyboard 4 shot (durasi 9 detik agar super cepat di test)
    const sbRes = await agent.post(`/api/music-studio/projects/${projectId}/generate-storyboard`).send({
      targetDurationSec: 9,
      shotCount: 4,
      preferredStyle: 'cinematic_mood'
    });
    expect(sbRes.status).toBe(200);

    // Uji tolak aset gambar rusak 400
    const badAsset = await agent
      .post(`/api/music-studio/projects/${projectId}/assets`)
      .attach('asset', Buffer.from('NOT_A_VALID_JPG_FILE'), 'rusak.jpg');
    expect(badAsset.status).toBe(400);
    expect(badAsset.body.error.code).toBe('INVALID_VISUAL_ASSET');

    // Upload foto landscape untuk Shot #1 (Opsi B Still-to-Film 2.5D)
    const imgUp = await agent
      .post(`/api/music-studio/projects/${projectId}/assets`)
      .field('assignedShotIndex', '1')
      .attach('asset', landscapeJpgAbs);
    expect(imgUp.status).toBe(201);
    const imgAssetId = imgUp.body.data.shotAssets[0].id as string;
    expect(imgUp.body.data.shotAssets[0].assignedShotIndex).toBe(1);

    // Upload B-Roll untuk Shot #2 (Opsi A2 Beat-Sync), Shot #3 & #4 dibiarkan kosong -> Opsi A1 Canvas!
    const vidUp = await agent
      .post(`/api/music-studio/projects/${projectId}/assets`)
      .field('assignedShotIndex', '2')
      .attach('asset', brollMp4Abs);
    expect(vidUp.status).toBe(201);
    expect(vidUp.body.data.shotAssets).toHaveLength(2);

    // Cek serve thumbnail aset
    const assetFileRes = await agent.get(`/api/music-studio/projects/${projectId}/assets/${imgAssetId}/file`);
    expect(assetFileRes.status).toBe(200);

    // Mulai render!
    const startRes = await agent.post(`/api/music-studio/projects/${projectId}/render`).send({
      audioStartOffsetSec: 0,
      colorGradePreset: 'cinematic_teal_orange',
      transitionStyle: 'fade',
      burnInLyrics: true,
      saveToCampaignClip: true,
      targetPlatform: 'instagram_reels',
      targetCountry: 'US'
    });
    expect(startRes.status).toBe(202);

    const finalState = await pollRenderUntilDone(agent, projectId, 120000);
    expect(finalState.errorMessage).toBeNull();
    expect(finalState.status).toBe('completed');
    expect(finalState.clipId).toBeTruthy();
    expect(finalState.outputVideoPath).toBeTruthy();

    // Verifikasi fisik FFprobe pada MP4 nyata
    const probed = await probeMediaAsset(finalState.outputVideoPath!);
    expect(probed.width).toBe(1080);
    expect(probed.height).toBe(1920);
    expect(probed.durationSec).toBeGreaterThanOrEqual(7.0);
    expect(probed.hasAudio).toBe(true);
    expect(probed.audioDiagnostic?.meanVolumeDb ?? -99).toBeGreaterThan(-45);

    // Verifikasi HTTP 206 Range Streaming & Cover Asli
    const rangeRes = await agent
      .get(`/api/music-studio/projects/${projectId}/preview-video`)
      .set('Range', 'bytes=0-1023');
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers['content-range']).toMatch(/^bytes 0-1023\//);

    const coverRes = await agent.get(`/api/music-studio/projects/${projectId}/preview-cover`);
    expect(coverRes.status).toBe(200);
    expect(coverRes.headers['content-type']).toContain('image/jpeg');
    expect(Number(coverRes.headers['content-length'])).toBeGreaterThan(1000);

    // Verifikasi Clip & ClipVersion otomatis masuk ke ekosistem Campaign (Skor Viral, Playbook, Originality Shield)
    const clipRes = await agent.get(`/api/clips/${finalState.clipId}`);
    expect(clipRes.status).toBe(200);
    const activeVer = clipRes.body.data.versions[0];
    expect(activeVer.viralScoreTotal).toBeGreaterThanOrEqual(50);
    expect(activeVer.uploadPlaybook.hashtags.mandatory).toContain('#midnighthorizon');
    expect(activeVer.originalityAudit.metadataStripped).toBe(true);

    // Self-Audit Edge Case: Hapus file fisik foto aset secara manual + beri audioStartOffsetSec berlebih (500s > 10s audio)
    // Sistem WAJIB fallback aman ke Canvas & clamp offset tanpa error!
    const imgRel = imgUp.body.data.shotAssets[0].filePath as string;
    fs.rmSync(resolveSafeStoragePath(imgRel), { force: true });
    const safeOffsetRender = await agent.post(`/api/music-studio/projects/${projectId}/render`).send({
      audioStartOffsetSec: 500,
      colorGradePreset: 'warm_holiday_film',
      transitionStyle: 'dissolve',
      burnInLyrics: false,
      saveToCampaignClip: false,
      targetPlatform: 'tiktok',
      targetCountry: 'ID'
    });
    expect(safeOffsetRender.status).toBe(202);
    const edgeFinal = await pollRenderUntilDone(agent, projectId, 120000);
    expect(edgeFinal.errorMessage).toBeNull();
    expect(edgeFinal.status).toBe('completed');
    const edgeProbed = await probeMediaAsset(edgeFinal.outputVideoPath!);
    expect(edgeProbed.width).toBe(1080);
    expect(edgeProbed.height).toBe(1920);
    expect(edgeProbed.durationSec).toBeGreaterThanOrEqual(7.0);
  }, 180000);

  it('merender proyek mandiri Mode Official Sound (Mute 0% < -60dB) murni Opsi A1 Canvas bebas emoji tofu & masuk Studio Musik Mandiri', async () => {
    const projRes = await agent.post('/api/music-studio/projects').send({
      title: 'Canvas Mandiri Official Sound',
      audioSourceMode: 'official_sound_manual',
      outputAudioMode: 'mute_for_official_sound',
      bpm: 120,
      officialSoundUrl: 'https://www.tiktok.com/music/test-official-999',
      lyricsText: 'malam hujan tenang 😭\nlampu kota berkilau ✨\ndetik ini terasa nyata'
    });
    expect(projRes.status).toBe(201);
    const projectId = projRes.body.data.id as string;

    const sbRes = await agent.post(`/api/music-studio/projects/${projectId}/generate-storyboard`).send({
      targetDurationSec: 8,
      shotCount: 3,
      preferredStyle: 'urban_night_neon'
    });
    expect(sbRes.status).toBe(200);

    // Render murni Opsi A1 Canvas tanpa 1 pun aset visual maupun file audio
    const startRes = await agent.post(`/api/music-studio/projects/${projectId}/render`).send({
      audioStartOffsetSec: 0,
      colorGradePreset: 'moody_cinema',
      transitionStyle: 'cut',
      burnInLyrics: true,
      saveToCampaignClip: true,
      targetPlatform: 'tiktok',
      targetCountry: 'ID'
    });
    expect(startRes.status).toBe(202);

    const finalState = await pollRenderUntilDone(agent, projectId, 120000);
    expect(finalState.errorMessage).toBeNull();
    expect(finalState.status).toBe('completed');
    expect(finalState.clipId).toBeTruthy();

    // Verifikasi fisik FFprobe: 1080x1920 & Mute 0% sejati (< -60 dB)
    const probed = await probeMediaAsset(finalState.outputVideoPath!);
    expect(probed.width).toBe(1080);
    expect(probed.height).toBe(1920);
    expect(probed.hasAudio).toBe(true);
    expect(probed.audioDiagnostic?.meanVolumeDb ?? 0).toBeLessThan(-60);

    // Verifikasi subtitles.ass bebas emoji warna tofu
    const assRel = finalState.outputVideoPath!.replace(/video\.mp4$/, 'subtitles.ass');
    const assContent = fs.readFileSync(resolveSafeStoragePath(assRel), 'utf8');
    expect(/\p{Extended_Pictographic}/u.test(assContent)).toBe(false);

    // Verifikasi proyek mandiri otomatis masuk ke campaign wadah "Studio Musik Mandiri"
    const clipRow = await prisma.clip.findUnique({
      where: { id: finalState.clipId! },
      include: { batch: { include: { campaign: true } } }
    });
    expect(clipRow?.batch.campaign.title).toBe('Studio Musik Mandiri');
  }, 150000);
});
