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
import { evaluateDeviceFeasibilityDeterministic } from '../services/ai/feasibility-advisor.service.js';
import {
  detectBriefAiVisualPolicy,
  detectBriefVisualSourceMode
} from '../services/ai/brief-capability-guard.service.js';

const SOUND_ONLY_MUSIC_BRIEF = `THE CLIP SHIP - SONG SEEDING BRIEF
Track: Midnight Horizon (Official Sound)
Instructions: Use this sound on TikTok, Instagram Reels, or YouTube Shorts.
Visuals: Free visuals! Create any cinematic edit, aesthetic mood video, or lyric visual matching the song lyrics and vibe.
Length: 10 seconds minimum.
Hashtags: #midnighthorizon #indiepop #musicdiscovery`;

const SOUND_ONLY_NO_AI_BRIEF = `MUSIC SEEDING BRIEF - ORGANIC VISUALS ONLY
Use the official sound from our campaign link. Visual bebas sesuai lirik lagu.
STRICT RULE: No AI visuals and no AI generated videos allowed. Use real clips, typography, or organic animations.
Hashtags: #organicmusic #indie`;

const APPROVED_FOOTAGE_LIVE_BRIEF = `THE CLIP SHIP - LIVE PERFORMANCE BRIEF
Clip the live performance of Mumford & Sons and Chris Stapleton from the approved folder.
Footage: Approved folder only https://www.dropbox.com/scl/fo/example
Sound: Keep the live audio. No added music.
Length: 8 seconds minimum.
YOU WON'T GET PAID IF: You use AI generated covers.`;

function createSyntheticBeatWav(outputAbsPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // 10 detik audio ritmis 120 BPM (sin^2(2*PI*t) memiliki 2 puncak per detik = 120 BPM, bebas koma filtergraph)
    const proc = spawn(
      env.FFMPEG_PATH,
      [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'aevalsrc=0.45*sin(2*PI*220*t)*sin(2*PI*1*t)*sin(2*PI*1*t):s=16000:d=10',
        '-ac',
        '1',
        outputAbsPath
      ],
      { shell: false, windowsHide: true }
    );
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg gagal membuat wav sintetis (${code})`));
    });
  });
}

describe('M24A Semantic Music Video Studio, Device Feasibility Advisor & Sound-Only Guard', () => {
  const app = createApp();
  const agent = request.agent(app);
  const testEmail = `qa-m24a-${Date.now()}@clipstudio.local`;
  let userId = '';
  let soundOnlyCampaignId = '';
  let tempWavAbs = '';

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();
    const hash = await bcrypt.hash('Password123!', 10);
    const createdUser = await prisma.user.create({
      data: { name: 'QA M24A Music Studio', email: testEmail, passwordHash: hash, role: 'admin' }
    });
    userId = createdUser.id;

    const loginRes = await agent.post('/api/auth/login').send({
      email: testEmail,
      password: 'Password123!'
    });
    expect(loginRes.status).toBe(200);

    tempWavAbs = resolveSafeStoragePath(`temp/qa_m24a_beat_${Date.now()}.wav`);
    fs.mkdirSync(path.dirname(tempWavAbs), { recursive: true });
    await createSyntheticBeatWav(tempWavAbs);
  });

  afterAll(async () => {
    if (tempWavAbs && fs.existsSync(tempWavAbs)) {
      fs.rmSync(tempWavAbs, { force: true });
    }
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  it('membedakan brief Sound-Only Visual Bebas, Larangan AI Visual, dan Approved Footage Resmi tanpa salah deteksi', () => {
    expect(detectBriefVisualSourceMode(SOUND_ONLY_MUSIC_BRIEF)).toBe('sound_only_free_visual');
    expect(detectBriefAiVisualPolicy(SOUND_ONLY_MUSIC_BRIEF)).toBe('allowed');

    expect(detectBriefVisualSourceMode(SOUND_ONLY_NO_AI_BRIEF)).toBe('sound_only_free_visual');
    expect(detectBriefAiVisualPolicy(SOUND_ONLY_NO_AI_BRIEF)).toBe('forbidden_no_ai');

    // Brief Mumford & Sons Live CMA wajib tetap approved_footage_only!
    expect(detectBriefVisualSourceMode(APPROVED_FOOTAGE_LIVE_BRIEF)).toBe('approved_footage_only');
    expect(detectBriefAiVisualPolicy(APPROVED_FOOTAGE_LIVE_BRIEF)).toBe('forbidden_no_ai');
  });

  it('mengevaluasi kelayakan 5 dimensi secara deterministik untuk laptop 8GB non-CUDA, PC RTX 12GB, dan brief No-AI', () => {
    const laptopProfile = {
      platform: 'win32',
      arch: 'x64',
      cpuModel: 'AMD Ryzen 3 7320U',
      cpuLogicalCores: 8,
      ramTotalGB: 7.28,
      ramFreeGB: 1.4,
      gpuName: 'AMD Radeon(TM) Graphics',
      gpuVramMB: 512,
      isCudaCapable: false,
      diskFreeGB: 268,
      ffmpegAvailable: true,
      ffmpegHardwareEncoders: ['libx264', 'h264_amf'],
      comfyUiReachable: false,
      comfyUiEndpoint: 'http://127.0.0.1:8188',
      probedAt: new Date().toISOString()
    };

    const laptopReport = evaluateDeviceFeasibilityDeterministic(laptopProfile, 'allowed');
    expect(laptopReport.options).toHaveLength(4);
    expect(laptopReport.options.find((o) => o.optionKey === 'option_a_cpu')?.verdict).toBe('recommended');
    expect(laptopReport.options.find((o) => o.optionKey === 'option_b_still2film')?.verdict).toBe('recommended');
    expect(laptopReport.options.find((o) => o.optionKey === 'option_c1_local_gpu')?.verdict).toBe(
      'not_recommended_cloud_only'
    );
    expect(laptopReport.options.find((o) => o.optionKey === 'option_c2_cloud_video')?.verdict).toBe(
      'possible_with_caution'
    );

    const noAiReport = evaluateDeviceFeasibilityDeterministic(laptopProfile, 'forbidden_no_ai');
    expect(noAiReport.recommendedDefaultOption).toBe('option_a_cpu');
    expect(noAiReport.options.find((o) => o.optionKey === 'option_c2_cloud_video')?.blockedByBriefPolicy).toBe(true);
    expect(noAiReport.options.find((o) => o.optionKey === 'option_b_still2film')?.blockedByBriefPolicy).toBe(true);

    const rtxProfile = {
      ...laptopProfile,
      ramTotalGB: 32,
      ramFreeGB: 20,
      gpuName: 'NVIDIA GeForce RTX 4070',
      gpuVramMB: 12288,
      isCudaCapable: true,
      comfyUiReachable: true
    };
    const rtxReport = evaluateDeviceFeasibilityDeterministic(rtxProfile, 'allowed');
    expect(rtxReport.options.find((o) => o.optionKey === 'option_c1_local_gpu')?.verdict).toBe('recommended');
  });

  it('mendeteksi sound_only_free_visual pada upload brief Campaign dan mengembalikan device readiness nyata lewat API', async () => {
    const campRes = await agent.post('/api/campaigns').send({
      title: 'Campaign Song Seeding Midnight Horizon',
      brandOwner: 'Indie Records',
      platformTargets: ['tiktok', 'instagram_reels', 'youtube_shorts']
    });
    expect(campRes.status).toBe(201);
    soundOnlyCampaignId = campRes.body.data.id;

    const briefRes = await agent
      .post(`/api/campaigns/${soundOnlyCampaignId}/brief/upload`)
      .field('pastedText', SOUND_ONLY_MUSIC_BRIEF);
    expect(briefRes.status).toBe(200);
    expect(briefRes.body.data.rulebook.visualSourceMode).toBe('sound_only_free_visual');
    expect(briefRes.body.data.capabilityAudit.visualSourceMode).toBe('sound_only_free_visual');

    const deviceRes = await agent.get(`/api/music-studio/device-readiness?campaignId=${soundOnlyCampaignId}`);
    expect(deviceRes.status).toBe(200);
    expect(deviceRes.body.data.hardware.cpuLogicalCores).toBeGreaterThanOrEqual(1);
    expect(deviceRes.body.data.hardware.ramTotalGB).toBeGreaterThan(0);
    expect(deviceRes.body.data.options).toHaveLength(4);
  });

  it('menjalankan alur penuh /music-studio: buat proyek, upload WAV, FFmpeg Beat Grid, Storyboard Shot-Director, Linter IG, Manual BPM & Hapus', async () => {
    const createRes = await agent.post('/api/music-studio/projects').send({
      title: 'MV Sinematik Midnight Horizon',
      campaignId: soundOnlyCampaignId,
      songTitle: 'Midnight Horizon',
      artistName: 'Luna Echo',
      genre: 'Dream Pop',
      mood: 'Nostalgic Night Drive',
      lyricsText: 'walking through the neon rain\ncalling out your quiet name\nturning up the midnight sky\nwatching all the stars collide'
    });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.data.id as string;

    // 1. Upload audio sintetis 10 detik -> FFmpeg Beat Grid lokal
    const uploadRes = await agent
      .post(`/api/music-studio/projects/${projectId}/audio`)
      .attach('audio', tempWavAbs);
    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.data.audioDurationSec).toBeGreaterThanOrEqual(9.5);
    expect(uploadRes.body.data.beatGrid.sourceMethod).toBe('ffmpeg_pcm_onset');
    expect(uploadRes.body.data.beatGrid.bpm).toBeGreaterThanOrEqual(60);
    expect(uploadRes.body.data.beatGrid.sections.length).toBeGreaterThanOrEqual(3);

    // 2. Generate Storyboard Shot-Director + Hook/Caption Kit
    const sbRes = await agent.post(`/api/music-studio/projects/${projectId}/generate-storyboard`).send({
      targetDurationSec: 10,
      shotCount: 4,
      preferredStyle: 'urban_night_neon',
      visualThemeHint: 'berjalan sendiri di jalanan hujan lampu neon'
    });
    expect(sbRes.status).toBe(200);
    expect(sbRes.body.data.status).toBe('storyboard_ready');
    expect(sbRes.body.data.storyboard.shots).toHaveLength(4);
    expect(sbRes.body.data.storyboard.shots[0].isFrameZeroPoster).toBe(true);
    expect(sbRes.body.data.hookCaptionKit.hookScore).toBeGreaterThanOrEqual(25);
    expect(sbRes.body.data.hookCaptionKit.captionFoldPreview125.length).toBeLessThanOrEqual(125);
    expect(sbRes.body.data.hookCaptionKit.hashtags).toContain('#midnighthorizon');

    // 3. Simpan suntingan caption dengan em-dash -> harus dibersihkan & dilint otomatis
    const editedStoryboard = sbRes.body.data.storyboard;
    const editedHookKit = {
      ...sbRes.body.data.hookCaptionKit,
      captionFull: 'bagian lirik ini \u2014 benar-benar bikin merinding saat malam hujan.'
    };
    const saveRes = await agent.patch(`/api/music-studio/projects/${projectId}/storyboard`).send({
      storyboard: editedStoryboard,
      hookCaptionKit: editedHookKit
    });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.hookCaptionKit.captionFull).not.toContain('\u2014');
    expect(saveRes.body.data.hookCaptionKit.antiSlopWarnings.length).toBeGreaterThanOrEqual(1);

    // 4. Uji Mode Official Sound Manual (tanpa file audio)
    const manualCreate = await agent.post('/api/music-studio/projects').send({
      title: 'Official Sound Manual Mode',
      audioSourceMode: 'official_sound_manual',
      outputAudioMode: 'mute_for_official_sound',
      bpm: 128,
      officialSoundUrl: 'https://www.tiktok.com/music/sample-123'
    });
    expect(manualCreate.status).toBe(201);
    const manualId = manualCreate.body.data.id as string;

    const manualAnalyze = await agent.post(`/api/music-studio/projects/${manualId}/analyze-audio`).send({
      bpm: 128,
      durationSec: 16
    });
    expect(manualAnalyze.status).toBe(200);
    expect(manualAnalyze.body.data.project.beatGrid.sourceMethod).toBe('manual_bpm');
    expect(manualAnalyze.body.data.project.beatGrid.bpm).toBe(128);

    // 5. Uji self-audit edge-case: tolak file audio rusak (.mp3 palsu) dengan 400 tanpa meninggalkan file yatim
    const corruptUpload = await agent
      .post(`/api/music-studio/projects/${manualId}/audio`)
      .attach('audio', Buffer.from('BUKAN_AUDIO_MP3_VALID_12345'), 'rusak.mp3');
    expect(corruptUpload.status).toBe(400);
    expect(corruptUpload.body.error.code).toBe('INVALID_AUDIO_FILE');

    // 6. Uji self-audit edge-case: 8 shot pada klip singkat 10 detik @ 60 BPM tidak boleh melewati batas durasi 10s
    await agent.patch(`/api/music-studio/projects/${manualId}`).send({ bpm: 60 });
    await agent.post(`/api/music-studio/projects/${manualId}/analyze-audio`).send({
      bpm: 60,
      durationSec: 10
    });
    const tightSb = await agent.post(`/api/music-studio/projects/${manualId}/generate-storyboard`).send({
      targetDurationSec: 10,
      shotCount: 8,
      preferredStyle: 'lyric_kinetic_minimal'
    });
    expect(tightSb.status).toBe(200);
    const tightShots = tightSb.body.data.storyboard.shots;
    expect(tightShots).toHaveLength(8);
    expect(tightShots[tightShots.length - 1].endSec).toBeLessThanOrEqual(10.01);

    // 7. Uji self-audit edge-case: strictest-wins aiVisualPolicy (campaign allowed + project forbidden_no_ai -> tetap forbidden_no_ai)
    const strictDevRes = await agent.get(
      `/api/music-studio/device-readiness?campaignId=${soundOnlyCampaignId}&aiVisualPolicy=forbidden_no_ai`
    );
    expect(strictDevRes.status).toBe(200);
    expect(strictDevRes.body.data.aiVisualPolicy).toBe('forbidden_no_ai');
    expect(
      strictDevRes.body.data.options.find((o: { optionKey: string }) => o.optionKey === 'option_c2_cloud_video')
        ?.blockedByBriefPolicy
    ).toBe(true);

    // 8. Hapus proyek + pastikan folder storage bersih
    const delRes = await agent.delete(`/api/music-studio/projects/${projectId}`);
    expect(delRes.status).toBe(200);
    const projectDirAbs = resolveSafeStoragePath(`music-studio/${projectId}`);
    expect(fs.existsSync(projectDirAbs)).toBe(false);
  });
});
