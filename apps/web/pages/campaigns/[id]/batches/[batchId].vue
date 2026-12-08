<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import type { EdlDocument, TargetConfig } from '@clip/shared';
import {
  ArrowLeft,
  RefreshCw,
  XCircle,
  Download,
  RotateCcw,
  Volume2,
  VolumeX,
  CheckCircle2,
  Clock,
  SlidersHorizontal,
  Award,
  ShieldCheck,
  Archive,
  FileText,
  FileSpreadsheet,
  CalendarDays,
  AlertTriangle,
  KeyRound
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import { apiRequest } from '~/composables/useApi';
import { useThemeStore } from '~/stores/theme';

interface BatchClipItem {
  id: string;
  sequenceIndex: number;
  angleTitle: string;
  hookSummary: string | null;
  status: string;
  isApproved: boolean;
  errorMessage: string | null;
  activeVersionId: string | null;
  versionCount: number;
  activeVersion: {
    id: string;
    versionNumber: number;
    edl: EdlDocument | null;
    hasVideo: boolean;
    hasCover: boolean;
    actualDurationSec: number | null;
    viralScoreTotal: number | null;
    briefCompliance: string | null;
    renderDurationMs: number | null;
  } | null;
}

interface BatchDetail {
  id: string;
  campaignId: string;
  campaignTitle: string;
  status: string;
  requestedCount: number;
  batchDiversityMode: string;
  estimatedTokens: number | null;
  actualTokens: number | null;
  targetConfig: TargetConfig | null;
  latestJob: {
    status: string;
    progressPct: number;
    stageLabel: string;
    errorMessage: string | null;
  } | null;
  clips: BatchClipItem[];
}

const route = useRoute();
const themeStore = useThemeStore();

const campaignId = computed(() => String(route.params.id));
const batchId = computed(() => String(route.params.batchId));

const batch = ref<BatchDetail | null>(null);
const loading = ref(false);
const liveProgressPct = ref(0);
const liveStageLabel = ref('Menghubungkan status render lokal...');
const errorMsg = ref('');
const exportNotice = ref('');
const exportingZip = ref(false);
const exportingExcel = ref(false);
const selectedClipIds = ref<string[]>([]);
const sortBy = ref<'score' | 'sequence'>('score');
const filterMode = ref<'all' | 'high_score' | 'brief_pass' | 'approved'>('all');

let sseSource: EventSource | null = null;
let fallbackTimer: ReturnType<typeof setInterval> | null = null;

const isRunning = computed(() => ['queued', 'processing'].includes(batch.value?.status ?? ''));
const readyClipsCount = computed(() => (batch.value?.clips ?? []).filter((c) => c.status === 'ready' && c.activeVersion?.hasVideo).length);

function toggleClipSelection(clipId: string) {
  const idx = selectedClipIds.value.indexOf(clipId);
  if (idx >= 0) selectedClipIds.value.splice(idx, 1);
  else selectedClipIds.value.push(clipId);
}

async function handleBulkZipExport(filter: 'all' | 'approved' | 'high_score' | 'selected') {
  errorMsg.value = '';
  exportNotice.value = '';

  const readyClips = (batch.value?.clips ?? []).filter((c) => c.status === 'ready' && c.activeVersion?.hasVideo);
  if (filter === 'approved' && !readyClips.some((c) => c.isApproved)) {
    errorMsg.value = 'Tidak ada variasi klip yang memenuhi kriteria Final. Tandai minimal 1 klip sebagai Final terlebih dahulu.';
    return;
  }
  if (filter === 'high_score' && !readyClips.some((c) => (c.activeVersion?.viralScoreTotal ?? 0) >= 80)) {
    errorMsg.value = 'Tidak ada variasi klip yang memenuhi kriteria Skor >= 80.';
    return;
  }
  if (filter === 'selected' && selectedClipIds.value.length === 0) {
    errorMsg.value = 'Pilih minimal 1 variasi klip terlebih dahulu untuk diunduh.';
    return;
  }

  exportingZip.value = true;
  try {
    const response = await fetch(`/api/batches/${batchId.value}/export-zip`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filter,
        minScore: 80,
        clipIds: filter === 'selected' ? selectedClipIds.value : undefined
      })
    });

    if (!response.ok) {
      let msg = 'Gagal mengemas arsip ZIP.';
      try {
        const errPayload = (await response.json()) as { error?: { message?: string } };
        if (errPayload.error?.message) msg = errPayload.error.message;
      } catch {
        // Gunakan pesan default
      }
      errorMsg.value = msg;
      return;
    }

    const blob = await response.blob();
    const disp = response.headers.get('content-disposition') || '';
    const match = disp.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || `campaign-export-${Date.now()}.zip`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    exportNotice.value = `Arsip ZIP berhasil diunduh: ${filename}`;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal mengunduh arsip ZIP.';
  } finally {
    exportingZip.value = false;
  }
}

async function handleBatchExcelExport() {
  errorMsg.value = '';
  exportNotice.value = '';
  exportingExcel.value = true;
  try {
    const response = await fetch(`/api/export/calendar.xlsx?batchId=${encodeURIComponent(batchId.value)}`, {
      method: 'GET',
      credentials: 'include'
    });
    if (!response.ok) {
      let msg = 'Gagal membuat laporan Excel (.xlsx).';
      try {
        const errPayload = (await response.json()) as { error?: { message?: string } };
        if (errPayload.error?.message) msg = errPayload.error.message;
      } catch {
        // Gunakan pesan default
      }
      errorMsg.value = msg;
      return;
    }

    const blob = await response.blob();
    const disp = response.headers.get('content-disposition') || '';
    const match = disp.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || `laporan-batch-${Date.now()}.xlsx`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    exportNotice.value = `Laporan Excel (.xlsx) berhasil diunduh: ${filename}`;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal mengunduh laporan Excel.';
  } finally {
    exportingExcel.value = false;
  }
}

const filteredSortedClips = computed(() => {
  const list = [...(batch.value?.clips ?? [])];
  const filtered = list.filter((c) => {
    if (filterMode.value === 'high_score') return (c.activeVersion?.viralScoreTotal ?? 0) >= 80;
    if (filterMode.value === 'brief_pass') return c.activeVersion?.briefCompliance === 'pass';
    if (filterMode.value === 'approved') return c.isApproved;
    return true;
  });

  if (sortBy.value === 'score') {
    filtered.sort((a, b) => {
      const sa = a.activeVersion?.viralScoreTotal ?? -1;
      const sb = b.activeVersion?.viralScoreTotal ?? -1;
      if (sb !== sa) return sb - sa;
      return a.sequenceIndex - b.sequenceIndex;
    });
  } else {
    filtered.sort((a, b) => a.sequenceIndex - b.sequenceIndex);
  }
  return filtered;
});

function scoreBadgeClass(score: number | null | undefined): string {
  if (typeof score !== 'number') return 'studio-badge-warn';
  if (score >= 80) return 'studio-badge-ok';
  if (score >= 65) return 'studio-badge-warn';
  return 'studio-badge-err';
}

function complianceBadgeClass(status: string | null | undefined): string {
  if (status === 'pass') return 'studio-badge-ok';
  if (status === 'fail') return 'studio-badge-err';
  return 'studio-badge-warn';
}

function audioSummary(edl: EdlDocument | null | undefined): string {
  if (!edl) return '-';
  if (edl.audio.muteOriginal || edl.audio.originalVolume <= 0) return 'Mute 0% (Sound Platform)';
  if (edl.audio.originalVolume < 0.9) return `Ducking ${Math.round(edl.audio.originalVolume * 100)}%`;
  return 'Original 100% (-14 LUFS)';
}

function clipRemixBadge(edl: EdlDocument | null | undefined): string {
  if (!edl || !edl.segments?.length) return '';
  const uniqueSources = new Set(edl.segments.map((s) => s.mediaAssetId)).size;
  const cutawayCount = edl.bRollCutaways?.length ?? 0;
  const memeCount = edl.memeInserts?.length ?? 0;
  const aiVisCount = edl.aiVisualInserts?.length ?? 0;
  const themeId = edl.supportingOverlays?.brandLayoutTheme?.themeId;
  const xfadeCount = edl.segments.filter((s, idx) => idx > 0 && s.transition && s.transition !== 'cut').length;
  const parts: string[] = [];
  if (cutawayCount > 0) parts.push(`A-Roll + ${cutawayCount} B-Roll L-Cut`);
  else if (uniqueSources >= 2) parts.push(`Remix ${uniqueSources} Video`);
  if (memeCount > 0) parts.push(`${memeCount} Meme`);
  if (aiVisCount > 0) parts.push(`${aiVisCount} Visual AI`);
  if (themeId) parts.push(`Tema: ${edl.supportingOverlays.brandKitName || themeId.replace(/_/g, ' ')}`);
  if (edl.segments.length >= 2) parts.push(`${edl.segments.length} Shot`);
  if (xfadeCount > 0) parts.push(`${xfadeCount} Transisi`);
  return parts.join(' | ');
}

const batchDirectorNote = computed(() => {
  const firstClip = batch.value?.clips?.[0];
  return firstClip?.activeVersion?.edl?.directorNote ?? '';
});

const batchDirectorMode = computed(() => {
  const firstClip = batch.value?.clips?.[0];
  return firstClip?.activeVersion?.edl?.directorMode ?? null;
});

const isLocalFallbackMode = computed(() => {
  if (batchDirectorMode.value === 'local_cinema_heuristic') return true;
  return (batch.value?.clips ?? []).some((c) => c.activeVersion?.edl?.directorMode === 'local_cinema_heuristic');
});

async function fetchBatch() {
  loading.value = true;
  try {
    const res = await apiRequest<BatchDetail>(`/api/batches/${batchId.value}`);
    batch.value = res.data;
    if (res.data?.latestJob) {
      liveProgressPct.value = res.data.latestJob.progressPct;
      liveStageLabel.value = res.data.latestJob.stageLabel;
    } else if (res.data?.status === 'completed') {
      liveProgressPct.value = 100;
      liveStageLabel.value = 'Seluruh variasi selesai dirender.';
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal memuat status batch.';
  } finally {
    loading.value = false;
  }
}

function connectSse() {
  if (!import.meta.client) return;
  sseSource?.close();
  sseSource = new EventSource(`/api/batches/${batchId.value}/stream`);

  sseSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data) as {
        status: string;
        progressPct: number;
        stageLabel: string;
        errorMessage?: string | null;
      };
      liveProgressPct.value = data.progressPct;
      liveStageLabel.value = data.stageLabel;
      if (['clip_ready', 'clip_failed', 'completed', 'partial_success', 'failed', 'cancelled'].includes(data.status)) {
        fetchBatch();
      }
      if (['completed', 'partial_success', 'failed', 'cancelled'].includes(data.status)) {
        sseSource?.close();
      }
    } catch {
      // Abaikan frame ping
    }
  };
}

async function handleCancelBatch() {
  try {
    await apiRequest(`/api/batches/${batchId.value}/cancel`, { method: 'POST' });
    await fetchBatch();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal membatalkan batch.';
  }
}

async function handleRetryClip(clipId: string) {
  try {
    await apiRequest(`/api/clips/${clipId}/retry`, { method: 'POST' });
    connectSse();
    await fetchBatch();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal mengulang render klip.';
  }
}

onMounted(async () => {
  await fetchBatch();
  if (isRunning.value) {
    connectSse();
    fallbackTimer = setInterval(() => {
      if (isRunning.value) fetchBatch();
    }, 3000);
  }
});

onBeforeUnmount(() => {
  sseSource?.close();
  if (fallbackTimer) clearInterval(fallbackTimer);
});
</script>

<template>
  <StudioShell>
    <div class="space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1">
          <NuxtLink
            :to="`/campaigns/${campaignId}/studio`"
            class="inline-flex items-center gap-1.5 text-xs font-semibold studio-muted hover:underline"
          >
            <ArrowLeft class="w-3.5 h-3.5" />
            <span>Kembali ke Studio Campaign</span>
          </NuxtLink>
          <h1 class="studio-heading text-2xl md:text-3xl font-bold">
            Hasil Generate Multi-Varian
          </h1>
          <p v-if="batch?.targetConfig" class="text-xs studio-muted">
            {{ batch.campaignTitle }} | {{ batch.targetConfig.platform.toUpperCase() }} |
            Target: {{ batch.targetConfig.countryCode }} ({{ batch.targetConfig.ageGroup }}) |
            {{ batch.targetConfig.controversyLevel }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            v-if="isRunning"
            type="button"
            class="studio-btn-secondary"
            @click="handleCancelBatch"
          >
            <XCircle class="w-4 h-4" />
            <span>Batalkan Batch</span>
          </button>
          <button type="button" class="studio-btn-secondary" :disabled="loading" @click="fetchBatch">
            <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': loading }" />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      <div v-if="errorMsg" class="p-3.5 rounded text-sm font-medium studio-badge-err">{{ errorMsg }}</div>
      <div v-if="exportNotice" class="p-3.5 rounded text-sm font-medium studio-badge-ok">{{ exportNotice }}</div>

      <!-- Panel Live SSE Progress -->
      <section v-if="batch" class="studio-card p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div class="flex items-center gap-2">
            <CheckCircle2 v-if="batch.status === 'completed'" class="w-4 h-4" style="color: var(--status-ok-fg);" />
            <Clock v-else class="w-4 h-4" style="color: var(--accent-bg);" />
            <span class="font-bold">{{ liveStageLabel }}</span>
          </div>
          <span class="font-mono text-xs font-bold">{{ liveProgressPct }}% | Status: {{ batch.status.toUpperCase() }}</span>
        </div>

        <div class="h-2.5 w-full rounded overflow-hidden" style="background: var(--bg-elevated);">
          <div
            class="h-full transition-all duration-300"
            :style="{ width: `${Math.max(4, liveProgressPct)}%`, backgroundColor: 'var(--accent-bg)' }"
          />
        </div>

        <div
          v-if="batchDirectorNote && !isLocalFallbackMode"
          class="text-xs px-3 py-2 rounded font-medium flex flex-wrap items-center justify-between gap-2 studio-badge-ok"
        >
          <span>{{ batchDirectorNote }}</span>
          <span v-if="batch.actualTokens" class="font-mono font-bold">{{ batch.actualTokens.toLocaleString('id-ID') }} token</span>
        </div>

        <div
          v-if="isLocalFallbackMode"
          class="p-3.5 rounded-lg space-y-2.5 text-xs studio-badge-warn"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-start gap-2.5">
              <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" />
              <div class="space-y-1">
                <p class="font-bold text-sm">
                  AI Director Sedang Berjalan dalam Mode Lokal (0 Token AI)
                </p>
                <p class="leading-relaxed">
                  {{ batchDirectorNote || 'Kunci API AI belum aktif atau model default gagal dihubungi. Hasil tetap aman memakai mesin Story-Coherent A-Roll + B-Roll L-Cut lokal.' }}
                </p>
              </div>
            </div>
            <NuxtLink
              to="/settings/api-keys"
              class="studio-btn-secondary text-xs shrink-0"
            >
              <KeyRound class="w-3.5 h-3.5" />
              <span>Periksa / Ganti Model BYOK</span>
            </NuxtLink>
          </div>
        </div>
      </section>

      <!-- Panel Export Keseluruhan (Bulk Streaming ZIP - M9) -->
      <section v-if="batch && readyClipsCount > 0" class="studio-card p-5 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-0.5">
            <h2 class="studio-heading text-base font-bold inline-flex items-center gap-1.5">
              <Archive class="w-4 h-4" />
              <span>Export &amp; Unduh Keseluruhan (Bulk Streaming ZIP)</span>
            </h2>
            <p class="text-xs studio-muted">
              Setiap folder ZIP otomatis berisi video-ready-upload.mp4, upload-playbook.txt, subtitles.srt, cover.jpg, dan ringkasan jadwal upload.
            </p>
          </div>
          <span class="font-mono text-xs font-semibold px-2.5 py-1 rounded" style="background: var(--bg-elevated);">
            {{ readyClipsCount }} Klip Siap | {{ selectedClipIds.length }} Dipilih
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="studio-btn-primary text-xs"
            :disabled="exportingZip"
            @click="handleBulkZipExport('all')"
          >
            <Archive class="w-4 h-4" />
            <span>{{ exportingZip ? 'Mengemas ZIP...' : `Unduh Semua Siap (${readyClipsCount} ZIP)` }}</span>
          </button>

          <button
            type="button"
            class="studio-btn-secondary text-xs"
            :disabled="exportingZip"
            @click="handleBulkZipExport('high_score')"
          >
            <Download class="w-4 h-4" />
            <span>ZIP Skor &gt;= 80</span>
          </button>

          <button
            type="button"
            class="studio-btn-secondary text-xs"
            :disabled="exportingZip"
            @click="handleBulkZipExport('approved')"
          >
            <CheckCircle2 class="w-4 h-4" />
            <span>ZIP Hanya Final</span>
          </button>

          <button
            type="button"
            class="studio-btn-secondary text-xs"
            :disabled="exportingZip || selectedClipIds.length === 0"
            @click="handleBulkZipExport('selected')"
          >
            <Download class="w-4 h-4" />
            <span>ZIP Terpilih ({{ selectedClipIds.length }})</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold min-h-[40px] transition"
            style="background: var(--status-ok-bg); color: var(--status-ok-fg); border: 1.5px solid var(--status-ok-fg);"
            :disabled="exportingExcel"
            @click="handleBatchExcelExport"
          >
            <FileSpreadsheet class="w-4 h-4" />
            <span>{{ exportingExcel ? 'Menyusun Excel...' : 'Export Excel (.xlsx)' }}</span>
          </button>

          <NuxtLink
            :to="`/calendar?campaignId=${campaignId}`"
            class="studio-btn-secondary text-xs"
          >
            <CalendarDays class="w-4 h-4" />
            <span>Buka Kalender</span>
          </NuxtLink>
        </div>
      </section>

      <!-- Kontrol Ranking & Filter Variasi -->
      <div
        v-if="batch && batch.clips.length > 0"
        class="flex flex-wrap items-center justify-between gap-3"
      >
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            class="px-3 py-1.5 rounded text-xs font-semibold min-h-[38px]"
            :style="filterMode === 'all' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }"
            @click="filterMode = 'all'"
          >
            Semua ({{ batch.clips.length }})
          </button>
          <button
            type="button"
            class="px-3 py-1.5 rounded text-xs font-semibold min-h-[38px]"
            :style="filterMode === 'high_score' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }"
            @click="filterMode = 'high_score'"
          >
            Skor &gt;= 80
          </button>
          <button
            type="button"
            class="px-3 py-1.5 rounded text-xs font-semibold min-h-[38px]"
            :style="filterMode === 'brief_pass' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }"
            @click="filterMode = 'brief_pass'"
          >
            Brief PASS
          </button>
          <button
            type="button"
            class="px-3 py-1.5 rounded text-xs font-semibold min-h-[38px]"
            :style="filterMode === 'approved' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }"
            @click="filterMode = 'approved'"
          >
            Ditandai Final
          </button>
        </div>

        <div class="flex items-center gap-2 text-xs">
          <label for="sort-clips" class="studio-muted font-semibold whitespace-nowrap">Urutkan:</label>
          <select id="sort-clips" v-model="sortBy" class="studio-input !w-auto !min-h-[38px] text-xs py-1">
            <option value="score">Skor Viral Tertinggi</option>
            <option value="sequence">Urutan Variasi</option>
          </select>
        </div>
      </div>

      <!-- Grid Kartu Multi-Varian -->
      <div
        v-if="batch && filteredSortedClips.length > 0"
        class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
      >
        <article
          v-for="clip in filteredSortedClips"
          :key="clip.id"
          class="studio-card overflow-hidden flex flex-col justify-between"
        >
          <div>
            <!-- Area Preview Video 9:16 / 16:9 -->
            <div class="bg-black relative flex items-center justify-center aspect-[9/14] max-h-[420px] w-full overflow-hidden">
              <video
                v-if="clip.status === 'ready' && clip.activeVersion?.hasVideo"
                :key="clip.activeVersion.id"
                controls
                playsinline
                preload="metadata"
                :poster="clip.activeVersion.hasCover ? `/api/clips/${clip.id}/cover?versionId=${clip.activeVersion.id}` : undefined"
                :src="`/api/clips/${clip.id}/stream-video?versionId=${clip.activeVersion.id}`"
                class="w-full h-full object-contain"
              />
              <div v-else class="p-6 text-center text-xs text-slate-300 space-y-2">
                <p class="font-bold uppercase">{{ clip.status }}</p>
                <p v-if="clip.errorMessage" class="text-rose-300">{{ clip.errorMessage }}</p>
                <p v-else>Sedang merender di mesin FFmpeg lokal...</p>
              </div>
            </div>

            <div class="p-4 space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-start gap-2 min-w-0">
                  <input
                    v-if="clip.status === 'ready' && clip.activeVersion?.hasVideo"
                    type="checkbox"
                    :checked="selectedClipIds.includes(clip.id)"
                    :aria-label="`Pilih ${clip.angleTitle} untuk ZIP`"
                    class="mt-1 w-4 h-4 shrink-0 cursor-pointer accent-emerald-600"
                    @change="toggleClipSelection(clip.id)"
                  />
                  <h2 class="studio-heading text-base font-bold leading-snug break-words">{{ clip.angleTitle }}</h2>
                </div>
                <span
                  class="px-2 py-0.5 rounded text-[11px] font-semibold uppercase whitespace-nowrap shrink-0"
                  :class="
                    clip.status === 'ready'
                      ? 'studio-badge-ok'
                      : clip.status === 'failed'
                        ? 'studio-badge-err'
                        : 'studio-badge-warn'
                  "
                >
                  {{ clip.status === 'ready' ? 'Siap' : clip.status }}
                </span>
              </div>

              <!-- Badge Viral Score, Brief Compliance & Final -->
              <div v-if="clip.activeVersion" class="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span
                  v-if="clipRemixBadge(clip.activeVersion.edl)"
                  class="px-2 py-0.5 rounded font-mono"
                  style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                >
                  {{ clipRemixBadge(clip.activeVersion.edl) }}
                </span>
                <span
                  v-if="typeof clip.activeVersion.viralScoreTotal === 'number'"
                  class="px-2 py-0.5 rounded font-mono inline-flex items-center gap-1"
                  :class="scoreBadgeClass(clip.activeVersion.viralScoreTotal)"
                >
                  <Award class="w-3.5 h-3.5" />
                  <span>Skor {{ clip.activeVersion.viralScoreTotal }}/100</span>
                </span>

                <span
                  v-if="clip.activeVersion.briefCompliance"
                  class="px-2 py-0.5 rounded uppercase inline-flex items-center gap-1"
                  :class="complianceBadgeClass(clip.activeVersion.briefCompliance)"
                >
                  <ShieldCheck class="w-3.5 h-3.5" />
                  <span>Brief: {{ clip.activeVersion.briefCompliance }}</span>
                </span>

                <span
                  v-if="clip.isApproved"
                  class="px-2 py-0.5 rounded uppercase studio-badge-ok"
                >
                  FINAL
                </span>
              </div>

              <p v-if="clip.hookSummary" class="text-xs studio-muted">
                Hook: "{{ clip.hookSummary }}"
              </p>

              <div v-if="clip.activeVersion" class="flex flex-wrap gap-1.5 font-mono text-[11px]">
                <span class="px-2 py-0.5 rounded" style="background: var(--bg-elevated);">
                  v{{ clip.activeVersion.versionNumber }} ({{ clip.versionCount }} ver) | {{ clip.activeVersion.actualDurationSec?.toFixed(1) ?? '-' }}s
                </span>
                <span
                  class="px-2 py-0.5 rounded inline-flex items-center gap-1"
                  style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                >
                  <VolumeX v-if="clip.activeVersion.edl?.audio.muteOriginal" class="w-3 h-3" />
                  <Volume2 v-else class="w-3 h-3" />
                  <span>{{ audioSummary(clip.activeVersion.edl) }}</span>
                </span>
              </div>
            </div>
          </div>

          <div
            class="p-4 pt-3 space-y-2"
            :style="{ borderTop: themeStore.current === 'creator-tactile' ? '2px solid #0f172a' : '1px solid var(--border-color)' }"
          >
            <NuxtLink
              v-if="clip.status === 'ready' && clip.activeVersion?.hasVideo"
              :to="`/clips/${clip.id}`"
              class="studio-btn-primary w-full text-xs"
            >
              <SlidersHorizontal class="w-4 h-4" />
              <span>Inspeksi, Playbook & Edit</span>
            </NuxtLink>

            <div
              v-if="clip.status === 'ready' && clip.activeVersion?.hasVideo"
              class="grid grid-cols-2 gap-2"
            >
              <a
                :href="`/api/clips/${clip.id}/download?type=mp4&versionId=${clip.activeVersion.id}`"
                class="studio-btn-secondary text-xs !min-h-[40px]"
                title="Unduh file MP4"
              >
                <Download class="w-3.5 h-3.5" />
                <span>Unduh MP4</span>
              </a>

              <a
                :href="`/api/clips/${clip.id}/download?type=playbook&versionId=${clip.activeVersion.id}`"
                class="studio-btn-secondary text-xs !min-h-[40px]"
                title="Unduh Upload Playbook (.txt)"
              >
                <FileText class="w-3.5 h-3.5" />
                <span>Playbook .txt</span>
              </a>
            </div>

            <button
              v-if="clip.status === 'failed'"
              type="button"
              class="studio-btn-primary w-full text-xs"
              @click="handleRetryClip(clip.id)"
            >
              <RotateCcw class="w-4 h-4" />
              <span>Retry Klip Ini</span>
            </button>
          </div>
        </article>
      </div>

      <div v-else-if="batch && batch.clips.length > 0" class="studio-card p-6 text-center text-sm studio-muted">
        Tidak ada variasi yang cocok dengan filter terpilih. Pilih "Semua" untuk melihat seluruh variasi.
      </div>
    </div>
  </StudioShell>
</template>
