import { z } from 'zod';
import {
  BrandLayoutThemeSchema,
  GenerateBrandKitDraftResultSchema,
  HexColorSchema,
  type BrandLayoutTheme,
  type BrandLayoutThemeId,
  type BrandLayoutThemePreset,
  type GenerateBrandKitDraftInput,
  type GenerateBrandKitDraftResult,
  type ServiceResult
} from '@clip/shared';
import {
  generateStructuredJsonWithByok,
  getActiveKeyForRole
} from './ai/llm-json.adapter.js';

export const WINDOWS_SAFE_FONTS = [
  'Bahnschrift',
  'Impact',
  'Segoe UI',
  'Georgia',
  'Cambria',
  'Consolas',
  'Calibri',
  'Candara',
  'Trebuchet MS',
  'Verdana',
  'Tahoma',
  'Arial'
] as const;

export const BRAND_LAYOUT_THEME_PRESETS: BrandLayoutThemePreset[] = [
  {
    id: 'dark_tech_neon',
    order: 1,
    name: '1. Dark Tech / Neon Glow',
    shortLabel: 'Dark Tech',
    visualStyle: 'Latar navy gelap, aksen neon cyan-ungu, font display modern tajam.',
    bestForNiches: 'Coding, AI, gadget, tutorial software, gaming.',
    primaryColorHex: '#06B6D4',
    accentColorHex: '#A855F7',
    defaultCaptionStyle: 'hormozi_bold',
    defaultWatermarkOpacity: 0.65,
    defaultCtaTemplate: 'Follow & simpan untuk tips AI & tech terbaru!',
    layoutTheme: {
      themeId: 'dark_tech_neon',
      neutralBgHex: '#0A0F1E',
      neutralTextHex: '#F1F5F9',
      hookFontFamily: 'Bahnschrift',
      subtitleFontFamily: 'Consolas',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'balanced_card',
      mainFrameMode: 'full_screen',
      recommendedColorGrade: 'viral_high_contrast',
      frameBorderRadiusPx: 16,
      sceneSamples: {
        introHookHeadline: 'TOOLS AI GRATIS YANG JARANG DIBAHAS!',
        introHookBadge: 'TECH DROP',
        mainCaptionSample: 'Langsung praktik di layar tanpa instalasi rumit',
        highlightMetric: '10x CEPAT',
        highlightQuoteText: 'Otomatisasi 15 menit hari ini menghemat 10 jam kerja setiap minggu.',
        outroHeadline: 'Follow & Simpan Biar Tidak Lupa!',
        outroHandle: '@techstudio'
      }
    }
  },
  {
    id: 'clean_minimalist_apple',
    order: 2,
    name: '2. Clean Minimalist (Apple Style)',
    shortLabel: 'Clean Minimal',
    visualStyle: 'Latar putih bersih, ruang lega, bayangan halus, tipografi sans modern rapi.',
    bestForNiches: 'Produktivitas, tips karier, edukasi singkat, review produk.',
    primaryColorHex: '#1D4ED8',
    accentColorHex: '#0F172A',
    defaultCaptionStyle: 'clean_minimal',
    defaultWatermarkOpacity: 0.6,
    defaultCtaTemplate: 'Simpan video ini & follow untuk panduan praktis lainnya.',
    layoutTheme: {
      themeId: 'clean_minimalist_apple',
      neutralBgHex: '#F8FAFC',
      neutralTextHex: '#0F172A',
      hookFontFamily: 'Segoe UI',
      subtitleFontFamily: 'Calibri',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'balanced_card',
      mainFrameMode: 'full_screen',
      recommendedColorGrade: 'natural',
      frameBorderRadiusPx: 24,
      sceneSamples: {
        introHookHeadline: 'Cara Kerja 2x Lebih Rapi Tanpa Lembur',
        introHookBadge: 'EDUKASI RINGKAS',
        mainCaptionSample: 'Pisahkan 3 tugas utama sebelum membuka pesan masuk',
        highlightMetric: '80 / 20',
        highlightQuoteText: 'Kejelasan mengalahkan kesibukan: fokus pada 20% aksi berdampak terbesar.',
        outroHeadline: 'Follow untuk Tips Produktivitas Harian',
        outroHandle: '@cleanwork'
      }
    }
  },
  {
    id: 'cinematic_documentary',
    order: 3,
    name: '3. Cinematic Documentary',
    shortLabel: 'Documentary',
    visualStyle: 'Tone teal-orange moody, bingkai film letterbox tipis, subtitle kuning klasik.',
    bestForNiches: 'Fakta unik, sejarah, storytelling, misteri, biografi.',
    primaryColorHex: '#EAB308',
    accentColorHex: '#0D9488',
    defaultCaptionStyle: 'clean_minimal',
    defaultWatermarkOpacity: 0.55,
    defaultCtaTemplate: 'Tulis pendapatmu di komentar & follow untuk kisah berikutnya.',
    layoutTheme: {
      themeId: 'cinematic_documentary',
      neutralBgHex: '#0D1117',
      neutralTextHex: '#FEF9C3',
      hookFontFamily: 'Georgia',
      subtitleFontFamily: 'Segoe UI',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'subtle_native',
      mainFrameMode: 'full_screen',
      recommendedColorGrade: 'cinematic_teal_orange',
      frameBorderRadiusPx: 4,
      sceneSamples: {
        introHookHeadline: 'Kisah Nyata di Balik Keputusan Paling Berani',
        introHookBadge: 'ARSIP KISAH',
        mainCaptionSample: 'Namun satu detail kecil mengubah seluruh arah sejarahnya',
        highlightMetric: '1997 - 2026',
        highlightQuoteText: 'Di balik setiap perubahan besar, selalu ada satu momen sunyi yang menentukan.',
        outroHeadline: 'Lanjut Part 2? Follow & Nyalakan Notifikasi',
        outroHandle: '@arsipcerita'
      }
    }
  },
  {
    id: 'bold_kinetic_type',
    order: 4,
    name: '4. Bold Kinetic Typography',
    shortLabel: 'Bold Kinetic',
    visualStyle: 'Teks raksasa kontras ekstrem hitam-kuning-merah untuk hook kilat 1 detik.',
    bestForNiches: 'Opini, unpopular opinion, motivasi, hook debat cepat.',
    primaryColorHex: '#FACC15',
    accentColorHex: '#EF4444',
    defaultCaptionStyle: 'hormozi_bold',
    defaultWatermarkOpacity: 0.65,
    defaultCtaTemplate: 'Setuju atau tidak? Debat sehat di kolom komentar!',
    layoutTheme: {
      themeId: 'bold_kinetic_type',
      neutralBgHex: '#09090B',
      neutralTextHex: '#FFFFFF',
      hookFontFamily: 'Impact',
      subtitleFontFamily: 'Bahnschrift',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'balanced_card',
      mainFrameMode: 'full_screen',
      recommendedColorGrade: 'viral_high_contrast',
      frameBorderRadiusPx: 8,
      sceneSamples: {
        introHookHeadline: 'STOP LAKUKAN INI KALAU MAU VIEWS NAIK!',
        introHookBadge: 'HOT TAKE',
        mainCaptionSample: 'Penonton memutuskan lanjut atau swipe di detik pertama',
        highlightMetric: '0:01 DROP',
        highlightQuoteText: 'Konten bagus tanpa 3 detik pembuka yang kuat tidak akan sempat ditonton.',
        outroHeadline: 'SETUJU? TULIS DI KOMENTAR!',
        outroHandle: '@boldopinion'
      }
    }
  },
  {
    id: 'glassmorphism_modern',
    order: 5,
    name: '5. Glassmorphism Modern',
    shortLabel: 'Glass Modern',
    visualStyle: 'Kartu kaca buram membulat dengan aksen gradasi biru-indigo futuristik.',
    bestForNiches: 'UI/UX, finansial modern, aplikasi, showcase dashboard.',
    primaryColorHex: '#38BDF8',
    accentColorHex: '#818CF8',
    defaultCaptionStyle: 'clean_minimal',
    defaultWatermarkOpacity: 0.6,
    defaultCtaTemplate: 'Cek link bio & follow untuk ulasan aplikasi modern!',
    layoutTheme: {
      themeId: 'glassmorphism_modern',
      neutralBgHex: '#0F172A',
      neutralTextHex: '#F8FAFC',
      hookFontFamily: 'Segoe UI',
      subtitleFontFamily: 'Trebuchet MS',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'full_framed',
      mainFrameMode: 'split_screen_vertical',
      recommendedColorGrade: 'cinematic_teal_orange',
      frameBorderRadiusPx: 28,
      sceneSamples: {
        introHookHeadline: 'Desain Dashboard yang Bikin User Betah',
        introHookBadge: 'UI / FINTECH',
        mainCaptionSample: 'Perhatikan jarak ruang dan hierarki angka utama di layar',
        highlightMetric: '+42% CTR',
        highlightQuoteText: 'Antarmuka yang jernih membuat keputusan rumit terasa semudah satu klik.',
        outroHeadline: 'Simpan Referensi Ini & Follow Channel',
        outroHandle: '@modernui'
      }
    }
  },
  {
    id: 'retro_vintage_newspaper',
    order: 6,
    name: '6. Retro / Vintage Newspaper',
    shortLabel: 'Retro News',
    visualStyle: 'Nuansa koran klasik krem-tinta hitam, font serif editorial, aksen stabilo.',
    bestForNiches: 'Berita viral, analisis kasus, cerita rakyat, investigasi.',
    primaryColorHex: '#B91C1C',
    accentColorHex: '#EAB308',
    defaultCaptionStyle: 'clean_minimal',
    defaultWatermarkOpacity: 0.6,
    defaultCtaTemplate: 'Follow untuk bedah kasus & berita viral tiap hari.',
    layoutTheme: {
      themeId: 'retro_vintage_newspaper',
      neutralBgHex: '#F4ECD8',
      neutralTextHex: '#1C1917',
      hookFontFamily: 'Georgia',
      subtitleFontFamily: 'Cambria',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'full_framed',
      mainFrameMode: 'full_screen',
      recommendedColorGrade: 'warm_holiday_film',
      frameBorderRadiusPx: 0,
      sceneSamples: {
        introHookHeadline: 'EDISI KHUSUS: Fakta Kasus yang Terlewat Media',
        introHookBadge: 'LAPORAN KHUSUS',
        mainCaptionSample: 'Bukti kronologi ini menjawab tanda tanya sejak awal',
        highlightMetric: 'FAKTA #01',
        highlightQuoteText: 'Ketika data disusun berurutan, pola yang tersembunyi terlihat sangat jelas.',
        outroHeadline: 'Ikuti Lanjutan Investigasi di Akun Ini',
        outroHandle: '@wartakasus'
      }
    }
  },
  {
    id: 'high_energy_pop_comic',
    order: 7,
    name: '7. High-Energy Pop / Comic',
    shortLabel: 'Pop Comic',
    visualStyle: 'Warna kuning-magenta cerah, garis tepi hitam tebal, energi playful tinggi.',
    bestForNiches: 'Hiburan, komedi, challenge, fakta seru, reaksi cepat.',
    primaryColorHex: '#FACC15',
    accentColorHex: '#EC4899',
    defaultCaptionStyle: 'hormozi_bold',
    defaultWatermarkOpacity: 0.7,
    defaultCtaTemplate: 'Tag temanmu yang wajib nonton ini & klik Follow!',
    layoutTheme: {
      themeId: 'high_energy_pop_comic',
      neutralBgHex: '#1E1B4B',
      neutralTextHex: '#FFFFFF',
      hookFontFamily: 'Impact',
      subtitleFontFamily: 'Verdana',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'balanced_card',
      mainFrameMode: 'split_screen_vertical',
      recommendedColorGrade: 'viral_high_contrast',
      frameBorderRadiusPx: 14,
      sceneSamples: {
        introHookHeadline: 'PLOT TWIST YANG TIDAK ADA DI SKENARIO!',
        introHookBadge: 'SERU BANGET',
        mainCaptionSample: 'Tunggu sampai detik terakhir buat lihat ekspresinya',
        highlightMetric: '100% KAGET',
        highlightQuoteText: 'Momen spontan 3 detik lebih menghibur daripada naskah panjang.',
        outroHeadline: 'TAG TEMANMU & FOLLOW SEKARANG!',
        outroHandle: '@popfun'
      }
    }
  },
  {
    id: 'warm_aesthetic_cozy',
    order: 8,
    name: '8. Warm Aesthetic / Cozy',
    shortLabel: 'Warm Cozy',
    visualStyle: 'Palet earth tone krem, cokelat hangat & sage olive dengan font lembut.',
    bestForNiches: 'Daily vlog, cerita santai, resep, self-improvement, skincare.',
    primaryColorHex: '#92400E',
    accentColorHex: '#4D7C0F',
    defaultCaptionStyle: 'clean_minimal',
    defaultWatermarkOpacity: 0.55,
    defaultCtaTemplate: 'Simpan untuk rutinitasmu & follow untuk cerita hangat lainnya.',
    layoutTheme: {
      themeId: 'warm_aesthetic_cozy',
      neutralBgHex: '#F7F1E5',
      neutralTextHex: '#292524',
      hookFontFamily: 'Georgia',
      subtitleFontFamily: 'Candara',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'subtle_native',
      mainFrameMode: 'full_screen',
      recommendedColorGrade: 'warm_holiday_film',
      frameBorderRadiusPx: 20,
      sceneSamples: {
        introHookHeadline: 'Ritual 10 Menit Pagi yang Bikin Hati Tenang',
        introHookBadge: 'DAILY NOTES',
        mainCaptionSample: 'Mulai pelan tanpa terburu-buru membuka layar ponsel',
        highlightMetric: '10 MENIT',
        highlightQuoteText: 'Perubahan kecil yang dilakukan setiap hari selalu menang dalam jangka panjang.',
        outroHeadline: 'Simpan & Follow untuk Jurnal Harian',
        outroHandle: '@cozydiary'
      }
    }
  },
  {
    id: 'neo_brutalism_swiss',
    order: 9,
    name: '9. Neo-Brutalism / Swiss Grid',
    shortLabel: 'Neo-Brutalism',
    visualStyle: 'Grid poster tegas, hard shadow hitam pekat, warna oranye-biru solid mencolok.',
    bestForNiches: 'Desain grafis, bisnis kreatif, fakta data, infografis.',
    primaryColorHex: '#FF5722',
    accentColorHex: '#2563EB',
    defaultCaptionStyle: 'hormozi_bold',
    defaultWatermarkOpacity: 0.7,
    defaultCtaTemplate: 'Simpan infografis ini & follow untuk data kreatif lainnya!',
    layoutTheme: {
      themeId: 'neo_brutalism_swiss',
      neutralBgHex: '#FEFCE8',
      neutralTextHex: '#111111',
      hookFontFamily: 'Bahnschrift',
      subtitleFontFamily: 'Tahoma',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'full_framed',
      mainFrameMode: 'split_screen_vertical',
      recommendedColorGrade: 'viral_high_contrast',
      frameBorderRadiusPx: 0,
      sceneSamples: {
        introHookHeadline: '3 ANGKA BISNIS YANG WAJIB KREATOR TAHU',
        introHookBadge: 'DATA GRID',
        mainCaptionSample: 'Bandingkan biaya produksi vs nilai jangka panjang tiap konten',
        highlightMetric: '3.4x ROI',
        highlightQuoteText: 'Struktur grid yang rapi membuat data kompleks terbaca dalam 2 detik.',
        outroHeadline: 'SIMPAN POSTER INI & FOLLOW!',
        outroHandle: '@swissgrid'
      }
    }
  },
  {
    id: 'dark_luxury_editorial',
    order: 10,
    name: '10. Dark Luxury / Editorial',
    shortLabel: 'Dark Luxury',
    visualStyle: 'Hitam pekat elegan, aksen emas metalik & perak, font serif editorial mewah.',
    bestForNiches: 'Bisnis, mindset, branding, properti, jam tangan/otomotif.',
    primaryColorHex: '#D4AF37',
    accentColorHex: '#CBD5E1',
    defaultCaptionStyle: 'clean_minimal',
    defaultWatermarkOpacity: 0.55,
    defaultCtaTemplate: 'Follow untuk wawasan bisnis & branding kelas atas.',
    layoutTheme: {
      themeId: 'dark_luxury_editorial',
      neutralBgHex: '#09090B',
      neutralTextHex: '#F5F0E6',
      hookFontFamily: 'Georgia',
      subtitleFontFamily: 'Cambria',
      safeZonePreset: 'creator_standard',
      overlayIntensity: 'balanced_card',
      mainFrameMode: 'full_screen',
      recommendedColorGrade: 'moody_cinema',
      frameBorderRadiusPx: 4,
      sceneSamples: {
        introHookHeadline: 'Mengapa Brand Mewah Tidak Pernah Diskon Sembarangan',
        introHookBadge: 'EDITORIAL',
        mainCaptionSample: 'Nilai persepsi dibangun lewat konsistensi detail terkecil',
        highlightMetric: 'TOP 1%',
        highlightQuoteText: 'Kualitas yang konsisten berbicara lebih keras daripada teriakan promo.',
        outroHeadline: 'Follow untuk Wawasan Branding & Bisnis',
        outroHandle: '@luxeditorial'
      }
    }
  }
];

export function getBrandLayoutPresetById(themeId: BrandLayoutThemeId): BrandLayoutThemePreset {
  return BRAND_LAYOUT_THEME_PRESETS.find((p) => p.id === themeId) ?? BRAND_LAYOUT_THEME_PRESETS[0];
}

function hexToLinearChannel(hexByte: number): number {
  const s = hexByte / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function computeHexContrastRatio(hexA: string, hexB: string): number {
  const cleanA = hexA.replace('#', '');
  const cleanB = hexB.replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(cleanA) || !/^[0-9A-Fa-f]{6}$/.test(cleanB)) return 1;

  const lum = (hex: string) => {
    const r = hexToLinearChannel(parseInt(hex.slice(0, 2), 16));
    const g = hexToLinearChannel(parseInt(hex.slice(2, 4), 16));
    const b = hexToLinearChannel(parseInt(hex.slice(4, 6), 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(cleanA);
  const l2 = lum(cleanB);
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  return Math.round(ratio * 100) / 100;
}

function matchThemeFromNiche(nichePrompt: string, preferredThemeId?: BrandLayoutThemeId): {
  preset: BrandLayoutThemePreset;
  reason: string;
} {
  if (preferredThemeId) {
    const p = getBrandLayoutPresetById(preferredThemeId);
    return {
      preset: p,
      reason: `Menggunakan tema pilihan Anda (${p.name}) dengan palet warna & pasangan font Windows-native teruji.`
    };
  }

  const lower = nichePrompt.toLowerCase();
  const matchers: Array<{ id: BrandLayoutThemeId; regex: RegExp; reason: string }> = [
    {
      id: 'dark_tech_neon',
      regex: /\b(coding|code|ai|tech|teknologi|gadget|software|gaming|developer|hp|smartphone|laptop|cyber)\b/i,
      reason: 'Niche teknologi/AI/gadget paling menonjol memakai latar gelap + aksen neon cyan-ungu dengan font modern.'
    },
    {
      id: 'clean_minimalist_apple',
      regex: /\b(produktivitas|karier|karir|kerja|edukasi|tutorial|review\s+produk|minimalis|apple|belajar|tips)\b/i,
      reason: 'Niche edukasi & produktivitas terlihat paling kredibel dengan ruang kosong bersih ala Clean Minimalist.'
    },
    {
      id: 'cinematic_documentary',
      regex: /\b(sejarah|misteri|biografi|dokumenter|documentary|fakta\s+unik|storytelling|kisah\s+nyata|film)\b/i,
      reason: 'Konten storytelling & fakta unik sangat kuat dengan tone teal-orange moody serta tipografi dokumenter.'
    },
    {
      id: 'bold_kinetic_type',
      regex: /\b(opini|unpopular|motivasi|debat|hot\s+take|hook\s+cepat|mindset\s+keras|kontroversi)\b/i,
      reason: 'Konten opini & motivasi butuh teks raksasa kontras ekstrem hitam-kuning agar menahan swipe di detik 0:01.'
    },
    {
      id: 'glassmorphism_modern',
      regex: /\b(ui\/?ux|finansial|fintech|saham|investasi|aplikasi|saas|dashboard|crypto|keuangan)\b/i,
      reason: 'Niche finansial modern & UI/UX sangat cocok dengan estetika frosted glass card yang bersih dan futuristik.'
    },
    {
      id: 'retro_vintage_newspaper',
      regex: /\b(berita|viral|kasus|investigasi|konspirasi|koran|kriminal|cerita\s+rakyat|arsip|news)\b/i,
      reason: 'Konten berita viral & analisis kasus terasa paling otentik dengan gaya kliping koran vintage & stabilo.'
    },
    {
      id: 'high_energy_pop_comic',
      regex: /\b(hiburan|komedi|lucu|challenge|tantangan|prank|meme|fakta\s+seru|reaction|reaksi|pop)\b/i,
      reason: 'Konten hiburan & challenge butuh warna cerah berenergi tinggi + outline tebal agar langsung mencuri mata.'
    },
    {
      id: 'warm_aesthetic_cozy',
      regex: /\b(vlog|daily|resep|masak|kopi|skincare|beauty|self-?improvement|santai|jurnal|healing|aesthetic|cozy)\b/i,
      reason: 'Konten daily vlog, skincare & lifestyle terasa paling akrab dengan palet earth tone hangat dan font lembut.'
    },
    {
      id: 'neo_brutalism_swiss',
      regex: /\b(desain\s+grafis|infografis|data|statistik|bisnis\s+kreatif|poster|agency|marketing|branding\s+kreatif)\b/i,
      reason: 'Konten data, desain, & bisnis kreatif sangat kuat memakai Swiss Grid + hard shadow yang mudah dipindai.'
    },
    {
      id: 'dark_luxury_editorial',
      regex: /\b(mewah|luxury|properti|otomotif|mobil|jam\s+tangan|bisnis|ceo|eksekutif|wealth|branding|editorial)\b/i,
      reason: 'Niche bisnis, properti, & luxury memancarkan wibawa tertinggi dengan latar hitam pekat, emas, & serif elegan.'
    }
  ];

  for (const m of matchers) {
    if (m.regex.test(lower)) {
      return { preset: getBrandLayoutPresetById(m.id), reason: m.reason };
    }
  }

  return {
    preset: getBrandLayoutPresetById('clean_minimalist_apple'),
    reason: 'Dipilih Clean Minimalist sebagai dasar serbaguna ber-kontras tinggi (Anda dapat mengganti ke 9 tema lain dalam 1 klik).'
  };
}

const nullSafeStr = (maxLen: number) =>
  z.preprocess(
    (v) => {
      if (v === null || v === undefined) return '';
      if (typeof v === 'string') return v.replace(/\u2014/g, '-').trim().slice(0, maxLen);
      return '';
    },
    z.string().max(maxLen)
  );

const nullSafeHex = z.preprocess((v) => {
  if (typeof v !== 'string') return undefined;
  const trimmed = v.trim().toUpperCase();
  return HexColorSchema.safeParse(trimmed).success ? trimmed : undefined;
}, HexColorSchema.optional());

export const AiBrandKitDraftSchema = z.object({
  brandTagline: nullSafeStr(135),
  defaultCtaTemplate: nullSafeStr(115),
  primaryColorHex: nullSafeHex,
  accentColorHex: nullSafeHex,
  introHookHeadline: nullSafeStr(85),
  introHookBadge: nullSafeStr(30),
  mainCaptionSample: nullSafeStr(85),
  highlightMetric: nullSafeStr(26),
  highlightQuoteText: nullSafeStr(115),
  outroHeadline: nullSafeStr(60),
  matchReason: nullSafeStr(240)
});

function buildHandleFromBrandName(brandName: string): string {
  const slug = brandName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 24);
  return `@${slug || 'brandstudio'}`;
}

export async function generateBrandKitDraft(
  userId: string,
  input: GenerateBrandKitDraftInput
): Promise<ServiceResult<GenerateBrandKitDraftResult>> {
  const { preset, reason } = matchThemeFromNiche(input.nichePrompt, input.preferredThemeId);
  const handle = buildHandleFromBrandName(input.brandName);
  const isAffiliateHint =
    input.safeZonePreset === 'affiliate_commerce' ||
    /\b(affiliate|keranjang\s+kuning|tiktok\s*shop|shopee|tokopedia|jualan|produk)\b/i.test(input.nichePrompt);
  const safeZonePreset = isAffiliateHint ? 'affiliate_commerce' : input.safeZonePreset;

  let brandTagline = `${preset.shortLabel} | ${input.nichePrompt.slice(0, 90)}`;
  let primaryColorHex = preset.primaryColorHex;
  let accentColorHex = preset.accentColorHex;
  let defaultCtaTemplate = isAffiliateHint
    ? `Cek keranjang kuning sekarang & follow ${handle}!`
    : preset.defaultCtaTemplate;
  let matchReason = reason;
  let sceneSamples = {
    ...preset.layoutTheme.sceneSamples,
    outroHandle: handle
  };

  let generationMode: 'local_deterministic' | 'ai_byok' = 'local_deterministic';
  let aiFallbackNote: string | null = null;

  if (input.useAi) {
    const activeKey = await getActiveKeyForRole(userId, 'brain');
    if (!activeKey) {
      aiFallbackNote =
        'Kunci AI BYOK belum aktif; draft Brand Layout Kit disusun otomatis memakai mesin preset lokal ($0).';
    } else {
      try {
        const aiRes = await generateStructuredJsonWithByok({
          key: activeKey,
          systemPrompt:
            'Kamu adalah Senior Brand & Motion Art Director untuk YouTube Shorts & TikTok 9:16. Sesuaikan copy 4 scene Brand Layout Kit (Intro Hook, Main Caption, Highlight/Quote, Outro CTA) agar super tajam sesuai nama brand & niche pengguna. Gunakan Bahasa Indonesia alami tanpa em-dash, singkat dan terbaca dalam 1 detik. Boleh pertahankan atau sesuaikan hex warna primer/aksen tetap kontras tinggi.',
          userPrompt: JSON.stringify({
            brandName: input.brandName,
            nichePrompt: input.nichePrompt,
            selectedTheme: {
              id: preset.id,
              name: preset.name,
              visualStyle: preset.visualStyle,
              neutralBgHex: preset.layoutTheme.neutralBgHex,
              neutralTextHex: preset.layoutTheme.neutralTextHex,
              primaryColorHex: preset.primaryColorHex,
              accentColorHex: preset.accentColorHex
            },
            safeZonePreset,
            instruction:
              'Kembalikan JSON ketat: { brandTagline, defaultCtaTemplate, primaryColorHex (#RRGGBB opsional), accentColorHex (#RRGGBB opsional), introHookHeadline (<= 65 kar), introHookBadge (<= 22 kar), mainCaptionSample (<= 75 kar), highlightMetric (<= 20 kar), highlightQuoteText (<= 100 kar), outroHeadline (<= 55 kar), matchReason (1 kalimat alasan kecocokan tema) }.'
          }),
          maxOutputTokens: 900
        });

        const parsedAi = AiBrandKitDraftSchema.safeParse(aiRes.json);
        if (parsedAi.success) {
          const d = parsedAi.data;
          if (d.brandTagline.length >= 4) brandTagline = d.brandTagline;
          if (d.defaultCtaTemplate.length >= 4) defaultCtaTemplate = d.defaultCtaTemplate;
          if (d.primaryColorHex) primaryColorHex = d.primaryColorHex;
          if (d.accentColorHex) accentColorHex = d.accentColorHex;
          if (d.matchReason.length >= 10) matchReason = d.matchReason;
          sceneSamples = {
            introHookHeadline: d.introHookHeadline.length >= 4 ? d.introHookHeadline : sceneSamples.introHookHeadline,
            introHookBadge: d.introHookBadge.length >= 2 ? d.introHookBadge : sceneSamples.introHookBadge,
            mainCaptionSample: d.mainCaptionSample.length >= 4 ? d.mainCaptionSample : sceneSamples.mainCaptionSample,
            highlightMetric: d.highlightMetric.length >= 2 ? d.highlightMetric : sceneSamples.highlightMetric,
            highlightQuoteText: d.highlightQuoteText.length >= 6 ? d.highlightQuoteText : sceneSamples.highlightQuoteText,
            outroHeadline: d.outroHeadline.length >= 4 ? d.outroHeadline : sceneSamples.outroHeadline,
            outroHandle: handle
          };
          generationMode = 'ai_byok';
        } else {
          aiFallbackNote = 'Respons AI tidak sesuai format kit; otomatis memakai draft preset lokal ($0).';
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        aiFallbackNote = /429|quota|limit|503/i.test(msg)
          ? 'Kuota AI BYOK sedang penuh sementara; draft Brand Layout Kit tetap dibuat oleh mesin lokal ($0).'
          : 'Koneksi AI BYOK terputus; draft Brand Layout Kit tetap dibuat oleh mesin lokal ($0).';
      }
    }
  }

  const layoutTheme: BrandLayoutTheme = BrandLayoutThemeSchema.parse({
    ...preset.layoutTheme,
    safeZonePreset,
    sceneSamples
  });

  const contrastRatio = computeHexContrastRatio(layoutTheme.neutralBgHex, layoutTheme.neutralTextHex);
  const contrastPassAa = contrastRatio >= 4.5;

  const result = GenerateBrandKitDraftResultSchema.parse({
    generationMode,
    aiFallbackNote,
    matchedThemeId: preset.id,
    matchedThemeName: preset.name,
    matchReason: matchReason.replace(/\u2014/g, '-').slice(0, 260),
    contrastRatio,
    contrastPassAa,
    draft: {
      name: input.brandName.trim(),
      brandTagline: brandTagline.replace(/\u2014/g, '-').slice(0, 140),
      primaryColorHex,
      accentColorHex,
      captionFontFamily: layoutTheme.subtitleFontFamily,
      defaultCaptionStyle: preset.defaultCaptionStyle,
      defaultWatermarkPos: 'top_left_safe',
      defaultWatermarkOpacity: preset.defaultWatermarkOpacity,
      defaultCtaTemplate: defaultCtaTemplate.replace(/\u2014/g, '-').slice(0, 120),
      layoutTheme
    }
  });

  return { ok: true, data: result };
}
