<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type {
  CapabilityCategory,
  InsightLifecycleStatus,
  InsightSeverity,
  InsightSourceCampaign
} from '@clip/shared';
import {
  Radar,
  RefreshCw,
  Plus,
  ClipboardCopy,
  Check,
  Trash2,
  BookOpen,
  Wrench,
  AlertTriangle,
  CheckCircle2,
  X
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import { apiRequest } from '~/composables/useApi';
import { useThemeCopy } from '~/composables/useThemeCopy';

interface IndexedDocModule {
  id: string;
  title: string;
  category: string;
  route: string;
  milestone: string;
  status: string;
  tags: string[];
  relPath: string;
}

interface EngineSpec {
  key: string;
  label: string;
  category: CapabilityCategory;
  status: 'supported' | 'partial' | 'gap';
  moduleRef: string | null;
  fact: string;
  plannedUpgrade?: string;
}

interface SourceCampaignWithState extends InsightSourceCampaign {
  campaignExists?: boolean;
}

interface FeatureInsightItem {
  id: string;
  capabilityKey: string;
  title: string;
  category: CapabilityCategory;
  severity: InsightSeverity;
  status: InsightLifecycleStatus;
  gapSummary: string;
  proposedSolution: string;
  sourceCampaigns: SourceCampaignWithState[];
  sampleExcerpts: string[];
  demandCount: number;
  targetMilestone: string | null;
  shippedVersion: string | null;
  userNotes: string | null;
  isManual: boolean;
  lastDetectedAt: string;
}

interface CapabilityOverviewPayload {
  registry: {
    systemVersion: string;
    docsIndexedCount: number;
    docsRootAvailable: boolean;
    docModules: IndexedDocModule[];
    engineSpecs: EngineSpec[];
    loadedAt: string;
  };
  summary: {
    docsIndexedCount: number;
    supportedSpecsCount: number;
    partialSpecsCount: number;
    gapSpecsCount: number;
    totalInsights: number;
    discoveredCount: number;
    plannedCount: number;
    shippedCount: number;
    criticalOpenCount: number;
    highOpenCount: number;
  };
  insights: FeatureInsightItem[];
}

const copy = useThemeCopy();

const overview = ref<CapabilityOverviewPayload | null>(null);
const loading = ref(false);
const refreshingDocs = ref(false);
const activeTab = ref<'insights' | 'inventory'>('insights');
const filterStatus = ref<'all' | InsightLifecycleStatus>('all');
const filterSeverity = ref<'all' | InsightSeverity>('all');
const searchQuery = ref('');
const notice = ref<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);

// Form tambah insight manual
const showManualForm = ref(false);
const creatingManual = ref(false);
const manualTitle = ref('');
const manualCategory = ref<CapabilityCategory>('workflow');
const manualSeverity = ref<InsightSeverity>('high');
const manualGapSummary = ref('');
const manualSolution = ref('');
const manualMilestone = ref('M23B');

// Blueprint Markdown Export Modal
const exportingBlueprint = ref(false);
const blueprintMarkdown = ref('');
const blueprintCopied = ref(false);
const savingId = ref<string | null>(null);
const deletingId = ref<string | null>(null);

const filteredInsights = computed(() => {
  const list = overview.value?.insights ?? [];
  const q = searchQuery.value.trim().toLowerCase();
  return list.filter((item) => {
    if (filterStatus.value !== 'all' && item.status !== filterStatus.value) return false;
    if (filterSeverity.value !== 'all' && item.severity !== filterSeverity.value) return false;
    if (q) {
      const hay = `${item.title} ${item.capabilityKey} ${item.gapSummary} ${item.proposedSolution} ${item.userNotes ?? ''} ${item.sourceCampaigns.map((s) => s.campaignTitle).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
});

function notifySidebarCapabilitiesChanged() {
  window.dispatchEvent(new CustomEvent('clipstudio:capabilities-updated'));
}

async function fetchOverview(forceReloadDocs = false) {
  if (forceReloadDocs) refreshingDocs.value = true;
  else loading.value = true;
  try {
    const query = forceReloadDocs ? '?refresh=1' : '';
    const res = await apiRequest<CapabilityOverviewPayload>(`/api/capabilities/overview${query}`);
    overview.value = res.data;
    if (forceReloadDocs && res.data) {
      notice.value = {
        type: 'ok',
        text: `Indeks dokumentasi sistem dimuat ulang: ${res.data.registry.docsIndexedCount} modul aktif terdeteksi.`
      };
    }
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal memuat data Radar Kapabilitas.'
    };
  } finally {
    loading.value = false;
    refreshingDocs.value = false;
  }
}

async function handleCreateManual() {
  creatingManual.value = true;
  notice.value = null;
  try {
    await apiRequest('/api/capabilities/insights', {
      method: 'POST',
      body: JSON.stringify({
        title: manualTitle.value.trim(),
        category: manualCategory.value,
        severity: manualSeverity.value,
        gapSummary: manualGapSummary.value.trim(),
        proposedSolution: manualSolution.value.trim(),
        targetMilestone: manualMilestone.value.trim() || null
      })
    });
    manualTitle.value = '';
    manualGapSummary.value = '';
    manualSolution.value = '';
    showManualForm.value = false;
    notice.value = { type: 'ok', text: 'Insight kebutuhan fitur baru berhasil ditambahkan ke backlog.' };
    notifySidebarCapabilitiesChanged();
    await fetchOverview();
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal menyimpan insight manual.'
    };
  } finally {
    creatingManual.value = false;
  }
}

async function handleUpdateInsight(
  item: FeatureInsightItem,
  patch: Partial<{
    status: InsightLifecycleStatus;
    severity: InsightSeverity;
    targetMilestone: string | null;
    shippedVersion: string | null;
    userNotes: string | null;
  }>
) {
  savingId.value = item.id;
  notice.value = null;
  try {
    const res = await apiRequest<FeatureInsightItem>(`/api/capabilities/insights/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
    if (res.data && overview.value) {
      const idx = overview.value.insights.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        overview.value.insights[idx] = res.data;
      }
      await fetchOverview();
    }
    notice.value = { type: 'ok', text: `Perubahan pada "${item.title}" berhasil disimpan.` };
    notifySidebarCapabilitiesChanged();
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal memperbarui status insight.'
    };
  } finally {
    savingId.value = null;
  }
}

async function handleDeleteInsight(item: FeatureInsightItem) {
  deletingId.value = item.id;
  notice.value = null;
  try {
    await apiRequest(`/api/capabilities/insights/${item.id}`, {
      method: 'DELETE'
    });
    notice.value = { type: 'ok', text: `Insight "${item.title}" dihapus dari daftar.` };
    notifySidebarCapabilitiesChanged();
    await fetchOverview();
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal menghapus insight.'
    };
  } finally {
    deletingId.value = null;
  }
}

async function handleExportBlueprint(insightIds?: string[]) {
  exportingBlueprint.value = true;
  blueprintCopied.value = false;
  try {
    const res = await apiRequest<{ markdown: string; includedCount: number }>(
      '/api/capabilities/export-blueprint',
      {
        method: 'POST',
        body: JSON.stringify(insightIds ? { insightIds } : {})
      }
    );
    blueprintMarkdown.value = res.data?.markdown ?? '';
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal mengekspor blueprint milestone.'
    };
  } finally {
    exportingBlueprint.value = false;
  }
}

async function copyBlueprintToClipboard() {
  if (!blueprintMarkdown.value) return;
  try {
    await navigator.clipboard.writeText(blueprintMarkdown.value);
    blueprintCopied.value = true;
    setTimeout(() => {
      blueprintCopied.value = false;
    }, 2200);
  } catch {
    notice.value = { type: 'warn', text: 'Silakan salin teks blueprint secara manual dari kotak di bawah.' };
  }
}

function severityBadgeClass(sev: string): string {
  if (sev === 'critical') return 'studio-badge-err';
  if (sev === 'high') return 'studio-badge-warn';
  return 'studio-badge-ok';
}

function severityLabel(sev: string): string {
  if (sev === 'critical') return 'KRITIS';
  if (sev === 'high') return 'TINGGI';
  if (sev === 'medium') return 'SEDANG';
  return 'RENDAH';
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    discovered: 'Temuan Baru',
    planned: 'Masuk Rencana',
    in_progress: 'Sedang Dibangun',
    shipped: 'Sudah Dirilis',
    wont_do: 'Diabaikan'
  };
  return map[status] || status;
}

function categoryLabel(cat: string): string {
  const map: Record<string, string> = {
    platform: 'Platform',
    audio: 'Audio & Musik',
    subtitle: 'Teks & Subtitle',
    visual: 'Visual & Cover',
    payout: 'Syarat Payout',
    ingestion: 'Sumber Media',
    workflow: 'Alur Kerja'
  };
  return map[cat] || cat;
}

onMounted(() => {
  fetchOverview();
});
</script>

<template>
  <StudioShell>
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <Radar class="w-5 h-5" style="color: var(--accent-bg);" />
            <h1 class="studio-heading text-2xl font-bold tracking-tight">
              {{ copy.capabilitiesTitle }}
            </h1>
          </div>
          <p class="text-sm studio-muted max-w-2xl">
            {{ copy.capabilitiesSubtitle }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="studio-btn-secondary text-xs"
            :disabled="refreshingDocs"
            @click="fetchOverview(true)"
          >
            <RefreshCw class="w-4 h-4" :class="refreshingDocs ? 'animate-spin' : ''" />
            <span>Muat Ulang Indeks Dokumentasi</span>
          </button>
          <button
            type="button"
            class="studio-btn-secondary text-xs"
            :disabled="exportingBlueprint"
            @click="handleExportBlueprint()"
          >
            <ClipboardCopy class="w-4 h-4" />
            <span>{{ exportingBlueprint ? 'Menyusun...' : 'Ekspor Blueprint Upgrade' }}</span>
          </button>
          <button
            type="button"
            class="studio-btn-primary text-xs"
            @click="showManualForm = !showManualForm"
          >
            <Plus class="w-4 h-4" />
            <span>Catat Insight Manual</span>
          </button>
        </div>
      </div>

      <div
        v-if="notice"
        class="p-3.5 rounded text-sm font-medium"
        :class="
          notice.type === 'ok'
            ? 'studio-badge-ok'
            : notice.type === 'warn'
              ? 'studio-badge-warn'
              : 'studio-badge-err'
        "
        role="status"
      >
        {{ notice.text }}
      </div>

      <!-- KPI 4 Kartu -->
      <div v-if="overview" class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="studio-card p-4 space-y-1">
          <p class="text-[11px] font-semibold uppercase tracking-wide studio-muted">Modul Terdokumentasi</p>
          <p class="text-2xl font-bold font-mono">{{ overview.summary.docsIndexedCount }}</p>
          <p class="text-[11px] studio-muted">Versi aktif {{ overview.registry.systemVersion }}</p>
        </div>
        <div class="studio-card p-4 space-y-1">
          <p class="text-[11px] font-semibold uppercase tracking-wide studio-muted">Temuan Gap Baru</p>
          <p class="text-2xl font-bold font-mono">{{ overview.summary.discoveredCount }}</p>
          <p class="text-[11px] studio-muted">
            {{ overview.summary.criticalOpenCount }} kritis, {{ overview.summary.highOpenCount }} prioritas tinggi
          </p>
        </div>
        <div class="studio-card p-4 space-y-1">
          <p class="text-[11px] font-semibold uppercase tracking-wide studio-muted">Masuk Rencana / Proses</p>
          <p class="text-2xl font-bold font-mono">{{ overview.summary.plannedCount }}</p>
          <p class="text-[11px] studio-muted">Siap dikembangkan per pilar</p>
        </div>
        <div class="studio-card p-4 space-y-1">
          <p class="text-[11px] font-semibold uppercase tracking-wide studio-muted">Sudah Dirilis</p>
          <p class="text-2xl font-bold font-mono">{{ overview.summary.shippedCount }}</p>
          <p class="text-[11px] studio-muted">Dari {{ overview.summary.totalInsights }} total catatan</p>
        </div>
      </div>

      <!-- Form Catat Insight Manual -->
      <form
        v-if="showManualForm"
        class="studio-card p-5 space-y-4"
        @submit.prevent="handleCreateManual"
      >
        <div class="flex items-center justify-between gap-2">
          <h2 class="studio-heading text-base font-bold">Tambah Catatan Kebutuhan Fitur Baru</h2>
          <button type="button" class="studio-btn-secondary text-xs py-1 px-2" @click="showManualForm = false">
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div class="md:col-span-1 space-y-1">
            <label for="mi-title" class="block text-xs font-semibold">Nama Kebutuhan Fitur</label>
            <input
              id="mi-title"
              v-model="manualTitle"
              type="text"
              required
              placeholder="Contoh: Deteksi Klimaks Musik Konser"
              class="studio-input text-xs"
            />
          </div>
          <div class="space-y-1">
            <label for="mi-cat" class="block text-xs font-semibold">Kategori</label>
            <select id="mi-cat" v-model="manualCategory" class="studio-input text-xs">
              <option value="platform">Platform</option>
              <option value="audio">Audio & Musik</option>
              <option value="subtitle">Teks & Subtitle</option>
              <option value="visual">Visual & Cover</option>
              <option value="payout">Syarat Payout</option>
              <option value="ingestion">Sumber Media</option>
              <option value="workflow">Alur Kerja</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div class="space-y-1">
              <label for="mi-sev" class="block text-xs font-semibold">Prioritas</label>
              <select id="mi-sev" v-model="manualSeverity" class="studio-input text-xs">
                <option value="critical">Kritis</option>
                <option value="high">Tinggi</option>
                <option value="medium">Sedang</option>
                <option value="low">Rendah</option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="mi-ms" class="block text-xs font-semibold">Target Versi</label>
              <input
                id="mi-ms"
                v-model="manualMilestone"
                type="text"
                placeholder="M23B / v2.4"
                class="studio-input text-xs font-mono"
              />
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="space-y-1">
            <label for="mi-gap" class="block text-xs font-semibold">Kondisi / Celah Saat Ini</label>
            <textarea
              id="mi-gap"
              v-model="manualGapSummary"
              rows="2"
              required
              placeholder="Jelaskan bagian brief yang belum didukung sistem..."
              class="studio-input text-xs"
            />
          </div>
          <div class="space-y-1">
            <label for="mi-sol" class="block text-xs font-semibold">Usulan Solusi Pengembangan</label>
            <textarea
              id="mi-sol"
              v-model="manualSolution"
              rows="2"
              required
              placeholder="Jelaskan fitur baru atau penyesuaian yang diinginkan..."
              class="studio-input text-xs"
            />
          </div>
        </div>

        <div class="flex justify-end">
          <button type="submit" class="studio-btn-primary text-xs" :disabled="creatingManual">
            <span>{{ creatingManual ? 'Menyimpan...' : 'Simpan ke Radar Fitur' }}</span>
          </button>
        </div>
      </form>

      <!-- Kotak Ekspor Blueprint Markdown -->
      <div v-if="blueprintMarkdown" class="studio-card p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="studio-heading text-base font-bold">Blueprint Upgrade Versi Berikutnya (Siap Tempel)</h2>
            <p class="text-xs studio-muted">
              Salin teks ini untuk dijadikan bahan Review Task pengembangan versi berikutnya.
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" class="studio-btn-primary text-xs" @click="copyBlueprintToClipboard">
              <Check v-if="blueprintCopied" class="w-4 h-4" />
              <ClipboardCopy v-else class="w-4 h-4" />
              <span>{{ blueprintCopied ? 'Tersalin!' : 'Salin Semua Markdown' }}</span>
            </button>
            <button type="button" class="studio-btn-secondary text-xs" @click="blueprintMarkdown = ''">
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>
        <textarea
          :value="blueprintMarkdown"
          readonly
          rows="10"
          class="studio-input font-mono text-xs w-full"
        />
      </div>

      <!-- Tab Switcher -->
      <div class="flex flex-wrap items-center gap-2 border-b pb-3" style="border-color: var(--border-color);">
        <button
          type="button"
          class="px-3.5 py-2 text-xs font-bold rounded transition-colors inline-flex items-center gap-1.5 min-h-[40px]"
          :class="activeTab === 'insights' ? 'studio-btn-primary' : 'studio-btn-secondary'"
          @click="activeTab = 'insights'"
        >
          <Wrench class="w-4 h-4" />
          <span>Backlog Insight & Celah Brief ({{ overview?.summary.totalInsights ?? 0 }})</span>
        </button>
        <button
          type="button"
          class="px-3.5 py-2 text-xs font-bold rounded transition-colors inline-flex items-center gap-1.5 min-h-[40px]"
          :class="activeTab === 'inventory' ? 'studio-btn-primary' : 'studio-btn-secondary'"
          @click="activeTab = 'inventory'"
        >
          <BookOpen class="w-4 h-4" />
          <span>Inventaris Kapabilitas Sistem ({{ overview?.summary.docsIndexedCount ?? 0 }} Modul)</span>
        </button>
      </div>

      <div v-if="loading && !overview" class="text-sm studio-muted py-8">
        Memuat indeks dokumentasi dan backlog insight fitur...
      </div>

      <!-- TAB 1: BACKLOG INSIGHT & CELAH BRIEF -->
      <section v-else-if="activeTab === 'insights' && overview" class="space-y-4">
        <div class="flex flex-wrap items-center gap-2">
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Cari fitur, kode, atau nama campaign..."
            class="studio-input text-xs w-full sm:w-64"
            aria-label="Cari insight fitur"
          />
          <select v-model="filterStatus" class="studio-input text-xs w-auto" aria-label="Filter status">
            <option value="all">Semua Status</option>
            <option value="discovered">Temuan Baru</option>
            <option value="planned">Masuk Rencana</option>
            <option value="in_progress">Sedang Dibangun</option>
            <option value="shipped">Sudah Dirilis</option>
            <option value="wont_do">Diabaikan</option>
          </select>
          <select v-model="filterSeverity" class="studio-input text-xs w-auto" aria-label="Filter prioritas">
            <option value="all">Semua Prioritas</option>
            <option value="critical">Kritis</option>
            <option value="high">Tinggi</option>
            <option value="medium">Sedang</option>
            <option value="low">Rendah</option>
          </select>
          <span class="text-xs studio-muted ml-auto">
            Menampilkan {{ filteredInsights.length }} dari {{ overview.insights.length }} insight
          </span>
        </div>

        <div
          v-if="filteredInsights.length === 0"
          class="studio-card p-8 text-center space-y-2"
        >
          <p class="studio-heading text-base font-bold">Belum Ada Celah Fitur pada Filter Ini</p>
          <p class="text-xs studio-muted max-w-md mx-auto">
            Unggah brief campaign baru di menu Campaign (misalnya brief musik, podcast, atau gaming) agar Perisai Kapabilitas otomatis memindai dan mengisi backlog evolusi fitur di sini.
          </p>
        </div>

        <div v-else class="space-y-3">
          <article
            v-for="item in filteredInsights"
            :key="item.id"
            class="studio-card p-4 space-y-3"
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="space-y-1 min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span
                    class="px-2 py-0.5 rounded text-[10px] font-mono font-bold"
                    :class="severityBadgeClass(item.severity)"
                  >
                    {{ severityLabel(item.severity) }}
                  </span>
                  <span
                    class="px-2 py-0.5 rounded text-[10px] font-mono"
                    style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
                  >
                    {{ categoryLabel(item.category) }}
                  </span>
                  <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold studio-badge-ok">
                    Diminta {{ item.demandCount }} Campaign
                  </span>
                  <span class="text-[11px] font-mono studio-muted">{{ item.capabilityKey }}</span>
                </div>
                <h3 class="studio-heading text-base font-bold">{{ item.title }}</h3>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <select
                  :value="item.status"
                  :disabled="savingId === item.id"
                  class="studio-input text-xs w-auto py-1.5"
                  aria-label="Ubah status insight"
                  @change="
                    handleUpdateInsight(item, {
                      status: ($event.target as HTMLSelectElement).value as InsightLifecycleStatus
                    })
                  "
                >
                  <option value="discovered">Temuan Baru</option>
                  <option value="planned">Masuk Rencana</option>
                  <option value="in_progress">Sedang Dibangun</option>
                  <option value="shipped">Sudah Dirilis</option>
                  <option value="wont_do">Diabaikan</option>
                </select>
                <button
                  type="button"
                  class="studio-btn-secondary text-xs py-1.5 px-2.5"
                  @click="handleExportBlueprint([item.id])"
                >
                  <ClipboardCopy class="w-3.5 h-3.5" />
                  <span>Blueprint</span>
                </button>
                <button
                  type="button"
                  class="studio-btn-secondary text-xs py-1.5 px-2"
                  :disabled="deletingId === item.id"
                  aria-label="Hapus insight"
                  @click="handleDeleteInsight(item)"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div class="p-3 rounded space-y-1" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                <p class="font-semibold text-[11px] uppercase tracking-wide studio-muted">Celah Sistem Saat Ini</p>
                <p class="leading-relaxed">{{ item.gapSummary }}</p>
              </div>
              <div class="p-3 rounded space-y-1" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                <p class="font-semibold text-[11px] uppercase tracking-wide studio-muted">Usulan Solusi Upgrade</p>
                <p class="leading-relaxed">{{ item.proposedSolution }}</p>
              </div>
            </div>

            <div v-if="item.sampleExcerpts.length > 0" class="text-[11px] font-mono studio-muted">
              Bukti kutipan brief: "{{ item.sampleExcerpts[0] }}"
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 pt-2" style="border-top: 1px solid var(--border-color);">
              <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span class="studio-muted">Sumber:</span>
                <span v-if="item.sourceCampaigns.length === 0" class="font-mono studio-muted">Catatan Manual</span>
                <template v-for="src in item.sourceCampaigns.slice(0, 4)" :key="src.campaignId">
                  <NuxtLink
                    v-if="src.campaignExists !== false"
                    :to="`/campaigns/${src.campaignId}/studio`"
                    class="px-2 py-0.5 rounded underline"
                    style="background: var(--bg-elevated); color: var(--accent-bg);"
                  >
                    {{ src.campaignTitle }}
                  </NuxtLink>
                  <span
                    v-else
                    class="px-2 py-0.5 rounded studio-muted"
                    style="background: var(--bg-elevated);"
                  >
                    {{ src.campaignTitle }} (Diarsipkan)
                  </span>
                </template>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  :value="item.targetMilestone || ''"
                  placeholder="Target (mis. M23B)"
                  class="studio-input text-xs font-mono w-32 py-1"
                  aria-label="Target milestone"
                  @change="
                    handleUpdateInsight(item, {
                      targetMilestone: ($event.target as HTMLInputElement).value.trim() || null
                    })
                  "
                />
                <input
                  v-if="item.status === 'shipped'"
                  type="text"
                  :value="item.shippedVersion || ''"
                  placeholder="Versi (v2.3)"
                  class="studio-input text-xs font-mono w-28 py-1"
                  aria-label="Versi rilis"
                  @change="
                    handleUpdateInsight(item, {
                      shippedVersion: ($event.target as HTMLInputElement).value.trim() || null
                    })
                  "
                />
                <input
                  type="text"
                  :value="item.userNotes || ''"
                  placeholder="Catatan pribadi..."
                  class="studio-input text-xs w-44 py-1"
                  aria-label="Catatan pribadi"
                  @change="
                    handleUpdateInsight(item, {
                      userNotes: ($event.target as HTMLInputElement).value.trim() || null
                    })
                  "
                />
                <span class="text-[11px] studio-muted">
                  Status: <strong>{{ statusLabel(item.status) }}</strong>
                </span>
              </div>
            </div>
          </article>
        </div>
      </section>

      <!-- TAB 2: INVENTARIS KAPABILITAS SISTEM AKTIF -->
      <section v-else-if="activeTab === 'inventory' && overview" class="space-y-6">
        <div class="space-y-3">
          <h2 class="studio-heading text-base font-bold">
            Katalog Kemampuan Mesin Aktif ({{ overview.registry.engineSpecs.length }} Spesifikasi)
          </h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              v-for="spec in overview.registry.engineSpecs"
              :key="spec.key"
              class="studio-card p-4 space-y-1.5"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <CheckCircle2 v-if="spec.status === 'supported'" class="w-4 h-4 shrink-0 text-emerald-500" />
                  <AlertTriangle v-else class="w-4 h-4 shrink-0 text-amber-500" />
                  <h3 class="text-xs font-bold">{{ spec.label }}</h3>
                </div>
                <span
                  class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                  :class="
                    spec.status === 'supported'
                      ? 'studio-badge-ok'
                      : spec.status === 'partial'
                        ? 'studio-badge-warn'
                        : 'studio-badge-err'
                  "
                >
                  {{ spec.status === 'supported' ? 'SIAP' : spec.status === 'partial' ? 'PARSIAL' : 'BELUM ADA' }}
                </span>
              </div>
              <p class="text-[11px] studio-muted leading-relaxed">{{ spec.fact }}</p>
              <p v-if="spec.moduleRef" class="text-[10px] font-mono studio-muted">Modul: {{ spec.moduleRef }}</p>
              <p v-if="spec.plannedUpgrade" class="text-[11px] font-medium">
                Rencana upgrade: {{ spec.plannedUpgrade }}
              </p>
            </div>
          </div>
        </div>

        <div class="space-y-3">
          <h2 class="studio-heading text-base font-bold">
            Indeks Dokumentasi Modul Terbaca Otomatis ({{ overview.registry.docModules.length }} Modul)
          </h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div
              v-for="doc in overview.registry.docModules"
              :key="doc.id"
              class="studio-card p-3.5 space-y-1.5"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold studio-badge-ok">
                  {{ doc.milestone }}
                </span>
                <span class="text-[10px] font-mono studio-muted">{{ doc.route }}</span>
              </div>
              <h3 class="text-xs font-bold leading-snug">{{ doc.title }}</h3>
              <div class="flex flex-wrap gap-1 pt-1">
                <span
                  v-for="tag in doc.tags.slice(0, 4)"
                  :key="tag"
                  class="px-1.5 py-0.5 rounded text-[10px] font-mono studio-muted"
                  style="background: var(--bg-elevated);"
                >
                  #{{ tag }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </StudioShell>
</template>
