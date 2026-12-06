import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories, resolveSafeStoragePath } from '../config/storage.js';
import { buildAffiliateSafeZoneAss } from '../services/media/affiliate-video-renderer.service.js';
import {
  CURRENT_SYSTEM_VERSION,
  getEngineSpecByKey
} from '../services/system-capability-registry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

function runBin(bin: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { shell: false, windowsHide: true });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d) => {
      stdout += String(d);
    });
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', reject);
    proc.on('close', (code) =>
      code === 0 ? resolve(stdout) : reject(new Error(`${bin} gagal (${code}): ${stderr.slice(-260)}`))
    );
  });
}

async function waitForProjectReady(
  app: ReturnType<typeof createApp>,
  authCookie: string,
  projectId: string,
  timeoutMs = 45000
): Promise<Record<string, unknown>> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await request(app)
      .get(`/api/affiliate/projects/${projectId}`)
      .set('Cookie', authCookie);
    expect(res.status).toBe(200);
    const data = res.body.data as Record<string, unknown>;
    if (data.status === 'ready' || data.status === 'failed') {
      return data;
    }
    await new Promise((r) => setTimeout(r, 450));
  }
  throw new Error(`Timeout menunggu proyek ${projectId} selesai dirender.`);
}

describe('M26D - Affiliate Video Generator 3-Tier ($0 CPU), Safe-Zone & Sprint 7 Hari Calendar Sync', () => {
  const app = createApp();
  const qaEmail = `qa-m26d-${Date.now()}@clipstudio.local`;
  let authCookie = '';
  let qaUserId = '';
  let sampleVideoPath = '';
  let samplePhotoPath = '';
  let createdProductId = '';
  let createdTalentId = '';
  const createdProjectIds: string[] = [];

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const hash = await bcrypt.hash('PasswordKuat123!', 10);
    const user = await prisma.user.create({
      data: { name: 'QA M26D Studio Affiliate', email: qaEmail, passwordHash: hash, role: 'admin' }
    });
    qaUserId = user.id;

    const loginRes = await request(app).post('/api/auth/login').send({
      email: qaEmail,
      password: 'PasswordKuat123!'
    });
    expect(loginRes.status).toBe(200);
    authCookie = loginRes.headers['set-cookie'][0];

    const stamp = Date.now();
    sampleVideoPath = resolveSafeStoragePath(`temp/qa_m26d_ugc_${stamp}.mp4`);
    samplePhotoPath = resolveSafeStoragePath(`temp/qa_m26d_prod_${stamp}.png`);

    // Buat video reaksi UGC 2 detik + audio sine untuk menguji looping & Tier 1 Split-Screen
    await runBin(env.FFMPEG_PATH, [
      '-y',
      '-f', 'lavfi', '-i', 'testsrc2=duration=2:size=720x1280:rate=24',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '96k',
      sampleVideoPath
    ]);

    // Buat foto produk 600x600 PNG valid untuk menguji Tier 2 Photo 2.5D
    await runBin(env.FFMPEG_PATH, [
      '-y',
      '-f', 'lavfi', '-i', 'smptebars=size=600x600:duration=0.1',
      '-frames:v', '1',
      samplePhotoPath
    ]);

    // Siapkan Produk Affiliate bersih + foto produk
    const prodRes = await request(app)
      .post('/api/affiliate/products')
      .set('Cookie', authCookie)
      .send({
        title: 'Serum Niacinamide 5% Harian',
        brandName: 'Skincare Lokal Aman',
        marketplace: 'tiktok_shop',
        category: 'skincare_beauty',
        priceIdr: 129000,
        promoPriceIdr: 89000,
        commissionPct: 12,
        rawDescription: 'Tekstur ringan cepat meresap, nyaman dipakai pagi malam, bantu melembapkan kulit kering setiap hari.'
      });
    expect(prodRes.status).toBe(201);
    createdProductId = prodRes.body.data.id;

    const uploadProdAsset = await request(app)
      .post(`/api/affiliate/products/${createdProductId}/assets`)
      .set('Cookie', authCookie)
      .field('role', 'product_photo')
      .attach('file', samplePhotoPath);
    expect(uploadProdAsset.status).toBe(201);

    // Siapkan Talent UGC dengan consentConfirmed = true + klip reaksi + foto wajah
    const talentRes = await request(app)
      .post('/api/affiliate/ugc-talents')
      .set('Cookie', authCookie)
      .send({
        name: 'Host QA M26D',
        personaStyle: 'friendly_reviewer',
        poseFramingPreset: 'half_body_demo',
        lightingPreset: 'natural_window',
        voiceProvider: 'original_audio',
        consentConfirmed: true
      });
    expect(talentRes.status).toBe(201);
    createdTalentId = talentRes.body.data.id;

    const uploadFace = await request(app)
      .post(`/api/affiliate/ugc-talents/${createdTalentId}/assets`)
      .set('Cookie', authCookie)
      .field('slot', 'face_image')
      .attach('file', samplePhotoPath);
    expect(uploadFace.status).toBe(201);

    const uploadClip = await request(app)
      .post(`/api/affiliate/ugc-talents/${createdTalentId}/assets`)
      .set('Cookie', authCookie)
      .field('slot', 'reference_clip')
      .field('label', 'Reaksi Pegang Serum')
      .attach('file', sampleVideoPath);
    expect(uploadClip.status).toBe(201);
  }, 45000);

  afterAll(async () => {
    for (const pid of createdProjectIds) {
      fs.rmSync(resolveSafeStoragePath(`affiliate/renders/${pid}`), { recursive: true, force: true });
    }
    if (createdProductId) {
      fs.rmSync(resolveSafeStoragePath(`affiliate/products/${createdProductId}`), { recursive: true, force: true });
    }
    if (createdTalentId) {
      fs.rmSync(resolveSafeStoragePath(`affiliate/ugc/${createdTalentId}`), { recursive: true, force: true });
    }
    fs.rmSync(sampleVideoPath, { force: true });
    fs.rmSync(samplePhotoPath, { force: true });
    await prisma.user.deleteMany({ where: { id: qaUserId } });
  });

  it('melindungi endpoint studio proyek dengan auth 401 dan menghasilkan ASS safe-zone adaptif per marketplace tanpa emoji tahu', async () => {
    const unauth = await request(app).get('/api/affiliate/projects');
    expect(unauth.status).toBe(401);

    const assTikTok = buildAffiliateSafeZoneAss({
      marketplace: 'tiktok_shop',
      durationSec: 12,
      hookText: 'Stop scroll! Cek serum ringan ini 🔥✨',
      bodyLines: ['Cepat meresap tanpa lengket'],
      ctaText: 'Cek keranjang kuning sekarang',
      priceBadgeText: 'Rp89.000'
    });
    expect(assTikTok).toContain(',690,1');
    expect(assTikTok).not.toContain('🔥');
    expect(assTikTok).not.toContain('✨');
    expect(assTikTok).toContain('HookBanner');
    expect(assTikTok).toContain('CtaCard');

    const assShopee = buildAffiliateSafeZoneAss({
      marketplace: 'shopee_video',
      durationSec: 12,
      hookText: 'Review jujur pemakaian harian',
      bodyLines: ['Nyaman dipakai'],
      ctaText: 'Cek keranjang oranye',
      priceBadgeText: null
    });
    expect(assShopee).toContain(',710,1');

    const assTokped = buildAffiliateSafeZoneAss({
      marketplace: 'tokopedia',
      durationSec: 12,
      hookText: 'Rekomendasi harian',
      bodyLines: ['Ringan'],
      ctaText: 'Beli di Tokopedia',
      priceBadgeText: null
    });
    expect(assTokped).toContain(',660,1');
  });

  it('menolak render dengan Hard-Guard Compliance 400 (Overclaim + Cross-Marketplace) & Tier 3 Hardware Gate 400', async () => {
    // 1. Pre-Flight Compliance Guard
    const badScriptRes = await request(app)
      .post('/api/affiliate/projects')
      .set('Cookie', authCookie)
      .send({
        productId: createdProductId,
        talentId: createdTalentId,
        targetMarketplace: 'tiktok_shop',
        ugcTier: 'tier1_real_ugc',
        layoutMode: 'split_screen',
        voiceMode: 'mute_for_platform_sound',
        sfxPackMode: 'off',
        targetDurationSec: 8,
        hookText: 'Dijamin putih permanen 3 hari & sembuh total!',
        ctaText: 'Buruan checkout di Shopee keranjang oren!'
      });
    expect(badScriptRes.status).toBe(201);
    const badProjectId = badScriptRes.body.data.id as string;
    createdProjectIds.push(badProjectId);

    const blockedRender = await request(app)
      .post(`/api/affiliate/projects/${badProjectId}/render`)
      .set('Cookie', authCookie)
      .send({ allowComplianceOverride: false });
    expect(blockedRender.status).toBe(400);
    expect(blockedRender.body.error.code).toBe('AFFILIATE_COMPLIANCE_BLOCKED');

    // 2. Tier 3 Hardware & Cost Hard-Guard (pada laptop non-CUDA)
    const tier3Res = await request(app)
      .post('/api/affiliate/projects')
      .set('Cookie', authCookie)
      .send({
        productId: createdProductId,
        talentId: createdTalentId,
        targetMarketplace: 'tiktok_shop',
        ugcTier: 'tier3_cloud_avatar',
        layoutMode: 'split_screen',
        voiceMode: 'mute_for_platform_sound',
        sfxPackMode: 'off',
        targetDurationSec: 8
      });
    expect(tier3Res.status).toBe(201);
    const tier3ProjectId = tier3Res.body.data.id as string;
    createdProjectIds.push(tier3ProjectId);

    const tier3Blocked = await request(app)
      .post(`/api/affiliate/projects/${tier3ProjectId}/render`)
      .set('Cookie', authCookie)
      .send({});
    expect(tier3Blocked.status).toBe(400);
    expect(tier3Blocked.body.error.code).toBe('AFFILIATE_TIER3_HARDWARE_OR_COST_GATE');
  });

  it('merender video nyata Tier 1 Real UGC (Split-Screen + SFX $0) & Tier 2 Photo 2.5D (Mute 0%) 1080x1920 + HTTP 206 Range & cleanup', async () => {
    // 1. Tier 1 Real UGC Split-Screen
    const t1Create = await request(app)
      .post('/api/affiliate/projects')
      .set('Cookie', authCookie)
      .send({
        productId: createdProductId,
        talentId: createdTalentId,
        targetMarketplace: 'tiktok_shop',
        ugcTier: 'tier1_real_ugc',
        layoutMode: 'split_screen',
        voiceMode: 'talent_original_audio',
        sfxPackMode: 'minimal_pro',
        targetDurationSec: 6
      });
    expect(t1Create.status).toBe(201);
    const t1Id = t1Create.body.data.id as string;
    createdProjectIds.push(t1Id);

    const t1Queue = await request(app)
      .post(`/api/affiliate/projects/${t1Id}/render`)
      .set('Cookie', authCookie)
      .send({});
    expect(t1Queue.status).toBe(202);

    const t1Done = await waitForProjectReady(app, authCookie, t1Id);
    expect(t1Done.status).toBe('ready');
    expect(t1Done.hasVideo).toBe(true);
    expect(Number(t1Done.actualDurationSec)).toBeGreaterThanOrEqual(5.0);
    const t1AudioQa = t1Done.audioQa as { integratedLufs: number | null; verdict: string } | null;
    expect(t1AudioQa).toBeTruthy();
    expect(typeof t1AudioQa?.integratedLufs).toBe('number');

    // Cek resolusi video nyata lewat ffprobe (1080x1920)
    const t1File = resolveSafeStoragePath(`affiliate/renders/${t1Id}/video.mp4`);
    expect(fs.existsSync(t1File)).toBe(true);
    const probeJson = await runBin(env.FFPROBE_PATH, [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height',
      '-of', 'json',
      t1File
    ]);
    const parsedProbe = JSON.parse(probeJson) as { streams: Array<{ width: number; height: number }> };
    expect(parsedProbe.streams[0]?.width).toBe(1080);
    expect(parsedProbe.streams[0]?.height).toBe(1920);

    // Cek HTTP 206 Range streaming, ?download=1, dan cover.jpg
    const rangeRes = await request(app)
      .get(`/api/affiliate/projects/${t1Id}/video`)
      .set('Cookie', authCookie)
      .set('Range', 'bytes=0-1023');
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers['accept-ranges']).toBe('bytes');

    const dlRes = await request(app)
      .get(`/api/affiliate/projects/${t1Id}/video?download=1`)
      .set('Cookie', authCookie);
    expect(dlRes.status).toBe(200);
    expect(String(dlRes.headers['content-disposition'])).toContain('attachment');

    const coverRes = await request(app)
      .get(`/api/affiliate/projects/${t1Id}/cover`)
      .set('Cookie', authCookie);
    expect(coverRes.status).toBe(200);
    expect(String(coverRes.headers['content-type'])).toContain('image/jpeg');

    // 2. Tier 2 Photo 2.5D + Mute 0% (RAM-safe 540x960 -> 1080x1920)
    const t2Create = await request(app)
      .post('/api/affiliate/projects')
      .set('Cookie', authCookie)
      .send({
        productId: createdProductId,
        talentId: createdTalentId,
        targetMarketplace: 'shopee_video',
        ugcTier: 'tier2_photo_25d',
        layoutMode: 'product_showcase_25d',
        voiceMode: 'mute_for_platform_sound',
        sfxPackMode: 'off',
        targetDurationSec: 6
      });
    expect(t2Create.status).toBe(201);
    const t2Id = t2Create.body.data.id as string;
    createdProjectIds.push(t2Id);

    const t2Queue = await request(app)
      .post(`/api/affiliate/projects/${t2Id}/render`)
      .set('Cookie', authCookie)
      .send({});
    expect(t2Queue.status).toBe(202);

    const t2Done = await waitForProjectReady(app, authCookie, t2Id);
    expect(t2Done.status).toBe('ready');
    const t2AudioQa = t2Done.audioQa as { verdict: string } | null;
    expect(t2AudioQa?.verdict).toBe('mute_verified');

    // Hapus proyek t2 & pastikan folder fisik ikut bersih
    const delRes = await request(app)
      .delete(`/api/affiliate/projects/${t2Id}`)
      .set('Cookie', authCookie);
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(resolveSafeStoragePath(`affiliate/renders/${t2Id}`))).toBe(false);
  }, 90000);

  it('menyusun Sprint 7 Hari otomatis, sinkronisasi Google Calendar Drag & Drop + Checkpoint H+1/3/7 & isolasi Clipper 100%', async () => {
    const sprintRes = await request(app)
      .post('/api/affiliate/projects/sprint-7-days')
      .set('Cookie', authCookie)
      .send({
        productId: createdProductId,
        talentId: createdTalentId,
        targetMarketplace: 'tiktok_shop',
        ugcTier: 'tier1_real_ugc',
        layoutMode: 'split_screen',
        voiceMode: 'mute_for_platform_sound',
        sfxPackMode: 'off',
        targetDurationSec: 12,
        startDate: '2026-12-10'
      });
    expect(sprintRes.status).toBe(201);
    expect(sprintRes.body.data.createdCount).toBe(7);
    const sprintProjects = sprintRes.body.data.projects as Array<{ id: string; scheduledDate: string }>;
    for (const p of sprintProjects) {
      createdProjectIds.push(p.id);
    }

    // Ambil kalender workspace=affiliate
    const affCalRes = await request(app)
      .get('/api/calendar?workspace=affiliate')
      .set('Cookie', authCookie);
    expect(affCalRes.status).toBe(200);
    const affItems = affCalRes.body.data.items as Array<{ clipId: string; itemType?: string; scheduledDate: string | null }>;
    expect(affItems.length).toBeGreaterThanOrEqual(7);
    expect(affItems.every((i) => i.itemType === 'affiliate')).toBe(true);
    expect(
      (affCalRes.body.data.campaigns as Array<{ id: string }>).some((c) => c.id === createdProductId)
    ).toBe(true);

    // Drag & Drop jadwal proyek hari ke-1 + tandai published -> harus memicu Pin Evaluasi H+1/H+3/H+7
    const firstId = sprintProjects[0].id;
    const moveRes = await request(app)
      .patch(`/api/affiliate/projects/${firstId}/schedule`)
      .set('Cookie', authCookie)
      .send({
        scheduledDate: '2026-12-15',
        scheduledSlot: '12:00-14:00 WIB',
        publishStatus: 'published',
        publishedUrl: 'https://www.tiktok.com/@qa/video/123456'
      });
    expect(moveRes.status).toBe(200);
    expect(moveRes.body.data.scheduledDate).toBe('2026-12-15');
    expect(moveRes.body.data.publishStatus).toBe('published');

    const affCalAfter = await request(app)
      .get('/api/calendar?workspace=affiliate')
      .set('Cookie', authCookie);
    const checkpoints = affCalAfter.body.data.evaluationCheckpoints as Array<{ clipId: string; label: string; targetDate: string }>;
    const firstCps = checkpoints.filter((c) => c.clipId === firstId);
    expect(firstCps.map((c) => c.label)).toEqual(['H+1', 'H+3', 'H+7']);
    expect(firstCps[0]?.targetDate).toBe('2026-12-16');

    // Pastikan workspace=clipper terisolasi 100% dan tidak bocor proyek Affiliate
    const clipCalRes = await request(app)
      .get('/api/calendar?workspace=clipper')
      .set('Cookie', authCookie);
    expect(clipCalRes.status).toBe(200);
    const clipItems = clipCalRes.body.data.items as Array<{ itemType?: string }>;
    expect(clipItems.every((i) => i.itemType !== 'affiliate')).toBe(true);
  });

  it('memverifikasi registry versi v2.13.0-M26D dan bebas em-dash pada seluruh berkas M26D', () => {
    expect(CURRENT_SYSTEM_VERSION).toMatch(/^v2\.(1[3-9]|[2-9]\d)\.\d+-M26[D-Z]/);
    const spec = getEngineSpecByKey('affiliate_video_generator_3tier');
    expect(spec?.status).toBe('supported');

    const m26dFiles = [
      'apps/api/src/services/media/affiliate-video-renderer.service.ts',
      'apps/api/src/services/affiliate-studio.service.ts',
      'apps/api/src/controllers/affiliate.controller.ts',
      'apps/api/src/routes/affiliate.routes.ts',
      'apps/api/src/services/calendar.service.ts',
      'apps/web/components/affiliate/AffiliateSafeZoneOverlay.vue',
      'apps/web/pages/affiliate/studio.vue',
      'apps/web/pages/calendar.vue'
    ];
    for (const rel of m26dFiles) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content.includes('\u2014'), `Em-dash ditemukan di ${rel}`).toBe(false);
    }
  });
});
