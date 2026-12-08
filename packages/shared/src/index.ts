import { z } from 'zod';

export const ThemeIdSchema = z.enum([
  'editing-room',
  'daylight-editorial',
  'creator-tactile'
]);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const AiProviderSchema = z.enum([
  'gemini',
  'openai',
  'anthropic',
  'openrouter',
  'groq',
  'deepgram',
  'fal',
  'comfyui_local',
  'audio8_tts'
]);
export type AiProvider = z.infer<typeof AiProviderSchema>;

export const AiKeyRoleSchema = z.enum(['brain', 'stt', 'tts', 'image', 'video']);
export type AiKeyRole = z.infer<typeof AiKeyRoleSchema>;

export const PlatformTargetSchema = z.enum([
  'tiktok',
  'instagram_reels',
  'youtube_shorts',
  'youtube_long'
]);
export type PlatformTarget = z.infer<typeof PlatformTargetSchema>;

export const BriefAudioPolicySchema = z.enum([
  'flexible',
  'strict_keep_original',
  'platform_sound_required'
]);
export type BriefAudioPolicy = z.infer<typeof BriefAudioPolicySchema>;

export const BriefVisualSourceModeSchema = z.enum([
  'approved_footage_only',
  'flexible_remix',
  'sound_only_free_visual'
]);
export type BriefVisualSourceMode = z.infer<typeof BriefVisualSourceModeSchema>;

export const BriefAiVisualPolicySchema = z.enum([
  'allowed',
  'forbidden_no_ai'
]);
export type BriefAiVisualPolicy = z.infer<typeof BriefAiVisualPolicySchema>;

export const OnScreenTextCaseSchema = z.enum(['preserve', 'lowercase', 'uppercase']);
export type OnScreenTextCase = z.infer<typeof OnScreenTextCaseSchema>;

export const BriefAngleTextBankItemSchema = z.object({
  angle: z.string().min(1).max(120),
  examples: z.array(z.string().min(1).max(180)).max(12)
});
export type BriefAngleTextBankItem = z.infer<typeof BriefAngleTextBankItemSchema>;

export const BriefOnScreenTextRuleSchema = z.object({
  required: z.boolean().default(false),
  textCase: OnScreenTextCaseSchema.default('preserve'),
  maxLines: z.number().int().min(1).max(4).default(2),
  angleTextBank: z.array(BriefAngleTextBankItemSchema).max(10).default([])
});
export type BriefOnScreenTextRule = z.infer<typeof BriefOnScreenTextRuleSchema>;

export const BriefEngagementTierSchema = z.object({
  platform: PlatformTargetSchema,
  minViews: z.number().int().min(0).default(0),
  maxViews: z.number().int().positive().nullable().default(null),
  minEngagementRatePct: z.number().min(0).max(100)
});
export type BriefEngagementTier = z.infer<typeof BriefEngagementTierSchema>;

export const BriefPayoutQualificationSchema = z.object({
  minViewsToSubmit: z.number().int().min(0).default(0),
  maxPayoutSharePct: z.number().min(0).max(100).nullable().optional(),
  engagementTiers: z.array(BriefEngagementTierSchema).max(16).default([]),
  accountRequirements: z.array(z.string().max(180)).max(10).default([]),
  instantDisqualifiers: z.array(z.string().max(180)).max(12).default([]),
  submissionProofGuide: z.string().max(320).default('')
});
export type BriefPayoutQualification = z.infer<typeof BriefPayoutQualificationSchema>;

export const MasterPresetCategorySchema = z.enum([
  'country',
  'age_group',
  'editing_style',
  'hook_type',
  'controversy_level',
  'framing_mode',
  'prompt_preset',
  'retention_policy'
]);
export type MasterPresetCategory = z.infer<typeof MasterPresetCategorySchema>;

export const BriefRulebookSchema = z.object({
  campaignGoal: z.string().min(1),
  targetPlatforms: z.array(PlatformTargetSchema).min(1),
  durationRules: z.object({
    minSec: z.number().min(5).max(3600),
    maxSec: z.number().min(5).max(3600),
    idealSec: z.number().min(5).max(3600).optional()
  }),
  mandatoryDos: z.array(z.string()),
  strictDonts: z.array(z.string()),
  requiredHashtags: z.array(z.string()),
  requiredMentions: z.array(z.string()),
  brandTone: z.string().min(1),
  contentCategory: z.enum([
    'general',
    'music_live_performance',
    'podcast_talking',
    'gaming',
    'product_ugc',
    'cinema_trailer'
  ]).optional().default('general'),
  audioPolicy: BriefAudioPolicySchema.optional().default('flexible'),
  visualSourceMode: BriefVisualSourceModeSchema.optional().default('approved_footage_only'),
  aiVisualPolicy: BriefAiVisualPolicySchema.optional().default('allowed'),
  onScreenTextRule: BriefOnScreenTextRuleSchema.optional(),
  payoutQualification: BriefPayoutQualificationSchema.optional()
});
export type BriefRulebook = z.infer<typeof BriefRulebookSchema>;

const STRICT_EXTERNAL_VISUAL_BAN_REGEX =
  /(only\s+(use\s+)?(the\s+)?approved|approved\s+library\s+only|only\s+footage\s+from|no\s+external|no\s+outside\s+footage|anything\s+else\s+is\s+rejected|hanya\s+footage\s+resmi|dilarang\s+(footage|klip|video)\s+luar|wajib\s+footage\s+brief)/i;

// Menentukan apakah brief secara tegas melarang sisipan visual/meme eksternal di luar pustaka resmi campaign
export function isExternalVisualBlockedByRulebook(rulebook: BriefRulebook | null | undefined): boolean {
  if (!rulebook) return false;
  if (rulebook.visualSourceMode === 'sound_only_free_visual' || rulebook.visualSourceMode === 'flexible_remix') {
    return false;
  }
  if (rulebook.aiVisualPolicy === 'forbidden_no_ai') {
    return true;
  }
  const combinedRules = [
    rulebook.campaignGoal ?? '',
    ...(rulebook.mandatoryDos ?? []),
    ...(rulebook.strictDonts ?? []),
    ...(rulebook.payoutQualification?.instantDisqualifiers ?? [])
  ].join(' | ');
  return STRICT_EXTERNAL_VISUAL_BAN_REGEX.test(combinedRules);
}

export const FramingModeSchema = z.enum([
  'center_crop',
  'fit_blur_bg',
  'split_screen',
  'auto_face_track'
]);
export type FramingMode = z.infer<typeof FramingModeSchema>;

export const ClipEndingModeSchema = z.enum([
  'complete_story',
  'full_source',
  'part_series'
]);
export type ClipEndingMode = z.infer<typeof ClipEndingModeSchema>;

export const EditAssemblyModeSchema = z.enum([
  'cinema_remix',
  'single_source_clips'
]);
export type EditAssemblyMode = z.infer<typeof EditAssemblyModeSchema>;

export const CinemaColorGradeSchema = z.enum([
  'natural',
  'viral_high_contrast',
  'warm_holiday_film',
  'cinematic_teal_orange',
  'moody_cinema'
]);
export type CinemaColorGrade = z.infer<typeof CinemaColorGradeSchema>;

export const SegmentTransitionSchema = z.enum([
  'cut',
  'fade',
  'dissolve',
  'smoothleft',
  'smoothright',
  'wipeleft',
  'fadeblack',
  'circleopen'
]);
export type SegmentTransition = z.infer<typeof SegmentTransitionSchema>;

export const SegmentMotionSchema = z.enum(['none', 'push_in', 'pull_out']);
export type SegmentMotion = z.infer<typeof SegmentMotionSchema>;

export const CaptionOverlapModeSchema = z.enum(['auto_skip_embedded', 'force_show']);
export type CaptionOverlapMode = z.infer<typeof CaptionOverlapModeSchema>;

export const EmbeddedSubtitleSourceSchema = z.enum([
  'none',
  'soft_stream',
  'vision_ai',
  'local_heuristic',
  'manual_override'
]);
export type EmbeddedSubtitleSource = z.infer<typeof EmbeddedSubtitleSourceSchema>;

export const SfxPackModeSchema = z.enum([
  'off',
  'minimal_pro',
  'energetic_shorts',
  'cinematic_build',
  'viral_meme_comedy',
  'sales_hype_promo'
]);
export type SfxPackMode = z.infer<typeof SfxPackModeSchema>;

export const SfxPresetIdSchema = z.enum([
  'whoosh_transition',
  'cinematic_riser',
  'impact_boom',
  'hook_pop',
  'camera_shutter',
  'subtle_tick',
  'vine_boom',
  'record_scratch',
  'cash_register',
  'cartoon_boing',
  'bruh_horn',
  'glitch_zap'
]);
export type SfxPresetId = z.infer<typeof SfxPresetIdSchema>;

export const EdlSfxCueSchema = z.object({
  presetId: SfxPresetIdSchema,
  targetTimeSec: z.number().min(0),
  volume: z.number().min(0.05).max(1.0).default(0.35),
  role: z.enum(['hook', 'transition', 'climax', 'accent']).default('transition')
});
export type EdlSfxCue = z.infer<typeof EdlSfxCueSchema>;

export const SfxCatalogItemSchema = z.object({
  id: SfxPresetIdSchema,
  label: z.string(),
  category: z.enum(['transition', 'hook', 'impact', 'accent', 'meme', 'promo']),
  durationSec: z.number().positive(),
  peakOffsetSec: z.number().min(0),
  defaultVolume: z.number().min(0.05).max(1.0),
  description: z.string()
});
export type SfxCatalogItem = z.infer<typeof SfxCatalogItemSchema>;

export const MemeClipCategorySchema = z.enum([
  'shock',
  'laugh',
  'money',
  'agree',
  'transition'
]);
export type MemeClipCategory = z.infer<typeof MemeClipCategorySchema>;

export const MemeClipAssetDtoSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: MemeClipCategorySchema,
  originalFilename: z.string(),
  durationSec: z.number().positive(),
  width: z.number().int().min(0),
  height: z.number().int().min(0),
  hasAudio: z.boolean(),
  fileSizeBytes: z.number().int().min(0),
  createdAt: z.string()
});
export type MemeClipAssetDto = z.infer<typeof MemeClipAssetDtoSchema>;

export const AiSupplementaryVisualModeSchema = z.enum([
  'off',
  'pollinations_free',
  'byok_image',
  'local_promo_card'
]);
export type AiSupplementaryVisualMode = z.infer<typeof AiSupplementaryVisualModeSchema>;

export const TargetConfigSchema = z.object({
  platform: PlatformTargetSchema,
  countryCode: z.string().min(2).max(10),
  languageStyle: z.string().min(2).max(80),
  ageGroup: z.string().min(2).max(40),
  genderFocus: z.enum(['all', 'male', 'female']).default('all'),
  personaNiche: z.string().min(2).max(120),
  controversyLevel: z.enum([
    'safe_edu',
    'bold_opinion',
    'hot_take',
    'controlled_debate'
  ]),
  hookType: z.string().min(2).max(60),
  emotionalTrigger: z.string().min(2).max(60),
  primaryKpi: z.enum(['watch_time', 'comments', 'shares', 'clicks']),
  editingStyle: z.string().min(2).max(60),
  framingMode: FramingModeSchema.default('fit_blur_bg'),
  captionStyle: z.enum(['hormozi_bold', 'clean_minimal', 'bilingual', 'off']),
  captionOverlapMode: CaptionOverlapModeSchema.default('auto_skip_embedded'),
  initialAudioMode: z.enum([
    'original_normalized',
    'ducking_20',
    'mute_for_platform_sound'
  ]),
  batchDiversityMode: z.enum(['distinct_moments', 'ab_hook_test']).default('distinct_moments'),
  clipEndingMode: ClipEndingModeSchema.default('complete_story'),
  editAssemblyMode: EditAssemblyModeSchema.default('cinema_remix'),
  colorGrade: CinemaColorGradeSchema.default('viral_high_contrast'),
  enableCinemaTransitions: z.boolean().default(true),
  sfxPack: SfxPackModeSchema.optional().default('off'),
  memeClipIds: z.array(z.string().min(1)).max(4).optional(),
  aiVisualInsertMode: AiSupplementaryVisualModeSchema.optional(),
  batchCount: z.number().int().min(1).max(10),
  referencePacingId: z.string().nullable().optional(),
  brandKitId: z.string().nullable().optional(),
  supportingAssets: z.object({
    watermarkAssetId: z.string().nullable().optional(),
    outroAssetId: z.string().nullable().optional()
  }).optional()
});
export type TargetConfig = z.infer<typeof TargetConfigSchema>;

export const PacingEnergyCurveSchema = z.enum([
  'hook_burst_build',
  'steady_fast',
  'climax_drop',
  'calm_story'
]);
export type PacingEnergyCurve = z.infer<typeof PacingEnergyCurveSchema>;

export const PacingShotSchema = z.object({
  index: z.number().int().min(1),
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  durationSec: z.number().positive(),
  role: z.enum(['hook', 'body', 'climax', 'outro']),
  suggestedZoom: z.number().min(1).max(1.5).default(1)
});
export type PacingShot = z.infer<typeof PacingShotSchema>;

export const PacingBlueprintSchema = z.object({
  schemaVersion: z.literal('1.0').default('1.0'),
  sourceDurationSec: z.number().positive(),
  shotCount: z.number().int().min(1),
  avgShotDurationSec: z.number().positive(),
  cutsPerMinute: z.number().min(0),
  estimatedBpm: z.number().int().min(70).max(180),
  energyCurve: PacingEnergyCurveSchema,
  hookWindowAvgShotSec: z.number().positive(),
  styleSummary: z.string().min(4),
  shots: z.array(PacingShotSchema).min(1)
});
export type PacingBlueprint = z.infer<typeof PacingBlueprintSchema>;

export const EdlSegmentSchema = z.object({
  mediaAssetId: z.string().min(1),
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  zoom: z.number().min(1).max(2.5).default(1),
  cropX: z.enum(['left', 'center', 'right']).default('center'),
  focusX: z.number().min(0).max(1).optional(),
  transition: SegmentTransitionSchema.optional().default('cut'),
  transitionDurationSec: z.number().min(0.1).max(0.8).optional().default(0.3),
  speed: z.number().min(0.6).max(1.6).optional().default(1.0),
  motion: SegmentMotionSchema.optional().default('none')
}).refine((seg) => seg.endSec > seg.startSec, {
  message: 'endSec harus lebih besar dari startSec'
});

export const HexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Format warna harus #RRGGBB');

export const BrandLayoutThemeIdSchema = z.enum([
  'dark_tech_neon',
  'clean_minimalist_apple',
  'cinematic_documentary',
  'bold_kinetic_type',
  'glassmorphism_modern',
  'retro_vintage_newspaper',
  'high_energy_pop_comic',
  'warm_aesthetic_cozy',
  'neo_brutalism_swiss',
  'dark_luxury_editorial'
]);
export type BrandLayoutThemeId = z.infer<typeof BrandLayoutThemeIdSchema>;

export const BrandSafeZonePresetSchema = z.enum(['creator_standard', 'affiliate_commerce']);
export type BrandSafeZonePreset = z.infer<typeof BrandSafeZonePresetSchema>;

export const BrandOverlayIntensitySchema = z.enum(['subtle_native', 'balanced_card', 'full_framed']);
export type BrandOverlayIntensity = z.infer<typeof BrandOverlayIntensitySchema>;

export const BrandMainFrameModeSchema = z.enum(['full_screen', 'split_screen_vertical']);
export type BrandMainFrameMode = z.infer<typeof BrandMainFrameModeSchema>;

export const BrandLayoutSceneIdSchema = z.enum([
  'intro_hook',
  'main_frame',
  'highlight_quote',
  'outro_cta'
]);
export type BrandLayoutSceneId = z.infer<typeof BrandLayoutSceneIdSchema>;

export const BrandLayoutSceneSamplesSchema = z.object({
  introHookHeadline: z.string().trim().max(90).default('3 Hal yang Jarang Dibahas!'),
  introHookBadge: z.string().trim().max(32).default('WAJIB TAHU'),
  mainCaptionSample: z.string().trim().max(90).default('Fokus pada inti cerita di 3 detik pertama'),
  highlightMetric: z.string().trim().max(28).default('98% FYP'),
  highlightQuoteText: z
    .string()
    .trim()
    .max(120)
    .default('Konsistensi visual bikin audiens langsung mengenali kontenmu dalam 1 detik.'),
  outroHeadline: z.string().trim().max(64).default('Simpan & Follow untuk Part 2!'),
  outroHandle: z.string().trim().max(40).default('@namachannel')
});
export type BrandLayoutSceneSamples = z.infer<typeof BrandLayoutSceneSamplesSchema>;

export const BrandLayoutThemeSchema = z.object({
  themeId: BrandLayoutThemeIdSchema.default('dark_tech_neon'),
  neutralBgHex: HexColorSchema.default('#0B1020'),
  neutralTextHex: HexColorSchema.default('#F8FAFC'),
  hookFontFamily: z.string().trim().min(2).max(60).default('Bahnschrift'),
  subtitleFontFamily: z.string().trim().min(2).max(60).default('Segoe UI'),
  safeZonePreset: BrandSafeZonePresetSchema.default('creator_standard'),
  overlayIntensity: BrandOverlayIntensitySchema.default('balanced_card'),
  mainFrameMode: BrandMainFrameModeSchema.default('full_screen'),
  recommendedColorGrade: CinemaColorGradeSchema.default('viral_high_contrast'),
  frameBorderRadiusPx: z.number().int().min(0).max(40).default(16),
  sceneSamples: BrandLayoutSceneSamplesSchema.default({})
});
export type BrandLayoutTheme = z.infer<typeof BrandLayoutThemeSchema>;

export const SupportingOverlaysSchema = z.object({
  watermarkAssetId: z.string().nullable().default(null),
  watermarkPosition: z.enum(['top_left_safe', 'top_right_safe', 'bottom_left_safe']).default('top_left_safe'),
  watermarkOpacity: z.number().min(0.1).max(1).default(0.85),
  outroAssetId: z.string().nullable().default(null),
  brandKitId: z.string().nullable().optional().default(null),
  brandKitName: z.string().max(80).nullable().optional(),
  brandPrimaryColorHex: HexColorSchema.nullable().optional(),
  brandAccentColorHex: HexColorSchema.nullable().optional(),
  brandLayoutTheme: BrandLayoutThemeSchema.nullable().optional()
});

export const ComplianceOverlaysSchema = z.object({
  ctaText: z.string().max(120).default(''),
  ctaStartSec: z.number().min(0).default(0),
  disclosureText: z.string().max(80).default('')
});

export const EdlBRollCutawaySchema = z.object({
  mediaAssetId: z.string().min(1),
  sourceStartSec: z.number().min(0),
  sourceEndSec: z.number().positive(),
  timelineStartSec: z.number().min(0),
  timelineEndSec: z.number().positive(),
  zoom: z.number().min(1).max(1.5).optional().default(1.04)
}).refine((c) => c.sourceEndSec > c.sourceStartSec && c.timelineEndSec > c.timelineStartSec, {
  message: 'Durasi cutaway B-Roll harus valid'
});
export type EdlBRollCutaway = z.infer<typeof EdlBRollCutawaySchema>;

export const EdlMemeInsertSchema = z.object({
  memeClipId: z.string().min(1),
  sourceStartSec: z.number().min(0).default(0),
  sourceEndSec: z.number().positive(),
  timelineStartSec: z.number().min(0),
  timelineEndSec: z.number().positive(),
  zoom: z.number().min(1).max(1.5).optional().default(1.02),
  sfxPresetId: SfxPresetIdSchema.optional()
}).refine((m) => m.sourceEndSec > m.sourceStartSec && m.timelineEndSec > m.timelineStartSec, {
  message: 'Durasi sisipan klip meme harus valid'
});
export type EdlMemeInsert = z.infer<typeof EdlMemeInsertSchema>;

export const EdlAiVisualInsertSchema = z.object({
  id: z.string().min(1),
  prompt: z.string().min(4).max(320),
  headline: z.string().max(90).optional().default(''),
  filePath: z.string().max(260).optional(),
  providerUsed: z.enum(['pollinations_free', 'gemini_image', 'openai_image', 'local_promo_card']).optional(),
  timelineStartSec: z.number().min(0),
  timelineEndSec: z.number().positive(),
  motion: z.enum(['zoom_in', 'zoom_out', 'pan_up']).optional().default('zoom_in')
}).refine((v) => v.timelineEndSec > v.timelineStartSec, {
  message: 'Durasi sisipan visual AI harus valid'
});
export type EdlAiVisualInsert = z.infer<typeof EdlAiVisualInsertSchema>;

export const EdlSchema = z.object({
  schemaVersion: z.literal('1.1').default('1.1'),
  aspectRatio: z.enum(['9:16', '16:9']),
  framingMode: FramingModeSchema.default('fit_blur_bg'),
  resolution: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    fps: z.number().int().min(24).max(60).default(30)
  }),
  segments: z.array(EdlSegmentSchema).min(1),
  bRollCutaways: z.array(EdlBRollCutawaySchema).max(6).optional().default([]),
  memeInserts: z.array(EdlMemeInsertSchema).max(4).optional().default([]),
  aiVisualInserts: z.array(EdlAiVisualInsertSchema).max(3).optional().default([]),
  audio: z.object({
    originalVolume: z.number().min(0).max(1.5),
    muteOriginal: z.boolean(),
    normalizeLufs: z.number().min(-24).max(-8).default(-14),
    intendedPlatformSound: z.enum([
      'none',
      'tiktok_trending_overlay',
      'youtube_shorts_sound_overlay'
    ]),
    sfxPack: SfxPackModeSchema.optional().default('off'),
    sfxVolume: z.number().min(0.1).max(0.8).optional().default(0.35),
    sfxCues: z.array(EdlSfxCueSchema).max(8).optional().default([])
  }),
  hookBanner: z.object({
    enabled: z.boolean(),
    text: z.string().max(120),
    startSec: z.number().min(0),
    endSec: z.number().min(0),
    position: z.enum(['top_safe_zone', 'upper_middle']).default('top_safe_zone'),
    textCase: OnScreenTextCaseSchema.optional().default('uppercase'),
    displayStyle: z.enum(['banner_box', 'clean_caption']).optional().default('banner_box')
  }),
  captions: z.object({
    enabled: z.boolean(),
    style: z.enum(['hormozi_bold', 'clean_minimal', 'bilingual', 'off']),
    fontFamily: z.string().default('Montserrat-ExtraBold'),
    safeZonePreset: z.enum(['tiktok_9_16', 'youtube_shorts_9_16', 'youtube_16_9']),
    verticalOffsetPct: z.number().min(45).max(82).default(72),
    overrides: z.array(z.object({
      index: z.number().int().min(0),
      text: z.string()
    })).default([])
  }),
  supportingOverlays: SupportingOverlaysSchema.default({}),
  complianceOverlays: ComplianceOverlaysSchema.default({}),
  colorGrade: CinemaColorGradeSchema.optional().default('natural'),
  cinemaSfx: z.boolean().optional().default(false),
  directorMode: z.enum(['ai_vision', 'ai_text', 'local_cinema_heuristic']).optional(),
  directorNote: z.string().max(260).optional()
});
export type EdlDocument = z.infer<typeof EdlSchema>;

export const EdlPatchSchema = z.object({
  humanSummary: z.string().min(3),
  framingMode: FramingModeSchema.optional(),
  colorGrade: CinemaColorGradeSchema.optional(),
  audioPatch: EdlSchema.shape.audio.partial().optional(),
  segmentsPatch: z.array(EdlSegmentSchema).min(1).optional(),
  hookBannerPatch: EdlSchema.shape.hookBanner.partial().optional(),
  captionsPatch: EdlSchema.shape.captions.partial().optional(),
  supportingOverlaysPatch: SupportingOverlaysSchema.partial().optional(),
  complianceOverlaysPatch: ComplianceOverlaysSchema.partial().optional()
});
export type EdlPatch = z.infer<typeof EdlPatchSchema>;

export const CoverDownloadFormatSchema = z.enum(['hd', 'yt16x9']);
export type CoverDownloadFormat = z.infer<typeof CoverDownloadFormatSchema>;

export const CriticRoleIdSchema = z.enum([
  'general_audience',
  'target_matrix',
  'roger_ebert',
  'cinema_poetica',
  'pauline_kael',
  'shandy_gasella',
  'cine_crib',
  'tony_zhou',
  'mark_kermode'
]);
export type CriticRoleId = z.infer<typeof CriticRoleIdSchema>;

export const CriticClusterSchema = z.enum([
  'strategy',
  'emotion_story',
  'artistic_subtext',
  'pacing_market',
  'visual_genre'
]);
export type CriticCluster = z.infer<typeof CriticClusterSchema>;

export interface CriticRoleDefinition {
  id: CriticRoleId;
  name: string;
  shortName: string;
  cluster: CriticCluster;
  clusterLabel: string;
  styleTag: string;
  pole: 'constructive' | 'sharp' | 'technical' | 'market';
  focusSummary: string;
}

export const CRITIC_ROLE_CATALOG: readonly CriticRoleDefinition[] = [
  {
    id: 'general_audience',
    name: 'Perspektif Umum (Penonton Awam)',
    shortName: 'Umum',
    cluster: 'strategy',
    clusterLabel: 'Dasar & Matriks Target',
    styleTag: 'Daya Pikat Universal',
    pole: 'market',
    focusSummary: 'Menguji kejernihan pesan 3 detik pertama, daya henti scroll, dan keterbacaan instan bagi penonton umum tanpa konteks sebelumnya.'
  },
  {
    id: 'target_matrix',
    name: 'Matriks Target Audiens & Brief',
    shortName: 'Matriks Target',
    cluster: 'strategy',
    clusterLabel: 'Dasar & Matriks Target',
    styleTag: 'Parameter Generator & Brief',
    pole: 'market',
    focusSummary: 'Mengaudit keselarasan klip terhadap setting Country, Usia, Bahasa, Persona, Kontroversi, Hook, KPI, Gaya Editing, Color Grade, Mode Audio, dan Brief Rulebook.'
  },
  {
    id: 'roger_ebert',
    name: 'Roger Ebert',
    shortName: 'Roger Ebert',
    cluster: 'emotion_story',
    clusterLabel: 'Emosi, Karakter & Niat Cerita',
    styleTag: 'Humanis & Konstruktif',
    pole: 'constructive',
    focusSummary: 'Menilai seberapa berhasil klip mencapai tujuannya sendiri: motivasi karakter, resonansi emosi, empati, dan jiwa cerita sampai ke penonton.'
  },
  {
    id: 'cinema_poetica',
    name: 'Eric Sasono / Adrian J. Pasaribu (Cinema Poetica)',
    shortName: 'Cinema Poetica',
    cluster: 'artistic_subtext',
    clusterLabel: 'Artistik, Subteks & Estetika',
    styleTag: 'Analitis-Kritis',
    pole: 'sharp',
    focusSummary: 'Membedah lapisan makna/subteks, struktur naratif, estetika sinema, koherensi tema, dan kepekaan konteks sosial-budaya.'
  },
  {
    id: 'pauline_kael',
    name: 'Pauline Kael',
    shortName: 'Pauline Kael',
    cluster: 'artistic_subtext',
    clusterLabel: 'Artistik, Subteks & Estetika',
    styleTag: 'Tajam & Anti-Bosan',
    pole: 'sharp',
    focusSummary: 'Berani, tajam, dan anti-pretensius: mengetes energi, keberanian hook, dan memotong bagian yang terasa lesu atau sok dalam.'
  },
  {
    id: 'shandy_gasella',
    name: 'Shandy Gasella',
    shortName: 'Shandy Gasella',
    cluster: 'pacing_market',
    clusterLabel: 'Naskah, Pacing & Selera Pasar',
    styleTag: 'Blak-blakan & Lugas',
    pole: 'sharp',
    focusSummary: 'To-the-point menilai efektivitas premis/hook, ritme pacing antar potongan, dan apakah klip bekerja solid sebagai tontonan bernilai.'
  },
  {
    id: 'cine_crib',
    name: 'Cine Crib (Rasyid & Aria)',
    shortName: 'Cine Crib',
    cluster: 'pacing_market',
    clusterLabel: 'Naskah, Pacing & Selera Pasar',
    styleTag: 'Penonton Modern & Logika',
    pole: 'market',
    focusSummary: 'Cepat menangkap lompatan cerita/plot hole, dialog atau teks kaku, inkonsistensi logika edit, namun tetap adil menghargai nilai hiburannya.'
  },
  {
    id: 'tony_zhou',
    name: 'Tony Zhou (Every Frame a Painting)',
    shortName: 'Tony Zhou',
    cluster: 'visual_genre',
    clusterLabel: 'Visual Storytelling & Genre',
    styleTag: 'Teknis Kamera & Editing',
    pole: 'technical',
    focusSummary: 'Fokus blocking/framing 9:16, gerak kamera (zoom/push-in), ritme cut & transisi xfade, serta bercerita lewat visual tanpa bergantung teks semata.'
  },
  {
    id: 'mark_kermode',
    name: 'Mark Kermode',
    shortName: 'Mark Kermode',
    cluster: 'visual_genre',
    clusterLabel: 'Visual Storytelling & Genre',
    styleTag: 'Atmosfer, Tensi & Genre',
    pole: 'technical',
    focusSummary: 'Detail menguji konsistensi atmosfer, color grading, eskalasi tensi menuju payoff, dan keseimbangan audio terhadap nuansa genre.'
  }
] as const;

export const CRITIC_COMBO_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  roleIds: CriticRoleId[];
}> = [
  { id: 'balanced_poles', label: 'Seimbang: Ebert + Pauline Kael', roleIds: ['roger_ebert', 'pauline_kael'] },
  { id: 'emotion_pacing', label: 'Emosi vs Pacing: Ebert + Shandy Gasella', roleIds: ['roger_ebert', 'shandy_gasella'] },
  { id: 'target_visual', label: 'Matriks Target + Tony Zhou', roleIds: ['target_matrix', 'tony_zhou'] },
  { id: 'market_logic', label: 'Matriks Target + Cine Crib', roleIds: ['target_matrix', 'cine_crib'] }
];

export const CriticReviewRequestSchema = z.object({
  versionId: z.string().min(1).optional(),
  roleIds: z.array(CriticRoleIdSchema).min(1).max(3),
  focusNote: z.string().trim().max(400).optional().default('')
});
export type CriticReviewRequest = z.infer<typeof CriticReviewRequestSchema>;

export const CriticWeaknessItemSchema = z.object({
  timestampSec: z.number().min(0).optional(),
  segmentRef: z.string().max(40).optional(),
  issue: z.string().min(4).max(300),
  executableFix: z.string().min(4).max(260)
});

export const CriticRolePerspectiveSchema = z.object({
  roleId: CriticRoleIdSchema,
  roleName: z.string().min(2).max(120),
  verdictHeadline: z.string().min(4).max(180),
  whatWorks: z.string().min(4).max(340),
  weaknesses: z.array(CriticWeaknessItemSchema).min(1).max(4)
});
export type CriticRolePerspective = z.infer<typeof CriticRolePerspectiveSchema>;

export const CriticReviewResultSchema = z.object({
  mode: z.enum(['ai_vision', 'ai_text', 'local_deterministic']),
  usedModel: z.string().optional(),
  rolesUsed: z.array(CriticRoleIdSchema).min(1),
  perspectives: z.array(CriticRolePerspectiveSchema).min(1),
  combinedSynthesis: z.string().min(8).max(700),
  executableSolutions: z.array(z.string().min(4).max(260)).min(1).max(6),
  recommendedPresetCodes: z.array(z.string()).default([]),
  suggestedPrompt: z.string().min(6).max(1450),
  groundingNote: z.string().max(260)
});
export type CriticReviewResult = z.infer<typeof CriticReviewResultSchema>;

export const PatchChangeItemSchema = z.object({
  field: z.string(),
  label: z.string(),
  before: z.string(),
  after: z.string()
});
export type PatchChangeItem = z.infer<typeof PatchChangeItemSchema>;

export const OriginalityRiskLevelSchema = z.enum(['low', 'medium', 'high']);
export type OriginalityRiskLevel = z.infer<typeof OriginalityRiskLevelSchema>;

export const OriginalityAuditSchema = z.object({
  originalityScore: z.number().int().min(0).max(100),
  riskLevel: OriginalityRiskLevelSchema,
  metadataStripped: z.boolean(),
  musicLiveSafeMode: z.boolean().optional().default(false),
  visualPhashDeltaPct: z.number().min(0).max(100),
  visualCheckedAgainstRaw: z.boolean(),
  structuralEditScore: z.number().int().min(0).max(100),
  audioTransformScore: z.number().int().min(0).max(100),
  signalsSummary: z.object({
    uniqueSourcesCount: z.number().int().min(1),
    segmentCount: z.number().int().min(1),
    hasDynamicFramingOrZoom: z.boolean(),
    hasColorGrade: z.boolean(),
    hasCinemaTransitions: z.boolean(),
    audioModeSummary: z.string()
  }),
  recommendations: z.array(z.string()).default([]),
  suggestedFixPrompt: z.string().default(''),
  checkedAt: z.string()
});
export type OriginalityAudit = z.infer<typeof OriginalityAuditSchema>;

export const PerformancePlatformSchema = z.enum([
  'tiktok',
  'youtube_shorts',
  'youtube_long',
  'instagram_reels'
]);
export type PerformancePlatform = z.infer<typeof PerformancePlatformSchema>;

export const PerformanceVerdictSchema = z.enum([
  'winner',
  'needs_packaging',
  'reedit_reupload',
  'algorithm_blocked'
]);
export type PerformanceVerdict = z.infer<typeof PerformanceVerdictSchema>;

export const PerformanceRootCauseSchema = z.enum([
  'duplicate_originality',
  'hook_scroll_stop',
  'mid_retention_pacing',
  'engagement_seo',
  'winning_formula'
]);
export type PerformanceRootCause = z.infer<typeof PerformanceRootCauseSchema>;

export const PerformanceMetricInputSchema = z.object({
  versionId: z.string().min(1).optional(),
  platform: PerformancePlatformSchema.default('tiktok'),
  sourceMethod: z.enum(['manual', 'screenshot_vision', 'csv_import']).default('manual'),
  snapshotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  externalVideoId: z.string().trim().max(120).optional().nullable(),
  externalTitle: z.string().trim().max(240).optional().nullable(),
  views: z.number().int().min(0),
  stayedToWatchPct: z.number().min(0).max(100).optional().nullable(),
  avgViewDurationSec: z.number().min(0).max(36000).optional().nullable(),
  avgPctViewed: z.number().min(0).max(500).optional().nullable(),
  likes: z.number().int().min(0).default(0),
  comments: z.number().int().min(0).default(0),
  shares: z.number().int().min(0).default(0),
  saves: z.number().int().min(0).default(0),
  trafficFypPct: z.number().min(0).max(100).optional().nullable(),
  topCountryCode: z.string().trim().max(16).optional().nullable(),
  retentionDropSec: z.number().min(0).max(36000).optional().nullable(),
  estimatedCpmUsd: z.number().min(0).max(1000).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable()
});
export type PerformanceMetricInput = z.infer<typeof PerformanceMetricInputSchema>;

export const ScreenshotExtractPrefillSchema = z.object({
  extracted: z.boolean(),
  usedModel: z.string().optional(),
  confidenceNote: z.string(),
  prefill: z.object({
    platform: PerformancePlatformSchema.optional(),
    externalVideoId: z.string().nullable().optional(),
    externalTitle: z.string().nullable().optional(),
    views: z.number().int().min(0).nullable().optional(),
    stayedToWatchPct: z.number().min(0).max(100).nullable().optional(),
    avgViewDurationSec: z.number().min(0).nullable().optional(),
    avgPctViewed: z.number().min(0).max(500).nullable().optional(),
    likes: z.number().int().min(0).nullable().optional(),
    comments: z.number().int().min(0).nullable().optional(),
    shares: z.number().int().min(0).nullable().optional(),
    saves: z.number().int().min(0).nullable().optional(),
    trafficFypPct: z.number().min(0).max(100).nullable().optional(),
    topCountryCode: z.string().nullable().optional(),
    retentionDropSec: z.number().min(0).nullable().optional()
  })
});
export type ScreenshotExtractPrefill = z.infer<typeof ScreenshotExtractPrefillSchema>;

export const AutopsyPillarSchema = z.object({
  pillar: z.enum(['distribution_originality', 'hook_0_3s', 'mid_retention', 'engagement_seo']),
  label: z.string(),
  status: z.enum(['healthy', 'warn', 'critical']),
  score: z.number().int().min(0).max(100),
  diagnosis: z.string(),
  edlEvidence: z.string(),
  actionableFix: z.string()
});

export const PayoutQualificationCheckSchema = z.object({
  hasBriefRules: z.boolean(),
  eligibleToSubmit: z.boolean(),
  viewsPassed: z.boolean(),
  currentViews: z.number().int().min(0),
  requiredMinViews: z.number().int().min(0),
  engagementPassed: z.boolean(),
  currentEngagementRatePct: z.number().min(0),
  requiredEngagementRatePct: z.number().min(0).nullable(),
  matchedTierLabel: z.string().max(120).default(''),
  checklist: z.array(z.object({
    label: z.string().max(200),
    status: z.enum(['pass', 'fail', 'manual_check']),
    detail: z.string().max(240)
  })).max(14).default([]),
  submissionProofGuide: z.string().max(320).default('')
});
export type PayoutQualificationCheck = z.infer<typeof PayoutQualificationCheckSchema>;

export const PerformanceAutopsySchema = z.object({
  mode: z.enum(['ai_text', 'local_deterministic']),
  usedModel: z.string().optional(),
  verdict: PerformanceVerdictSchema,
  verdictLabel: z.string(),
  rootCauseCategory: PerformanceRootCauseSchema,
  headlineSummary: z.string(),
  engagementRatePct: z.number().min(0).max(100),
  estimatedEarningsUsd: z.number().min(0).nullable(),
  dropSegmentRef: z.string().nullable(),
  pillars: z.array(AutopsyPillarSchema).min(4).max(4),
  nextActions: z.array(z.string()).min(1).max(6),
  suggestedReeditPrompt: z.string(),
  recommendedPresetCodes: z.array(z.string()).default([]),
  payoutQualificationCheck: PayoutQualificationCheckSchema.optional()
});
export type PerformanceAutopsy = z.infer<typeof PerformanceAutopsySchema>;

export const CampaignPlaybookRuleSchema = z.object({
  pattern: z.string(),
  evidence: z.string(),
  sampleCount: z.number().int().min(1),
  avgViews: z.number().min(0),
  status: z.enum(['hypothesis', 'strong_rule'])
});
export type CampaignPlaybookRule = z.infer<typeof CampaignPlaybookRuleSchema>;

export const CampaignLearningPlaybookDataSchema = z.object({
  campaignId: z.string(),
  totalSamples: z.number().int().min(0),
  winnerCount: z.number().int().min(0),
  underperformCount: z.number().int().min(0),
  maturityLevel: z.enum(['collecting', 'emerging', 'proven']),
  minSamplesForStrongRule: z.number().int().default(3),
  provenSamplesThreshold: z.number().int().default(5),
  explorationRatioPct: z.number().int().min(10).max(50).default(30),
  winningHooks: z.array(CampaignPlaybookRuleSchema).max(3).default([]),
  retentionKillers: z.array(CampaignPlaybookRuleSchema).max(3).default([]),
  activeGuardrails: z.array(CampaignPlaybookRuleSchema).max(3).default([]),
  directorSummary: z.string(),
  updatedAt: z.string()
});
export type CampaignLearningPlaybookData = z.infer<typeof CampaignLearningPlaybookDataSchema>;

export const ViralScoreCritiqueSchema = z.object({
  totalScore: z.number().int().min(0).max(100),
  briefComplianceStatus: z.enum(['pass', 'warn', 'fail']),
  dimensions: z.object({
    hookStrength: z.object({ score: z.number().int().min(0).max(100), note: z.string() }),
    retentionPacing: z.object({ score: z.number().int().min(0).max(100), note: z.string() }),
    briefCompliance: z.object({ score: z.number().int().min(0).max(100), note: z.string() }),
    audienceFit: z.object({ score: z.number().int().min(0).max(100), note: z.string() }),
    engagementTrigger: z.object({ score: z.number().int().min(0).max(100), note: z.string() }),
    audioSafeZone: z.object({ score: z.number().int().min(0).max(100), note: z.string() })
  }),
  briefChecklist: z.array(z.object({
    rule: z.string(),
    status: z.enum(['pass', 'warn', 'fail']),
    evidence: z.string()
  })),
  projectedImpact: z.object({
    firstThreeSeconds: z.string(),
    midRetention: z.string(),
    commentSharePotential: z.string(),
    audienceReactionSummary: z.string()
  }),
  critiques: z.array(z.object({
    id: z.string(),
    timestampSec: z.number().min(0).optional(),
    severity: z.enum(['high', 'medium', 'low']),
    issue: z.string(),
    suggestedRegeneratePrompt: z.string()
  }))
});
export type ViralScoreCritique = z.infer<typeof ViralScoreCritiqueSchema>;

export const UploadPlaybookSchema = z.object({
  audioMusicGuide: z.object({
    renderedAudioState: z.string(),
    recommendedMusicVibe: z.string(),
    bpmRange: z.string(),
    platformMixingInstruction: z.string()
  }),
  titleOptions: z.array(z.string()).min(1).max(5),
  captionDescription: z.string(),
  hashtags: z.object({
    mandatory: z.array(z.string()),
    niche: z.array(z.string()),
    broad: z.array(z.string())
  }),
  optimalSchedule: z.object({
    timezone: z.string(),
    bestDays: z.array(z.string()),
    bestTimeSlots: z.array(z.string()),
    rationale: z.string()
  }),
  engagementToolkit: z.object({
    pinnedComments: z.array(z.string()),
    first15MinChecklist: z.array(z.string()),
    coverFrameSec: z.number().min(0)
  })
});
export type UploadPlaybook = z.infer<typeof UploadPlaybookSchema>;

export const CreateApiKeyInputSchema = z.object({
  provider: AiProviderSchema,
  role: AiKeyRoleSchema,
  label: z.string().trim().min(2).max(80),
  apiKey: z.string().trim().min(8).max(300),
  defaultModel: z.string().trim().min(2).max(100)
});

export const UpdateApiKeyInputSchema = z.object({
  label: z.string().trim().min(2).max(80).optional(),
  defaultModel: z.string().trim().min(2).max(100).optional(),
  isActive: z.boolean().optional()
}).refine((v) => v.label !== undefined || v.defaultModel !== undefined || v.isActive !== undefined, {
  message: 'Minimal satu bidang (nama penanda, nama model, atau status aktif) harus diubah.'
});
export type UpdateApiKeyInput = z.infer<typeof UpdateApiKeyInputSchema>;

export const CreateMasterPresetInputSchema = z.object({
  category: MasterPresetCategorySchema,
  code: z.string().trim().min(2).max(60).regex(/^[a-z0-9_-]+$/i),
  labelId: z.string().trim().min(2).max(120),
  config: z.record(z.unknown()).default({}),
  sortOrder: z.number().int().min(0).max(999).default(100),
  isActive: z.boolean().default(true)
});

export const UpdateMasterPresetInputSchema = z.object({
  labelId: z.string().trim().min(2).max(120).optional(),
  config: z.record(z.unknown()).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional()
});

export const CreateTargetProfileInputSchema = z.object({
  profileName: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  targetConfig: TargetConfigSchema,
  isDefault: z.boolean().default(false)
});

export const AuthSetupInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8).max(100),
  rememberMe: z.boolean().optional().default(true)
});

export const AuthLoginInputSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(100),
  rememberMe: z.boolean().optional().default(true)
});

export const CampaignStatusSchema = z.enum([
  'draft',
  'ready',
  'processing',
  'completed',
  'archived'
]);
export type CampaignStatus = z.infer<typeof CampaignStatusSchema>;

export function normalizeDeadlineDateIso(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const datePrefixMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (!datePrefixMatch) return null;

  const year = Number(datePrefixMatch[1]);
  const month = Number(datePrefixMatch[2]);
  const day = Number(datePrefixMatch[3]);
  const check = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    Number.isNaN(check.getTime()) ||
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  if (trimmed.length > 10 && Number.isNaN(Date.parse(trimmed))) {
    return null;
  }

  return `${datePrefixMatch[1]}-${datePrefixMatch[2]}-${datePrefixMatch[3]}T12:00:00.000Z`;
}

export const CampaignDeadlineInputSchema = z
  .union([z.string().trim(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    const normalized = normalizeDeadlineDateIso(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Format tenggat waktu tidak valid. Gunakan format tanggal YYYY-MM-DD.'
      });
      return z.NEVER;
    }
    return normalized;
  });

export const CreateCampaignInputSchema = z.object({
  title: z.string().trim().min(2).max(140),
  brandOwner: z.string().trim().max(100).optional().default(''),
  platformTargets: z.array(PlatformTargetSchema).min(1).default(['tiktok', 'youtube_shorts']),
  rewardNotes: z.string().trim().max(500).optional().default(''),
  deadlineAt: CampaignDeadlineInputSchema
});
export type CreateCampaignInput = z.infer<typeof CreateCampaignInputSchema>;

export const UpdateCampaignInputSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  brandOwner: z.string().trim().max(100).optional(),
  platformTargets: z.array(PlatformTargetSchema).min(1).optional(),
  rewardNotes: z.string().trim().max(500).optional(),
  deadlineAt: CampaignDeadlineInputSchema,
  status: CampaignStatusSchema.optional()
});

export const UpdateBriefRulebookInputSchema = z.object({
  rawText: z.string().min(1).optional(),
  rulebook: BriefRulebookSchema,
  confirmedByUser: z.boolean().default(true)
});

export const MediaAssetTypeSchema = z.enum(['raw_video', 'watermark', 'outro', 'broll']);
export type MediaAssetType = z.infer<typeof MediaAssetTypeSchema>;

export const AudioEnergyPeakSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  rmsDb: z.number(),
  energyScore: z.number().int().min(0).max(100),
  label: z.string().max(80).default('Momen Klimaks Audio')
});
export type AudioEnergyPeak = z.infer<typeof AudioEnergyPeakSchema>;

export const RetakeCandidateTypeSchema = z.enum(['stutter', 'false_start', 'retake']);
export type RetakeCandidateType = z.infer<typeof RetakeCandidateTypeSchema>;

export const RetakeCandidateSchema = z.object({
  id: z.string().min(1),
  type: RetakeCandidateTypeSchema,
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  durationSec: z.number().positive(),
  removesText: z.string().max(240),
  keepsText: z.string().max(240),
  contextText: z.string().max(320),
  reason: z.string().max(220),
  confidence: z.enum(['high', 'medium', 'low']),
  recommended: z.boolean()
});
export type RetakeCandidate = z.infer<typeof RetakeCandidateSchema>;

export const RetakeAuditSchema = z.object({
  scannedAt: z.string().min(8),
  totalWordsScanned: z.number().int().min(0),
  candidates: z.array(RetakeCandidateSchema).max(50).default([]),
  approvedCutIds: z.array(z.string()).max(50).default([]),
  savedAt: z.string().nullable().optional()
});
export type RetakeAudit = z.infer<typeof RetakeAuditSchema>;

export const UpdateRetakeCutsInputSchema = z.object({
  approvedCutIds: z.array(z.string().min(1)).max(50)
});
export type UpdateRetakeCutsInput = z.infer<typeof UpdateRetakeCutsInputSchema>;

export const AudioMixQaVerdictSchema = z.enum([
  'optimal',
  'acceptable',
  'mute_verified',
  'clipping_risk',
  'too_quiet',
  'unavailable'
]);
export type AudioMixQaVerdict = z.infer<typeof AudioMixQaVerdictSchema>;

export const AudioMixQaSchema = z.object({
  integratedLufs: z.number().nullable(),
  truePeakDbtp: z.number().nullable(),
  loudnessRangeLu: z.number().nullable(),
  verdict: AudioMixQaVerdictSchema,
  summaryNote: z.string().max(260),
  measuredAt: z.string().min(8)
});
export type AudioMixQa = z.infer<typeof AudioMixQaSchema>;

export const AudioDiagnosticSchema = z.object({
  hasAudio: z.boolean(),
  meanVolumeDb: z.number().nullable(),
  maxVolumeDb: z.number().nullable(),
  loudnessLufs: z.number().nullable(),
  recommendedAudioMode: z.enum([
    'original_normalized',
    'ducking_20',
    'mute_for_platform_sound'
  ]),
  reason: z.string(),
  energyPeaks: z.array(AudioEnergyPeakSchema).max(10).optional().default([]),
  hasSoftSubtitleTrack: z.boolean().optional(),
  hasEmbeddedSubtitles: z.boolean().optional(),
  embeddedSubtitleSource: EmbeddedSubtitleSourceSchema.optional(),
  embeddedSubtitleSample: z.string().max(180).optional(),
  embeddedSubtitleConfidence: z.number().min(0).max(1).optional(),
  embeddedSubtitleCheckedAt: z.string().optional(),
  retakeAudit: RetakeAuditSchema.optional()
});
export type AudioDiagnostic = z.infer<typeof AudioDiagnosticSchema>;

export const UpdateEmbeddedSubtitleInputSchema = z.object({
  hasEmbeddedSubtitles: z.boolean()
});
export type UpdateEmbeddedSubtitleInput = z.infer<typeof UpdateEmbeddedSubtitleInputSchema>;

export const WordTimestampSchema = z.object({
  word: z.string(),
  startSec: z.number().min(0),
  endSec: z.number().min(0)
});
export type WordTimestamp = z.infer<typeof WordTimestampSchema>;

export const SilenceIntervalSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  durationSec: z.number().min(0)
});
export type SilenceInterval = z.infer<typeof SilenceIntervalSchema>;

export const TranscriptPayloadSchema = z.object({
  mode: z.enum(['stt_word_level', 'visual_only', 'not_transcribed']),
  provider: z.string().optional(),
  language: z.string().optional(),
  fullText: z.string(),
  chunksProcessed: z.number().int().min(0).default(0),
  words: z.array(WordTimestampSchema).default([])
});
export type TranscriptPayload = z.infer<typeof TranscriptPayloadSchema>;

export const CompleteChunkUploadInputSchema = z.object({
  uploadId: z.string().trim().min(6).max(80).regex(/^[a-zA-Z0-9_-]+$/),
  originalFilename: z.string().trim().min(1).max(240),
  mimeType: z.string().trim().min(1).max(120),
  totalChunks: z.number().int().min(1).max(1000),
  assetType: MediaAssetTypeSchema.default('raw_video')
});

export const PublishStatusSchema = z.enum([
  'unscheduled',
  'scheduled',
  'published'
]);
export type PublishStatus = z.infer<typeof PublishStatusSchema>;

export const UpdateClipScheduleInputSchema = z.object({
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  scheduledSlot: z.string().trim().max(40).nullable().optional(),
  publishStatus: PublishStatusSchema.optional(),
  publishedUrl: z.string().trim().max(300).nullable().optional(),
  calendarNote: z.string().trim().max(300).nullable().optional()
});
export type UpdateClipScheduleInput = z.infer<typeof UpdateClipScheduleInputSchema>;

export const STUDIO_PLATFORM_LABELS: Record<string, string> = {
  tiktok: 'TikTok (9:16)',
  instagram_reels: 'Instagram Reels (9:16)',
  youtube_shorts: 'YouTube Shorts (9:16)',
  youtube_long: 'YouTube Standard (16:9)',
  tiktok_shop: 'TikTok Shop Affiliate',
  shopee_video: 'Shopee Video Affiliate',
  tokopedia: 'Tokopedia Video Affiliate'
};

export function formatStudioPlatformLabel(platform: string): string {
  return STUDIO_PLATFORM_LABELS[platform] ?? platform;
}

export const CalendarTimeBandIdSchema = z.enum(['morning', 'afternoon', 'evening']);
export type CalendarTimeBandId = z.infer<typeof CalendarTimeBandIdSchema>;

export const CalendarEvaluationCheckpointSchema = z.object({
  offsetDays: z.union([z.literal(1), z.literal(3), z.literal(7)]),
  label: z.enum(['H+1', 'H+3', 'H+7']),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  clipId: z.string().min(1),
  angleTitle: z.string().min(1),
  campaignTitle: z.string().min(1),
  platform: z.string().min(1)
});
export type CalendarEvaluationCheckpoint = z.infer<typeof CalendarEvaluationCheckpointSchema>;

export const AutoScheduleInputSchema = z.object({
  campaignId: z.string().min(1).optional(),
  batchId: z.string().min(1).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  maxPerPlatformPerDay: z.number().int().min(1).max(5).default(2),
  onlyApproved: z.boolean().default(false),
  respectDeadline: z.boolean().optional().default(true)
});
export type AutoScheduleInput = z.infer<typeof AutoScheduleInputSchema>;

export const AnnotationCategorySchema = z.enum(['visual', 'subtitle', 'audio', 'hook']);
export type AnnotationCategory = z.infer<typeof AnnotationCategorySchema>;

export const AnnotationStatusSchema = z.enum(['open', 'resolved']);
export type AnnotationStatus = z.infer<typeof AnnotationStatusSchema>;

export const CreateClipAnnotationInputSchema = z.object({
  versionId: z.string().min(1).optional(),
  timestampSec: z.number().min(0).max(36000),
  xPct: z.number().min(0).max(100),
  yPct: z.number().min(0).max(100),
  category: AnnotationCategorySchema.default('visual'),
  noteText: z.string().trim().min(2).max(400)
});
export type CreateClipAnnotationInput = z.infer<typeof CreateClipAnnotationInputSchema>;

export const UpdateClipAnnotationInputSchema = z.object({
  status: AnnotationStatusSchema.optional(),
  noteText: z.string().trim().min(2).max(400).optional(),
  category: AnnotationCategorySchema.optional()
});
export type UpdateClipAnnotationInput = z.infer<typeof UpdateClipAnnotationInputSchema>;

export const BrandLayoutThemePresetSchema = z.object({
  id: BrandLayoutThemeIdSchema,
  order: z.number().int().min(1).max(10),
  name: z.string().min(2).max(80),
  shortLabel: z.string().min(2).max(32),
  visualStyle: z.string().min(4).max(160),
  bestForNiches: z.string().min(4).max(160),
  primaryColorHex: HexColorSchema,
  accentColorHex: HexColorSchema,
  defaultCaptionStyle: z.enum(['hormozi_bold', 'clean_minimal', 'bilingual', 'off']),
  defaultWatermarkOpacity: z.number().min(0.1).max(1),
  defaultCtaTemplate: z.string().max(120),
  layoutTheme: BrandLayoutThemeSchema
});
export type BrandLayoutThemePreset = z.infer<typeof BrandLayoutThemePresetSchema>;

export const CreateBrandKitInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  brandTagline: z.string().trim().max(140).optional().default(''),
  primaryColorHex: HexColorSchema.default('#10B981'),
  accentColorHex: HexColorSchema.default('#F59E0B'),
  captionFontFamily: z.string().trim().min(2).max(60).default('Segoe UI'),
  defaultCaptionStyle: z.enum(['hormozi_bold', 'clean_minimal', 'bilingual', 'off']).default('hormozi_bold'),
  defaultWatermarkPos: z.enum(['top_left_safe', 'top_right_safe', 'bottom_left_safe']).default('top_left_safe'),
  defaultWatermarkOpacity: z.number().min(0.1).max(1).default(0.65),
  defaultCtaTemplate: z.string().trim().max(120).optional().default(''),
  layoutTheme: BrandLayoutThemeSchema.nullable().optional()
});
export type CreateBrandKitInput = z.infer<typeof CreateBrandKitInputSchema>;

export const UpdateBrandKitInputSchema = CreateBrandKitInputSchema.partial();
export type UpdateBrandKitInput = z.infer<typeof UpdateBrandKitInputSchema>;

export const GenerateBrandKitDraftInputSchema = z.object({
  brandName: z.string().trim().min(2, 'Isi nama channel atau brand minimal 2 karakter.').max(80),
  nichePrompt: z.string().trim().min(3, 'Jelaskan niche atau jenis konten Anda (minimal 3 karakter).').max(300),
  preferredThemeId: BrandLayoutThemeIdSchema.optional(),
  safeZonePreset: BrandSafeZonePresetSchema.optional().default('creator_standard'),
  useAi: z.boolean().optional().default(false)
});
export type GenerateBrandKitDraftInput = z.infer<typeof GenerateBrandKitDraftInputSchema>;

export const GenerateBrandKitDraftResultSchema = z.object({
  generationMode: z.enum(['local_deterministic', 'ai_byok']),
  aiFallbackNote: z.string().nullable(),
  matchedThemeId: BrandLayoutThemeIdSchema,
  matchedThemeName: z.string(),
  matchReason: z.string().max(260),
  contrastRatio: z.number().min(1).max(21),
  contrastPassAa: z.boolean(),
  draft: CreateBrandKitInputSchema.extend({
    layoutTheme: BrandLayoutThemeSchema
  })
});
export type GenerateBrandKitDraftResult = z.infer<typeof GenerateBrandKitDraftResultSchema>;

export const RetentionPolicyConfigSchema = z.object({
  staleDaysThreshold: z.number().int().min(3).max(365).default(30),
  warningDaysThreshold: z.number().int().min(1).max(180).default(14),
  publishedPruneDays: z.number().int().min(1).max(365).default(14),
  diskWarningMb: z.number().int().min(256).max(102400).default(5120)
});
export type RetentionPolicyConfig = z.infer<typeof RetentionPolicyConfigSchema>;

export const UpdateRetentionPolicyInputSchema = RetentionPolicyConfigSchema.refine(
  (p) => p.warningDaysThreshold < p.staleDaysThreshold,
  { message: 'Ambang peringatan dini harus lebih kecil daripada ambang kritis retensi.' }
);
export type UpdateRetentionPolicyInput = z.infer<typeof UpdateRetentionPolicyInputSchema>;

export const ClipRetentionActionInputSchema = z.object({
  action: z.enum(['pin', 'unpin', 'snooze']),
  snoozeDays: z.number().int().min(1).max(180).default(30)
});
export type ClipRetentionActionInput = z.infer<typeof ClipRetentionActionInputSchema>;

export const MaintenanceBulkClipsInputSchema = z.object({
  clipIds: z.array(z.string().min(1)).min(1).max(100)
});
export type MaintenanceBulkClipsInput = z.infer<typeof MaintenanceBulkClipsInputSchema>;

export const MaintenanceDeleteRawAssetsInputSchema = z.object({
  mediaAssetIds: z.array(z.string().min(1)).min(1).max(50)
});
export type MaintenanceDeleteRawAssetsInput = z.infer<typeof MaintenanceDeleteRawAssetsInputSchema>;

// =========================================================================
// M23A: Brief Capability Guard & Self-Evolving Feature Insight Radar
// =========================================================================
export const CapabilityStatusSchema = z.enum(['supported', 'partial', 'gap']);
export type CapabilityStatus = z.infer<typeof CapabilityStatusSchema>;

export const CapabilityCategorySchema = z.enum([
  'platform',
  'audio',
  'subtitle',
  'visual',
  'payout',
  'ingestion',
  'workflow'
]);
export type CapabilityCategory = z.infer<typeof CapabilityCategorySchema>;

export const InsightSeveritySchema = z.enum(['critical', 'high', 'medium', 'low']);
export type InsightSeverity = z.infer<typeof InsightSeveritySchema>;

export const InsightLifecycleStatusSchema = z.enum([
  'discovered',
  'planned',
  'in_progress',
  'shipped',
  'wont_do'
]);
export type InsightLifecycleStatus = z.infer<typeof InsightLifecycleStatusSchema>;

export const BriefContentCategorySchema = z.enum([
  'general',
  'music_live_performance',
  'podcast_talking',
  'gaming',
  'product_ugc',
  'cinema_trailer'
]);
export type BriefContentCategory = z.infer<typeof BriefContentCategorySchema>;

export const BriefCapabilityFindingSchema = z.object({
  capabilityKey: z.string().min(2).max(80),
  requirementTitle: z.string().min(2).max(160),
  category: CapabilityCategorySchema,
  status: CapabilityStatusSchema,
  severity: InsightSeveritySchema,
  briefEvidence: z.string().max(260).default(''),
  matchedSystemModule: z.string().max(120).nullable().default(null),
  systemFact: z.string().min(2).max(360),
  payoutRiskNote: z.string().max(280).default(''),
  proposedUpgrade: z.string().max(360).default('')
});
export type BriefCapabilityFinding = z.infer<typeof BriefCapabilityFindingSchema>;

export const BriefCapabilityAuditSchema = z.object({
  systemVersion: z.string().min(2).max(40),
  docsIndexedCount: z.number().int().min(0),
  detectedCategory: BriefContentCategorySchema.default('general'),
  visualSourceMode: BriefVisualSourceModeSchema.optional().default('approved_footage_only'),
  aiVisualPolicy: BriefAiVisualPolicySchema.optional().default('allowed'),
  readinessScore: z.number().int().min(0).max(100),
  readinessVerdict: z.enum(['ready', 'ready_with_caution', 'needs_upgrade']),
  supportedCount: z.number().int().min(0),
  partialCount: z.number().int().min(0),
  gapCount: z.number().int().min(0),
  summary: z.string().min(2).max(600),
  criticalPayoutWarnings: z.array(z.string().max(260)).max(6).default([]),
  findings: z.array(BriefCapabilityFindingSchema).max(20),
  analysisMode: z.enum(['hybrid_ai_docs', 'deterministic_docs']),
  auditedAt: z.string().min(8)
});
export type BriefCapabilityAudit = z.infer<typeof BriefCapabilityAuditSchema>;

export const InsightSourceCampaignSchema = z.object({
  campaignId: z.string().min(1),
  campaignTitle: z.string().min(1),
  detectedAt: z.string().min(8)
});
export type InsightSourceCampaign = z.infer<typeof InsightSourceCampaignSchema>;

export const CreateFeatureInsightInputSchema = z.object({
  capabilityKey: z.string().trim().min(2).max(80).optional(),
  title: z.string().trim().min(3).max(160),
  category: CapabilityCategorySchema.default('workflow'),
  severity: InsightSeveritySchema.default('high'),
  status: InsightLifecycleStatusSchema.default('discovered'),
  gapSummary: z.string().trim().min(5).max(500),
  proposedSolution: z.string().trim().min(5).max(600),
  targetMilestone: z.string().trim().max(40).nullable().optional(),
  userNotes: z.string().trim().max(500).nullable().optional()
});
export type CreateFeatureInsightInput = z.infer<typeof CreateFeatureInsightInputSchema>;

export const UpdateFeatureInsightInputSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  category: CapabilityCategorySchema.optional(),
  severity: InsightSeveritySchema.optional(),
  status: InsightLifecycleStatusSchema.optional(),
  gapSummary: z.string().trim().min(5).max(500).optional(),
  proposedSolution: z.string().trim().min(5).max(600).optional(),
  targetMilestone: z.string().trim().max(40).nullable().optional(),
  shippedVersion: z.string().trim().max(40).nullable().optional(),
  userNotes: z.string().trim().max(500).nullable().optional()
});
export type UpdateFeatureInsightInput = z.infer<typeof UpdateFeatureInsightInputSchema>;

// =========================================================================
// M24A: Semantic Music Video Studio (/music-studio) & Device Feasibility
// =========================================================================

export const MusicEngineOptionKeySchema = z.enum([
  'option_a_cpu',
  'option_b_still2film',
  'option_c1_local_gpu',
  'option_c2_cloud_video'
]);
export type MusicEngineOptionKey = z.infer<typeof MusicEngineOptionKeySchema>;

export const MusicProjectEngineTierSchema = z.enum([
  'option_a_cpu',
  'option_b_still2film',
  'option_c_ai_video'
]);
export type MusicProjectEngineTier = z.infer<typeof MusicProjectEngineTierSchema>;

export const MusicAudioSourceModeSchema = z.enum([
  'uploaded_audio',
  'official_sound_manual'
]);
export type MusicAudioSourceMode = z.infer<typeof MusicAudioSourceModeSchema>;

export const MusicOutputAudioModeSchema = z.enum([
  'keep_song_100',
  'mute_for_official_sound'
]);
export type MusicOutputAudioMode = z.infer<typeof MusicOutputAudioModeSchema>;

export const MusicProjectStatusSchema = z.enum([
  'draft',
  'analyzed',
  'storyboard_ready',
  'rendered'
]);
export type MusicProjectStatus = z.infer<typeof MusicProjectStatusSchema>;

export const FeasibilityVerdictSchema = z.enum([
  'recommended',
  'possible_with_caution',
  'not_recommended_cloud_only'
]);
export type FeasibilityVerdict = z.infer<typeof FeasibilityVerdictSchema>;

export const DeviceHardwareProfileSchema = z.object({
  platform: z.string(),
  arch: z.string(),
  cpuModel: z.string(),
  cpuLogicalCores: z.number().int().min(1),
  ramTotalGB: z.number().min(0.5),
  ramFreeGB: z.number().min(0),
  gpuName: z.string(),
  gpuVramMB: z.number().int().min(0),
  isCudaCapable: z.boolean(),
  diskFreeGB: z.number().min(0),
  ffmpegAvailable: z.boolean(),
  ffmpegHardwareEncoders: z.array(z.string()).default([]),
  comfyUiReachable: z.boolean(),
  comfyUiEndpoint: z.string().default('http://127.0.0.1:8188'),
  probedAt: z.string().min(8)
});
export type DeviceHardwareProfile = z.infer<typeof DeviceHardwareProfileSchema>;

export const FeasibilityPitfallSchema = z.object({
  risk: z.string().min(3).max(260),
  mitigation: z.string().min(3).max(320)
});
export type FeasibilityPitfall = z.infer<typeof FeasibilityPitfallSchema>;

export const EngineOptionFeasibilitySchema = z.object({
  optionKey: MusicEngineOptionKeySchema,
  selectableTier: MusicProjectEngineTierSchema,
  title: z.string().min(3).max(140),
  shortBadge: z.string().min(2).max(60),
  verdict: FeasibilityVerdictSchema,
  verdictLabel: z.string().min(2).max(60),
  availabilityStage: z.enum(['ready_m24a', 'renderer_m24b', 'bridge_m24c']),
  costSummary: z.string().min(2).max(180),
  minimumRequirements: z.string().min(4).max(280),
  hardwareImpact: z.string().min(4).max(420),
  renderEta: z.string().min(4).max(260),
  resultQuality: z.string().min(4).max(420),
  recommendedSettings: z.array(z.string().max(180)).max(6).default([]),
  knownPitfalls: z.array(FeasibilityPitfallSchema).max(6).default([]),
  blockedByBriefPolicy: z.boolean().default(false),
  policyBlockReason: z.string().max(260).default(''),
  aiDetailedAdvice: z.string().max(600).default('')
});
export type EngineOptionFeasibility = z.infer<typeof EngineOptionFeasibilitySchema>;

export const DeviceFeasibilityReportSchema = z.object({
  hardware: DeviceHardwareProfileSchema,
  aiVisualPolicy: BriefAiVisualPolicySchema.default('allowed'),
  recommendedDefaultOption: MusicEngineOptionKeySchema,
  executiveSummary: z.string().min(4).max(600),
  options: z.array(EngineOptionFeasibilitySchema).min(3).max(4),
  aiEnhanced: z.boolean().default(false),
  aiProviderLabel: z.string().max(120).nullable().default(null),
  generatedAt: z.string().min(8)
});
export type DeviceFeasibilityReport = z.infer<typeof DeviceFeasibilityReportSchema>;

export const MusicSongSectionSchema = z.object({
  label: z.enum(['Intro', 'Verse', 'Build-Up', 'Chorus', 'Bridge', 'Outro']),
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  energyLevel: z.enum(['low', 'medium', 'high', 'peak']),
  note: z.string().max(200).default('')
});
export type MusicSongSection = z.infer<typeof MusicSongSectionSchema>;

export const MusicBeatGridSchema = z.object({
  bpm: z.number().int().min(55).max(200),
  beatIntervalSec: z.number().positive(),
  barDurationSec: z.number().positive(),
  durationSec: z.number().positive(),
  beatTimestamps: z.array(z.number().min(0)).max(240),
  energyPeakSeconds: z.array(z.number().min(0)).max(10),
  sections: z.array(MusicSongSectionSchema).min(1).max(10),
  sourceMethod: z.enum(['ffmpeg_pcm_onset', 'manual_bpm']),
  analyzedAt: z.string().min(8)
});
export type MusicBeatGrid = z.infer<typeof MusicBeatGridSchema>;

export const ShotDirectorCameraMoveSchema = z.enum([
  'push_in',
  'pull_out',
  'tilt_up',
  'tilt_down',
  'pedestal_rise',
  'crane_reveal',
  'depth_parallax_drift',
  'static_breathing',
  'whip_vertical'
]);
export type ShotDirectorCameraMove = z.infer<typeof ShotDirectorCameraMoveSchema>;

export const MusicStoryboardShotSchema = z.object({
  shotIndex: z.number().int().min(1).max(20),
  startSec: z.number().min(0),
  endSec: z.number().positive(),
  sectionLabel: z.string().min(1).max(40),
  isFrameZeroPoster: z.boolean().default(false),
  beatAligned: z.boolean().default(true),
  cameraMove: ShotDirectorCameraMoveSchema,
  cameraLensAndFraming: z.string().min(2).max(160),
  visualSubjectPrompt: z.string().min(3).max(420),
  environmentAndLighting: z.string().min(2).max(240),
  moodColorPalette: z.string().min(2).max(140),
  lyricOrTextOverlay: z.string().max(180).default(''),
  suggestedAssetSource: z.enum(['code_canvas', 'stock_broll', 'still_25d', 'ai_video']),
  pacingNote: z.string().max(220).default('')
});
export type MusicStoryboardShot = z.infer<typeof MusicStoryboardShotSchema>;

export const MusicStoryboardSchema = z.object({
  themeConcept: z.string().min(3).max(260),
  visualStyleDirection: z.string().min(3).max(260),
  genre: z.string().min(2).max(80),
  mood: z.string().min(2).max(100),
  bpm: z.number().int().min(55).max(200),
  targetDurationSec: z.number().min(8).max(90),
  shots: z.array(MusicStoryboardShotSchema).min(2).max(12),
  generatedMode: z.enum(['byok_ai', 'deterministic_fallback']),
  generatedAt: z.string().min(8)
});
export type MusicStoryboard = z.infer<typeof MusicStoryboardSchema>;

export const MusicHookCaptionKitSchema = z.object({
  hookScore: z.number().int().min(0).max(100),
  hookVerdict: z.enum(['strong', 'solid', 'needs_punch']),
  hookScoreNotes: z.array(z.string().max(200)).max(5).default([]),
  hookVariants: z.array(z.string().min(2).max(180)).min(1).max(5),
  captionFull: z.string().min(4).max(1200),
  captionFoldPreview125: z.string().max(130),
  foldPasses125Rule: z.boolean(),
  hashtags: z.array(z.string().min(2).max(60)).max(10),
  hashtagCount: z.number().int().min(0).max(10),
  hashtagPassesCap: z.boolean(),
  antiSlopClean: z.boolean(),
  antiSlopWarnings: z.array(z.string().max(200)).max(6).default([]),
  officialSoundSyncTip: z.string().max(260).default('')
});
export type MusicHookCaptionKit = z.infer<typeof MusicHookCaptionKitSchema>;

export const CreateMusicProjectInputSchema = z.object({
  title: z.string().trim().min(2).max(140),
  campaignId: z.string().trim().min(1).nullable().optional(),
  selectedEngineTier: MusicProjectEngineTierSchema.optional().default('option_a_cpu'),
  audioSourceMode: MusicAudioSourceModeSchema.optional().default('uploaded_audio'),
  outputAudioMode: MusicOutputAudioModeSchema.optional().default('keep_song_100'),
  aiVisualPolicy: BriefAiVisualPolicySchema.optional().default('allowed'),
  officialSoundUrl: z.string().trim().max(400).nullable().optional(),
  songTitle: z.string().trim().max(140).nullable().optional(),
  artistName: z.string().trim().max(140).nullable().optional(),
  genre: z.string().trim().max(80).nullable().optional(),
  mood: z.string().trim().max(100).nullable().optional(),
  bpm: z.number().int().min(55).max(200).optional().default(120),
  lyricsText: z.string().max(8000).nullable().optional()
});
export type CreateMusicProjectInput = z.infer<typeof CreateMusicProjectInputSchema>;

export const UpdateMusicProjectInputSchema = CreateMusicProjectInputSchema.partial();
export type UpdateMusicProjectInput = z.infer<typeof UpdateMusicProjectInputSchema>;

export const AnalyzeMusicManualInputSchema = z.object({
  bpm: z.number().int().min(55).max(200).optional(),
  durationSec: z.number().min(8).max(360).optional(),
  lyricsText: z.string().max(8000).optional(),
  genre: z.string().trim().max(80).optional(),
  mood: z.string().trim().max(100).optional(),
  transcribeAudio: z.boolean().optional().default(false)
});
export type AnalyzeMusicManualInput = z.infer<typeof AnalyzeMusicManualInputSchema>;

export const GenerateMusicStoryboardInputSchema = z.object({
  targetDurationSec: z.number().min(8).max(60).optional().default(18),
  shotCount: z.number().int().min(3).max(8).optional().default(5),
  visualThemeHint: z.string().trim().max(320).optional().default(''),
  preferredStyle: z.enum([
    'cinematic_mood',
    'anime_aesthetic',
    'lyric_kinetic_minimal',
    'urban_night_neon',
    'golden_hour_folk'
  ]).optional().default('cinematic_mood'),
  selectedEngineTier: MusicProjectEngineTierSchema.optional()
});
export type GenerateMusicStoryboardInput = z.infer<typeof GenerateMusicStoryboardInputSchema>;

export const UpdateMusicStoryboardInputSchema = z.object({
  storyboard: MusicStoryboardSchema,
  hookCaptionKit: MusicHookCaptionKitSchema.optional()
});
export type UpdateMusicStoryboardInput = z.infer<typeof UpdateMusicStoryboardInputSchema>;

// M24B: Visual Assets per Shot, Local CPU/2.5D Render Config & Live Status
export const MusicShotAssetKindSchema = z.enum(['image', 'video']);
export type MusicShotAssetKind = z.infer<typeof MusicShotAssetKindSchema>;

export const MusicShotAssetSchema = z.object({
  id: z.string().min(1),
  kind: MusicShotAssetKindSchema,
  originalName: z.string().min(1).max(240),
  filePath: z.string().min(1),
  mimeType: z.string().min(1).max(120),
  sizeBytes: z.number().int().min(0),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  durationSec: z.number().min(0).nullable().default(null),
  assignedShotIndex: z.number().int().min(1).max(20).nullable().default(null),
  uploadedAt: z.string().min(8)
});
export type MusicShotAsset = z.infer<typeof MusicShotAssetSchema>;

export const AssignMusicAssetInputSchema = z.object({
  assetId: z.string().min(1),
  assignedShotIndex: z.number().int().min(1).max(20).nullable()
});
export type AssignMusicAssetInput = z.infer<typeof AssignMusicAssetInputSchema>;

export const MusicTransitionStyleSchema = z.enum([
  'fade',
  'dissolve',
  'smoothleft',
  'circleopen',
  'cut'
]);
export type MusicTransitionStyle = z.infer<typeof MusicTransitionStyleSchema>;

export const RenderMusicProjectInputSchema = z.object({
  audioStartOffsetSec: z.number().min(0).max(600).optional().default(0),
  colorGradePreset: CinemaColorGradeSchema.optional().default('cinematic_teal_orange'),
  transitionStyle: MusicTransitionStyleSchema.optional().default('fade'),
  burnInLyrics: z.boolean().optional().default(true),
  sfxPack: SfxPackModeSchema.optional().default('off'),
  sfxVolume: z.number().min(0.1).max(0.8).optional().default(0.32),
  saveToCampaignClip: z.boolean().optional().default(true),
  targetPlatform: PlatformTargetSchema.optional().default('tiktok'),
  targetCountry: z.string().trim().min(2).max(16).optional().default('ID')
});
export type RenderMusicProjectInput = z.infer<typeof RenderMusicProjectInputSchema>;

export const MusicRenderJobStateSchema = z.object({
  projectId: z.string().min(1),
  status: z.enum(['idle', 'queued', 'rendering', 'completed', 'failed']),
  progressPct: z.number().int().min(0).max(100),
  stageLabel: z.string().max(200),
  errorMessage: z.string().max(400).nullable().default(null),
  clipId: z.string().nullable().default(null),
  batchId: z.string().nullable().default(null),
  outputVideoPath: z.string().nullable().default(null),
  coverImagePath: z.string().nullable().default(null),
  renderDurationMs: z.number().int().nullable().default(null),
  updatedAt: z.string().min(8)
});
export type MusicRenderJobState = z.infer<typeof MusicRenderJobStateSchema>;

// M24C: Optional AI Visual Bridge (Free + BYOK Cloud Image, ComfyUI Guard, Cloud Video Cost Gate) & Voiceover TTS
export const AiMediaBridgeModeSchema = z.enum([
  'option_b_cloud_image',
  'option_c1_comfyui_local',
  'option_c2_cloud_video'
]);
export type AiMediaBridgeMode = z.infer<typeof AiMediaBridgeModeSchema>;

export const AiMediaProviderChoiceSchema = z.enum([
  'pollinations_free',
  'gemini',
  'openai',
  'fal',
  'comfyui_local'
]);
export type AiMediaProviderChoice = z.infer<typeof AiMediaProviderChoiceSchema>;

export const MusicGenerationReceiptSchema = z.object({
  shotIndex: z.number().int().min(1).max(20),
  mode: AiMediaBridgeModeSchema,
  provider: AiMediaProviderChoiceSchema,
  model: z.string().min(1).max(120),
  promptHash: z.string().min(4).max(64),
  assetId: z.string().min(1),
  estimatedCostUsd: z.number().min(0),
  createdAt: z.string().min(8)
});
export type MusicGenerationReceipt = z.infer<typeof MusicGenerationReceiptSchema>;

export const EstimateAiMediaInputSchema = z.object({
  mode: AiMediaBridgeModeSchema,
  provider: AiMediaProviderChoiceSchema,
  shotIndices: z.array(z.number().int().min(1).max(20)).min(1).max(12),
  forceRegenerate: z.boolean().optional().default(false),
  comfyEndpointUrl: z.string().trim().max(300).optional(),
  comfyWorkflowJson: z.string().max(120000).optional()
});
export type EstimateAiMediaInput = z.infer<typeof EstimateAiMediaInputSchema>;

export const AiMediaCostEstimateSchema = z.object({
  projectId: z.string().min(1),
  mode: AiMediaBridgeModeSchema,
  provider: AiMediaProviderChoiceSchema,
  modelLabel: z.string().min(1).max(140),
  shotsToGenerate: z.array(z.number().int().min(1).max(20)),
  shotsSkippedCached: z.array(z.number().int().min(1).max(20)),
  perShotCostUsd: z.number().min(0),
  totalEstimatedCostUsd: z.number().min(0),
  isFreeMode: z.boolean(),
  currencyNote: z.string().max(300),
  hardwareBlocked: z.boolean().default(false),
  hardwareBlockReason: z.string().max(320).default(''),
  policyBlocked: z.boolean().default(false),
  policyBlockReason: z.string().max(320).default(''),
  costApprovalToken: z.string().nullable().default(null),
  expiresAt: z.string().nullable().default(null)
});
export type AiMediaCostEstimate = z.infer<typeof AiMediaCostEstimateSchema>;

export const GenerateAiMediaInputSchema = z.object({
  mode: AiMediaBridgeModeSchema,
  provider: AiMediaProviderChoiceSchema,
  shotIndices: z.array(z.number().int().min(1).max(20)).min(1).max(12),
  forceRegenerate: z.boolean().optional().default(false),
  confirmCostApproval: z.boolean().default(false),
  costApprovalToken: z.string().trim().min(8).max(240),
  comfyEndpointUrl: z.string().trim().max(300).optional(),
  comfyWorkflowJson: z.string().max(120000).optional()
});
export type GenerateAiMediaInput = z.infer<typeof GenerateAiMediaInputSchema>;

export const ValidateComfyWorkflowInputSchema = z.object({
  workflowJson: z.string().min(2).max(120000)
});
export type ValidateComfyWorkflowInput = z.infer<typeof ValidateComfyWorkflowInputSchema>;

export const TtsProviderChoiceSchema = z.enum([
  'windows_sapi_free',
  'audio8_tts',
  'openai'
]);
export type TtsProviderChoice = z.infer<typeof TtsProviderChoiceSchema>;

export const SynthesizeMusicTtsInputSchema = z.object({
  scriptText: z.string().trim().min(3).max(2500),
  provider: TtsProviderChoiceSchema.default('windows_sapi_free'),
  voiceName: z.string().trim().max(100).optional().default('alloy'),
  speed: z.number().min(0.75).max(1.35).optional().default(1.0),
  audio8EndpointUrl: z.string().trim().max(300).optional(),
  enableOnRender: z.boolean().optional().default(true)
});
export type SynthesizeMusicTtsInput = z.infer<typeof SynthesizeMusicTtsInputSchema>;

export const ToggleMusicVoiceoverInputSchema = z.object({
  voiceoverEnabled: z.boolean(),
  voiceoverScriptText: z.string().max(2500).optional()
});
export type ToggleMusicVoiceoverInput = z.infer<typeof ToggleMusicVoiceoverInputSchema>;

export const StudioWorkspaceIdSchema = z.enum(['clipper', 'affiliate']);
export type StudioWorkspaceId = z.infer<typeof StudioWorkspaceIdSchema>;

export const PublicSuiteModuleStatusSchema = z.enum(['live', 'in_development', 'planned']);
export type PublicSuiteModuleStatus = z.infer<typeof PublicSuiteModuleStatusSchema>;

export const PublicWorkspaceCardSchema = z.object({
  id: StudioWorkspaceIdSchema,
  name: z.string().min(2).max(120),
  shortLabel: z.string().min(2).max(40),
  badge: z.string().min(2).max(60),
  status: PublicSuiteModuleStatusSchema,
  tagline: z.string().min(10).max(240),
  moneyPath: z.string().min(10).max(220),
  targetPlatforms: z.array(z.string().min(2).max(40)).min(1).max(8),
  readyFeatures: z.array(z.string().min(4).max(180)).max(12),
  upcomingFeatures: z.array(z.string().min(4).max(180)).max(12),
  loginRoute: z.string().min(1).max(80),
  homeRoute: z.string().min(1).max(80)
});
export type PublicWorkspaceCard = z.infer<typeof PublicWorkspaceCardSchema>;

export const PublicRoadmapPillarSchema = z.object({
  code: z.string().min(2).max(20),
  title: z.string().min(4).max(120),
  status: PublicSuiteModuleStatusSchema,
  statusLabel: z.string().min(2).max(40),
  workspaceScope: z.enum(['shared', 'clipper', 'affiliate']),
  summary: z.string().min(10).max(240)
});
export type PublicRoadmapPillar = z.infer<typeof PublicRoadmapPillarSchema>;

export const PublicSharedPillarSchema = z.object({
  id: z.string().min(2).max(40),
  title: z.string().min(4).max(100),
  status: PublicSuiteModuleStatusSchema,
  description: z.string().min(10).max(220)
});
export type PublicSharedPillar = z.infer<typeof PublicSharedPillarSchema>;

export const PublicSuiteOverviewSchema = z.object({
  suiteName: z.string().min(2).max(120),
  suiteTagline: z.string().min(10).max(240),
  systemVersion: z.string().min(3).max(40),
  localExecutionGuarantee: z.string().min(10).max(200),
  hardwareProfileNote: z.string().min(10).max(220),
  stats: z.object({
    liveCapabilitiesCount: z.number().int().min(0),
    docsIndexedCount: z.number().int().min(0),
    activeWorkspacesCount: z.number().int().min(0),
    inDevWorkspacesCount: z.number().int().min(0),
    supportedPlatformsCount: z.number().int().min(1)
  }),
  workspaces: z.array(PublicWorkspaceCardSchema).length(2),
  sharedPillars: z.array(PublicSharedPillarSchema).min(3).max(8),
  roadmap: z.array(PublicRoadmapPillarSchema).min(3).max(10),
  generatedAt: z.string().min(8)
});
export type PublicSuiteOverview = z.infer<typeof PublicSuiteOverviewSchema>;

// =========================================================================
// M26C: Affiliate Product Vault, Anti-Overclaim Parser & UGC Talent Vault
// =========================================================================
export const AffiliateMarketplaceSchema = z.enum([
  'tiktok_shop',
  'shopee_video',
  'tokopedia',
  'multi_marketplace'
]);
export type AffiliateMarketplace = z.infer<typeof AffiliateMarketplaceSchema>;

export const AffiliateCategorySchema = z.enum([
  'skincare_beauty',
  'fashion',
  'gadget_tech',
  'home_living',
  'food_beverage',
  'health_wellness',
  'general'
]);
export type AffiliateCategory = z.infer<typeof AffiliateCategorySchema>;

export const AffiliateProductStatusSchema = z.enum(['draft', 'ready', 'archived']);
export type AffiliateProductStatus = z.infer<typeof AffiliateProductStatusSchema>;

export const AffiliateAssetRoleSchema = z.enum([
  'product_photo',
  'product_video',
  'packaging_shot',
  'proof_screenshot'
]);
export type AffiliateAssetRole = z.infer<typeof AffiliateAssetRoleSchema>;

export const AffiliateProductAssetSchema = z.object({
  id: z.string().min(1),
  role: AffiliateAssetRoleSchema,
  originalFilename: z.string().min(1).max(200),
  relativePath: z.string().min(1).max(400),
  mimeType: z.string().min(1).max(120),
  fileSizeBytes: z.number().int().min(0),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  durationSec: z.number().min(0).nullable().optional(),
  hasAudio: z.boolean().nullable().optional(),
  uploadedAt: z.string().min(8)
});
export type AffiliateProductAsset = z.infer<typeof AffiliateProductAssetSchema>;

export const OverclaimFlagSchema = z.object({
  term: z.string().min(1).max(120),
  category: z.enum(['medical_bpom', 'absolute_guarantee', 'cross_marketplace']),
  severity: z.enum(['high', 'medium']),
  reason: z.string().min(4).max(260),
  safeRewrite: z.string().min(4).max(260)
});
export type OverclaimFlag = z.infer<typeof OverclaimFlagSchema>;

export const AffiliateHookAngleSchema = z.object({
  dayNumber: z.number().int().min(1).max(7),
  angleCode: z.enum([
    'pas_hook',
    'unboxing_demo',
    'honest_review',
    'comparison',
    'faq_objection',
    'social_proof',
    'promo_urgency'
  ]),
  angleLabel: z.string().min(2).max(80),
  hookLine: z.string().min(5).max(240),
  ctaLine: z.string().min(4).max(180)
});
export type AffiliateHookAngle = z.infer<typeof AffiliateHookAngleSchema>;

export const AffiliateProductBriefSchema = z.object({
  productSummary: z.string().min(4).max(400),
  uspPoints: z.array(z.string().min(2).max(220)).min(1).max(8),
  painPoints: z.array(z.string().min(2).max(220)).min(1).max(6),
  targetBuyer: z.string().min(2).max(220),
  discountPct: z.number().min(0).max(99).nullable().default(null),
  estimatedCommissionIdr: z.number().min(0).nullable().default(null),
  hookAngles7Days: z.array(AffiliateHookAngleSchema).length(7),
  overclaimAudit: z.object({
    riskLevel: z.enum(['safe', 'warning', 'high_risk']),
    flags: z.array(OverclaimFlagSchema).max(30),
    crossMarketplaceFlags: z.array(z.string().max(220)).max(10),
    safeSummary: z.string().max(320)
  }),
  extractionMode: z.enum(['local_deterministic', 'ai_byok']),
  parsedAt: z.string().min(8)
});
export type AffiliateProductBrief = z.infer<typeof AffiliateProductBriefSchema>;

const affiliateProductBaseShape = {
  title: z.string().trim().min(2, 'Nama produk minimal 2 karakter.').max(140),
  brandName: z.string().trim().max(100).optional().default(''),
  marketplace: AffiliateMarketplaceSchema.default('tiktok_shop'),
  category: AffiliateCategorySchema.default('general'),
  priceIdr: z.number().int().min(0).max(500_000_000).nullable().optional(),
  promoPriceIdr: z.number().int().min(0).max(500_000_000).nullable().optional(),
  commissionPct: z.number().min(0).max(100).nullable().optional(),
  productUrl: z.string().trim().max(400).nullable().optional(),
  rawDescription: z.string().trim().min(10, 'Deskripsi produk minimal 10 karakter agar bisa dianalisis.').max(8000),
  status: AffiliateProductStatusSchema.optional().default('draft')
};

export const CreateAffiliateProductInputSchema = z
  .object(affiliateProductBaseShape)
  .refine(
    (data) =>
      data.priceIdr == null ||
      data.promoPriceIdr == null ||
      data.promoPriceIdr <= data.priceIdr,
    { message: 'Harga promo tidak boleh lebih tinggi daripada harga normal.' }
  );
export type CreateAffiliateProductInput = z.infer<typeof CreateAffiliateProductInputSchema>;

export const UpdateAffiliateProductInputSchema = z
  .object({
    title: affiliateProductBaseShape.title.optional(),
    brandName: z.string().trim().max(100).optional(),
    marketplace: AffiliateMarketplaceSchema.optional(),
    category: AffiliateCategorySchema.optional(),
    priceIdr: affiliateProductBaseShape.priceIdr,
    promoPriceIdr: affiliateProductBaseShape.promoPriceIdr,
    commissionPct: affiliateProductBaseShape.commissionPct,
    productUrl: affiliateProductBaseShape.productUrl,
    rawDescription: affiliateProductBaseShape.rawDescription.optional(),
    status: AffiliateProductStatusSchema.optional()
  })
  .refine(
    (data) =>
      data.priceIdr == null ||
      data.promoPriceIdr == null ||
      data.promoPriceIdr <= data.priceIdr,
    { message: 'Harga promo tidak boleh lebih tinggi daripada harga normal.' }
  );
export type UpdateAffiliateProductInput = z.infer<typeof UpdateAffiliateProductInputSchema>;

export const UgcPersonaStyleSchema = z.enum([
  'friendly_reviewer',
  'expert_demo',
  'energetic_host',
  'soft_aesthetic'
]);
export type UgcPersonaStyle = z.infer<typeof UgcPersonaStyleSchema>;

export const UgcPoseFramingPresetSchema = z.enum([
  'close_up_face_product',
  'half_body_demo',
  'full_body_tryon',
  'hands_only_unboxing'
]);
export type UgcPoseFramingPreset = z.infer<typeof UgcPoseFramingPresetSchema>;

export const UgcLightingPresetSchema = z.enum([
  'natural_window',
  'studio_softbox',
  'warm_home',
  'crisp_daylight'
]);
export type UgcLightingPreset = z.infer<typeof UgcLightingPresetSchema>;

export const UgcVoiceProviderSchema = z.enum([
  'original_audio',
  'windows_sapi_free',
  'audio8_tts',
  'openai_tts'
]);
export type UgcVoiceProvider = z.infer<typeof UgcVoiceProviderSchema>;

export const UgcReferenceClipSchema = z.object({
  id: z.string().min(1),
  originalFilename: z.string().min(1).max(200),
  relativePath: z.string().min(1).max(400),
  mimeType: z.string().min(1).max(120),
  fileSizeBytes: z.number().int().min(0),
  durationSec: z.number().min(0).nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  hasAudio: z.boolean().nullable().optional(),
  label: z.string().max(120).optional().default('Klip Reaksi / Talking-Head'),
  uploadedAt: z.string().min(8)
});
export type UgcReferenceClip = z.infer<typeof UgcReferenceClipSchema>;

export const CreateUgcTalentInputSchema = z.object({
  name: z.string().trim().min(2, 'Nama persona minimal 2 karakter.').max(100),
  personaStyle: UgcPersonaStyleSchema.default('friendly_reviewer'),
  poseFramingPreset: UgcPoseFramingPresetSchema.default('half_body_demo'),
  lightingPreset: UgcLightingPresetSchema.default('natural_window'),
  voiceProvider: UgcVoiceProviderSchema.default('original_audio'),
  consentConfirmed: z.boolean(),
  consentNote: z.string().trim().max(260).optional().default('')
});
export type CreateUgcTalentInput = z.infer<typeof CreateUgcTalentInputSchema>;

export const UpdateUgcTalentInputSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  personaStyle: UgcPersonaStyleSchema.optional(),
  poseFramingPreset: UgcPoseFramingPresetSchema.optional(),
  lightingPreset: UgcLightingPresetSchema.optional(),
  voiceProvider: UgcVoiceProviderSchema.optional(),
  consentConfirmed: z.boolean().optional(),
  consentNote: z.string().trim().max(260).optional()
});
export type UpdateUgcTalentInput = z.infer<typeof UpdateUgcTalentInputSchema>;

// =========================================================================
// M26D: Affiliate Video Generator 3-Tier & 7-Day Sprint
// =========================================================================
export const AffiliateRenderMarketplaceSchema = z.enum([
  'tiktok_shop',
  'shopee_video',
  'tokopedia'
]);
export type AffiliateRenderMarketplace = z.infer<typeof AffiliateRenderMarketplaceSchema>;

export const AffiliateUgcTierSchema = z.enum([
  'tier1_real_ugc',
  'tier2_photo_25d',
  'tier3_cloud_avatar'
]);
export type AffiliateUgcTier = z.infer<typeof AffiliateUgcTierSchema>;

export const AffiliateLayoutModeSchema = z.enum([
  'split_screen',
  'pip_corner',
  'product_showcase_25d'
]);
export type AffiliateLayoutMode = z.infer<typeof AffiliateLayoutModeSchema>;

export const AffiliateVoiceModeSchema = z.enum([
  'talent_original_audio',
  'windows_sapi_free',
  'audio8_tts',
  'openai_tts',
  'mute_for_platform_sound'
]);
export type AffiliateVoiceMode = z.infer<typeof AffiliateVoiceModeSchema>;

export const AffiliateAngleCodeSchema = z.enum([
  'pas_hook',
  'unboxing_demo',
  'honest_review',
  'comparison',
  'faq_objection',
  'social_proof',
  'promo_urgency'
]);
export type AffiliateAngleCode = z.infer<typeof AffiliateAngleCodeSchema>;

export const CreateAffiliateVideoProjectInputSchema = z.object({
  productId: z.string().min(1),
  talentId: z.string().min(1).nullable().optional(),
  targetMarketplace: AffiliateRenderMarketplaceSchema.default('tiktok_shop'),
  angleCode: AffiliateAngleCodeSchema.default('pas_hook'),
  dayNumber: z.number().int().min(1).max(7).optional().default(1),
  ugcTier: AffiliateUgcTierSchema.default('tier1_real_ugc'),
  layoutMode: AffiliateLayoutModeSchema.default('split_screen'),
  voiceMode: AffiliateVoiceModeSchema.default('talent_original_audio'),
  sfxPackMode: SfxPackModeSchema.default('minimal_pro'),
  targetDurationSec: z.number().int().min(6).max(45).default(12),
  title: z.string().trim().min(2).max(160).optional(),
  hookText: z.string().trim().min(4).max(260).optional(),
  bodyLines: z.array(z.string().trim().min(2).max(220)).max(6).optional(),
  ctaText: z.string().trim().min(4).max(200).optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  scheduledSlot: z.string().trim().max(40).nullable().optional()
});
export type CreateAffiliateVideoProjectInput = z.infer<typeof CreateAffiliateVideoProjectInputSchema>;

export const UpdateAffiliateVideoProjectInputSchema = z.object({
  talentId: z.string().min(1).nullable().optional(),
  targetMarketplace: AffiliateRenderMarketplaceSchema.optional(),
  ugcTier: AffiliateUgcTierSchema.optional(),
  layoutMode: AffiliateLayoutModeSchema.optional(),
  voiceMode: AffiliateVoiceModeSchema.optional(),
  sfxPackMode: SfxPackModeSchema.optional(),
  targetDurationSec: z.number().int().min(6).max(45).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  hookText: z.string().trim().min(4).max(260).optional(),
  bodyLines: z.array(z.string().trim().min(2).max(220)).max(6).optional(),
  ctaText: z.string().trim().min(4).max(200).optional(),
  isApproved: z.boolean().optional()
});
export type UpdateAffiliateVideoProjectInput = z.infer<typeof UpdateAffiliateVideoProjectInputSchema>;

export const GenerateAffiliateSprintInputSchema = z.object({
  productId: z.string().min(1),
  talentId: z.string().min(1).nullable().optional(),
  targetMarketplace: AffiliateRenderMarketplaceSchema.default('tiktok_shop'),
  ugcTier: AffiliateUgcTierSchema.default('tier1_real_ugc'),
  layoutMode: AffiliateLayoutModeSchema.default('split_screen'),
  voiceMode: AffiliateVoiceModeSchema.default('talent_original_audio'),
  sfxPackMode: SfxPackModeSchema.default('minimal_pro'),
  targetDurationSec: z.number().int().min(6).max(45).default(12),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  defaultSlot: z.string().trim().max(40).optional().default('19:00-21:00 WIB')
});
export type GenerateAffiliateSprintInput = z.infer<typeof GenerateAffiliateSprintInputSchema>;

export const RenderAffiliateProjectInputSchema = z.object({
  allowComplianceOverride: z.boolean().optional().default(false)
});
export type RenderAffiliateProjectInput = z.infer<typeof RenderAffiliateProjectInputSchema>;

// =========================================================================
// M26E: Unified Virtual Team Audit & 7-Day+ Evaluation Hub (Clipper & Affiliate)
// =========================================================================
export const AuditCheckpointStageSchema = z.enum([
  'pre_flight',
  'h1',
  'h3',
  'h7',
  'h14',
  'h30'
]);
export type AuditCheckpointStage = z.infer<typeof AuditCheckpointStageSchema>;

export const AuditVerdictSchema = z.enum(['SCALE', 'ITERATE', 'KILL']);
export type AuditVerdict = z.infer<typeof AuditVerdictSchema>;

export const VirtualTeamRoleIdSchema = z.enum([
  'creative_strategist',
  'editor_qa',
  'growth_analyst',
  'revenue_manager'
]);
export type VirtualTeamRoleId = z.infer<typeof VirtualTeamRoleIdSchema>;

export const VirtualTeamRoleCardSchema = z.object({
  roleId: VirtualTeamRoleIdSchema,
  roleTitle: z.string().min(2).max(100),
  score: z.number().int().min(0).max(100),
  status: z.enum(['pass', 'warn', 'fail']),
  headline: z.string().min(4).max(200),
  findings: z.array(z.string().min(2).max(260)).min(1).max(6),
  recommendation: z.string().min(4).max(260)
});
export type VirtualTeamRoleCard = z.infer<typeof VirtualTeamRoleCardSchema>;

export const RunVirtualTeamAuditInputSchema = z.object({
  workspaceType: StudioWorkspaceIdSchema,
  entityId: z.string().min(1),
  checkpointStage: AuditCheckpointStageSchema.default('h3'),
  views: z.number().int().min(0).max(500_000_000).optional().default(0),
  stayedToWatchPct: z.number().min(0).max(100).nullable().optional(),
  engagementRatePct: z.number().min(0).max(100).nullable().optional(),
  productClicks: z.number().int().min(0).max(50_000_000).optional().default(0),
  ordersCount: z.number().int().min(0).max(10_000_000).optional().default(0),
  gmvIdr: z.number().int().min(0).max(500_000_000_000).optional().default(0),
  estimatedCpmUsd: z.number().min(0).max(500).nullable().optional(),
  notes: z.string().trim().max(600).nullable().optional(),
  useAi: z.boolean().optional().default(false)
});
export type RunVirtualTeamAuditInput = z.infer<typeof RunVirtualTeamAuditInputSchema>;

export const SpawnNextSprintFromAuditInputSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  defaultSlot: z.string().trim().max(40).optional().default('19:00-21:00 WIB')
});
export type SpawnNextSprintFromAuditInput = z.infer<typeof SpawnNextSprintFromAuditInputSchema>;

// =========================================================================
// M26F: Smart Paste & Pre-Sanitizer Auto-Fill Produk Affiliate
// =========================================================================
export const AutofillAffiliateFieldKeySchema = z.enum([
  'title',
  'brandName',
  'marketplace',
  'category',
  'priceIdr',
  'promoPriceIdr',
  'commissionPct',
  'productUrl',
  'rawDescription'
]);
export type AutofillAffiliateFieldKey = z.infer<typeof AutofillAffiliateFieldKeySchema>;

export const AutofillAffiliateProductInputSchema = z.object({
  rawInput: z.string().trim().min(10, 'Tempel minimal 10 karakter teks atau kode HTML halaman produk.').max(520_000, 'Teks terlalu besar (maks 500 KB). Salin bagian area utama produk saja.'),
  useAi: z.boolean().optional().default(false),
  preferredMarketplace: AffiliateMarketplaceSchema.optional()
});
export type AutofillAffiliateProductInput = z.infer<typeof AutofillAffiliateProductInputSchema>;

export const AutofillAffiliateInsightSchema = z.object({
  field: z.union([AutofillAffiliateFieldKeySchema, z.literal('general')]),
  severity: z.enum(['info', 'warn', 'missing']),
  message: z.string().min(4).max(320)
});
export type AutofillAffiliateInsight = z.infer<typeof AutofillAffiliateInsightSchema>;

export const AutofillAffiliateProductResultSchema = z.object({
  extractionMode: z.enum(['local_deterministic', 'ai_byok']),
  aiFallbackNote: z.string().nullable(),
  sanitizationStats: z.object({
    rawChars: z.number().int().min(0),
    sanitizedChars: z.number().int().min(0),
    reductionPct: z.number().min(0).max(100),
    detectedInputKind: z.enum(['devtools_html', 'plain_text', 'mixed_html_text']),
    jsonLdRescued: z.boolean(),
    estimatedTokensSaved: z.number().int().min(0)
  }),
  fields: z.object({
    title: z.string().max(180),
    brandName: z.string().max(120),
    marketplace: AffiliateMarketplaceSchema,
    category: AffiliateCategorySchema,
    priceIdr: z.number().int().min(0).nullable(),
    promoPriceIdr: z.number().int().min(0).nullable(),
    commissionPct: z.number().min(0).max(95).nullable(),
    productUrl: z.string().max(500),
    rawDescription: z.string().max(12000)
  }),
  filledFields: z.array(AutofillAffiliateFieldKeySchema),
  missingFields: z.array(
    z.object({
      field: AutofillAffiliateFieldKeySchema,
      label: z.string().min(2).max(80),
      reason: z.string().min(4).max(260)
    })
  ),
  insights: z.array(AutofillAffiliateInsightSchema),
  referenceImageUrls: z.array(z.string().max(600)).max(6),
  overclaimPreview: z.object({
    riskLevel: z.enum(['safe', 'warning', 'high_risk']),
    safeSummary: z.string().max(320),
    flagCount: z.number().int().min(0)
  }),
  sanitizedPreviewText: z.string().max(4000)
});
export type AutofillAffiliateProductResult = z.infer<typeof AutofillAffiliateProductResultSchema>;

// ==========================================
// M27: AI Strategy Recommender & Multi-Variant Auto-Config (Matriks Target Audiens)
// ==========================================

export const StrategyRecommendationInputSchema = z.object({
  requestedCount: z.number().int().min(1).max(10).optional().default(4),
  useAi: z.boolean().optional().default(false),
  currentPlatform: PlatformTargetSchema.optional()
});
export type StrategyRecommendationInput = z.infer<typeof StrategyRecommendationInputSchema>;

export const StrategyScoreBreakdownSchema = z.object({
  briefFit: z.number().int().min(0).max(30),
  mediaFit: z.number().int().min(0).max(30),
  retentionAudioFit: z.number().int().min(0).max(25),
  performanceMemoryFit: z.number().int().min(0).max(15)
});
export type StrategyScoreBreakdown = z.infer<typeof StrategyScoreBreakdownSchema>;

export const StrategyRecommendationItemSchema = z.object({
  id: z.string().min(2).max(80),
  rank: z.number().int().min(1).max(10),
  strategyLabel: z.string().min(3).max(120),
  badgeTag: z.string().min(2).max(40),
  scoreTotal: z.number().int().min(0).max(100),
  scoreBreakdown: StrategyScoreBreakdownSchema,
  reasoning: z.string().min(8).max(420),
  hookIdea: z.string().min(4).max(200),
  warnings: z.array(z.string().max(220)).max(4).default([]),
  targetConfig: TargetConfigSchema
});
export type StrategyRecommendationItem = z.infer<typeof StrategyRecommendationItemSchema>;

export const StrategyRecommendationResultSchema = z.object({
  analysisMode: z.enum(['local_deterministic', 'ai_byok']),
  aiFallbackNote: z.string().nullable(),
  diagnosticSummary: z.string().min(8).max(420),
  dataSignals: z.object({
    hasBrief: z.boolean(),
    rawVideoCount: z.number().int().min(0),
    dialogueVideoCount: z.number().int().min(0),
    visualOnlyVideoCount: z.number().int().min(0),
    dominantAspect: z.enum(['vertical_9_16', 'horizontal_16_9', 'mixed']),
    detectedCountry: z.string().min(2).max(10),
    detectedLanguage: z.enum(['en', 'id']),
    strictLiveAudio: z.boolean(),
    hasPerformanceLogs: z.boolean(),
    hasEarlyDropSignal: z.boolean(),
    avgPastWatchTimeSec: z.number().nullable(),
    seoKeywords: z.array(z.string().max(50)).max(8)
  }),
  globalWarnings: z.array(z.string().max(260)).max(5),
  recommendations: z.array(StrategyRecommendationItemSchema).min(1).max(10)
});
export type StrategyRecommendationResult = z.infer<typeof StrategyRecommendationResultSchema>;

export const BatchStoredTargetConfigSchema = TargetConfigSchema.extend({
  variantTargetConfigs: z.array(TargetConfigSchema).max(10).optional()
});
export type BatchStoredTargetConfig = z.infer<typeof BatchStoredTargetConfigSchema>;

export type ServiceResult<T> =
  | { ok: true; data: T; meta?: Record<string, unknown> }
  | { ok: false; code: string; message: string; statusCode: number; details?: unknown };

export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  error: { code: string; message: string; details?: unknown } | null;
  meta?: Record<string, unknown>;
}
