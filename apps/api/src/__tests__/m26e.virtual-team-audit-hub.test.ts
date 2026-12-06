import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories } from '../config/storage.js';
import {
  CURRENT_SYSTEM_VERSION,
  getEngineSpecByKey
} from '../services/system-capability-registry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

describe('M26E - Unified Virtual Team Audit Hub (4 Roles, Early-Stage Guard, 70/30 Sprint Spawn & Isolation)', () => {
  const app = createApp();
  const qaEmail = `qa-m26e-${Date.now()}@clipstudio.local`;
  let authCookie = '';
  let qaUserId = '';
  let productId = '';
  let cleanAffProjectId = '';
  let riskyAffProjectId = '';
  let clipperCampaignId = '';
  let clipperClipId = '';

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const hash = await bcrypt.hash('PasswordKuat123!', 10);
    const user = await prisma.user.create({
      data: { name: 'QA M26E Audit Hub', email: qaEmail, passwordHash: hash, role: 'admin' }
    });
    qaUserId = user.id;

    const loginRes = await request(app).post('/api/auth/login').send({
      email: qaEmail,
      password: 'PasswordKuat123!'
    });
    expect(loginRes.status).toBe(200);
    authCookie = loginRes.headers['set-cookie'][0];

    // 1. Setup Affiliate Product + 2 Proyek (1 bersih siap tayang, 1 overclaim high_risk)
    const prodRes = await request(app)
      .post('/api/affiliate/products')
      .set('Cookie', authCookie)
      .send({
        title: 'Sunscreen Gel SPF50 Ringan',
        brandName: 'DermaLokal',
        marketplace: 'tiktok_shop',
        category: 'skincare_beauty',
        priceIdr: 119000,
        promoPriceIdr: 89000,
        commissionPct: 12,
        rawDescription: 'Sunscreen tekstur gel ringan tidak whitecast, nyaman dipakai harian di bawah riasan.'
      });
    expect(prodRes.status).toBe(201);
    productId = prodRes.body.data.id;

    const cleanProjRes = await request(app)
      .post('/api/affiliate/projects')
      .set('Cookie', authCookie)
      .send({
        productId,
        targetMarketplace: 'tiktok_shop',
        angleCode: 'pas_hook',
        hookText: 'Capek sunscreen lengket dan whitecast? Coba gel ringan ini.',
        ctaText: 'Cek promo keranjang kuning di kiri bawah sekarang!',
        scheduledDate: '2026-12-01'
      });
    expect(cleanProjRes.status).toBe(201);
    cleanAffProjectId = cleanProjRes.body.data.id;

    // Simulasi proyek bersih sudah ready + lolos audio QA BS.1770
    await prisma.affiliateVideoProject.update({
      where: { id: cleanAffProjectId },
      data: {
        status: 'ready',
        outputVideoPath: 'affiliate/renders/mock-ready.mp4',
        publishStatus: 'published',
        audioQaJson: JSON.stringify({
          integratedLufs: -14.2,
          truePeakDbtp: -1.4,
          loudnessRangeLu: 6.1,
          verdict: 'optimal',
          summaryNote: 'Loudness seimbang di -14.2 LUFS.'
        })
      }
    });

    const riskyProjRes = await request(app)
      .post('/api/affiliate/projects')
      .set('Cookie', authCookie)
      .send({
        productId,
        targetMarketplace: 'tiktok_shop',
        angleCode: 'honest_review',
        hookText: 'Dijamin putih permanen 3 hari & sembuh total! Cek di Shopee keranjang oren!',
        ctaText: 'Beli di Shopee sekarang!'
      });
    expect(riskyProjRes.status).toBe(201);
    riskyAffProjectId = riskyProjRes.body.data.id;

    // 2. Setup Clipper Campaign + Batch + Clip + Active Version
    const campaign = await prisma.campaign.create({
      data: {
        userId: qaUserId,
        title: 'QA M26E Campaign Clipper',
        brandOwner: 'Brand QA',
        platformTargetsJson: JSON.stringify(['tiktok', 'instagram_reels']),
        deadlineAt: new Date('2026-12-20T12:00:00.000Z'),
        status: 'active'
      }
    });
    clipperCampaignId = campaign.id;

    const batch = await prisma.generationBatch.create({
      data: {
        campaignId: campaign.id,
        targetConfigJson: JSON.stringify({ platform: 'instagram_reels', countryCode: 'ID' }),
        requestedCount: 1,
        status: 'completed'
      }
    });

    const clip = await prisma.clip.create({
      data: {
        batchId: batch.id,
        sequenceIndex: 1,
        angleTitle: 'Hook Klimaks Live Performance',
        status: 'ready',
        isApproved: true,
        scheduledAt: new Date('2026-12-10T12:00:00.000Z'),
        publishStatus: 'published'
      }
    });
    clipperClipId = clip.id;

    const ver = await prisma.clipVersion.create({
      data: {
        clipId: clip.id,
        versionNumber: 1,
        edlJson: '{}',
        viralScoreTotal: 89,
        briefCompliance: 'PASS',
        impactCritiqueJson: JSON.stringify({
          audioMixQa: {
            integratedLufs: -14.0,
            truePeakDbtp: -1.5,
            loudnessRangeLu: 5.5,
            verdict: 'optimal',
            summaryNote: 'Audio optimal'
          }
        })
      }
    });
    await prisma.clip.update({
      where: { id: clip.id },
      data: { activeVersionId: ver.id }
    });
  }, 30000);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: qaUserId } });
  });

  it('melindungi seluruh endpoint /api/audit/* dengan auth 401 dan menolak angka metrik negatif (422)', async () => {
    const unauth = await request(app).get('/api/audit/overview?workspace=affiliate');
    expect(unauth.status).toBe(401);

    const negRes = await request(app)
      .post('/api/audit/evaluate')
      .set('Cookie', authCookie)
      .send({
        workspaceType: 'affiliate',
        entityId: cleanAffProjectId,
        checkpointStage: 'h3',
        views: -50
      });
    expect(negRes.status).toBe(422);
  });

  it('menjalankan Rapat 4 Peran Affiliate ($0), menegakkan Early-Stage Guard H+1, vonis SCALE H+7, & Spawn Sprint 70/30 + Compliance Guard', async () => {
    // 1. Checkpoint H+1 dengan views awal kecil -> Early-Stage Guard mencegah vonis KILL prematur
    const h1Res = await request(app)
      .post('/api/audit/evaluate')
      .set('Cookie', authCookie)
      .send({
        workspaceType: 'affiliate',
        entityId: cleanAffProjectId,
        checkpointStage: 'h1',
        views: 150,
        productClicks: 5,
        ordersCount: 0
      });
    expect(h1Res.status).toBe(201);
    expect(h1Res.body.data.roles).toHaveLength(4);
    expect(h1Res.body.data.verdict).not.toBe('KILL');
    expect(h1Res.body.data.aiEnhanced).toBe(false);

    // 2. Checkpoint H+7 performa tinggi -> Vonis SCALE + perhitungan CTR/CVR/Komisi transparan
    const h7Res = await request(app)
      .post('/api/audit/evaluate')
      .set('Cookie', authCookie)
      .send({
        workspaceType: 'affiliate',
        entityId: cleanAffProjectId,
        checkpointStage: 'h7',
        views: 12000,
        stayedToWatchPct: 68,
        productClicks: 520,
        ordersCount: 24,
        gmvIdr: 2136000
      });
    expect(h7Res.status).toBe(201);
    const h7Data = h7Res.body.data;
    expect(h7Data.verdict).toBe('SCALE');
    expect(h7Data.overallScore).toBeGreaterThanOrEqual(76);
    expect(h7Data.ctrPct).toBeCloseTo(4.33, 1);
    expect(h7Data.cvrPct).toBeCloseTo(4.62, 1);
    expect(h7Data.estimatedPayoutIdr).toBe(256320); // 12% x Rp2.136.000

    // 3. Auto-Feed Sprint 7 Hari Berikutnya (5 Exploit 70% + 2 Explore 30%) -> masuk Kalender Affiliate
    const spawnRes = await request(app)
      .post(`/api/audit/${h7Data.id}/spawn-next-sprint`)
      .set('Cookie', authCookie)
      .send({
        startDate: '2026-12-22',
        defaultSlot: '19:00-21:00 WIB'
      });
    expect(spawnRes.status).toBe(201);
    expect(spawnRes.body.data.createdCount).toBe(7);
    expect(spawnRes.body.data.exploitCount).toBe(5);
    expect(spawnRes.body.data.exploreCount).toBe(2);

    const calAffRes = await request(app)
      .get('/api/calendar?workspace=affiliate')
      .set('Cookie', authCookie);
    expect(calAffRes.status).toBe(200);
    const spawnedInCal = (calAffRes.body.data.items as Array<{ scheduledDate: string | null }>).filter(
      (i) => i.scheduledDate && i.scheduledDate >= '2026-12-22'
    );
    expect(spawnedInCal.length).toBe(7);

    // 4. Compliance Guard saat Audit & Spawn Sprint dari naskah high_risk
    const riskyAudit = await request(app)
      .post('/api/audit/evaluate')
      .set('Cookie', authCookie)
      .send({
        workspaceType: 'affiliate',
        entityId: riskyAffProjectId,
        checkpointStage: 'h7',
        views: 25000,
        productClicks: 1000,
        ordersCount: 50,
        gmvIdr: 4450000
      });
    expect(riskyAudit.status).toBe(201);
    expect(riskyAudit.body.data.verdict).not.toBe('SCALE');

    const blockedSpawn = await request(app)
      .post(`/api/audit/${riskyAudit.body.data.id}/spawn-next-sprint`)
      .set('Cookie', authCookie)
      .send({});
    expect(blockedSpawn.status).toBe(400);
    expect(blockedSpawn.body.error.code).toBe('AUDIT_SPAWN_COMPLIANCE_BLOCKED');
  });

  it('menjalankan Rapat 4 Peran Clipper, menjaga isolasi penuh Clipper vs Affiliate, dan mendukung hapus catatan audit', async () => {
    const clipAuditRes = await request(app)
      .post('/api/audit/evaluate')
      .set('Cookie', authCookie)
      .send({
        workspaceType: 'clipper',
        entityId: clipperClipId,
        checkpointStage: 'h3',
        views: 18000,
        stayedToWatchPct: 65,
        engagementRatePct: 6.2,
        estimatedCpmUsd: 1.5
      });
    expect(clipAuditRes.status).toBe(201);
    const clipAudit = clipAuditRes.body.data;
    expect(clipAudit.verdict).toBe('SCALE');
    expect(clipAudit.estimatedPayoutIdr).toBe(432000); // 18 * 1.5 * 16000
    expect(clipAudit.roles).toHaveLength(4);

    // Tolak spawn-next-sprint untuk Clipper (400 AUDIT_SPAWN_AFFILIATE_ONLY)
    const wrongSpawn = await request(app)
      .post(`/api/audit/${clipAudit.id}/spawn-next-sprint`)
      .set('Cookie', authCookie)
      .send({});
    expect(wrongSpawn.status).toBe(400);
    expect(wrongSpawn.body.error.code).toBe('AUDIT_SPAWN_AFFILIATE_ONLY');

    // Verifikasi isolasi 100% overview Clipper vs Affiliate
    const clipOverview = await request(app)
      .get('/api/audit/overview?workspace=clipper')
      .set('Cookie', authCookie);
    expect(clipOverview.status).toBe(200);
    const clipIds = (clipOverview.body.data.entities as Array<{ entityId: string }>).map((e) => e.entityId);
    expect(clipIds).toContain(clipperClipId);
    expect(clipIds).not.toContain(cleanAffProjectId);

    const affOverview = await request(app)
      .get('/api/audit/overview?workspace=affiliate')
      .set('Cookie', authCookie);
    expect(affOverview.status).toBe(200);
    const affIds = (affOverview.body.data.entities as Array<{ entityId: string }>).map((e) => e.entityId);
    expect(affIds).toContain(cleanAffProjectId);
    expect(affIds).not.toContain(clipperClipId);

    // Hapus catatan audit Clipper
    const delRes = await request(app)
      .delete(`/api/audit/${clipAudit.id}`)
      .set('Cookie', authCookie);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.deletedId).toBe(clipAudit.id);
    expect(clipperCampaignId).toBeTruthy();
  });

  it('memverifikasi Registry v2.14.0-M26E, kedua workspace LIVE di public-overview, & bebas em-dash', async () => {
    expect(CURRENT_SYSTEM_VERSION).toBe('v2.14.0-M26E');
    expect(getEngineSpecByKey('virtual_team_audit_hub')?.status).toBe('supported');

    const pubRes = await request(app).get('/api/system/public-overview');
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.stats.activeWorkspacesCount).toBe(2);
    expect(pubRes.body.data.stats.inDevWorkspacesCount).toBe(0);
    const m26eRoad = (pubRes.body.data.roadmap as Array<{ code: string; status: string }>).find(
      (r) => r.code === 'M26E'
    );
    expect(m26eRoad?.status).toBe('live');

    const m26eFiles = [
      'apps/api/src/services/virtual-team-audit.service.ts',
      'apps/api/src/controllers/audit.controller.ts',
      'apps/api/src/routes/audit.routes.ts',
      'apps/api/src/services/public-suite.service.ts',
      'apps/api/src/services/system-capability-registry.ts',
      'apps/web/pages/audit/index.vue',
      'apps/web/pages/calendar.vue',
      'apps/web/components/layout/StudioShell.vue',
      'apps/web/data/studio-guides.ts'
    ];
    for (const rel of m26eFiles) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content.includes('\u2014'), `Em-dash ditemukan di ${rel}`).toBe(false);
    }
  });
});
