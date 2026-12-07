import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { BriefRulebookSchema, EdlSchema, type BriefRulebook, type TargetConfig, type WordTimestamp } from '@clip/shared';
import { env } from '../config/env.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import {
  buildHeuristicMultiVariantEdls,
  classifyRawSources,
  type DirectorRawSource
} from '../services/ai/edl-director.service.js';
import {
  getGeminiWaterfallModels,
  rankDiscoveredGeminiModels
} from '../services/ai/llm-json.adapter.js';
import { renderEdlToMp4 } from '../services/media/edl-renderer.service.js';
import { detectEmbeddedSubtitlesLocalHeuristic } from '../services/media/embedded-caption-detector.service.js';
import { probeMediaAsset } from '../services/media/media-probe.service.js';

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH, args, { shell: false });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg test helper gagal (${code}): ${stderr.slice(-300)}`));
    });
  });
}

function sampleCenterPixelRgb(absPath: string, atSec: number): Promise<[number, number, number]> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      env.FFMPEG_PATH,
      [
        '-v', 'error',
        '-ss', atSec.toFixed(2),
        '-i', absPath,
        '-frames:v', '1',
        '-vf', 'scale=16:16:flags=fast_bilinear',
        '-pix_fmt', 'rgb24',
        '-f', 'rawvideo',
        'pipe:1'
      ],
      { shell: false }
    );
    const chunks: Buffer[] = [];
    proc.stdout.on('data', (d: Buffer) => chunks.push(d));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code !== 0) return reject(new Error(`Pixel probe gagal (${code})`));
      const buf = Buffer.concat(chunks);
      const centerOff = (8 * 16 + 8) * 3;
      resolve([buf[centerOff] ?? 0, buf[centerOff + 1] ?? 0, buf[centerOff + 2] ?? 0]);
    });
  });
}

function makeWords(text: string, stepSec = 0.45): WordTimestamp[] {
  return text.split(/\s+/).map((word, idx) => ({
    word,
    startSec: Math.round(idx * stepSec * 100) / 100,
    endSec: Math.round((idx * stepSec + stepSec * 0.8) * 100) / 100
  }));
}

const TEST_UPLOAD_REL = 'uploads/test-m29a';
const TEST_BATCH_ID = 'test-m29a-batch';

const sampleTargetConfig: TargetConfig = {
  platform: 'tiktok',
  countryCode: 'US',
  languageStyle: 'en_casual',
  ageGroup: '18-24',
  personaNiche: 'tech_gadgets',
  controversyLevel: 'medium',
  hookType: 'pattern_interrupt',
  emotionalTrigger: 'curiosity',
  primaryKpi: 'watch_time',
  editingStyle: 'fast_paced',
  framingMode: 'center_crop',
  initialAudioMode: 'original_normalized',
  captionStyle: 'hormozi_bold',
  batchCount: 3,
  batchDiversityMode: 'distinct_moments',
  clipEndingMode: 'complete_story',
  editAssemblyMode: 'cinema_remix',
  colorGrade: 'viral_high_contrast',
  enableCinemaTransitions: true,
  captionOverlapMode: 'auto_skip_embedded',
  sfxPack: 'off'
};

const samsungLikeRulebook: BriefRulebook = BriefRulebookSchema.parse({
  campaignGoal: 'Promote Galaxy Z Fold8 ultra-thin foldable screen',
  targetPlatforms: ['tiktok', 'youtube_shorts'],
  durationRules: { minSec: 15, maxSec: 60, idealSec: 30 },
  mandatoryDos: ['Show phone unfolding', 'Only use approved library footage'],
  strictDonts: ['No external unapproved clips'],
  requiredHashtags: ['#GalaxyZFold8', '#SamsungPartner'],
  requiredMentions: ['@samsungmobileus'],
  brandTone: 'authentic_creator',
  contentCategory: 'product_ugc',
  audioPolicy: 'flexible',
  visualSourceMode: 'approved_footage_only',
  aiVisualPolicy: 'forbidden_no_ai'
});

afterAll(() => {
  const uploadDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
  const renderDir = resolveSafeStoragePath(`renders/${TEST_BATCH_ID}`);
  if (fs.existsSync(uploadDir)) fs.rmSync(uploadDir, { recursive: true, force: true });
  if (fs.existsSync(renderDir)) fs.rmSync(renderDir, { recursive: true, force: true });
});

describe('M29A: BYOK Auto-Discovery, Story-Coherent A-Roll + L-Cut B-Roll & Local Subtitle Detector', () => {
  it('ranks live Gemini models accurately and waterfalls invalid default model like gemini-3.5-flash', () => {
    const ranked = rankDiscoveredGeminiModels([
      'models/gemini-2.5-pro',
      'models/gemini-2.5-flash-tts',
      'models/gemini-2.5-flash-image',
      'models/text-embedding-004',
      'models/gemini-2.0-flash',
      'models/gemini-2.5-flash',
      'models/gemini-2.0-flash-lite'
    ]);

    expect(ranked[0]).toBe('gemini-2.5-flash');
    expect(ranked[1]).toBe('gemini-2.0-flash');
    expect(ranked).not.toContain('gemini-2.5-flash-tts');
    expect(ranked).not.toContain('gemini-2.5-flash-image');
    expect(ranked).not.toContain('text-embedding-004');

    const waterfall = getGeminiWaterfallModels('gemini-3.5-flash', ranked);
    expect(waterfall[0]).toBe('gemini-3.5-flash');
    expect(waterfall[1]).toBe('gemini-2.5-flash');
    expect(waterfall[2]).toBe('gemini-2.0-flash');
  });

  it('keeps 1 single speaking creator per clip (0 voice collision) and overlays visual-only B-Roll cutaways', () => {
    const speech1 =
      'Here is why the Galaxy Z Fold8 feels thinner than my regular phone every single day when I open apps side by side for work and editing.';
    const speech2 =
      'Everyone asked whether the foldable crease disappears outdoors so I tested the Galaxy Z Fold8 in direct sunlight for seven straight days.';
    const speech3 =
      'Stop buying bulky tablets because this pocketable foldable screen runs two full workflows at once without slowing down your battery life.';

    const rawVideos: DirectorRawSource[] = [
      { id: 'creator-1', originalFilename: 'ZF8U-FINAL.mov', durationSec: 32, transcript: { text: speech1, words: makeWords(speech1) }, silences: [] },
      { id: 'creator-2', originalFilename: 'thepacman82.mp4', durationSec: 28, transcript: { text: speech2, words: makeWords(speech2) }, silences: [] },
      { id: 'creator-3', originalFilename: 'kristheorin.mp4', durationSec: 30, transcript: { text: speech3, words: makeWords(speech3) }, silences: [] },
      { id: 'broll-1', originalFilename: 'Fold8_Product_Spin.mp4', durationSec: 12, transcript: null, silences: [] },
      { id: 'broll-2', originalFilename: 'Fold8_Unfold_Macro.mp4', durationSec: 10, transcript: null, silences: [] }
    ];

    const classified = classifyRawSources(rawVideos);
    expect(classified.aRollCreators.map((c) => c.id).sort()).toEqual(['creator-1', 'creator-2', 'creator-3']);
    expect(classified.bRollVisuals.map((b) => b.id).sort()).toEqual(['broll-1', 'broll-2']);

    const drafts = buildHeuristicMultiVariantEdls({
      mediaAssetId: rawVideos[0].id,
      mediaDurationSec: rawVideos[0].durationSec,
      rawVideos,
      rulebook: samsungLikeRulebook,
      targetConfig: sampleTargetConfig,
      silences: []
    });

    expect(drafts).toHaveLength(3);

    const assignedCreators = new Set<string>();
    for (const draft of drafts) {
      const uniqueSegMediaIds = Array.from(new Set(draft.edl.segments.map((s) => s.mediaAssetId)));
      // Setiap klip wajib punya TEPAT 1 kreator berbicara pada segments[] (0 tabrakan suara lintas kreator!)
      expect(uniqueSegMediaIds).toHaveLength(1);
      expect(['creator-1', 'creator-2', 'creator-3']).toContain(uniqueSegMediaIds[0]);
      assignedCreators.add(uniqueSegMediaIds[0]);

      // True L-Cut B-Roll harus berasal khusus dari bRollVisuals
      expect(draft.edl.bRollCutaways.length).toBeGreaterThanOrEqual(2);
      for (const cut of draft.edl.bRollCutaways) {
        expect(['broll-1', 'broll-2']).toContain(cut.mediaAssetId);
        expect(cut.timelineEndSec).toBeGreaterThan(cut.timelineStartSec);
      }

      // Hook tidak boleh klise generik melainkan spesifik produk brief
      expect(draft.edl.hookBanner.text.toLowerCase()).toContain('galaxy');
      expect(draft.edl.hookBanner.text.toLowerCase()).not.toContain('behind the scenes nobody expected');
    }

    // Semua 3 variasi menggunakan 3 kreator yang berbeda
    expect(assignedCreators.size).toBe(3);
  });

  it('still performs multi-video cinema montage when ALL raw sources are visual-only (0 spoken creators)', () => {
    const rawVideos: DirectorRawSource[] = [
      { id: 'broll-a', originalFilename: 'Macro1.mp4', durationSec: 18, transcript: null, silences: [] },
      { id: 'broll-b', originalFilename: 'Macro2.mp4', durationSec: 16, transcript: null, silences: [] },
      { id: 'broll-c', originalFilename: 'Macro3.mp4', durationSec: 15, transcript: null, silences: [] }
    ];

    const drafts = buildHeuristicMultiVariantEdls({
      mediaAssetId: rawVideos[0].id,
      mediaDurationSec: rawVideos[0].durationSec,
      rawVideos,
      rulebook: samsungLikeRulebook,
      targetConfig: { ...sampleTargetConfig, batchCount: 2 },
      silences: []
    });

    expect(drafts).toHaveLength(2);
    for (const draft of drafts) {
      const uniqueSegMediaIds = new Set(draft.edl.segments.map((s) => s.mediaAssetId));
      expect(uniqueSegMediaIds.size).toBeGreaterThanOrEqual(2);
    }
  });

  it(
    'renders a real 1080x1920 MP4 with True L-Cut B-Roll overlay while keeping A-Roll audio 100% continuous',
    async () => {
      const uploadAbsDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
      fs.mkdirSync(uploadAbsDir, { recursive: true });

      const aRollRel = `${TEST_UPLOAD_REL}/aroll-green.mp4`;
      const bRollRel = `${TEST_UPLOAD_REL}/broll-orange.mp4`;
      const aRollAbs = resolveSafeStoragePath(aRollRel);
      const bRollAbs = resolveSafeStoragePath(bRollRel);

      // A-Roll: 6s hijau + audio sine 440Hz
      await runFfmpeg([
        '-y',
        '-f', 'lavfi', '-i', 'color=c=0x10B981:s=360x640:r=30:d=6',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k',
        aRollAbs
      ]);

      // B-Roll: 4s oranye TANPA audio (visual-only)
      await runFfmpeg([
        '-y',
        '-f', 'lavfi', '-i', 'color=c=0xF97316:s=360x640:r=30:d=4',
        '-an',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        bRollAbs
      ]);

      const edl = EdlSchema.parse({
        schemaVersion: '1.1',
        aspectRatio: '9:16',
        framingMode: 'center_crop',
        resolution: { width: 1080, height: 1920, fps: 30 },
        segments: [
          {
            mediaAssetId: 'aroll-1',
            startSec: 0,
            endSec: 6,
            zoom: 1.0,
            cropX: 'center',
            transition: 'cut',
            transitionDurationSec: 0.3,
            speed: 1.0,
            motion: 'none'
          }
        ],
        bRollCutaways: [
          {
            mediaAssetId: 'broll-1',
            sourceStartSec: 0.5,
            sourceEndSec: 2.5,
            timelineStartSec: 2.0,
            timelineEndSec: 4.0,
            zoom: 1.04
          }
        ],
        audio: {
          originalVolume: 1.0,
          muteOriginal: false,
          normalizeLufs: -14,
          intendedPlatformSound: 'none',
          sfxPack: 'off',
          sfxVolume: 0.35,
          sfxCues: []
        },
        hookBanner: { enabled: false, text: '', startSec: 0, endSec: 2, position: 'top_safe_zone' },
        captions: { enabled: false, style: 'off', fontFamily: 'Segoe UI', safeZonePreset: 'tiktok_9_16', verticalOffsetPct: 68, overrides: [] },
        supportingOverlays: { watermarkAssetId: null, watermarkPosition: 'top_left_safe', watermarkOpacity: 0.85, outroAssetId: null },
        complianceOverlays: { ctaText: '', ctaStartSec: 0, disclosureText: '' },
        colorGrade: 'natural',
        cinemaSfx: false
      });

      const rendered = await renderEdlToMp4({
        batchId: TEST_BATCH_ID,
        clipId: 'clip-lcut',
        versionNumber: 1,
        edl,
        sources: [
          { id: 'aroll-1', filePath: aRollRel, durationSec: 6, hasAudio: true, words: [] },
          { id: 'broll-1', filePath: bRollRel, durationSec: 4, hasAudio: false, words: [] }
        ]
      });

      const outAbs = resolveSafeStoragePath(rendered.outputVideoRelPath);
      expect(fs.existsSync(outAbs)).toBe(true);
      expect(rendered.actualDurationSec).toBeGreaterThanOrEqual(5.5);
      expect(rendered.actualDurationSec).toBeLessThanOrEqual(6.5);

      const probe = await probeMediaAsset(rendered.outputVideoRelPath, 'raw_video');
      expect(probe.width).toBe(1080);
      expect(probe.height).toBe(1920);
      expect(probe.hasAudio).toBe(true);

      // Verifikasi visual benar-benar berpindah dari A-Roll hijau (t=1s) -> B-Roll oranye (t=3s) -> kembali A-Roll hijau (t=5s)
      const [r1, g1] = await sampleCenterPixelRgb(outAbs, 1.0);
      const [r3, g3] = await sampleCenterPixelRgb(outAbs, 3.0);
      const [r5, g5] = await sampleCenterPixelRgb(outAbs, 5.0);

      expect(g1).toBeGreaterThan(r1 + 40); // Hijau A-Roll
      expect(r3).toBeGreaterThan(g3 + 40); // Oranye B-Roll saat L-Cut aktif!
      expect(g5).toBeGreaterThan(r5 + 40); // Kembali hijau A-Roll!
    },
    45000
  );

  it(
    'detects burned-in subtitles locally ($0 CPU fallback) and ignores clean subtitle-free videos',
    async () => {
      const uploadAbsDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
      fs.mkdirSync(uploadAbsDir, { recursive: true });

      const withSubsAbs = path.join(uploadAbsDir, 'with-burned-subs.mp4');
      const cleanAbs = path.join(uploadAbsDir, 'clean-no-subs.mp4');

      // Video DENGAN subtitle burn-in putih + outline hitam di area lower-middle (memakai ASS agar bebas bug Fontconfig Windows)
      const assPath = path.join(uploadAbsDir, 'burned-sub.ass');
      fs.writeFileSync(
        assPath,
        [
          '[Script Info]',
          'ScriptType: v4.00+',
          'PlayResX: 540',
          'PlayResY: 960',
          '',
          '[V4+ Styles]',
          'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
          'Style: Sub,Segoe UI,42,&H00FFFFFF,&H0000FFFF,&H00000000,&H96000000,-1,0,0,0,100,100,0,0,1,4,2,2,30,30,260,1',
          '',
          '[Events]',
          'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
          'Dialogue: 0,0:00:00.00,0:00:04.00,Sub,,0,0,0,,THIS PHONE IS 53 GRAMS LIGHTER\\NWAIT UNTIL YOU UNFOLD IT'
        ].join('\n'),
        'utf8'
      );

      await new Promise<void>((resolve, reject) => {
        const proc = spawn(
          env.FFMPEG_PATH,
          [
            '-y',
            '-f', 'lavfi', '-i', 'color=c=0x334155:s=540x960:r=24:d=4',
            '-vf', 'ass=burned-sub.ass',
            '-an',
            '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
            'with-burned-subs.mp4'
          ],
          { cwd: uploadAbsDir, shell: false }
        );
        let stderr = '';
        proc.stderr.on('data', (d) => { stderr += String(d); });
        proc.on('error', reject);
        proc.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`FFmpeg ASS helper gagal (${code}): ${stderr.slice(-300)}`));
        });
      });

      // Video BERSIH tanpa teks subtitle
      await runFfmpeg([
        '-y',
        '-f', 'lavfi', '-i', 'color=c=0x2563EB:s=540x960:r=24:d=4',
        '-an',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        cleanAbs
      ]);

      const subResult = await detectEmbeddedSubtitlesLocalHeuristic(withSubsAbs, 4);
      const cleanResult = await detectEmbeddedSubtitlesLocalHeuristic(cleanAbs, 4);

      expect(subResult.hasEmbeddedSubtitles).toBe(true);
      expect(subResult.matchedFrames).toBeGreaterThanOrEqual(2);
      expect(cleanResult.hasEmbeddedSubtitles).toBe(false);
    },
    30000
  );
});
