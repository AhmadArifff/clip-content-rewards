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
  AiBrandKitDraftSchema,
  BRAND_LAYOUT_THEME_PRESETS,
  WINDOWS_SAFE_FONTS,
  computeHexContrastRatio
} from '../services/brand-layout-presets.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

describe('M28A - Brand Layout Kit Studio V2 (10 Tema 9:16, WCAG AA, Generator Niche & CRUD Aditif)', () => {
  const app = createApp();
  const qaEmail = `qa-m28a-${Date.now()}@clipstudio.local`;
  let authCookie = '';
  let qaUserId = '';

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const hash = await bcrypt.hash('PasswordKuat123!', 10);
    const user = await prisma.user.create({
      data: { name: 'QA M28A Brand Kit', email: qaEmail, passwordHash: hash, role: 'admin' }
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

  it('melindungi /presets dan /generate-draft dengan auth 401 serta menyediakan 10 tema Windows-font lolos WCAG AA (>= 4.5:1)', async () => {
    const unauth = await request(app).get('/api/brand-kits/presets');
    expect(unauth.status).toBe(401);

    const res = await request(app).get('/api/brand-kits/presets').set('Cookie', authCookie);
    expect(res.status).toBe(200);
    const presets = res.body.data.presets as typeof BRAND_LAYOUT_THEME_PRESETS;
    expect(presets).toHaveLength(10);

    const fontSet = new Set<string>(WINDOWS_SAFE_FONTS);
    for (const p of presets) {
      expect(fontSet.has(p.layoutTheme.hookFontFamily)).toBe(true);
      expect(fontSet.has(p.layoutTheme.subtitleFontFamily)).toBe(true);
      const ratio = computeHexContrastRatio(p.layoutTheme.neutralBgHex, p.layoutTheme.neutralTextHex);
      expect(ratio, `Tema ${p.id} harus lolos kontras WCAG AA >= 4.5:1`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('menghasilkan draft kit otomatis sesuai niche ($0 lokal), deteksi Affiliate Safe-Zone 36%, fallback AI aman, & null-safe schema', async () => {
    const techRes = await request(app)
      .post('/api/brand-kits/generate-draft')
      .set('Cookie', authCookie)
      .send({
        brandName: 'KodeAI Daily',
        nichePrompt: 'Coding AI, gadget review & tutorial developer',
        useAi: false
      });
    expect(techRes.status).toBe(200);
    expect(techRes.body.data.matchedThemeId).toBe('dark_tech_neon');
    expect(techRes.body.data.contrastPassAa).toBe(true);
    expect(techRes.body.data.draft.layoutTheme.safeZonePreset).toBe('creator_standard');
    expect(techRes.body.data.draft.layoutTheme.sceneSamples.outroHandle).toBe('@kodeaidaily');

    const affRes = await request(app)
      .post('/api/brand-kits/generate-draft')
      .set('Cookie', authCookie)
      .send({
        brandName: 'GlowCozy',
        nichePrompt: 'Skincare daily vlog & review keranjang kuning TikTok Shop',
        useAi: true
      });
    expect(affRes.status).toBe(200);
    expect(affRes.body.data.matchedThemeId).toBe('warm_aesthetic_cozy');
    expect(affRes.body.data.draft.layoutTheme.safeZonePreset).toBe('affiliate_commerce');
    expect(affRes.body.data.generationMode).toBe('local_deterministic');
    expect(affRes.body.data.aiFallbackNote).toBeTruthy();

    const newsRes = await request(app)
      .post('/api/brand-kits/generate-draft')
      .set('Cookie', authCookie)
      .send({
        brandName: 'Warta Kasus',
        nichePrompt: 'Berita viral dan investigasi kasus nyata',
        useAi: false
      });
    expect(newsRes.status).toBe(200);
    expect(newsRes.body.data.matchedThemeId).toBe('retro_vintage_newspaper');

    // Uji null-safe AI schema
    const nullCheck = AiBrandKitDraftSchema.safeParse({
      brandTagline: null,
      defaultCtaTemplate: 'Follow akun kami!',
      primaryColorHex: null,
      accentColorHex: '#bad',
      introHookHeadline: 'Rahasia 3 Detik Pertama',
      introHookBadge: null,
      mainCaptionSample: null,
      highlightMetric: null,
      highlightQuoteText: null,
      outroHeadline: null,
      matchReason: null
    });
    expect(nullCheck.success).toBe(true);
    if (nullCheck.success) {
      expect(nullCheck.data.brandTagline).toBe('');
      expect(nullCheck.data.accentColorHex).toBeUndefined();
    }
  });

  it('menyimpan & memperbarui layoutThemeJson secara aditif tanpa merusak Brand Kit klasik (backward-compatible) & lulus Zero Em-Dash', async () => {
    // 1. Legacy M15 payload (tanpa layoutTheme) wajib tetap sukses 201
    const legacyRes = await request(app)
      .post('/api/brand-kits')
      .set('Cookie', authCookie)
      .send({
        name: 'Kit Klasik M15',
        primaryColorHex: '#10B981',
        accentColorHex: '#F59E0B',
        captionFontFamily: 'Segoe UI'
      });
    expect(legacyRes.status).toBe(201);
    expect(legacyRes.body.data.layoutTheme).toBeNull();

    // 2. V2 M28A payload dengan layoutTheme 10 tema lengkap
    const preset = BRAND_LAYOUT_THEME_PRESETS[8]; // Neo-Brutalism / Swiss Grid
    const v2Res = await request(app)
      .post('/api/brand-kits')
      .set('Cookie', authCookie)
      .send({
        name: 'Swiss Data Lab',
        brandTagline: 'Infografis Bisnis Kreatif',
        primaryColorHex: preset.primaryColorHex,
        accentColorHex: preset.accentColorHex,
        captionFontFamily: preset.layoutTheme.subtitleFontFamily,
        defaultCaptionStyle: preset.defaultCaptionStyle,
        defaultWatermarkPos: 'top_right_safe',
        defaultWatermarkOpacity: 0.65,
        defaultCtaTemplate: preset.defaultCtaTemplate,
        layoutTheme: {
          ...preset.layoutTheme,
          safeZonePreset: 'affiliate_commerce',
          mainFrameMode: 'split_screen_vertical'
        }
      });
    expect(v2Res.status).toBe(201);
    const createdId = v2Res.body.data.id as string;
    expect(v2Res.body.data.layoutTheme.themeId).toBe('neo_brutalism_swiss');
    expect(v2Res.body.data.layoutTheme.safeZonePreset).toBe('affiliate_commerce');
    expect(v2Res.body.data.layoutTheme.mainFrameMode).toBe('split_screen_vertical');

    // 3. PATCH mengubah intensitas & verifikasi GET
    const patchRes = await request(app)
      .patch(`/api/brand-kits/${createdId}`)
      .set('Cookie', authCookie)
      .send({
        layoutTheme: {
          ...preset.layoutTheme,
          overlayIntensity: 'subtle_native'
        }
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.layoutTheme.overlayIntensity).toBe('subtle_native');

    const listRes = await request(app).get('/api/brand-kits').set('Cookie', authCookie);
    expect(listRes.status).toBe(200);
    expect((listRes.body.data as unknown[]).length).toBeGreaterThanOrEqual(2);

    const m28aFiles = [
      'apps/api/src/services/brand-layout-presets.ts',
      'apps/api/src/services/brand-kit.service.ts',
      'apps/api/src/controllers/brand-kit.controller.ts',
      'apps/api/src/routes/m15.routes.ts',
      'apps/web/utils/brand-layout-canvas.ts',
      'apps/web/pages/brand-kits.vue'
    ];
    for (const rel of m28aFiles) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content.includes('\u2014'), `Em-dash ditemukan di ${rel}`).toBe(false);
    }
  });
});
