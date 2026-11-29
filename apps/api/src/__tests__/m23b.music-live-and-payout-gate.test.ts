import { spawn } from 'node:child_process';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories, resolveSafeStoragePath } from '../config/storage.js';

const MUMFORD_LIVE_BRIEF = `THE CLIP SHIP · LIVE PERFORMANCE BRIEF
Mumford & Sons x Chris Stapleton
Live performance seeding · TikTok · Instagram Reels · YouTube Shorts · Music and theme pages only
Clip the live performance of Mumford & Sons and Chris Stapleton from the approved folder. Every clip should show that this crossover sounds even better live.
QUICK FACTS
Artists: Mumford & Sons with Chris Stapleton
Footage: Approved folder only https://www.dropbox.com/scl/fo/example
Platforms: TikTok · Instagram Reels · YouTube Shorts
Hashtags: #mumfordandsons #chrisstapleton #cmas #performance
Sound: No sound required · keep the live audio
Length: 8 seconds minimum
Audience: Tier 1 majority, Tier 2 accepted · English only
Approval: Submit video analytics after 2,000 views
Max clipper payout: 30% of budget
READ THIS FIRST
Keep the live performance audio. The performance is the point, so don't cover it with music.
SOUND
✔ Keep the original live audio from the clip.
✖ No added music and no trending audio. Nothing on top of the performance.
WHAT TO DO
Cut a clip at least 8 seconds long. Open on the strongest musical moment (the harmonies, the banjo, Chris's voice, the crowd reacting).
ON SCREEN TEXT REQUIRED
Every clip needs text. Lowercase, short, one idea per line. Use these or write your own in the same voice.
ANGLE
EXAMPLE LINES
British invasion of Nashville
The british invasion of nashville was not on my 2026 bingo card 😭
Mumford & sons at the CMAS. i repeat. mumford & sons at the CMAS
Banjos from london meet nashville and it just works
Even better live
This collab sounds even better live
The way their voices blend live 😭
I'm officially naming the Marcus Mumford & Chris Stapleton duo, Mapleton ☠️
CAPTIONS & TAGGING
✔ Use #mumfordandsons #chrisstapleton #cmas #performance on every post.
MINIMUM ENGAGEMENT BY VIEWS
PLATFORM
UNDER 25K
25K to 100K
100K+
TikTok
0.9%
0.8%
0.5%
Instagram Reels
0.9%
0.8%
0.5%
YouTube Shorts
0.8%
0.6%
0.4%
THE RULES
✔ Post from a music or theme page
✔ Keep likes and comments ON
✔ Post each clip once per platform
✖ You add music or trending audio
✖ You use AI generated covers
HOW TO GET APPROVED REQUIRED
Wait until your video passes 2,000 views.
Screen record your video analytics: watch time, all view graphs, and locations.`;

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH, args, { shell: false });
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`FFmpeg gagal (${code})`))));
  });
}

// Buat video konser sintetis 14 detik: detik 0-5 pelan (-34dB), detik 6-11 klimaks chorus keras (-3dB), detik 11-14 pelan lagi
async function generateConcertClimaxMp4(filename: string): Promise<string> {
  ensureStorageDirectories();
  const absPath = resolveSafeStoragePath(`temp/${filename}`);
  await runFfmpeg([
    '-y',
    '-f', 'lavfi', '-i', 'color=c=0x1e293b:s=720x1280:d=14:r=30',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=14',
    '-filter_complex', "[1:a]volume='if(between(t,6,11),0.85,0.03)':eval=frame[aout]",
    '-map', '0:v',
    '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '96k', '-shortest',
    absPath
  ]);
  return absPath;
}

describe('M23B Paket Adaptasi Brief Musik Live Performance & Payout Qualification Gate', () => {
  const app = createApp();
  const agent = request.agent(app);
  const testEmail = `qa-m23b-${Date.now()}@clipstudio.local`;
  let userId = '';
  let campaignId = '';
  let clipId = '';
  const tempFiles: string[] = [];

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();
    const hash = await bcrypt.hash('Password123!', 10);
    const u = await prisma.user.create({
      data: { name: 'QA M23B Music Brief', email: testEmail, passwordHash: hash, role: 'admin' }
    });
    userId = u.id;
    const login = await agent.post('/api/auth/login').send({ email: testEmail, password: 'Password123!' });
    expect(login.status).toBe(200);
  });

  afterAll(async () => {
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    for (const f of tempFiles) {
      if (fs.existsSync(f)) fs.rmSync(f, { force: true });
    }
  });

  it('mengekstrak brief musik live Mumford & Sons lengkap (Instagram Reels, min 8s, strict live audio, bank lowercase, tabel ER payout) dengan skor kesiapan >= 85%', async () => {
    const campRes = await agent.post('/api/campaigns').send({
      title: 'Mumford & Sons x Chris Stapleton Live CMA',
      brandOwner: 'The Clip Ship',
      platformTargets: ['tiktok', 'instagram_reels', 'youtube_shorts'],
      rewardNotes: 'Max 30% of budget, submit after 2,000 views'
    });
    expect(campRes.status).toBe(201);
    campaignId = campRes.body.data.id;

    const upBrief = await agent
      .post(`/api/campaigns/${campaignId}/brief/upload`)
      .field('pastedText', MUMFORD_LIVE_BRIEF);
    expect(upBrief.status).toBe(200);

    const rb = upBrief.body.data.rulebook;
    expect(rb.targetPlatforms).toContain('instagram_reels');
    expect(rb.targetPlatforms).toContain('tiktok');
    expect(rb.targetPlatforms).toContain('youtube_shorts');
    expect(rb.durationRules.minSec).toBe(8);
    expect(rb.contentCategory).toBe('music_live_performance');
    expect(rb.audioPolicy).toBe('strict_keep_original');
    expect(rb.onScreenTextRule?.required).toBe(true);
    expect(rb.onScreenTextRule?.textCase).toBe('lowercase');
    expect(rb.onScreenTextRule?.angleTextBank.length).toBeGreaterThanOrEqual(2);
    expect(rb.payoutQualification?.minViewsToSubmit).toBe(2000);
    expect(rb.payoutQualification?.engagementTiers.length).toBeGreaterThanOrEqual(9);

    const audit = upBrief.body.data.capabilityAudit;
    expect(audit.readinessScore).toBeGreaterThanOrEqual(85);
    expect(audit.criticalPayoutWarnings).toHaveLength(0);

    // Konfirmasi rulebook & pastikan aturan khusus musik/payout tetap terjaga
    const confirmRes = await agent.patch(`/api/campaigns/${campaignId}/brief`).send({
      rulebook: rb,
      confirmedByUser: true
    });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.rulebook.audioPolicy).toBe('strict_keep_original');
    expect(confirmRes.body.data.rulebook.payoutQualification.minViewsToSubmit).toBe(2000);
  });

  it('mendeteksi puncak energi klimaks musik lokal, mengunci audio live 100% + speed 1.0x + ASS lowercase bebas emoji tofu, & Originality Shield Mode Aman Musik', async () => {
    const mp4Path = await generateConcertClimaxMp4(`m23b-concert-${Date.now()}.mp4`);
    tempFiles.push(mp4Path);
    const buf = fs.readFileSync(mp4Path);
    const uploadId = `up_m23b_${Date.now()}`;

    const cRes = await agent
      .post(`/api/campaigns/${campaignId}/media/chunk`)
      .field('uploadId', uploadId)
      .field('chunkIndex', '0')
      .attach('chunk', buf, 'mumford-live-cma.mp4');
    expect(cRes.status).toBe(200);

    const compRes = await agent.post(`/api/campaigns/${campaignId}/media/complete`).send({
      uploadId,
      originalFilename: 'mumford-live-cma.mp4',
      mimeType: 'video/mp4',
      totalChunks: 1,
      assetType: 'raw_video'
    });
    expect(compRes.status).toBe(201);
    const energyPeaks = compRes.body.data.audioDiagnostic?.energyPeaks ?? [];
    expect(energyPeaks.length).toBeGreaterThanOrEqual(1);
    // Puncak utama harus mendeteksi jendela klimaks keras di sekitar detik 5-10
    expect(energyPeaks[0].startSec).toBeGreaterThanOrEqual(4);
    expect(energyPeaks[0].startSec).toBeLessThanOrEqual(10);
    expect(energyPeaks[0].energyScore).toBeGreaterThanOrEqual(80);

    // Jalankan batch pada platform instagram_reels (meski user keliru mengirim ducking_20, brief strict_keep_original WAJIB menguncinya ke 100%!)
    const batchRes = await agent.post(`/api/campaigns/${campaignId}/batches`).send({
      targetConfig: {
        platform: 'instagram_reels',
        countryCode: 'US',
        languageStyle: 'English (US Casual)',
        ageGroup: '18-24',
        genderFocus: 'all',
        personaNiche: 'Live Music Fans',
        controversyLevel: 'safe_edu',
        hookType: 'storytelling',
        emotionalTrigger: 'Awe / Goosebumps',
        primaryKpi: 'shares',
        editingStyle: 'cinematic_story',
        framingMode: 'center_crop',
        captionStyle: 'hormozi_bold',
        captionOverlapMode: 'auto_skip_embedded',
        initialAudioMode: 'ducking_20',
        batchDiversityMode: 'distinct_moments',
        clipEndingMode: 'complete_story',
        editAssemblyMode: 'single_source_clips',
        colorGrade: 'warm_holiday_film',
        enableCinemaTransitions: false,
        batchCount: 1
      }
    });
    expect(batchRes.status).toBe(201);
    const batchId = batchRes.body.data.id as string;

    // Tunggu render selesai
    let batchStatus = 'processing';
    let batchData: { clips?: Array<{ id: string }> } | null = null;
    for (let i = 0; i < 60; i += 1) {
      const st = await agent.get(`/api/batches/${batchId}`);
      batchData = st.body.data;
      batchStatus = st.body.data?.status;
      if (batchStatus === 'completed' || batchStatus === 'partial' || batchStatus === 'failed') break;
      await new Promise((r) => setTimeout(r, 500));
    }
    expect(batchStatus).toBe('completed');
    clipId = batchData?.clips?.[0]?.id ?? '';
    expect(clipId).toBeTruthy();

    const clipDetailRes = await agent.get(`/api/clips/${clipId}`);
    expect(clipDetailRes.status).toBe(200);
    const activeVer = clipDetailRes.body.data.versions[0];
    const edl = activeVer.edl;

    // 1. Kunci Audio Live 100% + Speed 1.0x
    expect(edl.audio.muteOriginal).toBe(false);
    expect(edl.audio.originalVolume).toBe(1);
    expect(edl.audio.intendedPlatformSound).toBe('none');
    expect(edl.segments.every((s: { speed: number }) => s.speed === 1)).toBe(true);

    // 2. Lowercase On-Screen Text + Gaya HookClean + Bebas Emoji Tofu di file subtitles.ass
    expect(edl.hookBanner.textCase).toBe('lowercase');
    expect(edl.hookBanner.displayStyle).toBe('clean_caption');
    const verRow = await prisma.clipVersion.findUnique({ where: { id: activeVer.id } });
    expect(verRow?.outputAssPath).toBeTruthy();
    const assContent = fs.readFileSync(resolveSafeStoragePath(verRow!.outputAssPath!), 'utf8');
    expect(assContent).toContain('Style: HookClean');
    expect(assContent).toContain(',HookClean,,0,0,0,,');
    expect(/\p{Extended_Pictographic}/u.test(assContent)).toBe(false);
    const hookDialogue = assContent.split(/\r?\n/).find((l) => l.includes(',HookClean,,')) ?? '';
    const hookRenderedText = (hookDialogue.split(',,').pop() ?? '').replace(/\\N/g, ' ');
    expect(hookRenderedText).toBe(hookRenderedText.toLowerCase());
    expect(hookRenderedText).toContain('british invasion of nashville');

    // 3. Originality Shield Mode Aman Musik Live (tidak menyarankan ducking/speed)
    expect(activeVer.originalityAudit?.musicLiveSafeMode).toBe(true);
    expect(activeVer.originalityAudit?.audioTransformScore).toBeGreaterThanOrEqual(80);
    expect(activeVer.originalityAudit?.suggestedFixPrompt.toLowerCase()).not.toContain('ducking');

    // 4. Upload Playbook melarang tambahan musik latar
    expect(activeVer.uploadPlaybook?.audioMusicGuide?.platformMixingInstruction.toLowerCase()).toContain('dilarang');

    // 5. Strict Live Audio Guard pada Edit Prompt Patcher (cegah kecelakaan ducking/speed 1.15x!)
    const guardPatchRes = await agent.post(`/api/clips/${clipId}/preview-patch`).send({
      userPrompt: 'kecilkan audio asli ke 15% dan percepat speed 1.15x serta ubah colorGrade ke viral_high_contrast',
      presetCodes: ['duck_original_15']
    });
    expect(guardPatchRes.status).toBe(200);
    expect(guardPatchRes.body.data.hallucinationWarnings.length).toBeGreaterThanOrEqual(1);
    expect(
      guardPatchRes.body.data.hallucinationWarnings.some((w: string) => w.toLowerCase().includes('payout'))
    ).toBe(true);
  }, 60_000);

  it('memvalidasi Gerbang Kelayakan Pencairan Payout (BELUM LOLOS -> LOLOS) sesuai tabel ER & batas 2.000 views', async () => {
    // Kasus 1: 1.500 views & ER 0.67% (< 0.9% untuk Reels <25K) -> BELUM LOLOS
    const failRes = await agent.post(`/api/clips/${clipId}/performance`).send({
      platform: 'instagram_reels',
      views: 1500,
      likes: 8,
      comments: 2,
      shares: 0,
      saves: 0
    });
    expect([200, 201]).toContain(failRes.status);
    const checkFail = failRes.body.data.autopsy.payoutQualificationCheck;
    expect(checkFail?.hasBriefRules).toBe(true);
    expect(checkFail?.eligibleToSubmit).toBe(false);
    expect(checkFail?.viewsPassed).toBe(false);
    expect(checkFail?.engagementPassed).toBe(false);
    expect(checkFail?.requiredMinViews).toBe(2000);
    expect(checkFail?.requiredEngagementRatePct).toBe(0.9);
    // Pastikan saran re-edit Autopsi tidak menyuruh ducking/ubah speed pada brief musik live
    expect(failRes.body.data.autopsy.suggestedReeditPrompt.toLowerCase()).not.toContain('kecilkan audio asli ke 15%');

    // Kasus 2: 3.200 views & ER 1.25% (>= 0.9% untuk Reels <25K) -> LOLOS SYARAT PENCAIRAN
    const passRes = await agent.post(`/api/clips/${clipId}/performance`).send({
      platform: 'instagram_reels',
      views: 3200,
      likes: 30,
      comments: 5,
      shares: 3,
      saves: 2
    });
    expect([200, 201]).toContain(passRes.status);
    const checkPass = passRes.body.data.autopsy.payoutQualificationCheck;
    expect(checkPass?.eligibleToSubmit).toBe(true);
    expect(checkPass?.viewsPassed).toBe(true);
    expect(checkPass?.engagementPassed).toBe(true);
    expect(checkPass?.submissionProofGuide).toContain('rekam layar');
  });
});
