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
import { auditAffiliateOverclaims } from '../services/affiliate-product-parser.service.js';
import {
  CURRENT_SYSTEM_VERSION,
  getEngineSpecByKey
} from '../services/system-capability-registry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

// 1x1 PNG valid minimal
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=',
  'base64'
);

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

describe('M26C - Affiliate Product Vault, Anti-Overclaim Guard & UGC Talent Vault', () => {
  const app = createApp();
  const qaEmail = `qa-m26c-${Date.now()}@clipstudio.local`;
  let authCookie = '';
  let qaUserId = '';
  let sampleVideoPath = '';
  let corruptVideoPath = '';

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const hash = await bcrypt.hash('PasswordKuat123!', 10);
    const user = await prisma.user.create({
      data: { name: 'QA M26C Affiliate', email: qaEmail, passwordHash: hash, role: 'admin' }
    });
    qaUserId = user.id;

    const loginRes = await request(app).post('/api/auth/login').send({
      email: qaEmail,
      password: 'PasswordKuat123!'
    });
    expect(loginRes.status).toBe(200);
    authCookie = loginRes.headers['set-cookie'][0];

    sampleVideoPath = resolveSafeStoragePath(`temp/qa_m26c_${Date.now()}.mp4`);
    corruptVideoPath = resolveSafeStoragePath(`temp/qa_m26c_corrupt_${Date.now()}.mp4`);
    fs.writeFileSync(corruptVideoPath, 'bukan-file-video-valid');

    await runFfmpeg([
      '-y',
      '-f', 'lavfi', '-i', 'testsrc=duration=2:size=720x1280:rate=24',
      '-f', 'lavfi', '-i', 'sine=frequency=520:sample_rate=48000:duration=2',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '96k',
      sampleVideoPath
    ]);
  }, 30000);

  afterAll(async () => {
    fs.rmSync(sampleVideoPath, { force: true });
    fs.rmSync(corruptVideoPath, { force: true });
    await prisma.user.deleteMany({ where: { id: qaUserId } });
  });

  it('melindungi seluruh endpoint affiliate dengan auth 401 dan mendeteksi overclaim + cross-marketplace secara deterministik ($0)', async () => {
    const unauthProd = await request(app).get('/api/affiliate/products');
    expect(unauthProd.status).toBe(401);

    const unauthUgc = await request(app).get('/api/affiliate/ugc-talents');
    expect(unauthUgc.status).toBe(401);

    const audit = auditAffiliateOverclaims(
      'Dijamin putih permanen 3 hari & sembuh total! Buruan checkout di Shopee keranjang oren!',
      'tiktok_shop'
    );
    expect(audit.riskLevel).toBe('high_risk');
    expect(audit.flags.some((f) => f.category === 'medical_bpom')).toBe(true);
    expect(audit.flags.some((f) => f.category === 'cross_marketplace')).toBe(true);
    expect(audit.crossMarketplaceFlags.length).toBeGreaterThanOrEqual(1);

    const cleanAudit = auditAffiliateOverclaims(
      'Serum harian dengan niacinamide 5%, tekstur ringan cepat meresap, nyaman dipakai pagi dan malam. Cek keranjang kuning kiri bawah.',
      'tiktok_shop'
    );
    expect(cleanAudit.riskLevel).toBe('safe');
    expect(cleanAudit.flags).toHaveLength(0);
  });

  it('mengelola CRUD Brankas Produk, kalkulator komisi, upload foto/video FFprobe, HTTP 206 preview, tolak video korup & hapus bersih folder fisik', async () => {
    // Tolak harga promo > harga normal (422)
    const badPriceRes = await request(app)
      .post('/api/affiliate/products')
      .set('Cookie', authCookie)
      .send({
        title: 'Produk Harga Salah',
        marketplace: 'tiktok_shop',
        priceIdr: 50000,
        promoPriceIdr: 80000,
        rawDescription: 'Deskripsi produk minimal sepuluh karakter.'
      });
    expect(badPriceRes.status).toBe(422);

    // Buat produk dengan klaim overclaim + cross-marketplace
    const createRes = await request(app)
      .post('/api/affiliate/products')
      .set('Cookie', authCookie)
      .send({
        title: 'Serum Brightening 30ml',
        brandName: 'GlowLab',
        marketplace: 'tiktok_shop',
        category: 'skincare_beauty',
        priceIdr: 89000,
        promoPriceIdr: 69000,
        commissionPct: 12,
        rawDescription:
          'Serum ringan dengan Niacinamide 5% untuk rutinitas harian. Hati-hati klaim putih permanen dan jangan sebut Shopee di TikTok Shop!'
      });

    expect(createRes.status).toBe(201);
    const product = createRes.body.data;
    expect(product.discountPct).toBe(22);
    expect(product.estimatedCommissionIdr).toBe(8280);
    expect(product.parsedBrief.hookAngles7Days).toHaveLength(7);
    expect(product.parsedBrief.overclaimAudit.riskLevel).toBe('high_risk');
    expect(product.parsedBrief.extractionMode).toBe('local_deterministic');

    // Upload foto produk (.png)
    const photoRes = await request(app)
      .post(`/api/affiliate/products/${product.id}/assets`)
      .set('Cookie', authCookie)
      .field('role', 'product_photo')
      .attach('file', TINY_PNG_BUFFER, 'serum-pack.png');
    expect(photoRes.status).toBe(201);
    expect(photoRes.body.data.assets).toHaveLength(1);

    // Tolak video rusak (400 INVALID_MEDIA_FILE)
    const corruptRes = await request(app)
      .post(`/api/affiliate/products/${product.id}/assets`)
      .set('Cookie', authCookie)
      .field('role', 'product_video')
      .attach('file', corruptVideoPath);
    expect(corruptRes.status).toBe(400);
    expect(corruptRes.body.error.code).toBe('INVALID_MEDIA_FILE');

    // Upload video demo produk valid -> FFprobe membaca 720x1280 & ~2s
    const videoRes = await request(app)
      .post(`/api/affiliate/products/${product.id}/assets`)
      .set('Cookie', authCookie)
      .field('role', 'product_video')
      .attach('file', sampleVideoPath);
    expect(videoRes.status).toBe(201);
    const vidAsset = videoRes.body.data.assets.find((a: { role: string }) => a.role === 'product_video');
    expect(vidAsset.width).toBe(720);
    expect(vidAsset.height).toBe(1280);
    expect(vidAsset.durationSec).toBeGreaterThan(1);

    // Preview HTTP 206 Range untuk video produk
    const streamRes = await request(app)
      .get(`/api/affiliate/products/${product.id}/assets/${vidAsset.id}/file`)
      .set('Cookie', authCookie)
      .set('Range', 'bytes=0-1023');
    expect(streamRes.status).toBe(206);
    expect(streamRes.headers['content-range']).toContain('bytes 0-1023/');

    // Hapus produk -> folder fisik storage/affiliate/products/<id> ikut bersih
    const prodDir = resolveSafeStoragePath(`affiliate/products/${product.id}`);
    expect(fs.existsSync(prodDir)).toBe(true);
    const delRes = await request(app)
      .delete(`/api/affiliate/products/${product.id}`)
      .set('Cookie', authCookie);
    expect(delRes.status).toBe(200);
    expect(fs.existsSync(prodDir)).toBe(false);
  });

  it('menegakkan Hard-Guard consentConfirmed UGC, mengunggah foto wajah/tubuh & klip Tier 1, serta memverifikasi Registry v2.12.0-M26C & bebas em-dash', async () => {
    // 1. Tolak jika consentConfirmed = false
    const noConsentRes = await request(app)
      .post('/api/affiliate/ugc-talents')
      .set('Cookie', authCookie)
      .send({
        name: 'Talent Tanpa Izin',
        personaStyle: 'friendly_reviewer',
        consentConfirmed: false
      });
    expect(noConsentRes.status).toBe(400);
    expect(noConsentRes.body.error.code).toBe('UGC_CONSENT_REQUIRED');

    // 2. Buat profil dengan izin eksplisit
    const createTalentRes = await request(app)
      .post('/api/affiliate/ugc-talents')
      .set('Cookie', authCookie)
      .send({
        name: 'QA Host Review',
        personaStyle: 'friendly_reviewer',
        poseFramingPreset: 'half_body_demo',
        lightingPreset: 'natural_window',
        voiceProvider: 'original_audio',
        consentConfirmed: true
      });
    expect(createTalentRes.status).toBe(201);
    const talentId = createTalentRes.body.data.id as string;
    expect(createTalentRes.body.data.tierReadiness.tier1RealUgcReady).toBe(false);
    expect(createTalentRes.body.data.tierReadiness.tier2Photo25dReady).toBe(false);

    // 3. Unggah foto wajah & foto tubuh -> Tier 2 & 3 siap
    const faceRes = await request(app)
      .post(`/api/affiliate/ugc-talents/${talentId}/assets`)
      .set('Cookie', authCookie)
      .field('slot', 'face_image')
      .attach('file', TINY_PNG_BUFFER, 'wajah.png');
    expect(faceRes.status).toBe(201);
    expect(faceRes.body.data.tierReadiness.tier2Photo25dReady).toBe(true);
    expect(faceRes.body.data.tierReadiness.tier3CloudAvatarReady).toBe(true);

    // 4. Unggah klip reaksi user (.mp4) -> Tier 1 CPU $0 langsung SIAP!
    const clipRes = await request(app)
      .post(`/api/affiliate/ugc-talents/${talentId}/assets`)
      .set('Cookie', authCookie)
      .field('slot', 'reference_clip')
      .field('label', 'Reaksi Pegang Botol')
      .attach('file', sampleVideoPath);
    expect(clipRes.status).toBe(201);
    expect(clipRes.body.data.tierReadiness.tier1RealUgcReady).toBe(true);
    expect(clipRes.body.data.referenceClips[0].width).toBe(720);

    // 5. Hapus profil UGC -> folder fisik bersih
    const ugcDir = resolveSafeStoragePath(`affiliate/ugc/${talentId}`);
    expect(fs.existsSync(ugcDir)).toBe(true);
    const delTalent = await request(app)
      .delete(`/api/affiliate/ugc-talents/${talentId}`)
      .set('Cookie', authCookie);
    expect(delTalent.status).toBe(200);
    expect(fs.existsSync(ugcDir)).toBe(false);

    // 6. Registry & Zero Em-Dash check
    expect(CURRENT_SYSTEM_VERSION).toMatch(/^v2\.\d+\.\d+-M2\d/);
    expect(getEngineSpecByKey('affiliate_product_and_ugc_vault')?.status).toBe('supported');

    const filesToCheck = [
      'apps/api/src/services/affiliate-product-parser.service.ts',
      'apps/api/src/services/affiliate-vault.service.ts',
      'apps/api/src/controllers/affiliate.controller.ts',
      'apps/api/src/routes/affiliate.routes.ts',
      'apps/web/pages/affiliate/index.vue',
      'apps/web/pages/affiliate/ugc.vue'
    ];
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content.includes('\u2014'), `Em-dash terdeteksi di ${rel}`).toBe(false);
    }
  });
});
