import type {
  BrandLayoutSceneId,
  BrandLayoutTheme,
  BrandSafeZonePreset
} from '@clip/shared';

export interface BrandCanvasRenderSpec {
  name: string;
  brandTagline: string;
  primaryColorHex: string;
  accentColorHex: string;
  defaultWatermarkPos: 'top_left_safe' | 'top_right_safe' | 'bottom_left_safe';
  defaultWatermarkOpacity: number;
  defaultCtaTemplate: string;
  layoutTheme: BrandLayoutTheme;
  logoUrl?: string | null;
}

export interface SafeZoneBounds {
  width: number;
  height: number;
  topPx: number;
  rightPx: number;
  bottomPx: number;
  leftPx: number;
  safeWidth: number;
  safeHeight: number;
  bottomPct: number;
}

export function getSafeZoneBounds(preset: BrandSafeZonePreset): SafeZoneBounds {
  const width = 1080;
  const height = 1920;
  const topPx = Math.round(height * 0.15); // 288px
  const rightPx = Math.round(width * 0.15); // 162px
  const bottomPct = preset === 'affiliate_commerce' ? 36 : 25;
  const bottomPx = Math.round(height * (bottomPct / 100));
  const leftPx = 56;
  return {
    width,
    height,
    topPx,
    rightPx,
    bottomPx,
    leftPx,
    safeWidth: width - leftPx - rightPx,
    safeHeight: height - topPx - bottomPx,
    bottomPct
  };
}

function hexToLinear(byteVal: number): number {
  const s = byteVal / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function computeWcagContrastRatio(hexA: string, hexB: string): number {
  const a = hexA.replace('#', '');
  const b = hexB.replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(a) || !/^[0-9A-Fa-f]{6}$/.test(b)) return 1;
  const lum = (h: string) =>
    0.2126 * hexToLinear(parseInt(h.slice(0, 2), 16)) +
    0.7152 * hexToLinear(parseInt(h.slice(2, 4), 16)) +
    0.0722 * hexToLinear(parseInt(h.slice(4, 6), 16));
  const l1 = lum(a);
  const l2 = lum(b);
  return Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return `rgba(15,23,42,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function drawThemedCard(
  ctx: CanvasRenderingContext2D,
  spec: BrandCanvasRenderSpec,
  x: number,
  y: number,
  w: number,
  h: number,
  alphaOverride?: number
) {
  const t = spec.layoutTheme;
  const r = t.frameBorderRadiusPx;
  const themeId = t.themeId;

  ctx.save();
  if (themeId === 'neo_brutalism_swiss') {
    ctx.fillStyle = '#111111';
    ctx.fillRect(x + 12, y + 12, w, h);
    ctx.fillStyle = hexToRgba(t.neutralBgHex, alphaOverride ?? 0.96);
    ctx.fillRect(x, y, w, h);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#111111';
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
    return;
  }

  if (themeId === 'high_energy_pop_comic') {
    ctx.fillStyle = '#000000';
    drawRoundedRectPath(ctx, x + 10, y + 10, w, h, r);
    ctx.fill();
    ctx.fillStyle = hexToRgba(t.neutralBgHex, alphaOverride ?? 0.94);
    drawRoundedRectPath(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (themeId === 'glassmorphism_modern') {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, hexToRgba(t.neutralBgHex, alphaOverride ?? 0.72));
    grad.addColorStop(1, hexToRgba(spec.accentColorHex, 0.28));
    ctx.fillStyle = grad;
    drawRoundedRectPath(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (themeId === 'dark_tech_neon') {
    ctx.shadowColor = spec.primaryColorHex;
    ctx.shadowBlur = 24;
    ctx.fillStyle = hexToRgba(t.neutralBgHex, alphaOverride ?? 0.9);
    drawRoundedRectPath(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = spec.primaryColorHex;
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (themeId === 'retro_vintage_newspaper') {
    ctx.fillStyle = hexToRgba(t.neutralBgHex, alphaOverride ?? 0.96);
    ctx.fillRect(x, y, w, h);
    ctx.lineWidth = 4;
    ctx.strokeStyle = t.neutralTextHex;
    ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 10, y + 10, w - 20, h - 20);
    ctx.restore();
    return;
  }

  if (themeId === 'dark_luxury_editorial') {
    ctx.fillStyle = hexToRgba(t.neutralBgHex, alphaOverride ?? 0.92);
    drawRoundedRectPath(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = spec.primaryColorHex;
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = hexToRgba(spec.accentColorHex, 0.45);
    drawRoundedRectPath(ctx, x + 10, y + 10, w - 20, h - 20, Math.max(0, r - 2));
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Default / Clean Minimalist / Cinematic / Bold Kinetic / Warm Cozy
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = themeId === 'clean_minimalist_apple' ? 28 : 14;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = hexToRgba(t.neutralBgHex, alphaOverride ?? 0.93);
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = themeId === 'bold_kinetic_type' ? 4 : 2;
  ctx.strokeStyle =
    themeId === 'clean_minimalist_apple'
      ? 'rgba(15,23,42,0.12)'
      : hexToRgba(spec.primaryColorHex, 0.78);
  ctx.stroke();
  ctx.restore();
}

async function loadImageOptional(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawSafeZoneOverlayGuides(ctx: CanvasRenderingContext2D, bounds: SafeZoneBounds) {
  ctx.save();
  ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
  ctx.fillRect(0, 0, bounds.width, bounds.topPx);
  ctx.fillRect(bounds.width - bounds.rightPx, bounds.topPx, bounds.rightPx, bounds.height - bounds.topPx - bounds.bottomPx);
  ctx.fillRect(0, bounds.height - bounds.bottomPx, bounds.width, bounds.bottomPx);

  ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(bounds.leftPx, bounds.topPx, bounds.safeWidth, bounds.safeHeight);
  ctx.setLineDash([]);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px "Segoe UI", sans-serif';
  ctx.fillText('TOP SAFE ZONE (15% KOSONG - STATUS BAR / TAB)', 40, 150);
  ctx.fillText(`BOTTOM MARGIN (${bounds.bottomPct}% TERLARANG - CAPTION / KERANJANG)`, 40, bounds.height - bounds.bottomPx + 65);
  ctx.restore();
}

export async function renderBrandSceneToCanvas(
  canvas: HTMLCanvasElement,
  sceneId: BrandLayoutSceneId,
  spec: BrandCanvasRenderSpec,
  options?: { transparentVideoWindow?: boolean; showSafeZoneGuides?: boolean }
): Promise<void> {
  const bounds = getSafeZoneBounds(spec.layoutTheme.safeZonePreset);
  canvas.width = bounds.width;
  canvas.height = bounds.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const t = spec.layoutTheme;
  const samples = t.sceneSamples;
  const transparentWindow = options?.transparentVideoWindow ?? true;
  const showGuides = options?.showSafeZoneGuides ?? false;

  ctx.clearRect(0, 0, bounds.width, bounds.height);

  // Latar belakang: untuk mode Full Framed pada non-main scene (atau saat preview tidak transparan), beri kanvas tema
  if (!transparentWindow || (sceneId !== 'main_frame' && t.overlayIntensity === 'full_framed')) {
    const bgGrad = ctx.createLinearGradient(0, 0, bounds.width, bounds.height);
    bgGrad.addColorStop(0, t.neutralBgHex);
    bgGrad.addColorStop(1, hexToRgba(spec.primaryColorHex, 0.28));
    ctx.fillStyle = t.neutralBgHex;
    ctx.fillRect(0, 0, bounds.width, bounds.height);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, bounds.width, bounds.height);
  }

  // Elemen dekoratif khusus tema di area aman
  if (t.themeId === 'cinematic_documentary') {
    ctx.fillStyle = 'rgba(0,0,0,0.88)';
    ctx.fillRect(0, 0, bounds.width, 130);
    ctx.fillRect(0, bounds.height - 130, bounds.width, 130);
  }

  const sx = bounds.leftPx;
  const sy = bounds.topPx + 18;
  const sw = bounds.safeWidth;
  const sh = bounds.safeHeight - 36;

  // Watermark / Logo Brand di area aman
  const logoImg = await loadImageOptional(spec.logoUrl);
  ctx.save();
  ctx.globalAlpha = spec.defaultWatermarkOpacity;
  const wmY =
    spec.defaultWatermarkPos === 'bottom_left_safe' ? bounds.height - bounds.bottomPx - 96 : bounds.topPx + 12;
  const wmX =
    spec.defaultWatermarkPos === 'top_right_safe' ? bounds.width - bounds.rightPx - 230 : bounds.leftPx;

  if (logoImg) {
    const ratio = logoImg.width / Math.max(1, logoImg.height);
    const h = 64;
    const w = Math.min(200, Math.round(h * ratio));
    ctx.drawImage(logoImg, wmX, wmY, w, h);
  } else {
    ctx.fillStyle = hexToRgba(t.neutralBgHex, 0.72);
    drawRoundedRectPath(ctx, wmX, wmY, 220, 52, 10);
    ctx.fill();
    ctx.fillStyle = t.neutralTextHex;
    ctx.font = `bold 24px "${t.hookFontFamily}", sans-serif`;
    ctx.fillText((spec.name || 'BRAND KIT').slice(0, 14).toUpperCase(), wmX + 16, wmY + 34);
  }
  ctx.restore();

  if (sceneId === 'intro_hook') {
    const cardY = sy + 120;
    const cardH = Math.min(540, sh - 180);
    drawThemedCard(ctx, spec, sx, cardY, sw, cardH);

    // Badge pembuka
    const badgeText = (samples.introHookBadge || 'WAJIB TAHU').toUpperCase();
    ctx.fillStyle = spec.primaryColorHex;
    drawRoundedRectPath(ctx, sx + 38, cardY + 38, Math.min(sw - 76, 360), 56, Math.min(12, t.frameBorderRadiusPx));
    ctx.fill();
    ctx.fillStyle = computeWcagContrastRatio(spec.primaryColorHex, '#09090B') >= 4.5 ? '#09090B' : '#FFFFFF';
    ctx.font = `bold 28px "${t.hookFontFamily}", sans-serif`;
    ctx.fillText(badgeText, sx + 58, cardY + 76);

    // Headline besar 3-5 detik pertama
    ctx.fillStyle = t.neutralTextHex;
    ctx.font = `bold 64px "${t.hookFontFamily}", sans-serif`;
    const lines = wrapCanvasText(ctx, samples.introHookHeadline || 'Judul Hook Besar 1 Detik', sw - 76, 4);
    lines.forEach((line, idx) => {
      const ly = cardY + 178 + idx * 78;
      if (t.themeId === 'retro_vintage_newspaper' && idx === 0) {
        ctx.fillStyle = hexToRgba(spec.accentColorHex, 0.55);
        ctx.fillRect(sx + 34, ly - 54, Math.min(sw - 68, ctx.measureText(line).width + 18), 64);
        ctx.fillStyle = t.neutralTextHex;
      }
      ctx.fillText(line, sx + 38, ly);
    });

    // Garis aksen bawah kartu
    ctx.fillStyle = spec.accentColorHex;
    ctx.fillRect(sx + 38, cardY + cardH - 42, 160, 10);
  } else if (sceneId === 'main_frame') {
    // Header Hook Ringkas di Atas-Tengah
    const hookH = 148;
    const hookY = sy + 82;
    if (t.overlayIntensity !== 'subtle_native') {
      drawThemedCard(ctx, spec, sx, hookY, sw, hookH, 0.92);
    }
    ctx.fillStyle = t.overlayIntensity === 'subtle_native' ? spec.primaryColorHex : t.neutralTextHex;
    ctx.font = `bold 44px "${t.hookFontFamily}", sans-serif`;
    const hLines = wrapCanvasText(ctx, samples.introHookHeadline || 'Hook Utama', sw - 52, 2);
    hLines.forEach((ln, i) => {
      ctx.fillText(ln, sx + 26, hookY + 60 + i * 52);
    });

    // Bingkai Area Video Utama (Tengah 50%) - Transparan agar video real terlihat
    const frameY = hookY + hookH + 22;
    const subH = 144;
    const frameH = Math.max(320, sh - (frameY - sy) - subH - 28);

    if (t.mainFrameMode === 'split_screen_vertical') {
      const halfH = Math.floor((frameH - 18) / 2);
      ctx.strokeStyle = spec.primaryColorHex;
      ctx.lineWidth = t.themeId === 'neo_brutalism_swiss' ? 8 : 5;
      drawRoundedRectPath(ctx, sx, frameY, sw, halfH, t.frameBorderRadiusPx);
      ctx.stroke();
      drawRoundedRectPath(ctx, sx, frameY + halfH + 18, sw, halfH, t.frameBorderRadiusPx);
      ctx.stroke();

      if (!transparentWindow) {
        ctx.fillStyle = hexToRgba(t.neutralTextHex, 0.55);
        ctx.font = `bold 26px "${t.subtitleFontFamily}", sans-serif`;
        ctx.fillText('SLOT ATAS: KONTEN / DEMO / SCREEN RECORDING', sx + 28, frameY + halfH / 2);
        ctx.fillText('SLOT BAWAH: WAJAH / REAKSI TALENT UGC', sx + 28, frameY + halfH + 18 + halfH / 2);
      }
    } else if (t.overlayIntensity === 'full_framed') {
      ctx.strokeStyle = spec.primaryColorHex;
      ctx.lineWidth = t.themeId === 'neo_brutalism_swiss' ? 8 : 5;
      drawRoundedRectPath(ctx, sx, frameY, sw, frameH, t.frameBorderRadiusPx);
      ctx.stroke();
    }

    // Kotak Subtitle Safe-Zone di Tengah-Bawah
    const subY = frameY + frameH + 20;
    drawThemedCard(ctx, spec, sx, subY, sw, subH, 0.9);
    ctx.fillStyle = spec.primaryColorHex;
    ctx.fillRect(sx + 20, subY + 24, 10, subH - 48);
    ctx.fillStyle = t.neutralTextHex;
    ctx.font = `bold 36px "${t.subtitleFontFamily}", sans-serif`;
    const subLines = wrapCanvasText(ctx, samples.mainCaptionSample || 'Subtitle dinamis aman dari tombol bawah', sw - 76, 2);
    subLines.forEach((ln, i) => {
      ctx.fillText(ln, sx + 48, subY + 62 + i * 44);
    });
  } else if (sceneId === 'highlight_quote') {
    const cardY = sy + 140;
    const cardH = Math.min(620, sh - 200);
    drawThemedCard(ctx, spec, sx, cardY, sw, cardH);

    // Angka / Statistik Besar
    ctx.fillStyle = spec.primaryColorHex;
    ctx.font = `bold 92px "${t.hookFontFamily}", sans-serif`;
    ctx.fillText((samples.highlightMetric || '98% FYP').slice(0, 16), sx + 42, cardY + 132);

    ctx.fillStyle = spec.accentColorHex;
    ctx.fillRect(sx + 42, cardY + 162, sw - 84, 6);

    // Kutipan / Poin Inti
    ctx.fillStyle = t.neutralTextHex;
    ctx.font = `bold 44px "${t.subtitleFontFamily}", sans-serif`;
    const qLines = wrapCanvasText(ctx, `"${samples.highlightQuoteText}"`, sw - 84, 5);
    qLines.forEach((ln, idx) => {
      ctx.fillText(ln, sx + 42, cardY + 236 + idx * 58);
    });
  } else if (sceneId === 'outro_cta') {
    const cardY = sy + 170;
    const cardH = Math.min(480, sh - 240);
    drawThemedCard(ctx, spec, sx, cardY, sw, cardH);

    // Tombol Pill CTA
    ctx.fillStyle = spec.primaryColorHex;
    drawRoundedRectPath(ctx, sx + 42, cardY + 46, sw - 84, 92, Math.min(20, t.frameBorderRadiusPx + 4));
    ctx.fill();
    ctx.fillStyle = computeWcagContrastRatio(spec.primaryColorHex, '#09090B') >= 4.5 ? '#09090B' : '#FFFFFF';
    ctx.font = `bold 38px "${t.hookFontFamily}", sans-serif`;
    const ctaTop = (samples.outroHeadline || 'Follow & Simpan untuk Part 2!').slice(0, 34);
    ctx.fillText(ctaTop, sx + 68, cardY + 106);

    // Ajakan CTA lengkap + Handle akun
    ctx.fillStyle = t.neutralTextHex;
    ctx.font = `bold 36px "${t.subtitleFontFamily}", sans-serif`;
    const ctaLines = wrapCanvasText(
      ctx,
      spec.defaultCtaTemplate || 'Simpan video ini & follow akun kami untuk update rutin!',
      sw - 84,
      3
    );
    ctaLines.forEach((ln, i) => {
      ctx.fillText(ln, sx + 42, cardY + 210 + i * 48);
    });

    ctx.fillStyle = spec.accentColorHex;
    ctx.font = `bold 34px "${t.hookFontFamily}", sans-serif`;
    ctx.fillText(samples.outroHandle || '@namachannel', sx + 42, cardY + cardH - 44);
  }

  if (showGuides) {
    drawSafeZoneOverlayGuides(ctx, bounds);
  }
}

export async function downloadBrandScenePng(
  sceneId: BrandLayoutSceneId,
  spec: BrandCanvasRenderSpec
): Promise<void> {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  await renderBrandSceneToCanvas(canvas, sceneId, spec, {
    transparentVideoWindow: true,
    showSafeZoneGuides: false
  });
  const slug = (spec.name || spec.layoutTheme.themeId)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const link = document.createElement('a');
  link.download = `brand-kit-${slug || 'layout'}-${sceneId}-1080x1920.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadAllBrandScenesPng(spec: BrandCanvasRenderSpec): Promise<void> {
  const scenes: BrandLayoutSceneId[] = ['intro_hook', 'main_frame', 'highlight_quote', 'outro_cta'];
  for (const sc of scenes) {
    await downloadBrandScenePng(sc, spec);
    await new Promise((r) => setTimeout(r, 180));
  }
}
