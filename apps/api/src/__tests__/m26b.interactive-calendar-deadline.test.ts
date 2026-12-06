import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { formatStudioPlatformLabel } from '@clip/shared';
import { createApp } from '../app.js';
import { initDatabaseAndRecoverJobs, prisma } from '../config/prisma.js';
import { ensureStorageDirectories } from '../config/storage.js';
import { parseSlotStartMinutes } from '../services/calendar.service.js';
import {
  CURRENT_SYSTEM_VERSION,
  getEngineSpecByKey
} from '../services/system-capability-registry.js';
import {
  buildCalendarIcsContent,
  buildMonthCells,
  buildWeekDays,
  resolveTimeBandFromSlot,
  todayLocalDateKey
} from '../../../web/utils/calendar-grid.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

describe('M26B - Google Calendar Drag & Drop Timeline, Deadline Guard, Collision <2h & .ics Export', () => {
  const app = createApp();
  const qaEmail = `qa-m26b-${Date.now()}@clipstudio.local`;
  let authCookie = '';
  let qaUserId = '';
  let campaignId = '';
  let clipIds: string[] = [];

  beforeAll(async () => {
    ensureStorageDirectories();
    await initDatabaseAndRecoverJobs();

    const hash = await bcrypt.hash('PasswordKuat123!', 10);
    const user = await prisma.user.create({
      data: { name: 'QA M26B Calendar', email: qaEmail, passwordHash: hash, role: 'admin' }
    });
    qaUserId = user.id;

    const loginRes = await request(app).post('/api/auth/login').send({
      email: qaEmail,
      password: 'PasswordKuat123!'
    });
    expect(loginRes.status).toBe(200);
    authCookie = loginRes.headers['set-cookie'][0];

    // Buat 1 campaign Instagram Reels dengan tenggat ketat 2026-12-11
    const campRes = await request(app)
      .post('/api/campaigns')
      .set('Cookie', authCookie)
      .send({
        title: 'QA M26B Reels Deadline',
        brandOwner: 'QA Music Brand',
        platformTargets: ['instagram_reels'],
        deadlineAt: '2026-12-11'
      });
    expect(campRes.status).toBe(201);
    campaignId = campRes.body.data.id;

    const batch = await prisma.generationBatch.create({
      data: {
        campaignId,
        targetConfigJson: JSON.stringify({
          platform: 'instagram_reels',
          countryCode: 'ID',
          languageStyle: 'Santai',
          ageGroup: '18-24',
          personaNiche: 'Kreator',
          controversyLevel: 'neutral',
          hookType: 'curiosity_gap',
          emotionalTrigger: 'Curiosity',
          primaryKpi: 'watch_time',
          editingStyle: 'fast_cut_retention',
          framingMode: 'center_crop',
          captionStyle: 'hormozi_bold',
          initialAudioMode: 'original_normalized',
          batchDiversityMode: 'distinct_moments',
          batchCount: 3
        }),
        requestedCount: 3,
        status: 'completed'
      }
    });

    // Buat 3 klip ready (skor 90, 84, 78) untuk menguji kapasitas deadline & bentrok jam
    for (let idx = 0; idx < 3; idx++) {
      const clip = await prisma.clip.create({
        data: {
          batchId: batch.id,
          sequenceIndex: idx + 1,
          angleTitle: `Angle Reels #${idx + 1}`,
          isApproved: idx === 0,
          status: 'ready',
          publishStatus: 'unscheduled'
        }
      });
      const ver = await prisma.clipVersion.create({
        data: {
          clipId: clip.id,
          versionNumber: 1,
          edlJson: JSON.stringify({
            schemaVersion: '1.1',
            aspectRatio: '9:16',
            framingMode: 'center_crop',
            resolution: { width: 1080, height: 1920, fps: 30 },
            segments: [{ mediaAssetId: 'm1', startSec: 0, endSec: 15 }],
            audio: { originalVolume: 1, muteOriginal: false, normalizeLufs: -14, intendedPlatformSound: 'original' },
            hookBanner: { enabled: false, text: '', startSec: 0, endSec: 3 },
            captions: { enabled: false, style: 'clean_caption', safeZonePreset: 'tiktok_9_16' }
          }),
          actualDurationSec: 15,
          viralScoreTotal: 90 - idx * 6,
          briefCompliance: 'pass',
          uploadPlaybookJson: JSON.stringify({
            audioMusicGuide: {
              renderedAudioState: 'Original 100%',
              recommendedMusicVibe: 'Live',
              bpmRange: '110-120 BPM',
              platformMixingInstruction: 'Biarkan audio asli'
            },
            titleOptions: [`Judul Reels #${idx + 1}`, 'Alt 2', 'Alt 3'],
            captionDescription: 'Caption uji #qa',
            hashtags: { mandatory: ['#qa'], niche: ['#reels'], broad: ['#fyp'] },
            optimalSchedule: {
              timezone: 'Asia/Jakarta (WIB)',
              bestDays: ['Kamis', 'Jumat'],
              bestTimeSlots: ['19:00-21:00 WIB', '12:30-14:30 WIB'],
              rationale: 'Prime time'
            },
            engagementToolkit: {
              pinnedComments: ['Komen dong!'],
              first15MinChecklist: ['Balas komentar'],
              coverFrameSec: 2
            }
          })
        }
      });
      await prisma.clip.update({
        where: { id: clip.id },
        data: { activeVersionId: ver.id }
      });
      clipIds.push(clip.id);
    }
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: qaUserId } });
  });

  it('menghormati tenggat campaign pada Auto-Schedule (respectDeadline=true) dan melaporkan klip yang tidak muat', async () => {
    // Mulai 2026-12-10 sampai tenggat 2026-12-11 (2 hari) dengan max 1 klip/hari => muat 2 klip, 1 klip tidak muat!
    const autoRes = await request(app)
      .post('/api/calendar/auto-schedule')
      .set('Cookie', authCookie)
      .send({
        campaignId,
        startDate: '2026-12-10',
        maxPerPlatformPerDay: 1,
        respectDeadline: true
      });

    expect(autoRes.status).toBe(200);
    expect(autoRes.body.data.scheduledCount).toBe(2);
    expect(autoRes.body.data.skippedPastDeadlineCount).toBe(1);
    expect(autoRes.body.data.deadlineWarning).toContain('1 klip belum muat sebelum tenggat campaign');

    const calRes = await request(app)
      .get(`/api/calendar?campaignId=${campaignId}`)
      .set('Cookie', authCookie);
    expect(calRes.status).toBe(200);
    expect(calRes.body.data.campaigns[0].deadlineDate).toBe('2026-12-11');
    expect(calRes.body.data.summary.scheduledCount).toBe(2);
    expect(calRes.body.data.summary.unscheduledCount).toBe(1);
    expect(calRes.body.data.summary.afterDeadlineCount).toBe(0);
  });

  it('mendeteksi bentrok jam < 2 jam, klip melewati deadline, dan membuat checkpoint evaluasi H+1/H+3/H+7 untuk klip tayang', async () => {
    // 1. Jadwalkan klip #1 (19:00 WIB) dan klip #2 (20:00 WIB) pada tanggal sama 2026-12-10 -> bentrok 60 menit (< 2 jam)
    await request(app)
      .patch(`/api/clips/${clipIds[0]}/schedule`)
      .set('Cookie', authCookie)
      .send({
        scheduledDate: '2026-12-10',
        scheduledSlot: '19:00-21:00 WIB',
        publishStatus: 'published'
      });

    await request(app)
      .patch(`/api/clips/${clipIds[1]}/schedule`)
      .set('Cookie', authCookie)
      .send({
        scheduledDate: '2026-12-10',
        scheduledSlot: '20:00-21:30 WIB',
        publishStatus: 'scheduled'
      });

    // 2. Jadwalkan klip #3 melewati deadline (2026-12-13 > 2026-12-11)
    await request(app)
      .patch(`/api/clips/${clipIds[2]}/schedule`)
      .set('Cookie', authCookie)
      .send({
        scheduledDate: '2026-12-13',
        scheduledSlot: '12:30-14:30 WIB',
        publishStatus: 'scheduled'
      });

    const calRes = await request(app)
      .get(`/api/calendar?campaignId=${campaignId}`)
      .set('Cookie', authCookie);
    expect(calRes.status).toBe(200);

    const { summary, items, evaluationCheckpoints } = calRes.body.data;
    expect(summary.collisionCount).toBe(2);
    expect(summary.afterDeadlineCount).toBe(1);
    expect(summary.evaluationCheckpointsCount).toBe(3);

    const clip1 = items.find((i: { clipId: string }) => i.clipId === clipIds[0]);
    const clip2 = items.find((i: { clipId: string }) => i.clipId === clipIds[1]);
    const clip3 = items.find((i: { clipId: string }) => i.clipId === clipIds[2]);

    expect(clip1.hasTimeCollision).toBe(true);
    expect(clip1.collisionNote).toContain('Instagram Reels (9:16)');
    expect(clip2.hasTimeCollision).toBe(true);
    expect(clip3.hasTimeCollision).toBe(false);
    expect(clip3.isAfterDeadline).toBe(true);

    // Checkpoint H+1 (2026-12-11), H+3 (2026-12-13), H+7 (2026-12-17)
    expect(evaluationCheckpoints.map((c: { label: string; targetDate: string }) => `${c.label}:${c.targetDate}`)).toEqual([
      'H+1:2026-12-11',
      'H+3:2026-12-13',
      'H+7:2026-12-17'
    ]);
  });

  it('memvalidasi helper grid Google Calendar, parser jam, label platform, ekspor .ics, Registry v2.11.0-M26B & bebas em-dash', () => {
    expect(formatStudioPlatformLabel('instagram_reels')).toBe('Instagram Reels (9:16)');
    expect(formatStudioPlatformLabel('tiktok_shop')).toBe('TikTok Shop Affiliate');
    expect(parseSlotStartMinutes('19:00-21:00 WIB')).toBe(1140);
    expect(parseSlotStartMinutes('08.30')).toBe(510);
    expect(parseSlotStartMinutes('Fleksibel')).toBeNull();

    expect(todayLocalDateKey(new Date(2026, 11, 6, 1, 15, 0))).toBe('2026-12-06');
    expect(buildWeekDays('2026-12-06', '2026-12-06')).toHaveLength(7);
    expect(buildWeekDays('2026-12-06', '2026-12-06')[0].dateKey).toBe('2026-11-30');
    expect(buildMonthCells('2026-12-06', '2026-12-06').length).toBeGreaterThanOrEqual(35);
    expect(resolveTimeBandFromSlot('08:30-10:30 WIB')).toBe('morning');
    expect(resolveTimeBandFromSlot('13:00 WIB')).toBe('afternoon');
    expect(resolveTimeBandFromSlot('19:30 WIB')).toBe('evening');

    const ics = buildCalendarIcsContent(
      [
        {
          clipId: 'c1',
          angleTitle: 'Hook Viral',
          campaignTitle: 'Brand X',
          platformLabel: 'IG Reels',
          scheduledDate: '2026-12-10',
          scheduledSlot: '19:00-21:00 WIB',
          publishStatus: 'Terjadwal',
          viralScoreTotal: 88,
          calendarNote: 'Pakai sound #1'
        }
      ],
      [{ id: 'camp1', title: 'Brand X', deadlineDate: '2026-12-11' }]
    );
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:[Upload IG Reels] Hook Viral');
    expect(ics).toContain('SUMMARY:[BATAS CAMPAIGN] Brand X');
    expect(ics).toContain('END:VCALENDAR');

    expect(CURRENT_SYSTEM_VERSION).toMatch(/^v2\.\d+\.\d+-M2\d/);
    expect(getEngineSpecByKey('interactive_drag_drop_calendar')?.status).toBe('supported');

    const filesToCheck = [
      'apps/api/src/services/calendar.service.ts',
      'apps/web/utils/calendar-grid.ts',
      'apps/web/components/calendar/CalendarQuickMoveModal.vue',
      'apps/web/components/calendar/CalendarDeadlineGuardModal.vue',
      'apps/web/pages/calendar.vue'
    ];
    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content.includes('\u2014'), `Em-dash terdeteksi di ${rel}`).toBe(false);
    }
  });
});
