import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories } from '../config/storage.js';
import { loadSystemCapabilitySnapshot } from '../services/system-capability-registry.js';

const FUTURE_GAP_BRIEF_SAMPLE = `CREATOR REWARDS BRIEF - MULTI-CHANNEL CLOUD & DUBBING
Footage: Approved folder only https://www.dropbox.com/scl/fo/example
Requirements: Must include AI voiceover dubbing narration in English and export in 4K 60fps.
Platforms: TikTok, Instagram Reels, YouTube Shorts.
Sound: Keep the live audio. No added music.
Length: 8 seconds minimum.
ON SCREEN TEXT REQUIRED: Lowercase, short, one idea per line.
Example: live session sounds unreal 😭
MINIMUM ENGAGEMENT BY VIEWS: TikTok 0.9% under 25K.
Approval: Wait until your video passes 2,000 views. Screen record your video analytics.
YOU WON'T GET PAID IF: You use AI generated covers.`;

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

  it('menjalankan Brief Capability Guard otomatis: fitur M23B berstatus supported & celah baru tercatat ke Radar Fitur', async () => {
    const campRes = await agent.post('/api/campaigns').send({
      title: 'Cloud & Dubbing Future Brief',
      brandOwner: 'Global Studio',
      platformTargets: ['tiktok', 'instagram_reels', 'youtube_shorts'],
      rewardNotes: '30% max payout'
    });
    expect(campRes.status).toBe(201);
    campaignId1 = campRes.body.data.id;

    const uploadRes = await agent
      .post(`/api/campaigns/${campaignId1}/brief/upload`)
      .field('pastedText', FUTURE_GAP_BRIEF_SAMPLE);
    expect(uploadRes.status).toBe(200);

    const audit = uploadRes.body.data.capabilityAudit;
    expect(audit).toBeTruthy();
    expect(audit.gapCount).toBeGreaterThanOrEqual(1);

    const findingMap = new Map<string, { status: string; severity: string }>(
      audit.findings.map((f: { capabilityKey: string; status: string; severity: string }) => [f.capabilityKey, f])
    );
    // Kapabilitas yang sudah selesai di M23B & M24C sekarang berstatus supported
    expect(findingMap.get('instagram_reels_target')?.status).toBe('supported');
    expect(findingMap.get('strict_keep_live_audio_lock')?.status).toBe('supported');
    expect(findingMap.get('lowercase_onscreen_text_bank')?.status).toBe('supported');
    expect(findingMap.get('brief_payout_qualification_gate')?.status).toBe('supported');
    expect(findingMap.get('real_frame_cover_non_ai')?.status).toBe('supported');
    expect(findingMap.get('ai_voiceover_dubbing_tts')?.status).toBe('supported');
    // Celah fitur nyata di luar M23B/M24C tetap terdeteksi sebagai gap/partial & masuk Radar
    expect(findingMap.get('cloud_folder_direct_import')?.status).toBe('gap');
    expect(findingMap.get('export_4k_60fps_preset')?.status).toBe('partial');

    const detailRes = await agent.get(`/api/campaigns/${campaignId1}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.brief.capabilityAudit.readinessScore).toBe(audit.readinessScore);

    const overviewRes = await agent.get('/api/capabilities/overview');
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.summary.discoveredCount).toBeGreaterThanOrEqual(2);
    const cloudInsight = overviewRes.body.data.insights.find(
      (i: { capabilityKey: string }) => i.capabilityKey === 'cloud_folder_direct_import'
    );
    expect(cloudInsight).toBeTruthy();
    expect(cloudInsight.demandCount).toBe(1);
    expect(cloudInsight.sourceCampaigns).toHaveLength(1);
    expect(cloudInsight.sourceCampaigns[0].campaignExists).toBe(true);
  });

  it('mendeduplikasi demandCount saat scan ulang, menghormati status kurasi user, & mengekspor Blueprint Markdown', async () => {
    const reAuditRes = await agent.post(`/api/campaigns/${campaignId1}/brief/audit-capabilities`);
    expect(reAuditRes.status).toBe(200);

    const overview1 = await agent.get('/api/capabilities/overview');
    const cloudInsight1 = overview1.body.data.insights.find(
      (i: { capabilityKey: string }) => i.capabilityKey === 'cloud_folder_direct_import'
    );
    expect(cloudInsight1.demandCount).toBe(1);

    const patchRes = await agent
      .patch(`/api/capabilities/insights/${cloudInsight1.id}`)
      .send({
        status: 'planned',
        targetMilestone: 'M24',
        userNotes: 'Prioritas sinkronisasi Dropbox'
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('planned');
    expect(patchRes.body.data.targetMilestone).toBe('M24');

    const campRes2 = await agent.post('/api/campaigns').send({
      title: 'Konser Akustik Indonesia',
      brandOwner: 'Label Musik ID',
      platformTargets: ['tiktok', 'instagram_reels']
    });
    expect(campRes2.status).toBe(201);
    campaignId2 = campRes2.body.data.id;

    // Uji deteksi dwibahasa (Bahasa Indonesia!) untuk brief musik live + tautan google drive
    const upload2 = await agent
      .post(`/api/campaigns/${campaignId2}/brief/upload`)
      .field(
        'pastedText',
        'Brief pertunjukan live konser akustik untuk Instagram Reels dan TikTok. Unduh bahan dari tautan google drive berikut. Pertahankan audio asli konser tanpa musik tambahan. Gunakan teks huruf kecil semua dan kirim rekam layar analytics setelah 2.000 tayangan.'
      );
    expect(upload2.status).toBe(200);
    expect(upload2.body.data.capabilityAudit.detectedCategory).toBe('music_live_performance');

    const overview2 = await agent.get('/api/capabilities/overview');
    const cloudInsight2 = overview2.body.data.insights.find(
      (i: { capabilityKey: string }) => i.capabilityKey === 'cloud_folder_direct_import'
    );
    expect(cloudInsight2.demandCount).toBe(2);
    expect(cloudInsight2.sourceCampaigns).toHaveLength(2);
    expect(cloudInsight2.status).toBe('planned');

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
    expect(bpRes.body.data.includedCount).toBeGreaterThanOrEqual(3);
    expect(bpRes.body.data.markdown).toContain('cloud_folder_direct_import');
    expect(bpRes.body.data.markdown).toContain('Permintaan:** 2 campaign');

    const delRes = await agent.delete(`/api/capabilities/insights/${manualId}`);
    expect(delRes.status).toBe(200);

    const alertRes = await agent.get('/api/capabilities/alert-summary');
    expect(alertRes.status).toBe(200);
    expect(alertRes.body.data.openDiscoveredCount).toBeGreaterThanOrEqual(1);
  });

  it('menangani edge-case brief sangat singkat tanpa skor palsu 100% & mencegah dead-link saat campaign dihapus', async () => {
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

    const delCamp2 = await agent.delete(`/api/campaigns/${campaignId2}`);
    expect(delCamp2.status).toBe(200);

    const overviewAfterDel = await agent.get('/api/capabilities/overview');
    const cloudInsight = overviewAfterDel.body.data.insights.find(
      (i: { capabilityKey: string }) => i.capabilityKey === 'cloud_folder_direct_import'
    );
    const camp2Ref = cloudInsight.sourceCampaigns.find(
      (s: { campaignId: string }) => s.campaignId === campaignId2
    );
    expect(camp2Ref).toBeTruthy();
    expect(camp2Ref.campaignExists).toBe(false);
  });
});
