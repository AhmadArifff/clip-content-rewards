import { spawn } from 'node:child_process';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { BriefRulebookSchema, EdlSchema, type TargetConfig } from '@clip/shared';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import { generateSupplementaryPromoImage } from '../services/ai/ai-media-bridge.service.js';
import { buildHeuristicMultiVariantEdls } from '../services/ai/edl-director.service.js';
import { renderEdlToMp4 } from '../services/media/edl-renderer.service.js';
import { probeMediaAsset } from '../services/media/media-probe.service.js';

const app = createApp();
const TEST_EMAIL = `m29c-test-${Date.now()}@local.test`;
const TEST_UPLOAD_REL = 'uploads/test-m29c';
const TEST_BATCH_ID = 'test-m29c-batch';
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
        '-vf', 'format=rgb24,crop=2:2:540:960',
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
      resolve([buf[0] ?? 0, buf[1] ?? 0, buf[2] ?? 0]);
    });
  });
}

const sampleTarget: TargetConfig = {
  platform: 'tiktok',
  countryCode: 'ID',
  languageStyle: 'Bahasa Indonesia Santai',
  ageGroup: '18-24',
  genderFocus: 'all',
  personaNiche: 'Gadget & Produktivitas',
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
  sfxPack: 'sales_hype_promo',
  aiVisualInsertMode: 'local_promo_card',
  batchCount: 2
};

afterAll(async () => {
  if (createdUserId) {
    await prisma.user.deleteMany({ where: { id: createdUserId } });
  }
  const uploadDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
  const renderDir = resolveSafeStoragePath(`renders/${TEST_BATCH_ID}`);
  if (fs.existsSync(uploadDir)) fs.rmSync(uploadDir, { recursive: true, force: true });
  if (fs.existsSync(renderDir)) fs.rmSync(renderDir, { recursive: true, force: true });
});

describe('M29C: AI Supplementary Promo Visual Insert + 2.5D Ken Burns FFmpeg Overlay + Payout Guard', () => {
  it('blocks AI supplementary visual inserts on strict approved_footage_only / forbidden_no_ai briefs (HTTP 400 + Director 0 inserts) and allows on flexible briefs', async () => {
    const hash = await bcrypt.hash('Password123!', 10);
    const user = await prisma.user.create({
      data: { name: 'Tester M29C', email: TEST_EMAIL, passwordHash: hash, role: 'admin' }
    });
    createdUserId = user.id;

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: TEST_EMAIL, password: 'Password123!' });
    expect(loginRes.status).toBe(200);
    const cookie = loginRes.headers['set-cookie'];

    const strictRulebook = BriefRulebookSchema.parse({
      campaignGoal: 'Samsung approved footage only',
      targetPlatforms: ['tiktok'],
      durationRules: { minSec: 15, maxSec: 60 },
      mandatoryDos: ['Use only approved library footage'],
      strictDonts: ['No AI generated visuals'],
      requiredHashtags: ['#GalaxyZFold8'],
      requiredMentions: ['@samsung'],
      brandTone: 'authentic',
      visualSourceMode: 'approved_footage_only',
      aiVisualPolicy: 'forbidden_no_ai'
    });

    const camp = await prisma.campaign.create({
      data: {
        userId: createdUserId!,
        title: 'Strict No-AI Campaign M29C',
        platformTargetsJson: JSON.stringify(['tiktok']),
        brief: {
          create: {
            sourceType: 'text',
            rawText: 'Only approved footage, no AI visuals.',
            parsedRulebookJson: JSON.stringify(strictRulebook),
            confirmedByUser: true
          }
        },
        mediaAssets: {
          create: {
            assetType: 'raw_video',
            originalFilename: 'raw.mp4',
            filePath: `${TEST_UPLOAD_REL}/raw.mp4`,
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

    const blockedRes = await request(app)
      .post(`/api/campaigns/${camp.id}/batches`)
      .set('Cookie', cookie)
      .send({
        targetConfig: {
          ...sampleTarget,
          aiVisualInsertMode: 'pollinations_free'
        }
      });
    expect(blockedRes.status).toBe(400);
    expect(blockedRes.body.error.code).toBe('AI_VISUAL_BLOCKED_BY_BRIEF');

    // Director Double-Guard: 0 inserts pada strict brief, >= 1 insert pada flexible brief
    const strictDrafts = buildHeuristicMultiVariantEdls({
      mediaAssetId: 'raw-1',
      mediaDurationSec: 28,
      rulebook: strictRulebook,
      targetConfig: sampleTarget,
      silences: []
    });
    expect(strictDrafts[0].edl.aiVisualInserts).toEqual([]);

    const flexRulebook = BriefRulebookSchema.parse({
      ...strictRulebook,
      mandatoryDos: ['Highlight benefits clearly'],
      strictDonts: [],
      visualSourceMode: 'flexible_remix',
      aiVisualPolicy: 'allowed'
    });
    const flexDrafts = buildHeuristicMultiVariantEdls({
      mediaAssetId: 'raw-1',
      mediaDurationSec: 28,
      rulebook: flexRulebook,
      targetConfig: sampleTarget,
      silences: []
    });
    expect(flexDrafts[0].edl.aiVisualInserts.length).toBeGreaterThanOrEqual(1);
    expect(flexDrafts[0].edl.aiVisualInserts[0].prompt.toLowerCase()).toContain('galaxy');
  });

  it(
    'generates a real local $0 promo visual PNG and overlays it with 2.5D Ken Burns animation in FFmpeg without interrupting A-Roll audio',
    async () => {
      const uploadDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
      fs.mkdirSync(uploadDir, { recursive: true });
      const aRollRel = `${TEST_UPLOAD_REL}/aroll-green-m29c.mp4`;

      await runFfmpeg([
        '-y',
        '-f', 'lavfi', '-i', 'color=c=0x10B981:s=360x640:r=30:d=6',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k',
        resolveSafeStoragePath(aRollRel)
      ]);

      const gen = await generateSupplementaryPromoImage({
        userId: createdUserId ?? 'test-user',
        batchId: TEST_BATCH_ID,
        insertId: 'promo-1',
        mode: 'local_promo_card',
        prompt: 'Vertical commercial promo shot',
        primaryColorHex: '#06B6D4',
        accentColorHex: '#A855F7',
        neutralBgHex: '#0F172A'
      });

      expect(gen.providerUsed).toBe('local_promo_card');
      expect(fs.existsSync(resolveSafeStoragePath(gen.filePath))).toBe(true);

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
        aiVisualInserts: [
          {
            id: 'promo-1',
            prompt: 'Vertical commercial promo shot',
            headline: 'Promo',
            filePath: gen.filePath,
            providerUsed: gen.providerUsed,
            timelineStartSec: 2.0,
            timelineEndSec: 4.0,
            motion: 'zoom_in'
          }
        ],
        audio: {
          originalVolume: 1.0,
          muteOriginal: false,
          normalizeLufs: -14,
          intendedPlatformSound: 'none',
          sfxPack: 'sales_hype_promo',
          sfxVolume: 0.38,
          sfxCues: []
        },
        hookBanner: { enabled: false, text: '', startSec: 0, endSec: 2, position: 'top_safe_zone' },
        captions: { enabled: false, style: 'off', fontFamily: 'Segoe UI', safeZonePreset: 'tiktok_9_16', verticalOffsetPct: 68, overrides: [] },
        supportingOverlays: { watermarkAssetId: null, watermarkPosition: 'top_left_safe', watermarkOpacity: 0.85, outroAssetId: null },
        complianceOverlays: { ctaText: '', ctaStartSec: 0, disclosureText: '' },
        colorGrade: 'natural',
        cinemaSfx: true
      });

      const rendered = await renderEdlToMp4({
        batchId: TEST_BATCH_ID,
        clipId: 'clip-aivis',
        versionNumber: 1,
        edl,
        sources: [{ id: 'aroll-1', filePath: aRollRel, durationSec: 6, hasAudio: true, words: [] }]
      });

      const outAbs = resolveSafeStoragePath(rendered.outputVideoRelPath);
      expect(fs.existsSync(outAbs)).toBe(true);
      expect(rendered.appliedSfxCueCount).toBeGreaterThanOrEqual(1);

      const probe = await probeMediaAsset(rendered.outputVideoRelPath, 'raw_video');
      expect(probe.width).toBe(1080);
      expect(probe.height).toBe(1920);
      expect(probe.hasAudio).toBe(true);

      // Verifikasi visual: t=1s hijau A-Roll -> t=3s kartu promo AI navy/ungu -> t=5s kembali hijau A-Roll
      const [r1, g1] = await sampleCenterPixelRgb(outAbs, 1.0);
      const [r3, g3, b3] = await sampleCenterPixelRgb(outAbs, 3.0);
      const [r5, g5] = await sampleCenterPixelRgb(outAbs, 5.0);

      expect(g1).toBeGreaterThan(r1 + 50);
      expect(b3).toBeGreaterThan(r3); // Navy/cyan/ungu promo card (bukan hijau A-Roll)
      expect(g3).toBeLessThan(g1 - 40);
      expect(g5).toBeGreaterThan(r5 + 50);
    },
    45000
  );
});
