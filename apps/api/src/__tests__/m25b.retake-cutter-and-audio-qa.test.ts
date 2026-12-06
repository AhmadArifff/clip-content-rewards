import { spawn } from 'node:child_process';
import fs from 'node:fs';
import type { BriefRulebook, EdlDocument, TargetConfig, WordTimestamp } from '@clip/shared';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories, resolveSafeStoragePath } from '../config/storage.js';
import { buildHeuristicMultiVariantEdls } from '../services/ai/edl-director.service.js';
import { measureAudioMixQa } from '../services/media/audio-qa-meter.service.js';
import { renderEdlToMp4 } from '../services/media/edl-renderer.service.js';
import {
  scanTranscriptForRetakes,
  splitSegmentsExcludingCuts
} from '../services/media/retake-detector.service.js';

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH, args, { shell: false, windowsHide: true });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg gagal (${code}): ${stderr.slice(-300)}`));
    });
  });
}

describe('M25B Talking-Head Retake Cutter (Review-Gated), BS.1770 Audio Mix QA & Remember Me Auth', () => {
  const app = createApp();
  const agent = request.agent(app);
  const testEmail = `qa-m25b-${Date.now()}@clipstudio.local`;
  let userId = '';
  let tempDirRel = '';
  let tempDirAbs = '';
  let audioVideoRel = '';
  const createdRenderDirs: string[] = [];

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();
    const hash = await bcrypt.hash('Password123!', 10);
    const createdUser = await prisma.user.create({
      data: { name: 'QA M25B Retake & QA', email: testEmail, passwordHash: hash, role: 'admin' }
    });
    userId = createdUser.id;

    tempDirRel = `temp/qa_m25b_${Date.now()}`;
    tempDirAbs = resolveSafeStoragePath(tempDirRel);
    fs.mkdirSync(tempDirAbs, { recursive: true });
    audioVideoRel = `${tempDirRel}/talk_sample.mp4`;

    await runFfmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=0x0f172a:s=320x568:r=30:d=6',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=280:sample_rate=48000:duration=6',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-shortest',
      resolveSafeStoragePath(audioVideoRel)
    ]);
  }, 60000);

  afterAll(async () => {
    for (const rel of createdRenderDirs) {
      try {
        const abs = resolveSafeStoragePath(rel);
        if (fs.existsSync(abs)) fs.rmSync(abs, { recursive: true, force: true });
      } catch {
        // Abaikan error pembersihan direktori uji
      }
    }
    if (tempDirAbs && fs.existsSync(tempDirAbs)) {
      fs.rmSync(tempDirAbs, { recursive: true, force: true });
    }
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  it('menerbitkan cookie 30 hari saat login dengan rememberMe=true dan 1 hari saat rememberMe=false', async () => {
    const res30 = await agent.post('/api/auth/login').send({
      email: testEmail,
      password: 'Password123!',
      rememberMe: true
    });
    expect(res30.status).toBe(200);
    expect(res30.body.data.rememberMe).toBe(true);
    const cookie30 = String(res30.headers['set-cookie']?.[0] ?? '');
    expect(cookie30).toContain('Max-Age=2592000');

    const res1 = await agent.post('/api/auth/login').send({
      email: testEmail,
      password: 'Password123!',
      rememberMe: false
    });
    expect(res1.status).toBe(200);
    expect(res1.body.data.rememberMe).toBe(false);
    const cookie1 = String(res1.headers['set-cookie']?.[0] ?? '');
    expect(cookie1).toContain('Max-Age=86400');

    // Login kembali dengan rememberMe=true untuk uji endpoint berikutnya
    await agent.post('/api/auth/login').send({
      email: testEmail,
      password: 'Password123!',
      rememberMe: true
    });
  });

  it('mendeteksi gagap, salah mulai, & retake secara review-gated, melindungi kata penekanan, serta memecah segmen (bypass Live Audio)', async () => {
    const words: WordTimestamp[] = [
      // Kalimat normal + kata penekanan ("sangat sangat") -> harus confidence low & recommended=false
      { word: 'Ini', startSec: 0.2, endSec: 0.45 },
      { word: 'sangat', startSec: 0.5, endSec: 0.85 },
      { word: 'sangat', startSec: 0.9, endSec: 1.25 },
      { word: 'penting', startSec: 1.3, endSec: 1.75 },
      // Gagap langsung ("untuk untuk") -> high confidence & recommended=true
      { word: 'untuk', startSec: 2.0, endSec: 2.3 },
      { word: 'untuk', startSec: 2.35, endSec: 2.65 },
      { word: 'kreator', startSec: 2.7, endSec: 3.1 },
      // Retake frasa 4 kata yang diulang bersih -> high/medium confidence & recommended=true
      { word: 'jadi', startSec: 4.0, endSec: 4.3 },
      { word: 'cara', startSec: 4.35, endSec: 4.65 },
      { word: 'paling', startSec: 4.7, endSec: 5.0 },
      { word: 'cepat', startSec: 5.05, endSec: 5.35 },
      { word: 'ehh', startSec: 5.5, endSec: 5.8 },
      { word: 'jadi', startSec: 6.2, endSec: 6.5 },
      { word: 'cara', startSec: 6.55, endSec: 6.85 },
      { word: 'paling', startSec: 6.9, endSec: 7.2 },
      { word: 'cepat', startSec: 7.25, endSec: 7.6 },
      { word: 'adalah', startSec: 7.65, endSec: 8.1 }
    ];

    const audit = scanTranscriptForRetakes(words);
    expect(audit.totalWordsScanned).toBe(words.length);
    expect(audit.approvedCutIds).toEqual([]); // Review-Gated: default belum ada yang disetujui otomatis!

    const emphatic = audit.candidates.find((c) => /sangat/i.test(c.removesText));
    expect(emphatic).toBeTruthy();
    expect(emphatic!.confidence).toBe('low');
    expect(emphatic!.recommended).toBe(false);

    const stutter = audit.candidates.find((c) => c.type === 'stutter' && /untuk/i.test(c.removesText));
    expect(stutter).toBeTruthy();
    expect(stutter!.recommended).toBe(true);

    const retake = audit.candidates.find((c) => c.type === 'retake' && /jadi cara/i.test(c.removesText));
    expect(retake).toBeTruthy();
    expect(retake!.recommended).toBe(true);

    // Uji pemecahan segmen melewati rentang retake yang disetujui
    const rawSegs: EdlDocument['segments'] = [
      {
        mediaAssetId: 'm_talk',
        startSec: 0,
        endSec: 9.0,
        zoom: 1,
        cropX: 'center',
        transition: 'cut',
        transitionDurationSec: 0.3,
        speed: 1,
        motion: 'none'
      }
    ];
    const cutMap = new Map([['m_talk', [{ startSec: retake!.startSec, endSec: retake!.endSec }]]]);
    const split = splitSegmentsExcludingCuts(rawSegs, cutMap);
    expect(split.length).toBe(2);
    expect(split[0].endSec).toBeLessThanOrEqual(retake!.startSec + 0.05);
    expect(split[1].startSec).toBeGreaterThanOrEqual(retake!.endSec - 0.05);

    // Uji bypass mutlak di EDL Director saat brief strict_keep_original (Live Audio)
    const targetConfig: TargetConfig = {
      platform: 'tiktok',
      countryCode: 'ID',
      languageStyle: 'Santai',
      ageGroup: '18-24',
      genderFocus: 'all',
      personaNiche: 'Musik',
      controversyLevel: 'safe_edu',
      hookType: 'curiosity_gap',
      emotionalTrigger: 'Penasaran',
      primaryKpi: 'watch_time',
      editingStyle: 'fast_cut_retention',
      framingMode: 'center_crop',
      captionStyle: 'off',
      captionOverlapMode: 'auto_skip_embedded',
      initialAudioMode: 'original_normalized',
      batchDiversityMode: 'distinct_moments',
      clipEndingMode: 'full_source',
      editAssemblyMode: 'single_source_clips',
      colorGrade: 'natural',
      enableCinemaTransitions: false,
      sfxPack: 'off',
      batchCount: 1
    };

    const liveRulebook: BriefRulebook = {
      campaignObjective: 'Live acoustic session',
      contentCategory: 'music_live_performance',
      audioPolicy: 'strict_keep_original',
      visualSourceMode: 'approved_footage_only',
      aiVisualPolicy: 'allowed',
      mandatoryDos: ['Keep live audio 100%'],
      mandatoryDonts: [],
      durationRules: { minSec: 8, maxSec: 60, idealSec: 15 },
      requiredHashtags: [],
      requiredMentions: [],
      audioRules: { allowOriginalAudio: true, allowMusicOverlay: false, note: 'Strict live' },
      ctaRules: '',
      keyTalkingPoints: [],
      complianceWarnings: []
    };

    const normalDrafts = buildHeuristicMultiVariantEdls({
      mediaAssetId: 'm_talk',
      mediaDurationSec: 9.0,
      rawVideos: [
        {
          id: 'm_talk',
          durationSec: 9.0,
          transcript: null,
          silences: [],
          approvedRetakeCuts: [{ startSec: retake!.startSec, endSec: retake!.endSec }]
        }
      ],
      rulebook: null,
      targetConfig,
      silences: []
    });
    expect(normalDrafts[0].edl.segments.length).toBe(2);

    const liveDrafts = buildHeuristicMultiVariantEdls({
      mediaAssetId: 'm_talk',
      mediaDurationSec: 9.0,
      rawVideos: [
        {
          id: 'm_talk',
          durationSec: 9.0,
          transcript: null,
          silences: [],
          approvedRetakeCuts: [{ startSec: retake!.startSec, endSec: retake!.endSec }]
        }
      ],
      rulebook: liveRulebook,
      targetConfig,
      silences: []
    });
    expect(liveDrafts[0].edl.segments.length).toBe(1);

    // Uji API endpoints /scan-retakes & /retake-cuts dengan validasi 400 bila belum ditranskrip
    const campRes = await agent.post('/api/campaigns').send({
      title: 'Campaign Uji Retake M25B',
      brandOwner: 'QA',
      platformTargets: ['tiktok']
    });
    expect(campRes.status).toBe(201);
    const campId = campRes.body.data.id as string;

    const mediaRow = await prisma.mediaAsset.create({
      data: {
        campaignId: campId,
        assetType: 'raw_video',
        originalFilename: 'talk_sample.mp4',
        filePath: audioVideoRel,
        mimeType: 'video/mp4',
        fileSizeBytes: 50000,
        durationSec: 9.0,
        width: 320,
        height: 568,
        fps: 30,
        hasAudio: true,
        status: 'ready'
      }
    });

    const noTrRes = await agent.post(`/api/media/${mediaRow.id}/scan-retakes`);
    expect(noTrRes.status).toBe(400);
    expect(noTrRes.body.error.code).toBe('TRANSCRIPT_REQUIRED');

    await prisma.mediaAsset.update({
      where: { id: mediaRow.id },
      data: {
        transcriptJson: JSON.stringify({
          mode: 'stt_word_level',
          fullText: words.map((w) => w.word).join(' '),
          chunksProcessed: 1,
          words
        })
      }
    });

    const scanRes = await agent.post(`/api/media/${mediaRow.id}/scan-retakes`);
    expect(scanRes.status).toBe(200);
    expect(scanRes.body.data.retakeAudit.candidates.length).toBeGreaterThanOrEqual(2);

    const firstId = scanRes.body.data.retakeAudit.candidates[0].id as string;
    const saveRes = await agent.patch(`/api/media/${mediaRow.id}/retake-cuts`).send({
      approvedCutIds: [firstId, 'non_existent_id']
    });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.approvedCount).toBe(1);
    expect(saveRes.body.data.retakeAudit.approvedCutIds).toEqual([firstId]);
  });

  it('mengukur Audio Mix QA BS.1770 (LUFS, True Peak dBTP, LRA) secara nyata pada render Normal (-14 LUFS) & Mute 0% (< -60 LUFS)', async () => {
    const batchTag = `qa_m25b_${Date.now()}`;
    createdRenderDirs.push(`renders/${batchTag}`);

    const makeEdl = (muteOriginal: boolean): EdlDocument => ({
      schemaVersion: '1.1',
      aspectRatio: '9:16',
      framingMode: 'center_crop',
      resolution: { width: 1080, height: 1920, fps: 30 },
      segments: [
        { mediaAssetId: 'v1', startSec: 0, endSec: 4.5, zoom: 1, cropX: 'center', transition: 'cut', transitionDurationSec: 0.3, speed: 1, motion: 'none' }
      ],
      audio: {
        originalVolume: muteOriginal ? 0 : 1.0,
        muteOriginal,
        normalizeLufs: -14,
        intendedPlatformSound: muteOriginal ? 'tiktok_trending_overlay' : 'none',
        sfxPack: 'off',
        sfxVolume: 0.35,
        sfxCues: []
      },
      hookBanner: { enabled: false, text: '', startSec: 0, endSec: 0, position: 'top_safe_zone', textCase: 'uppercase', displayStyle: 'banner_box' },
      captions: { enabled: false, style: 'off', fontFamily: 'Segoe UI', safeZonePreset: 'tiktok_9_16', verticalOffsetPct: 68, overrides: [] },
      supportingOverlays: { watermarkAssetId: null, watermarkPosition: 'top_left_safe', watermarkOpacity: 0.85, outroAssetId: null, brandKitId: null },
      complianceOverlays: { ctaText: '', ctaStartSec: 0, disclosureText: '' },
      colorGrade: 'natural',
      cinemaSfx: false
    });

    const normRes = await renderEdlToMp4({
      batchId: batchTag,
      clipId: 'clip_norm_qa',
      versionNumber: 1,
      edl: makeEdl(false),
      sources: [{ id: 'v1', filePath: audioVideoRel, durationSec: 6, hasAudio: true, words: [] }]
    });
    expect(normRes.audioMixQa.integratedLufs).not.toBeNull();
    expect(normRes.audioMixQa.integratedLufs!).toBeGreaterThan(-20);
    expect(normRes.audioMixQa.integratedLufs!).toBeLessThan(-9);
    expect(['optimal', 'acceptable']).toContain(normRes.audioMixQa.verdict);

    const muteRes = await renderEdlToMp4({
      batchId: batchTag,
      clipId: 'clip_mute_qa',
      versionNumber: 1,
      edl: makeEdl(true),
      sources: [{ id: 'v1', filePath: audioVideoRel, durationSec: 6, hasAudio: true, words: [] }]
    });
    expect(muteRes.audioMixQa.verdict).toBe('mute_verified');

    const directQa = await measureAudioMixQa(muteRes.outputVideoRelPath, { expectMuted: true });
    expect(directQa.verdict).toBe('mute_verified');
  }, 90000);
});
