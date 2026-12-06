<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import {
  formatStudioPlatformLabel,
  type AuditCheckpointStage,
  type AuditVerdict,
  type StudioWorkspaceId,
  type VirtualTeamRoleCard
} from '@clip/shared';
import {
  Award,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Flame,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Users
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import { apiRequest } from '~/composables/useApi';
import { useWorkspaceStore } from '~/stores/workspace';
import { addDaysDateKey, todayLocalDateKey } from '~/utils/calendar-grid';

interface AuditEntityItem {
  entityId: string;
  parentId: string;
  entityTitle: string;
  parentTitle: string;
  platform: string;
  status: string;
  publishStatus: string;
  scheduledDate: string | null;
  deadlineDate: string | null;
  qualityHint: string;
  complianceRisk: 'safe' | 'warning' | 'high_risk';
  detailRoute: string;
  auditCount: number;
  latestAuditId: string | null;
  latestVerdict: AuditVerdict | null;
  latestScore: number | null;
  latestStage: AuditCheckpointStage | null;
  prefillMetrics: {
    views: number;
    stayedToWatchPct: number | null;
    engagementRatePct: number | null;
    productClicks: number;
    ordersCount: number;
    gmvIdr: number;
  };
}

interface AuditRecordItem {
  id: string;
  workspaceType: StudioWorkspaceId;
  entityId: string;
  parentId: string;
  entityTitle: string;
  parentTitle: string;
  platform: string;
  checkpointStage: AuditCheckpointStage;
  checkpointLabel: string;
  views: number;
  stayedToWatchPct: number | null;
  engagementRatePct: number | null;
  productClicks: number;
  ordersCount: number;
  gmvIdr: number;
  ctrPct: number;
  cvrPct: number;
  estimatedPayoutIdr: number;
  overallScore: number;
  verdict: AuditVerdict;
  roles: VirtualTeamRoleCard[];
  nextActions: string[];
  aiSummary: string | null;
  aiEnhanced: boolean;
  notes: string | null;
  spawnedSprintCount: number;
  createdAt: string;
  updatedAt: string;
}

interface AuditOverviewResponse {
  workspaceType: StudioWorkspaceId;
  summary: {
    totalEntities: number;
    auditedCount: number;
    scaleCount: number;
    iterateCount: number;
    killCount: number;
    avgScore: number;
    totalEstimatedPayoutIdr: number;
    totalGmvIdr: number;
  };
  entities: AuditEntityItem[];
  records: AuditRecordItem[];
}

const STAGES: Array<{ id: AuditCheckpointStage; label: string }> = [
  { id: 'pre_flight', label: 'Pre-Flight' },
  { id: 'h1', label: 'H+1' },
  { id: 'h3', label: 'H+3' },
  { id: 'h7', label: 'H+7' },
  { id: 'h14', label: 'H+14' },
  { id: 'h30', label: 'H+30' }
];

const route = useRoute();
const workspaceStore = useWorkspaceStore();

const activeWorkspace = ref<StudioWorkspaceId>('clipper');
const overview = ref<AuditOverviewResponse | null>(null);
const selectedEntityId = ref(typeof route.query.entityId === 'string' ? route.query.entityId : '');
const selectedAuditId = ref('');
const entityFilter = ref<'all' | 'published' | 'audited'>('all');

// Form Checkpoint
const formStage = ref<AuditCheckpointStage>('h3');
const formViews = ref(0);
const formStayedPct = ref<string>('');
const formErPct = ref<string>('');
const formProductClicks = ref(0);
const formOrdersCount = ref(0);
const formGmvIdr = ref(0);
const formCpmUsd = ref<string>('');
const formNotes = ref('');

// Form Spawn Sprint 7 Hari
const spawnStartDate = ref(addDaysDateKey(todayLocalDateKey(), 1));
const spawnSlot = ref('19:00-21:00 WIB');

const loading = ref(false);
const busyAction = ref('');
const notice = ref<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);

const entities = computed(() => overview.value?.entities ?? []);
const records = computed(() => overview.value?.records ?? []);

const filteredEntities = computed(() => {
  if (entityFilter.value === 'published') {
    return entities.value.filter((e) => e.publishStatus === 'published');
  }
  if (entityFilter.value === 'audited') {
    return entities.value.filter((e) => e.auditCount > 0);
  }
  return entities.value;
});

const selectedEntity = computed(
  () => entities.value.find((e) => e.entityId === selectedEntityId.value) ?? entities.value[0] ?? null
);

const entityHistory = computed(() => {
  if (!selectedEntity.value) return [];
  return records.value.filter((r) => r.entityId === selectedEntity.value!.entityId);
});

const activeAudit = computed(() => {
  if (selectedAuditId.value) {
    const found = entityHistory.value.find((r) => r.id === selectedAuditId.value);
    if (found) return found;
  }
  return entityHistory.value[0] ?? null;
});

function formatRupiah(val: number): string {
  return `Rp${Math.round(val || 0).toLocaleString('id-ID')}`;
}

function verdictBadgeClass(verdict: AuditVerdict | null): string {
  if (verdict === 'SCALE') return 'studio-badge-ok';
  if (verdict === 'KILL') return 'studio-badge-err';
  return 'studio-badge-warn';
}

function roleStatusClass(status: 'pass' | 'warn' | 'fail'): string {
  if (status === 'pass') return 'studio-badge-ok';
  if (status === 'fail') return 'studio-badge-err';
  return 'studio-badge-warn';
}

function parseStageQuery(raw: unknown): AuditCheckpointStage | null {
  const val = String(raw || '').toLowerCase();
  if (val === 'pre_flight' || val === 'h1' || val === 'h3' || val === 'h7' || val === 'h14' || val === 'h30') {
    return val;
  }
  if (val === 'h+1') return 'h1';
  if (val === 'h+3') return 'h3';
  if (val === 'h+7') return 'h7';
  return null;
}

function hydrateFormFromEntity(entity: AuditEntityItem | null) {
  if (!entity) return;
  formViews.value = entity.prefillMetrics.views ?? 0;
  formStayedPct.value =
    entity.prefillMetrics.stayedToWatchPct !== null ? String(entity.prefillMetrics.stayedToWatchPct) : '';
  formErPct.value =
    entity.prefillMetrics.engagementRatePct !== null ? String(entity.prefillMetrics.engagementRatePct) : '';
  formProductClicks.value = entity.prefillMetrics.productClicks ?? 0;
  formOrdersCount.value = entity.prefillMetrics.ordersCount ?? 0;
  formGmvIdr.value = entity.prefillMetrics.gmvIdr ?? 0;
  selectedAuditId.value = entity.latestAuditId ?? '';
}

async function fetchOverview() {
  loading.value = true;
  try {
    const res = await apiRequest<AuditOverviewResponse>(
      `/api/audit/overview?workspace=${activeWorkspace.value}`
    );
    if (res.data) {
      overview.value = res.data;
      if (!selectedEntityId.value || !res.data.entities.some((e) => e.entityId === selectedEntityId.value)) {
        selectedEntityId.value = res.data.entities[0]?.entityId ?? '';
      }
      hydrateFormFromEntity(selectedEntity.value);
    }
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal memuat Pusat Audit Tim Virtual.'
    };
  } finally {
    loading.value = false;
  }
}

function switchAuditWorkspace(next: StudioWorkspaceId) {
  if (activeWorkspace.value === next) return;
  activeWorkspace.value = next;
  workspaceStore.setWorkspace(next);
  selectedEntityId.value = '';
  selectedAuditId.value = '';
  notice.value = null;
  void fetchOverview();
}

function selectEntity(entity: AuditEntityItem) {
  selectedEntityId.value = entity.entityId;
  hydrateFormFromEntity(entity);
  notice.value = null;
}

async function handleRunAudit(useAi: boolean) {
  if (!selectedEntity.value) return;
  busyAction.value = useAi ? 'audit-ai' : 'audit-local';
  notice.value = null;
  try {
    const stayedNum = formStayedPct.value.trim() !== '' ? Number(formStayedPct.value) : null;
    const erNum = formErPct.value.trim() !== '' ? Number(formErPct.value) : null;
    const cpmNum = formCpmUsd.value.trim() !== '' ? Number(formCpmUsd.value) : null;

    const res = await apiRequest<AuditRecordItem>('/api/audit/evaluate', {
      method: 'POST',
      body: JSON.stringify({
        workspaceType: activeWorkspace.value,
        entityId: selectedEntity.value.entityId,
        checkpointStage: formStage.value,
        views: Math.max(0, Number(formViews.value) || 0),
        stayedToWatchPct: stayedNum !== null && Number.isFinite(stayedNum) ? stayedNum : null,
        engagementRatePct: erNum !== null && Number.isFinite(erNum) ? erNum : null,
        productClicks: Math.max(0, Number(formProductClicks.value) || 0),
        ordersCount: Math.max(0, Number(formOrdersCount.value) || 0),
        gmvIdr: Math.max(0, Number(formGmvIdr.value) || 0),
        estimatedCpmUsd: cpmNum !== null && Number.isFinite(cpmNum) ? cpmNum : null,
        notes: formNotes.value.trim() || null,
        useAi
      })
    });

    if (res.data) {
      selectedAuditId.value = res.data.id;
      notice.value = {
        type: res.data.verdict === 'SCALE' ? 'ok' : res.data.verdict === 'KILL' ? 'err' : 'warn',
        text: `Rapat 4 Peran selesai! Vonis: ${res.data.verdict} (${res.data.overallScore}/100)${res.data.aiEnhanced ? ' dengan ringkasan AI BYOK.' : ' ($0 deterministik lokal).'}`
      };
    }
    await fetchOverview();
    if (res.data?.id) selectedAuditId.value = res.data.id;
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal menjalankan rapat audit tim virtual.'
    };
  } finally {
    busyAction.value = '';
  }
}

async function handleSpawnNextSprint() {
  if (!activeAudit.value) return;
  busyAction.value = 'spawn';
  notice.value = null;
  try {
    const res = await apiRequest<{
      createdCount: number;
      exploitCount: number;
      exploreCount: number;
      startDate: string;
    }>(`/api/audit/${activeAudit.value.id}/spawn-next-sprint`, {
      method: 'POST',
      body: JSON.stringify({
        startDate: spawnStartDate.value,
        defaultSlot: spawnSlot.value
      })
    });
    if (res.data) {
      notice.value = {
        type: 'ok',
        text: `Berhasil menyusun ${res.data.createdCount} jadwal Sprint 7 Hari berikutnya (${res.data.exploitCount} Exploit 70% + ${res.data.exploreCount} Explore 30%) mulai ${res.data.startDate}! Buka Kalender Affiliate atau Studio untuk render.`
      };
    }
    await fetchOverview();
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal menyusun sprint 7 hari berikutnya.'
    };
  } finally {
    busyAction.value = '';
  }
}

async function handleDeleteAudit(auditId: string) {
  busyAction.value = 'delete';
  notice.value = null;
  try {
    await apiRequest(`/api/audit/${auditId}`, { method: 'DELETE' });
    if (selectedAuditId.value === auditId) selectedAuditId.value = '';
    notice.value = { type: 'ok', text: 'Catatan rapat audit berhasil dihapus.' };
    await fetchOverview();
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal menghapus catatan audit.'
    };
  } finally {
    busyAction.value = '';
  }
}

watch(
  () => workspaceStore.current,
  (next) => {
    if (next !== activeWorkspace.value) {
      activeWorkspace.value = next;
      selectedEntityId.value = '';
      selectedAuditId.value = '';
      void fetchOverview();
    }
  }
);

onMounted(() => {
  workspaceStore.syncFromRoute(route.path, route.query.workspace);
  activeWorkspace.value =
    route.query.workspace === 'affiliate'
      ? 'affiliate'
      : route.query.workspace === 'clipper'
        ? 'clipper'
        : workspaceStore.current;
  const stageFromQuery = parseStageQuery(route.query.stage);
  if (stageFromQuery) formStage.value = stageFromQuery;
  void fetchOverview();
});
</script>

<template>
  <StudioShell>
    <div class="space-y-5 min-w-0">
      <!-- Header & Pemilih Workspace -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1 min-w-0">
          <h1 class="studio-heading text-2xl md:text-3xl font-bold inline-flex items-center gap-2">
            <Users class="w-6 h-6 shrink-0" style="color: var(--accent-bg);" />
            <span>Pusat Audit &amp; Evaluasi Tim Virtual (4 Peran)</span>
          </h1>
          <p class="text-sm studio-muted max-w-2xl leading-relaxed">
            Catat checkpoint berkala (Pre-Flight, H+1, H+3, H+7, H+14, H+30), tinjau rapat 4 peran independen secara gratis ($0 lokal) atau opt-in AI BYOK, lalu ubah sudut pemenang menjadi Sprint 7 Hari berikutnya.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex rounded p-1 gap-1" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
            <button
              type="button"
              class="px-3 py-1.5 rounded text-xs font-bold transition-colors"
              :style="activeWorkspace === 'clipper' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : {}"
              @click="switchAuditWorkspace('clipper')"
            >
              Clipper Rewards
            </button>
            <button
              type="button"
              class="px-3 py-1.5 rounded text-xs font-bold transition-colors"
              :style="activeWorkspace === 'affiliate' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : {}"
              @click="switchAuditWorkspace('affiliate')"
            >
              Affiliate Commerce
            </button>
          </div>

          <NuxtLink
            :to="activeWorkspace === 'affiliate' ? '/calendar?workspace=affiliate' : '/calendar'"
            class="studio-btn-secondary !min-h-[38px] text-xs"
          >
            <CalendarDays class="w-3.5 h-3.5" />
            <span>Buka Kalender</span>
          </NuxtLink>

          <button
            type="button"
            class="studio-btn-secondary !min-h-[38px] !px-2.5"
            title="Segarkan data audit"
            :disabled="loading"
            @click="fetchOverview"
          >
            <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': loading }" />
          </button>
        </div>
      </div>

      <!-- Notifikasi -->
      <div
        v-if="notice"
        class="p-3.5 rounded text-sm font-medium"
        :class="notice.type === 'ok' ? 'studio-badge-ok' : notice.type === 'warn' ? 'studio-badge-warn' : 'studio-badge-err'"
        role="status"
      >
        {{ notice.text }}
      </div>

      <!-- 5 Kartu KPI -->
      <section class="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div class="studio-card p-3.5 space-y-1">
          <span class="text-xs font-semibold studio-muted">Konten Diaudit</span>
          <p class="studio-heading text-2xl font-extrabold font-mono">
            {{ overview?.summary.auditedCount ?? 0 }}/{{ overview?.summary.totalEntities ?? 0 }}
          </p>
          <span class="text-[11px] studio-muted">Rata-rata Skor: {{ overview?.summary.avgScore ?? 0 }}/100</span>
        </div>

        <div class="studio-card p-3.5 space-y-1">
          <span class="text-xs font-semibold studio-muted">Vonis SCALE</span>
          <p class="studio-heading text-2xl font-extrabold font-mono" style="color: var(--status-ok-fg);">
            {{ overview?.summary.scaleCount ?? 0 }}
          </p>
          <span class="text-[11px] studio-muted">Siap digandakan 70/30</span>
        </div>

        <div class="studio-card p-3.5 space-y-1">
          <span class="text-xs font-semibold studio-muted">Vonis ITERATE</span>
          <p class="studio-heading text-2xl font-extrabold font-mono" style="color: var(--status-warn-fg);">
            {{ overview?.summary.iterateCount ?? 0 }}
          </p>
          <span class="text-[11px] studio-muted">Perlu uji hook / pantau</span>
        </div>

        <div class="studio-card p-3.5 space-y-1">
          <span class="text-xs font-semibold studio-muted">Vonis KILL</span>
          <p class="studio-heading text-2xl font-extrabold font-mono" style="color: var(--status-err-fg);">
            {{ overview?.summary.killCount ?? 0 }}
          </p>
          <span class="text-[11px] studio-muted">Alihkan slot ke angle lain</span>
        </div>

        <div class="studio-card p-3.5 space-y-1 col-span-2 lg:col-span-1">
          <span class="text-xs font-semibold studio-muted">
            {{ activeWorkspace === 'affiliate' ? 'Est. Komisi Tercatat' : 'Proyeksi Payout CPM' }}
          </span>
          <p class="studio-heading text-xl font-extrabold font-mono" style="color: var(--accent-bg);">
            {{ formatRupiah(overview?.summary.totalEstimatedPayoutIdr ?? 0) }}
          </p>
          <span class="text-[11px] studio-muted">
            {{ activeWorkspace === 'affiliate' ? `GMV: ${formatRupiah(overview?.summary.totalGmvIdr ?? 0)}` : 'Berdasarkan input CPM aktual' }}
          </span>
        </div>
      </section>

      <!-- State Kosong -->
      <section v-if="!loading && entities.length === 0" class="studio-card p-8 text-center space-y-3">
        <ClipboardCheck class="w-10 h-10 mx-auto studio-muted" />
        <h2 class="studio-heading text-lg font-bold">
          {{ activeWorkspace === 'affiliate' ? 'Belum Ada Proyek Video Affiliate untuk Diaudit' : 'Belum Ada Klip Campaign untuk Diaudit' }}
        </h2>
        <p class="text-sm studio-muted max-w-md mx-auto">
          {{
            activeWorkspace === 'affiliate'
              ? 'Buat produk dan susun Sprint 7 Hari terlebih dahulu di Studio Affiliate agar dapat dievaluasi oleh Tim Virtual.'
              : 'Buat campaign dan render batch klip terlebih dahulu agar dapat diaudit oleh 4 peran Tim Virtual.'
          }}
        </p>
        <NuxtLink
          :to="activeWorkspace === 'affiliate' ? '/affiliate/studio' : '/campaigns'"
          class="studio-btn-primary text-xs inline-flex"
        >
          <span>{{ activeWorkspace === 'affiliate' ? 'Buka Studio Video Affiliate' : 'Buka Daftar Campaign' }}</span>
        </NuxtLink>
      </section>

      <!-- Grid Master-Detail Utama -->
      <div v-else class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <!-- KOLOM KIRI: Daftar Konten -->
        <aside class="lg:col-span-4 studio-card p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h2 class="studio-heading text-sm font-bold">
              {{ activeWorkspace === 'affiliate' ? 'Proyek Video Affiliate' : 'Klip Content Rewards' }}
            </h2>
            <span class="font-mono text-xs studio-muted">{{ filteredEntities.length }} item</span>
          </div>

          <div class="grid grid-cols-3 gap-1 text-[11px]">
            <button
              v-for="tab in ([
                { id: 'all', label: 'Semua' },
                { id: 'published', label: 'Tayang' },
                { id: 'audited', label: 'Diaudit' }
              ] as const)"
              :key="tab.id"
              type="button"
              class="py-1.5 rounded font-bold"
              :style="entityFilter === tab.id ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-elevated)' }"
              @click="entityFilter = tab.id"
            >
              {{ tab.label }}
            </button>
          </div>

          <div class="space-y-2 max-h-[640px] overflow-y-auto pr-0.5">
            <button
              v-for="item in filteredEntities"
              :key="item.entityId"
              type="button"
              class="w-full text-left p-3 rounded space-y-1.5 text-xs transition-colors"
              :style="{
                background: selectedEntity?.entityId === item.entityId ? 'var(--accent-soft-bg)' : 'var(--bg-elevated)',
                border: selectedEntity?.entityId === item.entityId ? '1.5px solid var(--accent-bg)' : '1px solid var(--border-color)'
              }"
              @click="selectEntity(item)"
            >
              <div class="flex items-center justify-between gap-1.5 flex-wrap">
                <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded" style="background: var(--bg-surface);">
                  {{ formatStudioPlatformLabel(item.platform) }}
                </span>
                <span
                  v-if="item.latestVerdict"
                  class="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono"
                  :class="verdictBadgeClass(item.latestVerdict)"
                >
                  {{ item.latestVerdict }} ({{ item.latestScore }})
                </span>
                <span v-else class="text-[10px] studio-muted font-semibold">Belum Diaudit</span>
              </div>
              <p class="font-bold leading-snug line-clamp-2">{{ item.entityTitle }}</p>
              <p class="text-[11px] studio-muted truncate">{{ item.parentTitle }}</p>
              <p class="text-[10px] font-mono studio-muted truncate">{{ item.qualityHint }}</p>
            </button>
          </div>
        </aside>

        <!-- KOLOM KANAN: Form Checkpoint + Rapat 4 Peran + Auto-Feed Sprint -->
        <section v-if="selectedEntity" class="lg:col-span-8 space-y-5 min-w-0">
          <!-- Panel 1: Form Input Checkpoint Berkala -->
          <div class="studio-card p-5 space-y-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="space-y-1 min-w-0">
                <div class="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                  <span class="px-2 py-0.5 rounded font-mono" style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);">
                    {{ formatStudioPlatformLabel(selectedEntity.platform) }}
                  </span>
                  <span
                    class="px-2 py-0.5 rounded"
                    :class="selectedEntity.complianceRisk === 'high_risk' ? 'studio-badge-err' : selectedEntity.complianceRisk === 'warning' ? 'studio-badge-warn' : 'studio-badge-ok'"
                  >
                    {{ selectedEntity.complianceRisk === 'high_risk' ? 'Risiko Tinggi' : selectedEntity.complianceRisk === 'warning' ? 'Perlu Cek' : 'Compliance Aman' }}
                  </span>
                  <span v-if="selectedEntity.scheduledDate" class="font-mono text-[11px] studio-muted">
                    Jadwal: {{ selectedEntity.scheduledDate }}
                  </span>
                </div>
                <h2 class="studio-heading text-lg font-bold break-words">{{ selectedEntity.entityTitle }}</h2>
                <p class="text-xs studio-muted">{{ selectedEntity.parentTitle }} | {{ selectedEntity.qualityHint }}</p>
              </div>

              <NuxtLink :to="selectedEntity.detailRoute" class="studio-btn-secondary !min-h-[36px] text-xs shrink-0">
                <ExternalLink class="w-3.5 h-3.5" />
                <span>{{ activeWorkspace === 'affiliate' ? 'Buka Studio Affiliate' : 'Buka Inspektor Klip' }}</span>
              </NuxtLink>
            </div>

            <!-- Pemilih Tahap Checkpoint -->
            <div class="space-y-1.5">
              <span class="block text-xs font-bold">Tahap Checkpoint Evaluasi</span>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="st in STAGES"
                  :key="st.id"
                  type="button"
                  class="px-3 py-1.5 rounded text-xs font-bold font-mono"
                  :style="formStage === st.id ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-elevated)' }"
                  @click="formStage = st.id"
                >
                  {{ st.label }}
                </button>
              </div>
            </div>

            <!-- Input Metrik -->
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div class="space-y-1">
                <label class="block font-semibold">Total Views</label>
                <input v-model.number="formViews" type="number" min="0" class="studio-input !min-h-[38px] text-xs font-mono" />
              </div>

              <div class="space-y-1">
                <label class="block font-semibold">Retensi 3 Detik (%)</label>
                <input v-model="formStayedPct" type="number" min="0" max="100" step="0.1" placeholder="mis. 62.5" class="studio-input !min-h-[38px] text-xs font-mono" />
              </div>

              <div v-if="activeWorkspace === 'clipper'" class="space-y-1">
                <label class="block font-semibold">Engagement Rate (%)</label>
                <input v-model="formErPct" type="number" min="0" max="100" step="0.1" placeholder="mis. 5.4" class="studio-input !min-h-[38px] text-xs font-mono" />
              </div>

              <div v-if="activeWorkspace === 'clipper'" class="space-y-1">
                <label class="block font-semibold">Estimasi CPM (USD, Opsional)</label>
                <input v-model="formCpmUsd" type="number" min="0" max="500" step="0.1" placeholder="mis. 1.5" class="studio-input !min-h-[38px] text-xs font-mono" />
              </div>

              <template v-if="activeWorkspace === 'affiliate'">
                <div class="space-y-1">
                  <label class="block font-semibold">Klik Keranjang</label>
                  <input v-model.number="formProductClicks" type="number" min="0" class="studio-input !min-h-[38px] text-xs font-mono" />
                </div>

                <div class="space-y-1">
                  <label class="block font-semibold">Jumlah Order</label>
                  <input v-model.number="formOrdersCount" type="number" min="0" class="studio-input !min-h-[38px] text-xs font-mono" />
                </div>

                <div class="space-y-1">
                  <label class="block font-semibold">GMV Terjual (Rp)</label>
                  <input v-model.number="formGmvIdr" type="number" min="0" step="1000" class="studio-input !min-h-[38px] text-xs font-mono" />
                </div>
              </template>

              <div class="space-y-1 col-span-2 sm:col-span-3">
                <label class="block font-semibold">Catatan Lapangan (Opsional)</label>
                <input
                  v-model="formNotes"
                  type="text"
                  maxlength="500"
                  placeholder="Contoh: Komentar banyak menanyakan ukuran botol dan promo jam 20.00 WIB"
                  class="studio-input !min-h-[38px] text-xs"
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                class="studio-btn-primary text-xs"
                :disabled="Boolean(busyAction)"
                @click="handleRunAudit(false)"
              >
                <BarChart3 class="w-4 h-4" />
                <span>{{ busyAction === 'audit-local' ? 'Menjalankan Rapat...' : 'Jalankan Rapat 4 Peran ($0 Lokal)' }}</span>
              </button>

              <button
                type="button"
                class="studio-btn-secondary text-xs"
                :disabled="Boolean(busyAction)"
                @click="handleRunAudit(true)"
              >
                <Sparkles class="w-4 h-4" />
                <span>{{ busyAction === 'audit-ai' ? 'Memanggil AI BYOK...' : 'Perdalam Ringkasan via AI BYOK (Opsional)' }}</span>
              </button>
            </div>
          </div>

          <!-- Panel 2: Hasil Rapat 4 Peran Tim Virtual -->
          <div v-if="activeAudit" class="studio-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3 pb-3" style="border-bottom: 1px solid var(--border-color);">
              <div class="space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="px-2.5 py-1 rounded text-xs font-extrabold font-mono" :class="verdictBadgeClass(activeAudit.verdict)">
                    VONIS: {{ activeAudit.verdict }}
                  </span>
                  <span class="font-mono text-sm font-extrabold">Skor Tim: {{ activeAudit.overallScore }}/100</span>
                  <span class="px-2 py-0.5 rounded text-[11px] font-mono" style="background: var(--bg-elevated);">
                    {{ activeAudit.checkpointLabel }}
                  </span>
                  <span v-if="activeAudit.aiEnhanced" class="px-2 py-0.5 rounded text-[10px] font-bold studio-badge-ok">
                    AI BYOK
                  </span>
                </div>
                <p class="text-xs studio-muted font-mono">
                  Views: {{ activeAudit.views.toLocaleString('id-ID') }}
                  <template v-if="activeWorkspace === 'affiliate'">
                    | CTR Keranjang: {{ activeAudit.ctrPct }}% | CVR Order: {{ activeAudit.cvrPct }}% | Est. Komisi: {{ formatRupiah(activeAudit.estimatedPayoutIdr) }}
                  </template>
                  <template v-else>
                    | ER: {{ activeAudit.engagementRatePct ?? '-' }}% | Proyeksi CPM: {{ formatRupiah(activeAudit.estimatedPayoutIdr) }}
                  </template>
                </p>
              </div>

              <button
                type="button"
                class="studio-btn-secondary !min-h-[34px] !px-2.5 text-xs studio-muted"
                title="Hapus catatan audit ini"
                @click="handleDeleteAudit(activeAudit.id)"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </div>

            <div v-if="activeAudit.aiSummary" class="p-3 rounded text-xs space-y-1" style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);">
              <p class="font-bold">Ringkasan Koordinator AI BYOK:</p>
              <p>{{ activeAudit.aiSummary }}</p>
            </div>

            <!-- Grid 4 Peran Independen -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <article
                v-for="role in activeAudit.roles"
                :key="role.roleId"
                class="p-3.5 rounded space-y-2 text-xs"
                style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold inline-flex items-center gap-1.5">
                    <Flame v-if="role.roleId === 'creative_strategist'" class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
                    <ShieldCheck v-else-if="role.roleId === 'editor_qa' && role.status === 'pass'" class="w-3.5 h-3.5" style="color: var(--status-ok-fg);" />
                    <ShieldAlert v-else-if="role.roleId === 'editor_qa'" class="w-3.5 h-3.5" style="color: var(--status-err-fg);" />
                    <TrendingUp v-else-if="role.roleId === 'growth_analyst'" class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
                    <Award v-else class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
                    <span>{{ role.roleTitle }}</span>
                  </span>
                  <span class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold" :class="roleStatusClass(role.status)">
                    {{ role.score }}/100
                  </span>
                </div>

                <p class="font-semibold leading-snug">{{ role.headline }}</p>

                <ul class="list-disc pl-4 space-y-0.5 studio-muted">
                  <li v-for="(f, idx) in role.findings" :key="idx">{{ f }}</li>
                </ul>

                <p class="pt-1.5 text-[11px] font-medium" style="border-top: 1px solid var(--border-color);">
                  <strong>Aksi:</strong> {{ role.recommendation }}
                </p>
              </article>
            </div>

            <!-- Auto-Feed Sprint 7 Hari Berikutnya (Affiliate) / Aksi Lanjutan (Clipper) -->
            <div
              v-if="activeWorkspace === 'affiliate'"
              class="p-4 rounded space-y-3 text-xs"
              style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p class="font-bold text-sm">Auto-Feed Sprint 7 Hari Berikutnya (70% Exploit / 30% Explore)</p>
                  <p class="studio-muted">
                    Otomatis membuat 5 variasi sudut pemenang + 2 sudut eksplorasi baru ke Kalender Affiliate (dilindungi Pre-Flight Anti-Overclaim Guard).
                  </p>
                </div>
                <span v-if="activeAudit.spawnedSprintCount > 0" class="px-2 py-0.5 rounded font-mono font-bold studio-badge-ok">
                  Sudah Lahirkan {{ activeAudit.spawnedSprintCount }} Proyek
                </span>
              </div>

              <div class="flex flex-wrap items-end gap-2">
                <div class="space-y-1">
                  <label class="block font-semibold">Tanggal Mulai Sprint</label>
                  <input v-model="spawnStartDate" type="date" class="studio-input !min-h-[38px] text-xs font-mono" />
                </div>
                <div class="space-y-1">
                  <label class="block font-semibold">Slot Jam Default</label>
                  <input v-model="spawnSlot" type="text" class="studio-input !min-h-[38px] text-xs font-mono w-40" />
                </div>
                <button
                  type="button"
                  class="studio-btn-primary !min-h-[38px] text-xs"
                  :disabled="Boolean(busyAction)"
                  @click="handleSpawnNextSprint"
                >
                  <Sparkles class="w-4 h-4" />
                  <span>{{ busyAction === 'spawn' ? 'Menyusun Sprint...' : 'Susun Sprint 7 Hari Berikutnya (70/30)' }}</span>
                </button>
              </div>
            </div>

            <div v-else class="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <NuxtLink :to="`/clips/${activeAudit.entityId}`" class="studio-btn-primary !min-h-[38px] text-xs">
                <CheckCircle2 class="w-4 h-4" />
                <span>Buka Inspektor Klip (Edit Prompt / Autopsi)</span>
              </NuxtLink>
              <NuxtLink :to="`/campaigns/${activeAudit.parentId}/studio`" class="studio-btn-secondary !min-h-[38px] text-xs">
                <span>Buka Studio Campaign</span>
              </NuxtLink>
            </div>
          </div>

          <!-- Panel 3: Riwayat Checkpoint Entitas -->
          <div v-if="entityHistory.length > 0" class="studio-card p-4 space-y-2.5 text-xs">
            <h3 class="studio-heading text-sm font-bold">Riwayat Evaluasi Checkpoint ({{ entityHistory.length }})</h3>
            <div class="space-y-1.5">
              <button
                v-for="rec in entityHistory"
                :key="rec.id"
                type="button"
                class="w-full text-left p-2.5 rounded flex flex-wrap items-center justify-between gap-2"
                :style="{
                  background: activeAudit?.id === rec.id ? 'var(--accent-soft-bg)' : 'var(--bg-elevated)',
                  border: activeAudit?.id === rec.id ? '1px solid var(--accent-bg)' : '1px solid var(--border-color)'
                }"
                @click="selectedAuditId = rec.id"
              >
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="px-1.5 py-0.5 rounded font-mono font-bold text-[10px]" :class="verdictBadgeClass(rec.verdict)">
                    {{ rec.verdict }} ({{ rec.overallScore }})
                  </span>
                  <span class="font-bold">{{ rec.checkpointLabel }}</span>
                  <span class="font-mono studio-muted">{{ rec.views.toLocaleString('id-ID') }} views</span>
                </div>
                <span class="font-mono text-[10px] studio-muted">{{ rec.createdAt.slice(0, 16).replace('T', ' ') }}</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  </StudioShell>
</template>
