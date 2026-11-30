<script setup lang="ts">
import { computed, ref } from 'vue';
import type { BriefCapabilityAudit, BriefContentCategory } from '@clip/shared';
import { Radar, RefreshCw, ShieldAlert, CheckCircle2, AlertTriangle, ArrowRight, Music2 } from 'lucide-vue-next';
import { apiRequest } from '~/composables/useApi';

const props = defineProps<{
  campaignId: string;
  audit: BriefCapabilityAudit | null;
  hasBrief: boolean;
}>();

const emit = defineEmits<{
  (e: 'updated', payload: { audit: BriefCapabilityAudit; insightsSyncedCount: number }): void;
}>();

const scanning = ref(false);
const errorText = ref('');
const showAllFindings = ref(false);

const categoryLabelMap: Record<BriefContentCategory, string> = {
  general: 'Campaign Konten Umum',
  music_live_performance: 'Live Performance Musik',
  podcast_talking: 'Podcast / Talking-Head',
  gaming: 'Gaming / Esports',
  product_ugc: 'Produk UGC / Promosi',
  cinema_trailer: 'Trailer / Sinematik'
};

const verdictBadge = computed(() => {
  if (!props.audit) return { cls: 'studio-badge-warn', text: 'Belum Dipindai' };
  if (props.audit.readinessVerdict === 'ready') return { cls: 'studio-badge-ok', text: 'Siap 100%' };
  if (props.audit.readinessVerdict === 'ready_with_caution') return { cls: 'studio-badge-warn', text: 'Siap Dengan Catatan' };
  return { cls: 'studio-badge-err', text: 'Perlu Adaptasi Fitur' };
});

const visibleFindings = computed(() => {
  const all = props.audit?.findings ?? [];
  if (showAllFindings.value) return all;
  return all.slice(0, 5);
});

async function handleReAudit() {
  scanning.value = true;
  errorText.value = '';
  try {
    const res = await apiRequest<{
      capabilityAudit: BriefCapabilityAudit;
      insightsSyncedCount: number;
    }>(`/api/campaigns/${props.campaignId}/brief/audit-capabilities`, {
      method: 'POST'
    });
    if (res.data?.capabilityAudit) {
      window.dispatchEvent(new CustomEvent('clipstudio:capabilities-updated'));
      emit('updated', {
        audit: res.data.capabilityAudit,
        insightsSyncedCount: res.data.insightsSyncedCount ?? 0
      });
    }
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : 'Gagal memindai kesiapan kapabilitas brief.';
  } finally {
    scanning.value = false;
  }
}

function statusPillClass(status: string): string {
  if (status === 'supported') return 'studio-badge-ok';
  if (status === 'partial') return 'studio-badge-warn';
  return 'studio-badge-err';
}

function statusPillLabel(status: string): string {
  if (status === 'supported') return 'SIAP';
  if (status === 'partial') return 'PARSIAL';
  return 'CELAH FITUR';
}

function severityLabel(sev: string): string {
  if (sev === 'critical') return 'KRITIS';
  if (sev === 'high') return 'TINGGI';
  if (sev === 'medium') return 'SEDANG';
  return 'RENDAH';
}
</script>

<template>
  <div
    v-if="hasBrief"
    class="p-4 rounded space-y-3"
    style="background: var(--bg-elevated); border: var(--border-width) solid var(--border-color);"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <Radar class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
        <div class="min-w-0">
          <h3 class="studio-heading text-sm font-bold leading-tight">
            Perisai Kapabilitas Sistem Terhadap Brief
          </h3>
          <p class="text-[11px] studio-muted">
            Membandingkan syarat brief dengan katalog modul aktif aplikasi secara otomatis.
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <span
          v-if="audit"
          class="px-2 py-0.5 text-[11px] font-mono font-bold rounded"
          :class="verdictBadge.cls"
        >
          {{ audit.readinessScore }}% - {{ verdictBadge.text }}
        </span>
        <button
          type="button"
          class="studio-btn-secondary text-xs py-1.5 px-2.5"
          :disabled="scanning"
          @click="handleReAudit"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="scanning ? 'animate-spin' : ''" />
          <span>{{ scanning ? 'Memindai...' : audit ? 'Pindai Ulang' : 'Pindai Kesiapan Brief' }}</span>
        </button>
      </div>
    </div>

    <div v-if="errorText" class="p-2.5 rounded text-xs studio-badge-err">
      {{ errorText }}
    </div>

    <div v-if="!audit" class="text-xs studio-muted">
      Brief ini belum memiliki catatan audit kapabilitas. Klik <strong>Pindai Kesiapan Brief</strong> untuk mengecek apakah seluruh syarat brief sudah terakomodir fitur saat ini.
    </div>

    <template v-else>
      <!-- Ringkasan & Metadata -->
      <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
        <span class="px-2 py-0.5 rounded" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
          Kategori: {{ categoryLabelMap[audit.detectedCategory] || audit.detectedCategory }}
        </span>
        <span
          class="px-2 py-0.5 rounded"
          :class="audit.visualSourceMode === 'sound_only_free_visual' ? 'studio-badge-ok' : ''"
          :style="audit.visualSourceMode === 'sound_only_free_visual' ? '' : 'background: var(--bg-surface); border: 1px solid var(--border-color);'"
        >
          Visual: {{ audit.visualSourceMode === 'sound_only_free_visual' ? 'Sound-Only (Bebas)' : 'Footage Resmi' }}
        </span>
        <span
          class="px-2 py-0.5 rounded"
          :class="audit.aiVisualPolicy === 'forbidden_no_ai' ? 'studio-badge-err' : 'studio-badge-ok'"
        >
          AI Visual: {{ audit.aiVisualPolicy === 'forbidden_no_ai' ? 'Dilarang Brief' : 'Diizinkan' }}
        </span>
        <span class="px-2 py-0.5 rounded studio-badge-ok">Siap: {{ audit.supportedCount }}</span>
        <span class="px-2 py-0.5 rounded studio-badge-warn">Parsial: {{ audit.partialCount }}</span>
        <span class="px-2 py-0.5 rounded studio-badge-err">Celah: {{ audit.gapCount }}</span>
        <span class="studio-muted ml-auto">
          {{ audit.docsIndexedCount }} modul diperiksa ({{ audit.systemVersion }})
        </span>
      </div>

      <!-- Banner Pengalihan 1-Klik ke Semantic Music Video Studio saat Brief Sound-Only -->
      <div
        v-if="audit.visualSourceMode === 'sound_only_free_visual'"
        class="p-3 rounded flex flex-wrap items-center justify-between gap-3"
        style="background: var(--accent-soft-bg); border: 1px solid var(--accent-bg);"
      >
        <div class="space-y-0.5 min-w-0">
          <p class="text-xs font-bold flex items-center gap-1.5" style="color: var(--accent-soft-fg);">
            <Music2 class="w-4 h-4 shrink-0" />
            <span>Brief Sound-Only (Visual Bebas) Terdeteksi!</span>
          </p>
          <p class="text-[11px] leading-snug" style="color: var(--accent-soft-fg);">
            Brief ini membebaskan visual sinematik sesuai lagu/lirik. Lanjutkan di Semantic Music Video Studio untuk cek kesiapan perangkat (Opsi A/B/C), pindai BPM, dan susun Storyboard Beat-Locked.
          </p>
        </div>
        <NuxtLink
          :to="`/music-studio?campaignId=${campaignId}`"
          class="studio-btn-primary text-xs py-2 px-3 shrink-0"
        >
          <Music2 class="w-3.5 h-3.5" />
          <span>Buka di Music Studio</span>
          <ArrowRight class="w-3.5 h-3.5" />
        </NuxtLink>
      </div>

      <p class="text-xs leading-relaxed">{{ audit.summary }}</p>

      <!-- Peringatan Risiko Payout Kritis -->
      <div
        v-if="audit.criticalPayoutWarnings.length > 0"
        class="p-3 rounded space-y-1.5 studio-badge-err"
      >
        <p class="text-xs font-bold flex items-center gap-1.5">
          <ShieldAlert class="w-4 h-4 shrink-0" />
          <span>Peringatan Risiko Payout (Wajib Diperhatikan Sebelum Render)</span>
        </p>
        <ul class="list-disc pl-4 space-y-1 text-[11px]">
          <li v-for="(warn, idx) in audit.criticalPayoutWarnings" :key="idx">
            {{ warn }}
          </li>
        </ul>
      </div>

      <!-- Daftar Temuan -->
      <div class="space-y-2">
        <div
          v-for="item in visibleFindings"
          :key="item.capabilityKey"
          class="p-2.5 rounded space-y-1"
          style="background: var(--bg-surface); border: 1px solid var(--border-color);"
        >
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex items-center gap-1.5 min-w-0">
              <CheckCircle2 v-if="item.status === 'supported'" class="w-3.5 h-3.5 shrink-0 text-emerald-500" />
              <AlertTriangle v-else class="w-3.5 h-3.5 shrink-0 text-amber-500" />
              <span class="text-xs font-semibold">{{ item.requirementTitle }}</span>
            </div>
            <div class="flex items-center gap-1">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold" :class="statusPillClass(item.status)">
                {{ statusPillLabel(item.status) }}
              </span>
              <span
                v-if="item.status !== 'supported'"
                class="px-1.5 py-0.5 rounded text-[10px] font-mono"
                style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
              >
                {{ severityLabel(item.severity) }}
              </span>
            </div>
          </div>

          <p class="text-[11px] studio-muted leading-snug">{{ item.systemFact }}</p>
          <p v-if="item.briefEvidence" class="text-[11px] font-mono studio-muted truncate">
            Bukti brief: "{{ item.briefEvidence }}"
          </p>
          <p v-if="item.proposedUpgrade && item.status !== 'supported'" class="text-[11px] font-medium">
            Usulan upgrade: {{ item.proposedUpgrade }}
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          v-if="audit.findings.length > 5"
          type="button"
          class="text-xs font-semibold underline"
          style="color: var(--accent-bg);"
          @click="showAllFindings = !showAllFindings"
        >
          {{ showAllFindings ? 'Tampilkan Lebih Ringkas' : `Lihat Semua ${audit.findings.length} Poin Audit` }}
        </button>
        <span v-else class="text-[11px] studio-muted">
          Celah & catatan parsial otomatis tercatat ke backlog Radar Fitur.
        </span>

        <NuxtLink
          to="/capabilities"
          class="inline-flex items-center gap-1 text-xs font-bold"
          style="color: var(--accent-bg);"
        >
          <span>Kelola di Radar Fitur</span>
          <ArrowRight class="w-3.5 h-3.5" />
        </NuxtLink>
      </div>
    </template>
  </div>
</template>
