import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { BrandLayoutThemeSchema, EdlSchema } from '@clip/shared';
import { env } from '../config/env.js';
import { resolveSafeStoragePath } from '../config/storage.js';
import { writeAssAndSrtFiles } from '../services/media/ass-subtitle.builder.js';
import {
  buildBrandThemeDrawboxFilters,
  renderEdlToMp4
} from '../services/media/edl-renderer.service.js';
import { probeMediaAsset } from '../services/media/media-probe.service.js';

const TEST_UPLOAD_REL = 'uploads/test-m28b';
const TEST_BATCH_ID = 'test-m28b-batch';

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
      else reject(new Error(`FFmpeg helper gagal (${code}): ${stderr.slice(-300)}`));
    });
  });
}

function samplePixelAt(absPath: string, atSec: number, x: number, y: number): Promise<[number, number, number]> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      env.FFMPEG_PATH,
      [
        '-v', 'error',
        '-ss', atSec.toFixed(2),
        '-i', absPath,
        '-frames:v', '1',
        '-vf', `format=rgb24,crop=2:2:${x}:${y}`,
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
      resolve([buf[0] ?? 0, buf[1] ?? 0, buf[2] ?? 0]);
    });
  });
}

afterAll(() => {
  const uploadDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
  const renderDir = resolveSafeStoragePath(`renders/${TEST_BATCH_ID}`);
  if (fs.existsSync(uploadDir)) fs.rmSync(uploadDir, { recursive: true, force: true });
  if (fs.existsSync(renderDir)) fs.rmSync(renderDir, { recursive: true, force: true });
});

describe('M28B: Brand Layout Kit (10 Themes 9:16) FFmpeg & ASS Render Integration', () => {
  const darkTechTheme = BrandLayoutThemeSchema.parse({
    themeId: 'dark_tech_neon',
    neutralBgHex: '#0A0F1E',
    neutralTextHex: '#F1F5F9',
    hookFontFamily: 'Bahnschrift',
    subtitleFontFamily: 'Consolas',
    safeZonePreset: 'affiliate_commerce',
    overlayIntensity: 'full_framed',
    mainFrameMode: 'full_screen',
    recommendedColorGrade: 'viral_high_contrast',
    frameBorderRadiusPx: 16,
    sceneSamples: {
      introHookHeadline: 'TOOLS AI GRATIS!',
      introHookBadge: 'TECH DROP',
      mainCaptionSample: 'Langsung praktik',
      highlightMetric: '10X',
      highlightQuoteText: 'Konsisten setiap hari.',
      outroHeadline: 'Follow & Simpan!',
      outroHandle: '@techstudio'
    }
  });

  const makeEdl = (overlayIntensity: 'subtle_native' | 'balanced_card' | 'full_framed') =>
    EdlSchema.parse({
      schemaVersion: '1.1',
      aspectRatio: '9:16',
      framingMode: 'center_crop',
      resolution: { width: 1080, height: 1920, fps: 30 },
      segments: [
        {
          mediaAssetId: 'raw-1',
          startSec: 0,
          endSec: 4,
          zoom: 1.0,
          cropX: 'center',
          transition: 'cut',
          transitionDurationSec: 0.3,
          speed: 1.0,
          motion: 'none'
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
      hookBanner: {
        enabled: true,
        text: 'RAHASIA WORKFLOW CEPAT',
        startSec: 0,
        endSec: 3.0,
        position: 'top_safe_zone'
      },
      captions: {
        enabled: true,
        style: 'hormozi_bold',
        fontFamily: 'Consolas',
        safeZonePreset: 'tiktok_9_16',
        verticalOffsetPct: 68,
        overrides: []
      },
      supportingOverlays: {
        watermarkAssetId: null,
        watermarkPosition: 'top_left_safe',
        watermarkOpacity: 0.65,
        outroAssetId: null,
        brandKitId: 'kit-tech',
        brandKitName: 'Tech Neon Studio',
        brandPrimaryColorHex: '#06B6D4',
        brandAccentColorHex: '#A855F7',
        brandLayoutTheme: {
          ...darkTechTheme,
          overlayIntensity
        }
      },
      complianceOverlays: {
        ctaText: 'Follow & simpan untuk tips terbaru!',
        ctaStartSec: 2.0,
        disclosureText: ''
      },
      colorGrade: 'natural',
      cinemaSfx: false
    });

  it('builds exact FFmpeg drawbox filter chains per overlayIntensity (subtle_native=0, balanced_card=3, full_framed=4)', () => {
    expect(buildBrandThemeDrawboxFilters(makeEdl('subtle_native'))).toEqual([]);
    const balanced = buildBrandThemeDrawboxFilters(makeEdl('balanced_card'));
    expect(balanced).toHaveLength(3);
    expect(balanced[0]).toContain('0x06B6D4');

    const full = buildBrandThemeDrawboxFilters(makeEdl('full_framed'));
    expect(full).toHaveLength(4);
    expect(full[0]).toContain('0x0A0F1E');
    expect(full[1]).toContain('0x06B6D4');
    expect(full[3]).toContain('0xA855F7');
  });

  it('generates dual-font ASS styles (Bahnschrift Hook + Consolas Caption), Intro HookBadge, and 36% Affiliate Safe-Zone MarginV', () => {
    const outDir = resolveSafeStoragePath(`renders/${TEST_BATCH_ID}/ass-check`);
    fs.mkdirSync(outDir, { recursive: true });

    const edl = makeEdl('full_framed');
    const res = writeAssAndSrtFiles({
      outputDir: outDir,
      edl,
      wordsByMediaId: {
        'raw-1': [
          { word: 'Halo', startSec: 0.2, endSec: 0.6 },
          { word: 'dunia', startSec: 0.7, endSec: 1.2 },
          { word: 'kreatif', startSec: 1.3, endSec: 1.8 }
        ]
      },
      totalDurationSec: 4
    });

    const assText = fs.readFileSync(res.assPath, 'utf8');
    expect(assText).toContain('Style: Caption,Consolas,');
    expect(assText).toContain('Style: HookBanner,Bahnschrift,');
    expect(assText).toContain('Style: HookBadge,Bahnschrift,');
    expect(assText).toContain('Dialogue: 3,0:00:00.00,0:00:03.00,HookBadge,,0,0,0,,TECH DROP');
    // Affiliate safe-zone 36% menaikkan MarginV caption ke >= 710 dan CTA ke 720
    expect(assText).toMatch(/Style: Caption,Consolas,.*,710,1/);
    expect(assText).toMatch(/Style: CtaOverlay,Bahnschrift,.*,720,1/);
  });

  it(
    'renders a real 1080x1920 MP4 with Dark Tech full_framed Brand Layout Kit burned in while keeping center subject unobstructed',
    async () => {
      const uploadDir = resolveSafeStoragePath(TEST_UPLOAD_REL);
      fs.mkdirSync(uploadDir, { recursive: true });
      const rawRel = `${TEST_UPLOAD_REL}/green-subject.mp4`;

      await runFfmpeg([
        '-y',
        '-f', 'lavfi', '-i', 'color=c=0x10B981:s=360x640:r=30:d=4',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k',
        resolveSafeStoragePath(rawRel)
      ]);

      const rendered = await renderEdlToMp4({
        batchId: TEST_BATCH_ID,
        clipId: 'clip-theme-full',
        versionNumber: 1,
        edl: makeEdl('full_framed'),
        sources: [{ id: 'raw-1', filePath: rawRel, durationSec: 4, hasAudio: true, words: [] }]
      });

      const outAbs = resolveSafeStoragePath(rendered.outputVideoRelPath);
      expect(fs.existsSync(outAbs)).toBe(true);

      const probe = await probeMediaAsset(rendered.outputVideoRelPath, 'raw_video');
      expect(probe.width).toBe(1080);
      expect(probe.height).toBe(1920);
      expect(probe.hasAudio).toBe(true);

      // Verifikasi piksel aktual:
      // 1) Header bar gelap (y=50) -> warna gelap dominan
      const [hr, hg, hb] = await samplePixelAt(outAbs, 1.0, 540, 50);
      expect(hr).toBeLessThan(65);
      expect(hg).toBeLessThan(85);
      expect(hb).toBeLessThan(95);

      // 2) Garis aksen cyan #06B6D4 (y=172) -> kanal B & G jauh lebih tinggi dari R
      const [sr, sg, sb] = await samplePixelAt(outAbs, 1.0, 540, 172);
      expect(sb).toBeGreaterThan(sr + 90);
      expect(sg).toBeGreaterThan(sr + 80);

      // 3) Area subjek utama tengah (y=960) tetap hijau asli video 100% bersih tanpa tertutup bingkai
      const [cr, cg, cb] = await samplePixelAt(outAbs, 1.0, 540, 960);
      expect(cg).toBeGreaterThan(cr + 80);
      expect(cg).toBeGreaterThan(cb + 20);
    },
    45000
  );
});
