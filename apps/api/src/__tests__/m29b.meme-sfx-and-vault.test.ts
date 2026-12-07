import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import {
  BriefRulebookSchema,
  EdlSchema,
  type SfxPresetId,
  type TargetConfig
} from '@clip/shared';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import { buildHeuristicMultiVariantEdls } from '../services/ai/edl-director.service.js';
import { renderEdlToMp4 } from '../services/media/edl-renderer.service.js';
import { probeMediaAsset } from '../services/media/media-probe.service.js';
import {
  SFX_CATALOG,
  SFX_PACK_DEFINITIONS,
  buildSmartSfxCues,
  ensureSfxPresetWavFile
} from '../services/media/sfx-engine.service.js';

const app = createApp();
const TEST_EMAIL = `m29b-test-${Date.now()}@local.test`;
const TEST_UPLOAD_REL = 'uploads/test-m29b';
const TEST_BATCH_ID = 'test-m29b-batch';
let createdUserId: string | null = null;

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH, args, { shell: false });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg helper gagal (${code}): ${stderr.slice(-300)}`));
    });
  });
}

function sampleCenterPixelRgb(absPath: string, atSec: number): Promise<[number, number, number]> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      env.FFMPEG_PATH,
      [
        '-v', 'error',
        '-ss', atSec.toFixed(2),
        '-i', absPath,
        '-frames:v', '1',
        '-vf', 'scale=16:16:flags=fast_bilinear',
        '-pix_fmt', 'rgb24',
        '-f', 'rawvideo',
        'pipe:1'
      ],
      { shell: false }
    );
    const chunks: Buffer[] = [];
    proc.stdout.on('data', (d: Buffer) => chunks.push(d));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code !== 0) return reject(new Error(`Pixel probe gagal (${code})`));
      const buf = Buffer.concat(chunks);
      const off = (8 * 16 + 8) * 3;
      resolve([buf[off] ?? 0, buf[off + 1] ?? 0, buf[off + 2] ?? 0]);
    });
  });
}

const baseTargetConfig: TargetConfig = {
  platform: 'tiktok',
  countryCode: 'ID',
  languageStyle: 'Bahasa Indonesia Santai',
  ageGroup: '18-24',
  genderFocus: 'all',
  personaNiche: 'Kreator Promo & Review',
  controversyLevel: 'hot_take',
  hookType: 'pattern_interrupt',
  emotionalTrigger: 'Rasa Penasaran',
  primaryKpi: 'watch_time',
  editingStyle: 'fast_cut_retention',
  framingMode: 'center_crop',
  captionStyle: 'hormozi_bold',
  captionOverlapMode: 'auto_skip_embedded',
  initialAudioMode: 'original_normalized',
  batchDiversityMode: 'distinct_moments',
  clipEndingMode: 'complete_story',
  editAssemblyMode: 'cinema_remix',
  colorGrade: 'viral_high_contrast',
  enableCinemaTransitions: true,
  sfxPack: 'viral_meme_comedy',
  memeClipIds: [],
  batchCount: 2
};

afterAll(async () => {
  if (createdUserId) {
    const userMemeDir = resolveSafeStoragePath(`meme-vault/${createdUserId}`);
    if (fs.existsSync(userMemeDir)) fs.rmSync(userMemeDir, { recursive: true, force: true });
    await prisma.user.deleteMany({ where: { id: createdUserId } });
  }
  const uploadDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
  const renderDir = resolveSafeStoragePath(`renders/${TEST_BATCH_ID}`);
  if (fs.existsSync(uploadDir)) fs.rmSync(uploadDir, { recursive: true, force: true });
  if (fs.existsSync(renderDir)) fs.rmSync(renderDir, { recursive: true, force: true });
});

describe('M29B: Viral Meme/Comedy SFX ($0), Local Meme Clip Vault & Payout Compliance Guard', () => {
  it('synthesizes all 12 procedural 48kHz WAV presets including 6 new meme/promo presets & 2 new packs with Hard Guards', () => {
    expect(SFX_CATALOG.length).toBe(12);
    expect(SFX_PACK_DEFINITIONS.length).toBe(6);

    const newMemePresets: SfxPresetId[] = [
      'vine_boom',
      'record_scratch',
      'cash_register',
      'cartoon_boing',
      'bruh_horn',
      'glitch_zap'
    ];
    for (const id of newMemePresets) {
      const wav = ensureSfxPresetWavFile(id);
      expect(fs.existsSync(wav.absPath)).toBe(true);
      const buf = fs.readFileSync(wav.absPath);
      expect(buf.length).toBeGreaterThan(4000);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WAVE');
    }

    const memeCues = buildSmartSfxCues({
      sfxPack: 'viral_meme_comedy',
      totalDurationSec: 22,
      transitionTimesSec: [4.5, 9.2, 15.1],
      hookEnabled: true
    });
    expect(memeCues.length).toBeGreaterThanOrEqual(3);
    expect(memeCues[0].presetId).toBe('vine_boom');

    const promoCues = buildSmartSfxCues({
      sfxPack: 'sales_hype_promo',
      totalDurationSec: 22,
      transitionTimesSec: [5.0, 11.0],
      hookEnabled: true
    });
    expect(promoCues.length).toBeGreaterThanOrEqual(2);
    expect(promoCues.some((c) => c.presetId === 'cash_register')).toBe(true);

    // Hard Guard: 0 SFX pada Live Audio Lock & Mute 0%
    expect(
      buildSmartSfxCues({
        sfxPack: 'viral_meme_comedy',
        totalDurationSec: 20,
        transitionTimesSec: [5, 10],
        blockedByLiveAudioPolicy: true
      })
    ).toEqual([]);
    expect(
      buildSmartSfxCues({
        sfxPack: 'sales_hype_promo',
        totalDurationSec: 20,
        transitionTimesSec: [5, 10],
        blockedByMuteAudio: true
      })
    ).toEqual([]);
  });

  it(
    'supports Meme Vault upload, duration guard (>12s rejected), HTTP 206 streaming, and Payout Compliance Hard-Guard HTTP 400 on approved_footage_only',
    async () => {
      const hash = await bcrypt.hash('Password123!', 10);
      const user = await prisma.user.create({
        data: { name: 'Tester M29B', email: TEST_EMAIL, passwordHash: hash, role: 'admin' }
      });
      createdUserId = user.id;

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: TEST_EMAIL, password: 'Password123!' });
      expect(loginRes.status).toBe(200);
      const cookie = loginRes.headers['set-cookie'];

      const uploadDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
      fs.mkdirSync(uploadDir, { recursive: true });
      const shortMemeAbs = path.join(uploadDir, 'shock-meme-2s.mp4');
      const longMemeAbs = path.join(uploadDir, 'too-long-14s.mp4');

      await runFfmpeg([
        '-y',
        '-f', 'lavfi', '-i', 'color=c=0xEC4899:s=360x640:r=24:d=2',
        '-an',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        shortMemeAbs
      ]);
      await runFfmpeg([
        '-y',
        '-f', 'lavfi', '-i', 'color=c=0x64748B:s=360x640:r=24:d=14',
        '-an',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        longMemeAbs
      ]);

      // 1. Tolak klip meme > 12 detik (HTTP 400 MEME_CLIP_TOO_LONG)
      const tooLongRes = await request(app)
        .post('/api/meme-vault/upload')
        .set('Cookie', cookie)
        .field('title', 'Kepanjangan')
        .field('category', 'shock')
        .attach('file', longMemeAbs);
      expect(tooLongRes.status).toBe(400);
      expect(tooLongRes.body.error.code).toBe('MEME_CLIP_TOO_LONG');

      // 2. Upload klip meme valid 2 detik -> HTTP 201
      const okUpRes = await request(app)
        .post('/api/meme-vault/upload')
        .set('Cookie', cookie)
        .field('title', 'Kaget Plot Twist')
        .field('category', 'shock')
        .attach('file', shortMemeAbs);
      expect(okUpRes.status).toBe(201);
      const memeId = okUpRes.body.data.id as string;
      expect(okUpRes.body.data.category).toBe('shock');
      expect(okUpRes.body.data.durationSec).toBeGreaterThanOrEqual(1.8);

      // 3. Stream HTTP 206 Range
      const streamRes = await request(app)
        .get(`/api/meme-vault/${memeId}/stream`)
        .set('Cookie', cookie)
        .set('Range', 'bytes=0-1023');
      expect(streamRes.status).toBe(206);
      expect(streamRes.headers['content-range']).toMatch(/^bytes 0-1023\//);

      // 4. Payout Compliance Hard-Guard pada campaign approved_footage_only -> HTTP 400 MEME_CLIP_BLOCKED_BY_BRIEF
      const strictRulebook = BriefRulebookSchema.parse({
        campaignGoal: 'Samsung approved footage only campaign',
        targetPlatforms: ['tiktok'],
        durationRules: { minSec: 15, maxSec: 60 },
        mandatoryDos: ['Use only approved library footage'],
        strictDonts: ['No external meme clips'],
        requiredHashtags: ['#GalaxyZFold8'],
        requiredMentions: ['@samsung'],
        brandTone: 'authentic',
        visualSourceMode: 'approved_footage_only',
        aiVisualPolicy: 'forbidden_no_ai'
      });

      const camp = await prisma.campaign.create({
        data: {
          userId: createdUserId!,
          title: 'Strict Approved Footage Campaign',
          platformTargetsJson: JSON.stringify(['tiktok']),
          brief: {
            create: {
              sourceType: 'text',
              rawText: 'Only approved footage',
              parsedRulebookJson: JSON.stringify(strictRulebook),
              confirmedByUser: true
            }
          },
          mediaAssets: {
            create: {
              assetType: 'raw_video',
              originalFilename: 'raw-1.mp4',
              filePath: `${TEST_UPLOAD_REL}/shock-meme-2s.mp4`,
              mimeType: 'video/mp4',
              fileSizeBytes: 12000,
              durationSec: 20,
              width: 1080,
              height: 1920,
              hasAudio: true,
              status: 'ready'
            }
          }
        }
      });

      const blockedBatchRes = await request(app)
        .post(`/api/campaigns/${camp.id}/batches`)
        .set('Cookie', cookie)
        .send({
          targetConfig: {
            ...baseTargetConfig,
            memeClipIds: [memeId]
          }
        });
      expect(blockedBatchRes.status).toBe(400);
      expect(blockedBatchRes.body.error.code).toBe('MEME_CLIP_BLOCKED_BY_BRIEF');

      // 5. Director double-guard: 0 memeInserts pada strict approved_footage_only, >= 1 memeInserts pada flexible_remix
      const flexibleRulebook = BriefRulebookSchema.parse({
        ...strictRulebook,
        mandatoryDos: ['Show product clearly'],
        strictDonts: [],
        visualSourceMode: 'flexible_remix',
        aiVisualPolicy: 'allowed'
      });

      const strictDrafts = buildHeuristicMultiVariantEdls({
        mediaAssetId: 'raw-1',
        mediaDurationSec: 20,
        memeClips: [{ id: memeId, title: 'Kaget Plot Twist', category: 'shock', durationSec: 2.0 }],
        rulebook: strictRulebook,
        targetConfig: baseTargetConfig,
        silences: []
      });
      expect(strictDrafts[0].edl.memeInserts).toEqual([]);

      const flexDrafts = buildHeuristicMultiVariantEdls({
        mediaAssetId: 'raw-1',
        mediaDurationSec: 20,
        memeClips: [{ id: memeId, title: 'Kaget Plot Twist', category: 'shock', durationSec: 2.0 }],
        rulebook: flexibleRulebook,
        targetConfig: baseTargetConfig,
        silences: []
      });
      expect(flexDrafts[0].edl.memeInserts.length).toBeGreaterThanOrEqual(1);
      expect(flexDrafts[0].edl.memeInserts[0].memeClipId).toBe(memeId);
      expect(flexDrafts[0].edl.memeInserts[0].sfxPresetId).toBe('vine_boom');

      // 6. Hapus klip meme bersih
      const delRes = await request(app)
        .delete(`/api/meme-vault/${memeId}`)
        .set('Cookie', cookie);
      expect(delRes.status).toBe(200);
    },
    30000
  );

  it(
    'renders a real 1080x1920 MP4 with Meme Clip cutaway overlay + viral_meme_comedy SFX mix without muting A-Roll audio',
    async () => {
      const uploadDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
      fs.mkdirSync(uploadDir, { recursive: true });
      const aRollRel = `${TEST_UPLOAD_REL}/aroll-green-m29b.mp4`;
      const memeRel = `${TEST_UPLOAD_REL}/meme-magenta-m29b.mp4`;

      await runFfmpeg([
        '-y',
        '-f', 'lavfi', '-i', 'color=c=0x10B981:s=360x640:r=30:d=6',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k',
        resolveSafeStoragePath(aRollRel)
      ]);
      await runFfmpeg([
        '-y',
        '-f', 'lavfi', '-i', 'color=c=0xEC4899:s=360x640:r=30:d=2.2',
        '-an',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        resolveSafeStoragePath(memeRel)
      ]);

      const edl = EdlSchema.parse({
        schemaVersion: '1.1',
        aspectRatio: '9:16',
        framingMode: 'center_crop',
        resolution: { width: 1080, height: 1920, fps: 30 },
        segments: [
          {
            mediaAssetId: 'aroll-1',
            startSec: 0,
            endSec: 6,
            zoom: 1.0,
            cropX: 'center',
            transition: 'cut',
            transitionDurationSec: 0.3,
            speed: 1.0,
            motion: 'none'
          }
        ],
        bRollCutaways: [],
        memeInserts: [
          {
            memeClipId: 'meme-1',
            sourceStartSec: 0,
            sourceEndSec: 2.0,
            timelineStartSec: 2.0,
            timelineEndSec: 4.0,
            zoom: 1.02,
            sfxPresetId: 'vine_boom'
          }
        ],
        audio: {
          originalVolume: 1.0,
          muteOriginal: false,
          normalizeLufs: -14,
          intendedPlatformSound: 'none',
          sfxPack: 'viral_meme_comedy',
          sfxVolume: 0.4,
          sfxCues: []
        },
        hookBanner: { enabled: true, text: 'WAIT FOR THIS TWIST', startSec: 0, endSec: 2.5, position: 'top_safe_zone' },
        captions: { enabled: false, style: 'off', fontFamily: 'Segoe UI', safeZonePreset: 'tiktok_9_16', verticalOffsetPct: 68, overrides: [] },
        supportingOverlays: { watermarkAssetId: null, watermarkPosition: 'top_left_safe', watermarkOpacity: 0.85, outroAssetId: null },
        complianceOverlays: { ctaText: '', ctaStartSec: 0, disclosureText: '' },
        colorGrade: 'natural',
        cinemaSfx: true
      });

      const rendered = await renderEdlToMp4({
        batchId: TEST_BATCH_ID,
        clipId: 'clip-meme-sfx',
        versionNumber: 1,
        edl,
        sources: [{ id: 'aroll-1', filePath: aRollRel, durationSec: 6, hasAudio: true, words: [] }],
        memeSources: [{ id: 'meme-1', filePath: memeRel, durationSec: 2.2, hasAudio: false }]
      });

      const outAbs = resolveSafeStoragePath(rendered.outputVideoRelPath);
      expect(fs.existsSync(outAbs)).toBe(true);
      expect(rendered.appliedSfxCueCount).toBeGreaterThanOrEqual(2);

      const probe = await probeMediaAsset(rendered.outputVideoRelPath, 'raw_video');
      expect(probe.width).toBe(1080);
      expect(probe.height).toBe(1920);
      expect(probe.hasAudio).toBe(true);

      // Verifikasi visual berpindah ke klip meme magenta pada t=3s lalu kembali ke A-Roll hijau pada t=5s
      const [r1, g1] = await sampleCenterPixelRgb(outAbs, 1.0);
      const [r3, g3, b3] = await sampleCenterPixelRgb(outAbs, 3.0);
      const [r5, g5] = await sampleCenterPixelRgb(outAbs, 5.0);

      expect(g1).toBeGreaterThan(r1 + 40);
      expect(r3).toBeGreaterThan(g3 + 60);
      expect(b3).toBeGreaterThan(g3 + 20);
      expect(g5).toBeGreaterThan(r5 + 40);
    },
    45000
  );
});
