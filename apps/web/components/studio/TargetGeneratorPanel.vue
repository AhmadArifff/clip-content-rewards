<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import {
  isExternalVisualBlockedByRulebook,
  type BrandLayoutTheme,
  type BriefRulebook,
  type MemeClipAssetDto,
  type SfxPresetId,
  type StrategyRecommendationItem,
  type StrategyRecommendationResult,
  type TargetConfig
} from '@clip/shared';
import {
  Sparkles,
  Calculator,
  BookmarkPlus,
  Play,
  Globe2,
  Film,
  Volume2,
  Cpu,
  CheckCircle2,
  AlertTriangle,
  Wand2,
  Layers,
  ShieldAlert,
  FolderPlus
} from 'lucide-vue-next';
import { apiRequest } from '~/composables/useApi';
import MemeVaultModal from '~/components/studio/MemeVaultModal.vue';

interface MasterPresetRow {
  id: string;
  category: string;
  code: string;
  labelId: string;
  config: Record<string, unknown>;
}

interface TargetProfileRow {
  id: string;
  profileName: string;
  description: string | null;
  targetConfig: TargetConfig;
}

interface ReferencePacingRow {
  id: string;
  name: string;
  shotCount: number;
  avgShotDurationSec: number;
  cutsPerMinute: number;
  estimatedBpm: number;
}

interface BrandKitOption {
  id: string;
  name: string;
  primaryColorHex: string;
  accentColorHex: string;
  captionFontFamily: string;
  defaultCaptionStyle: 'hormozi_bold' | 'clean_minimal' | 'bilingual' | 'off';
  hasLogo: boolean;
  layoutTheme?: BrandLayoutTheme | null;
}

interface EstimateResult {
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedTotalTokens: number;
  estimatedRenderSeconds: number;
  hasActiveBrainKey: boolean;
  activeBrainProvider: string | null;
}

const props = defineProps<{
  campaignId: string;
  hasRawVideo: boolean;
  rawVideoCount?: number;
  watermarks: Array<{ id: string; originalFilename: string }>;
  briefRulebook?: BriefRulebook | null;
}>();

const router = useRouter();

const presets = ref<MasterPresetRow[]>([]);
const profiles = ref<TargetProfileRow[]>([]);
const pacingProfiles = ref<ReferencePacingRow[]>([]);
const brandKits = ref<BrandKitOption[]>([]);
const memeClips = ref<MemeClipAssetDto[]>([]);
const showMemeVaultModal = ref(false);
const selectedProfileId = ref('');
const newProfileName = ref('');
const savingProfile = ref(false);

const estimating = ref(false);
const estimate = ref<EstimateResult | null>(null);
const startingBatch = ref(false);
const errorMsg = ref('');
const infoMsg = ref('');

// M27: AI & Local Viral Strategy Recommender State
const recBusy = ref<'idle' | 'local' | 'ai'>('idle');
const recResult = ref<StrategyRecommendationResult | null>(null);
const recError = ref('');
const appliedStrategyId = ref<string | null>(null);
const selectedMultiStrategyIds = ref<string[]>([]);
let suppressCountryWatcher = false;

const config = ref<TargetConfig>({
  platform: 'tiktok',
  countryCode: 'ID',
  languageStyle: 'Bahasa Indonesia Santai',
  ageGroup: '18-24',
  genderFocus: 'all',
  personaNiche: 'Kreator & Pekerja Muda',
  controversyLevel: 'hot_take',
  hookType: 'curiosity_gap',
  emotionalTrigger: 'FOMO / Rasa Penasaran',
  primaryKpi: 'watch_time',
  editingStyle: 'fast_cut_retention',
  framingMode: 'fit_blur_bg',
  captionStyle: 'hormozi_bold',
  captionOverlapMode: 'auto_skip_embedded',
  initialAudioMode: 'ducking_20',
  batchDiversityMode: 'distinct_moments',
  clipEndingMode: 'complete_story',
  editAssemblyMode: 'cinema_remix',
  colorGrade: 'viral_high_contrast',
  enableCinemaTransitions: true,
  sfxPack: 'off',
  memeClipIds: [],
  aiVisualInsertMode: 'off',
  batchCount: 3,
  referencePacingId: null,
  brandKitId: null,
  supportingAssets: {
    watermarkAssetId: null,
    outroAssetId: null
  }
});

const COUNTRY_DEFAULT_LANGUAGE_MAP: Record<string, string> = {
  ID: 'Bahasa Indonesia Santai',
  US: 'English (US Casual & Punchy)',
  UK: 'English (UK Conversational)',
  AU: 'English (AU Casual)',
  CA: 'English (North America Casual)',
  SG: 'English (International Clean)',
  MY: 'English (International Clean)',
  GLOBAL: 'English (International Viral)'
};

const isInternationalTarget = computed(() => config.value.countryCode.toUpperCase() !== 'ID');
const isStrictLiveAudioBrief = computed(() => props.briefRulebook?.audioPolicy === 'strict_keep_original');
const isMemeBlockedByBrief = computed(() => isExternalVisualBlockedByRulebook(props.briefRulebook));
const isSfxLockedOff = computed(
  () => isStrictLiveAudioBrief.value || config.value.initialAudioMode === 'mute_for_platform_sound'
);
const playingSfxId = ref<SfxPresetId | null>(null);
let previewAudioEl: HTMLAudioElement | null = null;

function playSfxPreview(presetId: SfxPresetId) {
  if (typeof window === 'undefined') return;
  try {
    if (previewAudioEl) {
      previewAudioEl.pause();
      previewAudioEl = null;
    }
    const audio = new Audio(`/api/sfx/preview/${presetId}`);
    playingSfxId.value = presetId;
    audio.onended = () => {
      if (playingSfxId.value === presetId) playingSfxId.value = null;
    };
    audio.onerror = () => {
      if (playingSfxId.value === presetId) playingSfxId.value = null;
    };
    previewAudioEl = audio;
    void audio.play().catch(() => {
      if (playingSfxId.value === presetId) playingSfxId.value = null;
    });
  } catch {
    playingSfxId.value = null;
  }
}

watch(isSfxLockedOff, (locked) => {
  if (locked) {
    config.value.sfxPack = 'off';
  }
});

watch(isMemeBlockedByBrief, (blocked) => {
  if (blocked) {
    if ((config.value.memeClipIds?.length ?? 0) > 0) {
      config.value.memeClipIds = [];
    }
    config.value.aiVisualInsertMode = 'off';
  }
}, { immediate: true });

function toggleMemeClip(id: string) {
  if (isMemeBlockedByBrief.value) return;
  const current = [...(config.value.memeClipIds ?? [])];
  const idx = current.indexOf(id);
  if (idx >= 0) {
    current.splice(idx, 1);
  } else if (current.length < 4) {
    current.push(id);
  }
  config.value.memeClipIds = current;
}

watch(
  () => props.briefRulebook,
  (rb) => {
    if (!rb) return;
    if (rb.audioPolicy === 'strict_keep_original') {
      config.value.initialAudioMode = 'original_normalized';
    }
    if (rb.contentCategory === 'music_live_performance' && rb.onScreenTextRule?.required) {
      config.value.captionStyle = 'off';
    }
  },
  { immediate: true }
);

watch(
  () => config.value.countryCode,
  (nextCode) => {
    if (suppressCountryWatcher) return;
    const upper = (nextCode || 'ID').toUpperCase();
    config.value.languageStyle = COUNTRY_DEFAULT_LANGUAGE_MAP[upper] ?? 'English (International)';
    if (upper !== 'ID' && config.value.personaNiche === 'Kreator & Pekerja Muda') {
      config.value.personaNiche = 'Young Creators & Professionals';
    } else if (upper === 'ID' && config.value.personaNiche === 'Young Creators & Professionals') {
      config.value.personaNiche = 'Kreator & Pekerja Muda';
    }
  }
);

const AUDIO_MODE_SHORT: Record<TargetConfig['initialAudioMode'], string> = {
  original_normalized: 'Audio 100% (-14 LUFS)',
  ducking_20: 'Ducking 20%',
  mute_for_platform_sound: 'Mute 0% (Sound Viral)'
};

const FRAMING_SHORT: Record<TargetConfig['framingMode'], string> = {
  center_crop: 'Center Crop 9:16',
  auto_face_track: 'Auto-Track Wajah',
  fit_blur_bg: 'Fit + Blur',
  split_screen: 'Split-Screen'
};

const SFX_SHORT: Record<string, string> = {
  off: 'SFX Mati',
  minimal_pro: 'SFX Minimal Pro',
  energetic_shorts: 'SFX Shorts Energik',
  cinematic_build: 'SFX Sinematik',
  viral_meme_comedy: 'SFX Viral Meme',
  sales_hype_promo: 'SFX Promo Hype'
};

const HOOK_TYPE_SHORT: Record<string, string> = {
  curiosity_gap: 'Curiosity Gap',
  bold_claim: 'Pernyataan Tegas',
  pattern_interrupt: 'Pattern Interrupt',
  pain_point: 'Sentuh Masalah',
  myth_busting: 'Bongkar Mitos',
  listicle_countdown: '3 Poin Cepat'
};

const KPI_SHORT: Record<TargetConfig['primaryKpi'], string> = {
  watch_time: 'Tonton Penuh / Loop',
  comments: 'Pancing Komentar',
  shares: 'Share & Save',
  clicks: 'Klik / Konversi'
};

const selectedMultiStrategies = computed<StrategyRecommendationItem[]>(() => {
  if (!recResult.value || selectedMultiStrategyIds.value.length === 0) return [];
  const chosen = new Set(selectedMultiStrategyIds.value);
  return recResult.value.recommendations.filter((r) => chosen.has(r.id));
});

const isMultiStrategyActive = computed(() => selectedMultiStrategies.value.length >= 2);

async function handleRecommendStrategies(useAi: boolean) {
  if (!props.hasRawVideo) {
    recError.value = 'Unggah minimal 1 video mentah terlebih dahulu untuk menganalisis settingan optimal.';
    return;
  }
  recBusy.value = useAi ? 'ai' : 'local';
  recError.value = '';
  try {
    const count = Math.max(1, Math.min(10, Number(config.value.batchCount) || 4));
    const res = await apiRequest<StrategyRecommendationResult>(
      `/api/campaigns/${props.campaignId}/batches/recommend-strategies`,
      {
        method: 'POST',
        body: JSON.stringify({
          requestedCount: count,
          useAi,
          currentPlatform: config.value.platform
        })
      }
    );
    if (res.data) {
      recResult.value = res.data;
      appliedStrategyId.value = null;
      selectedMultiStrategyIds.value = [];
    }
  } catch (err) {
    recError.value = err instanceof Error ? err.message : 'Gagal menganalisis rekomendasi strategi settingan.';
  } finally {
    recBusy.value = 'idle';
  }
}

async function applyRecommendedStrategy(item: StrategyRecommendationItem) {
  suppressCountryWatcher = true;
  config.value = {
    ...item.targetConfig,
    batchCount: config.value.batchCount,
    supportingAssets: {
      watermarkAssetId: item.targetConfig.supportingAssets?.watermarkAssetId ?? config.value.supportingAssets?.watermarkAssetId ?? null,
      outroAssetId: config.value.supportingAssets?.outroAssetId ?? null
    }
  };
  appliedStrategyId.value = item.id;
  infoMsg.value = `Strategi #${item.rank} "${item.strategyLabel}" (Skor ${item.scoreTotal}/100) otomatis diterapkan ke formulir! Silakan review atau ubah seperlunya sebelum Generate.`;
  await nextTick();
  suppressCountryWatcher = false;
}

function toggleMultiStrategySelection(id: string) {
  if (selectedMultiStrategyIds.value.includes(id)) {
    selectedMultiStrategyIds.value = selectedMultiStrategyIds.value.filter((x) => x !== id);
  } else {
    selectedMultiStrategyIds.value = [...selectedMultiStrategyIds.value, id];
  }
}

function selectAllRecommendedStrategies() {
  if (!recResult.value) return;
  selectedMultiStrategyIds.value = recResult.value.recommendations.map((r) => r.id);
}

function clearMultiStrategySelection() {
  selectedMultiStrategyIds.value = [];
}

function scorePillClass(score: number): string {
  if (score >= 85) return 'studio-badge-ok';
  if (score >= 70) return 'studio-badge-warn';
  return 'studio-badge-err';
}

const byCat = (cat: string) => computed(() => presets.value.filter((p) => p.category === cat));
const countries = byCat('country');
const ageGroups = byCat('age_group');
const editingStyles = byCat('editing_style');
const hookTypes = byCat('hook_type');
const controversyLevels = byCat('controversy_level');
const framingModes = byCat('framing_mode');

const watermarkAssetId = computed({
  get: () => config.value.supportingAssets?.watermarkAssetId ?? '',
  set: (val: string) => {
    config.value.supportingAssets = {
      ...(config.value.supportingAssets ?? {}),
      watermarkAssetId: val || null
    };
  }
});

const referencePacingId = computed({
  get: () => config.value.referencePacingId ?? '',
  set: (val: string) => {
    config.value.referencePacingId = val || null;
  }
});

const selectedBrandKit = computed(() =>
  brandKits.value.find((k) => k.id === config.value.brandKitId) ?? null
);

const brandKitId = computed({
  get: () => config.value.brandKitId ?? '',
  set: (val: string) => {
    config.value.brandKitId = val || null;
    const found = brandKits.value.find((k) => k.id === val);
    if (found) {
      config.value.captionStyle = found.defaultCaptionStyle;
      if (found.layoutTheme?.recommendedColorGrade) {
        config.value.colorGrade = found.layoutTheme.recommendedColorGrade;
      }
    }
  }
});

async function loadMemeClips() {
  try {
    const res = await apiRequest<MemeClipAssetDto[]>('/api/meme-vault');
    memeClips.value = res.data ?? [];
    const validIds = new Set(memeClips.value.map((m) => m.id));
    config.value.memeClipIds = (config.value.memeClipIds ?? []).filter((id) => validIds.has(id));
  } catch {
    // Tetap aman bila gagal muat
  }
}

async function loadPresetsAndProfiles() {
  try {
    const [pRes, profRes, pacingRes, kitsRes, memesRes] = await Promise.all([
      apiRequest<MasterPresetRow[]>('/api/presets?active=true'),
      apiRequest<TargetProfileRow[]>('/api/target-profiles'),
      apiRequest<ReferencePacingRow[]>('/api/pacing-profiles'),
      apiRequest<BrandKitOption[]>('/api/brand-kits'),
      apiRequest<MemeClipAssetDto[]>('/api/meme-vault')
    ]);
    presets.value = pRes.data ?? [];
    profiles.value = profRes.data ?? [];
    pacingProfiles.value = pacingRes.data ?? [];
    brandKits.value = kitsRes.data ?? [];
    memeClips.value = memesRes.data ?? [];
  } catch {
    // Tetap gunakan default aman
  }
}

function applySelectedProfile() {
  const found = profiles.value.find((p) => p.id === selectedProfileId.value);
  if (found) {
    config.value = {
      ...found.targetConfig,
      captionOverlapMode: found.targetConfig.captionOverlapMode ?? 'auto_skip_embedded',
      clipEndingMode: found.targetConfig.clipEndingMode ?? 'complete_story',
      editAssemblyMode: found.targetConfig.editAssemblyMode ?? 'cinema_remix',
      colorGrade: found.targetConfig.colorGrade ?? 'viral_high_contrast',
      enableCinemaTransitions: found.targetConfig.enableCinemaTransitions ?? true,
      sfxPack: isSfxLockedOff.value ? 'off' : (found.targetConfig.sfxPack ?? 'off'),
      supportingAssets: config.value.supportingAssets
    };
    infoMsg.value = `Profil "${found.profileName}" dimuat ke formulir.`;
  }
}

async function handleSaveProfile() {
  if (!newProfileName.value.trim()) return;
  savingProfile.value = true;
  errorMsg.value = '';
  try {
    const res = await apiRequest<TargetProfileRow>('/api/target-profiles', {
      method: 'POST',
      body: JSON.stringify({
        profileName: newProfileName.value.trim(),
        description: `${config.value.countryCode} | ${config.value.ageGroup} | ${config.value.controversyLevel}`,
        targetConfig: config.value,
        isDefault: false
      })
    });
    newProfileName.value = '';
    infoMsg.value = `Profil target "${res.data?.profileName}" tersimpan untuk campaign selanjutnya.`;
    await loadPresetsAndProfiles();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal menyimpan profil target.';
  } finally {
    savingProfile.value = false;
  }
}

async function handleEstimate() {
  estimating.value = true;
  errorMsg.value = '';
  try {
    const cfgForEstimate = isMultiStrategyActive.value
      ? { ...selectedMultiStrategies.value[0].targetConfig, batchCount: selectedMultiStrategies.value.length }
      : config.value;
    const res = await apiRequest<EstimateResult>(`/api/campaigns/${props.campaignId}/batches/estimate`, {
      method: 'POST',
      body: JSON.stringify({ targetConfig: cfgForEstimate })
    });
    estimate.value = res.data;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal menghitung estimasi.';
  } finally {
    estimating.value = false;
  }
}

async function handleStartGenerate() {
  startingBatch.value = true;
  errorMsg.value = '';
  try {
    const safeMemeIds = isMemeBlockedByBrief.value ? [] : (config.value.memeClipIds ?? []);
    const safeAiVisualMode = isMemeBlockedByBrief.value ? 'off' : (config.value.aiVisualInsertMode ?? 'off');
    const multiConfigs = isMultiStrategyActive.value
      ? selectedMultiStrategies.value.map((item) => ({
          ...item.targetConfig,
          memeClipIds: safeMemeIds,
          aiVisualInsertMode: safeAiVisualMode,
          batchCount: selectedMultiStrategies.value.length
        }))
      : undefined;
    const primaryCfg = multiConfigs
      ? { ...multiConfigs[0], batchCount: multiConfigs.length }
      : { ...config.value, memeClipIds: safeMemeIds, aiVisualInsertMode: safeAiVisualMode };
    const res = await apiRequest<{ id: string }>(`/api/campaigns/${props.campaignId}/batches`, {
      method: 'POST',
      body: JSON.stringify({
        targetConfig: primaryCfg,
        targetProfileId: selectedProfileId.value || null,
        variantTargetConfigs: multiConfigs
      })
    });
    if (res.data?.id) {
      await router.push(`/campaigns/${props.campaignId}/batches/${res.data.id}`);
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal memulai batch generate.';
  } finally {
    startingBatch.value = false;
  }
}

onMounted(loadPresetsAndProfiles);
</script>

<template>
  <section class="studio-card p-5 md:p-6 space-y-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div class="flex items-center gap-2">
          <Sparkles class="w-5 h-5" style="color: var(--accent-bg);" />
          <h2 class="studio-heading text-lg md:text-xl font-bold">
            3. Matriks Target Audiens & Generator Multi-Varian
          </h2>
        </div>
        <p class="text-xs studio-muted mt-0.5">
          Atur target negara, usia, personalisasi, kontroversi, framing 9:16, dan mode audio untuk mencetak banyak variasi sekaligus.
        </p>
      </div>

      <!-- Muat / Simpan Profil Target Reusable -->
      <div class="flex flex-wrap items-center gap-2">
        <select
          v-model="selectedProfileId"
          aria-label="Muat profil target tersimpan"
          class="studio-input text-xs w-48"
          @change="applySelectedProfile"
        >
          <option value="">Muat Profil Target...</option>
          <option v-for="prof in profiles" :key="prof.id" :value="prof.id">
            {{ prof.profileName }}
          </option>
        </select>
        <input
          v-model="newProfileName"
          type="text"
          placeholder="Nama profil baru..."
          class="studio-input text-xs w-40"
        />
        <button
          type="button"
          class="studio-btn-secondary text-xs"
          :disabled="savingProfile || !newProfileName.trim()"
          @click="handleSaveProfile"
        >
          <BookmarkPlus class="w-4 h-4" />
          <span>Simpan Profil</span>
        </button>
      </div>
    </div>

    <div v-if="errorMsg" class="p-3 rounded text-xs font-semibold studio-badge-err">{{ errorMsg }}</div>
    <div v-if="infoMsg" class="p-3 rounded text-xs font-semibold studio-badge-ok">{{ infoMsg }}</div>

    <!-- M27: Panel Analisis & Rekomendasi Strategi Settingan Viral (Berbasis Brief, Video Mentah & Riwayat Performa) -->
    <div
      class="p-4 rounded space-y-3.5 text-xs"
      style="background: var(--bg-elevated); border: 1px dashed var(--accent-bg);"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1 max-w-2xl">
          <p class="font-bold inline-flex items-center gap-1.5 text-sm">
            <Wand2 class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
            <span>Analisis &amp; Rekomendasi Settingan Viral Otomatis ({{ config.batchCount }} Opsi Berskor)</span>
          </p>
          <p class="studio-muted leading-relaxed">
            Sistem memindai <strong>Brief</strong>, <strong>rasio &amp; transkrip video mentah</strong>, serta <strong>riwayat autopsi performa</strong> untuk menyusun {{ config.batchCount }} strategi settingan terbaik berurutan dari skor prediksi viral tertinggi. Klik 1 kartu untuk auto-isi formulir, atau centang beberapa kartu untuk <strong>Generate Multi-Strategi</strong> sekaligus!
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            class="studio-btn-secondary !min-h-[38px] text-xs"
            :disabled="!hasRawVideo || recBusy !== 'idle'"
            @click="handleRecommendStrategies(false)"
          >
            <Cpu class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
            <span>{{ recBusy === 'local' ? 'Menganalisis...' : `Analisis Cepat ($0 Lokal)` }}</span>
          </button>
          <button
            type="button"
            class="studio-btn-primary !min-h-[38px] text-xs"
            :disabled="!hasRawVideo || recBusy !== 'idle'"
            @click="handleRecommendStrategies(true)"
          >
            <Sparkles class="w-3.5 h-3.5" />
            <span>{{ recBusy === 'ai' ? 'Menyusun Strategi AI...' : `Analisis Settingan via AI BYOK` }}</span>
          </button>
        </div>
      </div>

      <div v-if="recError" class="p-2.5 rounded studio-badge-err font-semibold" role="alert">
        {{ recError }}
      </div>

      <!-- Hasil Analisis & Daftar Kartu Rekomendasi -->
      <div v-if="recResult" class="space-y-3 pt-2.5" style="border-top: 1px solid var(--border-color);">
        <!-- Ringkasan Sinyal Data -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            <span class="px-2 py-0.5 rounded font-bold studio-badge-ok">
              {{ recResult.analysisMode === 'ai_byok' ? 'Mode: AI BYOK + Guardrail Lokal' : 'Mode: Analisis Lokal ($0)' }}
            </span>
            <span class="px-2 py-0.5 rounded font-semibold" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
              Target: {{ recResult.dataSignals.detectedCountry }} ({{ recResult.dataSignals.detectedLanguage.toUpperCase() }})
            </span>
            <span class="px-2 py-0.5 rounded font-semibold" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
              Video: {{ recResult.dataSignals.rawVideoCount }} file ({{ recResult.dataSignals.dialogueVideoCount }} dialog / {{ recResult.dataSignals.visualOnlyVideoCount }} B-roll)
            </span>
            <span class="px-2 py-0.5 rounded font-semibold" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
              Rasio: {{ recResult.dataSignals.dominantAspect === 'vertical_9_16' ? '9:16 Vertikal' : recResult.dataSignals.dominantAspect === 'horizontal_16_9' ? '16:9 Horizontal' : 'Campuran' }}
            </span>
            <span v-if="recResult.dataSignals.hasEarlyDropSignal" class="px-2 py-0.5 rounded font-bold studio-badge-warn">
              Sinyal Drop Awal Terdeteksi (Mode Anti-Drop Aktif)
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <button
              v-if="recResult.recommendations.length >= 2 && selectedMultiStrategyIds.length < recResult.recommendations.length"
              type="button"
              class="px-2 py-1 rounded text-[11px] font-semibold studio-btn-secondary !min-h-[28px]"
              @click="selectAllRecommendedStrategies"
            >
              <Layers class="w-3 h-3" />
              <span>Pilih Semua ({{ recResult.recommendations.length }}) untuk Multi-Strategi</span>
            </button>
            <button
              v-if="selectedMultiStrategyIds.length > 0"
              type="button"
              class="px-2 py-1 rounded text-[11px] font-semibold studio-btn-secondary !min-h-[28px]"
              @click="clearMultiStrategySelection"
            >
              <span>Reset Multi-Strategi ({{ selectedMultiStrategyIds.length }})</span>
            </button>
          </div>
        </div>

        <p class="leading-relaxed" style="color: var(--fg-primary);">{{ recResult.diagnosticSummary }}</p>

        <div v-if="recResult.aiFallbackNote" class="p-2 rounded studio-badge-warn text-[11px] font-medium">
          {{ recResult.aiFallbackNote }}
        </div>

        <div v-if="recResult.globalWarnings.length > 0" class="p-2.5 rounded studio-badge-warn space-y-1 text-[11px]">
          <p class="font-bold inline-flex items-center gap-1">
            <AlertTriangle class="w-3.5 h-3.5 shrink-0" />
            <span>Catatan Penting Analisis:</span>
          </p>
          <ul class="list-disc pl-4 space-y-0.5">
            <li v-for="(gw, idx) in recResult.globalWarnings" :key="idx">{{ gw }}</li>
          </ul>
        </div>

        <!-- Grid Kartu Strategi -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <article
            v-for="item in recResult.recommendations"
            :key="item.id"
            class="p-3.5 rounded space-y-2.5 transition-all"
            :style="{
              background: 'var(--bg-surface)',
              border:
                appliedStrategyId === item.id || selectedMultiStrategyIds.includes(item.id)
                  ? '2px solid var(--accent-bg)'
                  : '1px solid var(--border-color)'
            }"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="space-y-0.5 min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="px-1.5 py-0.5 rounded font-mono font-bold text-[10px]" style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);">
                    #{{ item.rank }}
                  </span>
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                    {{ item.badgeTag }}
                  </span>
                  <span v-if="appliedStrategyId === item.id" class="px-1.5 py-0.5 rounded text-[10px] font-bold studio-badge-ok">
                    Aktif di Form
                  </span>
                </div>
                <h3 class="font-bold text-xs md:text-sm leading-snug">{{ item.strategyLabel }}</h3>
              </div>

              <div class="text-right shrink-0">
                <span class="inline-block px-2 py-1 rounded font-mono font-bold text-xs" :class="scorePillClass(item.scoreTotal)">
                  {{ item.scoreTotal }}/100
                </span>
              </div>
            </div>

            <!-- Breakdown 4 Komponen Skor -->
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono">
              <div class="px-2 py-1 rounded" style="background: var(--bg-elevated);">
                Brief: <strong>{{ item.scoreBreakdown.briefFit }}/30</strong>
              </div>
              <div class="px-2 py-1 rounded" style="background: var(--bg-elevated);">
                Video: <strong>{{ item.scoreBreakdown.mediaFit }}/30</strong>
              </div>
              <div class="px-2 py-1 rounded" style="background: var(--bg-elevated);">
                Retensi: <strong>{{ item.scoreBreakdown.retentionAudioFit }}/25</strong>
              </div>
              <div class="px-2 py-1 rounded" style="background: var(--bg-elevated);">
                Memori: <strong>{{ item.scoreBreakdown.performanceMemoryFit }}/15</strong>
              </div>
            </div>

            <!-- Parameter Kunci Settingan -->
            <div class="flex flex-wrap gap-1 text-[10px]">
              <span class="px-1.5 py-0.5 rounded font-medium" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                {{ item.targetConfig.countryCode }} | {{ item.targetConfig.ageGroup }}
              </span>
              <span class="px-1.5 py-0.5 rounded font-medium" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                Hook: {{ HOOK_TYPE_SHORT[item.targetConfig.hookType] ?? item.targetConfig.hookType }}
              </span>
              <span class="px-1.5 py-0.5 rounded font-medium" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                {{ AUDIO_MODE_SHORT[item.targetConfig.initialAudioMode] }}
              </span>
              <span class="px-1.5 py-0.5 rounded font-medium" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                {{ FRAMING_SHORT[item.targetConfig.framingMode] }}
              </span>
              <span class="px-1.5 py-0.5 rounded font-medium" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                {{ SFX_SHORT[item.targetConfig.sfxPack ?? 'off'] }}
              </span>
              <span class="px-1.5 py-0.5 rounded font-medium" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                KPI: {{ KPI_SHORT[item.targetConfig.primaryKpi] }}
              </span>
            </div>

            <p class="studio-muted text-[11px] leading-relaxed">{{ item.reasoning }}</p>

            <div class="p-2 rounded text-[11px]" style="background: var(--bg-elevated); border-left: 3px solid var(--accent-bg);">
              <span class="font-bold">Ide Hook 0-3 Detik:</span> {{ item.hookIdea }}
            </div>

            <div v-if="item.warnings.length > 0" class="text-[11px] p-2 rounded studio-badge-warn">
              <span v-for="(w, wi) in item.warnings" :key="wi" class="block">{{ w }}</span>
            </div>

            <!-- Tombol Aksi: 1-Klik Terapkan & Centang Multi-Strategi -->
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                class="studio-btn-primary !min-h-[34px] !px-3 text-[11px]"
                @click="applyRecommendedStrategy(item)"
              >
                <CheckCircle2 class="w-3.5 h-3.5" />
                <span>{{ appliedStrategyId === item.id ? 'Terpasang di Form' : 'Pakai ke Form (1-Klik)' }}</span>
              </button>

              <label
                v-if="recResult.recommendations.length >= 2"
                class="inline-flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-medium"
              >
                <input
                  type="checkbox"
                  :checked="selectedMultiStrategyIds.includes(item.id)"
                  class="accent-emerald-600 w-3.5 h-3.5"
                  @change="toggleMultiStrategySelection(item.id)"
                />
                <span>Ikutkan Multi-Strategi</span>
              </label>
            </div>
          </article>
        </div>
      </div>
    </div>

    <!-- Indikator Pintar Multi-Video, Kunci Audio Live Musik & Kunci Bahasa Internasional -->
    <div v-if="isInternationalTarget || (rawVideoCount ?? 0) >= 2 || isStrictLiveAudioBrief" class="flex flex-wrap gap-2">
      <div
        v-if="isStrictLiveAudioBrief"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium studio-badge-ok"
      >
        <Sparkles class="w-3.5 h-3.5 shrink-0" />
        <span>
          Mode Brief Musik Live Aktif: Audio asli dikunci 100% (speed 1.0x, anti-ducking), membuka di puncak energi musik, dan teks on-screen mengikuti aturan brief ({{ props.briefRulebook?.onScreenTextRule?.textCase ?? 'preserve' }}).
        </span>
      </div>
      <div
        v-if="isInternationalTarget"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium studio-badge-ok"
      >
        <Globe2 class="w-3.5 h-3.5 shrink-0" />
        <span>
          Kunci Bahasa {{ config.countryCode }} Aktif: Teks Hook layar, CTA, judul, caption &amp; hashtag otomatis 100% Bahasa Inggris agar algoritma target luar negeri akurat.
        </span>
      </div>
      <div
        v-if="(rawVideoCount ?? 0) >= 2"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium studio-badge-ok"
      >
        <Film class="w-3.5 h-3.5 shrink-0" />
        <span v-if="config.editAssemblyMode === 'cinema_remix'">
          Cinema AI Remix Aktif: AI Vision &amp; FFmpeg akan menggabungkan momen terbaik dari {{ rawVideoCount }} video mentah menjadi film pendek baru lengkap dengan transisi xfade &amp; color grading!
        </span>
        <span v-else>
          Mode Multi-Video Klasik: Seluruh {{ rawVideoCount }} video mentah akan didistribusikan ke variasi batch ini.
        </span>
      </div>
    </div>

    <!-- Grid Parameter Targeting Lengkap -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      <div class="space-y-1">
        <label for="tg-platform" class="block text-xs font-semibold">Platform & Rasio</label>
        <select id="tg-platform" v-model="config.platform" class="studio-input text-xs">
          <option value="tiktok">TikTok (9:16 Vertikal)</option>
          <option value="instagram_reels">Instagram Reels (9:16 Vertikal)</option>
          <option value="youtube_shorts">YouTube Shorts (9:16)</option>
          <option value="youtube_long">YouTube Standard (16:9)</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-country" class="block text-xs font-semibold">Country / Wilayah Target</label>
        <select id="tg-country" v-model="config.countryCode" class="studio-input text-xs">
          <option v-for="c in countries" :key="c.code" :value="c.code">{{ c.labelId }}</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-age" class="block text-xs font-semibold">Rentang Usia Audiens</label>
        <select id="tg-age" v-model="config.ageGroup" class="studio-input text-xs">
          <option v-for="a in ageGroups" :key="a.code" :value="a.code">{{ a.labelId }}</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-lang" class="block text-xs font-semibold">Bahasa & Gaya Bahasa</label>
        <input id="tg-lang" v-model="config.languageStyle" type="text" class="studio-input text-xs" />
      </div>

      <div class="space-y-1">
        <label for="tg-persona" class="block text-xs font-semibold">Personalisasi / Niche Audiens</label>
        <input id="tg-persona" v-model="config.personaNiche" type="text" class="studio-input text-xs" />
      </div>

      <div class="space-y-1">
        <label for="tg-controversy" class="block text-xs font-semibold">Tingkat Kontroversi</label>
        <select id="tg-controversy" v-model="config.controversyLevel" class="studio-input text-xs">
          <option v-for="c in controversyLevels" :key="c.code" :value="c.code">{{ c.labelId }}</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-hook" class="block text-xs font-semibold">Tipe Hook 3 Detik Pertama</label>
        <select id="tg-hook" v-model="config.hookType" class="studio-input text-xs">
          <option v-for="h in hookTypes" :key="h.code" :value="h.code">{{ h.labelId }}</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-kpi" class="block text-xs font-semibold">Tujuan Interaksi (KPI)</label>
        <select id="tg-kpi" v-model="config.primaryKpi" class="studio-input text-xs">
          <option value="watch_time">Maksimalkan Watch-Time / Loop</option>
          <option value="comments">Pancing Komentar & Diskusi</option>
          <option value="shares">Maksimalkan Share & Save</option>
          <option value="clicks">Arahkan Klik Link / Konversi</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-style" class="block text-xs font-semibold">Gaya Editing & Pacing</label>
        <select id="tg-style" v-model="config.editingStyle" class="studio-input text-xs">
          <option v-for="s in editingStyles" :key="s.code" :value="s.code">{{ s.labelId }}</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-framing" class="block text-xs font-semibold">Mode Framing 16:9 -> 9:16</label>
        <select id="tg-framing" v-model="config.framingMode" class="studio-input text-xs">
          <option v-for="f in framingModes" :key="f.code" :value="f.code">{{ f.labelId }}</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-caption" class="block text-xs font-semibold">Gaya Subtitle Safe-Zone</label>
        <select id="tg-caption" v-model="config.captionStyle" class="studio-input text-xs">
          <option value="hormozi_bold">Hormozi Bold (Tebal & Mencolok)</option>
          <option value="clean_minimal">Clean Minimalist (Bersih)</option>
          <option value="bilingual">Bilingual Subtitle</option>
          <option value="off">Tanpa Subtitle</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-caption-overlap" class="block text-xs font-semibold">Proteksi Double Subtitle</label>
        <select id="tg-caption-overlap" v-model="config.captionOverlapMode" class="studio-input text-xs">
          <option value="auto_skip_embedded">Otomatis Lewati Video Bersubtitle (Anti-Double)</option>
          <option value="force_show">Paksa Tampilkan di Semua Segmen</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-audio" class="block text-xs font-semibold">Mode Audio Awal</label>
        <select id="tg-audio" v-model="config.initialAudioMode" class="studio-input text-xs">
          <option value="original_normalized">Original 100% (-14 LUFS)</option>
          <option value="ducking_20">Ducking 20% (Untuk Sound TikTok/YT)</option>
          <option value="mute_for_platform_sound">Mute Total 0% (Full Trending Sound)</option>
        </select>
      </div>

      <div class="space-y-1 sm:col-span-2 lg:col-span-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label for="tg-sfx-pack" class="block text-xs font-semibold">
            Efek Suara Transisi &amp; Hook (SFX Gratis Lokal)
          </label>
          <div class="flex flex-wrap items-center gap-1">
            <button
              v-for="item in ([
                { id: 'hook_pop', label: 'Pop' },
                { id: 'whoosh_transition', label: 'Whoosh' },
                { id: 'vine_boom', label: 'Vine Boom' },
                { id: 'record_scratch', label: 'Scratch' },
                { id: 'cash_register', label: 'Cha-Ching' },
                { id: 'glitch_zap', label: 'Glitch' }
              ] as const)"
              :key="item.id"
              type="button"
              class="px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 studio-btn-secondary"
              :title="`Dengar pratinjau ${item.label}`"
              @click="playSfxPreview(item.id)"
            >
              <Volume2 class="w-3 h-3" />
              <span>{{ playingSfxId === item.id ? 'Diputar...' : item.label }}</span>
            </button>
          </div>
        </div>
        <select
          id="tg-sfx-pack"
          v-model="config.sfxPack"
          class="studio-input text-xs"
          :disabled="isSfxLockedOff"
        >
          <option value="off">Mati (Tanpa Efek Suara)</option>
          <option value="minimal_pro">Minimal Pro (2-3 SFX: Hook Pop + Whoosh Halus)</option>
          <option value="energetic_shorts">Shorts Energik (3-5 SFX: Pop + Whoosh + Shutter + Tick)</option>
          <option value="cinematic_build">Sinematik Build (Riser + Impact Boom + Whoosh)</option>
          <option value="viral_meme_comedy">Viral Meme &amp; Komedi (Vine Boom + Scratch + Boing + Brass Fail)</option>
          <option value="sales_hype_promo">Promo &amp; Jualan Hype (Glitch Zap + Cha-Ching Kasir + Boom)</option>
        </select>
        <p v-if="isSfxLockedOff" class="text-[11px] studio-muted">
          Terkunci mati otomatis karena {{ isStrictLiveAudioBrief ? 'brief mengunci audio live asli 100%' : 'Mode Audio = Mute 0% (Sound Platform)' }}.
        </p>
      </div>

      <div class="space-y-1">
        <label for="tg-diversity" class="block text-xs font-semibold">Mode Diversifikasi Batch</label>
        <select id="tg-diversity" v-model="config.batchDiversityMode" class="studio-input text-xs">
          <option value="distinct_moments">Momen Berbeda (Anti-Duplikat)</option>
          <option value="ab_hook_test">A/B Test Hook (Momen Inti Sama)</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-ending-mode" class="block text-xs font-semibold">Mode Penyelesaian Video</label>
        <select id="tg-ending-mode" v-model="config.clipEndingMode" class="studio-input text-xs">
          <option value="complete_story">Tuntas di Akhir Kalimat (Anti-Terpotong)</option>
          <option value="full_source">Video Utuh Full (Tanpa Potong Akhir)</option>
          <option value="part_series">Seri Bersambung (Part 1 -&gt; Part 2)</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-assembly-mode" class="block text-xs font-semibold">Mode Perakitan Edit (Cinema AI)</label>
        <select id="tg-assembly-mode" v-model="config.editAssemblyMode" class="studio-input text-xs">
          <option value="cinema_remix">Cinema AI Remix (Gabungkan Banyak Video + Transisi Film)</option>
          <option value="single_source_clips">Klip Tunggal per Video (Klasik)</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-color-grade" class="block text-xs font-semibold">Cinema Color Grading</label>
        <select id="tg-color-grade" v-model="config.colorGrade" class="studio-input text-xs">
          <option value="viral_high_contrast">Viral High-Contrast (Tajam ala CapCut)</option>
          <option value="warm_holiday_film">Warm Cinema Film (Hangat &amp; Kaya Warna)</option>
          <option value="cinematic_teal_orange">Hollywood Teal &amp; Orange</option>
          <option value="moody_cinema">Moody Dramatic Cinema</option>
          <option value="natural">Natural (Warna Asli)</option>
        </select>
      </div>

      <div class="space-y-1">
        <label for="tg-count" class="block text-xs font-semibold">Jumlah Variasi (1-10)</label>
        <input id="tg-count" v-model.number="config.batchCount" type="number" min="1" max="10" class="studio-input text-xs font-mono" />
      </div>

      <div class="space-y-1">
        <label for="tg-emotion" class="block text-xs font-semibold">Pemicu Emosi Utama</label>
        <input id="tg-emotion" v-model="config.emotionalTrigger" type="text" class="studio-input text-xs" />
      </div>

      <div class="space-y-1">
        <label for="tg-wm" class="block text-xs font-semibold">Tempel Watermark Campaign</label>
        <select id="tg-wm" v-model="watermarkAssetId" class="studio-input text-xs">
          <option value="">Tanpa Watermark</option>
          <option v-for="w in watermarks" :key="w.id" :value="w.id">{{ w.originalFilename }}</option>
        </select>
      </div>

      <div class="space-y-1 sm:col-span-2 lg:col-span-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label for="tg-pacing" class="block text-xs font-semibold">
            Kloning Ritme Video Referensi (Opsional)
          </label>
          <NuxtLink to="/pacing" class="text-[11px] font-semibold hover:underline" style="color: var(--accent-bg);">
            Kelola Ritme ->
          </NuxtLink>
        </div>
        <select id="tg-pacing" v-model="referencePacingId" class="studio-input text-xs">
          <option value="">Default (Ikuti Gaya Editing Standar)</option>
          <option v-for="pp in pacingProfiles" :key="pp.id" :value="pp.id">
            {{ pp.name }} ({{ pp.shotCount }} shot | ~{{ pp.estimatedBpm }} BPM)
          </option>
        </select>
      </div>

      <div class="space-y-1 sm:col-span-2 lg:col-span-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label for="tg-brand-kit" class="block text-xs font-semibold">
            Brand Asset Kit (Warna, Logo, Font &amp; CTA)
          </label>
          <NuxtLink to="/brand-kits" class="text-[11px] font-semibold hover:underline" style="color: var(--accent-bg);">
            Kelola Brand Kit ->
          </NuxtLink>
        </div>
        <select id="tg-brand-kit" v-model="brandKitId" class="studio-input text-xs">
          <option value="">Default (Tanpa Brand Asset Kit)</option>
          <option v-for="bk in brandKits" :key="bk.id" :value="bk.id">
            {{ bk.name }} ({{ bk.primaryColorHex }} | {{ bk.layoutTheme?.hookFontFamily || bk.captionFontFamily }}{{ bk.hasLogo ? ' + Logo' : '' }})
          </option>
        </select>
        <div
          v-if="selectedBrandKit?.layoutTheme"
          class="mt-1.5 px-2.5 py-1.5 rounded text-[11px] flex flex-wrap items-center gap-x-2.5 gap-y-1 studio-badge-ok"
        >
          <span
            class="inline-block w-2.5 h-2.5 rounded-full shrink-0"
            :style="{ backgroundColor: selectedBrandKit.primaryColorHex }"
          />
          <span class="font-bold">Tema 9:16 Aktif: {{ selectedBrandKit.layoutTheme.themeId.replace(/_/g, ' ') }}</span>
          <span>Font: {{ selectedBrandKit.layoutTheme.hookFontFamily }} + {{ selectedBrandKit.layoutTheme.subtitleFontFamily }}</span>
          <span>Overlay: {{ selectedBrandKit.layoutTheme.overlayIntensity.replace(/_/g, ' ') }}</span>
          <span>Safe-Zone: {{ selectedBrandKit.layoutTheme.safeZonePreset === 'affiliate_commerce' ? 'Affiliate 36%' : 'Creator 25%' }}</span>
        </div>
      </div>

      <!-- M29B: Sisipan Klip Meme & Reaksi Lokal dengan Payout Compliance Hard-Guard -->
      <div
        class="sm:col-span-2 lg:col-span-4 p-3.5 rounded-lg space-y-2.5"
        style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-xs font-bold">
              Sisipan Klip Meme &amp; Reaksi (Brankas Lokal $0)
            </p>
            <p class="text-[11px] studio-muted">
              Pilih hingga 4 klip reaksi pendek untuk disisipkan otomatis sebagai cutaway (bebas tabrakan suara kreator).
            </p>
          </div>
          <button
            type="button"
            class="studio-btn-secondary text-xs"
            @click="showMemeVaultModal = true"
          >
            <FolderPlus class="w-3.5 h-3.5" />
            <span>Kelola Brankas Meme ({{ memeClips.length }})</span>
          </button>
        </div>

        <div
          v-if="isMemeBlockedByBrief"
          class="p-2.5 rounded text-xs font-medium flex items-start gap-2 studio-badge-warn"
        >
          <ShieldAlert class="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Payout Guard Aktif:</strong> Brief campaign ini mengunci <em>Approved Footage Only</em> (hanya footage resmi brief). Sisipan klip meme luar otomatis dikunci agar klaim bayaran Anda tidak ditolak. Efek suara SFX $0 di atas tetap aman digunakan.
          </span>
        </div>

        <div v-else-if="memeClips.length === 0" class="text-[11px] studio-muted">
          Brankas meme masih kosong. Klik <strong>Kelola Brankas Meme</strong> untuk mengunggah klip reaksi pendek favorit Anda.
        </div>

        <div v-else class="flex flex-wrap gap-2">
          <label
            v-for="mc in memeClips"
            :key="mc.id"
            class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs cursor-pointer transition"
            :style="(config.memeClipIds ?? []).includes(mc.id)
              ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)', border: '1px solid var(--accent-bg)' }
              : { background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }"
          >
            <input
              type="checkbox"
              :checked="(config.memeClipIds ?? []).includes(mc.id)"
              class="sr-only"
              @change="toggleMemeClip(mc.id)"
            />
            <span class="font-semibold">{{ mc.title }}</span>
            <span class="font-mono text-[10px] opacity-80">({{ mc.durationSec }}s)</span>
          </label>
        </div>

        <!-- M29C: Sisipan Visual Pelengkap / Promo AI (2.5D Ken Burns) -->
        <div
          class="pt-2.5 mt-1 space-y-1.5"
          style="border-top: 1px dashed var(--border-color);"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label for="tg-ai-visual" class="block text-xs font-bold">
              Visual Pelengkap / Promo AI 9:16 (Di Luar Video Mentah - Animasi 2.5D)
            </label>
            <span class="text-[10px] font-mono studio-muted">1-2 sisipan otomatis tanpa memutus suara</span>
          </div>
          <select
            id="tg-ai-visual"
            v-model="config.aiVisualInsertMode"
            class="studio-input text-xs"
            :disabled="isMemeBlockedByBrief"
          >
            <option value="off">Mati (Hanya Video Mentah)</option>
            <option value="pollinations_free">Pollinations AI Gratis ($0 + Fallback Kartu Promo Lokal)</option>
            <option value="byok_image">BYOK AI Image (Gemini / OpenAI + Fallback Gratis)</option>
            <option value="local_promo_card">Kartu Grafis Promo Lokal 100% Offline ($0)</option>
          </select>
          <p v-if="isMemeBlockedByBrief" class="text-[11px] studio-muted">
            Terkunci mati otomatis karena brief melarang visual luar / AI (Approved Footage Only).
          </p>
        </div>
      </div>
    </div>

    <MemeVaultModal
      :open="showMemeVaultModal"
      :clips="memeClips"
      @close="showMemeVaultModal = false"
      @updated="loadMemeClips"
    />

    <!-- Box Estimasi & Aksi Generate -->
    <div
      class="p-4 rounded flex flex-col md:flex-row md:items-center justify-between gap-4"
      style="background: var(--bg-elevated); border: var(--border-width) solid var(--border-color);"
    >
      <div class="text-xs space-y-1">
        <p v-if="isMultiStrategyActive" class="font-semibold inline-flex items-center gap-1.5 px-2.5 py-1 rounded studio-badge-ok">
          <Layers class="w-3.5 h-3.5 shrink-0" />
          <span>Mode Multi-Strategi Aktif: {{ selectedMultiStrategies.length }} variasi akan dirender memakai settingan strategi berbeda sesuai kartu terpilih!</span>
        </p>
        <p v-if="estimate" class="font-mono font-semibold">
          Estimasi Token: ~{{ estimate.estimatedTotalTokens.toLocaleString('id-ID') }} token |
          Estimasi Render Lokal: ~{{ estimate.estimatedRenderSeconds }} detik
        </p>
        <p v-if="estimate" class="studio-muted">
          {{ estimate.hasActiveBrainKey ? `Otak AI Aktif: ${estimate.activeBrainProvider}` : 'Mode Perencana Lokal Aktif (gratis tanpa token, pasang kunci AI untuk rencana mendalam).' }}
        </p>
        <p v-else class="studio-muted">
          Klik Cek Estimasi untuk melihat perkiraan pemakaian token &amp; waktu render lokal sebelum memulai.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5 shrink-0">
        <button
          type="button"
          class="studio-btn-secondary"
          :disabled="!hasRawVideo || estimating"
          @click="handleEstimate"
        >
          <Calculator class="w-4 h-4" />
          <span>{{ estimating ? 'Menghitung...' : 'Cek Estimasi' }}</span>
        </button>

        <button
          type="button"
          class="studio-btn-primary"
          :disabled="!hasRawVideo || startingBatch"
          @click="handleStartGenerate"
        >
          <Play class="w-4 h-4" />
          <span>
            {{
              startingBatch
                ? 'Memulai Antrean...'
                : isMultiStrategyActive
                  ? `Generate ${selectedMultiStrategies.length} Variasi (Multi-Strategi)`
                  : `Generate ${config.batchCount} Variasi`
            }}
          </span>
        </button>
      </div>
    </div>
  </section>
</template>
