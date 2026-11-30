import { z } from 'zod';
import {
  BriefCapabilityAuditSchema,
  BriefCapabilityFindingSchema,
  BriefContentCategorySchema,
  type BriefAiVisualPolicy,
  type BriefCapabilityAudit,
  type BriefCapabilityFinding,
  type BriefContentCategory,
  type BriefRulebook,
  type BriefVisualSourceMode
} from '@clip/shared';
import {
  compactTextForTokenBudget,
  generateStructuredJsonWithByok,
  getActiveKeyForRole
} from './llm-json.adapter.js';
import {
  getEngineSpecByKey,
  loadSystemCapabilitySnapshot,
  type SystemCapabilitySnapshot
} from '../system-capability-registry.js';

const AiExtraFindingsSchema = z.object({
  detectedCategory: BriefContentCategorySchema.optional(),
  extraFindings: z.array(BriefCapabilityFindingSchema).max(3).default([])
});

function extractEvidenceSnippet(rawText: string, pattern: RegExp): string {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    if (pattern.test(line)) {
      return line.slice(0, 220);
    }
  }
  const match = rawText.match(pattern);
  if (!match || match.index === undefined) return '';
  const start = Math.max(0, match.index - 40);
  return rawText.slice(start, start + 180).replace(/\s+/g, ' ').trim();
}

export function detectBriefContentCategory(rawText: string): BriefContentCategory {
  const text = rawText.toLowerCase();
  const musicSignals = [
    /\b(live\s+performance|pertunjukan\s+live|konser\s+live|live\s+session|panggung\s+live)\b/i,
    /\b(live\s+audio|audio\s+konser|suara\s+asli\s+konser|suara\s+live)\b/i,
    /\b(banjo|harmonies|harmoni|chorus|reff|concert|konser|akustik|acoustic|singer|penyanyi|band|song|lagu|cmas|grammys|festival|music\s+page)\b/i,
    /\b(no\s+added\s+music|tanpa\s+musik\s+tambahan|dilarang\s+tambah\s+musik)\b/i,
    /\b(strongest\s+musical\s+moment|momen\s+musikal|klimaks\s+lagu)\b/i
  ].filter((rx) => rx.test(text)).length;
  if (musicSignals >= 2) return 'music_live_performance';

  if (/\b(podcast|interview|episode|host|guest|talking\s+head|wawancara|obrolan)\b/i.test(text)) {
    return 'podcast_talking';
  }
  if (/\b(gameplay|gaming|esports|stream|twitch|valorant|mobile\s+legends|minecraft)\b/i.test(text)) {
    return 'gaming';
  }
  if (/\b(trailer|movie|film|series|cinema|teaser|scene|cuplikan\s+film)\b/i.test(text)) {
    return 'cinema_trailer';
  }
  if (/\b(product|ugc|unboxing|review\s+produk|promo|diskon|checkout|keranjang\s+kuning|affiliate)\b/i.test(text)) {
    return 'product_ugc';
  }
  return 'general';
}

const STRICT_APPROVED_FOOTAGE_RX =
  /(approved\s+folder\s+only|use\s+footage\s+from\s+the\s+approved|footage\s+from\s+the\s+approved|clip\s+the\s+live\s+performance|only\s+use\s+(the\s+)?provided\s+footage|wajib\s+pakai\s+footage\s+resmi|hanya\s+gunakan\s+(video|footage)\s+dari\s+folder)/i;

export function hasStrictApprovedFootageRequirement(rawText: string): boolean {
  return STRICT_APPROVED_FOOTAGE_RX.test(rawText);
}

export function detectBriefVisualSourceMode(rawText: string): BriefVisualSourceMode {
  // Prioritas 1: Jika brief mewajibkan folder footage resmi / cuplikan konser tertentu, kunci ke approved_footage_only
  if (hasStrictApprovedFootageRequirement(rawText)) {
    return 'approved_footage_only';
  }

  // Prioritas 2: Deteksi brief sound-only / visual bebas (EN & ID)
  const soundOnlyFreeVisualRx =
    /(sound[\s-]+only|audio[\s-]+only|use\s+(this|the|our)\s+(official\s+)?(sound|song|track|audio)|free\s+visuals?|any\s+visuals?|your\s+own\s+visuals?|create\s+any\s+(video|edit)\s+(with|using)\s+(this|the)\s+(sound|song)|make\s+any\s+edit\s+with\s+this\s+sound|visual\s+bebas|video\s+bebas|bebas\s+buat\s+video|hanya\s+(memakai|pakai|menggunakan)\s+(sound|lagu|audio)|pakai\s+sound\s+(ini|resmi)\s+saja|song\s+seeding|music\s+seeding)/i;
  if (soundOnlyFreeVisualRx.test(rawText)) {
    return 'sound_only_free_visual';
  }

  return 'approved_footage_only';
}

export function detectBriefAiVisualPolicy(rawText: string): BriefAiVisualPolicy {
  const noAiVisualRx =
    /(no\s+ai\s+(generated\s+)?(visuals?|videos?|images?|art|imagery|content|covers?|clips?)|do\s+not\s+use\s+ai[\s-]+generated|ai[\s-]+generated\s+(visuals?|videos?|covers?)\s+(are\s+)?(not\s+allowed|banned|forbidden|prohibited)|you\s+use\s+ai\s+generated|dilarang\s+(pakai|menggunakan)?\s*(visual|video|gambar|cover)\s*ai|tanpa\s+(visual|video|gambar|cover)\s*ai|bebas\s+ai\s+visual)/i;
  if (noAiVisualRx.test(rawText)) {
    return 'forbidden_no_ai';
  }
  return 'allowed';
}

function buildDeterministicFindings(
  rawText: string,
  rulebook: BriefRulebook | null,
  snapshot: SystemCapabilitySnapshot
): BriefCapabilityFinding[] {
  const findings: BriefCapabilityFinding[] = [];
  const seenKeys = new Set<string>();

  const pushFinding = (item: BriefCapabilityFinding) => {
    if (seenKeys.has(item.capabilityKey)) return;
    seenKeys.add(item.capabilityKey);
    findings.push(item);
  };

  const pushFromSpec = (params: {
    specKey: string;
    requirementTitle: string;
    severity: BriefCapabilityFinding['severity'];
    evidencePattern: RegExp;
    payoutRiskNote?: string;
    customUpgrade?: string;
  }) => {
    const spec = getEngineSpecByKey(params.specKey);
    if (!spec) return;
    const isSupported = spec.status === 'supported';
    pushFinding({
      capabilityKey: spec.key,
      requirementTitle: params.requirementTitle,
      category: spec.category,
      status: spec.status,
      severity: isSupported ? 'low' : params.severity,
      briefEvidence: extractEvidenceSnippet(rawText, params.evidencePattern),
      matchedSystemModule: spec.moduleRef,
      systemFact: spec.fact,
      payoutRiskNote: isSupported ? '' : (params.payoutRiskNote ?? ''),
      proposedUpgrade: isSupported ? '' : (params.customUpgrade ?? spec.plannedUpgrade ?? '')
    });
  };

  // 1. Platform Instagram Reels
  const reelsRx = /\b(instagram\s+reels|ig\s+reels|\breels\b)\b/i;
  if (reelsRx.test(rawText)) {
    pushFromSpec({
      specKey: 'instagram_reels_target',
      requirementTitle: 'Distribusi Target Platform Instagram Reels',
      severity: 'high',
      evidencePattern: reelsRx,
      payoutRiskNote: 'Target Matrix Generator & Upload Playbook belum memiliki preset platform khusus Instagram Reels.'
    });
  }

  // 2. Kunci Audio Live Asli (dilarang tambah musik / trending sound) - EN & ID
  const keepAudioRx = /(keep\s+(the\s+)?(original\s+)?live\s+audio|no\s+added\s+music|no\s+trending\s+audio|don['’]t\s+cover\s+it\s+with\s+music|nothing\s+on\s+top\s+of\s+the\s+performance|pertahankan\s+audio\s+asli|suara\s+asli\s+konser|tanpa\s+musik\s+tambahan|dilarang\s+tambah\s+musik|jangan\s+timpa\s+musik)/i;
  if (keepAudioRx.test(rawText)) {
    pushFromSpec({
      specKey: 'strict_keep_live_audio_lock',
      requirementTitle: 'Kunci Audio Live Asli 100% (Dilarang BGM / Trending Audio / Speed Shift)',
      severity: 'critical',
      evidencePattern: keepAudioRx,
      payoutRiskNote: 'BAHAYA PAYOUT: Media Probe & Originality Shield saat ini masih bisa menyarankan Ducking 15-20% atau percepatan tempo 1.08x yang dapat menyebabkan klaim bayaran ditolak.'
    });
  }

  // 3. Momen Musikal Terkuat / Klimaks Konser - EN & ID
  const musicPeakRx = /(strongest\s+musical\s+moment|harmonies|harmoni|banjo|crowd\s+reacting|sorakan\s+penonton|chorus|bagian\s+reff|beat\s+drop|live\s+performance|pertunjukan\s+live|sounds\s+even\s+better\s+live|klimaks\s+musik|momen\s+musikal)/i;
  if (musicPeakRx.test(rawText)) {
    pushFromSpec({
      specKey: 'music_energy_peak_detector',
      requirementTitle: 'Deteksi Momen Musikal Terkuat (Harmoni, Klimaks & Reaksi Penonton)',
      severity: 'high',
      evidencePattern: musicPeakRx,
      payoutRiskNote: 'Tanpa pemindai puncak energi audio musik, AI kesulitan menemukan detik klimaks lagu karena rekaman konser minim jeda hening dan nyanyian sulit dibaca STT.'
    });
  }

  // 4. Aturan On-Screen Text Lowercase & Bank Kalimat per Angle - EN & ID
  const lowercaseTextRx = /(lowercase|on\s+screen\s+text\s+required|text\s+from\s+the\s+bank|one\s+idea\s+per\s+line|teks\s+huruf\s+kecil|huruf\s+kecil\s+semua|bank\s+kalimat\s+teks)/i;
  if (lowercaseTextRx.test(rawText)) {
    pushFromSpec({
      specKey: 'lowercase_onscreen_text_bank',
      requirementTitle: 'Teks On-Screen Wajib Huruf Kecil (Lowercase) & Bank Kalimat per Angle',
      severity: 'critical',
      evidencePattern: lowercaseTextRx,
      payoutRiskNote: 'Hook Banner di renderer ASS saat ini memaksa HURUF KAPITAL (.toUpperCase()) sehingga melanggar aturan gaya teks brief.'
    });
  }

  // 5. Emoji warna di contoh teks layar
  const emojiRx = /\p{Extended_Pictographic}/u;
  if (emojiRx.test(rawText) && /(on\s+screen\s+text|example\s+lines|hook|caption|teks)/i.test(rawText)) {
    pushFromSpec({
      specKey: 'safe_emoji_ass_render',
      requirementTitle: 'Dukungan Aman Karakter Emoji Warna pada Teks Layar',
      severity: 'medium',
      evidencePattern: emojiRx,
      payoutRiskNote: 'Emoji warna pada ASS Windows berisiko tampil sebagai kotak kosong jika tidak disanitasi saat burn-in video.'
    });
  }

  // 6. Syarat Kelayakan Payout & Tabel Minimum Engagement Rate - EN & ID
  const payoutGateRx = /(minimum\s+engagement|minimal\s+engagement|after\s+[\d,.]+\s+views|passes\s+[\d,.]+\s+views|setelah\s+[\d,.]+\s+(views|tayangan)|won['’]t\s+get\s+paid\s+if|tidak\s+dibayar\s+jika|how\s+to\s+get\s+approved|screen\s+record\s+your\s+video\s+analytics|rekam\s+layar\s+analytics|syarat\s+pencairan|minimal\s+views)/i;
  if (payoutGateRx.test(rawText)) {
    pushFromSpec({
      specKey: 'brief_payout_qualification_gate',
      requirementTitle: 'Validasi Syarat Pencairan Payout (Min Views, Tier Engagement Rate & Bukti Analytics)',
      severity: 'high',
      evidencePattern: payoutGateRx,
      payoutRiskNote: 'Tab Autopsi saat ini belum otomatis memverifikasi ambang view submit (misal 2.000+ views) dan tabel minimum Engagement Rate per platform/tier view.'
    });
  }

  // 7. Durasi Minimum Tunggal ("8 seconds minimum" / "at least 8 seconds") tanpa rentang eksplisit X-Y detik
  const hasExplicitRange = /(\d{1,3})\s*(?:-|s\/d|to|hingga|sampai)\s*(\d{1,3})\s*(?:detik|sec|s\b)/i.test(rawText);
  const singleMinDurRx = /(at\s+least\s+\d+\s+seconds|\d+\s+seconds\s+minimum|minimal\s+\d+\s+detik)/i;
  if (!hasExplicitRange && singleMinDurRx.test(rawText)) {
    pushFromSpec({
      specKey: 'single_min_duration_parser',
      requirementTitle: 'Parsing Durasi Minimum Tunggal Tanpa Batas Atas Eksplisit',
      severity: 'medium',
      evidencePattern: singleMinDurRx,
      payoutRiskNote: 'Saat AI offline, parser lokal dapat mengembalikan default minimal 15 detik walau brief mengizinkan minimal 8 detik.'
    });
  }

  // 8. Tautan Folder Footage Cloud (Dropbox / Google Drive / Frame.io) - EN & ID
  const cloudFolderRx = /(dropbox\.com|drive\.google\.com|frame\.io|approved\s+folder|tautan\s+google\s+drive|folder\s+dropbox)/i;
  if (cloudFolderRx.test(rawText)) {
    pushFromSpec({
      specKey: 'cloud_folder_direct_import',
      requirementTitle: 'Import Bahan Video Langsung dari Tautan Folder Dropbox / Cloud',
      severity: 'medium',
      evidencePattern: cloudFolderRx,
      payoutRiskNote: 'Tidak menghambat produksi (bisa diunduh manual lalu diunggah ke Studio), tetapi menambah langkah manual per campaign.'
    });
  }

  // 9. Kebutuhan AI Voiceover / Dubbing
  const voiceoverRx = /(ai\s+voiceover|voice\s*over\s+wajib|dubbing|narasi\s+otomatis|text\s+to\s+speech)/i;
  if (voiceoverRx.test(rawText)) {
    pushFromSpec({
      specKey: 'ai_voiceover_dubbing_tts',
      requirementTitle: 'Sintesis Narasi Voiceover / Dubbing Otomatis (TTS)',
      severity: 'medium',
      evidencePattern: voiceoverRx,
      payoutRiskNote: 'Audio voiceover perlu direkam atau disiapkan terpisah karena pencampuran track TTS otomatis belum terhubung ke renderer EDL.'
    });
  }

  // 10. Permintaan 4K atau 60fps
  const ultraHdRx = /(\b4k\b|2160p|\b60\s*fps\b)/i;
  if (ultraHdRx.test(rawText)) {
    pushFromSpec({
      specKey: 'export_4k_60fps_preset',
      requirementTitle: 'Ekspor Resolusi 4K atau 60 FPS',
      severity: 'low',
      evidencePattern: ultraHdRx,
      payoutRiskNote: 'Output standar studio saat ini 1080x1920 30 FPS.'
    });
  }

  // 10b. Deteksi Brief Sound-Only Visual Bebas (M24A Semantic Music Video Studio)
  const detectedVisualSourceMode = rulebook?.visualSourceMode ?? detectBriefVisualSourceMode(rawText);
  if (detectedVisualSourceMode === 'sound_only_free_visual') {
    const soundOnlyPattern =
      /(sound[\s-]+only|audio[\s-]+only|use\s+(this|the|our)\s+(official\s+)?(sound|song|track)|free\s+visuals?|any\s+visuals?|visual\s+bebas|hanya\s+(memakai|pakai)\s+(sound|lagu)|song\s+seeding|music\s+seeding)/i;
    pushFromSpec({
      specKey: 'sound_only_semantic_music_studio',
      requirementTitle: 'Alur Brief Sound-Only (Visual Bebas) & Perencanaan Storyboard Beat-Locked',
      severity: 'low',
      evidencePattern: soundOnlyPattern
    });
    pushFromSpec({
      specKey: 'semantic_music_video_renderer',
      requirementTitle: 'Renderer MP4 Otomatis Visual Semantik Musik (Opsi A CPU & Opsi B 2.5D)',
      severity: 'medium',
      evidencePattern: soundOnlyPattern,
      payoutRiskNote: 'Storyboard & Beat Grid sudah dapat disusun di /music-studio; render MP4 fisik otomatis hadir di Pilar M24B.'
    });
  }

  // 11. Verifikasi kapabilitas yang SUDAH TERAKOMODIR PENUH (agar user melihat gambaran seimbang!)
  const noAiCoverRx = /(ai\s+generated\s+covers|no\s+ai\s+cover|thumbnail|cover)/i;
  if (noAiCoverRx.test(rawText)) {
    pushFromSpec({
      specKey: 'real_frame_cover_non_ai',
      requirementTitle: 'Cover/Thumbnail Frame Asli Video (100% Non-AI)',
      severity: 'low',
      evidencePattern: noAiCoverRx
    });
  }

  const hasTiktokOrYt = /(tiktok|youtube|shorts)/i.test(rawText) || Boolean(rulebook?.targetPlatforms?.length);
  if (hasTiktokOrYt) {
    pushFromSpec({
      specKey: 'platform_tiktok_youtube',
      requirementTitle: 'Pipeline Ekspor Vertikal 9:16 TikTok & YouTube Shorts + Safe-Zone',
      severity: 'low',
      evidencePattern: /(tiktok|youtube|shorts)/i
    });
  }

  const hasAnalyticsOrHashtags =
    /(analytics|views|hashtag|#|caption|brand\s+safety)/i.test(rawText) ||
    Boolean(rulebook?.requiredHashtags?.length);
  if (hasAnalyticsOrHashtags) {
    pushFromSpec({
      specKey: 'post_upload_autopsy_and_memory',
      requirementTitle: 'Pelacakan Hashtag Wajib, Originality Shield & Autopsi Performa Pasca-Upload',
      severity: 'low',
      evidencePattern: /(analytics|views|#[A-Za-z0-9_]+|brand\s+safety)/i
    });
  }

  if (/(subtitle|caption|closed\s+caption)/i.test(rawText)) {
    pushFromSpec({
      specKey: 'anti_double_subtitle_guard',
      requirementTitle: 'Proteksi Subtitle Bawaan & Anti-Double Caption',
      severity: 'low',
      evidencePattern: /(subtitle|caption)/i
    });
  }

  // Pastikan selalu ada minimal 1 ringkasan kesiapan inti untuk brief singkat umum
  if (findings.length === 0) {
    pushFinding({
      capabilityKey: 'core_studio_pipeline',
      requirementTitle: 'Alur Inti Studio (Brief Rulebook, Auto-Editor 9:16, Skor Viral & Playbook)',
      category: 'workflow',
      status: 'supported',
      severity: 'low',
      briefEvidence: rawText.slice(0, 160),
      matchedSystemModule: `${snapshot.docsIndexedCount} Modul Terdokumentasi (M4-M22)`,
      systemFact: 'Seluruh alur produksi standar Content Rewards sudah didukung penuh oleh mesin lokal.',
      payoutRiskNote: '',
      proposedUpgrade: ''
    });
  }

  return findings;
}

function computeReadinessScore(findings: BriefCapabilityFinding[]): {
  readinessScore: number;
  readinessVerdict: BriefCapabilityAudit['readinessVerdict'];
  supportedCount: number;
  partialCount: number;
  gapCount: number;
  criticalPayoutWarnings: string[];
} {
  let supportedCount = 0;
  let partialCount = 0;
  let gapCount = 0;
  let penalty = 0;
  let hasCritical = false;
  const criticalPayoutWarnings: string[] = [];

  for (const f of findings) {
    if (f.status === 'supported') {
      supportedCount += 1;
      continue;
    }
    if (f.status === 'partial') {
      partialCount += 1;
      if (f.severity === 'critical') {
        penalty += 14;
        hasCritical = true;
      } else if (f.severity === 'high') {
        penalty += 9;
      } else if (f.severity === 'medium') {
        penalty += 5;
      } else {
        penalty += 2;
      }
    } else {
      gapCount += 1;
      if (f.severity === 'critical') {
        penalty += 20;
        hasCritical = true;
      } else if (f.severity === 'high') {
        penalty += 13;
      } else if (f.severity === 'medium') {
        penalty += 7;
      } else {
        penalty += 3;
      }
    }

    if ((f.severity === 'critical' || f.severity === 'high') && f.payoutRiskNote.trim().length > 0) {
      criticalPayoutWarnings.push(`${f.requirementTitle}: ${f.payoutRiskNote}`);
    }
  }

  const readinessScore = Math.max(15, Math.min(100, Math.round(100 - penalty)));
  let readinessVerdict: BriefCapabilityAudit['readinessVerdict'] = 'ready';
  if (hasCritical || gapCount >= 2 || readinessScore < 65) {
    readinessVerdict = 'needs_upgrade';
  } else if (gapCount >= 1 || partialCount >= 1 || readinessScore < 85) {
    readinessVerdict = 'ready_with_caution';
  }

  return {
    readinessScore,
    readinessVerdict,
    supportedCount,
    partialCount,
    gapCount,
    criticalPayoutWarnings: criticalPayoutWarnings.slice(0, 6)
  };
}

function buildAuditSummary(
  detectedCategory: BriefContentCategory,
  stats: ReturnType<typeof computeReadinessScore>,
  docsIndexedCount: number
): string {
  const categoryLabels: Record<BriefContentCategory, string> = {
    general: 'Campaign Konten Umum',
    music_live_performance: 'Live Performance Musik',
    podcast_talking: 'Podcast / Talking-Head',
    gaming: 'Gaming / Esports',
    product_ugc: 'Produk UGC / Promosi',
    cinema_trailer: 'Trailer / Sinematik'
  };
  const label = categoryLabels[detectedCategory];
  if (stats.readinessVerdict === 'ready') {
    return `Brief terdeteksi sebagai ${label}. Sistem siap ${stats.readinessScore}% (diperiksa terhadap ${docsIndexedCount} modul dokumentasi aktif) tanpa hambatan kritis.`;
  }
  if (stats.readinessVerdict === 'ready_with_caution') {
    return `Brief ${label} siap ${stats.readinessScore}% (${stats.supportedCount} siap, ${stats.partialCount} parsial, ${stats.gapCount} celah fitur). Perhatikan catatan mitigasi agar payout aman.`;
  }
  return `Brief ${label} baru terakomodir ${stats.readinessScore}% (${stats.gapCount} celah fitur, ${stats.partialCount} bentrok/parsial dari ${docsIndexedCount} modul aktif). Temuan telah dicatat otomatis ke menu Radar Fitur untuk upgrade versi berikutnya.`;
}

function normalizeCapabilityKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72) || 'custom_brief_requirement';
}

export async function auditBriefCapabilities(params: {
  userId: string;
  rawText: string;
  rulebook: BriefRulebook | null;
  isLikelyScannedPdf?: boolean;
  skipAiPass?: boolean;
}): Promise<BriefCapabilityAudit> {
  const { userId, rawText, rulebook, isLikelyScannedPdf = false, skipAiPass = false } = params;
  const snapshot = loadSystemCapabilitySnapshot();

  // Tangani edge-case PDF scan gambar atau teks brief yang terlalu pendek agar tidak memberi skor palsu 100%
  if (isLikelyScannedPdf || rawText.trim().length < 25) {
    return BriefCapabilityAuditSchema.parse({
      systemVersion: snapshot.systemVersion,
      docsIndexedCount: snapshot.docsIndexedCount,
      detectedCategory: 'general',
      readinessScore: 70,
      readinessVerdict: 'ready_with_caution',
      supportedCount: 0,
      partialCount: 1,
      gapCount: 0,
      summary: isLikelyScannedPdf
        ? 'Berkas brief tampak seperti PDF hasil scan gambar sehingga teks tidak terbaca utuh. Tempel teks brief secara manual lalu klik Pindai Ulang untuk audit kapabilitas penuh.'
        : 'Teks brief terlalu singkat (< 25 karakter) untuk menilai seluruh syarat campaign. Lengkapi teks brief lalu klik Pindai Ulang.',
      criticalPayoutWarnings: [],
      findings: [
        {
          capabilityKey: 'scanned_pdf_ocr_brief_reader',
          requirementTitle: 'Pembacaan Otomatis PDF Hasil Scan Gambar (OCR Dokumen)',
          category: 'ingestion',
          status: 'partial',
          severity: 'medium',
          briefEvidence: rawText.trim().slice(0, 140) || 'Berkas PDF tanpa lapisan teks terbaca.',
          matchedSystemModule: 'M5 Brief Parser (unpdf)',
          systemFact: 'Ekstraktor unpdf hanya membaca teks digital; PDF hasil scan gambar perlu ditempel teksnya atau diproses OCR multimodal.',
          payoutRiskNote: 'Syarat tersembunyi di dalam gambar PDF tidak dapat diperiksa otomatis sebelum teksnya terbaca.',
          proposedUpgrade: 'Tambahkan pembacaan PDF scan gambar otomatis via Gemini Vision halaman-per-halaman saat teks unpdf kosong.'
        }
      ],
      analysisMode: 'deterministic_docs',
      auditedAt: new Date().toISOString()
    });
  }

  let detectedCategory = detectBriefContentCategory(rawText);
  const visualSourceMode = rulebook?.visualSourceMode ?? detectBriefVisualSourceMode(rawText);
  const aiVisualPolicy = rulebook?.aiVisualPolicy ?? detectBriefAiVisualPolicy(rawText);
  const findings = buildDeterministicFindings(rawText, rulebook, snapshot);
  let analysisMode: BriefCapabilityAudit['analysisMode'] = 'deterministic_docs';

  // Tahap 2 Opsional: BYOK AI melengkapi celah unik di luar pola deterministik (tidak menduplikasi key yang sudah ada)
  if (!skipAiPass && rawText.trim().length >= 120) {
    const brainKey = await getActiveKeyForRole(userId, 'brain');
    if (brainKey) {
      try {
        const docsList = snapshot.docModules
          .map((m) => `- ${m.milestone} ${m.title} (${m.route})`)
          .join('\n');
        const alreadyKeys = findings.map((f) => f.capabilityKey).join(', ');
        const systemPrompt =
          'Anda adalah Arsitek Auditor Kapabilitas Sistem untuk Clip Content Rewards. ' +
          'Bandingkan teks brief campaign terhadap daftar modul sistem yang ADA SAAT INI. ' +
          'Kembalikan HANYA JSON murni: { "detectedCategory": "general"|"music_live_performance"|"podcast_talking"|"gaming"|"product_ugc"|"cinema_trailer", ' +
          '"extraFindings": [{ "capabilityKey": "snake_case_unik", "requirementTitle": string, "category": "platform"|"audio"|"subtitle"|"visual"|"payout"|"ingestion"|"workflow", ' +
          '"status": "partial"|"gap", "severity": "critical"|"high"|"medium"|"low", "briefEvidence": string, "matchedSystemModule": null, ' +
          '"systemFact": string, "payoutRiskNote": string, "proposedUpgrade": string }] }. ' +
          'ATURAN KETAT: (1) JANGAN ulangi capabilityKey yang sudah terdeteksi: [' + alreadyKeys + ']. ' +
          '(2) Jika tidak ada celah tambahan yang benar-benar nyata dari teks brief, kembalikan extraFindings: []. ' +
          '(3) Bahasa Indonesia lugas, tanpa em-dash, tanpa klaim mengarang.';

        const userPrompt =
          `MODUL SISTEM AKTIF (${snapshot.systemVersion}):\n${docsList}\n\n` +
          `TEKS BRIEF CAMPAIGN:\n${compactTextForTokenBudget(rawText, 5500)}`;

        const aiResp = await generateStructuredJsonWithByok({
          key: brainKey,
          systemPrompt,
          userPrompt,
          maxOutputTokens: 900
        });
        const parsedExtra = AiExtraFindingsSchema.parse(aiResp.json);
        if (parsedExtra.detectedCategory && detectedCategory === 'general') {
          detectedCategory = parsedExtra.detectedCategory;
        }
        const existingKeySet = new Set(findings.map((f) => f.capabilityKey));
        for (const extra of parsedExtra.extraFindings) {
          const cleanKey = normalizeCapabilityKey(extra.capabilityKey);
          if (existingKeySet.has(cleanKey)) continue;
          existingKeySet.add(cleanKey);
          findings.push({
            ...extra,
            capabilityKey: cleanKey
          });
        }
        analysisMode = 'hybrid_ai_docs';
      } catch {
        // Fallback aman ke hasil deterministik tanpa mengganggu alur upload brief
        analysisMode = 'deterministic_docs';
      }
    }
  }

  // Urutkan agar gap & partial berkepentingan tertinggi selalu di posisi teratas
  const statusRank = { gap: 0, partial: 1, supported: 2 };
  const sevRank = { critical: 0, high: 1, medium: 2, low: 3 };
  findings.sort((a, b) => {
    const sDiff = statusRank[a.status] - statusRank[b.status];
    if (sDiff !== 0) return sDiff;
    return sevRank[a.severity] - sevRank[b.severity];
  });

  const stats = computeReadinessScore(findings);
  const summary = buildAuditSummary(detectedCategory, stats, snapshot.docsIndexedCount);

  return BriefCapabilityAuditSchema.parse({
    systemVersion: snapshot.systemVersion,
    docsIndexedCount: snapshot.docsIndexedCount,
    detectedCategory,
    visualSourceMode,
    aiVisualPolicy,
    readinessScore: stats.readinessScore,
    readinessVerdict: stats.readinessVerdict,
    supportedCount: stats.supportedCount,
    partialCount: stats.partialCount,
    gapCount: stats.gapCount,
    summary,
    criticalPayoutWarnings: stats.criticalPayoutWarnings,
    findings: findings.slice(0, 20),
    analysisMode,
    auditedAt: new Date().toISOString()
  });
}
