import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories } from '../config/storage.js';
import { loadSystemCapabilitySnapshot } from '../services/system-capability-registry.js';

const MUSIC_LIVE_BRIEF_SAMPLE = `THE CLIP SHIP · LIVE PERFORMANCE BRIEF
Mumford & Sons x Chris Stapleton
Live performance seeding · TikTok · Instagram Reels · YouTube Shorts · Music and theme pages only
Clip the live performance of Mumford & Sons and Chris Stapleton from the approved folder. Every clip should show that this crossover sounds even better live.
Footage: Approved folder only https://www.dropbox.com/scl/fo/example
Hashtags: #mumfordandsons #chrisstapleton #cmas #performance
Sound: No sound required · keep the live audio. No added music and no trending audio.
Length: 8 seconds minimum. Open on the strongest musical moment (the harmonies, the banjo, crowd reacting).
ON SCREEN TEXT REQUIRED: Lowercase, short, one idea per line.
Example: The british invasion of nashville was not on my 2026 bingo card 😭
Example: I'm officially naming them Mapleton ☠️
MINIMUM ENGAGEMENT BY VIEWS: TikTok 0.9% under 25K, YouTube Shorts 0.8% under 25K.
Approval: Wait until your video passes 2,000 views. Screen record your video analytics.
YOU WON'T GET PAID IF: You add music or trending audio. You use AI generated covers.`;

describe('M23A Brief Capability Guard & Self-Evolving Feature Insight Radar', () => {
  const app = createApp();
  const agent = request.agent(app);
  const testEmail = `qa-m23a-${Date.now()}@clipstudio.local`;
  let userId = '';
  let campaignId1 = '';
  let campaignId2 = '';
  let campaignId3 = '';

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();
    const hash = await bcrypt.hash('Password123!', 10);
    const createdUser = await prisma.user.create({
      data: { name: 'QA M23A Capability', email: testEmail, passwordHash: hash, role: 'admin' }
    });
    userId = createdUser.id;

    const loginRes = await agent.post('/api/auth/login').send({
      email: testEmail,
      password: 'Password123!'
    });
    expect(loginRes.status).toBe(200);
  });

  afterAll(async () => {
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  it('mengindeks katalog modul dokumentasi nyata dari .agents/menu-docs/README.md', () => {
    const snapshot = loadSystemCapabilitySnapshot(true);
    expect(snapshot.docsRootAvailable).toBe(true);
    expect(snapshot.docsIndexedCount).toBeGreaterThanOrEqual(16);
    expect(snapshot.engineSpecs.length).toBeGreaterThanOrEqual(10);
    const hasM23aDoc = snapshot.docModules.some((m) => m.id === 'radar-kapabilitas-fitur');
    expect(hasM23aDoc).toBe(true);
  });

  it('menjalankan Brief Capability Guard otomatis saat upload brief musik live & mencatat gap ke Radar Fitur', async () => {
    const campRes = await agent.post('/api/campaigns').send({
      title: 'Mumford & Sons Live CMA',
      brandOwner: 'The Clip Ship',
      platformTargets: ['tiktok', 'youtube_shorts'],
      rewardNotes: '30% max payout'
    });
    expect(campRes.status).toBe(201);
    campaignId1 = campRes.body.data.id;

    const uploadRes = await agent
      .post(`/api/campaigns/${campaignId1}/brief/upload`)
      .field('pastedText', MUSIC_LIVE_BRIEF_SAMPLE);
    expect(uploadRes.status).toBe(200);

    const audit = uploadRes.body.data.capabilityAudit;
    expect(audit).toBeTruthy();
    expect(audit.detectedCategory).toBe('music_live_performance');
    expect(audit.readinessVerdict).toBe('needs_upgrade');
    expect(audit.readinessScore).toBeLessThan(65);
    expect(audit.gapCount).toBeGreaterThanOrEqual(3);
    expect(audit.criticalPayoutWarnings.length).toBeGreaterThanOrEqual(2);

    const findingMap = new Map<string, { status: string; severity: string }>(
      audit.findings.map((f: { capabilityKey: string; status: string; severity: string }) => [f.capabilityKey, f])
    );
    expect(findingMap.get('instagram_reels_target')?.status).toBe('gap');
    expect(findingMap.get('strict_keep_live_audio_lock')?.severity).toBe('critical');
    expect(findingMap.get('music_energy_peak_detector')?.status).toBe('gap');
    expect(findingMap.get('lowercase_onscreen_text_bank')?.severity).toBe('critical');
    expect(findingMap.get('brief_payout_qualification_gate')?.status).toBe('gap');
    expect(findingMap.get('real_frame_cover_non_ai')?.status).toBe('supported');

    const detailRes = await agent.get(`/api/campaigns/${campaignId1}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.brief.capabilityAudit.readinessScore).toBe(audit.readinessScore);

    const overviewRes = await agent.get('/api/capabilities/overview');
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.summary.discoveredCount).toBeGreaterThanOrEqual(5);
    const reelsInsight = overviewRes.body.data.insights.find(
      (i: { capabilityKey: string }) => i.capabilityKey === 'instagram_reels_target'
    );
    expect(reelsInsight).toBeTruthy();
    expect(reelsInsight.demandCount).toBe(1);
    expect(reelsInsight.sourceCampaigns).toHaveLength(1);
    expect(reelsInsight.sourceCampaigns[0].campaignExists).toBe(true);
  });

  it('mendeduplikasi demandCount saat scan ulang, menghormati status kurasi user, & mengekspor Blueprint Markdown', async () => {
    const reAuditRes = await agent.post(`/api/campaigns/${campaignId1}/brief/audit-capabilities`);
    expect(reAuditRes.status).toBe(200);

    const overview1 = await agent.get('/api/capabilities/overview');
    const reelsInsight1 = overview1.body.data.insights.find(
      (i: { capabilityKey: string }) => i.capabilityKey === 'instagram_reels_target'
    );
    expect(reelsInsight1.demandCount).toBe(1);

    const patchRes = await agent
      .patch(`/api/capabilities/insights/${reelsInsight1.id}`)
      .send({
        status: 'planned',
        targetMilestone: 'M23B',
        userNotes: 'Prioritas Pilar B minggu ini'
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('planned');
    expect(patchRes.body.data.targetMilestone).toBe('M23B');

    const campRes2 = await agent.post('/api/campaigns').send({
      title: 'Konser Akustik Indonesia',
      brandOwner: 'Label Musik ID',
      platformTargets: ['tiktok', 'youtube_shorts']
    });
    expect(campRes2.status).toBe(201);
    campaignId2 = campRes2.body.data.id;

    // Uji deteksi dwibahasa (Bahasa Indonesia!) untuk brief musik live
    const upload2 = await agent
      .post(`/api/campaigns/${campaignId2}/brief/upload`)
      .field(
        'pastedText',
        'Brief pertunjukan live konser akustik untuk Instagram Reels dan TikTok. Pertahankan audio asli konser tanpa musik tambahan. Gunakan teks huruf kecil semua dan tunggu setelah 2.000 tayangan sebelum kirim rekam layar analytics.'
      );
    expect(upload2.status).toBe(200);
    expect(upload2.body.data.capabilityAudit.detectedCategory).toBe('music_live_performance');

    const overview2 = await agent.get('/api/capabilities/overview');
    const reelsInsight2 = overview2.body.data.insights.find(
      (i: { capabilityKey: string }) => i.capabilityKey === 'instagram_reels_target'
    );
    expect(reelsInsight2.demandCount).toBe(2);
    expect(reelsInsight2.sourceCampaigns).toHaveLength(2);
    expect(reelsInsight2.status).toBe('planned');

    // Uji manual insight + 409 duplikat + ekspor blueprint + hapus
    const manualRes = await agent.post('/api/capabilities/insights').send({
      capabilityKey: 'spotify_canvas_loop_export',
      title: 'Ekspor Loop 8 Detik Spotify Canvas',
      category: 'visual',
      severity: 'medium',
      gapSummary: 'Belum ada preset loop mulus 8 detik untuk Spotify Canvas.',
      proposedSolution: 'Tambahkan preset ekspor loop crossfade 8 detik tanpa audio.',
      targetMilestone: 'M24'
    });
    expect(manualRes.status).toBe(201);
    const manualId = manualRes.body.data.id;

    const dupRes = await agent.post('/api/capabilities/insights').send({
      capabilityKey: 'spotify_canvas_loop_export',
      title: 'Duplikat Spotify Canvas',
      gapSummary: 'Duplikat test',
      proposedSolution: 'Duplikat test'
    });
    expect(dupRes.status).toBe(409);

    const bpRes = await agent.post('/api/capabilities/export-blueprint').send({});
    expect(bpRes.status).toBe(200);
    expect(bpRes.body.data.includedCount).toBeGreaterThanOrEqual(5);
    expect(bpRes.body.data.markdown).toContain('instagram_reels_target');
    expect(bpRes.body.data.markdown).toContain('Permintaan:** 2 campaign');

    const delRes = await agent.delete(`/api/capabilities/insights/${manualId}`);
    expect(delRes.status).toBe(200);

    const alertRes = await agent.get('/api/capabilities/alert-summary');
    expect(alertRes.status).toBe(200);
    expect(alertRes.body.data.criticalCount).toBeGreaterThanOrEqual(1);
  });

  it('menangani edge-case brief sangat singkat tanpa skor palsu 100% & mencegah dead-link saat campaign dihapus', async () => {
    // 1. Brief terlalu pendek (< 25 karakter) -> tidak boleh 100% dan tidak boleh mempolusi backlog
    const campRes3 = await agent.post('/api/campaigns').send({
      title: 'Brief Singkat Uji',
      platformTargets: ['tiktok']
    });
    expect(campRes3.status).toBe(201);
    campaignId3 = campRes3.body.data.id;

    const shortUpload = await agent
      .post(`/api/campaigns/${campaignId3}/brief/upload`)
      .field('pastedText', 'Brief pendek saja');
    expect(shortUpload.status).toBe(200);
    expect(shortUpload.body.data.capabilityAudit.readinessScore).toBe(70);
    expect(shortUpload.body.data.capabilityAudit.readinessVerdict).toBe('ready_with_caution');
    expect(shortUpload.body.data.insightsSyncedCount).toBe(0);

    // 2. Hapus Campaign 2 -> pastikan sumber campaign di Radar Fitur bertanda campaignExists=false (zero dead link!)
    const delCamp2 = await agent.delete(`/api/campaigns/${campaignId2}`);
    expect(delCamp2.status).toBe(200);

    const overviewAfterDel = await agent.get('/api/capabilities/overview');
    const reelsInsight = overviewAfterDel.body.data.insights.find(
      (i: { capabilityKey: string }) => i.capabilityKey === 'instagram_reels_target'
    );
    const camp2Ref = reelsInsight.sourceCampaigns.find(
      (s: { campaignId: string }) => s.campaignId === campaignId2
    );
    expect(camp2Ref).toBeTruthy();
    expect(camp2Ref.campaignExists).toBe(false);
  });
});
