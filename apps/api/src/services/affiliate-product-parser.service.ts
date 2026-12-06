import {
  AffiliateProductBriefSchema,
  type AffiliateCategory,
  type AffiliateHookAngle,
  type AffiliateMarketplace,
  type AffiliateProductBrief,
  type OverclaimFlag
} from '@clip/shared';
import {
  compactTextForTokenBudget,
  generateStructuredJsonWithByok,
  getActiveKeyForRole
} from './ai/llm-json.adapter.js';

interface OverclaimPattern {
  regex: RegExp;
  category: 'medical_bpom' | 'absolute_guarantee';
  severity: 'high' | 'medium';
  reason: string;
  safeRewrite: string;
}

const OVERCLAIM_PATTERNS: OverclaimPattern[] = [
  {
    regex: /\b(sembuh\s+total|menyembuhkan\s+(kanker|diabetes|stroke|jantung|penyakit|asam\s+urat|hipertensi)|obat\s+mujarab)\b/gi,
    category: 'medical_bpom',
    severity: 'high',
    reason: 'Klaim penyembuhan medis dilarang keras di TikTok Shop, Shopee Video, & regulasi BPOM untuk produk non-resep.',
    safeRewrite: 'Gunakan frasa: "membantu merawat dan mendukung kenyamanan aktivitas harian".'
  },
  {
    regex: /\b(putih\s+permanen|putih\s+instan|kinclong\s+dalam\s+\d+\s*(jam|hari)|cerah\s+permanen)\b/gi,
    category: 'medical_bpom',
    severity: 'high',
    reason: 'Klaim hasil permanen atau waktu instan berisiko tinggi terkena pelanggaran konten kecantikan/skincare.',
    safeRewrite: 'Gunakan frasa: "membantu kulit tampak lebih cerah dan terawat dengan pemakaian rutin".'
  },
  {
    regex: /\b(turun\s+\d+\s*kg\s+dalam\s+\d+\s*(hari|minggu)|pelangsing\s+instan|bakar\s+lemak\s+tanpa\s+olahraga)\b/gi,
    category: 'medical_bpom',
    severity: 'high',
    reason: 'Klaim penurunan berat badan drastis dalam waktu singkat melanggar kebijakan iklan kesehatan marketplace.',
    safeRewrite: 'Gunakan frasa: "mendukung pola hidup sehat jika diimbangi asupan gizi seimbang".'
  },
  {
    regex: /\b(bebas\s+efek\s+samping\s+100%|tanpa\s+efek\s+samping\s+sama\s+sekali|hilangkan\s+jerawat\s+100%)\b/gi,
    category: 'medical_bpom',
    severity: 'high',
    reason: 'Klaim absolut 100% tanpa reaksi kulit berisiko ditolak moderasi produk perawatan.',
    safeRewrite: 'Gunakan frasa: "diformulasikan lembut dan nyaman untuk pemakaian harian (sesuaikan kondisi kulit)".'
  },
  {
    regex: /\b(100%\s+ampuh|dijamin\s+berhasil|pasti\s+cocok\s+semua\s+orang|anti\s+gagal\s+100%)\b/gi,
    category: 'absolute_guarantee',
    severity: 'medium',
    reason: 'Janji hasil absolut 100% sering memicu peringatan klaim berlebihan (exaggerated claim).',
    safeRewrite: 'Gunakan frasa: "banyak dipilih pengguna karena praktis dan terasa manfaatnya saat digunakan rutin".'
  },
  {
    regex: /\b(terbaik\s*(#|nomor|no\.?)\s*1\s+di\s+(dunia|indonesia)|paling\s+bagus\s+sedunia)\b/gi,
    category: 'absolute_guarantee',
    severity: 'medium',
    reason: 'Klaim superlatif "#1" tanpa bukti lembaga resmi berisiko diturunkan oleh sistem moderasi marketplace.',
    safeRewrite: 'Gunakan frasa: "salah satu pilihan favorit dengan ulasan positif dari pembeli".'
  }
];

interface CrossMarketplaceRule {
  target: AffiliateMarketplace;
  forbiddenRegex: RegExp;
  note: string;
  safeRewrite: string;
}

const CROSS_MARKETPLACE_RULES: CrossMarketplaceRule[] = [
  {
    target: 'tiktok_shop',
    forbiddenRegex: /\b(shopee|keranjang\s+oren|keranjang\s+orange|tokopedia|tokped|lazada|blibli)\b/gi,
    note: 'Menyebut marketplace lain pada target TikTok Shop berisiko terkena pembatasan jangkauan (shadowban).',
    safeRewrite: 'Ganti arahan ke "cek keranjang kuning di pojok kiri bawah".'
  },
  {
    target: 'shopee_video',
    forbiddenRegex: /\b(tiktok\s*shop|keranjang\s+kuning|tokopedia|tokped|lazada|blibli)\b/gi,
    note: 'Menyebut TikTok Shop/keranjang kuning di Shopee Video berisiko menurunkan distribusi video.',
    safeRewrite: 'Ganti arahan ke "cek keranjang oranye di pojok kiri bawah".'
  },
  {
    target: 'tokopedia',
    forbiddenRegex: /\b(tiktok\s*shop|keranjang\s+kuning|shopee|keranjang\s+oren|keranjang\s+orange|lazada)\b/gi,
    note: 'Menyebut kompetitor di konten Tokopedia dapat memicu penolakan moderasi konten afiliasi.',
    safeRewrite: 'Ganti arahan ke "klik tautan produk resmi di bagian bawah layar".'
  }
];

const CATEGORY_PAIN_POINTS: Record<AffiliateCategory, string[]> = {
  skincare_beauty: [
    'Bingung cari perawatan harian yang ringan, tidak lengket, dan nyaman dipakai sebelum beraktivitas',
    'Khawatir salah pilih produk yang terasa berat atau kurang ramah di kantong untuk pemakaian rutin',
    'Ingin rutinitas perawatan yang praktis tanpa perlu terlalu banyak langkah rumit'
  ],
  fashion: [
    'Sering kecewa saat bahan terasa panas, kaku, atau potongan kurang rapi ketika dipakai seharian',
    'Sulit mencari model yang mudah dipadupadankan untuk acara santai hingga semi-formal',
    'Ragu soal ukuran dan jatuh bahan saat belanja pakaian secara online'
  ],
  gadget_tech: [
    'Perangkat lama cepat habis baterai, ribet kabel, atau kurang praktis dibawa bepergian',
    'Bingung membedakan spesifikasi nyata dengan gimik saat memilih aksesori harian',
    'Ingin alat kerja/konten yang langsung siap pakai tanpa pengaturan rumit'
  ],
  home_living: [
    'Area rumah cepat berantakan atau pekerjaan bersih-bersih menyita terlalu banyak waktu',
    'Barang murah sebelumnya cepat rusak atau kurang kokoh untuk pemakaian setiap hari',
    'Ingin perlengkapan rumah yang ringkas, rapi, dan mempermudah rutinitas keluarga'
  ],
  food_beverage: [
    'Cari camilan atau minuman praktis yang rasanya konsisten tanpa ribet menyiapkan dari nol',
    'Khawatir kemasan kurang aman saat pengiriman jarak jauh',
    'Ingin stok harian yang pas dinikmati saat kerja, santai, atau kumpul keluarga'
  ],
  health_wellness: [
    'Aktivitas padat membuat butuh pendamping rutinitas sehat yang mudah dikonsumsi atau dipakai',
    'Sering bingung memeriksa komposisi, cara pakai, dan keaslian produk harian',
    'Ingin pilihan perawatan diri yang realistis untuk dipakai konsisten'
  ],
  general: [
    'Ingin produk harian yang fungsional, jelas kualitasnya, dan sepadan dengan harganya',
    'Ragu sebelum checkout karena ingin melihat bukti pemakaian nyata terlebih dahulu',
    'Mencari penawaran promo terbaik yang memang berguna dipakai jangka panjang'
  ]
};

const CATEGORY_TARGET_BUYERS: Record<AffiliateCategory, string> = {
  skincare_beauty: 'Pria & wanita usia 18-35 tahun yang mencari perawatan harian praktis dan terjangkau',
  fashion: 'Pembeli aktif usia 18-38 tahun yang mengutamakan kenyamanan bahan dan tampilan rapi setiap hari',
  gadget_tech: 'Pelajar, pekerja, dan kreator usia 18-40 tahun yang butuh perangkat praktis penunjang produktivitas',
  home_living: 'Keluarga muda, anak kos, dan ibu rumah tangga yang ingin rumah lebih rapi & efisien',
  food_beverage: 'Pecinta kuliner & pekerja sibuk yang mencari stok makanan/minuman praktis berkualitas',
  health_wellness: 'Dewasa aktif usia 22-45 tahun yang peduli rutinitas kebugaran dan perawatan diri harian',
  general: 'Pembeli online harian yang mencari solusi praktis dengan nilai harga terbaik'
};

function defaultMarketplaceCta(marketplace: AffiliateMarketplace): string {
  if (marketplace === 'tiktok_shop') return 'Cek detail & promo aktifnya di keranjang kuning pojok kiri bawah.';
  if (marketplace === 'shopee_video') return 'Klik keranjang oranye di kiri bawah untuk cek voucher & stok hari ini.';
  if (marketplace === 'tokopedia') return 'Klik tautan produk resmi di bawah layar sebelum promo berakhir.';
  return 'Klik tautan produk di kiri bawah layar untuk melihat varian & promo terbaru.';
}

export function auditAffiliateOverclaims(
  rawText: string,
  marketplace: AffiliateMarketplace
): AffiliateProductBrief['overclaimAudit'] {
  const flags: OverclaimFlag[] = [];
  const crossMarketplaceFlags: string[] = [];
  const seen = new Set<string>();

  for (const rule of OVERCLAIM_PATTERNS) {
    const matches = rawText.match(rule.regex);
    if (!matches) continue;
    for (const m of matches) {
      const term = m.trim();
      const dedupeKey = `${rule.category}:${term.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      flags.push({
        term,
        category: rule.category,
        severity: rule.severity,
        reason: rule.reason,
        safeRewrite: rule.safeRewrite
      });
    }
  }

  for (const cm of CROSS_MARKETPLACE_RULES) {
    if (cm.target !== marketplace) continue;
    const matches = rawText.match(cm.forbiddenRegex);
    if (!matches) continue;
    for (const m of matches) {
      const term = m.trim();
      const dedupeKey = `cross:${term.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      crossMarketplaceFlags.push(`Terdeteksi sebutan "${term}": ${cm.note}`);
      flags.push({
        term,
        category: 'cross_marketplace',
        severity: 'high',
        reason: cm.note,
        safeRewrite: cm.safeRewrite
      });
    }
  }

  const hasHigh = flags.some((f) => f.severity === 'high');
  const hasMedium = flags.some((f) => f.severity === 'medium');
  const riskLevel = hasHigh ? 'high_risk' : hasMedium ? 'warning' : 'safe';

  const safeSummary =
    riskLevel === 'high_risk'
      ? `Ditemukan ${flags.length} frasa berisiko tinggi (klaim medis/absolut atau sebutan marketplace kompetitor). Revisi sebelum dipakai ke skrip video.`
      : riskLevel === 'warning'
        ? `Ditemukan ${flags.length} klaim hiperbolis ringan. Disarankan memakai bahasa testimoni jujur agar aman dari moderasi.`
        : 'Deskripsi produk lolos pemeriksaan awal Anti-Overclaim & bebas sebutan marketplace kompetitor.';

  return {
    riskLevel,
    flags: flags.slice(0, 30),
    crossMarketplaceFlags: crossMarketplaceFlags.slice(0, 10),
    safeSummary
  };
}

function extractUspLines(title: string, rawDescription: string, discountPct: number | null): string[] {
  const lines = rawDescription
    .split(/\r?\n|[.;•]+/)
    .map((s) => s.replace(/^[-*\d.)\s]+/, '').trim())
    .filter((s) => s.length >= 12 && s.length <= 210);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const key = line.toLowerCase().slice(0, 48);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(line);
    if (unique.length >= 5) break;
  }

  if (discountPct && discountPct >= 5) {
    unique.unshift(`Sedang ada selisih harga promo hemat sekitar ${discountPct}% dibanding harga normal.`);
  }

  if (unique.length === 0) {
    unique.push(`${title} hadir sebagai pilihan praktis dengan detail spesifikasi yang siap didemokan langsung.`);
  }

  return unique.slice(0, 6);
}

function buildSevenDayAngles(params: {
  title: string;
  uspPoints: string[];
  painPoints: string[];
  marketplace: AffiliateMarketplace;
  discountPct: number | null;
}): AffiliateHookAngle[] {
  const { title, uspPoints, painPoints, marketplace, discountPct } = params;
  const cta = defaultMarketplaceCta(marketplace);
  const topUsp = uspPoints[0] ?? `keunggulan utama ${title}`;
  const secondUsp = uspPoints[1] ?? topUsp;
  const topPain = painPoints[0] ?? 'masalah harian yang sering dialami pembeli';
  const promoText = discountPct && discountPct >= 5
    ? `lagi ada potongan sekitar ${discountPct}%`
    : 'stok dan harga promonya bisa berubah sewaktu-waktu';

  return [
    {
      dayNumber: 1,
      angleCode: 'pas_hook',
      angleLabel: 'Hari 1: Masalah -> Solusi (PAS)',
      hookLine: `Masih sering alami ${topPain.toLowerCase()}? Coba lihat kenapa ${title} banyak dicari.`,
      ctaLine: cta
    },
    {
      dayNumber: 2,
      angleCode: 'unboxing_demo',
      angleLabel: 'Hari 2: Unboxing & Demo Pemakaian',
      hookLine: `Buka paket ${title} dari dekat: ini detail tekstur, isi kemasan, dan cara pakainya.`,
      ctaLine: cta
    },
    {
      dayNumber: 3,
      angleCode: 'honest_review',
      angleLabel: 'Hari 3: Review Jujur Setelah Dicoba',
      hookLine: `Review jujur ${title}: bagian yang paling terasa manfaatnya itu di ${topUsp.slice(0, 95)}.`,
      ctaLine: cta
    },
    {
      dayNumber: 4,
      angleCode: 'comparison',
      angleLabel: 'Hari 4: Perbandingan Sebelum vs Sesudah',
      hookLine: `Beda rasanya sebelum dan sesudah rutin pakai ${title} di aktivitas harian.`,
      ctaLine: cta
    },
    {
      dayNumber: 5,
      angleCode: 'faq_objection',
      angleLabel: 'Hari 5: Jawab Keraguan Pembeli (FAQ)',
      hookLine: `Banyak yang tanya soal ${title}: aman dipakai harian gak? Ini fakta spesifikasi aslinya.`,
      ctaLine: cta
    },
    {
      dayNumber: 6,
      angleCode: 'social_proof',
      angleLabel: 'Hari 6: Alasan Pembeli Repeat Order',
      hookLine: `Ini alasan kenapa banyak yang pilih ${title}: ${secondUsp.slice(0, 110)}.`,
      ctaLine: cta
    },
    {
      dayNumber: 7,
      angleCode: 'promo_urgency',
      angleLabel: 'Hari 7: Pengingat Promo & Voucher',
      hookLine: `Buat yang kemarin baru simpan ${title} di keranjang, sekarang ${promoText}.`,
      ctaLine: cta
    }
  ];
}

export function computeProductFinancials(params: {
  priceIdr?: number | null;
  promoPriceIdr?: number | null;
  commissionPct?: number | null;
}): { effectivePriceIdr: number | null; discountPct: number | null; estimatedCommissionIdr: number | null } {
  const price = typeof params.priceIdr === 'number' && params.priceIdr > 0 ? params.priceIdr : null;
  const promo = typeof params.promoPriceIdr === 'number' && params.promoPriceIdr > 0 ? params.promoPriceIdr : null;
  const effectivePriceIdr = promo ?? price;

  let discountPct: number | null = null;
  if (price && promo && promo < price) {
    discountPct = Math.round(((price - promo) / price) * 100);
  }

  let estimatedCommissionIdr: number | null = null;
  if (effectivePriceIdr && typeof params.commissionPct === 'number' && params.commissionPct > 0) {
    estimatedCommissionIdr = Math.round((effectivePriceIdr * params.commissionPct) / 100);
  }

  return { effectivePriceIdr, discountPct, estimatedCommissionIdr };
}

export function parseAffiliateProductDeterministic(params: {
  title: string;
  brandName?: string | null;
  marketplace: AffiliateMarketplace;
  category: AffiliateCategory;
  priceIdr?: number | null;
  promoPriceIdr?: number | null;
  commissionPct?: number | null;
  rawDescription: string;
}): AffiliateProductBrief {
  const { discountPct, estimatedCommissionIdr } = computeProductFinancials(params);
  const uspPoints = extractUspLines(params.title, params.rawDescription, discountPct);
  const painPoints = CATEGORY_PAIN_POINTS[params.category] ?? CATEGORY_PAIN_POINTS.general;
  const targetBuyer = CATEGORY_TARGET_BUYERS[params.category] ?? CATEGORY_TARGET_BUYERS.general;
  const hookAngles7Days = buildSevenDayAngles({
    title: params.title,
    uspPoints,
    painPoints,
    marketplace: params.marketplace,
    discountPct
  });
  const overclaimAudit = auditAffiliateOverclaims(params.rawDescription, params.marketplace);

  const brandPrefix = params.brandName ? `${params.brandName} ` : '';
  const productSummary = `${brandPrefix}${params.title} (${params.marketplace.replace('_', ' ')}) dengan ${uspPoints.length} poin keunggulan utama siap diproduksi untuk sprint konten 7 hari.`.slice(0, 380);

  return AffiliateProductBriefSchema.parse({
    productSummary,
    uspPoints,
    painPoints,
    targetBuyer,
    discountPct,
    estimatedCommissionIdr,
    hookAngles7Days,
    overclaimAudit,
    extractionMode: 'local_deterministic',
    parsedAt: new Date().toISOString()
  });
}

export async function parseAffiliateProductBrief(params: {
  userId: string;
  title: string;
  brandName?: string | null;
  marketplace: AffiliateMarketplace;
  category: AffiliateCategory;
  priceIdr?: number | null;
  promoPriceIdr?: number | null;
  commissionPct?: number | null;
  rawDescription: string;
  useAi?: boolean;
}): Promise<{ brief: AffiliateProductBrief; note: string }> {
  const deterministic = parseAffiliateProductDeterministic(params);

  if (!params.useAi) {
    return {
      brief: deterministic,
      note: 'Informasi produk & audit Anti-Overclaim dianalisis 100% lokal ($0 token AI).'
    };
  }

  const key = await getActiveKeyForRole(params.userId, 'brain');
  if (!key) {
    return {
      brief: deterministic,
      note: 'Belum ada kunci AI Brain aktif di Brankas API. Menggunakan hasil analisis lokal ($0).'
    };
  }

  try {
    const compactDesc = compactTextForTokenBudget(params.rawDescription, 1800);
    const ctaRule = defaultMarketplaceCta(params.marketplace);
    const systemPrompt = [
      'Anda adalah spesialis konten afiliasi e-commerce Indonesia yang patuh aturan TikTok Shop, Shopee Video, Tokopedia, dan BPOM.',
      'DILARANG keras membuat klaim medis (sembuh total, putih permanen, turun berat badan instan, 100% ampuh) dan DILARANG menyebut nama marketplace kompetitor.',
      'Kembalikan HANYA JSON valid dengan field: productSummary (string), uspPoints (array 3-6 string), painPoints (array 3 string), targetBuyer (string), hookAngles7Days (array 7 objek: dayNumber 1..7, angleCode, angleLabel, hookLine, ctaLine).'
    ].join(' ');

    const userPrompt = JSON.stringify({
      title: params.title,
      brandName: params.brandName ?? '',
      marketplace: params.marketplace,
      category: params.category,
      priceIdr: params.priceIdr ?? null,
      promoPriceIdr: params.promoPriceIdr ?? null,
      commissionPct: params.commissionPct ?? null,
      recommendedCta: ctaRule,
      description: compactDesc,
      allowedAngleCodes: [
        'pas_hook',
        'unboxing_demo',
        'honest_review',
        'comparison',
        'faq_objection',
        'social_proof',
        'promo_urgency'
      ]
    });

    const aiRes = await generateStructuredJsonWithByok({
      key,
      systemPrompt,
      userPrompt,
      temperature: 0.3,
      maxOutputTokens: 1600
    });

    const rawObj = (aiRes.json && typeof aiRes.json === 'object' ? aiRes.json : {}) as Record<string, unknown>;
    const mergedHooks = Array.isArray(rawObj.hookAngles7Days) && rawObj.hookAngles7Days.length === 7
      ? rawObj.hookAngles7Days
      : deterministic.hookAngles7Days;

    // Jalankan ulang Anti-Overclaim Audit terhadap deskripsi + seluruh hook AI agar tidak pernah lolos klaim terlarang
    const hookTexts = JSON.stringify(mergedHooks);
    const combinedAudit = auditAffiliateOverclaims(`${params.rawDescription}\n${hookTexts}`, params.marketplace);

    const validated = AffiliateProductBriefSchema.parse({
      productSummary:
        typeof rawObj.productSummary === 'string' && rawObj.productSummary.trim().length >= 8
          ? rawObj.productSummary.trim().slice(0, 390)
          : deterministic.productSummary,
      uspPoints:
        Array.isArray(rawObj.uspPoints) && rawObj.uspPoints.length >= 1
          ? rawObj.uspPoints.map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
          : deterministic.uspPoints,
      painPoints:
        Array.isArray(rawObj.painPoints) && rawObj.painPoints.length >= 1
          ? rawObj.painPoints.map((x) => String(x).trim()).filter(Boolean).slice(0, 6)
          : deterministic.painPoints,
      targetBuyer:
        typeof rawObj.targetBuyer === 'string' && rawObj.targetBuyer.trim().length >= 4
          ? rawObj.targetBuyer.trim().slice(0, 210)
          : deterministic.targetBuyer,
      discountPct: deterministic.discountPct,
      estimatedCommissionIdr: deterministic.estimatedCommissionIdr,
      hookAngles7Days: mergedHooks,
      overclaimAudit: combinedAudit,
      extractionMode: 'ai_byok',
      parsedAt: new Date().toISOString()
    });

    return {
      brief: validated,
      note: `Informasi produk & 7 ide hook diperdalam oleh AI (${aiRes.usedModel}) serta tetap diaudit Anti-Overclaim.`
    };
  } catch {
    return {
      brief: deterministic,
      note: 'Koneksi AI BYOK sedang sibuk/terbatas. Menampilkan hasil analisis lokal deterministik ($0).'
    };
  }
}
