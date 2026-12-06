import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CreateCampaignInputSchema,
  PublicSuiteOverviewSchema,
  UpdateCampaignInputSchema,
  normalizeDeadlineDateIso
} from '@clip/shared';
import { createApp } from '../app.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories } from '../config/storage.js';
import {
  CURRENT_SYSTEM_VERSION,
  getEngineSpecByKey,
  loadSystemCapabilitySnapshot
} from '../services/system-capability-registry.js';
import {
  extractDeadlineDateInput,
  formatDeadlineDateId,
  getDeadlineCountdown
} from '../../../web/utils/campaign-deadline.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

describe('M26A - Public Suite Overview (Zero-PII), Campaign Deadline Anti-WIB Shift & Registry', () => {
  const app = createApp();
  const qaEmail = `qa-m26a-${Date.now()}@clipstudio.local`;
  let authCookie = '';
  let createdCampaignId = '';

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const bcrypt = await import('bcryptjs');
    const passwordHash = await bcrypt.default.hash('PasswordKuat123!', 10);
    await prisma.user.create({
      data: { name: 'QA M26A Runner', email: qaEmail, passwordHash, role: 'admin' }
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: qaEmail,
      password: 'PasswordKuat123!'
    });
    expect(loginRes.status).toBe(200);
    authCookie = loginRes.headers['set-cookie'][0];
  });

  afterAll(async () => {
    if (createdCampaignId) {
      await prisma.campaign.deleteMany({ where: { id: createdCampaignId } });
    }
    await prisma.user.deleteMany({ where: { email: qaEmail } });
  });

  it('menyediakan GET /api/system/public-overview secara publik dengan kontrak ketat & ZERO PII', async () => {
    const res = await request(app).get('/api/system/public-overview');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const parsed = PublicSuiteOverviewSchema.parse(res.body.data);
    expect(parsed.systemVersion).toBe(CURRENT_SYSTEM_VERSION);
    expect(parsed.workspaces.map((w) => w.id)).toEqual(['clipper', 'affiliate']);
    expect(parsed.workspaces[0].status).toBe('live');
    expect(['in_development', 'live']).toContain(parsed.workspaces[1].status);
    expect(parsed.roadmap.map((r) => r.code)).toContain('M26A');
    expect(parsed.roadmap.map((r) => r.code)).toContain('M26E');

    // Pastikan zero PII: tidak ada email, passwordHash, apiKey, atau data user/campaign privat
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain(qaEmail);
    expect(serialized.toLowerCase()).not.toContain('arif@');
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('encryptedKey');
    expect(serialized).not.toContain('AIza');
    expect(serialized).not.toContain('gsk_');
  });

  it('tetap melindungi endpoint sistem privat (/doctor, /storage, /cleanup-temp) dengan HTTP 401 tanpa cookie', async () => {
    const doctorRes = await request(app).get('/api/system/doctor');
    expect(doctorRes.status).toBe(401);

    const storageRes = await request(app).get('/api/system/storage');
    expect(storageRes.status).toBe(401);

    const cleanupRes = await request(app).post('/api/system/cleanup-temp').send({});
    expect(cleanupRes.status).toBe(401);
  });

  it('menormalisasi tenggat waktu campaign ke UTC noon (12:00:00.000Z) anti-geser timezone WIB & menolak tanggal tidak valid', () => {
    expect(normalizeDeadlineDateIso('2026-12-11')).toBe('2026-12-11T12:00:00.000Z');
    expect(normalizeDeadlineDateIso('2026-12-11T00:00:00+07:00')).toBe('2026-12-11T12:00:00.000Z');
    expect(normalizeDeadlineDateIso('2026-12-11T00:00:00.000Z')).toBe('2026-12-11T12:00:00.000Z');
    expect(normalizeDeadlineDateIso('')).toBeNull();
    expect(normalizeDeadlineDateIso(null)).toBeNull();
    expect(normalizeDeadlineDateIso('2026-02-31')).toBeNull();
    expect(normalizeDeadlineDateIso('bukan-tanggal')).toBeNull();

    const parsedCreate = CreateCampaignInputSchema.parse({
      title: 'Uji Normalisasi',
      deadlineAt: '2026-12-11'
    });
    expect(parsedCreate.deadlineAt).toBe('2026-12-11T12:00:00.000Z');

    const parsedClear = UpdateCampaignInputSchema.parse({ deadlineAt: '' });
    expect(parsedClear.deadlineAt).toBeNull();

    expect(() =>
      CreateCampaignInputSchema.parse({ title: 'Uji Gagal', deadlineAt: '2026-02-31' })
    ).toThrow();

    // Uji helper frontend countdown & format Indonesia
    expect(extractDeadlineDateInput('2026-12-11T12:00:00.000Z')).toBe('2026-12-11');
    expect(formatDeadlineDateId('2026-12-11T12:00:00.000Z')).toBe('11 Des 2026');

    const fixedToday = new Date(2026, 11, 6, 23, 55, 0); // 6 Des 2026 23:55 lokal
    const countdown5 = getDeadlineCountdown('2026-12-11T12:00:00.000Z', fixedToday);
    expect(countdown5?.diffDays).toBe(5);
    expect(countdown5?.countdownLabel).toBe('Sisa 5 hari');
    expect(countdown5?.badgeClass).toBe('studio-badge-ok');

    const countdownToday = getDeadlineCountdown('2026-12-06T12:00:00.000Z', fixedToday);
    expect(countdownToday?.countdownLabel).toBe('Hari Ini!');
    expect(countdownToday?.badgeClass).toBe('studio-badge-err');

    const countdownPast = getDeadlineCountdown('2026-12-04T12:00:00.000Z', fixedToday);
    expect(countdownPast?.countdownLabel).toBe('Lewat 2 hari');
    expect(countdownPast?.badgeClass).toBe('studio-badge-err');
  });

  it('menyimpan, memperbarui, dan mengosongkan deadlineAt campaign via API secara akurat', async () => {
    const createRes = await request(app)
      .post('/api/campaigns')
      .set('Cookie', authCookie)
      .send({
        title: 'QA M26A Deadline Campaign',
        brandOwner: 'QA Brand',
        platformTargets: ['tiktok', 'instagram_reels'],
        deadlineAt: '2026-12-11'
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.deadlineAt).toBe('2026-12-11T12:00:00.000Z');
    createdCampaignId = createRes.body.data.id;

    const patchRes = await request(app)
      .patch(`/api/campaigns/${createdCampaignId}`)
      .set('Cookie', authCookie)
      .send({ deadlineAt: '2026-12-20T00:00:00+07:00' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.deadlineAt).toBe('2026-12-20T12:00:00.000Z');

    const badPatch = await request(app)
      .patch(`/api/campaigns/${createdCampaignId}`)
      .set('Cookie', authCookie)
      .send({ deadlineAt: '2026-02-30' });
    expect(badPatch.status).toBe(422);

    const clearRes = await request(app)
      .patch(`/api/campaigns/${createdCampaignId}`)
      .set('Cookie', authCookie)
      .send({ deadlineAt: null });
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.data.deadlineAt).toBeNull();
  });

  it('mendaftarkan versi >= v2.10.0-M26A, kapabilitas dual_workspace_suite_hub, dan bebas em-dash (U+2014)', () => {
    expect(CURRENT_SYSTEM_VERSION).toMatch(/^v2\.\d+\.\d+-M2\d/);
    const spec = getEngineSpecByKey('dual_workspace_suite_hub');
    expect(spec).toBeDefined();
    expect(spec?.status).toBe('supported');

    const snapshot = loadSystemCapabilitySnapshot(true);
    expect(snapshot.systemVersion).toBe(CURRENT_SYSTEM_VERSION);

    const filesToCheck = [
      'apps/api/src/services/public-suite.service.ts',
      'apps/web/stores/workspace.ts',
      'apps/web/middleware/auth.global.ts',
      'apps/web/pages/index.vue',
      'apps/web/pages/login.vue',
      'apps/web/pages/affiliate/index.vue',
      'apps/web/components/shared/WorkspaceSwitcher.vue',
      'apps/web/components/layout/StudioShell.vue',
      'apps/web/utils/campaign-deadline.ts',
      'apps/web/pages/campaigns/index.vue',
      'apps/web/pages/campaigns/[id]/studio.vue'
    ];
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content.includes('\u2014'), `Em-dash terdeteksi di ${rel}`).toBe(false);
    }
  });
});
