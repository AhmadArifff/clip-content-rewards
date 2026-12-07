<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import type {
  BrandLayoutSceneId,
  BrandLayoutTheme,
  BrandLayoutThemeId,
  BrandLayoutThemePreset,
  BrandSafeZonePreset,
  GenerateBrandKitDraftResult
} from '@clip/shared';
import {
  Palette,
  Plus,
  Upload,
  Trash2,
  Pencil,
  Check,
  Sparkles,
  Image as ImageIcon,
  Wand2,
  Cpu,
  Download,
  ShieldCheck,
  Eye,
  Layers
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import { apiRequest } from '~/composables/useApi';
import { useThemeCopy } from '~/composables/useThemeCopy';
import {
  computeWcagContrastRatio,
  downloadAllBrandScenesPng,
  downloadBrandScenePng,
  renderBrandSceneToCanvas,
  type BrandCanvasRenderSpec
} from '~/utils/brand-layout-canvas';

interface BrandKitRow {
  id: string;
  name: string;
  brandTagline: string;
  primaryColorHex: string;
  accentColorHex: string;
  captionFontFamily: string;
  defaultCaptionStyle: 'hormozi_bold' | 'clean_minimal' | 'bilingual' | 'off';
  defaultWatermarkPos: 'top_left_safe' | 'top_right_safe' | 'bottom_left_safe';
  defaultWatermarkOpacity: number;
  hasLogo: boolean;
  logoOriginalName: string | null;
  logoUrl: string | null;
  defaultCtaTemplate: string;
  layoutTheme: BrandLayoutTheme | null;
}

const copy = useThemeCopy();

const kits = ref<BrandKitRow[]>([]);
const presets = ref<BrandLayoutThemePreset[]>([]);
const fontOptions = ref<string[]>([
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
]);

const loading = ref(false);
const saving = ref(false);
const uploadingKitId = ref('');
const editingId = ref<string | null>(null);
const errorMsg = ref('');
const noticeMsg = ref('');

// Generator Niche Otomatis ($0 Lokal & AI BYOK)
const genBrandName = ref('');
const genNichePrompt = ref('');
const genSafeZone = ref<BrandSafeZonePreset>('creator_standard');
const genBusy = ref<'idle' | 'local' | 'ai'>('idle');
const genInsight = ref<GenerateBrandKitDraftResult | null>(null);

// Preview Canvas 9:16 & Export PNG
const previewCanvasRef = ref<HTMLCanvasElement | null>(null);
const activeScene = ref<BrandLayoutSceneId>('intro_hook');
const showSafeZoneGuides = ref(true);
const downloadingPng = ref(false);

function createDefaultLayoutTheme(): BrandLayoutTheme {
  return {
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
      outroHandle: '@brandstudio'
    }
  };
}

const form = ref({
  name: '',
  brandTagline: '',
  primaryColorHex: '#06B6D4',
  accentColorHex: '#A855F7',
  captionFontFamily: 'Consolas',
  defaultCaptionStyle: 'hormozi_bold' as 'hormozi_bold' | 'clean_minimal' | 'bilingual' | 'off',
  defaultWatermarkPos: 'top_left_safe' as 'top_left_safe' | 'top_right_safe' | 'bottom_left_safe',
  defaultWatermarkOpacity: 0.65,
  defaultCtaTemplate: 'Follow & simpan untuk tips terbaru!',
  layoutTheme: createDefaultLayoutTheme()
});

const pendingLogoFile = ref<File | null>(null);
const pendingLogoPreview = ref<string | null>(null);

const SCENE_TABS: Array<{ id: BrandLayoutSceneId; label: string }> = [
  { id: 'intro_hook', label: '1. Intro Hook' },
  { id: 'main_frame', label: '2. Main Frame' },
  { id: 'highlight_quote', label: '3. Highlight/Quote' },
  { id: 'outro_cta', label: '4. Outro CTA' }
];

const activeThemePreset = computed(
  () => presets.value.find((p) => p.id === form.value.layoutTheme.themeId) ?? null
);

const liveContrastRatio = computed(() =>
  computeWcagContrastRatio(form.value.layoutTheme.neutralBgHex, form.value.layoutTheme.neutralTextHex)
);
const liveContrastPass = computed(() => liveContrastRatio.value >= 4.5);

function buildCurrentCanvasSpec(): BrandCanvasRenderSpec {
  return {
    name: form.value.name || activeThemePreset.value?.shortLabel || 'Brand Kit',
    brandTagline: form.value.brandTagline,
    primaryColorHex: form.value.primaryColorHex,
    accentColorHex: form.value.accentColorHex,
    defaultWatermarkPos: form.value.defaultWatermarkPos,
    defaultWatermarkOpacity: form.value.defaultWatermarkOpacity,
    defaultCtaTemplate: form.value.defaultCtaTemplate,
    layoutTheme: form.value.layoutTheme,
    logoUrl: pendingLogoPreview.value
  };
}

async function redrawLivePreview() {
  await nextTick();
  const canvas = previewCanvasRef.value;
  if (!canvas) return;
  await renderBrandSceneToCanvas(canvas, activeScene.value, buildCurrentCanvasSpec(), {
    transparentVideoWindow: false,
    showSafeZoneGuides: showSafeZoneGuides.value
  });
}

watch(
  [form, activeScene, showSafeZoneGuides, pendingLogoPreview],
  () => {
    void redrawLivePreview();
  },
  { deep: true }
);

function applyThemePreset(preset: BrandLayoutThemePreset) {
  form.value.primaryColorHex = preset.primaryColorHex;
  form.value.accentColorHex = preset.accentColorHex;
  form.value.captionFontFamily = preset.layoutTheme.subtitleFontFamily;
  form.value.defaultCaptionStyle = preset.defaultCaptionStyle;
  form.value.defaultWatermarkOpacity = preset.defaultWatermarkOpacity;
  if (!form.value.defaultCtaTemplate.trim() || !editingId.value) {
    form.value.defaultCtaTemplate = preset.defaultCtaTemplate;
  }
  form.value.layoutTheme = {
    ...preset.layoutTheme,
    safeZonePreset: form.value.layoutTheme.safeZonePreset,
    sceneSamples: {
      ...preset.layoutTheme.sceneSamples,
      outroHandle: form.value.layoutTheme.sceneSamples.outroHandle || preset.layoutTheme.sceneSamples.outroHandle
    }
  };
  noticeMsg.value = `Tema "${preset.name}" diterapkan ke editor & pratinjau 4 scene!`;
}

async function handleGenerateDraft(useAi: boolean) {
  errorMsg.value = '';
  if (genBrandName.value.trim().length < 2 || genNichePrompt.value.trim().length < 3) {
    errorMsg.value = 'Isi Nama Brand/Channel dan Niche Konten terlebih dahulu untuk membuat draft otomatis.';
    return;
  }
  genBusy.value = useAi ? 'ai' : 'local';
  try {
    const res = await apiRequest<GenerateBrandKitDraftResult>('/api/brand-kits/generate-draft', {
      method: 'POST',
      body: JSON.stringify({
        brandName: genBrandName.value.trim(),
        nichePrompt: genNichePrompt.value.trim(),
        safeZonePreset: genSafeZone.value,
        useAi
      })
    });
    if (res.data) {
      genInsight.value = res.data;
      const d = res.data.draft;
      form.value = {
        name: d.name,
        brandTagline: d.brandTagline,
        primaryColorHex: d.primaryColorHex,
        accentColorHex: d.accentColorHex,
        captionFontFamily: d.captionFontFamily,
        defaultCaptionStyle: d.defaultCaptionStyle,
        defaultWatermarkPos: d.defaultWatermarkPos,
        defaultWatermarkOpacity: d.defaultWatermarkOpacity,
        defaultCtaTemplate: d.defaultCtaTemplate,
        layoutTheme: {
          ...d.layoutTheme,
          sceneSamples: { ...d.layoutTheme.sceneSamples }
        }
      };
      noticeMsg.value = `Draft Brand Layout Kit dibuat dengan tema "${res.data.matchedThemeName}"! Silakan review 4 scene lalu klik Simpan.`;
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal membuat draft Brand Layout Kit.';
  } finally {
    genBusy.value = 'idle';
  }
}

async function handleDownloadSingleScene() {
  downloadingPng.value = true;
  try {
    await downloadBrandScenePng(activeScene.value, buildCurrentCanvasSpec());
    noticeMsg.value = `Berhasil mengunduh overlay transparan PNG 1080x1920 untuk scene "${activeScene.value}".`;
  } finally {
    downloadingPng.value = false;
  }
}

async function handleDownloadAllScenes() {
  downloadingPng.value = true;
  try {
    await downloadAllBrandScenesPng(buildCurrentCanvasSpec());
    noticeMsg.value = 'Seluruh 4 scene overlay PNG 1080x1920 transparan (Intro, Main, Highlight, Outro) selesai diunduh!';
  } finally {
    downloadingPng.value = false;
  }
}

function resetForm() {
  editingId.value = null;
  genInsight.value = null;
  const firstPreset = presets.value[0];
  if (firstPreset) {
    form.value = {
      name: '',
      brandTagline: '',
      primaryColorHex: firstPreset.primaryColorHex,
      accentColorHex: firstPreset.accentColorHex,
      captionFontFamily: firstPreset.layoutTheme.subtitleFontFamily,
      defaultCaptionStyle: firstPreset.defaultCaptionStyle,
      defaultWatermarkPos: 'top_left_safe',
      defaultWatermarkOpacity: firstPreset.defaultWatermarkOpacity,
      defaultCtaTemplate: firstPreset.defaultCtaTemplate,
      layoutTheme: {
        ...firstPreset.layoutTheme,
        sceneSamples: { ...firstPreset.layoutTheme.sceneSamples }
      }
    };
  } else {
    form.value.name = '';
    form.value.brandTagline = '';
    form.value.layoutTheme = createDefaultLayoutTheme();
  }
  pendingLogoFile.value = null;
  pendingLogoPreview.value = null;
}

function startEdit(kit: BrandKitRow) {
  editingId.value = kit.id;
  const fallbackTheme = createDefaultLayoutTheme();
  form.value = {
    name: kit.name,
    brandTagline: kit.brandTagline,
    primaryColorHex: kit.primaryColorHex,
    accentColorHex: kit.accentColorHex,
    captionFontFamily: kit.captionFontFamily,
    defaultCaptionStyle: kit.defaultCaptionStyle,
    defaultWatermarkPos: kit.defaultWatermarkPos,
    defaultWatermarkOpacity: kit.defaultWatermarkOpacity,
    defaultCtaTemplate: kit.defaultCtaTemplate,
    layoutTheme: kit.layoutTheme
      ? { ...kit.layoutTheme, sceneSamples: { ...kit.layoutTheme.sceneSamples } }
      : {
          ...fallbackTheme,
          subtitleFontFamily: kit.captionFontFamily || 'Segoe UI'
        }
  };
  pendingLogoFile.value = null;
  pendingLogoPreview.value = kit.logoUrl;
  noticeMsg.value = `Mengedit Brand Layout Kit "${kit.name}".`;
}

function onLogoSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0] ?? null;
  pendingLogoFile.value = file;
  if (file) {
    pendingLogoPreview.value = URL.createObjectURL(file);
  }
}

function themeLabelById(id: BrandLayoutThemeId | undefined): string {
  if (!id) return 'Kit Klasik';
  return presets.value.find((p) => p.id === id)?.shortLabel ?? id;
}

async function fetchKitsAndPresets() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const [kitsRes, presetsRes] = await Promise.all([
      apiRequest<BrandKitRow[]>('/api/brand-kits'),
      apiRequest<{ presets: BrandLayoutThemePreset[]; windowsFonts: string[] }>('/api/brand-kits/presets')
    ]);
    kits.value = kitsRes.data ?? [];
    if (presetsRes.data?.presets?.length) {
      presets.value = presetsRes.data.presets;
    }
    if (presetsRes.data?.windowsFonts?.length) {
      fontOptions.value = presetsRes.data.windowsFonts;
    }
    await redrawLivePreview();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal memuat pustaka Brand Layout Kit.';
  } finally {
    loading.value = false;
  }
}

async function uploadLogoToKit(kitId: string, file: File) {
  const fd = new FormData();
  fd.append('logo', file);
  const response = await fetch(`/api/brand-kits/${kitId}/logo`, {
    method: 'POST',
    credentials: 'include',
    body: fd
  });
  const payload = (await response.json()) as { success?: boolean; error?: { message?: string } };
  if (!response.ok || !payload.success) {
    throw new Error(payload.error?.message || 'Gagal mengunggah logo Brand Kit.');
  }
}

async function handleSubmit() {
  errorMsg.value = '';
  noticeMsg.value = '';
  if (form.value.name.trim().length < 2) {
    errorMsg.value = 'Nama Brand Kit minimal 2 karakter.';
    return;
  }

  saving.value = true;
  try {
    const payloadToSave = {
      ...form.value,
      captionFontFamily: form.value.layoutTheme.subtitleFontFamily || form.value.captionFontFamily
    };

    let savedId = editingId.value;
    if (editingId.value) {
      await apiRequest<BrandKitRow>(`/api/brand-kits/${editingId.value}`, {
        method: 'PATCH',
        body: JSON.stringify(payloadToSave)
      });
    } else {
      const created = await apiRequest<BrandKitRow>('/api/brand-kits', {
        method: 'POST',
        body: JSON.stringify(payloadToSave)
      });
      savedId = created.data?.id ?? null;
    }

    if (savedId && pendingLogoFile.value) {
      await uploadLogoToKit(savedId, pendingLogoFile.value);
    }

    noticeMsg.value = editingId.value
      ? `Brand Layout Kit "${form.value.name}" berhasil diperbarui.`
      : `Brand Layout Kit "${form.value.name}" tersimpan dan siap dipilih di Studio Campaign!`;
    resetForm();
    await fetchKitsAndPresets();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal menyimpan Brand Layout Kit.';
  } finally {
    saving.value = false;
  }
}

async function handleQuickLogoUpload(kitId: string, event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  uploadingKitId.value = kitId;
  errorMsg.value = '';
  try {
    await uploadLogoToKit(kitId, file);
    noticeMsg.value = 'Logo Brand Kit berhasil diperbarui!';
    await fetchKitsAndPresets();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal mengunggah logo.';
  } finally {
    uploadingKitId.value = '';
    input.value = '';
  }
}

async function handleDeleteKit(kit: BrandKitRow) {
  errorMsg.value = '';
  noticeMsg.value = '';
  try {
    await apiRequest(`/api/brand-kits/${kit.id}`, { method: 'DELETE' });
    if (editingId.value === kit.id) resetForm();
    noticeMsg.value = `Brand Layout Kit "${kit.name}" telah dihapus.`;
    await fetchKitsAndPresets();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal menghapus Brand Kit.';
  }
}

onMounted(fetchKitsAndPresets);
</script>

<template>
  <StudioShell>
    <div class="space-y-6 min-w-0">
      <div class="space-y-1">
        <h1 class="studio-heading text-2xl md:text-3xl font-bold inline-flex items-center gap-2">
          <Palette class="w-6 h-6 shrink-0" style="color: var(--accent-bg);" />
          <span>{{ copy.brandKitsTitle }}</span>
        </h1>
        <p class="text-sm studio-muted max-w-3xl leading-relaxed">
          Rancang <strong>Brand Layout Kit 9:16 (1080x1920)</strong> dengan 10 tema visual terkurasi, panduan <em>Safe-Zone</em> (Creator Standar 25% &amp; Affiliate Keranjang Kuning 36%), pasangan 2 font asli Windows, pratinjau 4 scene interaktif, serta unduh overlay PNG transparan siap pakai.
        </p>
      </div>

      <div v-if="errorMsg" class="p-3.5 rounded text-sm font-medium studio-badge-err">{{ errorMsg }}</div>
      <div v-if="noticeMsg" class="p-3.5 rounded text-sm font-medium studio-badge-ok">{{ noticeMsg }}</div>

      <!-- 1. Generator Brand Layout Kit Otomatis ($0 Lokal + AI BYOK) -->
      <section
        class="studio-card p-4 md:p-5 space-y-3 text-xs"
        style="border-style: dashed; border-color: var(--accent-bg);"
      >
        <div class="space-y-0.5">
          <p class="font-bold text-sm inline-flex items-center gap-1.5">
            <Wand2 class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
            <span>Generator Brand Layout Kit Otomatis (Cocokkan Niche -> 10 Tema Visual)</span>
          </p>
          <p class="studio-muted">
            Cukup isi nama brand/channel dan niche konten Anda. Sistem memilih tema paling cocok dari 10 koleksi, mengecek kontras WCAG AA, mengisi 4 warna HEX, 2 font Windows-native, serta teks 4 scene otomatis.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
          <div class="md:col-span-3 space-y-1">
            <label for="gen-brand-name" class="block font-semibold">Nama Brand / Channel</label>
            <input
              id="gen-brand-name"
              v-model="genBrandName"
              type="text"
              placeholder="Mis. KodeAI Daily / GlowReview"
              class="studio-input text-xs"
            />
          </div>
          <div class="md:col-span-4 space-y-1">
            <label for="gen-niche" class="block font-semibold">Niche &amp; Gaya Konten</label>
            <input
              id="gen-niche"
              v-model="genNichePrompt"
              type="text"
              placeholder="Mis. Coding AI & gadget / Skincare cozy / Berita kasus viral"
              class="studio-input text-xs"
            />
          </div>
          <div class="md:col-span-2 space-y-1">
            <label for="gen-safezone" class="block font-semibold">Target Safe-Zone</label>
            <select id="gen-safezone" v-model="genSafeZone" class="studio-input text-xs">
              <option value="creator_standard">Creator Standar (Bawah 25%)</option>
              <option value="affiliate_commerce">Affiliate Keranjang (Bawah 36%)</option>
            </select>
          </div>
          <div class="md:col-span-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              class="studio-btn-secondary !min-h-[38px] text-xs flex-1"
              :disabled="genBusy !== 'idle'"
              @click="handleGenerateDraft(false)"
            >
              <Cpu class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
              <span>{{ genBusy === 'local' ? 'Meracik...' : 'Buat ($0)' }}</span>
            </button>
            <button
              type="button"
              class="studio-btn-primary !min-h-[38px] text-xs flex-1"
              :disabled="genBusy !== 'idle'"
              @click="handleGenerateDraft(true)"
            >
              <Sparkles class="w-3.5 h-3.5" />
              <span>{{ genBusy === 'ai' ? 'AI Meracik...' : 'Via AI' }}</span>
            </button>
          </div>
        </div>

        <div v-if="genInsight" class="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
          <span class="px-2 py-0.5 rounded font-bold studio-badge-ok">
            {{ genInsight.generationMode === 'ai_byok' ? 'Mode: AI BYOK' : 'Mode: Preset Lokal ($0)' }}
          </span>
          <span class="px-2 py-0.5 rounded font-semibold" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
            Tema Terpilih: {{ genInsight.matchedThemeName }}
          </span>
          <span class="px-2 py-0.5 rounded font-mono font-bold" :class="genInsight.contrastPassAa ? 'studio-badge-ok' : 'studio-badge-warn'">
            Kontras: {{ genInsight.contrastRatio }}:1 ({{ genInsight.contrastPassAa ? 'WCAG AA Lolos' : 'Cek Kontras' }})
          </span>
          <span class="studio-muted">{{ genInsight.matchReason }}</span>
          <span v-if="genInsight.aiFallbackNote" class="px-2 py-0.5 rounded studio-badge-warn">{{ genInsight.aiFallbackNote }}</span>
        </div>
      </section>

      <!-- 2. Galeri 10 Preset Tema Desain Visual (1-Klik Terapkan) -->
      <section class="studio-card p-4 md:p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="studio-heading text-sm md:text-base font-bold inline-flex items-center gap-1.5">
              <Layers class="w-4 h-4" style="color: var(--accent-bg);" />
              <span>Koleksi 10 Desain Tema 9:16 (1-Klik Terapkan)</span>
            </h2>
            <p class="text-xs studio-muted">
              Setiap tema membawa 4 warna HEX kontras tinggi, pasangan 2 font asli Windows, rekomendasi color grade, &amp; 4 variasi scene.
            </p>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <button
            v-for="preset in presets"
            :key="preset.id"
            type="button"
            class="text-left p-3 rounded space-y-2 transition-all"
            :style="{
              background: 'var(--bg-elevated)',
              border:
                form.layoutTheme.themeId === preset.id
                  ? '2px solid var(--accent-bg)'
                  : '1px solid var(--border-color)'
            }"
            @click="applyThemePreset(preset)"
          >
            <div class="flex items-center justify-between gap-1">
              <span class="font-bold text-[11px] truncate">{{ preset.name }}</span>
              <Check v-if="form.layoutTheme.themeId === preset.id" class="w-3.5 h-3.5 shrink-0" style="color: var(--accent-bg);" />
            </div>

            <!-- 4 Color Swatches -->
            <div class="flex items-center gap-1">
              <span class="h-3.5 flex-1 rounded-sm border border-black/20" :style="{ background: preset.layoutTheme.neutralBgHex }" title="Netral Latar" />
              <span class="h-3.5 flex-1 rounded-sm border border-black/20" :style="{ background: preset.primaryColorHex }" title="Primer" />
              <span class="h-3.5 flex-1 rounded-sm border border-black/20" :style="{ background: preset.accentColorHex }" title="Aksen" />
              <span class="h-3.5 flex-1 rounded-sm border border-black/20" :style="{ background: preset.layoutTheme.neutralTextHex }" title="Teks" />
            </div>

            <p class="text-[10px] studio-muted line-clamp-2 leading-snug">{{ preset.bestForNiches }}</p>
            <p class="text-[10px] font-mono opacity-80 truncate">
              {{ preset.layoutTheme.hookFontFamily }} + {{ preset.layoutTheme.subtitleFontFamily }}
            </p>
          </button>
        </div>
      </section>

      <!-- 3. Form Kustomisasi (7 Kolom) + Live Canvas Preview 9:16 4 Scene (5 Kolom) -->
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form class="lg:col-span-7 studio-card p-5 space-y-4" @submit.prevent="handleSubmit">
          <div class="flex items-center justify-between gap-2">
            <h2 class="studio-heading text-base font-bold inline-flex items-center gap-1.5">
              <Sparkles class="w-4 h-4" style="color: var(--accent-bg);" />
              <span>{{ editingId ? 'Edit Brand Layout Kit' : 'Kustomisasi & Simpan Brand Layout Kit' }}</span>
            </h2>
            <button
              v-if="editingId"
              type="button"
              class="text-xs font-semibold studio-muted hover:underline"
              @click="resetForm"
            >
              Batal Edit
            </button>
          </div>

          <!-- Identitas & Logo -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div class="space-y-1">
              <label for="bk-name" class="block font-semibold">Nama Brand Kit</label>
              <input
                id="bk-name"
                v-model="form.name"
                type="text"
                required
                minlength="2"
                maxlength="80"
                placeholder="Contoh: TechDaily Dark Neon"
                class="studio-input"
              />
            </div>

            <div class="space-y-1">
              <label for="bk-tagline" class="block font-semibold">Tagline / Catatan Gaya</label>
              <input
                id="bk-tagline"
                v-model="form.brandTagline"
                type="text"
                maxlength="140"
                placeholder="Contoh: Edukasi AI 45 Detik"
                class="studio-input"
              />
            </div>
          </div>

          <!-- Palet 4 Warna + Cek Kontras WCAG AA -->
          <div class="space-y-2 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-semibold">Palet 4 Warna Brand (1 Primer, 1 Aksen, 2 Netral)</span>
              <span
                class="px-2 py-0.5 rounded text-[11px] font-mono font-bold inline-flex items-center gap-1"
                :class="liveContrastPass ? 'studio-badge-ok' : 'studio-badge-warn'"
              >
                <ShieldCheck class="w-3.5 h-3.5" />
                <span>Kontras Latar/Teks: {{ liveContrastRatio }}:1 ({{ liveContrastPass ? 'WCAG AA Aman' : 'Tingkatkan Kontras' }})</span>
              </span>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div class="space-y-1">
                <label for="bk-primary" class="block text-[11px] studio-muted">Primer</label>
                <div class="flex items-center gap-1.5">
                  <input id="bk-primary" v-model="form.primaryColorHex" type="color" class="w-9 h-9 rounded cursor-pointer border" />
                  <input v-model="form.primaryColorHex" type="text" class="studio-input font-mono text-[11px] uppercase" maxlength="7" />
                </div>
              </div>
              <div class="space-y-1">
                <label for="bk-accent" class="block text-[11px] studio-muted">Aksen</label>
                <div class="flex items-center gap-1.5">
                  <input id="bk-accent" v-model="form.accentColorHex" type="color" class="w-9 h-9 rounded cursor-pointer border" />
                  <input v-model="form.accentColorHex" type="text" class="studio-input font-mono text-[11px] uppercase" maxlength="7" />
                </div>
              </div>
              <div class="space-y-1">
                <label for="bk-bg" class="block text-[11px] studio-muted">Netral Latar</label>
                <div class="flex items-center gap-1.5">
                  <input id="bk-bg" v-model="form.layoutTheme.neutralBgHex" type="color" class="w-9 h-9 rounded cursor-pointer border" />
                  <input v-model="form.layoutTheme.neutralBgHex" type="text" class="studio-input font-mono text-[11px] uppercase" maxlength="7" />
                </div>
              </div>
              <div class="space-y-1">
                <label for="bk-text" class="block text-[11px] studio-muted">Netral Teks</label>
                <div class="flex items-center gap-1.5">
                  <input id="bk-text" v-model="form.layoutTheme.neutralTextHex" type="color" class="w-9 h-9 rounded cursor-pointer border" />
                  <input v-model="form.layoutTheme.neutralTextHex" type="text" class="studio-input font-mono text-[11px] uppercase" maxlength="7" />
                </div>
              </div>
            </div>
          </div>

          <!-- Dual-Font Windows & Struktur Layout 9:16 -->
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div class="space-y-1">
              <label for="bk-hook-font" class="block font-semibold">Font Display / Hook</label>
              <select id="bk-hook-font" v-model="form.layoutTheme.hookFontFamily" class="studio-input">
                <option v-for="f in fontOptions" :key="f" :value="f">{{ f }}</option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="bk-sub-font" class="block font-semibold">Font Subtitle / Clean</label>
              <select
                id="bk-sub-font"
                v-model="form.layoutTheme.subtitleFontFamily"
                class="studio-input"
                @change="form.captionFontFamily = form.layoutTheme.subtitleFontFamily"
              >
                <option v-for="f in fontOptions" :key="f" :value="f">{{ f }}</option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="bk-cap-style" class="block font-semibold">Gaya Subtitle Video</label>
              <select id="bk-cap-style" v-model="form.defaultCaptionStyle" class="studio-input">
                <option value="hormozi_bold">Hormozi Bold</option>
                <option value="clean_minimal">Clean Minimal</option>
                <option value="bilingual">Bilingual</option>
                <option value="off">Tanpa Subtitle</option>
              </select>
            </div>

            <div class="space-y-1">
              <label for="bk-safezone" class="block font-semibold">Preset Safe-Zone 9:16</label>
              <select id="bk-safezone" v-model="form.layoutTheme.safeZonePreset" class="studio-input">
                <option value="creator_standard">Creator Standar (Bawah 25%)</option>
                <option value="affiliate_commerce">Affiliate Keranjang (Bawah 36%)</option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="bk-intensity" class="block font-semibold">Intensitas Overlay</label>
              <select id="bk-intensity" v-model="form.layoutTheme.overlayIntensity" class="studio-input">
                <option value="subtle_native">Subtle / Native UGC (Ringan)</option>
                <option value="balanced_card">Balanced Card (Hook + CTA)</option>
                <option value="full_framed">Full Branded Layout (4 Scene)</option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="bk-main-mode" class="block font-semibold">Main Content Frame</label>
              <select id="bk-main-mode" v-model="form.layoutTheme.mainFrameMode" class="studio-input">
                <option value="full_screen">Full Screen 9:16</option>
                <option value="split_screen_vertical">Split-Screen Atas-Bawah</option>
              </select>
            </div>

            <div class="space-y-1">
              <label for="bk-wm-pos" class="block font-semibold">Posisi Logo / Watermark</label>
              <select id="bk-wm-pos" v-model="form.defaultWatermarkPos" class="studio-input">
                <option value="top_left_safe">Kiri Atas Aman</option>
                <option value="top_right_safe">Kanan Atas Aman</option>
                <option value="bottom_left_safe">Kiri Bawah Aman</option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="bk-wm-op" class="block font-semibold">Opasitas Logo ({{ Math.round(form.defaultWatermarkOpacity * 100) }}%)</label>
              <input
                id="bk-wm-op"
                v-model.number="form.defaultWatermarkOpacity"
                type="range"
                min="0.2"
                max="1"
                step="0.05"
                class="w-full accent-emerald-600 mt-2"
              />
            </div>
            <div class="space-y-1">
              <label for="bk-logo" class="block font-semibold">Logo PNG/WebP (&lt;= 5MB)</label>
              <input
                id="bk-logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                class="studio-input text-[11px] py-1.5"
                @change="onLogoSelected"
              />
            </div>
          </div>

          <!-- Editor Contoh Teks 4 Scene -->
          <div
            class="p-3.5 rounded space-y-2.5 text-xs"
            style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
          >
            <p class="font-bold">Teks Contoh 4 Scene (Langsung Tampil di Preview &amp; Export PNG)</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div class="space-y-1">
                <label class="block text-[11px] studio-muted">Scene 1 - Badge &amp; Judul Intro Hook</label>
                <input v-model="form.layoutTheme.sceneSamples.introHookBadge" type="text" maxlength="32" placeholder="WAJIB TAHU" class="studio-input text-xs mb-1.5" />
                <input v-model="form.layoutTheme.sceneSamples.introHookHeadline" type="text" maxlength="90" placeholder="Judul Hook Besar..." class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block text-[11px] studio-muted">Scene 2 - Contoh Subtitle &amp; Scene 3 - Angka/Metrik</label>
                <input v-model="form.layoutTheme.sceneSamples.mainCaptionSample" type="text" maxlength="90" placeholder="Contoh subtitle dinamis..." class="studio-input text-xs mb-1.5" />
                <input v-model="form.layoutTheme.sceneSamples.highlightMetric" type="text" maxlength="28" placeholder="98% FYP / 10x CEPAT" class="studio-input text-xs font-mono" />
              </div>
              <div class="sm:col-span-2 space-y-1">
                <label class="block text-[11px] studio-muted">Scene 3 - Teks Highlight / Quote Card</label>
                <input v-model="form.layoutTheme.sceneSamples.highlightQuoteText" type="text" maxlength="120" placeholder="Kutipan atau poin statistik kunci..." class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block text-[11px] studio-muted">Scene 4 - Judul Outro &amp; Handle Akun</label>
                <input v-model="form.layoutTheme.sceneSamples.outroHeadline" type="text" maxlength="64" placeholder="Follow & Simpan untuk Part 2!" class="studio-input text-xs mb-1.5" />
                <input v-model="form.layoutTheme.sceneSamples.outroHandle" type="text" maxlength="40" placeholder="@namachannel" class="studio-input text-xs font-mono" />
              </div>
              <div class="space-y-1">
                <label for="bk-cta" class="block text-[11px] studio-muted">Template CTA Wajib (Dipakai di Video &amp; Outro)</label>
                <textarea
                  id="bk-cta"
                  v-model="form.defaultCtaTemplate"
                  rows="3"
                  maxlength="120"
                  placeholder="Contoh: Follow & klik link di bio!"
                  class="studio-input text-xs !min-h-[76px]"
                />
              </div>
            </div>
          </div>

          <div class="flex flex-wrap gap-2 pt-1">
            <button type="submit" class="studio-btn-primary text-xs" :disabled="saving">
              <Plus v-if="!editingId" class="w-4 h-4" />
              <Check v-else class="w-4 h-4" />
              <span>{{ saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan Kit' : 'Simpan Brand Layout Kit' }}</span>
            </button>
            <button type="button" class="studio-btn-secondary text-xs" @click="resetForm">Reset Form</button>
          </div>
        </form>

        <!-- Kolom Kanan: Pratinjau Live 9:16 4 Scene + Safe-Zone + Export PNG 1080x1920 -->
        <aside class="lg:col-span-5 studio-card p-5 space-y-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="studio-heading text-sm font-bold inline-flex items-center gap-1.5">
              <Eye class="w-4 h-4" style="color: var(--accent-bg);" />
              <span>Pratinjau Live 9:16 (1080x1920)</span>
            </h2>
            <label class="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer select-none">
              <input v-model="showSafeZoneGuides" type="checkbox" class="accent-rose-500 w-3.5 h-3.5" />
              <span>Area Terlarang Safe-Zone</span>
            </label>
          </div>

          <!-- 4 Tab Scene -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <button
              v-for="tab in SCENE_TABS"
              :key="tab.id"
              type="button"
              class="px-2 py-1.5 rounded text-[11px] font-semibold transition-all text-center"
              :style="
                activeScene === tab.id
                  ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' }
                  : { background: 'var(--bg-elevated)', color: 'var(--fg-secondary)', border: '1px solid var(--border-color)' }
              "
              @click="activeScene = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>

          <!-- Frame Canvas 9:16 -->
          <div class="mx-auto w-full max-w-[270px] rounded-xl overflow-hidden shadow-md border" style="border-color: var(--border-color); background: #09090B;">
            <canvas
              ref="previewCanvasRef"
              class="w-full h-auto block aspect-[9/16]"
              aria-label="Pratinjau kanvas Brand Layout Kit 9 banding 16"
            />
          </div>

          <p class="text-[11px] studio-muted text-center leading-snug">
            Margin aman aktif: Atas 15%, Kanan 15%, Bawah {{ form.layoutTheme.safeZonePreset === 'affiliate_commerce' ? '36% (Keranjang Affiliate)' : '25% (Creator Standar)' }}. File PNG yang diunduh memiliki area video transparan siap tempel!
          </p>

          <!-- Tombol Export PNG 1080x1920 -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              class="studio-btn-secondary !min-h-[38px] text-xs"
              :disabled="downloadingPng"
              @click="handleDownloadSingleScene"
            >
              <Download class="w-3.5 h-3.5" />
              <span>Unduh Scene Ini (PNG)</span>
            </button>
            <button
              type="button"
              class="studio-btn-primary !min-h-[38px] text-xs"
              :disabled="downloadingPng"
              @click="handleDownloadAllScenes"
            >
              <Download class="w-3.5 h-3.5" />
              <span>{{ downloadingPng ? 'Mengekspor...' : 'Unduh Semua 4 Scene' }}</span>
            </button>
          </div>
        </aside>
      </section>

      <!-- 4. Daftar Brand Layout Kit Tersimpan -->
      <section class="studio-card p-5 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="studio-heading text-base font-bold">Pustaka Brand Layout Kit Tersimpan ({{ kits.length }})</h2>
          <span class="text-xs studio-muted">Siap dipakai ulang pada Studio Campaign</span>
        </div>

        <div v-if="loading" class="text-xs studio-muted py-6 text-center">Memuat pustaka Brand Layout Kit...</div>
        <div v-else-if="kits.length === 0" class="text-xs studio-muted py-8 text-center">
          Belum ada Brand Layout Kit tersimpan. Pilih salah satu dari 10 tema di atas atau pakai Generator Otomatis lalu klik Simpan!
        </div>

        <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <article
            v-for="kit in kits"
            :key="kit.id"
            class="p-4 rounded space-y-3"
            style="background: var(--bg-elevated); border: var(--border-width) solid var(--border-color);"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 space-y-0.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <h3 class="font-bold text-sm truncate">{{ kit.name }}</h3>
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-bold studio-badge-ok">
                    {{ themeLabelById(kit.layoutTheme?.themeId) }}
                  </span>
                </div>
                <p v-if="kit.brandTagline" class="text-[11px] studio-muted truncate">{{ kit.brandTagline }}</p>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <span class="w-4 h-4 rounded-full border border-black/20" :style="{ background: kit.primaryColorHex }" title="Primer" />
                <span class="w-4 h-4 rounded-full border border-black/20" :style="{ background: kit.accentColorHex }" title="Aksen" />
                <span
                  v-if="kit.layoutTheme"
                  class="w-4 h-4 rounded-full border border-black/20"
                  :style="{ background: kit.layoutTheme.neutralBgHex }"
                  title="Netral Latar"
                />
              </div>
            </div>

            <div class="flex items-center gap-3 text-[11px]">
              <div
                class="w-12 h-12 rounded flex items-center justify-center overflow-hidden shrink-0"
                style="background: var(--bg-surface); border: 1px solid var(--border-color);"
              >
                <img v-if="kit.logoUrl" :src="kit.logoUrl" :alt="kit.name" class="w-full h-full object-contain p-1" />
                <ImageIcon v-else class="w-5 h-5 studio-muted" />
              </div>
              <div class="space-y-0.5 min-w-0">
                <p class="font-mono text-[10px] truncate">
                  Font: {{ kit.layoutTheme ? `${kit.layoutTheme.hookFontFamily} + ${kit.layoutTheme.subtitleFontFamily}` : kit.captionFontFamily }}
                </p>
                <p class="studio-muted text-[10px]">
                  Safe-Zone: {{ kit.layoutTheme?.safeZonePreset === 'affiliate_commerce' ? 'Affiliate (36%)' : 'Creator (25%)' }}
                  | Logo {{ Math.round(kit.defaultWatermarkOpacity * 100) }}%
                </p>
                <p v-if="kit.defaultCtaTemplate" class="text-[10px] truncate">CTA: "{{ kit.defaultCtaTemplate }}"</p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 pt-1">
              <button type="button" class="studio-btn-secondary !min-h-[32px] !px-2.5 text-[11px]" @click="startEdit(kit)">
                <Pencil class="w-3 h-3" />
                <span>Edit &amp; Preview</span>
              </button>
              <label class="studio-btn-secondary !min-h-[32px] !px-2.5 text-[11px] cursor-pointer">
                <Upload class="w-3 h-3" />
                <span>{{ uploadingKitId === kit.id ? 'Unggah...' : 'Ganti Logo' }}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  class="hidden"
                  @change="handleQuickLogoUpload(kit.id, $event)"
                />
              </label>
              <button
                type="button"
                class="studio-btn-secondary !min-h-[32px] !px-2.5 text-[11px] studio-badge-err"
                @click="handleDeleteKit(kit)"
              >
                <Trash2 class="w-3 h-3" />
                <span>Hapus</span>
              </button>
            </div>
          </article>
        </div>
      </section>
    </div>
  </StudioShell>
</template>
