import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories } from '../config/storage.js';
import { AiStrategyRefinementSchema } from '../services/ai/target-strategy-recommender.service.js';
import { buildHeuristicMultiVariantEdls } from '../services/ai/edl-director.service.js';
import type { TargetConfig } from '@clip/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

describe('M27 - AI Strategy Recommender & Multi-Variant Auto-Config (Matriks Target Audiens)', () => {
  const app = createApp();
  const qaEmail = `qa-m27-${Date.now()}@clipstudio.local`;
  let authCookie = '';
  let qaUserId = '';

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const hash = await bcrypt.hash('PasswordKuat123!', 10);
    const user = await prisma.user.create({
      data: { name: 'QA M27 Strategist', email: qaEmail, passwordHash: hash, role: 'admin' }
    });
    qaUserId = user.id;

    const loginRes = await request(app).post('/api/auth/login').send({
      email: qaEmail,
      password: 'PasswordKuat123!'
    });
    expect(loginRes.status).toBe(200);
    authCookie = loginRes.headers['set-cookie'][0];
  }, 30000);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: qaUserId } });
  });

  it('melindungi endpoint dengan auth 401 dan menolak campaign tanpa video mentah (400 RAW_VIDEO_REQUIRED)', async () => {
    const emptyCamp = await prisma.campaign.create({
      data: {
        userId: qaUserId,
        title: 'Campaign Kosong M27',
        platformTargetsJson: JSON.stringify(['tiktok']),
        status: 'draft'
      }
    });

    const unauth = await request(app)
      .post(`/api/campaigns/${emptyCamp.id}/batches/recommend-strategies`)
      .send({ requestedCount: 4, useAi: false });
    expect(unauth.status).toBe(401);

    const noVideo = await request(app)
      .post(`/api/campaigns/${emptyCamp.id}/batches/recommend-strategies`)
      .set('Cookie', authCookie)
      .send({ requestedCount: 4, useAi: false });
    expect(noVideo.status).toBe(400);
    expect(noVideo.body.error?.code).toBe('RAW_VIDEO_REQUIRED');
  });

  it('menganalisis campaign US EN 9:16 + riwayat drop 0:01 -> menghasilkan tepat 4 strategi berperingkat, US/center_crop/Audio 100%, & hook SEO spesifik', async () => {
    const camp = await prisma.campaign.create({
      data: {
        userId: qaUserId,
        title: 'Kitsch x Nic Vans Holiday',
        platformTargetsJson: JSON.stringify(['tiktok', 'youtube_shorts']),
        status: 'ready'
      }
    });

    await prisma.campaignBrief.create({
      data: {
        campaignId: camp.id,
        sourceType: 'text',
        rawText:
          'CLIPFARM x KITSCH x NIC VANS CAMPAIGN BRIEF. Kitsch makes hair care and hair gifts. Nic from Love Island USA dresses as Santa and surprises his mom and sister. CPM $1.50.',
        parsedRulebookJson: JSON.stringify({
          campaignGoal: 'Nic from Love Island USA surprises mom and sister with Kitsch hair gifts as Santa. CPM $1.50.',
          targetPlatforms: ['tiktok', 'youtube_shorts'],
          durationRules: { minSec: 15, maxSec: 60, idealSec: 38 },
          mandatoryDos: ['Mention @mykitsch'],
          strictDonts: ['No offensive jokes'],
          requiredHashtags: ['#KitschHoliday'],
          requiredMentions: ['@mykitsch'],
          brandTone: 'Warm & Fun',
          contentCategory: 'product_ugc',
          audioPolicy: 'flexible'
        })
      }
    });

    await prisma.mediaAsset.createMany({
      data: [
        {
          campaignId: camp.id,
          assetType: 'raw_video',
          originalFilename: 'Nic_Vans_Kitsch_Main_9x16.mp4',
          filePath: 'storage/raw/qa-m27-main.mp4',
          mimeType: 'video/mp4',
          fileSizeBytes: 1024000,
          durationSec: 69.2,
          width: 1080,
          height: 1920,
          fps: 24,
          hasAudio: true,
          transcriptJson: JSON.stringify({
            mode: 'stt_word_level',
            provider: 'groq',
            language: 'English',
            fullText:
              'I am not gonna name names but there are a few women in my life who mean everything to me. Ho ho ho what are you wearing I am St Nick!',
            words: [
              { word: 'Ho', startSec: 0, endSec: 0.4 },
              { word: 'ho', startSec: 0.4, endSec: 0.8 },
              { word: 'what', startSec: 0.8, endSec: 1.2 },
              { word: 'are', startSec: 1.2, endSec: 1.5 },
              { word: 'you', startSec: 1.5, endSec: 1.8 },
              { word: 'wearing', startSec: 1.8, endSec: 2.3 },
              { word: 'I', startSec: 2.3, endSec: 2.5 },
              { word: 'am', startSec: 2.5, endSec: 2.8 },
              { word: 'St', startSec: 2.8, endSec: 3.1 },
              { word: 'Nick', startSec: 3.1, endSec: 3.5 },
              { word: 'Kitsch', startSec: 3.5, endSec: 4.0 },
              { word: 'gifts', startSec: 4.0, endSec: 4.5 }
            ]
          })
        },
        {
          campaignId: camp.id,
          assetType: 'raw_video',
          originalFilename: 'Nic_Vans_BTS_Drop_9x16.mp4',
          filePath: 'storage/raw/qa-m27-bts.mp4',
          mimeType: 'video/mp4',
          fileSizeBytes: 512000,
          durationSec: 11.9,
          width: 1080,
          height: 1920,
          fps: 30,
          hasAudio: true,
          transcriptJson: JSON.stringify({
            mode: 'visual_only',
            provider: 'groq',
            language: 'English',
            fullText: '',
            words: []
          })
        }
      ]
    });

    // Simulasikan log performa upload sebelumnya yang drop di detik 0:01 (avg 2.55s, 157 views)
    await prisma.clipPerformanceLog.create({
      data: {
        campaignId: camp.id,
        platform: 'tiktok',
        snapshotDate: '2026-12-04',
        views: 157,
        avgViewDurationSec: 2.55,
        avgPctViewed: 7,
        likes: 4,
        comments: 0,
        shares: 0,
        saves: 0,
        trafficFypPct: 98,
        retentionDropSec: 1,
        verdict: 'kill',
        rootCauseCategory: 'hook_weak',
        autopsyJson: JSON.stringify({ note: 'Drop di detik 0:01 karena frame punggung & ducking 20%' })
      }
    });

    const res = await request(app)
      .post(`/api/campaigns/${camp.id}/batches/recommend-strategies`)
      .set('Cookie', authCookie)
      .send({ requestedCount: 4, useAi: false });

    expect(res.status).toBe(200);
    const data = res.body.data;

    expect(data.analysisMode).toBe('local_deterministic');
    expect(data.dataSignals.detectedCountry).toBe('US');
    expect(data.dataSignals.detectedLanguage).toBe('en');
    expect(data.dataSignals.dominantAspect).toBe('vertical_9_16');
    expect(data.dataSignals.dialogueVideoCount).toBe(1);
    expect(data.dataSignals.visualOnlyVideoCount).toBe(1);
    expect(data.dataSignals.hasEarlyDropSignal).toBe(true);
    expect(data.dataSignals.avgPastWatchTimeSec).toBe(2.55);

    expect(data.recommendations).toHaveLength(4);
    const top1 = data.recommendations[0];
    expect(top1.rank).toBe(1);
    expect(top1.scoreTotal).toBeGreaterThanOrEqual(80);
    expect(top1.targetConfig.countryCode).toBe('US');
    expect(top1.targetConfig.framingMode).toBe('center_crop');
    expect(top1.targetConfig.initialAudioMode).toBe('original_normalized');
    expect(top1.targetConfig.editAssemblyMode).toBe('cinema_remix');
    expect(top1.hookIdea).toMatch(/Kitsch|Nic Vans|Love Island/i);

    // Pastikan skor terurut menurun (rank 1 >= rank 2 >= rank 3 >= rank 4)
    for (let i = 1; i < data.recommendations.length; i += 1) {
      expect(data.recommendations[i - 1].scoreTotal).toBeGreaterThanOrEqual(data.recommendations[i].scoreTotal);
    }
  });

  it('mengunci keras Audio 100% & SFX Mati pada Brief Musik Live (strict_keep_original) + uji fallback AI tanpa kunci & skema null-safe', async () => {
    const liveCamp = await prisma.campaign.create({
      data: {
        userId: qaUserId,
        title: 'Live Choir Acoustic Session',
        platformTargetsJson: JSON.stringify(['instagram_reels']),
        status: 'ready'
      }
    });

    await prisma.campaignBrief.create({
      data: {
        campaignId: liveCamp.id,
        sourceType: 'text',
        rawText: 'Keep 100% original live singing performance audio. Do not mute or add SFX.',
        parsedRulebookJson: JSON.stringify({
          campaignGoal: 'Live acoustic choir performance clips',
          targetPlatforms: ['instagram_reels'],
          durationRules: { minSec: 8, maxSec: 30, idealSec: 18 },
          mandatoryDos: ['Keep original audio 100%'],
          strictDonts: ['No SFX'],
          requiredHashtags: [],
          requiredMentions: [],
          brandTone: 'Warm',
          contentCategory: 'music_live_performance',
          audioPolicy: 'strict_keep_original',
          onScreenTextRule: { required: true, textCase: 'lowercase', maxWords: 12, angleTextBank: [] }
        })
      }
    });

    await prisma.mediaAsset.create({
      data: {
        campaignId: liveCamp.id,
        assetType: 'raw_video',
        originalFilename: 'Live_Choir_16x9.mp4',
        filePath: 'storage/raw/qa-m27-live.mp4',
        mimeType: 'video/mp4',
        fileSizeBytes: 900000,
        durationSec: 45,
        width: 1920,
        height: 1080,
        fps: 30,
        hasAudio: true
      }
    });

    const res = await request(app)
      .post(`/api/campaigns/${liveCamp.id}/batches/recommend-strategies`)
      .set('Cookie', authCookie)
      .send({ requestedCount: 3, useAi: true });

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.analysisMode).toBe('local_deterministic');
    expect(data.aiFallbackNote).toBeTruthy();
    expect(data.dataSignals.strictLiveAudio).toBe(true);
    expect(data.recommendations).toHaveLength(3);

    for (const rec of data.recommendations) {
      expect(rec.targetConfig.initialAudioMode).toBe('original_normalized');
      expect(rec.targetConfig.sfxPack).toBe('off');
      expect(rec.targetConfig.captionStyle).toBe('off');
    }

    // Validasi skema AI BYOK menerima null tanpa gagal parse
    const aiParsed = AiStrategyRefinementSchema.safeParse({
      diagnosticSummary: null,
      items: [
        {
          id: 'high_retention_interrupt',
          strategyLabel: 'Opening Puncak Vokal',
          reasoning: null,
          hookIdea: 'when the choir hits that final harmony...',
          personaNiche: null,
          emotionalTrigger: null,
          hookType: 'invalid_code_ignored',
          controversyLevel: null,
          primaryKpi: 'shares',
          editingStyle: null,
          colorGrade: null,
          sfxPack: null,
          scoreAdjust: 2
        }
      ]
    });
    expect(aiParsed.success).toBe(true);
    if (aiParsed.success) {
      expect(aiParsed.data.items[0].hookType).toBeUndefined();
      expect(aiParsed.data.items[0].primaryKpi).toBe('shares');
    }
  });

  it('mendukung Multi-Strategi per klip (variantTargetConfigs[]) pada EDL Director & lulus audit Zero Em-Dash', () => {
    const baseCfg: TargetConfig = {
      platform: 'tiktok',
      countryCode: 'US',
      languageStyle: 'English (US Casual & Punchy)',
      ageGroup: '18-24',
      genderFocus: 'all',
      personaNiche: 'Tech Enthusiasts',
      controversyLevel: 'hot_take',
      hookType: 'pattern_interrupt',
      emotionalTrigger: 'Curiosity',
      primaryKpi: 'watch_time',
      editingStyle: 'fast_cut_retention',
      framingMode: 'center_crop',
      captionStyle: 'hormozi_bold',
      captionOverlapMode: 'auto_skip_embedded',
      initialAudioMode: 'original_normalized',
      batchDiversityMode: 'distinct_moments',
      clipEndingMode: 'complete_story',
      editAssemblyMode: 'single_source_clips',
      colorGrade: 'viral_high_contrast',
      enableCinemaTransitions: true,
      sfxPack: 'minimal_pro',
      batchCount: 2
    };

    const variant2Cfg: TargetConfig = {
      ...baseCfg,
      initialAudioMode: 'mute_for_platform_sound',
      sfxPack: 'off',
      colorGrade: 'warm_holiday_film',
      framingMode: 'fit_blur_bg',
      captionStyle: 'clean_minimal'
    };

    const drafts = buildHeuristicMultiVariantEdls({
      mediaAssetId: 'vid-1',
      mediaDurationSec: 32,
      rulebook: null,
      targetConfig: baseCfg,
      variantTargetConfigs: [baseCfg, variant2Cfg],
      silences: []
    });

    expect(drafts).toHaveLength(2);
    expect(drafts[0].edl.audio.muteOriginal).toBe(false);
    expect(drafts[0].edl.audio.originalVolume).toBe(1);
    expect(drafts[0].edl.framingMode).toBe('center_crop');
    expect(drafts[0].edl.colorGrade).toBe('viral_high_contrast');

    expect(drafts[1].edl.audio.muteOriginal).toBe(true);
    expect(drafts[1].edl.audio.originalVolume).toBe(0);
    expect(drafts[1].edl.framingMode).toBe('fit_blur_bg');
    expect(drafts[1].edl.colorGrade).toBe('warm_holiday_film');
    expect(drafts[1].edl.captions.style).toBe('clean_minimal');

    const m27Files = [
      'apps/api/src/services/ai/target-strategy-recommender.service.ts',
      'apps/api/src/routes/batch.routes.ts',
      'apps/api/src/controllers/batch.controller.ts',
      'apps/api/src/services/batch.service.ts',
      'apps/web/components/studio/TargetGeneratorPanel.vue'
    ];
    for (const rel of m27Files) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content.includes('\u2014'), `Em-dash ditemukan di ${rel}`).toBe(false);
    }
  });
});
