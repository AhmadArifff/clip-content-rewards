import { z } from 'zod';
import {
  CinemaColorGradeSchema,
  PlatformTargetSchema,
  SfxPackModeSchema,
  StrategyRecommendationResultSchema,
  TargetConfigSchema,
  type BriefRulebook,
  type CampaignLearningPlaybookData,
  type CinemaColorGrade,
  type EditAssemblyMode,
  type FramingMode,
  type PlatformTarget,
  type ServiceResult,
  type StrategyRecommendationInput,
  type StrategyRecommendationItem,
  type StrategyRecommendationResult,
  type TargetConfig,
  type TranscriptPayload
} from '@clip/shared';
import { prisma } from '../../config/prisma.js';
import { campaignRepository } from '../../repositories/campaign.repository.js';
import { getCampaignLearningPlaybook } from './campaign-memory.service.js';
import {
  compactTextForTokenBudget,
  generateStructuredJsonWithByok,
  getActiveKeyForRole
} from './llm-json.adapter.js';

interface RawMediaSummary {
  id: string;
  filename: string;
  durationSec: number;
  width: number;
  height: number;
  aspect: 'vertical_9_16' | 'horizontal_16_9' | 'square';
  hasAudio: boolean;
  hasEmbeddedSubtitle: boolean;
  wordCount: number;
  transcriptLanguage: string;
  transcriptSnippet: string;
}

interface SignalProfile {
  hasBrief: boolean;
  campaignTitle: string;
  briefGoal: string;
  rawBriefExcerpt: string;
  rulebook: BriefRulebook | null;
  primaryPlatform: PlatformTarget;
  detectedCountry: string;
  detectedLanguage: 'en' | 'id';
  detectedLanguageStyle: string;
  detectedAgeGroup: string;
  detectedGenderFocus: 'all' | 'male' | 'female';
  detectedPersonaNiche: string;
  nicheKind: 'beauty_lifestyle' | 'tech_gadget' | 'music_live' | 'general';
  strictLiveAudio: boolean;
  liveMusicLowercaseCaptionOff: boolean;
  rawVideos: RawMediaSummary[];
  dialogueVideoCount: number;
  visualOnlyVideoCount: number;
  embeddedSubVideoCount: number;
  dominantAspect: 'vertical_9_16' | 'horizontal_16_9' | 'mixed';
  optimalFraming: FramingMode;
  watermarkAssetId: string | null;
  hasPerformanceLogs: boolean;
  hasEarlyDropSignal: boolean;
  avgPastWatchTimeSec: number | null;
  avgPastViews: number | null;
  pastDropSec: number | null;
  playbook: CampaignLearningPlaybookData | null;
  seoKeywords: string[];
  requiredTagsText: string;
}

const VALID_COUNTRIES = new Set(['ID', 'US', 'UK', 'MY', 'SG', 'GLOBAL']);
const VALID_AGE_GROUPS = new Set(['13-17', '18-24', '25-34', '35-44', '45+']);
const VALID_EDITING_STYLES = new Set([
  'fast_cut_retention',
  'clean_talking_head',
  'cinematic_story',
  'podcast_highlight'
]);
const VALID_HOOK_TYPES = new Set([
  'curiosity_gap',
  'bold_claim',
  'pattern_interrupt',
  'pain_point',
  'myth_busting',
  'listicle_countdown'
]);
const VALID_CONTROVERSY = new Set(['safe_edu', 'bold_opinion', 'hot_take', 'controlled_debate']);
const VALID_KPI = new Set(['watch_time', 'comments', 'shares', 'clicks']);

const COUNTRY_LANGUAGE_STYLE: Record<string, string> = {
  ID: 'Bahasa Indonesia Santai',
  US: 'English (US Casual & Punchy)',
  UK: 'English (UK Conversational)',
  MY: 'Bahasa Melayu / English Casual',
  SG: 'English (International Clean)',
  GLOBAL: 'English (International Viral)'
};

const nullSafeStr = (maxLen: number) =>
  z.preprocess(
    (v) => {
      if (v === null || v === undefined) return '';
      if (typeof v === 'string') return v.replace(/\u2014/g, '-').trim().slice(0, maxLen);
      return '';
    },
    z.string().max(maxLen)
  );

const nullSafeAllowed = (allowed: Set<string>) =>
  z.preprocess((v) => {
    if (typeof v !== 'string') return undefined;
    const s = v.trim();
    return allowed.has(s) ? s : undefined;
  }, z.string().optional());

export const AiStrategyRefinementSchema = z.object({
  diagnosticSummary: nullSafeStr(400),
  items: z
    .array(
      z.object({
        id: nullSafeStr(80),
        strategyLabel: nullSafeStr(110),
        reasoning: nullSafeStr(400),
        hookIdea: nullSafeStr(190),
        personaNiche: nullSafeStr(110),
        emotionalTrigger: nullSafeStr(58),
        hookType: nullSafeAllowed(VALID_HOOK_TYPES),
        controversyLevel: nullSafeAllowed(VALID_CONTROVERSY),
        primaryKpi: nullSafeAllowed(VALID_KPI),
        editingStyle: nullSafeAllowed(VALID_EDITING_STYLES),
        colorGrade: z.preprocess(
          (v) => (typeof v === 'string' && CinemaColorGradeSchema.safeParse(v.trim()).success ? v.trim() : undefined),
          CinemaColorGradeSchema.optional()
        ),
        sfxPack: z.preprocess(
          (v) => (typeof v === 'string' && SfxPackModeSchema.safeParse(v.trim()).success ? v.trim() : undefined),
          SfxPackModeSchema.optional()
        ),
        scoreAdjust: z.preprocess((v) => {
          if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
          return Math.max(-5, Math.min(5, Math.round(v)));
        }, z.number().int().min(-5).max(5))
      })
    )
    .default([])
});

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function detectLanguageAndCountry(
  campaignTitle: string,
  briefText: string,
  rulebook: BriefRulebook | null,
  rawVideos: RawMediaSummary[],
  topPastCountry: string | null
): { country: string; lang: 'en' | 'id'; languageStyle: string } {
  const combined = `${campaignTitle} ${rulebook?.campaignGoal ?? ''} ${briefText.slice(0, 2000)}`.toLowerCase();
  const transcriptLangs = rawVideos
    .map((v) => v.transcriptLanguage.toLowerCase())
    .filter(Boolean);
  const transcriptSample = rawVideos.map((v) => v.transcriptSnippet.toLowerCase()).join(' ');

  const enSignals =
    (transcriptLangs.some((l) => l.includes('en')) ? 4 : 0) +
    (/\b(cpm\s*\$|\$\d|usd|love\s+island\s+usa|usa|united\s+states|holiday\s+gift|campaign\s+guidelines|read\s+this\s+first|foldable|smartphone)\b/i.test(
      combined
    )
      ? 4
      : 0) +
    ((`${combined} ${transcriptSample}`.match(/\b(the|this|that|with|from|your|every|follow|clip|video|gift)\b/gi) ?? [])
      .length >= 6
      ? 2
      : 0);

  const idSignals =
    (transcriptLangs.some((l) => l.includes('id') || l.includes('indones')) ? 4 : 0) +
    (/\b(rp\.?\s*\d|wib|indonesia|jakarta|shopee\s*indonesia|tokopedia|gratis\s+ongkir|diskon|wajib\s+tahu)\b/i.test(
      combined
    )
      ? 4
      : 0) +
    ((`${combined} ${transcriptSample}`.match(/\b(yang|untuk|dengan|dari|tidak|bisa|kamu|anda|produk)\b/gi) ?? [])
      .length >= 6
      ? 2
      : 0);

  if (enSignals > idSignals) {
    const hasUsSignal = /\b(usa|us|united\s+states|love\s+island\s+usa|cpm\s*\$|\$\d|usd|nyc|los\s+angeles)\b/i.test(
      combined
    );
    const hasUkSignal = /\b(uk|united\s+kingdom|london|gbp|£)\b/i.test(combined);
    let country = 'US';
    if (hasUkSignal && !hasUsSignal) country = 'UK';
    else if (/\b(singapore|sgt|sgd)\b/i.test(combined) && !hasUsSignal) country = 'SG';
    else if (hasUsSignal) country = 'US';
    else if (topPastCountry && VALID_COUNTRIES.has(topPastCountry.toUpperCase())) {
      country = topPastCountry.toUpperCase();
    } else if (/\b(global|worldwide|international)\b/i.test(combined)) {
      country = 'GLOBAL';
    }
    return {
      country,
      lang: 'en',
      languageStyle: COUNTRY_LANGUAGE_STYLE[country] ?? 'English (US Casual & Punchy)'
    };
  }

  if (/\b(malaysia|ringgit|myt)\b/i.test(combined)) {
    return { country: 'MY', lang: 'id', languageStyle: COUNTRY_LANGUAGE_STYLE.MY };
  }
  return { country: 'ID', lang: 'id', languageStyle: COUNTRY_LANGUAGE_STYLE.ID };
}

function detectNicheAndAudience(
  campaignTitle: string,
  briefText: string,
  rulebook: BriefRulebook | null,
  lang: 'en' | 'id'
): {
  nicheKind: SignalProfile['nicheKind'];
  ageGroup: string;
  genderFocus: 'all' | 'male' | 'female';
  personaNiche: string;
} {
  const hay = `${campaignTitle} ${rulebook?.campaignGoal ?? ''} ${briefText.slice(0, 1800)}`.toLowerCase();

  if (rulebook?.contentCategory === 'music_live_performance' || /\b(live\s+performance|concert|band|acoustic|choir|singing|lagu|konser)\b/i.test(hay)) {
    return {
      nicheKind: 'music_live',
      ageGroup: '18-24',
      genderFocus: 'all',
      personaNiche: lang === 'en' ? 'Live Music & Acoustic Fans' : 'Penikmat Musik & Konser Live'
    };
  }

  if (/\b(galaxy|foldable|z\s*fold|iphone|android|smartphone|laptop|gadget|tech|ai\s+phone|camera|chipset|gaming|pc|review\s+hp)\b/i.test(hay)) {
    return {
      nicheKind: 'tech_gadget',
      ageGroup: '25-34',
      genderFocus: 'all',
      personaNiche: lang === 'en' ? 'Tech Enthusiasts & Gadget Reviewers' : 'Penggemar Gadget & Teknologi'
    };
  }

  if (/\b(kitsch|hair\s*care|hair\s*gift|skincare|beauty|makeup|cosmetic|serum|love\s+island|holiday\s+gift|fashion|outfit|mom\s+and\s+sister)\b/i.test(hay)) {
    return {
      nicheKind: 'beauty_lifestyle',
      ageGroup: '18-24',
      genderFocus: 'female',
      personaNiche: lang === 'en' ? 'Beauty, Pop-Culture & Gift Shoppers' : 'Pecinta Beauty, Skincare & Gaya Hidup'
    };
  }

  return {
    nicheKind: 'general',
    ageGroup: '18-24',
    genderFocus: 'all',
    personaNiche: lang === 'en' ? 'Young Creators & Trend Watchers' : 'Kreator & Pekerja Muda'
  };
}

function extractSeoKeywords(
  campaignTitle: string,
  rulebook: BriefRulebook | null,
  briefText: string,
  rawVideos: RawMediaSummary[]
): string[] {
  const keywords: string[] = [];
  const pushUnique = (raw: string) => {
    const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned.length < 3 || cleaned.length > 42) return;
    if (!keywords.some((k) => k.toLowerCase() === cleaned.toLowerCase()) && keywords.length < 8) {
      keywords.push(cleaned);
    }
  };

  // Ambil nama brand/entitas dari judul campaign (hanya pisah " x " berspasi agar "Galaxy" tidak terpotong)
  campaignTitle
    .split(/(?:\s+[xX]\s+|\s*[|\-\/:]\s*)/)
    .map((s) => s.replace(/\b(campaign|clipping|brief|project)\b/gi, '').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 3)
    .forEach(pushUnique);

  for (const tag of rulebook?.requiredHashtags ?? []) {
    pushUnique(tag);
  }
  for (const mention of (rulebook?.requiredMentions ?? []).slice(0, 3)) {
    if (!/@creator/i.test(mention)) pushUnique(mention);
  }

  // Ambil frasa kapital penting dari brief (mis. "Love Island USA", "Galaxy Z Fold8", "Santa")
  const entitySource = `${rulebook?.campaignGoal ?? ''} ${briefText.slice(0, 1200)}`;
  const capsRegex = /\b([A-Z][a-zA-Z0-9]+(?:\s+[A-Z0-9][a-zA-Z0-9+]*){0,2})\b/g;
  const stopWords = new Set([
    'CLIPFARM', 'CAMPAIGN', 'BRIEF', 'READ', 'THIS', 'FIRST', 'THE', 'AND', 'FOR', 'WITH',
    'VIDEO', 'CLIPS', 'CPM', 'USD', 'GUIDELINES', 'RULES', 'EVERY', 'MUST', 'FOLLOW', 'BY',
    'MAX PER CLIP', 'MIN PAYOUT', 'PAYOUT', 'TOTAL BUDGET', 'SUBMISSION'
  ]);
  let m: RegExpExecArray | null;
  while ((m = capsRegex.exec(entitySource)) !== null && keywords.length < 8) {
    const phrase = m[1]
      .replace(/\b(CAMPAIGN|BRIEF|GUIDELINES|CLIPFARM)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!phrase || stopWords.has(phrase.toUpperCase())) continue;
    if (phrase.length >= 4) pushUnique(phrase);
  }

  // Fallback jika masih sedikit: ambil kata kunci menonjol dari nama file mentah
  for (const v of rawVideos) {
    if (keywords.length >= 6) break;
    const base = v.filename.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');
    const hit = base.match(/\b(Holiday|Fold8|Ultra|Lightness|Thinness|Santa|BTS|Live|Acoustic|Review)\b/i);
    if (hit?.[1]) pushUnique(hit[1]);
  }

  return keywords.slice(0, 8);
}

function buildSpecificHookIdea(
  archetypeId: string,
  signals: SignalProfile
): string {
  // Pisahkan kata kunci prosa murni dari hashtag/mention & hindari pengulangan substring (mis. "Samsung Galaxy" di dalam "Samsung Galaxy Foldable")
  const proseKeywords = signals.seoKeywords.filter((k) => !/^[#@]/.test(k));
  const kw1 = proseKeywords[0] ?? signals.campaignTitle;
  const remaining = proseKeywords
    .slice(1)
    .filter((k) => !kw1.toLowerCase().includes(k.toLowerCase()) && !k.toLowerCase().includes(kw1.toLowerCase()));
  const kw2 = remaining[0] ?? '';
  const kw3 = remaining[1] ?? '';
  const subject = kw2 && kw1.length + kw2.length <= 36 ? `${kw1} x ${kw2}` : kw1;
  const tagSuffix = signals.requiredTagsText ? ` (${signals.requiredTagsText})` : '';

  if (signals.strictLiveAudio) {
    return signals.detectedLanguage === 'en'
      ? `open straight on peak vocal/chorus of ${kw1} with minimal lowercase vibe line${tagSuffix}`
      : `buka langsung di puncak vokal/reff ${kw1} dengan teks minimal huruf kecil${tagSuffix}`;
  }

  if (signals.detectedLanguage === 'en') {
    switch (archetypeId) {
      case 'high_retention_interrupt':
        return `Open at peak face reaction (0.0s): "Wait until you see what ${subject} actually did..."${tagSuffix}`;
      case 'curiosity_ab_hook':
        return `Direct visual payoff first: "Why everyone is talking about ${subject}${kw3 ? ` (${kw3})` : ''} right now"${tagSuffix}`;
      case 'comment_magnet_debate':
        return `Bold question over strongest clip: "Be honest - is ${kw1}${kw2 ? ` + ${kw2}` : ''} actually worth the hype?"${tagSuffix}`;
      case 'emotional_story_share':
        return `Story climax teaser at 0:00: "The moment ${subject} surprised everyone on camera"${tagSuffix}`;
      case 'trending_sound_broll':
        return `Fast visual montage on beat (Mute 0% + Trending Audio): "POV: closer look at ${subject}"${tagSuffix}`;
      case 'myth_busting_contrast':
        return `Contrast hook: "Thought ${kw1} was just another promo until this moment happened"${tagSuffix}`;
      case 'clean_talking_head':
        return `Face-first punchline cut: start right on the sharpest spoken line about ${kw1}${tagSuffix}`;
      case 'listicle_rapid_proof':
        return `3-beat visual proof: "3 details about ${kw1} you miss if you scroll past 0:01"${tagSuffix}`;
      case 'series_cliffhanger':
        return `2-part story hook: "Part 1 of ${subject} - wait till you see the reaction next"${tagSuffix}`;
      default:
        return `Punchy opening frame with clear face/product shot of ${subject}${tagSuffix}`;
    }
  }

  switch (archetypeId) {
    case 'high_retention_interrupt':
      return `Buka langsung di ekspresi/aksi puncak (0:00): "Lihat momen ${subject} yang bikin orang berhenti scroll!"${tagSuffix}`;
    case 'curiosity_ab_hook':
      return `Uji 3 detik pertama dengan hasil nyata: "Ternyata ini alasan ${subject} lagi ramai dibahas"${tagSuffix}`;
    case 'comment_magnet_debate':
      return `Pancing komentar di detik awal: "Jujur, menurut kamu ${kw1} ini worth it atau cuma hype?"${tagSuffix}`;
    case 'emotional_story_share':
      return `Teaser klimaks cerita: "Reaksi jujur di balik ${subject} yang wajib ditonton sampai akhir"${tagSuffix}`;
    case 'trending_sound_broll':
      return `Montase visual cepat (Audio Mute 0% + Sound Viral TikTok): "Detail ${subject} dari dekat"${tagSuffix}`;
    case 'myth_busting_contrast':
      return `Bongkar ekspektasi: "Kira ${kw1} biasa saja, ternyata pas dicoba hasilnya begini"${tagSuffix}`;
    case 'clean_talking_head':
      return `Fokus pembicara tanpa intro lambat: langsung masuk ke kalimat paling tajam soal ${kw1}${tagSuffix}`;
    case 'listicle_rapid_proof':
      return `3 bukti cepat: "3 hal soal ${kw1} yang paling jarang disadari sebelum beli/coba"${tagSuffix}`;
    case 'series_cliffhanger':
      return `Seri 2 bagian: "Part 1 ${subject} - tunggu reaksi aslinya di kelanjutan klip"${tagSuffix}`;
    default:
      return `Buka frame 0:00 dengan subjek/produk ${subject} terlihat jelas tanpa punggung/intro kosong${tagSuffix}`;
  }
}

interface CandidateArchetype {
  id: string;
  strategyLabel: string;
  badgeTag: string;
  targetConfig: TargetConfig;
  reasoning: string;
  warnings: string[];
}

function enforceComplianceGuards(cfg: TargetConfig, signals: SignalProfile): TargetConfig {
  const next: TargetConfig = { ...cfg };

  if (signals.strictLiveAudio) {
    next.initialAudioMode = 'original_normalized';
    next.sfxPack = 'off';
    next.editAssemblyMode = 'single_source_clips';
    if (signals.liveMusicLowercaseCaptionOff) {
      next.captionStyle = 'off';
    }
  }
  if (next.initialAudioMode === 'mute_for_platform_sound') {
    next.sfxPack = 'off';
  }
  if (!VALID_COUNTRIES.has(next.countryCode)) next.countryCode = signals.detectedCountry;
  if (!VALID_AGE_GROUPS.has(next.ageGroup)) next.ageGroup = signals.detectedAgeGroup;
  if (!VALID_EDITING_STYLES.has(next.editingStyle)) next.editingStyle = 'fast_cut_retention';
  if (!VALID_HOOK_TYPES.has(next.hookType)) next.hookType = 'pattern_interrupt';
  if (!VALID_CONTROVERSY.has(next.controversyLevel)) next.controversyLevel = 'hot_take';

  return TargetConfigSchema.parse(next);
}

function buildArchetypePool(
  signals: SignalProfile,
  requestedCount: number,
  defaultBrandKitId: string | null,
  defaultPacingId: string | null
): CandidateArchetype[] {
  const hasMultiVideo = signals.rawVideos.length >= 2;
  const hasDialogue = signals.dialogueVideoCount > 0;
  const hasVisualBroll = signals.visualOnlyVideoCount > 0;
  const primaryAudio: TargetConfig['initialAudioMode'] = signals.strictLiveAudio
    ? 'original_normalized'
    : hasDialogue
      ? 'original_normalized'
      : 'mute_for_platform_sound';
  const primaryAssembly: EditAssemblyMode =
    hasMultiVideo && !signals.strictLiveAudio ? 'cinema_remix' : 'single_source_clips';
  const primaryColorGrade: CinemaColorGrade =
    signals.nicheKind === 'beauty_lifestyle'
      ? 'warm_holiday_film'
      : signals.nicheKind === 'tech_gadget'
        ? 'cinematic_teal_orange'
        : 'viral_high_contrast';
  const defaultCaption: TargetConfig['captionStyle'] = signals.liveMusicLowercaseCaptionOff
    ? 'off'
    : 'hormozi_bold';

  const makeBase = (overrides: Partial<TargetConfig>): TargetConfig =>
    enforceComplianceGuards(
      {
        platform: signals.primaryPlatform,
        countryCode: signals.detectedCountry,
        languageStyle: signals.detectedLanguageStyle,
        ageGroup: signals.detectedAgeGroup,
        genderFocus: signals.detectedGenderFocus,
        personaNiche: signals.detectedPersonaNiche,
        controversyLevel: 'hot_take',
        hookType: 'pattern_interrupt',
        emotionalTrigger:
          signals.detectedLanguage === 'en' ? 'Instant Curiosity & Surprise' : 'Rasa Penasaran & Kejutan Awal',
        primaryKpi: 'watch_time',
        editingStyle: 'fast_cut_retention',
        framingMode: signals.optimalFraming,
        captionStyle: defaultCaption,
        captionOverlapMode: 'auto_skip_embedded',
        initialAudioMode: primaryAudio,
        batchDiversityMode: 'distinct_moments',
        clipEndingMode: 'complete_story',
        editAssemblyMode: primaryAssembly,
        colorGrade: primaryColorGrade,
        enableCinemaTransitions: !signals.strictLiveAudio,
        sfxPack: signals.strictLiveAudio || primaryAudio === 'mute_for_platform_sound' ? 'off' : 'minimal_pro',
        batchCount: requestedCount,
        referencePacingId: defaultPacingId,
        brandKitId: defaultBrandKitId,
        supportingAssets: {
          watermarkAssetId: signals.watermarkAssetId,
          outroAssetId: null
        },
        ...overrides
      },
      signals
    );

  const pool: CandidateArchetype[] = [
    {
      id: 'high_retention_interrupt',
      strategyLabel: signals.strictLiveAudio
        ? 'Peak Audio Live Opener (100% Audio Asli)'
        : 'Pattern-Interrupt High Retention (Anti-Drop 0:01)',
      badgeTag: 'Anti-Drop 0:01',
      targetConfig: makeBase({
        hookType: 'pattern_interrupt',
        editingStyle: 'fast_cut_retention',
        controversyLevel: 'hot_take',
        primaryKpi: 'watch_time',
        colorGrade: 'viral_high_contrast',
        sfxPack: signals.strictLiveAudio || primaryAudio === 'mute_for_platform_sound' ? 'off' : 'minimal_pro'
      }),
      reasoning: signals.strictLiveAudio
        ? `Mengunci audio live 100% tanpa SFX/speed-ramp sesuai aturan payout brief, membuka langsung di puncak energi audio pada rasio ${signals.dominantAspect === 'vertical_9_16' ? '9:16 penuh' : 'framing adaptif'}.`
        : `Dirancang khusus menghentikan swipe di detik 0:01 lewat potongan visual cepat (${primaryAssembly === 'cinema_remix' ? `remix ${signals.rawVideos.length} video mentah` : 'klip fokus'}), suara ${primaryAudio === 'original_normalized' ? 'dialog jernih 100% (-14 LUFS)' : 'siap sound viral'} & kontras tajam.`,
      warnings: []
    },
    {
      id: 'curiosity_ab_hook',
      strategyLabel: 'A/B Test Hook Curiosity Gap (Uji 3 Detik Awal)',
      badgeTag: 'A/B Uji Hook',
      targetConfig: makeBase({
        hookType: 'curiosity_gap',
        batchDiversityMode: 'ab_hook_test',
        controversyLevel: 'bold_opinion',
        primaryKpi: 'watch_time',
        editingStyle: 'fast_cut_retention',
        colorGrade: primaryColorGrade,
        sfxPack: signals.strictLiveAudio || primaryAudio === 'mute_for_platform_sound' ? 'off' : 'energetic_shorts'
      }),
      reasoning: `Menguji sudut hook berbeda pada momen inti terkuat agar cepat ketahuan kalimat pembuka mana yang mendorong 3s Hold Rate & Full-Watch tertinggi untuk pasar ${signals.detectedCountry}.`,
      warnings: []
    },
    {
      id: 'comment_magnet_debate',
      strategyLabel: 'Comment-Magnet Opini Tegas (Boost Interaksi FYP)',
      badgeTag: 'Pancing Komentar',
      targetConfig: makeBase({
        hookType: 'bold_claim',
        controversyLevel: 'controlled_debate',
        primaryKpi: 'comments',
        editingStyle: hasDialogue ? 'podcast_highlight' : 'fast_cut_retention',
        ageGroup: signals.detectedAgeGroup === '18-24' ? '25-34' : '18-24',
        emotionalTrigger: signals.detectedLanguage === 'en' ? 'Debate & Relatable Take' : 'Opini Relatable & Diskusi',
        sfxPack: signals.strictLiveAudio || primaryAudio === 'mute_for_platform_sound' ? 'off' : 'minimal_pro'
      }),
      reasoning: `Mengatasi gejala 0 komentar pada batch dingin dengan pembukaan opini tegas yang aman aturan brand (policy-safe) agar memicu diskusi dan memperpanjang distribusi FYP.`,
      warnings: []
    },
    {
      id: 'emotional_story_share',
      strategyLabel: 'Storytelling Klimaks & Shareable Cut (Save/Share)',
      badgeTag: 'Share & Save',
      targetConfig: makeBase({
        hookType: 'pain_point',
        controversyLevel: 'safe_edu',
        primaryKpi: 'shares',
        editingStyle: 'cinematic_story',
        colorGrade: 'warm_holiday_film',
        captionStyle: signals.liveMusicLowercaseCaptionOff ? 'off' : 'clean_minimal',
        emotionalTrigger: signals.detectedLanguage === 'en' ? 'Warmth & Unexpected Payoff' : 'Cerita Emosional & Klimaks',
        sfxPack: signals.strictLiveAudio || primaryAudio === 'mute_for_platform_sound' ? 'off' : 'cinematic_build'
      }),
      reasoning: `Menjaga alur cerita utuh sampai akhir kalimat (complete_story) dengan pewarnaan hangat & transisi halus untuk mendongkrak sinyal Share dan Save.`,
      warnings: []
    },
    {
      id: 'trending_sound_broll',
      strategyLabel: 'Visual Montase Cepat (Mute 0% + Sound Viral TikTok)',
      badgeTag: 'Full Trend Sound',
      targetConfig: makeBase({
        hookType: 'pattern_interrupt',
        initialAudioMode: signals.strictLiveAudio ? 'original_normalized' : 'mute_for_platform_sound',
        sfxPack: 'off',
        primaryKpi: 'shares',
        editingStyle: 'fast_cut_retention',
        captionStyle: signals.liveMusicLowercaseCaptionOff ? 'off' : 'clean_minimal',
        colorGrade: 'viral_high_contrast'
      }),
      reasoning: hasVisualBroll
        ? `Memanfaatkan ${signals.visualOnlyVideoCount} video B-roll/visual tanpa dialog dengan trek hening valid 0% agar saat upload Anda tinggal menempelkan Trending Sound TikTok/Reels terpanas.`
        : `Alternatif uji coba tanpa suara asli (Mute 0% + SFX mati) khusus jika Anda ingin mengandalkan audio viral TikTok untuk mendongkrak reach.`,
      warnings: signals.strictLiveAudio
        ? ['Dikonversi otomatis ke Original 100% karena brief mengunci audio live asli.']
        : hasDialogue && !hasVisualBroll
          ? ['Video mentah Anda memiliki dialog kuat; gunakan opsi ini hanya jika memang ingin mengganti 100% audio dengan lagu viral di aplikasi.']
          : []
    },
    {
      id: 'myth_busting_contrast',
      strategyLabel: 'Myth-Busting & Contrast Reveal (Pecah Ekspektasi)',
      badgeTag: 'Kontras Visual',
      targetConfig: makeBase({
        hookType: 'myth_busting',
        controversyLevel: 'hot_take',
        primaryKpi: 'comments',
        editingStyle: 'fast_cut_retention',
        colorGrade: 'cinematic_teal_orange',
        sfxPack: signals.strictLiveAudio || primaryAudio === 'mute_for_platform_sound' ? 'off' : 'energetic_shorts'
      }),
      reasoning: `Membuka dengan kontras ekspektasi vs realita untuk menahan penonton yang biasanya langsung swipe pada konten promosi standar.`,
      warnings: []
    },
    {
      id: 'clean_talking_head',
      strategyLabel: 'Clean Talking-Head Fokus Ekspresi (Single Cut)',
      badgeTag: 'Fokus Wajah',
      targetConfig: makeBase({
        hookType: 'bold_claim',
        editingStyle: 'clean_talking_head',
        editAssemblyMode: 'single_source_clips',
        enableCinemaTransitions: false,
        colorGrade: 'natural',
        controversyLevel: 'bold_opinion',
        primaryKpi: 'watch_time',
        sfxPack: 'off'
      }),
      reasoning: `Menghilangkan transisi berlebihan agar terasa organik seperti konten kreator asli (UGC native feel), cocok bila video utama berbicara langsung ke kamera.`,
      warnings: []
    },
    {
      id: 'listicle_rapid_proof',
      strategyLabel: 'Listicle 3 Poin Cepat (Struktur Padat)',
      badgeTag: '3 Poin Cepat',
      targetConfig: makeBase({
        hookType: 'listicle_countdown',
        editingStyle: 'fast_cut_retention',
        controversyLevel: 'safe_edu',
        primaryKpi: 'shares',
        captionStyle: signals.liveMusicLowercaseCaptionOff ? 'off' : 'hormozi_bold'
      }),
      reasoning: `Memberi ekspektasi visual yang jelas sejak detik pertama ("3 detail...") agar penonton bertahan menunggu poin terakhir.`,
      warnings: []
    },
    {
      id: 'series_cliffhanger',
      strategyLabel: 'Seri Bersambung Part 1 -> Part 2 (Kejar Follow)',
      badgeTag: 'Seri Part 1-2',
      targetConfig: makeBase({
        hookType: 'curiosity_gap',
        clipEndingMode: 'part_series',
        controversyLevel: 'bold_opinion',
        primaryKpi: 'watch_time',
        editingStyle: 'cinematic_story'
      }),
      reasoning: `Memecah video panjang menjadi alur bersambung dengan durasi per klip lebih ringkas agar persentase Watched Full Video naik tajam.`,
      warnings: []
    },
    {
      id: 'ducking_hybrid_bed',
      strategyLabel: 'Hybrid Ducking 20% (Vokal Samar + Musik Platform)',
      badgeTag: 'Hybrid Audio',
      targetConfig: makeBase({
        hookType: 'curiosity_gap',
        initialAudioMode: signals.strictLiveAudio ? 'original_normalized' : 'ducking_20',
        sfxPack: 'off',
        primaryKpi: 'shares',
        editingStyle: 'cinematic_story',
        colorGrade: 'moody_cinema'
      }),
      reasoning: `Menurunkan suara asli ke 20% sebagai latar halus bila Anda berencana menambahkan musik tren di TikTok sambil tetap mempertahankan sedikit atmosfer suara asli.`,
      warnings: hasDialogue && !signals.strictLiveAudio
        ? ['Hati-hati: jangan upload mode Ducking 20% tanpa menambah sound di TikTok, karena dialog akan terdengar terlalu pelan di detik 0:01.']
        : []
    }
  ];

  return pool;
}

function scoreCandidate(
  candidate: CandidateArchetype,
  signals: SignalProfile
): {
  scoreTotal: number;
  scoreBreakdown: StrategyRecommendationItem['scoreBreakdown'];
  extraWarnings: string[];
} {
  const cfg = candidate.targetConfig;
  const extraWarnings: string[] = [];

  // 1. Kecocokan Brief (0..30)
  let briefFit = signals.hasBrief ? 22 : 16;
  if (signals.rulebook?.targetPlatforms?.includes(cfg.platform)) briefFit += 4;
  if (cfg.countryCode === signals.detectedCountry) briefFit += 3;
  if (signals.strictLiveAudio) {
    briefFit = cfg.initialAudioMode === 'original_normalized' && cfg.sfxPack === 'off' ? 30 : 12;
  } else if (cfg.controversyLevel === 'safe_edu' || cfg.controversyLevel === 'bold_opinion' || cfg.controversyLevel === 'hot_take') {
    briefFit += 1;
  }
  briefFit = Math.max(0, Math.min(30, briefFit));

  // 2. Kecocokan Fisik & Isi Video Mentah (0..30)
  let mediaFit = 18;
  if (cfg.framingMode === signals.optimalFraming) mediaFit += 5;
  if (signals.rawVideos.length >= 2 && !signals.strictLiveAudio) {
    if (cfg.editAssemblyMode === 'cinema_remix') mediaFit += 4;
    else if (signals.dialogueVideoCount >= 1 && signals.visualOnlyVideoCount >= 1) mediaFit -= 1;
  } else if (signals.rawVideos.length === 1 && cfg.editAssemblyMode === 'single_source_clips') {
    mediaFit += 3;
  }

  if (signals.dialogueVideoCount > 0) {
    if (cfg.initialAudioMode === 'original_normalized') mediaFit += 3;
    else if (cfg.initialAudioMode === 'ducking_20') mediaFit -= 4;
    else if (cfg.initialAudioMode === 'mute_for_platform_sound') {
      mediaFit += signals.visualOnlyVideoCount > 0 ? 0 : -4;
    }
  } else if (signals.visualOnlyVideoCount > 0) {
    if (cfg.initialAudioMode === 'mute_for_platform_sound') mediaFit += 4;
    else if (cfg.initialAudioMode === 'original_normalized') mediaFit += 1;
  }
  mediaFit = Math.max(0, Math.min(30, mediaFit));

  // 3. Potensi Retensi 0-3 Detik & Audio/SFX (0..25)
  let retentionAudioFit = 13;
  if (cfg.hookType === 'pattern_interrupt') retentionAudioFit += 5;
  else if (cfg.hookType === 'curiosity_gap') retentionAudioFit += 4;
  else if (cfg.hookType === 'bold_claim' || cfg.hookType === 'pain_point') retentionAudioFit += 3;
  else retentionAudioFit += 2;

  if (cfg.editingStyle === 'fast_cut_retention') retentionAudioFit += 3;
  else if (cfg.editingStyle === 'podcast_highlight' || cfg.editingStyle === 'cinematic_story') retentionAudioFit += 2;
  else retentionAudioFit += 1;

  if (!signals.strictLiveAudio && cfg.initialAudioMode === 'original_normalized') {
    if (cfg.sfxPack === 'minimal_pro') retentionAudioFit += 3;
    else if (cfg.sfxPack === 'energetic_shorts' || cfg.sfxPack === 'cinematic_build') retentionAudioFit += 2;
  } else if (cfg.initialAudioMode === 'ducking_20') {
    retentionAudioFit -= 4;
  } else if (signals.strictLiveAudio && cfg.initialAudioMode === 'original_normalized') {
    retentionAudioFit += 3;
  }
  // Penalti ringan pada mode Part Series jika durasi rata-rata video pendek (< 45s) agar tidak menggeser strategi utama
  if (cfg.clipEndingMode === 'part_series' && signals.rawVideos.every((v) => v.durationSec < 75)) {
    retentionAudioFit -= 2;
  }
  retentionAudioFit = Math.max(0, Math.min(25, retentionAudioFit));

  // 4. Sinyal Memori Campaign & Autopsi Performa (0..15)
  let performanceMemoryFit = signals.hasPerformanceLogs ? 10 : 8;
  if (signals.hasEarlyDropSignal) {
    if (cfg.hookType === 'pattern_interrupt') performanceMemoryFit += 4;
    else if (cfg.hookType === 'curiosity_gap' || cfg.hookType === 'bold_claim') performanceMemoryFit += 3;
    if (cfg.editingStyle === 'fast_cut_retention') performanceMemoryFit += 1;
    if (cfg.initialAudioMode === 'ducking_20') {
      performanceMemoryFit -= 5;
      extraWarnings.push(
        'Upload sebelumnya terdeteksi drop cepat di awal; hindari Ducking 20% tanpa musik keras agar detik 0:01 langsung mengunci perhatian.'
      );
    }
    if (cfg.editingStyle === 'clean_talking_head') {
      performanceMemoryFit -= 2;
    }
  } else if (signals.playbook && signals.playbook.totalSamples >= 3) {
    const killerText = signals.playbook.retentionKillers.map((k) => k.pattern.toLowerCase()).join(' ');
    const winText = signals.playbook.winningHooks.map((w) => w.pattern.toLowerCase()).join(' ');
    if (winText.includes(cfg.hookType.replace('_', ' ')) || winText.includes(cfg.primaryKpi)) {
      performanceMemoryFit += 3;
    }
    if (killerText.includes('ducking') && cfg.initialAudioMode === 'ducking_20') {
      performanceMemoryFit -= 4;
    }
  } else {
    // Diferensiasi sehat antar 4 pilar utama (Retention -> A/B Hook -> Comment Debate -> Story Share / B-Roll) saat belum ada log performa
    if (candidate.id === 'high_retention_interrupt') performanceMemoryFit += 3;
    else if (candidate.id === 'curiosity_ab_hook') performanceMemoryFit += 2;
    else if (candidate.id === 'comment_magnet_debate' || candidate.id === 'emotional_story_share') {
      performanceMemoryFit += 2;
    } else if (candidate.id === 'trending_sound_broll' && signals.visualOnlyVideoCount >= 2) {
      performanceMemoryFit += 2;
    }
  }
  performanceMemoryFit = Math.max(0, Math.min(15, performanceMemoryFit));

  const scoreTotal = Math.max(0, Math.min(100, briefFit + mediaFit + retentionAudioFit + performanceMemoryFit));
  return {
    scoreTotal,
    scoreBreakdown: {
      briefFit,
      mediaFit,
      retentionAudioFit,
      performanceMemoryFit
    },
    extraWarnings
  };
}

export const targetStrategyRecommenderService = {
  async recommendStrategiesForCampaign(
    userId: string,
    campaignId: string,
    input: StrategyRecommendationInput
  ): Promise<ServiceResult<StrategyRecommendationResult>> {
    const campaign = await campaignRepository.findDetailForUser(campaignId, userId);
    if (!campaign) {
      return {
        ok: false,
        code: 'CAMPAIGN_NOT_FOUND',
        message: 'Campaign tidak ditemukan.',
        statusCode: 404
      };
    }

    const rawAssets = campaign.mediaAssets.filter((m) => m.assetType === 'raw_video');
    if (rawAssets.length === 0) {
      return {
        ok: false,
        code: 'RAW_VIDEO_REQUIRED',
        message: 'Unggah minimal 1 video mentah terlebih dahulu agar sistem bisa menganalisis strategi settingan viral.',
        statusCode: 400
      };
    }

    const [perfLogs, playbook, brandKits, pacingProfiles] = await Promise.all([
      prisma.clipPerformanceLog.findMany({
        where: { campaignId },
        orderBy: { createdAt: 'desc' },
        take: 12
      }),
      getCampaignLearningPlaybook(campaignId).catch(() => null),
      prisma.brandAssetKit.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 3
      }),
      prisma.referencePacingProfile.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 3
      })
    ]);

    const rulebook = safeParseJson<BriefRulebook | null>(campaign.brief?.parsedRulebookJson, null);
    const briefRawText = campaign.brief?.rawText ?? '';

    const rawVideos: RawMediaSummary[] = rawAssets.map((m) => {
      const w = m.width ?? 1080;
      const h = m.height ?? 1920;
      const aspect: RawMediaSummary['aspect'] =
        h > w * 1.15 ? 'vertical_9_16' : w > h * 1.15 ? 'horizontal_16_9' : 'square';
      const transcript = safeParseJson<TranscriptPayload | null>(m.transcriptJson, null);
      const audioDiag = safeParseJson<{ hasEmbeddedSubtitle?: boolean } | null>(m.audioDiagnosticJson, null);
      const validWords = (transcript?.words ?? []).filter((wd) => /[a-zA-Z0-9]{2,}/.test(wd.word));
      return {
        id: m.id,
        filename: m.originalFilename,
        durationSec: Math.round((m.durationSec ?? 30) * 10) / 10,
        width: w,
        height: h,
        aspect,
        hasAudio: m.hasAudio,
        hasEmbeddedSubtitle: Boolean(audioDiag?.hasEmbeddedSubtitle),
        wordCount: validWords.length,
        transcriptLanguage: transcript?.language ?? '',
        transcriptSnippet: (transcript?.fullText ?? '').replace(/\s+/g, ' ').trim().slice(0, 260)
      };
    });

    const verticalCount = rawVideos.filter((v) => v.aspect === 'vertical_9_16').length;
    const horizontalCount = rawVideos.filter((v) => v.aspect === 'horizontal_16_9').length;
    const dominantAspect: SignalProfile['dominantAspect'] =
      verticalCount === rawVideos.length
        ? 'vertical_9_16'
        : horizontalCount === rawVideos.length
          ? 'horizontal_16_9'
          : 'mixed';

    const dialogueVideoCount = rawVideos.filter((v) => v.wordCount >= 10).length;
    const visualOnlyVideoCount = rawVideos.length - dialogueVideoCount;
    const embeddedSubVideoCount = rawVideos.filter((v) => v.hasEmbeddedSubtitle).length;

    const optimalFraming: FramingMode =
      dominantAspect === 'vertical_9_16'
        ? 'center_crop'
        : dialogueVideoCount > 0
          ? 'auto_face_track'
          : 'fit_blur_bg';

    const topPastCountry = perfLogs.find((p) => p.topCountryCode)?.topCountryCode ?? null;
    const { country: detectedCountry, lang: detectedLanguage, languageStyle: detectedLanguageStyle } =
      detectLanguageAndCountry(campaign.title, briefRawText, rulebook, rawVideos, topPastCountry);

    const { nicheKind, ageGroup: detectedAgeGroup, genderFocus: detectedGenderFocus, personaNiche: detectedPersonaNiche } =
      detectNicheAndAudience(campaign.title, briefRawText, rulebook, detectedLanguage);

    const primaryPlatform: PlatformTarget =
      rulebook?.targetPlatforms?.find((p) => PlatformTargetSchema.safeParse(p).success) ??
      input.currentPlatform ??
      'tiktok';

    const strictLiveAudio = rulebook?.audioPolicy === 'strict_keep_original';
    const liveMusicLowercaseCaptionOff =
      rulebook?.contentCategory === 'music_live_performance' && Boolean(rulebook?.onScreenTextRule?.required);

    const watchTimes = perfLogs
      .map((p) => p.avgViewDurationSec)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    const avgPastWatchTimeSec =
      watchTimes.length > 0
        ? Math.round((watchTimes.reduce((a, b) => a + b, 0) / watchTimes.length) * 100) / 100
        : null;
    const avgPastViews =
      perfLogs.length > 0
        ? Math.round(perfLogs.reduce((a, b) => a + b.views, 0) / perfLogs.length)
        : null;
    const dropSecs = perfLogs
      .map((p) => p.retentionDropSec)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    const pastDropSec = dropSecs.length > 0 ? Math.min(...dropSecs) : null;

    const hasEarlyDropSignal = perfLogs.some(
      (p) =>
        (typeof p.retentionDropSec === 'number' && p.retentionDropSec <= 3) ||
        (typeof p.avgViewDurationSec === 'number' && p.avgViewDurationSec > 0 && p.avgViewDurationSec < 4) ||
        (typeof p.stayedToWatchPct === 'number' && p.stayedToWatchPct < 45)
    );

    const watermarks = campaign.mediaAssets.filter((m) => m.assetType === 'watermark');
    const seoKeywords = extractSeoKeywords(campaign.title, rulebook, briefRawText, rawVideos);
    const requiredTagsText = [
      ...(rulebook?.requiredHashtags ?? []).slice(0, 2),
      ...(rulebook?.requiredMentions ?? []).filter((m) => !/@creator/i.test(m)).slice(0, 2)
    ].join(' ');

    const signals: SignalProfile = {
      hasBrief: Boolean(campaign.brief),
      campaignTitle: campaign.title,
      briefGoal: rulebook?.campaignGoal ?? '',
      rawBriefExcerpt: briefRawText.slice(0, 900),
      rulebook,
      primaryPlatform,
      detectedCountry,
      detectedLanguage,
      detectedLanguageStyle,
      detectedAgeGroup,
      detectedGenderFocus,
      detectedPersonaNiche,
      nicheKind,
      strictLiveAudio,
      liveMusicLowercaseCaptionOff,
      rawVideos,
      dialogueVideoCount,
      visualOnlyVideoCount,
      embeddedSubVideoCount,
      dominantAspect,
      optimalFraming,
      watermarkAssetId: watermarks[0]?.id ?? null,
      hasPerformanceLogs: perfLogs.length > 0,
      hasEarlyDropSignal,
      avgPastWatchTimeSec,
      avgPastViews,
      pastDropSec,
      playbook,
      seoKeywords,
      requiredTagsText
    };

    const requestedCount = Math.max(1, Math.min(10, input.requestedCount ?? 4));
    const pool = buildArchetypePool(
      signals,
      requestedCount,
      brandKits[0]?.id ?? null,
      null
    );

    const scored = pool.map((cand) => {
      const s = scoreCandidate(cand, signals);
      return {
        cand,
        scoreTotal: s.scoreTotal,
        scoreBreakdown: s.scoreBreakdown,
        warnings: [...cand.warnings, ...s.extraWarnings].slice(0, 4)
      };
    });

    scored.sort((a, b) => b.scoreTotal - a.scoreTotal);
    const selected = scored.slice(0, requestedCount);

    let recommendations: StrategyRecommendationItem[] = selected.map((entry, idx) => ({
      id: entry.cand.id,
      rank: idx + 1,
      strategyLabel: entry.cand.strategyLabel,
      badgeTag: entry.cand.badgeTag,
      scoreTotal: entry.scoreTotal,
      scoreBreakdown: entry.scoreBreakdown,
      reasoning: entry.cand.reasoning,
      hookIdea: buildSpecificHookIdea(entry.cand.id, signals),
      warnings: entry.warnings,
      targetConfig: entry.cand.targetConfig
    }));

    const globalWarnings: string[] = [];
    if (!signals.hasBrief) {
      globalWarnings.push(
        'Brief campaign belum dianalisis; rekomendasi sementara berbasis fisik FFprobe & transkrip video mentah.'
      );
    }
    if (dialogueVideoCount === 0 && rawVideos.every((v) => v.hasAudio && v.wordCount === 0)) {
      globalWarnings.push(
        'Belum ada transkrip kata terdeteksi pada video mentah (mungkin murni musik/B-roll atau belum di-transkrip). Jalankan Transkrip jika video punya ucapan.'
      );
    }
    if (hasEarlyDropSignal) {
      globalWarnings.push(
        `Terdeteksi sinyal drop awal pada riwayat upload (rata-rata tonton ${avgPastWatchTimeSec ?? '<4'}s${pastDropSec !== null ? `, drop di 0:0${Math.round(pastDropSec)}` : ''}); prioritas dinaikkan ke Pattern-Interrupt Hook + Audio jernih.`
      );
    }
    if (strictLiveAudio) {
      globalWarnings.push(
        'Aturan Brief Musik Live Aktif: seluruh rekomendasi otomatis mengunci Audio Asli 100% dan SFX Mati agar aman syarat payout.'
      );
    }
    if (pacingProfiles.length > 0) {
      globalWarnings.push(
        `Tersedia ${pacingProfiles.length} profil Kloning Ritme tersimpan; Anda dapat memasangkannya opsional di dropdown Kloning Ritme setelah menerapkan strategi.`
      );
    }

    let diagnosticSummary =
      `Ditemukan ${rawVideos.length} video mentah (${dominantAspect === 'vertical_9_16' ? 'semua sudah 9:16 vertikal -> disarankan Center Crop tajam' : dominantAspect === 'horizontal_16_9' ? 'horizontal 16:9 -> disarankan Smart Auto-Track/Fit-Blur' : 'campuran 9:16 & 16:9'}), ` +
      `${dialogueVideoCount} video berdialog & ${visualOnlyVideoCount} B-roll visual, bahasa terdeteksi ${detectedLanguage === 'en' ? `Inggris (${detectedCountry})` : `Indonesia (${detectedCountry})`}. ` +
      `Disiapkan ${recommendations.length} strategi settingan siap pilih berurutan dari skor prediksi viral tertinggi.`;

    let analysisMode: 'local_deterministic' | 'ai_byok' = 'local_deterministic';
    let aiFallbackNote: string | null = null;

    if (input.useAi) {
      const activeKey = await getActiveKeyForRole(userId, 'brain');
      if (!activeKey) {
        aiFallbackNote =
          'Kunci AI BYOK belum aktif; analisis & scoring tetap diselesaikan 100% akurat memakai mesin lokal ($0).';
      } else {
        const compactBrief = compactTextForTokenBudget(
          `${campaign.title}\n${rulebook?.campaignGoal ?? ''}\n${briefRawText}`,
          1100
        );
        const mediaLines = rawVideos
          .slice(0, 6)
          .map(
            (v, i) =>
              `#${i + 1} ${v.filename} | ${v.durationSec}s | ${v.width}x${v.height} (${v.aspect}) | words:${v.wordCount} | lang:${v.transcriptLanguage || 'none'} | snippet:"${v.transcriptSnippet.slice(0, 140)}"`
          )
          .join('\n');

        const baselineSummaries = recommendations.map((r) => ({
          id: r.id,
          strategyLabel: r.strategyLabel,
          scoreTotal: r.scoreTotal,
          hookType: r.targetConfig.hookType,
          controversyLevel: r.targetConfig.controversyLevel,
          primaryKpi: r.targetConfig.primaryKpi,
          editingStyle: r.targetConfig.editingStyle,
          audioMode: r.targetConfig.initialAudioMode,
          sfxPack: r.targetConfig.sfxPack,
          colorGrade: r.targetConfig.colorGrade
        }));

        try {
          const aiRes = await generateStructuredJsonWithByok({
            key: activeKey,
            systemPrompt:
              'Kamu adalah Senior Viral Short-Form Strategist (TikTok, Instagram Reels, YouTube Shorts). Tugasmu mempertajam strategi settingan Matriks Target Audiens agar anti-drop di detik 0:01 dan sesuai brief + fisik video mentah. Keluarkan JSON ketat tanpa em-dash, gunakan bahasa Indonesia untuk reasoning/label, dan tulis hookIdea dalam bahasa target audiens (Inggris jika target US/UK/GLOBAL, Indonesia jika ID) dengan menyebut entitas nyata dari brief/transkrip (dilarang hook klise generik).',
            userPrompt: JSON.stringify({
              campaignTitle: campaign.title,
              detectedTarget: {
                country: detectedCountry,
                language: detectedLanguage,
                ageGroup: detectedAgeGroup,
                strictLiveAudio,
                hasEarlyDropSignal,
                avgPastWatchTimeSec,
                seoKeywords
              },
              briefSummary: compactBrief,
              rawVideos: mediaLines,
              baselineStrategies: baselineSummaries,
              instruction:
                'Kembalikan JSON: { diagnosticSummary (1-2 kalimat bahasa Indonesia tajam), items: [{ id (harus persis sama dengan baselineStrategies[].id), strategyLabel, reasoning (spesifik ke video & brief ini), hookIdea (kalimat hook pembuka 0-3s spesifik SEO dalam bahasa target), personaNiche, emotionalTrigger, hookType (opsional), controversyLevel (opsional), primaryKpi (opsional), editingStyle (opsional), colorGrade (opsional), sfxPack (opsional), scoreAdjust (-5..+5) }] }.'
            }),
            maxOutputTokens: 1800
          });

          const parsedAi = AiStrategyRefinementSchema.safeParse(aiRes.json);
          if (parsedAi.success && parsedAi.data.items.length > 0) {
            if (parsedAi.data.diagnosticSummary.length >= 12) {
              diagnosticSummary = parsedAi.data.diagnosticSummary;
            }
            const byId = new Map(parsedAi.data.items.map((it) => [it.id, it]));
            recommendations = recommendations
              .map((rec) => {
                const aiItem = byId.get(rec.id);
                if (!aiItem) return rec;
                const tunedConfig = enforceComplianceGuards(
                  {
                    ...rec.targetConfig,
                    personaNiche: aiItem.personaNiche.length >= 3 ? aiItem.personaNiche : rec.targetConfig.personaNiche,
                    emotionalTrigger:
                      aiItem.emotionalTrigger.length >= 3 ? aiItem.emotionalTrigger : rec.targetConfig.emotionalTrigger,
                    hookType: aiItem.hookType ?? rec.targetConfig.hookType,
                    controversyLevel:
                      (aiItem.controversyLevel as TargetConfig['controversyLevel'] | undefined) ??
                      rec.targetConfig.controversyLevel,
                    primaryKpi:
                      (aiItem.primaryKpi as TargetConfig['primaryKpi'] | undefined) ?? rec.targetConfig.primaryKpi,
                    editingStyle: aiItem.editingStyle ?? rec.targetConfig.editingStyle,
                    colorGrade: aiItem.colorGrade ?? rec.targetConfig.colorGrade,
                    sfxPack: aiItem.sfxPack ?? rec.targetConfig.sfxPack
                  },
                  signals
                );

                const adjustedTotal = Math.max(0, Math.min(100, rec.scoreTotal + aiItem.scoreAdjust));
                return {
                  ...rec,
                  strategyLabel: aiItem.strategyLabel.length >= 4 ? aiItem.strategyLabel : rec.strategyLabel,
                  reasoning: aiItem.reasoning.length >= 12 ? aiItem.reasoning : rec.reasoning,
                  hookIdea: aiItem.hookIdea.length >= 6 ? aiItem.hookIdea : rec.hookIdea,
                  scoreTotal: adjustedTotal,
                  targetConfig: tunedConfig
                };
              })
              .sort((a, b) => b.scoreTotal - a.scoreTotal)
              .map((rec, idx) => ({ ...rec, rank: idx + 1 }));

            analysisMode = 'ai_byok';
          } else {
            aiFallbackNote =
              'Respons AI tidak sesuai format strategi; tetap menggunakan hasil analisis & scoring lokal ($0) yang tervalidasi.';
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          const isQuota = /429|quota|limit|503/i.test(msg);
          aiFallbackNote = isQuota
            ? 'Kuota/rate-limit AI BYOK sedang penuh sementara; rekomendasi tetap dihitung akurat oleh mesin lokal ($0).'
            : 'Koneksi AI BYOK terputus/timeout; rekomendasi tetap dihitung akurat oleh mesin lokal ($0).';
        }
      }
    }

    const result = StrategyRecommendationResultSchema.parse({
      analysisMode,
      aiFallbackNote,
      diagnosticSummary: diagnosticSummary.replace(/\u2014/g, '-').slice(0, 420),
      dataSignals: {
        hasBrief: signals.hasBrief,
        rawVideoCount: rawVideos.length,
        dialogueVideoCount,
        visualOnlyVideoCount,
        dominantAspect,
        detectedCountry,
        detectedLanguage,
        strictLiveAudio,
        hasPerformanceLogs: signals.hasPerformanceLogs,
        hasEarlyDropSignal,
        avgPastWatchTimeSec,
        seoKeywords
      },
      globalWarnings: globalWarnings.slice(0, 5),
      recommendations
    });

    return { ok: true, data: result };
  }
};
