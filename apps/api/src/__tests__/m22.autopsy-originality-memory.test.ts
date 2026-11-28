import { spawn } from 'node:child_process';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { env } from '../config/env.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories, resolveSafeStoragePath } from '../config/storage.js';
import { createApp } from '../app.js';
import { computeExploitExploreAllocation } from '../services/ai/edl-director.service.js';
import { parseCompactMetricNumber, parseYoutubeStudioCsv } from '../services/ai/performance-autopsy.service.js';

const app = createApp();
const agent = request.agent(app);

const uniqueEmail = `qa-m22-${Date.now()}@clipstudio.local`;
let campaignId = '';
let clipId = '';
let versionId = '';
const createdTempFiles: string[] = [];

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH, args, { shell: false });
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`FFmpeg gagal (${code})`))));
  });
}

async function generateSyntheticMp4(filename: string, color: string, durationSec: number): Promise<string> {
  ensureStorageDirectories();
  const absPath = resolveSafeStoragePath(`temp/${filename}`);
  await runFfmpeg([
    '-y',
    '-f', 'lavfi', '-i', `color=c=${color}:s=720x1280:d=${durationSec}:r=30`,
    '-f', 'lavfi', '-i', `sine=frequency=440:duration=${durationSec}`,
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '96k', '-shortest',
    absPath
  ]);
  createdTempFiles.push(absPath);
  return absPath;
}

async function uploadRawVideo(absPath: string, originalFilename: string): Promise<string> {
  const buf = fs.readFileSync(absPath);
  const uploadId = `up_m22_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const cRes = await agent
    .post(`/api/campaigns/${campaignId}/media/chunk`)
    .field('uploadId', uploadId)
    .field('chunkIndex', '0')
    .attach('chunk', buf, originalFilename);
  expect(cRes.status).toBe(200);

  const compRes = await agent.post(`/api/campaigns/${campaignId}/media/complete`).send({
    uploadId,
    originalFilename,
    mimeType: 'video/mp4',
    totalChunks: 1,
    assetType: 'raw_video'
  });
  expect(compRes.status).toBe(201);
  return compRes.body.data.id as string;
}

describe('M22 Post-Upload Algorithm Autopsy, Originality Anti-Duplicate Shield & 70/30 Closed-Loop Memory', () => {
  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const hash = await bcrypt.hash('Password123!', 10);
    await prisma.user.create({
      data: { name: 'QA M22 Autopsy Tester', email: uniqueEmail, passwordHash: hash, role: 'admin' }
    });
    const loginRes = await agent.post('/api/auth/login').send({
      email: uniqueEmail,
      password: 'Password123!'
    });
    expect(loginRes.status).toBe(200);

    const campRes = await agent.post('/api/campaigns').send({
      title: 'US M22 Autopsy & 70/30 Memory Campaign',
      brandOwner: 'Kitsch Labs',
      platformTargets: ['tiktok', 'youtube_shorts'],
      rewardNotes: 'Optimize CPM via post-upload autopsy and anti-duplicate shield'
    });
    expect(campRes.status).toBe(201);
    campaignId = campRes.body.data.id;

    const f1 = await generateSyntheticMp4(`m22-src1-${Date.now()}.mp4`, '0x1d4ed8', 6.0);
    const f2 = await generateSyntheticMp4(`m22-src2-${Date.now()}.mp4`, '0xb45309', 5.0);
    await uploadRawVideo(f1, 'main-footage.mp4');
    await uploadRawVideo(f2, 'broll-cutaway.mp4');

    const startRes = await agent.post(`/api/campaigns/${campaignId}/batches`).send({
      targetConfig: {
        platform: 'youtube_shorts',
        countryCode: 'US',
        languageStyle: 'English (US Casual & Punchy)',
        ageGroup: '18-24',
        genderFocus: 'all',
        personaNiche: 'Holiday Creators',
        controversyLevel: 'hot_take',
        hookType: 'curiosity_gap',
        emotionalTrigger: 'Curiosity',
        primaryKpi: 'watch_time',
        editingStyle: 'fast_cut_retention',
        framingMode: 'fit_blur_bg',
        captionStyle: 'hormozi_bold',
        captionOverlapMode: 'auto_skip_embedded',
        initialAudioMode: 'ducking_20',
        batchDiversityMode: 'distinct_moments',
        clipEndingMode: 'complete_story',
        editAssemblyMode: 'cinema_remix',
        colorGrade: 'warm_holiday_film',
        enableCinemaTransitions: true,
        batchCount: 1
      }
    });
    expect(startRes.status).toBe(201);
    const batchId = startRes.body.data.id as string;

    for (let i = 0; i < 60; i += 1) {
      const poll = await agent.get(`/api/batches/${batchId}`);
      expect(poll.status).toBe(200);
      if (poll.body.data.status === 'completed') {
        clipId = poll.body.data.clips[0].id;
        versionId = poll.body.data.clips[0].activeVersion.id;
        break;
      }
      if (poll.body.data.status === 'failed') {
        throw new Error('Batch setup M22 gagal dirender');
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    expect(clipId).toBeTruthy();
  }, 120_000);

  afterAll(async () => {
    for (const f of createdTempFiles) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    if (campaignId) {
      await agent.delete(`/api/campaigns/${campaignId}`).catch(() => {});
    }
    await prisma.user.deleteMany({ where: { email: uniqueEmail } });
  });

  it('menghitung Anti-Duplicate Originality Shield (Visual dHash + Struktur + Audio + Metadata Strip) dan tidak memblokir unduhan', async () => {
    const auditRes = await agent.post(`/api/clips/${clipId}/originality-audit`).send({ versionId });
    expect(auditRes.status).toBe(200);
    const audit = auditRes.body.data;
    expect(audit.metadataStripped).toBe(true);
    expect(audit.visualCheckedAgainstRaw).toBe(true);
    expect(audit.originalityScore).toBeGreaterThanOrEqual(55);
    expect(audit.structuralEditScore).toBeGreaterThanOrEqual(60);
    expect(audit.audioTransformScore).toBeGreaterThanOrEqual(75);
    expect(['low', 'medium', 'high']).toContain(audit.riskLevel);

    // Detail klip mengembalikan originalityAudit ter-cache dan tetap bisa mengunduh MP4 (non-blocking)
    const detailRes = await agent.get(`/api/clips/${clipId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.activeVersion.originalityAudit.originalityScore).toBe(audit.originalityScore);
  });

  it('menjalankan Autopsi 4 Pilar berkorelasi segmen EDL nyata dan menjaga ambang sampel >= 3 video pada Rolling Campaign Playbook', async () => {
    expect(parseCompactMetricNumber('1.2K')).toBe(1200);
    expect(parseCompactMetricNumber('14,5 rb')).toBe(14500);
    expect(parseCompactMetricNumber('0:18')).toBe(18);
    expect(computeExploitExploreAllocation(10, 30)).toEqual({ exploitCount: 7, exploreCount: 3 });
    expect(computeExploitExploreAllocation(5, 30)).toEqual({ exploitCount: 3, exploreCount: 2 });

    // Simpan 1 log gagal hook (views 280, stayedToWatch 42%, drop di detik 1.8s -> Segmen #1)
    const saveRes = await agent.post(`/api/clips/${clipId}/performance`).send({
      versionId,
      platform: 'youtube_shorts',
      sourceMethod: 'manual',
      externalVideoId: 'YT_CLIP_001',
      views: 280,
      stayedToWatchPct: 42,
      avgPctViewed: 54,
      likes: 11,
      comments: 0,
      shares: 1,
      trafficFypPct: 68,
      topCountryCode: 'US',
      retentionDropSec: 1.8,
      estimatedCpmUsd: 1.8
    });
    expect(saveRes.status).toBe(201);
    const autopsy = saveRes.body.data.autopsy;
    expect(autopsy.verdict).toBe('reedit_reupload');
    expect(autopsy.rootCauseCategory).toBe('hook_scroll_stop');
    expect(autopsy.dropSegmentRef).toContain('Segmen #1');
    expect(autopsy.pillars.length).toBe(4);
    expect(JSON.stringify(autopsy)).not.toContain('\u2014');

    // Baru 1 sampel -> maturityLevel WAJIB 'collecting' dan activeGuardrails = 0 (anti-overfitting!)
    const pb1 = saveRes.body.data.playbook;
    expect(pb1.totalSamples).toBe(1);
    expect(pb1.maturityLevel).toBe('collecting');
    expect(pb1.activeGuardrails.length).toBe(0);
  });

  it('melakukan Bulk Upsert CSV YouTube Studio tanpa duplikasi dan mempromosikan aturan kuat setelah >= 3-5 video', async () => {
    const csvSample = [
      'Content,Video title,Views,Stayed to watch (%),Average percentage viewed (%),Average view duration,Likes,Comments added,Shares',
      'Total,,28900,66.0,78.0,0:22,1200,55,140',
      'YT_CLIP_001,"Cinema Trailer Remix #1",310,44.0,55.0,0:10,12,0,1',
      'YT_VID_002,"Slow Intro Test #2",220,41.0,49.0,0:09,6,0,0',
      'YT_VID_003,"Slow Intro Test #3",195,38.0,47.0,0:08,5,0,0',
      'YT_VID_004,"Holiday Flash-Forward Winner #4",14500,79.0,96.0,0:26,640,34,88',
      'YT_VID_005,"Fast Remix Winner #5",13675,76.0,91.0,0:24,537,21,51'
    ].join('\n');

    expect(parseYoutubeStudioCsv(csvSample).length).toBe(5);

    // Import pertama (YT_CLIP_001 di-update, 4 lainnya di-insert -> total 5 sampel!)
    const imp1 = await agent.post(`/api/campaigns/${campaignId}/performance/import-csv`).send({
      csvText: csvSample,
      platform: 'youtube_shorts'
    });
    expect(imp1.status).toBe(200);
    expect(imp1.body.data.totalRowsProcessed).toBe(5);
    expect(imp1.body.data.updatedCount).toBe(1);
    expect(imp1.body.data.insertedCount).toBe(4);
    expect(imp1.body.data.playbook.totalSamples).toBe(5);
    expect(imp1.body.data.playbook.maturityLevel).toBe('proven');
    expect(imp1.body.data.playbook.activeGuardrails.length).toBeGreaterThanOrEqual(1);
    expect(imp1.body.data.playbook.activeGuardrails[0].sampleCount).toBeGreaterThanOrEqual(3);
    expect(imp1.body.data.playbook.explorationRatioPct).toBe(30);

    // Re-import CSV yang sama (evaluasi mingguan) -> 0 baris baru, 5 updated, totalSamples tetap 5!
    const imp2 = await agent.post(`/api/campaigns/${campaignId}/performance/import-csv`).send({
      csvText: csvSample,
      platform: 'youtube_shorts'
    });
    expect(imp2.status).toBe(200);
    expect(imp2.body.data.insertedCount).toBe(0);
    expect(imp2.body.data.updatedCount).toBe(5);
    expect(imp2.body.data.playbook.totalSamples).toBe(5);
  });
});
