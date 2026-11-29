import {
  PayoutQualificationCheckSchema,
  PerformanceAutopsySchema,
  ScreenshotExtractPrefillSchema,
  type BriefRulebook,
  type EdlDocument,
  type OriginalityAudit,
  type PayoutQualificationCheck,
  type PerformanceAutopsy,
  type PerformanceMetricInput,
  type PerformancePlatform,
  type PerformanceRootCause,
  type PerformanceVerdict,
  type ScreenshotExtractPrefill,
  type TargetConfig
} from '@clip/shared';
import { computeEdlSegmentTimeline } from '../media/ass-subtitle.builder.js';
import { generateStructuredJsonWithByok, getActiveKeyForRole } from './llm-json.adapter.js';

export interface ParsedCsvPerformanceRow {
  externalVideoId: string | null;
  externalTitle: string;
  views: number;
  stayedToWatchPct: number | null;
  avgViewDurationSec: number | null;
  avgPctViewed: number | null;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  estimatedCpmUsd: number | null;
}

function cleanText(raw: string): string {
  return String(raw ?? '').replace(/\u2014/g, ' - ').replace(/\u2013/g, '-').trim();
}

export function parseCompactMetricNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return null;
  let s = raw.trim().replace(/\u00a0/g, ' ').replace(/[%$]/g, '');
  if (!s || s === '-' || /^n\/a$/i.test(s)) return null;

  // Format durasi mm:ss atau hh:mm:ss (misal "0:18" -> 18 detik)
  const durMatch = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (durMatch) {
    if (durMatch[3] !== undefined) {
      return Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
    }
    return Number(durMatch[1]) * 60 + Number(durMatch[2]);
  }

  let multiplier = 1;
  if (/\b(?:jt|m)\b$/i.test(s) || /[0-9](?:jt|m)$/i.test(s)) {
    multiplier = 1_000_000;
    s = s.replace(/(?:jt|m)$/i, '').trim();
  } else if (/\b(?:rb|k)\b$/i.test(s) || /[0-9](?:rb|k)$/i.test(s)) {
    multiplier = 1_000;
    s = s.replace(/(?:rb|k)$/i, '').trim();
  }

  // Tangani pemisah ribuan vs desimal ("1,250" -> 1250; "1,2" -> 1.2)
  if (/^\d{1,3}(,\d{3})+$/.test(s)) {
    s = s.replace(/,/g, '');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s) && multiplier === 1) {
    s = s.replace(/\./g, '');
  } else {
    s = s.replace(',', '.');
  }

  const num = Number(s);
  return Number.isFinite(num) ? Math.round(num * multiplier * 100) / 100 : null;
}

// Parser RFC-4180 CSV untuk ekspor YouTube Studio (Table data.csv) tanpa dependensi luar
export function parseYoutubeStudioCsv(csvText: string): ParsedCsvPerformanceRow[] {
  const clean = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(field.trim());
      field = '';
    } else if (ch === '\n') {
      currentRow.push(field.trim());
      if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
      currentRow = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field.trim());
    if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const findCol = (patterns: RegExp[]): number =>
    headers.findIndex((h) => patterns.some((re) => re.test(h)));

  const colId = findCol([/^content$/, /^video$/, /video\s*id/, /id\s*video/]);
  const colTitle = findCol([/video\s*title/, /judul\s*video/, /^title$/, /^judul$/]);
  const colViews = findCol([/^views$/, /penayangan/, /tayangan/]);
  const colStayed = findCol([/stayed\s*to\s*watch/, /viewed\s*\(%\)/, /bertahan.*menonton/]);
  const colAvgDur = findCol([/average\s*view\s*duration/, /durasi\s*tonton/]);
  const colAvgPct = findCol([/average\s*percentage\s*viewed/, /persentase\s*penayangan/]);
  const colLikes = findCol([/^likes$/, /^suka$/]);
  const colComments = findCol([/comments/, /komentar/]);
  const colShares = findCol([/^shares$/, /dibagikan/]);
  const colCpm = findCol([/cpm/, /rpm/]);

  const parsed: ParsedCsvPerformanceRow[] = [];

  for (let r = 1; r < rows.length; r += 1) {
    const cells = rows[r];
    const idVal = colId >= 0 ? (cells[colId] ?? '').trim() : '';
    const titleVal = colTitle >= 0 ? (cells[colTitle] ?? '').trim() : '';
    if (!idVal && !titleVal) continue;
    // Lewati baris ringkasan "Total" bawaan YouTube Studio
    if (/^total$/i.test(idVal) || /^total$/i.test(titleVal)) continue;

    const views = Math.max(0, Math.round(parseCompactMetricNumber(colViews >= 0 ? cells[colViews] : 0) ?? 0));
    const stayed = colStayed >= 0 ? parseCompactMetricNumber(cells[colStayed]) : null;
    const avgDur = colAvgDur >= 0 ? parseCompactMetricNumber(cells[colAvgDur]) : null;
    const avgPct = colAvgPct >= 0 ? parseCompactMetricNumber(cells[colAvgPct]) : null;
    const likes = Math.max(0, Math.round(parseCompactMetricNumber(colLikes >= 0 ? cells[colLikes] : 0) ?? 0));
    const comments = Math.max(0, Math.round(parseCompactMetricNumber(colComments >= 0 ? cells[colComments] : 0) ?? 0));
    const shares = Math.max(0, Math.round(parseCompactMetricNumber(colShares >= 0 ? cells[colShares] : 0) ?? 0));
    const cpm = colCpm >= 0 ? parseCompactMetricNumber(cells[colCpm]) : null;

    parsed.push({
      externalVideoId: idVal || null,
      externalTitle: titleVal || idVal || `Video CSV #${r}`,
      views,
      stayedToWatchPct: stayed !== null ? Math.min(100, Math.max(0, stayed)) : null,
      avgViewDurationSec: avgDur !== null ? Math.max(0, avgDur) : null,
      avgPctViewed: avgPct !== null ? Math.min(500, Math.max(0, avgPct)) : null,
      likes,
      comments,
      shares,
      saves: 0,
      estimatedCpmUsd: cpm !== null ? Math.max(0, cpm) : null
    });
  }

  return parsed;
}

// Ekstrak angka metrik + titik drop retensi dari Screenshot Analytics HP (TikTok / YT Shorts / Reels)
// HANYA mengembalikan prefill untuk dikonfirmasi 2 detik oleh user (TIDAK auto-save ke DB!)
export async function extractAnalyticsFromScreenshot(params: {
  userId: string;
  imageBuffer: Buffer;
  mimeType: string;
  defaultPlatform: PerformancePlatform;
}): Promise<ScreenshotExtractPrefill> {
  const brainKey = await getActiveKeyForRole(params.userId, 'brain');
  if (!brainKey || brainKey.provider !== 'gemini') {
    return ScreenshotExtractPrefillSchema.parse({
      extracted: false,
      confidenceNote:
        'Kunci API Google Gemini aktif diperlukan untuk membaca screenshot analytics otomatis. Anda tetap dapat mengisi angka secara manual di form bawah.',
      prefill: { platform: params.defaultPlatform }
    });
  }

  const systemPrompt = [
    'You are an exact analytics OCR extractor for TikTok Studio, YouTube Studio (Shorts/Long), and Instagram Reels screenshots.',
    'Extract ONLY numbers clearly visible in the screenshot. If a field is NOT visible, return null (NEVER invent or guess numbers).',
    'Convert shorthand numbers carefully: "1.2K" -> 1200, "14,5 rb" -> 14500, "0:14" -> 14, "64.5%" -> 64.5.',
    'If a retention curve graph is visible, estimate retentionDropSec (in seconds) where the steepest early drop happens; otherwise null.',
    'Return strict JSON ONLY: {"platform":"tiktok"|"youtube_shorts"|"youtube_long"|"instagram_reels","externalTitle":string|null,"views":number|null,"stayedToWatchPct":number|null,"avgViewDurationSec":number|null,"avgPctViewed":number|null,"likes":number|null,"comments":number|null,"shares":number|null,"saves":number|null,"trafficFypPct":number|null,"topCountryCode":string|null,"retentionDropSec":number|null,"confidenceNote":string}.'
  ].join('\n');

  try {
    const res = await generateStructuredJsonWithByok({
      key: brainKey,
      systemPrompt,
      userPrompt: `Default platform hint if unclear: ${params.defaultPlatform}. Extract all visible analytics metrics accurately.`,
      images: [
        {
          label: 'Mobile Analytics Screenshot',
          mimeType: params.mimeType,
          dataBase64: params.imageBuffer.toString('base64')
        }
      ],
      temperature: 0.05,
      maxOutputTokens: 600
    });

    const raw = (res.json ?? {}) as Record<string, unknown>;
    const toInt = (v: unknown) => {
      const n = parseCompactMetricNumber(v);
      return n !== null ? Math.max(0, Math.round(n)) : null;
    };
    const toNum = (v: unknown, max: number) => {
      const n = parseCompactMetricNumber(v);
      return n !== null ? Math.min(max, Math.max(0, Math.round(n * 100) / 100)) : null;
    };
    const plat = ['tiktok', 'youtube_shorts', 'youtube_long', 'instagram_reels'].includes(String(raw.platform))
      ? (String(raw.platform) as PerformancePlatform)
      : params.defaultPlatform;

    return ScreenshotExtractPrefillSchema.parse({
      extracted: true,
      usedModel: res.usedModel,
      confidenceNote:
        cleanText(String(raw.confidenceNote ?? '')) ||
        `Berhasil dibaca oleh ${res.usedModel} Vision AI. Silakan cek 2 detik angka di form bawah sebelum klik Simpan & Autopsi.`,
      prefill: {
        platform: plat,
        externalTitle: typeof raw.externalTitle === 'string' ? cleanText(raw.externalTitle).slice(0, 220) : null,
        views: toInt(raw.views),
        stayedToWatchPct: toNum(raw.stayedToWatchPct, 100),
        avgViewDurationSec: toNum(raw.avgViewDurationSec, 36000),
        avgPctViewed: toNum(raw.avgPctViewed, 500),
        likes: toInt(raw.likes),
        comments: toInt(raw.comments),
        shares: toInt(raw.shares),
        saves: toInt(raw.saves),
        trafficFypPct: toNum(raw.trafficFypPct, 100),
        topCountryCode: typeof raw.topCountryCode === 'string' ? cleanText(raw.topCountryCode).toUpperCase().slice(0, 12) : null,
        retentionDropSec: toNum(raw.retentionDropSec, 36000)
      }
    });
  } catch (err) {
    return ScreenshotExtractPrefillSchema.parse({
      extracted: false,
      confidenceNote: `Gagal membaca screenshot otomatis (${err instanceof Error ? err.message.slice(0, 100) : 'timeout'}). Silakan isi angka di form manual bawah.`,
      prefill: { platform: params.defaultPlatform }
    });
  }
}

function locateDropSegment(edl: EdlDocument | null, dropSec: number | null | undefined): string | null {
  if (!edl || typeof dropSec !== 'number' || !Number.isFinite(dropSec)) return null;
  const tl = computeEdlSegmentTimeline(edl.segments);
  const hit = tl.slots.find((s) => dropSec >= s.timelineStartSec && dropSec <= s.timelineEndSec + 0.15) ?? tl.slots[0];
  if (!hit) return null;
  const seg = edl.segments[hit.index];
  return `Segmen #${hit.index + 1} (${hit.timelineStartSec.toFixed(1)}s-${hit.timelineEndSec.toFixed(1)}s | speed ${hit.speed.toFixed(2)}x | motion ${seg?.motion ?? 'none'})`;
}

// Autopsi 4 Pilar berbasis metrik nyata x fakta EDL x Originality Shield x Target Matrix
// Evaluasi kelayakan pencairan payout terhadap aturan eksplisit brief (min views, tabel ER per platform & tier view, checklist)
export function evaluatePayoutQualification(params: {
  rulebook: BriefRulebook | null;
  platform: PerformancePlatform;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
}): PayoutQualificationCheck | undefined {
  const pq = params.rulebook?.payoutQualification;
  if (!pq) return undefined;

  const hasRules =
    pq.minViewsToSubmit > 0 ||
    pq.engagementTiers.length > 0 ||
    pq.accountRequirements.length > 0 ||
    pq.instantDisqualifiers.length > 0 ||
    Boolean(pq.submissionProofGuide);
  if (!hasRules) return undefined;

  const views = Math.max(0, params.views);
  const totalInteractions = Math.max(0, params.likes + params.comments + params.shares + params.saves);
  const rawErPct = views > 0 ? Math.round((totalInteractions / views) * 10000) / 100 : 0;

  const viewsPassed = pq.minViewsToSubmit <= 0 || views >= pq.minViewsToSubmit;

  // Cari tier engagement rate sesuai platform & kisaran views saat ini
  const platTiers = pq.engagementTiers.filter((t) => t.platform === params.platform);
  const matchedTier =
    platTiers.find((t) => views >= t.minViews && (t.maxViews === null || views < t.maxViews)) ??
    platTiers[0] ??
    null;

  const requiredEr = matchedTier ? matchedTier.minEngagementRatePct : null;
  const engagementPassed = requiredEr === null || rawErPct >= requiredEr;

  const matchedTierLabel = matchedTier
    ? matchedTier.maxViews === null
      ? `${matchedTier.minViews.toLocaleString('id-ID')}+ views (Min ER ${matchedTier.minEngagementRatePct}%)`
      : `${matchedTier.minViews.toLocaleString('id-ID')}-${matchedTier.maxViews.toLocaleString('id-ID')} views (Min ER ${matchedTier.minEngagementRatePct}%)`
    : 'Tidak ada ambang ER khusus platform ini';

  const checklist: PayoutQualificationCheck['checklist'] = [];

  if (pq.minViewsToSubmit > 0) {
    checklist.push({
      label: `Batas Minimum Submit Analytics (${pq.minViewsToSubmit.toLocaleString('id-ID')} views)`,
      status: viewsPassed ? 'pass' : 'fail',
      detail: viewsPassed
        ? `Lolos: ${views.toLocaleString('id-ID')} views telah melewati ambang ${pq.minViewsToSubmit.toLocaleString('id-ID')}.`
        : `Belum lolos: baru ${views.toLocaleString('id-ID')} views (kurang ${(pq.minViewsToSubmit - views).toLocaleString('id-ID')} views lagi sebelum submit).`
    });
  }

  if (requiredEr !== null) {
    checklist.push({
      label: `Minimum Engagement Rate (${matchedTierLabel})`,
      status: engagementPassed ? 'pass' : 'fail',
      detail: engagementPassed
        ? `Lolos: ER aktual ${rawErPct.toFixed(2)}% >= syarat minimal ${requiredEr}%.`
        : `Belum lolos: ER aktual ${rawErPct.toFixed(2)}% masih di bawah batas ${requiredEr}% (dorong like/komentar/save).`
    });
  }

  for (const reqItem of pq.accountRequirements.slice(0, 5)) {
    checklist.push({
      label: reqItem,
      status: 'manual_check',
      detail: 'Pastikan terpenuhi pada akun & postingan sebelum mengirim bukti analytics.'
    });
  }

  for (const disq of pq.instantDisqualifiers.slice(0, 4)) {
    checklist.push({
      label: `Hindari Diskualifikasi: ${disq}`,
      status: 'manual_check',
      detail: 'Pelanggaran poin ini membatalkan klaim payout.'
    });
  }

  return PayoutQualificationCheckSchema.parse({
    hasBriefRules: true,
    eligibleToSubmit: viewsPassed && engagementPassed,
    viewsPassed,
    currentViews: views,
    requiredMinViews: pq.minViewsToSubmit,
    engagementPassed,
    currentEngagementRatePct: rawErPct,
    requiredEngagementRatePct: requiredEr,
    matchedTierLabel,
    checklist,
    submissionProofGuide: pq.submissionProofGuide
  });
}

export async function runPerformanceAutopsy(params: {
  userId: string;
  input: PerformanceMetricInput;
  edl: EdlDocument | null;
  actualDurationSec: number;
  targetConfig: TargetConfig | null;
  rulebook: BriefRulebook | null;
  originalityAudit: OriginalityAudit | null;
  angleTitle: string;
}): Promise<PerformanceAutopsy> {
  const { input, edl, actualDurationSec, targetConfig, rulebook, originalityAudit } = params;
  const views = input.views;
  const totalEng = input.likes + input.comments * 3 + input.shares * 4 + input.saves * 3;
  const engagementRatePct = views > 0 ? Math.min(100, Math.round((totalEng / views) * 10000) / 100) : 0;
  const estimatedEarningsUsd =
    typeof input.estimatedCpmUsd === 'number' && Number.isFinite(input.estimatedCpmUsd)
      ? Math.round(((views / 1000) * input.estimatedCpmUsd) * 100) / 100
      : null;

  const avgPctViewed =
    typeof input.avgPctViewed === 'number'
      ? input.avgPctViewed
      : typeof input.avgViewDurationSec === 'number' && actualDurationSec > 0
        ? Math.min(200, Math.round((input.avgViewDurationSec / actualDurationSec) * 1000) / 10)
        : null;

  const dropSegmentRef = locateDropSegment(edl, input.retentionDropSec);
  const origScore = originalityAudit?.originalityScore ?? null;

  // Pilar 1: Distribusi & Originalitas (Anti-Duplicate Content Rewards)
  const lowDistribution = views < 200 || (typeof input.trafficFypPct === 'number' && input.trafficFypPct < 35);
  const lowOrigRisk = origScore !== null && origScore < 55;
  const p1Status = lowDistribution && (lowOrigRisk || views < 120) ? 'critical' : lowDistribution || lowOrigRisk ? 'warn' : 'healthy';
  const p1Score = p1Status === 'critical' ? 32 : p1Status === 'warn' ? 58 : 86;

  // Pilar 2: Hook 0-3 Detik (Scroll-Stop)
  const weakHook =
    (typeof input.stayedToWatchPct === 'number' && input.stayedToWatchPct < 60) ||
    (typeof input.retentionDropSec === 'number' && input.retentionDropSec <= 3.5);
  const strongHook = typeof input.stayedToWatchPct === 'number' && input.stayedToWatchPct >= 72;
  const p2Status = weakHook ? 'critical' : strongHook ? 'healthy' : views < 500 ? 'warn' : 'healthy';
  const p2Score =
    typeof input.stayedToWatchPct === 'number'
      ? Math.min(100, Math.round(input.stayedToWatchPct))
      : p2Status === 'critical'
        ? 40
        : p2Status === 'warn'
          ? 62
          : 80;

  // Pilar 3: Retensi & Pacing Tengah Video
  const weakMidRetention =
    (avgPctViewed !== null && avgPctViewed < 62) ||
    (typeof input.retentionDropSec === 'number' && input.retentionDropSec > 3.5 && input.retentionDropSec < actualDurationSec * 0.78);
  const strongMidRetention = avgPctViewed !== null && avgPctViewed >= 80;
  const p3Status = weakMidRetention ? 'critical' : strongMidRetention ? 'healthy' : 'warn';
  const p3Score = avgPctViewed !== null ? Math.min(100, Math.round(avgPctViewed)) : p3Status === 'critical' ? 45 : 70;

  // Pilar 4: Interaksi (Share/Comment) & Konsistensi Geo/SEO
  const targetCountry = targetConfig?.countryCode?.toUpperCase() ?? null;
  const geoMismatch =
    Boolean(targetCountry && targetCountry !== 'GLOBAL' && input.topCountryCode) &&
    input.topCountryCode!.toUpperCase() !== targetCountry;
  const weakEngagement = views >= 300 && engagementRatePct < 3.5;
  const p4Status = geoMismatch || (weakEngagement && input.shares === 0 && input.comments === 0) ? 'critical' : weakEngagement ? 'warn' : 'healthy';
  const p4Score = geoMismatch ? 38 : Math.min(100, Math.max(30, Math.round(45 + engagementRatePct * 6)));

  // Tentukan Akar Masalah Utama & Verdict Keputusan
  let rootCauseCategory: PerformanceRootCause = 'winning_formula';
  let verdict: PerformanceVerdict = 'winner';
  let verdictLabel = 'WINNER - SCALE UP!';
  const presetCodes = new Set<string>();
  const reeditCommands: string[] = [];

  const isWinner =
    views >= 5000 ||
    (views >= 1500 && (avgPctViewed === null || avgPctViewed >= 75) && (input.stayedToWatchPct === null || input.stayedToWatchPct === undefined || input.stayedToWatchPct >= 68));

  const strictLiveAudio = rulebook?.audioPolicy === 'strict_keep_original';

  if (isWinner && p1Status !== 'critical') {
    rootCauseCategory = 'winning_formula';
    verdict = 'winner';
    verdictLabel = 'WINNER - SCALE UP POLA INI!';
  } else if (p1Status === 'critical') {
    rootCauseCategory = 'duplicate_originality';
    verdict = 'algorithm_blocked';
    verdictLabel = 'TERTAHAN ALGORITMA / RISIKO DUPLIKAT';
    if (!strictLiveAudio) presetCodes.add('duck_original_15');
    presetCodes.add('zoom_in_115');
    reeditCommands.push(
      strictLiveAudio
        ? 'Ubah colorGrade ke viral_high_contrast, terapkan zoom 1.15x dengan gerak push_in, dan pilih momen klimaks musik berbeda (WAJIB pertahankan audio live asli 100% dan speed 1.0x sesuai brief).'
        : 'Ubah colorGrade ke viral_high_contrast, terapkan zoom 1.15x dengan push_in, potong 1.5 detik pembukaan agar hook beda total dari raw, dan kecilkan audio asli ke 15% untuk ditambah Trending Sound.'
    );
  } else if (p2Status === 'critical') {
    rootCauseCategory = 'hook_scroll_stop';
    verdict = 'reedit_reupload';
    verdictLabel = 'RE-EDIT HOOK 0-3s & RE-UPLOAD';
    presetCodes.add('cut_slow_intro_2s');
    presetCodes.add('zoom_in_115');
    reeditCommands.push(
      strictLiveAudio
        ? 'Mulai tepat di detik klimaks harmoni/vokal terkuat pada Segmen #1 dengan gerak kamera push_in dan teks on-screen lebih menggigit tanpa mengubah audio live asli (speed tetap 1.0x).'
        : 'Potong 1.8 detik awal Segmen #1 yang lambat, percepat pembukaan ke 1.15x dengan gerak kamera push_in dan transisi smoothleft agar menahan swipe di 3 detik pertama.'
    );
  } else if (p3Status === 'critical') {
    rootCauseCategory = 'mid_retention_pacing';
    verdict = 'reedit_reupload';
    verdictLabel = 'RE-EDIT PACING TENGAH & RE-UPLOAD';
    if (!strictLiveAudio) presetCodes.add('tighten_silence');
    reeditCommands.push(
      strictLiveAudio
        ? 'Fokuskan klip pada potongan 12-18 detik puncak energi musik paling kuat dengan framing lebih dekat (zoom 1.12x) tanpa mengubah kecepatan audio (tetap 1.0x).'
        : 'Rapatkan pacing dan jeda hening, naikkan tempo ke 1.12x dengan transisi dissolve/smoothleft agar retensi tengah tidak anjlok.'
    );
  } else {
    rootCauseCategory = 'engagement_seo';
    verdict = 'needs_packaging';
    verdictLabel = 'OPTIMASI PACKAGING, SEO & INTERAKSI';
    presetCodes.add('inject_brief_cta');
    reeditCommands.push('Sisipkan CTA pemicu komentar di 3 detik terakhir dan pastikan warna viral_high_contrast serta posisi teks layar di Safe-Zone.');
  }

  const pillars: PerformanceAutopsy['pillars'] = [
    {
      pillar: 'distribution_originality',
      label: 'Distribusi & Originalitas Anti-Duplikat',
      status: p1Status,
      score: p1Score,
      diagnosis:
        p1Status === 'critical'
          ? `Views mentok di ${views.toLocaleString('id-ID')} (${input.trafficFypPct !== null && input.trafficFypPct !== undefined ? `FYP/Feed ${input.trafficFypPct}%` : 'distribusi awal rendah'}). Indikasi kuat terkena filter Unoriginal/Duplicate Content Rewards atau akun belum hangat.`
          : p1Status === 'warn'
            ? `Distribusi awal masih tertahan (${views.toLocaleString('id-ID')} views${origScore !== null ? ` | skor originalitas ${origScore}/100` : ''}).`
            : `Distribusi pool awal berjalan sehat (${views.toLocaleString('id-ID')} views${origScore !== null ? ` | originalitas ${origScore}/100` : ''}).`,
      edlEvidence: originalityAudit
        ? `Originality Shield ${originalityAudit.originalityScore}/100 (Visual dHash delta ${originalityAudit.visualPhashDeltaPct.toFixed(0)}%, ${originalityAudit.signalsSummary.uniqueSourcesCount} sumber, audio: ${originalityAudit.signalsSummary.audioModeSummary}).`
        : `EDL memiliki ${edl?.segments.length ?? 1} segmen dengan colorGrade ${edl?.colorGrade ?? 'natural'}.`,
      actionableFix:
        originalityAudit?.recommendations[0] ??
        'Gunakan Cinema AI Remix multi-video, ubah colorGrade + zoom 1.15x, dan gunakan sound platform agar lolos visual & audio fingerprinting.'
    },
    {
      pillar: 'hook_0_3s',
      label: 'Daya Henti 0-3 Detik (Scroll-Stop)',
      status: p2Status,
      score: p2Score,
      diagnosis:
        p2Status === 'critical'
          ? `Terlalu banyak penonton langsung geser (${typeof input.stayedToWatchPct === 'number' ? `Stayed ${input.stayedToWatchPct}%` : `drop tajam di ${input.retentionDropSec}s`}). Pembuka 3 detik pertama belum cukup memicu rasa penasaran.`
          : `Daya henti pembuka cukup terjaga (${typeof input.stayedToWatchPct === 'number' ? `Stayed ${input.stayedToWatchPct}%` : 'tidak ada drop tajam di 0-3s'}).`,
      edlEvidence: edl
        ? `Segmen #1 berjalan ${(edl.segments[0]?.endSec - edl.segments[0]?.startSec).toFixed(1)}s (speed ${(edl.segments[0]?.speed ?? 1).toFixed(2)}x, motion ${edl.segments[0]?.motion ?? 'none'}), Hook Banner: "${edl.hookBanner.enabled ? edl.hookBanner.text : 'Nonaktif'}".`
        : 'Belum terhubung ke EDL spesifik.',
      actionableFix:
        'Buang 1.5-2 detik pembukaan pasif, mulai tepat di puncak aksi/ekspresi wajah dengan motion push_in dan Hook Banner singkat maks 7 kata.'
    },
    {
      pillar: 'mid_retention',
      label: 'Retensi & Pacing Tengah Video',
      status: p3Status,
      score: p3Score,
      diagnosis:
        p3Status === 'critical'
          ? `Retensi tengah melorot (${avgPctViewed !== null ? `Avg Viewed ${avgPctViewed}%` : 'drop di tengah video'}${dropSegmentRef ? `, titik jatuh tepat di ${dropSegmentRef}` : ''}).`
          : `Alur tontonan tengah relatif solid (${avgPctViewed !== null ? `Avg Viewed ${avgPctViewed}%` : 'tidak ada drop tengah kritis'}).`,
      edlEvidence: dropSegmentRef
        ? `Korelasi titik drop ${input.retentionDropSec}s jatuh pada ${dropSegmentRef}.`
        : `Total ${edl?.segments.length ?? 1} segmen (${actualDurationSec.toFixed(1)}s).`,
      actionableFix:
        'Rapatkan jeda bicara, percepat segmen terpanjang ke 1.10x-1.15x, dan sisipkan cutaway B-Roll + transisi smoothleft setiap 3-4 detik.'
    },
    {
      pillar: 'engagement_seo',
      label: 'Sinyal Interaksi (Share/Comment) & Geo-SEO',
      status: p4Status,
      score: p4Score,
      diagnosis: geoMismatch
        ? `Ketidakcocokan wilayah audiens! Target Anda ${targetCountry}, tetapi penonton terbanyak berasal dari ${input.topCountryCode}. Algoritma membaca sinyal bahasa/akun yang berbeda.`
        : p4Status === 'critical'
          ? `Rasio interaksi berbobot masih rendah (${engagementRatePct}% | ${input.comments} komentar, ${input.shares} share) sehingga algoritma berhenti mendorong ke pool berikutnya.`
          : `Interaksi penonton sehat (${engagementRatePct}% | ${input.likes} like, ${input.comments} komentar, ${input.shares} share).`,
      edlEvidence: targetConfig
        ? `Target ${targetConfig.countryCode} (${targetConfig.languageStyle}) | KPI: ${targetConfig.primaryKpi} | CTA: "${edl?.complianceOverlays.ctaText || 'Kosong'}".`
        : 'Menggunakan konfigurasi campaign umum.',
      actionableFix: geoMismatch
        ? `Pastikan 100% teks layar, caption, hashtag, dan jam tayang menggunakan bahasa ${targetCountry} serta hindari upload dari akun yang riwayat interaksinya didominasi negara lain.`
        : 'Tambahkan CTA pertanyaan kontras di 3 detik terakhir + pasang Pinned Comment pemicu debat segera dalam 5 menit pertama upload.'
    }
  ];

  const headlineSummary = cleanText(
    verdict === 'winner'
      ? `Klip ini mencetak ${views.toLocaleString('id-ID')} views (${engagementRatePct}% weighted engagement) dan masuk kategori WINNER untuk disimpan ke Memori Campaign 70/30.`
      : `Akar masalah utama views (${views.toLocaleString('id-ID')}): ${pillars.find((p) => p.status === 'critical')?.label ?? 'Optimasi Packaging'}${dropSegmentRef ? ` dengan titik jatuh di ${dropSegmentRef}` : ''}.`
  );

  const nextActions = pillars
    .filter((p) => p.status !== 'healthy')
    .map((p) => `[${p.label}] ${p.actionableFix}`);
  if (nextActions.length === 0) {
    nextActions.push('Kunci pola hook & ritme klip ini di Rolling Campaign Playbook, lalu buat 2-3 variasi baru dengan struktur serupa (70% Exploit).');
  }

  const payoutQualificationCheck = evaluatePayoutQualification({
    rulebook,
    platform: input.platform,
    views,
    likes: input.likes,
    comments: input.comments,
    shares: input.shares,
    saves: input.saves
  });

  return PerformanceAutopsySchema.parse({
    mode: 'local_deterministic',
    verdict,
    verdictLabel,
    rootCauseCategory,
    headlineSummary,
    engagementRatePct,
    estimatedEarningsUsd,
    dropSegmentRef,
    pillars,
    nextActions: nextActions.slice(0, 6),
    suggestedReeditPrompt: cleanText(reeditCommands.join(' ')) || 'Pertahankan struktur pemenang ini dan uji variasi hook baru yang lebih tajam.',
    recommendedPresetCodes: Array.from(presetCodes),
    payoutQualificationCheck
  });
}
