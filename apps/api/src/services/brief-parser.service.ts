import fs from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import {
  BriefRulebookSchema,
  type BriefAngleTextBankItem,
  type BriefAudioPolicy,
  type BriefEngagementTier,
  type BriefOnScreenTextRule,
  type BriefPayoutQualification,
  type BriefRulebook,
  type PlatformTarget
} from '@clip/shared';
import {
  detectBriefAiVisualPolicy,
  detectBriefContentCategory,
  detectBriefVisualSourceMode,
  hasStrictApprovedFootageRequirement
} from './ai/brief-capability-guard.service.js';
import {
  compactTextForTokenBudget,
  generateStructuredJsonWithByok,
  getActiveKeyForRole
} from './ai/llm-json.adapter.js';

export interface ExtractedBriefText {
  sourceType: 'pdf' | 'docx' | 'doc' | 'text';
  rawText: string;
  isLikelyScannedPdf: boolean;
}

function extractPrintableTextFromLegacyDoc(buffer: Buffer): string {
  // Ekstraksi teks fallback untuk berkas .doc biner lama (ASCII/UTF-8 chunks)
  const latin = buffer.toString('latin1');
  const matches = latin.match(/[A-Za-z0-9@#.,:;!?()/%&'"\-+\s]{16,}/g) ?? [];
  return matches
    .map((chunk) => chunk.replace(/\s+/g, ' ').trim())
    .filter((chunk) => /[a-zA-Z]{3,}/.test(chunk))
    .join('\n')
    .slice(0, 30000)
    .trim();
}

export async function extractRawTextFromBriefFile(
  filePath: string,
  originalFilename: string
): Promise<ExtractedBriefText> {
  const ext = path.extname(originalFilename).toLowerCase();
  const buffer = fs.readFileSync(filePath);

  if (ext === '.pdf') {
    const result = await extractText(new Uint8Array(buffer), { mergePages: true });
    const rawText = (Array.isArray(result.text) ? result.text.join('\n') : String(result.text ?? '')).trim();
    return {
      sourceType: 'pdf',
      rawText,
      isLikelyScannedPdf: rawText.length < 30
    };
  }

  if (ext === '.docx') {
    const res = await mammoth.extractRawText({ buffer });
    return {
      sourceType: 'docx',
      rawText: res.value.trim(),
      isLikelyScannedPdf: false
    };
  }

  if (ext === '.doc') {
    return {
      sourceType: 'doc',
      rawText: extractPrintableTextFromLegacyDoc(buffer),
      isLikelyScannedPdf: false
    };
  }

  return {
    sourceType: 'text',
    rawText: buffer.toString('utf8').trim(),
    isLikelyScannedPdf: false
  };
}

function detectBriefAudioPolicy(rawText: string): BriefAudioPolicy {
  if (
    /(keep\s+(the\s+)?(original\s+)?live\s+audio|no\s+added\s+music|no\s+trending\s+audio|don['’]t\s+cover\s+it\s+with\s+music|nothing\s+on\s+top\s+of\s+the\s+performance|pertahankan\s+audio\s+asli|suara\s+asli\s+konser|tanpa\s+musik\s+tambahan|dilarang\s+tambah\s+musik)/i.test(
      rawText
    )
  ) {
    return 'strict_keep_original';
  }
  if (/(use\s+(the\s+)?official\s+sound|wajib\s+pakai\s+sound\s+resmi|trending\s+sound\s+required)/i.test(rawText)) {
    return 'platform_sound_required';
  }
  return 'flexible';
}

function parseDurationRules(rawText: string): { minSec: number; maxSec: number; idealSec: number } {
  const rangeMatch = rawText.match(/(\d{1,3})\s*(?:-|s\/d|to|hingga|sampai)\s*(\d{1,3})\s*(?:detik|seconds?|sec|s\b)/i);
  if (rangeMatch) {
    const minSec = Math.max(5, Number(rangeMatch[1]));
    const maxSec = Math.max(minSec + 5, Number(rangeMatch[2]));
    return { minSec, maxSec, idealSec: Math.round((minSec + maxSec) / 2) };
  }

  // Dukungan durasi minimum tunggal seperti "8 seconds minimum", "at least 8 seconds", "minimal 8 detik"
  const singleMinMatch =
    rawText.match(/(?:at\s+least|minimal|min\.?)\s+(\d{1,3})\s*(?:seconds?|sec|detik|s\b)/i) ??
    rawText.match(/(\d{1,3})\s*(?:seconds?|sec|detik)\s+(?:minimum|min\.?|or\s+longer|ke\s+atas)/i);
  if (singleMinMatch) {
    const minSec = Math.max(5, Number(singleMinMatch[1]));
    const maxSec = Math.max(45, minSec + 25);
    const idealSec = Math.min(maxSec, Math.max(minSec + 4, 16));
    return { minSec, maxSec, idealSec };
  }

  return { minSec: 15, maxSec: 60, idealSec: 30 };
}

function extractOnScreenTextRule(rawText: string): BriefOnScreenTextRule | undefined {
  const required = /(on\s+screen\s+text\s+required|every\s+clip\s+needs\s+text|put\s+on\s+screen\s+text\s+on\s+every\s+clip|teks\s+layar\s+wajib|wajib\s+ada\s+teks\s+di\s+layar)/i.test(
    rawText
  );
  const wantsLowercase = /\b(lowercase|huruf\s+kecil)\b/i.test(rawText);
  const wantsUppercase = /\b(all\s+caps|uppercase|huruf\s+kapital\s+semua)\b/i.test(rawText);
  const textCase: BriefOnScreenTextRule['textCase'] = wantsLowercase
    ? 'lowercase'
    : wantsUppercase
      ? 'uppercase'
      : 'preserve';

  // Ekstrak bank kalimat on-screen text per angle bila brief menyediakan bagian ON SCREEN TEXT / EXAMPLE LINES
  const angleTextBank: BriefAngleTextBankItem[] = [];
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const startIdx = lines.findIndex((l) =>
    /^(on\s+screen\s+text|example\s+lines|bank\s+kalimat)/i.test(l)
  );

  if (startIdx >= 0) {
    let currentAngle = 'Sudut Utama';
    let currentExamples: string[] = [];

    const flushAngle = () => {
      if (currentExamples.length > 0) {
        angleTextBank.push({
          angle: currentAngle.slice(0, 100),
          examples: Array.from(new Set(currentExamples)).slice(0, 10)
        });
      }
      currentExamples = [];
    };

    for (let i = startIdx + 1; i < Math.min(lines.length, startIdx + 45); i += 1) {
      const line = lines[i];
      // Hentikan bila memasuki bagian baru dokumen brief
      if (/^(CAPTIONS|BRAND\s+SAFETY|POST\s+REQUIREMENTS|THE\s+RULES|HOW\s+TO\s+GET\s+APPROVED|MINIMUM\s+ENGAGEMENT)/i.test(line)) {
        break;
      }
      if (/^(ANGLE|EXAMPLE\s+LINES|Every\s+clip\s+needs\s+text)/i.test(line)) {
        continue;
      }

      // Deteksi judul angle pendek (misal "British invasion of Nashville", "Even better live")
      const looksLikeAngleTitle =
        line.length >= 6 &&
        line.length <= 42 &&
        !/[.!?😭☠️🔥✨]/.test(line) &&
        !/^(this|the|i['’]m|they|my|when|how|what|why|example:)/i.test(line) &&
        line.split(/\s+/).length <= 6;

      if (looksLikeAngleTitle && currentExamples.length > 0) {
        flushAngle();
        currentAngle = line;
        continue;
      }
      if (looksLikeAngleTitle && angleTextBank.length === 0 && currentExamples.length === 0 && currentAngle === 'Sudut Utama') {
        currentAngle = line;
        continue;
      }

      const cleanedLine = line.replace(/^example:\s*/i, '').replace(/^[-*\u2022]\s*/, '').trim();
      if (cleanedLine.length >= 10 && cleanedLine.length <= 160) {
        currentExamples.push(cleanedLine);
      }
    }
    flushAngle();
  }

  if (!required && !wantsLowercase && angleTextBank.length === 0) {
    return undefined;
  }

  return {
    required,
    textCase,
    maxLines: 2,
    angleTextBank: angleTextBank.slice(0, 8)
  };
}

function extractPayoutQualification(rawText: string): BriefPayoutQualification | undefined {
  const minViewsMatch =
    rawText.match(/(?:after|passes|reach(?:es)?|minimum|minimal|setelah|di\s+atas)\s+([\d,.]+)\s*([kKmM])?\s*(?:views|tayangan)/i) ??
    rawText.match(/([\d,.]+)\s*([kKmM])?\+?\s*(?:views|tayangan)\s+(?:minimum|required|wajib|untuk\s+submit)/i);

  let minViewsToSubmit = 0;
  if (minViewsMatch) {
    const rawNum = minViewsMatch[1].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.');
    const mult = minViewsMatch[2]?.toLowerCase() === 'm' ? 1_000_000 : minViewsMatch[2]?.toLowerCase() === 'k' ? 1_000 : 1;
    const parsedNum = Math.round(Number(rawNum) * mult);
    if (Number.isFinite(parsedNum) && parsedNum >= 100) {
      minViewsToSubmit = parsedNum;
    }
  }

  const maxShareMatch = rawText.match(/max\s+clipper\s+payout[^\d]*(\d{1,2})\s*%/i) ?? rawText.match(/(\d{1,2})\s*%\s+of\s+budget/i);
  const maxPayoutSharePct = maxShareMatch ? Number(maxShareMatch[1]) : null;

  // Ekstrak tabel Minimum Engagement Rate per platform & tier view (misal TikTok 0.9% / 0.8% / 0.5%)
  const engagementTiers: BriefEngagementTier[] = [];
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const tierPlatformDefs: Array<{ platform: PlatformTarget; rx: RegExp }> = [
    { platform: 'tiktok', rx: /^tiktok\b/i },
    { platform: 'instagram_reels', rx: /^(instagram\s+reels|ig\s+reels|reels)\b/i },
    { platform: 'youtube_shorts', rx: /^(youtube\s+shorts|yt\s+shorts)\b/i }
  ];

  const erSectionIdx = lines.findIndex((l) => /(minimum\s+engagement|minimal\s+engagement)/i.test(l));
  if (erSectionIdx >= 0) {
    const erSlice = lines.slice(erSectionIdx, Math.min(lines.length, erSectionIdx + 30));
    for (let i = 0; i < erSlice.length; i += 1) {
      const line = erSlice[i];
      const matchedPlat = tierPlatformDefs.find((d) => d.rx.test(line));
      if (!matchedPlat) continue;

      // Ambil hingga 3 nilai persen pada baris yang sama atau 3 baris tepat di bawahnya (format tabel copy-paste)
      const pcts: number[] = [];
      const inlineMatches = line.match(/(\d+(?:\.\d+)?)\s*%/g) ?? [];
      for (const m of inlineMatches) pcts.push(Number(m.replace('%', '')));
      let lookAhead = i + 1;
      while (pcts.length < 3 && lookAhead < Math.min(erSlice.length, i + 5)) {
        const nextLine = erSlice[lookAhead];
        if (tierPlatformDefs.some((d) => d.rx.test(nextLine))) break;
        const m = nextLine.match(/^(\d+(?:\.\d+)?)\s*%$/);
        if (m) pcts.push(Number(m[1]));
        lookAhead += 1;
      }

      if (pcts.length >= 3) {
        engagementTiers.push(
          { platform: matchedPlat.platform, minViews: 0, maxViews: 25000, minEngagementRatePct: pcts[0] },
          { platform: matchedPlat.platform, minViews: 25000, maxViews: 100000, minEngagementRatePct: pcts[1] },
          { platform: matchedPlat.platform, minViews: 100000, maxViews: null, minEngagementRatePct: pcts[2] }
        );
      } else if (pcts.length >= 1) {
        engagementTiers.push({
          platform: matchedPlat.platform,
          minViews: 0,
          maxViews: null,
          minEngagementRatePct: pcts[0]
        });
      }
    }
  }

  const accountRequirements: string[] = [];
  if (/(music\s+(or|and)\s+theme\s+page|halaman\s+musik)/i.test(rawText)) {
    accountRequirements.push('Wajib diposting dari akun music page atau theme page.');
  }
  if (/(likes\s+and\s+comments\s+on|like\s+dan\s+komentar\s+aktif)/i.test(rawText)) {
    accountRequirements.push('Pastikan fitur Likes dan Comments dalam kondisi AKTIF (ON).');
  }
  if (/(post(?:ed)?\s+(?:each\s+clip\s+)?once\s+per\s+platform|sekali\s+per\s+platform)/i.test(rawText)) {
    accountRequirements.push('Posting setiap klip cukup 1 kali per platform (anti-spam).');
  }
  if (/(tier\s*1|english\s+only)/i.test(rawText)) {
    accountRequirements.push('Mayoritas audiens Tier 1/Tier 2 dan bahasa Inggris.');
  }

  const instantDisqualifiers: string[] = [];
  if (/(add\s+music|trending\s+audio|tambah\s+musik)/i.test(rawText) && /(won['’]t\s+get\s+paid|tidak\s+dibayar|no\s+added\s+music)/i.test(rawText)) {
    instantDisqualifiers.push('Menambahkan musik latar atau trending audio di atas audio asli.');
  }
  if (/(ai\s+generated\s+covers|cover\s+ai)/i.test(rawText)) {
    instantDisqualifiers.push('Menggunakan cover/thumbnail hasil generasi AI (pakai frame asli video).');
  }
  if (/(steal\s+someone\s+else|repost\s+klip\s+orang)/i.test(rawText)) {
    instantDisqualifiers.push('Mencuri atau menyalin klip milik clipper lain (instant ban).');
  }
  if (/(paid\s+boost|story\s+boost|spam\s+post|collab\s+post)/i.test(rawText)) {
    instantDisqualifiers.push('Spam posting, paid boost, story boost, atau collab post.');
  }

  let submissionProofGuide = '';
  if (/(screen\s+record\s+your\s+video\s+analytics|rekam\s+layar\s+analytics)/i.test(rawText)) {
    submissionProofGuide =
      `Tunggu video menembus ${minViewsToSubmit > 0 ? minViewsToSubmit.toLocaleString('id-ID') : 'syarat'} views, lalu rekam layar analytics 1 video spesifik (watch time, grafik view, lokasi audiens). Analytics level akun ditolak.`;
  }

  if (
    minViewsToSubmit === 0 &&
    engagementTiers.length === 0 &&
    accountRequirements.length === 0 &&
    instantDisqualifiers.length === 0 &&
    !submissionProofGuide
  ) {
    return undefined;
  }

  return {
    minViewsToSubmit,
    maxPayoutSharePct,
    engagementTiers: engagementTiers.slice(0, 16),
    accountRequirements: accountRequirements.slice(0, 10),
    instantDisqualifiers: instantDisqualifiers.slice(0, 12),
    submissionProofGuide
  };
}

export function buildHeuristicRulebook(rawText: string): BriefRulebook {
  const lower = rawText.toLowerCase();
  const platforms: PlatformTarget[] = [];
  if (lower.includes('tiktok')) platforms.push('tiktok');
  if (/\b(instagram\s+reels|ig\s+reels|\breels\b)\b/i.test(rawText)) platforms.push('instagram_reels');
  if (lower.includes('shorts') || lower.includes('short')) platforms.push('youtube_shorts');
  if (lower.includes('youtube') && !platforms.includes('youtube_shorts')) platforms.push('youtube_long');
  if (platforms.length === 0) platforms.push('tiktok', 'youtube_shorts');

  const hashtags = Array.from(new Set(rawText.match(/#[A-Za-z0-9_]+/g) ?? [])).slice(0, 10);
  const mentions = Array.from(
    new Set((rawText.match(/@[A-Za-z0-9_.]+/g) ?? []).map((m) => m.replace(/\.+$/, '')).filter((m) => m.length > 1))
  ).slice(0, 8);

  const durationRules = parseDurationRules(rawText);
  const contentCategory = detectBriefContentCategory(rawText);
  const audioPolicy = detectBriefAudioPolicy(rawText);
  const visualSourceMode = detectBriefVisualSourceMode(rawText);
  const aiVisualPolicy = detectBriefAiVisualPolicy(rawText);
  const onScreenTextRule = extractOnScreenTextRule(rawText);
  const payoutQualification = extractPayoutQualification(rawText);

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*\u2022\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 6);

  const mandatoryDos: string[] = [];
  const strictDonts: string[] = [];

  for (const line of lines) {
    const l = line.toLowerCase();
    if (/(dilarang|jangan|hindari|tidak boleh|do not|don't|don’t|avoid|prohibited|no added music|no trending|won't get paid|✖)/i.test(l)) {
      strictDonts.push(line.replace(/^[✖×x]\s*/i, '').slice(0, 160));
    } else if (/(wajib|harus|sertakan|tampilkan|cta|must|required|include|mention|keep the live audio|keep the original|✔)/i.test(l)) {
      mandatoryDos.push(line.replace(/^[✔✓]\s*/i, '').slice(0, 160));
    }
  }

  if (mandatoryDos.length === 0) {
    mandatoryDos.push('Patuhi pesan inti brand dan tampilkan CTA di akhir video sesuai brief.');
  }
  if (strictDonts.length === 0) {
    strictDonts.push('Dilarang membuat klaim berlebihan atau menggunakan audio berhak cipta tanpa izin.');
  }

  const firstGoalLine = lines[0]?.slice(0, 180) || 'Membuat konten short-form sesuai brief campaign Content Rewards.';

  return BriefRulebookSchema.parse({
    campaignGoal: firstGoalLine,
    targetPlatforms: platforms,
    durationRules,
    mandatoryDos: Array.from(new Set(mandatoryDos)).slice(0, 8),
    strictDonts: Array.from(new Set(strictDonts)).slice(0, 8),
    requiredHashtags: hashtags,
    requiredMentions: mentions,
    brandTone: contentCategory === 'music_live_performance'
      ? 'Celebratory, Autentik & Emosional (Live Music)'
      : lower.includes('formal') || lower.includes('profesional')
        ? 'Profesional & Informatif'
        : 'Enerjik, Ringkas & Natural',
    contentCategory,
    audioPolicy,
    visualSourceMode,
    aiVisualPolicy,
    onScreenTextRule,
    payoutQualification
  });
}

export async function parseBriefTextToRulebook(params: {
  userId: string;
  rawText: string;
}): Promise<{ rulebook: BriefRulebook; extractionMode: 'ai' | 'local_heuristic'; note: string }> {
  const { userId, rawText } = params;
  const fallback = buildHeuristicRulebook(rawText);

  if (rawText.trim().length < 20) {
    return {
      rulebook: fallback,
      extractionMode: 'local_heuristic',
      note: 'Teks brief terlalu singkat atau hasil scan gambar. Silakan tempel teks brief atau lengkapi aturan secara manual.'
    };
  }

  const brainKey = await getActiveKeyForRole(userId, 'brain');
  if (!brainKey) {
    return {
      rulebook: fallback,
      extractionMode: 'local_heuristic',
      note: 'Diekstrak otomatis secara lokal karena belum ada kunci AI (Otak Analisis) aktif. Silakan tinjau dan sunting jika perlu.'
    };
  }

  const systemPrompt =
    'Anda adalah Analis Brief Campaign Content Rewards. Ekstrak dokumen brief menjadi JSON murni yang mematuhi persis skema berikut: ' +
    '{ "campaignGoal": string, "targetPlatforms": ("tiktok"|"instagram_reels"|"youtube_shorts"|"youtube_long")[], ' +
    '"durationRules": { "minSec": number, "maxSec": number, "idealSec": number }, ' +
    '"mandatoryDos": string[], "strictDonts": string[], "requiredHashtags": string[], ' +
    '"requiredMentions": string[], "brandTone": string, ' +
    '"contentCategory": "general"|"music_live_performance"|"podcast_talking"|"gaming"|"product_ugc"|"cinema_trailer", ' +
    '"audioPolicy": "flexible"|"strict_keep_original"|"platform_sound_required", ' +
    '"visualSourceMode": "approved_footage_only"|"sound_only_free_visual", ' +
    '"aiVisualPolicy": "allowed"|"forbidden_no_ai" }. ' +
    'Gunakan Bahasa Indonesia ringkas untuk penjelasan dan hormati aturan audio asli, izin AI visual, sumber visual, serta durasi minimum persis sesuai brief.';

  try {
    const compactBrief = compactTextForTokenBudget(rawText, 7500);
    const aiResult = await generateStructuredJsonWithByok({
      key: brainKey,
      systemPrompt,
      userPrompt: `Teks Brief Campaign:\n\n${compactBrief}`,
      maxOutputTokens: 1200
    });
    const rawAi = aiResult.json as Record<string, unknown>;
    const merged = BriefRulebookSchema.parse({
      ...rawAi,
      // Pertahankan ekstraksi deterministik akurat untuk bank teks on-screen, tabel ER payout, dan kunci audio live
      contentCategory: rawAi.contentCategory ?? fallback.contentCategory,
      audioPolicy: fallback.audioPolicy === 'strict_keep_original' ? 'strict_keep_original' : (rawAi.audioPolicy ?? fallback.audioPolicy),
      visualSourceMode: hasStrictApprovedFootageRequirement(rawText)
        ? 'approved_footage_only'
        : fallback.visualSourceMode === 'sound_only_free_visual'
          ? 'sound_only_free_visual'
          : (rawAi.visualSourceMode ?? fallback.visualSourceMode),
      aiVisualPolicy:
        fallback.aiVisualPolicy === 'forbidden_no_ai'
          ? 'forbidden_no_ai'
          : (rawAi.aiVisualPolicy ?? fallback.aiVisualPolicy),
      onScreenTextRule: rawAi.onScreenTextRule ?? fallback.onScreenTextRule,
      payoutQualification: rawAi.payoutQualification ?? fallback.payoutQualification
    });
    return {
      rulebook: merged,
      extractionMode: 'ai',
      note: `Diekstrak otomatis oleh ${brainKey.provider.toUpperCase()} (${aiResult.usedModel}). Silakan verifikasi sebelum konfirmasi.`
    };
  } catch {
    return {
      rulebook: fallback,
      extractionMode: 'local_heuristic',
      note: 'Ekstraksi AI sementara tidak merespons; dialihkan ke ekstraktor lokal agar Anda tetap bisa meninjau dan menyunting aturan brief.'
    };
  }
}
