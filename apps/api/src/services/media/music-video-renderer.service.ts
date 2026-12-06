import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AudioMixQa,
  CinemaColorGrade,
  MusicOutputAudioMode,
  MusicShotAsset,
  MusicStoryboard,
  MusicStoryboardShot,
  MusicTransitionStyle,
  SfxPackMode,
  ShotDirectorCameraMove
} from '@clip/shared';
import { env } from '../../config/env.js';
import { resolveSafeStoragePath } from '../../config/storage.js';
import { sanitizeAssBurnInText } from './ass-subtitle.builder.js';
import { measureAudioMixQa } from './audio-qa-meter.service.js';
import { buildColorGradeFilter } from './edl-renderer.service.js';
import { appendSfxMixToFilterGraph, buildSmartSfxCues } from './sfx-engine.service.js';

export interface MusicRenderShotSlot {
  shot: MusicStoryboardShot;
  durationSec: number;
  timelineStartSec: number;
  timelineEndSec: number;
  xfadeOverlapSec: number;
  resolvedAsset: MusicShotAsset | null;
  renderMode: 'option_a1_canvas' | 'option_a2_broll' | 'option_b_still25d';
}

export interface RenderMusicStoryboardResult {
  outputVideoRelPath: string;
  outputAssRelPath: string;
  outputSrtRelPath: string;
  coverImageRelPath: string;
  actualDurationSec: number;
  renderDurationMs: number;
  effectiveOutputAudioMode: MusicOutputAudioMode;
  appliedSfxCueCount: number;
  audioMixQa: AudioMixQa;
  shotModesUsed: Array<{ shotIndex: number; renderMode: MusicRenderShotSlot['renderMode'] }>;
}

export interface ProbedVisualAsset {
  width: number;
  height: number;
  durationSec: number | null;
}

const DEFAULT_PALETTE_HEX: [string, string] = ['111827', '1E3A8A'];

function runProcess(
  bin: string,
  args: string[],
  cwd: string,
  timeoutMs = 240000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { cwd, shell: false, windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        // Abaikan error terminasi proses timeout
      }
      reject(new Error(`Timeout saat menjalankan render video (${Math.round(timeoutMs / 1000)}s).`));
    }, timeoutMs);

    proc.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    proc.stderr.on('data', (chunk) => {
      stderr += String(chunk);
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
        reject(new Error(`FFmpeg render musik gagal (${code}): ${stderr.slice(-420)}`));
      }
    });
  });
}

export async function probeVisualAssetMetadata(relativePath: string): Promise<ProbedVisualAsset | null> {
  try {
    const absPath = resolveSafeStoragePath(relativePath);
    const { stdout } = await runProcess(
      env.FFPROBE_PATH,
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height:format=duration',
        '-of',
        'json',
        absPath
      ],
      path.dirname(absPath),
      15000
    );
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ width?: number; height?: number }>;
      format?: { duration?: string };
    };
    const stream = parsed.streams?.[0];
    const width = Number(stream?.width ?? 0);
    const height = Number(stream?.height ?? 0);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 16 || height < 16) {
      return null;
    }
    const rawDur = Number(parsed.format?.duration ?? NaN);
    const durationSec = Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur * 100) / 100 : null;
    return {
      width: Math.round(width),
      height: Math.round(height),
      durationSec
    };
  } catch {
    return null;
  }
}

async function probeAudioStreamInfo(absPath: string): Promise<{ hasAudio: boolean; durationSec: number }> {
  try {
    const { stdout } = await runProcess(
      env.FFPROBE_PATH,
      [
        '-v',
        'error',
        '-select_streams',
        'a:0',
        '-show_entries',
        'stream=codec_type:format=duration',
        '-of',
        'json',
        absPath
      ],
      path.dirname(absPath),
      12000
    );
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ codec_type?: string }>;
      format?: { duration?: string };
    };
    const hasAudio = Boolean(parsed.streams && parsed.streams.length > 0);
    const dur = Number(parsed.format?.duration ?? 0);
    return {
      hasAudio,
      durationSec: Number.isFinite(dur) && dur > 0 ? dur : 0
    };
  } catch {
    return { hasAudio: false, durationSec: 0 };
  }
}

function extractDualHexColors(paletteStr: string | undefined, shotIndex: number): [string, string] {
  const matches = (paletteStr ?? '').match(/#[0-9A-Fa-f]{6}/g) ?? [];
  const clean = matches.map((hex) => hex.replace('#', '').toUpperCase());
  if (clean.length >= 2) {
    return [clean[0], clean[1]];
  }
  if (clean.length === 1) {
    return [clean[0], DEFAULT_PALETTE_HEX[shotIndex % 2]];
  }
  const presets: Array<[string, string]> = [
    ['0F172A', '1D4ED8'],
    ['1E1B4B', '9D174D'],
    ['064E3B', '0F172A'],
    ['31102F', 'B45309']
  ];
  return presets[(shotIndex - 1) % presets.length] ?? DEFAULT_PALETTE_HEX;
}

function resolveAssetForShot(
  shot: MusicStoryboardShot,
  assets: MusicShotAsset[]
): MusicShotAsset | null {
  const exact = assets.find((a) => a.assignedShotIndex === shot.shotIndex);
  if (exact) return exact;

  const pool = assets.filter((a) => a.assignedShotIndex === null);
  if (pool.length === 0) return null;

  // Prioritaskan kecocokan jenis aset (gambar untuk still_25d, video untuk stock_broll) bila tersedia di pool
  if (shot.suggestedAssetSource === 'still_25d') {
    const images = pool.filter((a) => a.kind === 'image');
    if (images.length > 0) return images[(shot.shotIndex - 1) % images.length];
  }
  if (shot.suggestedAssetSource === 'stock_broll') {
    const videos = pool.filter((a) => a.kind === 'video');
    if (videos.length > 0) return videos[(shot.shotIndex - 1) % videos.length];
  }

  return pool[(shot.shotIndex - 1) % pool.length];
}

export function computeMusicShotSlots(
  storyboard: MusicStoryboard,
  assets: MusicShotAsset[],
  transitionStyle: MusicTransitionStyle
): { slots: MusicRenderShotSlot[]; totalDurationSec: number } {
  const slots: MusicRenderShotSlot[] = [];
  let running = 0;
  let prevDur = 0;

  for (let i = 0; i < storyboard.shots.length; i += 1) {
    const shot = storyboard.shots[i];
    const dur = Math.max(0.8, Math.round((shot.endSec - shot.startSec) * 100) / 100);
    let resolvedAsset = resolveAssetForShot(shot, assets);
    // Jika file aset fisik hilang dari storage (misal terhapus manual), jatuhkan aman ke Opsi A1 Canvas
    if (resolvedAsset) {
      try {
        if (!fs.existsSync(resolveSafeStoragePath(resolvedAsset.filePath))) {
          resolvedAsset = null;
        }
      } catch {
        resolvedAsset = null;
      }
    }
    const renderMode: MusicRenderShotSlot['renderMode'] = !resolvedAsset
      ? 'option_a1_canvas'
      : resolvedAsset.kind === 'image'
        ? 'option_b_still25d'
        : 'option_a2_broll';

    if (i === 0) {
      slots.push({
        shot,
        durationSec: dur,
        timelineStartSec: 0,
        timelineEndSec: dur,
        xfadeOverlapSec: 0,
        resolvedAsset,
        renderMode
      });
      running = dur;
    } else {
      const canXfade = transitionStyle !== 'cut' && prevDur >= 1.1 && dur >= 1.1 && running >= 1.1;
      const td = canXfade ? Math.min(0.32, prevDur * 0.25, dur * 0.25) : 0;
      const start = Math.max(0.1, Math.round((running - td) * 100) / 100);
      const end = Math.round((start + dur) * 100) / 100;
      slots.push({
        shot,
        durationSec: dur,
        timelineStartSec: start,
        timelineEndSec: end,
        xfadeOverlapSec: Math.round(td * 100) / 100,
        resolvedAsset,
        renderMode
      });
      running = end;
    }

    prevDur = dur;
  }

  return {
    slots,
    totalDurationSec: Math.max(1, Math.round(running * 100) / 100)
  };
}

function build25dCameraZoompanFilter(
  move: ShotDirectorCameraMove,
  durationSec: number,
  fps: number
): string {
  const mw = 540;
  const mh = 960;
  const frames = Math.max(24, Math.round(durationSec * fps));
  const step = Math.min(0.004, Math.max(0.0008, 0.14 / frames));
  const n = Math.max(1, frames - 1);

  let expr = `z='min(1.14,1.0+on*${step.toFixed(5)})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;

  switch (move) {
    case 'pull_out':
      expr = `z='max(1.0,1.14-on*${step.toFixed(5)})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
      break;
    case 'tilt_up':
    case 'pedestal_rise':
      expr = `z='1.14':x='iw/2-(iw/zoom/2)':y='max(0,(ih-ih/zoom)*(1-on/${n}))'`;
      break;
    case 'tilt_down':
      expr = `z='1.14':x='iw/2-(iw/zoom/2)':y='min(ih-ih/zoom,(ih-ih/zoom)*(on/${n}))'`;
      break;
    case 'crane_reveal':
      expr = `z='max(1.02,1.15-on*${step.toFixed(5)})':x='iw/2-(iw/zoom/2)':y='max(0,(ih-ih/zoom)*(1-on/${n}))'`;
      break;
    case 'depth_parallax_drift':
      expr = `z='min(1.12,1.03+on*${(step * 0.7).toFixed(5)})':x='(iw-iw/zoom)*(0.35+0.30*on/${n})':y='(ih-ih/zoom)*(0.55-0.15*on/${n})'`;
      break;
    case 'whip_vertical':
      expr = `z='1.16':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(0.85-0.70*min(1,on/${Math.max(1, Math.round(n * 0.45))}))'`;
      break;
    case 'static_breathing':
      expr = `z='1.02+0.03*sin(on*3.14159/${n})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
      break;
    case 'push_in':
    default:
      expr = `z='min(1.14,1.0+on*${step.toFixed(5)})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
      break;
  }

  // Skala 640x1138 memberi ruang overscan aman untuk pan/tilt lalu zoompan di 540x960 (ramah RAM 8 GB) & upscale SIMD ke 1080x1920
  return `scale=640:1138:force_original_aspect_ratio=increase,crop=640:1138,zoompan=${expr}:d=${frames}:s=${mw}x${mh}:fps=${fps},scale=1080:1920:flags=bilinear,trim=duration=${durationSec.toFixed(3)},setpts=PTS-STARTPTS`;
}

function formatAssTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function formatSrtTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function wrapCleanAssText(raw: string, maxCharsPerLine = 26, forceLowercase = false): string {
  const cleaned = sanitizeAssBurnInText(raw)
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .trim();
  const normalized = forceLowercase ? cleaned.toLowerCase() : cleaned;
  if (!normalized) return '';

  const words = normalized.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if (cur.length + 1 + w.length <= maxCharsPerLine) {
      cur += ` ${w}`;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3).join('\\N');
}

function writeMusicAssAndSrtFiles(params: {
  outputDirAbs: string;
  slots: MusicRenderShotSlot[];
  hookText: string;
  forceLowercase: boolean;
  burnInLyrics: boolean;
}): { assPath: string; srtPath: string; hasBurnableEvents: boolean } {
  const assPath = path.join(params.outputDirAbs, 'subtitles.ass');
  const srtPath = path.join(params.outputDirAbs, 'subtitles.srt');

  const assLines: string[] = [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1080',
    'PlayResY: 1920',
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    // Gaya LyricSafe berada di tengah-bawah aman (MarginV=580 menghindari area caption TikTok/Reels 29% bawah & rail kanan)
    'Style: LyricSafe,Segoe UI,54,&H00FFFFFF,&H0000D7FF,&H00121212,&H64000000,1,0,0,0,100,100,0,0,1,3,1.5,2,90,190,580,1',
    // Gaya HookTop berada di zona atas aman (MarginV=240 menghindari tab atas 9%)
    'Style: HookTop,Segoe UI,58,&H00FFFFFF,&H0000D7FF,&H00121212,&H64000000,1,0,0,0,100,100,0,0,1,3.5,1.5,8,90,190,250,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ];

  const srtBlocks: string[] = [];
  let srtIdx = 1;
  let hasBurnableEvents = false;

  if (params.burnInLyrics) {
    const cleanHook = wrapCleanAssText(params.hookText, 28, params.forceLowercase);
    if (cleanHook) {
      const hookEnd = Math.min(3.4, params.slots[0]?.timelineEndSec ?? 3.0);
      assLines.push(
        `Dialogue: 1,${formatAssTime(0.05)},${formatAssTime(hookEnd)},HookTop,,0,0,0,,{\\fad(180,220)}${cleanHook}`
      );
      hasBurnableEvents = true;
    }

    for (const slot of params.slots) {
      const rawLyric = slot.shot.lyricOrTextOverlay?.trim() ?? '';
      if (!rawLyric) continue;
      const wrapped = wrapCleanAssText(rawLyric, 26, params.forceLowercase);
      if (!wrapped) continue;

      const start = Math.max(0.05, slot.timelineStartSec + 0.08);
      const end = Math.max(start + 0.5, slot.timelineEndSec - 0.08);
      assLines.push(
        `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},LyricSafe,,0,0,0,,{\\fad(140,180)}${wrapped}`
      );
      srtBlocks.push(
        `${srtIdx}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${sanitizeAssBurnInText(rawLyric)}\n`
      );
      srtIdx += 1;
      hasBurnableEvents = true;
    }
  }

  fs.writeFileSync(assPath, `${assLines.join('\n')}\n`, 'utf8');
  fs.writeFileSync(srtPath, srtBlocks.join('\n'), 'utf8');

  return { assPath, srtPath, hasBurnableEvents };
}

export async function renderMusicStoryboardToMp4(params: {
  outputDirRel: string;
  storyboard: MusicStoryboard;
  shotAssets: MusicShotAsset[];
  audioFilePath: string | null;
  outputAudioMode: MusicOutputAudioMode;
  audioStartOffsetSec: number;
  colorGradePreset: CinemaColorGrade;
  transitionStyle: MusicTransitionStyle;
  burnInLyrics: boolean;
  hookText: string;
  forceLowercaseOverlay: boolean;
  voiceoverFilePath?: string | null;
  voiceoverEnabled?: boolean;
  blockVoiceoverForLiveAudio?: boolean;
  sfxPack?: SfxPackMode;
  sfxVolume?: number;
  onProgress?: (pct: number, stageLabel: string) => void;
}): Promise<RenderMusicStoryboardResult> {
  const startedMs = Date.now();
  const fps = 30;
  const outputDirAbs = resolveSafeStoragePath(params.outputDirRel);
  fs.mkdirSync(outputDirAbs, { recursive: true });

  params.onProgress?.(12, 'Menghitung timeline shot terkunci beat & peta aset visual');
  const { slots, totalDurationSec } = computeMusicShotSlots(
    params.storyboard,
    params.shotAssets,
    params.transitionStyle
  );

  // Verifikasi apakah file lagu fisik tersedia DAN benar-benar memiliki track audio (bukan MP4 bisu)
  let resolvedAudioAbs: string | null = null;
  let resolvedAudioDurationSec = 0;
  if (params.outputAudioMode === 'keep_song_100' && params.audioFilePath) {
    try {
      const candidate = resolveSafeStoragePath(params.audioFilePath);
      if (fs.existsSync(candidate)) {
        const audioInfo = await probeAudioStreamInfo(candidate);
        if (audioInfo.hasAudio) {
          resolvedAudioAbs = candidate;
          resolvedAudioDurationSec = audioInfo.durationSec;
        }
      }
    } catch {
      resolvedAudioAbs = null;
    }
  }
  const effectiveOutputAudioMode: MusicOutputAudioMode = resolvedAudioAbs
    ? 'keep_song_100'
    : 'mute_for_official_sound';

  params.onProgress?.(22, 'Menyusun lapisan teks lirik ASS Safe-Zone bebas emoji kotak');
  const { hasBurnableEvents } = writeMusicAssAndSrtFiles({
    outputDirAbs,
    slots,
    hookText: params.hookText,
    forceLowercase: params.forceLowercaseOverlay,
    burnInLyrics: params.burnInLyrics
  });

  // Bangun input FFmpeg & rantai filter untuk setiap shot (Opsi A1 Canvas, Opsi A2 B-Roll, atau Opsi B 2.5D)
  const ffmpegArgs: string[] = ['-y', '-hide_banner'];
  const filterParts: string[] = [];
  let nextInputIdx = 0;

  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    const dur = slot.durationSec;
    const outLabel = `[vshot_${i}]`;

    if (slot.renderMode === 'option_b_still25d' && slot.resolvedAsset) {
      const imgAbs = resolveSafeStoragePath(slot.resolvedAsset.filePath);
      const inIdx = nextInputIdx;
      nextInputIdx += 1;
      ffmpegArgs.push('-i', imgAbs);
      const zpChain = build25dCameraZoompanFilter(slot.shot.cameraMove, dur, fps);
      filterParts.push(
        `[${inIdx}:v]${zpChain},fps=${fps},format=yuv420p,setsar=1,settb=AVTB${outLabel}`
      );
    } else if (slot.renderMode === 'option_a2_broll' && slot.resolvedAsset) {
      const vidAbs = resolveSafeStoragePath(slot.resolvedAsset.filePath);
      const inIdx = nextInputIdx;
      nextInputIdx += 1;
      ffmpegArgs.push('-stream_loop', '-1', '-t', dur.toFixed(3), '-i', vidAbs);
      filterParts.push(
        `[${inIdx}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,trim=duration=${dur.toFixed(3)},setpts=PTS-STARTPTS,fps=${fps},format=yuv420p,setsar=1,settb=AVTB${outLabel}`
      );
    } else {
      // Opsi A1: 100% Gratis Code-Artistic Atmospheric Gradient Canvas dari moodColorPalette storyboard
      const [hexTop, hexBot] = extractDualHexColors(slot.shot.moodColorPalette, slot.shot.shotIndex);
      const beatHz = Math.max(0.8, Math.min(3.0, (params.storyboard.bpm || 120) / 60));
      filterParts.push(
        `color=c=0x${hexTop}:s=270x240:r=${fps}:d=${dur.toFixed(3)}[ctop_${i}]`,
        `color=c=0x${hexBot}:s=270x240:r=${fps}:d=${dur.toFixed(3)}[cbot_${i}]`,
        `[ctop_${i}][cbot_${i}]vstack=inputs=2,boxblur=45:2,hue=h='9*sin(t*${beatHz.toFixed(2)})':s=1.12,vignette=angle=PI/3.5,scale=1080:1920:flags=bilinear,noise=alls=4:allf=t,trim=duration=${dur.toFixed(3)},setpts=PTS-STARTPTS,fps=${fps},format=yuv420p,setsar=1,settb=AVTB${outLabel}`
      );
    }
  }

  // Verifikasi track narasi Voiceover TTS opsional (diblokir otomatis bila brief mewajibkan strict live audio!)
  let resolvedVoAbs: string | null = null;
  if (params.voiceoverEnabled && !params.blockVoiceoverForLiveAudio && params.voiceoverFilePath) {
    try {
      const voCandidate = resolveSafeStoragePath(params.voiceoverFilePath);
      if (fs.existsSync(voCandidate)) {
        const voInfo = await probeAudioStreamInfo(voCandidate);
        if (voInfo.hasAudio) {
          resolvedVoAbs = voCandidate;
        }
      }
    } catch {
      resolvedVoAbs = null;
    }
  }

  // Input Audio (Lagu Asli 100% speed 1.0x atau Mute 0% anullsrc + Opsional Auto-Ducking VO TTS)
  const audioInputIdx = nextInputIdx;
  nextInputIdx += 1;
  if (resolvedAudioAbs) {
    const maxSafeOffset =
      resolvedAudioDurationSec > 2 ? Math.max(0, resolvedAudioDurationSec - 1.5) : 0;
    const safeOffset = Math.max(0, Math.min(params.audioStartOffsetSec || 0, maxSafeOffset));
    ffmpegArgs.push(
      '-ss',
      safeOffset.toFixed(2),
      '-t',
      totalDurationSec.toFixed(3),
      '-i',
      resolvedAudioAbs
    );
    const fadeStart = Math.max(0, totalDurationSec - 0.25);
    if (resolvedVoAbs) {
      const voInputIdx = nextInputIdx;
      nextInputIdx += 1;
      ffmpegArgs.push('-t', totalDurationSec.toFixed(3), '-i', resolvedVoAbs);
      // Auto-ducking lagu latar ke 25% saat narasi TTS aktif agar suara narator jernih
      filterParts.push(
        `[${audioInputIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.25,apad=whole_dur=${totalDurationSec.toFixed(3)},atrim=duration=${totalDurationSec.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=out:st=${fadeStart.toFixed(2)}:d=0.25[abgm]`,
        `[${voInputIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=1.0,apad=whole_dur=${totalDurationSec.toFixed(3)},atrim=duration=${totalDurationSec.toFixed(3)},asetpts=PTS-STARTPTS[avo]`,
        `[abgm][avo]amix=inputs=2:duration=first:normalize=0[abase]`
      );
    } else {
      filterParts.push(
        `[${audioInputIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,apad=whole_dur=${totalDurationSec.toFixed(3)},atrim=duration=${totalDurationSec.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=out:st=${fadeStart.toFixed(2)}:d=0.25[abase]`
      );
    }
  } else if (resolvedVoAbs) {
    // Mode tanpa file lagu (Official Sound Manual) namun user mengaktifkan narasi VO
    ffmpegArgs.push('-t', totalDurationSec.toFixed(3), '-i', resolvedVoAbs);
    filterParts.push(
      `[${audioInputIdx}:a]aformat=sample_rates=44100:channel_layouts=stereo,apad=whole_dur=${totalDurationSec.toFixed(3)},atrim=duration=${totalDurationSec.toFixed(3)},asetpts=PTS-STARTPTS[abase]`
    );
  } else {
    ffmpegArgs.push(
      '-f',
      'lavfi',
      '-t',
      totalDurationSec.toFixed(3),
      '-i',
      'anullsrc=channel_layout=stereo:sample_rate=44100'
    );
    filterParts.push(`[${audioInputIdx}:a]atrim=duration=${totalDurationSec.toFixed(3)},asetpts=PTS-STARTPTS[abase]`);
  }

  // M25A: Rangkai Smart Transition & Hook SFX (diblokir mutlak saat Mute Official Sound atau Brief Live Audio!)
  const musicTransitionTimes = slots
    .slice(1)
    .map((s) => Math.round((s.timelineStartSec + s.xfadeOverlapSec * 0.45) * 1000) / 1000);
  const climaxSlot = slots.find((s) => /chorus|drop|climax|reff|peak/i.test(s.shot.sectionLabel));
  const musicSfxCues = buildSmartSfxCues({
    sfxPack: params.sfxPack ?? 'off',
    sfxVolume: params.sfxVolume ?? 0.32,
    totalDurationSec,
    transitionTimesSec: musicTransitionTimes,
    hookEnabled: Boolean(params.hookText.trim()),
    hookStartSec: 0.15,
    climaxTimeSec: climaxSlot ? climaxSlot.timelineStartSec : null,
    blockedByLiveAudioPolicy: Boolean(params.blockVoiceoverForLiveAudio),
    blockedByMuteAudio: effectiveOutputAudioMode === 'mute_for_official_sound'
  });

  const musicSfxMix = appendSfxMixToFilterGraph({
    ffmpegArgs,
    filterParts,
    nextInputIdx,
    baseAudioLabel: '[abase]',
    outAudioLabel: '[aout]',
    totalDurationSec,
    sampleRate: 44100,
    cues: musicSfxCues
  });
  nextInputIdx = musicSfxMix.nextInputIdx;

  // Gabungkan semua shot dengan xfade terkunci beat (atau concat jika cut)
  let currentVideoLabel = '[vshot_0]';
  if (slots.length > 1) {
    for (let i = 1; i < slots.length; i += 1) {
      const slot = slots[i];
      const nextOut = `[vjoin_${i}]`;
      if (slot.xfadeOverlapSec > 0 && params.transitionStyle !== 'cut') {
        filterParts.push(
          `${currentVideoLabel}[vshot_${i}]xfade=transition=${params.transitionStyle}:duration=${slot.xfadeOverlapSec.toFixed(3)}:offset=${slot.timelineStartSec.toFixed(3)}${nextOut}`
        );
      } else {
        filterParts.push(`${currentVideoLabel}[vshot_${i}]concat=n=2:v=1:a=0${nextOut}`);
      }
      currentVideoLabel = nextOut;
    }
  }

  // Color Grading SIMD + Burn-in ASS Safe-Zone Lyrics (pakai relative path subtitles.ass bebas drive-colon Windows!)
  const postFilters: string[] = [];
  const gradeExpr = buildColorGradeFilter(params.colorGradePreset);
  if (gradeExpr) {
    postFilters.push(gradeExpr);
  }
  if (hasBurnableEvents) {
    postFilters.push('subtitles=subtitles.ass');
  }
  postFilters.push('format=yuv420p');

  filterParts.push(`${currentVideoLabel}${postFilters.join(',')}[vfinal]`);

  ffmpegArgs.push(
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '[vfinal]',
    '-map',
    '[aout]',
    '-map_metadata',
    '-1',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '22',
    '-r',
    String(fps),
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-shortest',
    'video.mp4'
  );

  params.onProgress?.(45, 'Merender video 1080x1920 30 FPS dengan FFmpeg lokal');
  await runProcess(env.FFMPEG_PATH, ffmpegArgs, outputDirAbs, 240000);

  params.onProgress?.(82, 'Mengekstrak cover.jpg frame asli (100% non-AI)');
  const coverSeek = Math.min(0.6, Math.max(0.1, totalDurationSec * 0.15));
  await runProcess(
    env.FFMPEG_PATH,
    ['-y', '-hide_banner', '-ss', coverSeek.toFixed(2), '-i', 'video.mp4', '-frames:v', '1', '-q:v', '2', 'cover.jpg'],
    outputDirAbs,
    25000
  );

  const outputVideoRelPath = `${params.outputDirRel.replace(/\\/g, '/')}/video.mp4`;
  const outputAssRelPath = `${params.outputDirRel.replace(/\\/g, '/')}/subtitles.ass`;
  const outputSrtRelPath = `${params.outputDirRel.replace(/\\/g, '/')}/subtitles.srt`;
  const coverImageRelPath = `${params.outputDirRel.replace(/\\/g, '/')}/cover.jpg`;

  const [probed, audioMixQa] = await Promise.all([
    probeVisualAssetMetadata(outputVideoRelPath),
    measureAudioMixQa(outputVideoRelPath, {
      expectMuted: effectiveOutputAudioMode === 'mute_for_official_sound' && !resolvedVoAbs
    })
  ]);
  const actualDurationSec = probed?.durationSec ?? totalDurationSec;

  return {
    outputVideoRelPath,
    outputAssRelPath,
    outputSrtRelPath,
    coverImageRelPath,
    actualDurationSec,
    renderDurationMs: Date.now() - startedMs,
    effectiveOutputAudioMode,
    appliedSfxCueCount: musicSfxMix.appliedCueCount,
    audioMixQa,
    shotModesUsed: slots.map((s) => ({
      shotIndex: s.shot.shotIndex,
      renderMode: s.renderMode
    }))
  };
}
