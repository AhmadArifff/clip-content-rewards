<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type {
  AffiliateAngleCode,
  AffiliateLayoutMode,
  AffiliateProductBrief,
  AffiliateRenderMarketplace,
  AffiliateUgcTier,
  AffiliateVoiceMode,
  AudioMixQa,
  PublishStatus,
  SfxPackMode
} from '@clip/shared';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import AffiliateSafeZoneOverlay from '~/components/affiliate/AffiliateSafeZoneOverlay.vue';
import { apiRequest } from '~/composables/useApi';
import { useWorkspaceStore } from '~/stores/workspace';
import { todayLocalDateKey } from '~/utils/calendar-grid';

interface AffiliateProductOption {
  id: string;
  title: string;
  marketplace: string;
  assets: Array<{ id: string; role: string }>;
}

interface UgcTalentOption {
  id: string;
  name: string;
  tierReadiness: {
    tier1RealUgcReady: boolean;
    tier2Photo25dReady: boolean;
    tier3CloudAvatarReady: boolean;
    summaryNote: string;
  };
}

interface AffiliateProjectItem {
  id: string;
  productId: string;
  productTitle: string;
  talentId: string | null;
  talentName: string | null;
  targetMarketplace: AffiliateRenderMarketplace;
  angleCode: AffiliateAngleCode;
  dayNumber: number;
  ugcTier: AffiliateUgcTier;
  layoutMode: AffiliateLayoutMode;
  voiceMode: AffiliateVoiceMode;
  sfxPackMode: SfxPackMode;
  targetDurationSec: number;
  title: string;
  hookText: string;
  bodyLines: string[];
  ctaText: string;
  complianceAudit: AffiliateProductBrief['overclaimAudit'] | null;
  audioQa: AudioMixQa | null;
  hasVideo: boolean;
  videoPreviewUrl: string | null;
  videoDownloadUrl: string | null;
  coverUrl: string | null;
  actualDurationSec: number | null;
  renderDurationMs: number | null;
  renderNote: string | null;
  renderError: string | null;
  status: string;
  isApproved: boolean;
  scheduledDate: string | null;
  scheduledSlot: string | null;
  publishStatus: PublishStatus;
}

const route = useRoute();
const workspaceStore = useWorkspaceStore();

const MARKETPLACE_LABELS: Record<AffiliateRenderMarketplace, string> = {
  tiktok_shop: 'TikTok Shop',
  shopee_video: 'Shopee Video',
  tokopedia: 'Tokopedia Video'
};

const TIER_LABELS: Record<AffiliateUgcTier, string> = {
  tier1_real_ugc: 'Tier 1: Real UGC ($0 CPU - Klip User + Produk)',
  tier2_photo_25d: 'Tier 2: Photo 2.5D ($0 CPU - Foto UGC + Produk)',
  tier3_cloud_avatar: 'Tier 3: AI Avatar (Guard GPU CUDA >= 8 GB / Cloud)'
};

const LAYOUT_LABELS: Record<AffiliateLayoutMode, string> = {
  split_screen: 'Split-Screen (Atas Produk, Bawah User)',
  pip_corner: 'PiP Pojok Kanan Atas (Aman Keranjang)',
  product_showcase_25d: 'Showcase Produk 2.5D Penuh'
};

const VOICE_LABELS: Record<AffiliateVoiceMode, string> = {
  talent_original_audio: 'Suara Asli Klip User ($0)',
  windows_sapi_free: 'Narasi Windows Offline ($0)',
  audio8_tts: 'Audio8 TTS Server Lokal/LAN ($0)',
  openai_tts: 'BYOK OpenAI TTS (Opsional)',
  mute_for_platform_sound: 'Mute 0% (Siap Sound Trending Platform)'
};

const SFX_LABELS: Record<SfxPackMode, string> = {
  minimal_pro: 'Minimal Pro ($0 - 2-3 SFX)',
  energetic_shorts: 'Shorts Energik ($0 - 3-5 SFX)',
  cinematic_build: 'Sinematik Build ($0 - Riser+Boom)',
  viral_meme_comedy: 'Viral Meme & Komedi ($0 - Vine Boom+Scratch)',
  sales_hype_promo: 'Promo & Jualan Hype ($0 - Cha-Ching+Glitch)',
  off: 'Mati (Tanpa SFX)'
};

const products = ref<AffiliateProductOption[]>([]);
const talents = ref<UgcTalentOption[]>([]);
const projects = ref<AffiliateProjectItem[]>([]);
const selectedProjectId = ref(typeof route.query.projectId === 'string' ? route.query.projectId : '');

// Builder Form
const formProductId = ref('');
const formTalentId = ref('');
const formMarketplace = ref<AffiliateRenderMarketplace>('tiktok_shop');
const formTier = ref<AffiliateUgcTier>('tier1_real_ugc');
const formLayout = ref<AffiliateLayoutMode>('split_screen');
const formVoice = ref<AffiliateVoiceMode>('talent_original_audio');
const formSfx = ref<SfxPackMode>('minimal_pro');
const formDurationSec = ref(12);
const formStartDate = ref(todayLocalDateKey());

// Selected Project Inline Editor
const editTitle = ref('');
const editHook = ref('');
const editBodyText = ref('');
const editCta = ref('');
const editMarketplace = ref<AffiliateRenderMarketplace>('tiktok_shop');
const editTier = ref<AffiliateUgcTier>('tier1_real_ugc');
const editLayout = ref<AffiliateLayoutMode>('split_screen');
const editVoice = ref<AffiliateVoiceMode>('talent_original_audio');
const editSfx = ref<SfxPackMode>('minimal_pro');
const editDurationSec = ref(12);
const safeZoneOverlayMode = ref<'off' | 'tiktok_shop' | 'shopee_video' | 'tokopedia'>('tiktok_shop');

const loading = ref(false);
const busyAction = ref('');
const notice = ref<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
let pollTimer: ReturnType<typeof setInterval> | null = null;

const selectedProject = computed(
  () => projects.value.find((p) => p.id === selectedProjectId.value) ?? projects.value[0] ?? null
);

const hasActiveRenders = computed(() =>
  projects.value.some((p) => p.status === 'queued' || p.status === 'rendering')
);

const selectedTalentObj = computed(
  () => talents.value.find((t) => t.id === formTalentId.value) ?? null
);

function syncProjectEditor(proj: AffiliateProjectItem | null) {
  if (!proj) return;
  editTitle.value = proj.title;
  editHook.value = proj.hookText;
  editBodyText.value = proj.bodyLines.join('\n');
  editCta.value = proj.ctaText;
  editMarketplace.value = proj.targetMarketplace;
  editTier.value = proj.ugcTier;
  editLayout.value = proj.layoutMode;
  editVoice.value = proj.voiceMode;
  editSfx.value = proj.sfxPackMode;
  editDurationSec.value = proj.targetDurationSec;
  safeZoneOverlayMode.value = proj.targetMarketplace;
}

function selectProject(proj: AffiliateProjectItem) {
  selectedProjectId.value = proj.id;
  syncProjectEditor(proj);
}

function statusBadgeClass(status: string): string {
  if (status === 'ready') return 'studio-badge-ok';
  if (status === 'queued' || status === 'rendering') return 'studio-badge-warn';
  if (status === 'failed') return 'studio-badge-err';
  return 'studio-badge-muted';
}

function statusLabel(status: string): string {
  if (status === 'ready') return 'Siap Tayang';
  if (status === 'queued') return 'Dalam Antrean';
  if (status === 'rendering') return 'Merender FFmpeg...';
  if (status === 'failed') return 'Render Gagal';
  return 'Draft Naskah';
}

async function fetchAll(silent = false) {
  if (!silent) loading.value = true;
  try {
    const [prodRes, talRes, projRes] = await Promise.all([
      apiRequest<AffiliateProductOption[]>('/api/affiliate/products', { silent }),
      apiRequest<UgcTalentOption[]>('/api/affiliate/ugc-talents', { silent }),
      apiRequest<AffiliateProjectItem[]>('/api/affiliate/projects', { silent })
    ]);
    products.value = prodRes.data ?? [];
    talents.value = talRes.data ?? [];
    projects.value = projRes.data ?? [];

    if (!formProductId.value && products.value.length > 0) {
      formProductId.value = products.value[0].id;
    }
    if (!formTalentId.value && talents.value.length > 0) {
      formTalentId.value = talents.value[0].id;
    }

    if (projects.value.length > 0) {
      const stillExists = projects.value.find((p) => p.id === selectedProjectId.value);
      const active = stillExists ?? projects.value[0];
      const changed = active.id !== selectedProjectId.value || !editTitle.value;
      selectedProjectId.value = active.id;
      if (changed) syncProjectEditor(active);
    }
  } catch (err) {
    if (!silent) {
      notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat Studio Affiliate.' };
    }
  } finally {
    if (!silent) loading.value = false;
  }
}

async function handleCreateSingleProject() {
  if (!formProductId.value) return;
  busyAction.value = 'create';
  notice.value = null;
  try {
    const res = await apiRequest<AffiliateProjectItem>('/api/affiliate/projects', {
      method: 'POST',
      body: JSON.stringify({
        productId: formProductId.value,
        talentId: formTalentId.value || null,
        targetMarketplace: formMarketplace.value,
        ugcTier: formTier.value,
        layoutMode: formLayout.value,
        voiceMode: formVoice.value,
        sfxPackMode: formSfx.value,
        targetDurationSec: Number(formDurationSec.value) || 12,
        scheduledDate: formStartDate.value || null,
        scheduledSlot: '19:00-21:00 WIB'
      })
    });
    if (res.data?.id) selectedProjectId.value = res.data.id;
    notice.value = { type: 'ok', text: 'Draft video affiliate berhasil dibuat! Silakan cek naskah lalu klik Render Video.' };
    await fetchAll();
    if (selectedProject.value) syncProjectEditor(selectedProject.value);
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal membuat proyek video.' };
  } finally {
    busyAction.value = '';
  }
}

async function handleGenerateSprint7Days() {
  if (!formProductId.value) return;
  busyAction.value = 'sprint';
  notice.value = null;
  try {
    const res = await apiRequest<{ createdCount: number; startDate: string; projects: AffiliateProjectItem[] }>(
      '/api/affiliate/projects/sprint-7-days',
      {
        method: 'POST',
        body: JSON.stringify({
          productId: formProductId.value,
          talentId: formTalentId.value || null,
          targetMarketplace: formMarketplace.value,
          ugcTier: formTier.value,
          layoutMode: formLayout.value,
          voiceMode: formVoice.value,
          sfxPackMode: formSfx.value,
          targetDurationSec: Number(formDurationSec.value) || 12,
          startDate: formStartDate.value || todayLocalDateKey(),
          defaultSlot: '19:00-21:00 WIB'
        })
      }
    );
    if (res.data?.projects?.[0]?.id) {
      selectedProjectId.value = res.data.projects[0].id;
    }
    notice.value = {
      type: 'ok',
      text: `Sprint 7 Hari (${res.data?.createdCount ?? 7} video) berhasil disusun mulai ${res.data?.startDate} dan langsung masuk ke Kalender Drag & Drop Affiliate!`
    };
    await fetchAll();
    if (selectedProject.value) syncProjectEditor(selectedProject.value);
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menyusun Sprint 7 Hari.' };
  } finally {
    busyAction.value = '';
  }
}

async function handleBulkRenderProduct() {
  if (!formProductId.value) return;
  busyAction.value = 'bulk_render';
  notice.value = null;
  try {
    const res = await apiRequest<{ queuedCount: number; skippedCount: number }>(
      `/api/affiliate/products/${formProductId.value}/render-sprint`,
      {
        method: 'POST',
        body: JSON.stringify({ allowComplianceOverride: false })
      }
    );
    const queued = res.data?.queuedCount ?? 0;
    const skipped = res.data?.skippedCount ?? 0;
    notice.value = {
      type: queued > 0 ? 'ok' : 'warn',
      text:
        queued > 0
          ? `${queued} video masuk antrean render aman (concurrency = 1).${skipped > 0 ? ` ${skipped} video dilewati (cek kepatuhan/Tier 3).` : ''}`
          : 'Tidak ada draft siap render pada produk ini (periksa peringatan kepatuhan atau Tier 3).'
    };
    await fetchAll(true);
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal mengantrekan render massal.' };
  } finally {
    busyAction.value = '';
  }
}

async function handleSaveSelectedScript() {
  if (!selectedProject.value) return;
  busyAction.value = 'save';
  notice.value = null;
  try {
    const lines = editBodyText.value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    await apiRequest(`/api/affiliate/projects/${selectedProject.value.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: editTitle.value,
        hookText: editHook.value,
        bodyLines: lines,
        ctaText: editCta.value,
        targetMarketplace: editMarketplace.value,
        ugcTier: editTier.value,
        layoutMode: editLayout.value,
        voiceMode: editVoice.value,
        sfxPackMode: editSfx.value,
        targetDurationSec: Number(editDurationSec.value) || 12
      })
    });
    notice.value = { type: 'ok', text: 'Naskah & setelan video disimpan serta diaudit ulang Anti-Overclaim.' };
    await fetchAll(true);
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan perubahan proyek.' };
  } finally {
    busyAction.value = '';
  }
}

async function handleRenderProject(projectId: string) {
  busyAction.value = `render:${projectId}`;
  notice.value = null;
  try {
    await apiRequest(`/api/affiliate/projects/${projectId}/render`, {
      method: 'POST',
      body: JSON.stringify({ allowComplianceOverride: false })
    });
    notice.value = { type: 'ok', text: 'Video masuk antrean render lokal (concurrency = 1). Status diperbarui otomatis.' };
    await fetchAll(true);
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Render ditolak atau gagal dijalankan.' };
  } finally {
    busyAction.value = '';
  }
}

async function handleToggleApproved(proj: AffiliateProjectItem) {
  try {
    await apiRequest(`/api/affiliate/projects/${proj.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isApproved: !proj.isApproved })
    });
    await fetchAll(true);
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memperbarui status Final.' };
  }
}

async function handleDeleteProject(projectId: string) {
  try {
    await apiRequest(`/api/affiliate/projects/${projectId}`, { method: 'DELETE' });
    if (selectedProjectId.value === projectId) selectedProjectId.value = '';
    notice.value = { type: 'ok', text: 'Proyek video affiliate dan berkas rendernya dihapus.' };
    await fetchAll(true);
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus proyek.' };
  }
}

watch(hasActiveRenders, (active) => {
  if (active && !pollTimer) {
    pollTimer = setInterval(() => {
      void fetchAll(true);
    }, 2200);
  } else if (!active && pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
});

onMounted(async () => {
  workspaceStore.setWorkspace('affiliate');
  await fetchAll();
});

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer);
});
</script>

<template>
  <StudioShell>
    <div class="space-y-6 min-w-0">
      <!-- Header -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1 max-w-3xl">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-1 rounded text-[11px] font-bold studio-badge-ok inline-flex items-center gap-1.5">
              <Film class="w-3.5 h-3.5" />
              <span>GENERATOR VIDEO AFFILIATE 3-TIER ($0 CPU)</span>
            </span>
            <span class="px-2 py-0.5 rounded font-mono text-[11px] studio-muted" style="border: 1px solid var(--border-color);">
              Antrean Bersama Concurrency = 1
            </span>
          </div>
          <h1 class="studio-heading text-2xl md:text-3xl font-bold">Studio Video Affiliate 3-Tier &amp; Sprint 7 Hari</h1>
          <p class="studio-muted text-sm">
            Rakit video 9:16 siap upload untuk TikTok Shop, Shopee Video, &amp; Tokopedia lengkap Safe-Zone Keranjang, BS.1770 Audio QA, dan jadwal Sprint 7 Hari otomatis ke Kalender.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <NuxtLink to="/calendar?workspace=affiliate" class="studio-btn-primary text-xs">
            <CalendarDays class="w-4 h-4" />
            <span>Buka Kalender Sprint</span>
          </NuxtLink>
          <button type="button" class="studio-btn-secondary text-xs" :disabled="loading" @click="fetchAll(false)">
            <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': loading || hasActiveRenders }" />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      <div
        v-if="notice"
        class="p-3.5 rounded text-sm font-medium"
        :class="notice.type === 'ok' ? 'studio-badge-ok' : notice.type === 'warn' ? 'studio-badge-warn' : 'studio-badge-err'"
        role="status"
      >
        {{ notice.text }}
      </div>

      <!-- Prasyarat Kosong Jika Belum Ada Produk -->
      <section v-if="!loading && products.length === 0" class="studio-card p-8 text-center space-y-3">
        <Layers class="w-10 h-10 mx-auto studio-muted" />
        <h2 class="studio-heading text-lg font-bold">Tambahkan Produk Affiliate Terlebih Dahulu</h2>
        <p class="text-sm studio-muted max-w-lg mx-auto">
          Untuk mulai merender video atau menyusun Sprint 7 Hari, simpan minimal 1 produk di Brankas Produk (beserta foto/video &amp; deskripsinya).
        </p>
        <NuxtLink to="/affiliate" class="studio-btn-primary text-xs inline-flex">
          <span>Buka Brankas Produk</span>
        </NuxtLink>
      </section>

      <!-- Main Studio Grid -->
      <div v-else class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <!-- KOLOM KIRI: Konfigurasi Builder 3-Tier & Sprint 7 Hari -->
        <aside class="lg:col-span-5 studio-card p-5 space-y-4 text-xs">
          <div class="flex items-center justify-between gap-2">
            <h2 class="studio-heading text-base font-bold">Racik Video &amp; Sprint 7 Hari</h2>
            <span class="font-mono text-[10px] studio-badge-ok px-2 py-0.5 rounded">$0 Lokal</span>
          </div>

          <div class="space-y-3">
            <div class="space-y-1">
              <label for="st-product" class="block font-semibold">1. Pilih Produk Affiliate</label>
              <select id="st-product" v-model="formProductId" class="studio-input text-xs py-1">
                <option v-for="p in products" :key="p.id" :value="p.id">
                  {{ p.title }} ({{ p.assets.length }} aset)
                </option>
              </select>
            </div>

            <div class="space-y-1">
              <label for="st-talent" class="block font-semibold">2. Pilih Profil Talent UGC (Opsional)</label>
              <select id="st-talent" v-model="formTalentId" class="studio-input text-xs py-1">
                <option value="">Tanpa Talent (Fokus Foto/Video Produk)</option>
                <option v-for="t in talents" :key="t.id" :value="t.id">
                  {{ t.name }} ({{ t.tierReadiness.tier1RealUgcReady ? 'Tier 1 Siap' : t.tierReadiness.tier2Photo25dReady ? 'Tier 2 Siap' : 'Belum Ada Aset' }})
                </option>
              </select>
              <p v-if="selectedTalentObj" class="text-[11px] studio-muted">{{ selectedTalentObj.tierReadiness.summaryNote }}</p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1">
                <label for="st-market" class="block font-semibold">3. Target Marketplace</label>
                <select id="st-market" v-model="formMarketplace" class="studio-input text-xs py-1">
                  <option v-for="(lbl, key) in MARKETPLACE_LABELS" :key="key" :value="key">{{ lbl }}</option>
                </select>
              </div>
              <div class="space-y-1">
                <label for="st-start" class="block font-semibold">Mulai Tanggal Sprint</label>
                <input id="st-start" v-model="formStartDate" type="date" class="studio-input text-xs font-mono" />
              </div>
            </div>

            <div class="space-y-1">
              <label for="st-tier" class="block font-semibold">4. Pilih Tier Mesin Render</label>
              <select id="st-tier" v-model="formTier" class="studio-input text-xs py-1">
                <option v-for="(lbl, key) in TIER_LABELS" :key="key" :value="key">{{ lbl }}</option>
              </select>
              <p v-if="formTier === 'tier3_cloud_avatar'" class="p-2 rounded studio-badge-warn text-[11px] mt-1">
                Tier 3 dilindungi Hardware &amp; Cost Gate (membutuhkan GPU NVIDIA CUDA &gt;= 8 GB VRAM). Gunakan Tier 1/2 untuk render gratis di laptop.
              </p>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1">
                <label for="st-layout" class="block font-semibold">Tata Letak 9:16</label>
                <select id="st-layout" v-model="formLayout" class="studio-input text-xs py-1">
                  <option v-for="(lbl, key) in LAYOUT_LABELS" :key="key" :value="key">{{ lbl }}</option>
                </select>
              </div>
              <div class="space-y-1">
                <label for="st-dur" class="block font-semibold">Durasi Target (Detik)</label>
                <input id="st-dur" v-model.number="formDurationSec" type="number" min="6" max="45" class="studio-input text-xs font-mono" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1">
                <label for="st-voice" class="block font-semibold">Audio / Narasi</label>
                <select id="st-voice" v-model="formVoice" class="studio-input text-xs py-1">
                  <option v-for="(lbl, key) in VOICE_LABELS" :key="key" :value="key">{{ lbl }}</option>
                </select>
              </div>
              <div class="space-y-1">
                <label for="st-sfx" class="block font-semibold">Efek Suara Transisi ($0)</label>
                <select id="st-sfx" v-model="formSfx" class="studio-input text-xs py-1">
                  <option v-for="(lbl, key) in SFX_LABELS" :key="key" :value="key">{{ lbl }}</option>
                </select>
              </div>
            </div>
          </div>

          <div class="space-y-2 pt-2" style="border-top: 1px solid var(--border-color);">
            <button
              type="button"
              class="studio-btn-primary w-full text-xs"
              :disabled="Boolean(busyAction)"
              @click="handleGenerateSprint7Days"
            >
              <Sparkles class="w-4 h-4" />
              <span>{{ busyAction === 'sprint' ? 'Menyusun 7 Hari...' : 'Susun Sprint 7 Hari (Otomatis Masuk Kalender)' }}</span>
            </button>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                class="studio-btn-secondary text-xs"
                :disabled="Boolean(busyAction)"
                @click="handleCreateSingleProject"
              >
                <Plus class="w-3.5 h-3.5" />
                <span>Buat 1 Draft Video</span>
              </button>
              <button
                type="button"
                class="studio-btn-secondary text-xs"
                :disabled="Boolean(busyAction)"
                @click="handleBulkRenderProduct"
              >
                <Cpu class="w-3.5 h-3.5" />
                <span>Render Semua Draft</span>
              </button>
            </div>
          </div>
        </aside>

        <!-- KOLOM KANAN: Pratinjau 9:16 + Safe-Zone Keranjang + Editor Naskah -->
        <section class="lg:col-span-7 space-y-5 min-w-0">
          <div v-if="!selectedProject" class="studio-card p-8 text-center space-y-2 text-xs studio-muted">
            <Film class="w-9 h-9 mx-auto opacity-60" />
            <p class="font-bold text-sm" style="color: var(--text-primary);">Belum Ada Proyek Video Affiliate</p>
            <p>Klik <strong>Susun Sprint 7 Hari</strong> atau <strong>Buat 1 Draft Video</strong> di panel kiri untuk memulai.</p>
          </div>

          <div v-else class="studio-card p-5 space-y-5">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="space-y-1 min-w-0">
                <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  <span class="px-2 py-0.5 rounded" :class="statusBadgeClass(selectedProject.status)">
                    {{ statusLabel(selectedProject.status) }}
                  </span>
                  <span class="px-2 py-0.5 rounded font-mono" style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);">
                    Hari {{ selectedProject.dayNumber }} | {{ MARKETPLACE_LABELS[selectedProject.targetMarketplace] }}
                  </span>
                  <span v-if="selectedProject.isApproved" class="px-2 py-0.5 rounded studio-badge-ok">FINAL</span>
                </div>
                <h2 class="studio-heading text-lg font-bold break-words">{{ selectedProject.title }}</h2>
                <p v-if="selectedProject.renderNote" class="text-xs studio-muted">{{ selectedProject.renderNote }}</p>
                <p v-if="selectedProject.renderError" class="text-xs font-semibold p-2 rounded studio-badge-err">
                  {{ selectedProject.renderError }}
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  class="studio-btn-primary !min-h-[38px] text-xs"
                  :disabled="Boolean(busyAction) || selectedProject.status === 'queued' || selectedProject.status === 'rendering'"
                  @click="handleRenderProject(selectedProject.id)"
                >
                  <Play class="w-3.5 h-3.5" />
                  <span>{{ selectedProject.hasVideo ? 'Render Ulang' : 'Render Video Ini ($0)' }}</span>
                </button>
                <a
                  v-if="selectedProject.videoDownloadUrl"
                  :href="selectedProject.videoDownloadUrl"
                  class="studio-btn-secondary !min-h-[38px] text-xs"
                >
                  <Download class="w-3.5 h-3.5" />
                  <span>Unduh MP4</span>
                </a>
                <button
                  type="button"
                  class="studio-btn-secondary !min-h-[38px] text-xs"
                  @click="handleToggleApproved(selectedProject)"
                >
                  <CheckCircle2 class="w-3.5 h-3.5" />
                  <span>{{ selectedProject.isApproved ? 'Batal Final' : 'Tandai Final' }}</span>
                </button>
              </div>
            </div>

            <!-- Grid Player 9:16 + Safe-Zone & Telemetry QA -->
            <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div class="md:col-span-5 space-y-2">
                <div
                  class="relative w-full max-w-[260px] mx-auto aspect-[9/16] rounded overflow-hidden bg-black flex items-center justify-center"
                  style="border: 1px solid var(--border-color);"
                >
                  <video
                    v-if="selectedProject.videoPreviewUrl"
                    :key="selectedProject.videoPreviewUrl + selectedProject.renderDurationMs"
                    :src="selectedProject.videoPreviewUrl"
                    :poster="selectedProject.coverUrl || undefined"
                    controls
                    class="w-full h-full object-contain"
                  />
                  <div v-else class="p-4 text-center text-xs text-slate-300 space-y-2">
                    <Film class="w-8 h-8 mx-auto opacity-60" />
                    <p>Klik <strong>Render Video Ini</strong> untuk melihat pratinjau 9:16 di sini.</p>
                  </div>
                  <AffiliateSafeZoneOverlay :mode="safeZoneOverlayMode" />
                </div>

                <!-- Saklar Overlay Safe-Zone Keranjang -->
                <div class="flex flex-wrap justify-center gap-1 text-[10px]">
                  <button
                    v-for="opt in ([
                      { id: 'off', label: 'Off' },
                      { id: 'tiktok_shop', label: 'TikTok Shop' },
                      { id: 'shopee_video', label: 'Shopee' },
                      { id: 'tokopedia', label: 'Tokopedia' }
                    ] as const)"
                    :key="opt.id"
                    type="button"
                    class="px-2 py-1 rounded font-bold"
                    :style="safeZoneOverlayMode === opt.id ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-elevated)' }"
                    @click="safeZoneOverlayMode = opt.id"
                  >
                    {{ opt.label }}
                  </button>
                </div>
              </div>

              <!-- Editor Naskah & Indikator Compliance/Audio QA -->
              <form class="md:col-span-7 space-y-3 text-xs" @submit.prevent="handleSaveSelectedScript">
                <div
                  v-if="selectedProject.complianceAudit"
                  class="p-2.5 rounded flex items-start gap-2"
                  :class="selectedProject.complianceAudit.riskLevel === 'high_risk' ? 'studio-badge-err' : selectedProject.complianceAudit.riskLevel === 'warning' ? 'studio-badge-warn' : 'studio-badge-ok'"
                >
                  <ShieldCheck v-if="selectedProject.complianceAudit.riskLevel === 'safe'" class="w-4 h-4 shrink-0 mt-0.5" />
                  <ShieldAlert v-else class="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{{ selectedProject.complianceAudit.safeSummary }}</span>
                </div>

                <div
                  v-if="selectedProject.audioQa"
                  class="p-2.5 rounded flex items-start gap-2"
                  style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
                >
                  <Volume2 class="w-4 h-4 shrink-0 mt-0.5" style="color: var(--accent-bg);" />
                  <div class="space-y-0.5">
                    <p class="font-bold font-mono">
                      Audio QA (BS.1770): {{ selectedProject.audioQa.integratedLufs ?? '-' }} LUFS | True Peak {{ selectedProject.audioQa.truePeakDbtp ?? '-' }} dBTP
                    </p>
                    <p class="studio-muted text-[11px]">{{ selectedProject.audioQa.summaryNote }}</p>
                  </div>
                </div>

                <div class="space-y-1">
                  <label class="block font-semibold">Hook 3 Detik Pertama (Tampil di Atas)</label>
                  <input v-model="editHook" type="text" required class="studio-input text-xs" />
                </div>

                <div class="space-y-1">
                  <label class="block font-semibold">Poin Isi / USP (1 Poin per Baris, Tampil di Atas Keranjang)</label>
                  <textarea v-model="editBodyText" rows="3" class="studio-input text-xs !min-h-[82px]" />
                </div>

                <div class="space-y-1">
                  <label class="block font-semibold">Call-to-Action (CTA Marketplace)</label>
                  <input v-model="editCta" type="text" required class="studio-input text-xs" />
                </div>

                <div class="grid grid-cols-2 gap-2">
                  <select v-model="editTier" class="studio-input !min-h-[38px] text-xs py-1">
                    <option value="tier1_real_ugc">Tier 1: Real UGC ($0)</option>
                    <option value="tier2_photo_25d">Tier 2: Photo 2.5D ($0)</option>
                    <option value="tier3_cloud_avatar">Tier 3: Avatar (Guard)</option>
                  </select>
                  <select v-model="editLayout" class="studio-input !min-h-[38px] text-xs py-1">
                    <option value="split_screen">Split-Screen</option>
                    <option value="pip_corner">PiP Pojok Aman</option>
                    <option value="product_showcase_25d">Showcase 2.5D</option>
                  </select>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button type="button" class="studio-btn-secondary !min-h-[36px] text-xs studio-muted" @click="handleDeleteProject(selectedProject.id)">
                    <Trash2 class="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                  <button type="submit" class="studio-btn-secondary !min-h-[36px] text-xs" :disabled="Boolean(busyAction)">
                    <Save class="w-3.5 h-3.5" />
                    <span>Simpan Naskah</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          <!-- Daftar Proyek Sprint 7 Hari -->
          <div class="studio-card p-5 space-y-3">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <h3 class="studio-heading text-base font-bold">Antrean Proyek &amp; Sprint 7 Hari ({{ projects.length }})</h3>
              <span class="text-xs studio-muted">Semua jadwal otomatis muncul di Kalender Drag &amp; Drop Affiliate</span>
            </div>

            <div class="space-y-2">
              <article
                v-for="proj in projects"
                :key="proj.id"
                class="p-3 rounded flex flex-wrap items-center justify-between gap-3 text-xs cursor-pointer transition-colors"
                :style="
                  selectedProject?.id === proj.id
                    ? { backgroundColor: 'var(--accent-soft-bg)', border: '1.5px solid var(--accent-bg)' }
                    : { backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-color)' }
                "
                @click="selectProject(proj)"
              >
                <div class="space-y-0.5 min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold" :class="statusBadgeClass(proj.status)">
                      {{ statusLabel(proj.status) }}
                    </span>
                    <span class="font-mono text-[10px] studio-muted">
                      {{ proj.scheduledDate ? `${proj.scheduledDate} (${proj.scheduledSlot ?? ''})` : 'Belum dijadwalkan' }}
                    </span>
                    <span v-if="proj.complianceAudit?.riskLevel === 'high_risk'" class="inline-flex items-center gap-0.5 text-[10px] font-bold" style="color: var(--status-err-fg);">
                      <AlertTriangle class="w-3 h-3" />
                      <span>Cek Klaim</span>
                    </span>
                  </div>
                  <p class="font-bold truncate">{{ proj.title }}</p>
                  <p class="text-[11px] studio-muted truncate">
                    {{ MARKETPLACE_LABELS[proj.targetMarketplace] }} | {{ proj.talentName ?? 'Tanpa Talent' }}
                  </p>
                </div>

                <button
                  type="button"
                  class="studio-btn-secondary !min-h-[34px] text-xs shrink-0"
                  :disabled="proj.status === 'queued' || proj.status === 'rendering'"
                  @click.stop="handleRenderProject(proj.id)"
                >
                  <Play class="w-3.5 h-3.5" />
                  <span>{{ proj.hasVideo ? 'Re-Render' : 'Render' }}</span>
                </button>
              </article>
            </div>
          </div>
        </section>
      </div>
    </div>
  </StudioShell>
</template>
