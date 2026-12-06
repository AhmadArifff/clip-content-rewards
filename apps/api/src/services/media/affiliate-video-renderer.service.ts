import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AffiliateLayoutMode,
  AffiliateRenderMarketplace,
  AffiliateUgcTier,
  AffiliateVoiceMode,
  AudioMixQa,
  SfxPackMode
} from '@clip/shared';
import { env } from '../../config/env.js';
import { resolveSafeStoragePath } from '../../config/storage.js';
import { synthesizeMusicProjectVoiceover } from '../ai/tts-narration.service.js';
import { sanitizeAssBurnInText } from './ass-subtitle.builder.js';
import { measureAudioMixQa } from './audio-qa-meter.service.js';
import { appendSfxMixToFilterGraph, buildSmartSfxCues } from './sfx-engine.service.js';

export interface AffiliateRenderVisualSource {
  absPath: string;
  isVideo: boolean;
}

export interface RenderAffiliateVideoParams {
  userId: string;
  projectId: string;
  targetMarketplace: AffiliateRenderMarketplace;
  ugcTier: AffiliateUgcTier;
  layoutMode: AffiliateLayoutMode;
  voiceMode: AffiliateVoiceMode;
  sfxPackMode: SfxPackMode;
  targetDurationSec: number;
  hookText: string;
  bodyLines: string[];
  ctaText: string;
  priceBadgeText: string | null;
  talentClip: { absPath: string; hasAudio: boolean } | null;
  talentPhotoAbsPath: string | null;
  productVisuals: AffiliateRenderVisualSource[];
}

export interface RenderAffiliateVideoResult {
  outputVideoRelPath: string;
  coverImageRelPath: string;
  outputAssRelPath: string;
  actualDurationSec: number;
  renderDurationMs: number;
  effectiveTier: 'tier1_real_ugc' | 'tier2_photo_25d';
  renderNote: string;
  audioMixQa: AudioMixQa;
}

function runFfmpegProcess(
  args: string[],
  cwd: string,
  timeoutMs = 180000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(env.FFMPEG_PATH, args, { cwd, shell: false, windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan error terminasi timeout
      }
      reject(new Error(`Timeout saat merender video affiliate (${Math.round(timeoutMs / 1000)}s).`));
    }, timeoutMs);

    proc.stdout.on('data', (d) => {
      stdout += String(d);
    });
    proc.stderr.on('data', (d) => {
      stderr += String(d);
    });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`FFmpeg render affiliate gagal (${code}): ${stderr.slice(-420)}`));
      }
    });
  });
}

function formatAssTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.min(99, Math.round((safe - Math.floor(safe)) * 100));
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escapeAssText(raw: string): string {
  const cleaned = sanitizeAssBurnInText(raw)
    .replace(/\\/g, '')
    .replace(/[{}]/g, '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

function wrapTextLines(raw: string, maxCharsPerLine = 32): string {
  const words = escapeAssText(raw).split(' ').filter(Boolean);
  if (words.length === 0) return '';
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxCharsPerLine) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3).join('\\N');
}

function marketplaceSafeBottomMarginV(marketplace: AffiliateRenderMarketplace): number {
  // Jaga teks 100% di atas Keranjang Kuning TikTok Shop (34%), Kartu Oranye Shopee (36%), atau Banner Hijau Tokopedia (32%)
  if (marketplace === 'shopee_video') return 710;
  if (marketplace === 'tokopedia') return 660;
  return 690; // tiktok_shop default
}

function marketplaceAccentAssColor(marketplace: AffiliateRenderMarketplace): string {
  // Format ASS: &H00BBGGRR
  if (marketplace === 'shopee_video') return '&H001673F9'; // Oranye Shopee
  if (marketplace === 'tokopedia') return '&H0052B703'; // Hijau Tokopedia
  return '&H000BD4FA'; // Kuning Keranjang TikTok Shop
}

export function buildAffiliateSafeZoneAss(params: {
  marketplace: AffiliateRenderMarketplace;
  durationSec: number;
  hookText: string;
  bodyLines: string[];
  ctaText: string;
  priceBadgeText: string | null;
}): string {
  const { marketplace, durationSec, hookText, bodyLines, ctaText, priceBadgeText } = params;
  const bottomMarginV = marketplaceSafeBottomMarginV(marketplace);
  const accentColor = marketplaceAccentAssColor(marketplace);

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1080',
    'PlayResY: 1920',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: HookBanner,Segoe UI,54,&H00FFFFFF,&H000000FF,&H00111111,&HC00F172A,-1,0,0,0,100,100,0,0,3,14,0,8,70,190,210,1`,
    `Style: PriceBadge,Segoe UI,40,&H000F172A,&H000000FF,${accentColor},${accentColor},-1,0,0,0,100,100,0,0,3,12,0,8,70,190,375,1`,
    `Style: BodyCard,Segoe UI,46,&H00FFFFFF,&H000000FF,&H000B0F19,&HB40B0F19,-1,0,0,0,100,100,0,0,3,12,0,2,70,195,${bottomMarginV},1`,
    `Style: CtaCard,Segoe UI,48,&H000F172A,&H000000FF,${accentColor},${accentColor},-1,0,0,0,100,100,0,0,3,14,0,2,70,195,${bottomMarginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ];

  const events: string[] = [];
  const hookEnd = Math.min(3.2, Math.max(2.0, durationSec * 0.28));
  const ctaStart = Math.max(hookEnd + 0.5, durationSec - Math.min(2.8, durationSec * 0.25));

  const hookWrapped = wrapTextLines(hookText, 28);
  if (hookWrapped) {
    events.push(`Dialogue: 2,${formatAssTime(0.05)},${formatAssTime(hookEnd)},HookBanner,,0,0,0,,${hookWrapped}`);
  }

  if (priceBadgeText) {
    const badgeClean = escapeAssText(priceBadgeText).slice(0, 44);
    if (badgeClean) {
      events.push(`Dialogue: 1,${formatAssTime(0.2)},${formatAssTime(durationSec - 0.1)},PriceBadge,,0,0,0,,${badgeClean}`);
    }
  }

  const cleanBody = bodyLines.map((l) => wrapTextLines(l, 32)).filter(Boolean);
  if (cleanBody.length > 0 && ctaStart > hookEnd + 0.4) {
    const windowSec = ctaStart - hookEnd;
    const perLine = windowSec / cleanBody.length;
    cleanBody.forEach((line, idx) => {
      const st = hookEnd + idx * perLine;
      const en = Math.min(ctaStart - 0.05, st + perLine - 0.05);
      if (en > st + 0.2) {
        events.push(`Dialogue: 2,${formatAssTime(st)},${formatAssTime(en)},BodyCard,,0,0,0,,${line}`);
      }
    });
  }

  const ctaWrapped = wrapTextLines(ctaText, 30);
  if (ctaWrapped) {
    events.push(`Dialogue: 3,${formatAssTime(ctaStart)},${formatAssTime(durationSec - 0.05)},CtaCard,,0,0,0,,${ctaWrapped}`);
  }

  return [...header, ...events, ''].join('\n');
}

function escapeFilterPath(filename: string): string {
  return filename.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

export async function renderAffiliateVideoToMp4(
  params: RenderAffiliateVideoParams
): Promise<RenderAffiliateVideoResult> {
  const startedAt = Date.now();
  const outDirRel = `affiliate/renders/${params.projectId}`;
  const outDirAbs = resolveSafeStoragePath(outDirRel);
  fs.mkdirSync(outDirAbs, { recursive: true });

  const assFilename = 'subtitles.ass';
  const outputAssRelPath = `${outDirRel}/${assFilename}`;
  const outputAssAbsPath = resolveSafeStoragePath(outputAssRelPath);
  const outputVideoRelPath = `${outDirRel}/video.mp4`;
  const outputVideoAbsPath = resolveSafeStoragePath(outputVideoRelPath);
  const coverImageRelPath = `${outDirRel}/cover.jpg`;
  const coverImageAbsPath = resolveSafeStoragePath(coverImageRelPath);

  const durationSec = Math.max(6, Math.min(45, params.targetDurationSec));
  const fps = 30;
  const totalFrames = Math.round(durationSec * fps);

  const assContent = buildAffiliateSafeZoneAss({
    marketplace: params.targetMarketplace,
    durationSec,
    hookText: params.hookText,
    bodyLines: params.bodyLines,
    ctaText: params.ctaText,
    priceBadgeText: params.priceBadgeText
  });
  fs.writeFileSync(outputAssAbsPath, assContent, 'utf8');

  // Tentukan apakah benar-benar berjalan di Tier 1 Real UGC atau otomatis fallback bersih ke Tier 2 Photo 2.5D
  const canRunTier1 =
    params.ugcTier === 'tier1_real_ugc' &&
    params.layoutMode !== 'product_showcase_25d' &&
    Boolean(params.talentClip && fs.existsSync(params.talentClip.absPath));

  const effectiveTier: 'tier1_real_ugc' | 'tier2_photo_25d' = canRunTier1
    ? 'tier1_real_ugc'
    : 'tier2_photo_25d';

  let renderNote = canRunTier1
    ? `Tier 1 ($0 CPU Real UGC - ${params.layoutMode === 'pip_corner' ? 'PiP Pojok Aman' : 'Split-Screen'}) selesai dirender lokal.`
    : params.ugcTier === 'tier1_real_ugc'
      ? 'Profil UGC belum memiliki klip video; otomatis memakai Tier 2 ($0 CPU 2.5D Photo/Produk) agar render tetap berhasil.'
      : 'Tier 2 ($0 CPU 2.5D Photo/Produk hemat RAM 540x960 -> 1080x1920) selesai dirender lokal.';

  // Opsional sintesis narasi suara TTS lokal jika dipilih
  let ttsWavAbsPath: string | null = null;
  if (
    params.voiceMode === 'windows_sapi_free' ||
    params.voiceMode === 'audio8_tts' ||
    params.voiceMode === 'openai_tts'
  ) {
    try {
      const fullNarration = [params.hookText, ...params.bodyLines, params.ctaText].join('. ');
      const mappedProvider: 'windows_sapi_free' | 'audio8_tts' | 'openai' =
        params.voiceMode === 'openai_tts' ? 'openai' : params.voiceMode;
      const tts = await synthesizeMusicProjectVoiceover({
        userId: params.userId,
        projectId: `aff_${params.projectId}`,
        input: {
          scriptText: fullNarration.slice(0, 900),
          provider: mappedProvider,
          voiceName: 'alloy',
          speed: 1.05,
          enableOnRender: true
        }
      });
      ttsWavAbsPath = resolveSafeStoragePath(tts.voiceoverRelPath);
      renderNote += ` Narasi TTS (${tts.providerUsed}) aktif.`;
    } catch {
      renderNote += ' Narasi TTS tidak tersedia saat ini, otomatis beralih ke audio cadangan aman.';
    }
  }

  const ffmpegArgs: string[] = ['-y', '-hide_banner'];
  const filterParts: string[] = [];
  let nextInputIdx = 0;
  let talentAudioInputIdx: number | null = null;
  let transitionTimestamps: number[] = [];

  const validProductVisuals = params.productVisuals.filter((v) => fs.existsSync(v.absPath));

  if (canRunTier1 && params.talentClip) {
    // Input 0: Klip video user (stream_loop agar aman bila lebih pendek dari durasi target)
    const talentIdx = nextInputIdx++;
    ffmpegArgs.push('-stream_loop', '-1', '-t', durationSec.toFixed(2), '-i', params.talentClip.absPath);
    if (params.talentClip.hasAudio) {
      talentAudioInputIdx = talentIdx;
    }

    // Input 1: Visual produk (foto/video) atau kanvas solid gradien
    const primaryProd = validProductVisuals[0] ?? null;
    const prodIdx = nextInputIdx++;
    if (primaryProd && primaryProd.isVideo) {
      ffmpegArgs.push('-stream_loop', '-1', '-t', durationSec.toFixed(2), '-i', primaryProd.absPath);
    } else if (primaryProd) {
      ffmpegArgs.push('-loop', '1', '-t', durationSec.toFixed(2), '-i', primaryProd.absPath);
    } else {
      ffmpegArgs.push('-f', 'lavfi', '-t', durationSec.toFixed(2), '-i', `color=c=#1E293B:s=540x480:r=${fps}`);
    }

    if (params.layoutMode === 'pip_corner') {
      // User full-frame 1080x1920 + kartu produk PiP kanan atas (x=660, y=200 aman dari rail kanan & Keranjang Kuning kiri bawah!)
      filterParts.push(
        `[${talentIdx}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=${fps},setsar=1[v_bg]`
      );
      filterParts.push(
        `[${prodIdx}:v]scale=372:472:force_original_aspect_ratio=increase,crop=372:472,pad=384:484:6:6:color=white,fps=${fps},setsar=1[v_pip]`
      );
      filterParts.push(`[v_bg][v_pip]overlay=x=664:y=196:shortest=1[v_base]`);
    } else {
      // Split-Screen: Atas 1080x960 = Produk, Bawah 1080x960 = User UGC
      if (primaryProd && !primaryProd.isVideo) {
        filterParts.push(
          `[${prodIdx}:v]scale=540:480:force_original_aspect_ratio=increase,crop=540:480,zoompan=z='min(zoom+0.0005,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=540x480:fps=${fps},scale=1080:960:flags=bilinear,setsar=1[v_top]`
        );
      } else {
        filterParts.push(
          `[${prodIdx}:v]scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960,fps=${fps},setsar=1[v_top]`
        );
      }
      filterParts.push(
        `[${talentIdx}:v]scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960,fps=${fps},setsar=1[v_bot]`
      );
      filterParts.push(`[v_top][v_bot]vstack=inputs=2[v_base]`);
    }
    transitionTimestamps = [Math.round(durationSec * 0.35 * 100) / 100, Math.round(durationSec * 0.7 * 100) / 100];
  } else {
    // Tier 2: Rangkaian slide 2.5D Photo/Produk pada resolusi hemat RAM 540x960 -> bilinear 1080x1920
    const slides: AffiliateRenderVisualSource[] = [];
    if (params.talentPhotoAbsPath && fs.existsSync(params.talentPhotoAbsPath)) {
      slides.push({ absPath: params.talentPhotoAbsPath, isVideo: false });
    }
    for (const pv of validProductVisuals.slice(0, 3)) {
      slides.push(pv);
    }

    if (slides.length === 0) {
      const bgIdx = nextInputIdx++;
      ffmpegArgs.push('-f', 'lavfi', '-t', durationSec.toFixed(2), '-i', `color=c=#0F172A:s=540x960:r=${fps}`);
      filterParts.push(`[${bgIdx}:v]scale=1080:1920:flags=bilinear,fps=${fps},setsar=1[v_base]`);
    } else {
      const perSlideSec = durationSec / slides.length;
      const perSlideFrames = Math.max(15, Math.round(perSlideSec * fps));
      const slideLabels: string[] = [];

      slides.forEach((slide, idx) => {
        const inIdx = nextInputIdx++;
        if (slide.isVideo) {
          ffmpegArgs.push('-stream_loop', '-1', '-t', perSlideSec.toFixed(2), '-i', slide.absPath);
          filterParts.push(
            `[${inIdx}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=${fps},trim=duration=${perSlideSec.toFixed(2)},setpts=PTS-STARTPTS,setsar=1[sl_${idx}]`
          );
        } else {
          ffmpegArgs.push('-loop', '1', '-t', perSlideSec.toFixed(2), '-i', slide.absPath);
          filterParts.push(
            `[${inIdx}:v]scale=540:960:force_original_aspect_ratio=increase,crop=540:960,zoompan=z='min(zoom+0.0007,1.10)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${perSlideFrames}:s=540x960:fps=${fps},scale=1080:1920:flags=bilinear,trim=duration=${perSlideSec.toFixed(2)},setpts=PTS-STARTPTS,setsar=1[sl_${idx}]`
          );
        }
        slideLabels.push(`[sl_${idx}]`);
        if (idx > 0) {
          transitionTimestamps.push(Math.round(idx * perSlideSec * 100) / 100);
        }
      });

      if (slideLabels.length === 1) {
        filterParts.push(`${slideLabels[0]}copy[v_base]`);
      } else {
        filterParts.push(`${slideLabels.join('')}concat=n=${slideLabels.length}:v=1:a=0[v_base]`);
      }
    }
  }

  // Bakar ASS Safe-Zone Marketplace di atas [v_base]
  filterParts.push(`[v_base]ass='${escapeFilterPath(assFilename)}'[v_out]`);

  // Pipeline Audio: Mute 0% | Narasi TTS | Suara Asli Talent | Silent Base + Smart SFX
  const isMutedMode = params.voiceMode === 'mute_for_platform_sound';
  const durStr = durationSec.toFixed(3);

  if (isMutedMode) {
    const nullIdx = nextInputIdx++;
    ffmpegArgs.push('-f', 'lavfi', '-t', durStr, '-i', 'anullsrc=r=48000:cl=stereo');
    filterParts.push(`[${nullIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,atrim=duration=${durStr}[a_out]`);
  } else {
    let baseAudioLabel = '[a_base]';
    if (ttsWavAbsPath && fs.existsSync(ttsWavAbsPath)) {
      const ttsIdx = nextInputIdx++;
      ffmpegArgs.push('-i', ttsWavAbsPath);
      filterParts.push(
        `[${ttsIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad=whole_dur=${durStr},atrim=duration=${durStr},asetpts=PTS-STARTPTS${baseAudioLabel}`
      );
    } else if (talentAudioInputIdx !== null) {
      filterParts.push(
        `[${talentAudioInputIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11,apad=whole_dur=${durStr},atrim=duration=${durStr},asetpts=PTS-STARTPTS${baseAudioLabel}`
      );
    } else {
      const nullIdx = nextInputIdx++;
      ffmpegArgs.push('-f', 'lavfi', '-t', durStr, '-i', 'anullsrc=r=48000:cl=stereo');
      filterParts.push(
        `[${nullIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,atrim=duration=${durStr}${baseAudioLabel}`
      );
    }

    const sfxCues = buildSmartSfxCues({
      sfxPack: params.sfxPackMode,
      totalDurationSec: durationSec,
      transitionTimesSec: transitionTimestamps,
      hookEnabled: true,
      hookStartSec: 0.12
    });

    const mixed = appendSfxMixToFilterGraph({
      ffmpegArgs,
      filterParts,
      nextInputIdx,
      baseAudioLabel,
      outAudioLabel: '[a_out]',
      totalDurationSec: durationSec,
      sampleRate: 48000,
      cues: sfxCues
    });
    nextInputIdx = mixed.nextInputIdx;
  }

  ffmpegArgs.push(
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '[v_out]',
    '-map',
    '[a_out]',
    '-t',
    durStr,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(fps),
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    '-map_metadata',
    '-1',
    outputVideoAbsPath
  );

  try {
    await runFfmpegProcess(ffmpegArgs, outDirAbs, 180000);
  } finally {
    if (ttsWavAbsPath) {
      try {
        fs.rmSync(resolveSafeStoragePath(`music-studio/aff_${params.projectId}`), {
          recursive: true,
          force: true
        });
      } catch {
        // Abaikan bila direktori sementara TTS sudah dibersihkan
      }
    }
  }

  // Ekstrak cover.jpg asli dari frame 1.0 detik (non-AI)
  await runFfmpegProcess(
    [
      '-y',
      '-hide_banner',
      '-ss',
      Math.min(1.0, durationSec * 0.25).toFixed(2),
      '-i',
      outputVideoAbsPath,
      '-frames:v',
      '1',
      '-q:v',
      '3',
      coverImageAbsPath
    ],
    outDirAbs,
    20000
  );

  const audioMixQa = await measureAudioMixQa(outputVideoRelPath, { expectMuted: isMutedMode });

  return {
    outputVideoRelPath,
    coverImageRelPath,
    outputAssRelPath,
    actualDurationSec: durationSec,
    renderDurationMs: Date.now() - startedAt,
    effectiveTier,
    renderNote,
    audioMixQa
  };
}
