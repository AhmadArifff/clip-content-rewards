import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { BriefRulebook, EdlDocument, TargetConfig } from '@clip/shared';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories, resolveSafeStoragePath } from '../config/storage.js';
import { planEdlPatchWithPrompt } from '../services/ai/edl-patcher.service.js';
import { renderEdlToMp4 } from '../services/media/edl-renderer.service.js';
import { probeMediaAsset } from '../services/media/media-probe.service.js';
import { renderMusicStoryboardToMp4 } from '../services/media/music-video-renderer.service.js';
import {
  SFX_CATALOG,
  buildSmartSfxCues,
  ensureSfxPresetWavFile
} from '../services/media/sfx-engine.service.js';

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

describe('M25A Smart Transition & Hook SFX Audio Engine ($0 Procedural DSP + Payout/Mute Hard Guards)', () => {
  const app = createApp();
  const agent = request.agent(app);
  const testEmail = `qa-m25a-${Date.now()}@clipstudio.local`;
  let userId = '';
  let tempDirRel = '';
  let tempDirAbs = '';
  let silentVideoRel = '';
  let audioVideoRel = '';
  let songWavRel = '';
  const createdRenderDirs: string[] = [];

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();
    const hash = await bcrypt.hash('Password123!', 10);
    const createdUser = await prisma.user.create({
      data: { name: 'QA M25A SFX Engine', email: testEmail, passwordHash: hash, role: 'admin' }
    });
    userId = createdUser.id;

    const loginRes = await agent.post('/api/auth/login').send({
      email: testEmail,
      password: 'Password123!'
    });
    expect(loginRes.status).toBe(200);

    tempDirRel = `temp/qa_m25a_${Date.now()}`;
    tempDirAbs = resolveSafeStoragePath(tempDirRel);
    fs.mkdirSync(tempDirAbs, { recursive: true });

    silentVideoRel = `${tempDirRel}/silent_broll.mp4`;
    audioVideoRel = `${tempDirRel}/talking_clip.mp4`;
    songWavRel = `${tempDirRel}/song_bed.wav`;

    // 1. Video B-roll tanpa audio (5 detik) untuk membuktikan SFX tetap terdengar saat mode Original, namun < -60 dB saat Mute 0%
    await runFfmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=0x1e293b:s=320x568:r=30:d=5',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-an',
      resolveSafeStoragePath(silentVideoRel)
    ]);

    // 2. Video ber-audio (5 detik) untuk uji EDL multi-segmen + transisi xfade + SFX & Live Audio Lock
    await runFfmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=0x0f172a:s=320x568:r=30:d=5',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=220:sample_rate=48000:duration=5',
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

    // 3. Trek lagu 6 detik untuk uji Music Studio SFX vs Official Sound Mute
    await runFfmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=261:sample_rate=44100:duration=6',
      '-ac',
      '2',
      resolveSafeStoragePath(songWavRel)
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

  it('menyediakan katalog 6 preset SFX, pratinjau WAV 48kHz valid, validasi preset anti-traversal, dan status Doctor', async () => {
    const catRes = await agent.get('/api/sfx/catalog');
    expect(catRes.status).toBe(200);
    expect(catRes.body.data.presets.length).toBeGreaterThanOrEqual(6);
    expect(catRes.body.data.packs.length).toBeGreaterThanOrEqual(4);
    expect(catRes.body.data.engine.engineLabel).toContain('Built-In');

    // Verifikasi seluruh 6 preset WAV tersintesis valid (header RIFF/WAVE) & preview endpoint bekerja
    for (const item of SFX_CATALOG) {
      const wav = ensureSfxPresetWavFile(item.id);
      expect(fs.existsSync(wav.absPath)).toBe(true);
      const buf = fs.readFileSync(wav.absPath);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WAVE');
    }

    const previewRes = await agent.get('/api/sfx/preview/whoosh_transition');
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers['content-type']).toContain('audio/wav');

    const rangePreviewRes = await agent
      .get('/api/sfx/preview/hook_pop')
      .set('Range', 'bytes=0-1023');
    expect(rangePreviewRes.status).toBe(206);
    expect(rangePreviewRes.headers['content-range']).toMatch(/^bytes 0-1023\/\d+$/);

    const badPresetRes = await agent.get('/api/sfx/preview/not_a_real_sfx');
    expect(badPresetRes.status).toBe(400);
    expect(badPresetRes.body.error.code).toBe('INVALID_SFX_PRESET');

    const docRes = await agent.get('/api/system/doctor');
    expect(docRes.status).toBe(200);
    expect(docRes.body.data.sfxEngine.builtinReady).toBe(true);
    expect(docRes.body.data.sfxEngine.builtinPresetCount).toBeGreaterThanOrEqual(6);
  });

  it('menyelaraskan cue SFX dengan rumus t - peak_s, membatasi spam cue, dan menegakkan Hard Guard pada Mute 0% serta Live Audio', async () => {
    // 1. Verifikasi rumus presisi t - peak_s (whoosh peakOffsetSec = 0.28s pada transisi t=3.0s -> mulai 2720 ms)
    const cues = buildSmartSfxCues({
      sfxPack: 'minimal_pro',
      sfxVolume: 0.4,
      totalDurationSec: 12,
      transitionTimesSec: [3.0, 6.2, 7.0, 9.5],
      hookEnabled: true,
      hookStartSec: 0.15
    });
    expect(cues.length).toBeGreaterThanOrEqual(2);
    expect(cues.length).toBeLessThanOrEqual(3);
    const whoosh = cues.find((c) => c.presetId === 'whoosh_transition');
    expect(whoosh).toBeTruthy();
    expect(whoosh!.cueStartMs).toBe(Math.round((3.0 - 0.28) * 1000));

    // 2. Hard Guard: Live Audio & Mute 0% wajib mengembalikan 0 cue
    expect(
      buildSmartSfxCues({
        sfxPack: 'energetic_shorts',
        totalDurationSec: 12,
        transitionTimesSec: [3.0, 6.0],
        blockedByLiveAudioPolicy: true
      })
    ).toEqual([]);
    expect(
      buildSmartSfxCues({
        sfxPack: 'cinematic_build',
        totalDurationSec: 12,
        transitionTimesSec: [3.0, 6.0],
        blockedByMuteAudio: true
      })
    ).toEqual([]);

    // 3. Uji EDL Patcher: aktifkan SFX pada brief normal -> berhasil; pada brief strict_keep_original -> diblokir & warning!
    const baseEdl: EdlDocument = {
      schemaVersion: '1.1',
      aspectRatio: '9:16',
      framingMode: 'center_crop',
      resolution: { width: 1080, height: 1920, fps: 30 },
      segments: [
        { mediaAssetId: 'm1', startSec: 0, endSec: 2.5, zoom: 1, cropX: 'center', transition: 'cut', transitionDurationSec: 0.3, speed: 1, motion: 'none' },
        { mediaAssetId: 'm1', startSec: 2.5, endSec: 5, zoom: 1, cropX: 'center', transition: 'fade', transitionDurationSec: 0.3, speed: 1, motion: 'none' }
      ],
      audio: {
        originalVolume: 1.0,
        muteOriginal: false,
        normalizeLufs: -14,
        intendedPlatformSound: 'none',
        sfxPack: 'off',
        sfxVolume: 0.35,
        sfxCues: []
      },
      hookBanner: { enabled: true, text: 'Watch this', startSec: 0, endSec: 2.5, position: 'top_safe_zone', textCase: 'uppercase', displayStyle: 'banner_box' },
      captions: { enabled: false, style: 'off', fontFamily: 'Segoe UI', safeZonePreset: 'tiktok_9_16', verticalOffsetPct: 68, overrides: [] },
      supportingOverlays: { watermarkAssetId: null, watermarkPosition: 'top_left_safe', watermarkOpacity: 0.85, outroAssetId: null, brandKitId: null },
      complianceOverlays: { ctaText: '', ctaStartSec: 0, disclosureText: '' },
      colorGrade: 'natural',
      cinemaSfx: false
    };

    const targetConfig: TargetConfig = {
      platform: 'tiktok',
      countryCode: 'ID',
      languageStyle: 'Santai',
      ageGroup: '18-24',
      genderFocus: 'all',
      personaNiche: 'Creator',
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
      clipEndingMode: 'complete_story',
      editAssemblyMode: 'cinema_remix',
      colorGrade: 'natural',
      enableCinemaTransitions: true,
      sfxPack: 'off',
      batchCount: 1
    };

    const normalPatch = await planEdlPatchWithPrompt({
      userId,
      currentEdl: baseEdl,
      userPrompt: 'Tambahkan efek suara SFX whoosh dan hook pop di transisi',
      presetCodes: ['add_sfx_whoosh_hook'],
      targetConfig,
      rulebook: null,
      availableSources: [{ id: 'm1', originalFilename: 'clip.mp4', durationSec: 5 }]
    });
    expect(normalPatch.hasEffectiveChange).toBe(true);
    expect(normalPatch.patchedEdl.audio.sfxPack).toBe('minimal_pro');

    const liveRulebook: BriefRulebook = {
      campaignObjective: 'Promote live music',
      contentCategory: 'music_live_performance',
      audioPolicy: 'strict_keep_original',
      visualSourceMode: 'approved_footage_only',
      aiVisualPolicy: 'allowed',
      mandatoryDos: ['Keep live audio 100%'],
      mandatoryDonts: ['No added sound effects'],
      durationRules: { minSec: 8, maxSec: 60, idealSec: 15 },
      requiredHashtags: [],
      requiredMentions: [],
      audioRules: { allowOriginalAudio: true, allowMusicOverlay: false, note: 'Strict live audio' },
      ctaRules: '',
      keyTalkingPoints: [],
      complianceWarnings: []
    };

    const blockedPatch = await planEdlPatchWithPrompt({
      userId,
      currentEdl: baseEdl,
      userPrompt: 'Pasang efek suara SFX riser dan impact boom',
      presetCodes: ['add_sfx_whoosh_hook'],
      targetConfig,
      rulebook: liveRulebook,
      availableSources: [{ id: 'm1', originalFilename: 'clip.mp4', durationSec: 5 }]
    });
    expect(blockedPatch.patchedEdl.audio.sfxPack).toBe('off');
    expect(blockedPatch.hallucinationWarnings.some((w) => /payout|SFX/i.test(w))).toBe(true);
  });

  it('merender FFmpeg nyata dengan SFX (terdengar pada B-roll & Music Studio), tetap < -60 dB saat Mute 0%, dan 0 SFX saat Live Audio Lock', async () => {
    const batchTag = `qa_m25a_${Date.now()}`;
    createdRenderDirs.push(`renders/${batchTag}`);

    const makeBaseEdl = (opts: {
      mediaId: string;
      muteOriginal: boolean;
      originalVolume: number;
      sfxPack: 'off' | 'minimal_pro' | 'cinematic_build';
    }): EdlDocument => ({
      schemaVersion: '1.1',
      aspectRatio: '9:16',
      framingMode: 'center_crop',
      resolution: { width: 1080, height: 1920, fps: 30 },
      segments: [
        { mediaAssetId: opts.mediaId, startSec: 0, endSec: 2.5, zoom: 1, cropX: 'center', transition: 'cut', transitionDurationSec: 0.3, speed: 1, motion: 'none' },
        { mediaAssetId: opts.mediaId, startSec: 2.5, endSec: 5.0, zoom: 1, cropX: 'center', transition: 'fade', transitionDurationSec: 0.3, speed: 1, motion: 'none' }
      ],
      audio: {
        originalVolume: opts.originalVolume,
        muteOriginal: opts.muteOriginal,
        normalizeLufs: -14,
        intendedPlatformSound: opts.muteOriginal ? 'tiktok_trending_overlay' : 'none',
        sfxPack: opts.sfxPack,
        sfxVolume: 0.55,
        sfxCues: []
      },
      hookBanner: { enabled: true, text: 'SFX Test', startSec: 0.1, endSec: 2.0, position: 'top_safe_zone', textCase: 'uppercase', displayStyle: 'banner_box' },
      captions: { enabled: false, style: 'off', fontFamily: 'Segoe UI', safeZonePreset: 'tiktok_9_16', verticalOffsetPct: 68, overrides: [] },
      supportingOverlays: { watermarkAssetId: null, watermarkPosition: 'top_left_safe', watermarkOpacity: 0.85, outroAssetId: null, brandKitId: null },
      complianceOverlays: { ctaText: '', ctaStartSec: 0, disclosureText: '' },
      colorGrade: 'natural',
      cinemaSfx: opts.sfxPack !== 'off'
    });

    // A. Video B-Roll bisu + Original Mode + SFX minimal_pro -> SFX harus nyata terdengar (appliedSfxCueCount >= 2 & meanVolumeDb > -50 dB)
    const brollSfx = await renderEdlToMp4({
      batchId: batchTag,
      clipId: 'clip_broll_sfx',
      versionNumber: 1,
      edl: makeBaseEdl({ mediaId: 'silent1', muteOriginal: false, originalVolume: 1.0, sfxPack: 'minimal_pro' }),
      sources: [{ id: 'silent1', filePath: silentVideoRel, durationSec: 5, hasAudio: false, words: [] }]
    });
    expect(brollSfx.appliedSfxCueCount).toBeGreaterThanOrEqual(2);
    const probeBrollSfx = await probeMediaAsset(brollSfx.outputVideoRelPath, 'raw_video');
    expect(probeBrollSfx.hasAudio).toBe(true);
    expect(probeBrollSfx.audioDiagnostic.meanVolumeDb ?? -91).toBeGreaterThan(-55);

    // B. Video ber-audio + Mute 0% + user kirim sfxPack cinematic_build -> WAJIB 0 SFX & tetap hening < -60 dB!
    const mutedGuard = await renderEdlToMp4({
      batchId: batchTag,
      clipId: 'clip_mute_guard',
      versionNumber: 1,
      edl: makeBaseEdl({ mediaId: 'aud1', muteOriginal: true, originalVolume: 0, sfxPack: 'cinematic_build' }),
      sources: [{ id: 'aud1', filePath: audioVideoRel, durationSec: 5, hasAudio: true, words: [] }]
    });
    expect(mutedGuard.appliedSfxCueCount).toBe(0);
    const probeMuted = await probeMediaAsset(mutedGuard.outputVideoRelPath, 'raw_video');
    expect(probeMuted.audioDiagnostic.meanVolumeDb ?? -91).toBeLessThan(-60);

    // C. Video ber-audio + strictLiveAudioLock = true + sfxPack cinematic_build -> WAJIB 0 SFX (Payout Guard!)
    const liveGuard = await renderEdlToMp4({
      batchId: batchTag,
      clipId: 'clip_live_guard',
      versionNumber: 1,
      edl: makeBaseEdl({ mediaId: 'aud1', muteOriginal: false, originalVolume: 1.0, sfxPack: 'cinematic_build' }),
      sources: [{ id: 'aud1', filePath: audioVideoRel, durationSec: 5, hasAudio: true, words: [] }],
      strictLiveAudioLock: true
    });
    expect(liveGuard.appliedSfxCueCount).toBe(0);

    // D. Music Studio renderer dengan lagu + sfxPack cinematic_build -> diterapkan & lulus FFprobe 1080x1920!
    const musicOutRel = `renders/${batchTag}/music_sfx`;
    const musicRendered = await renderMusicStoryboardToMp4({
      outputDirRel: musicOutRel,
      storyboard: {
        schemaVersion: '1.0',
        engineTier: 'option_a_cpu',
        themeConcept: 'Neon Night Drive',
        genre: 'Synthwave',
        mood: 'Energetic',
        bpm: 120,
        totalDurationSec: 6,
        frame0PosterPrompt: 'Neon night city street',
        generatedMode: 'local_heuristic',
        shots: [
          {
            shotIndex: 1,
            sectionLabel: 'Intro',
            startSec: 0,
            endSec: 3,
            lyricOrTextOverlay: 'night lights',
            visualSubjectPrompt: 'neon city',
            cameraMove: 'push_in',
            cameraLensAndFraming: '35mm medium',
            environmentAndLighting: 'neon rain',
            moodColorPalette: '#0f172a #3b82f6',
            suggestedAssetSource: 'code_canvas'
          },
          {
            shotIndex: 2,
            sectionLabel: 'Chorus Drop',
            startSec: 3,
            endSec: 6,
            lyricOrTextOverlay: 'feel the beat',
            visualSubjectPrompt: 'highway lights',
            cameraMove: 'dolly_in',
            cameraLensAndFraming: '50mm close',
            environmentAndLighting: 'magenta glow',
            moodColorPalette: '#312e81 #ec4899',
            suggestedAssetSource: 'code_canvas'
          }
        ]
      },
      shotAssets: [],
      audioFilePath: songWavRel,
      outputAudioMode: 'keep_song_100',
      audioStartOffsetSec: 0,
      colorGradePreset: 'cinematic_teal_orange',
      transitionStyle: 'fade',
      burnInLyrics: false,
      hookText: 'night lights',
      forceLowercaseOverlay: true,
      sfxPack: 'cinematic_build',
      sfxVolume: 0.35
    });
    expect(musicRendered.appliedSfxCueCount).toBeGreaterThanOrEqual(2);
    const probeMusic = await probeMediaAsset(musicRendered.outputVideoRelPath, 'raw_video');
    expect(probeMusic.width).toBe(1080);
    expect(probeMusic.height).toBe(1920);
    expect(probeMusic.hasAudio).toBe(true);
  }, 120000);
});
