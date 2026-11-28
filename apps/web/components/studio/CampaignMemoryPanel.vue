<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { CampaignLearningPlaybookData } from '@clip/shared';
import { BrainCircuit, Upload, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-vue-next';
import { apiRequest } from '~/composables/useApi';

const props = defineProps<{
  campaignId: string;
}>();

const loading = ref(false);
const importingCsv = ref(false);
const playbook = ref<CampaignLearningPlaybookData | null>(null);
const notice = ref<{ type: 'ok' | 'err'; text: string } | null>(null);

async function fetchPlaybook() {
  loading.value = true;
  try {
    const res = await apiRequest<{ playbook: CampaignLearningPlaybookData }>(
      `/api/campaigns/${props.campaignId}/learning-playbook`
    );
    playbook.value = res.data?.playbook ?? null;
  } catch {
    playbook.value = null;
  } finally {
    loading.value = false;
  }
}

async function onCsvSelected(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  importingCsv.value = true;
  notice.value = null;

  try {
    const form = new FormData();
    form.append('file', file);
    form.append('platform', 'youtube_shorts');
    const res = await fetch(`/api/campaigns/${props.campaignId}/performance/import-csv`, {
      method: 'POST',
      credentials: 'include',
      body: form
    });
    const payload = await res.json();
    if (!res.ok || !payload.success) {
      throw new Error(payload.error?.message || 'Gagal mengimpor CSV YouTube Studio.');
    }
    const d = payload.data;
    playbook.value = d.playbook;
    notice.value = {
      type: 'ok',
      text: `Import CSV selesai: ${d.totalRowsProcessed} video diproses (${d.insertedCount} baru, ${d.updatedCount} diperbarui anti-duplikat | ${d.matchedClipCount} cocok dengan klip lokal).`
    };
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal mengimpor berkas CSV.'
    };
  } finally {
    importingCsv.value = false;
    input.value = '';
  }
}

onMounted(fetchPlaybook);
</script>

<template>
  <section class="studio-card p-5 space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="space-y-1">
        <h2 class="studio-heading text-base font-bold inline-flex items-center gap-1.5">
          <BrainCircuit class="w-4 h-4" style="color: var(--accent-bg);" />
          <span>Rolling Campaign Playbook (Memori 70/30 AI Director &amp; Import CSV)</span>
        </h2>
        <p class="text-xs studio-muted leading-relaxed">
          Menyaring hasil autopsi pasca-upload menjadi ringkasan hemat token (maks 3 Winning Hooks, 3 Retention Killers, &amp; 3 Active Guardrails). Aturan baru aktif setelah konsisten di minimal 3 video (rasio 70% Eksploitasi / 30% Eksplorasi).
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <label class="studio-btn-secondary text-xs cursor-pointer">
          <Upload class="w-3.5 h-3.5" />
          <span>{{ importingCsv ? 'Mengimpor CSV...' : 'Import CSV YouTube Studio' }}</span>
          <input type="file" accept=".csv,text/csv" class="hidden" :disabled="importingCsv" @change="onCsvSelected" />
        </label>
        <button type="button" class="studio-btn-secondary text-xs" :disabled="loading" @click="fetchPlaybook">
          <RefreshCw class="w-3.5 h-3.5" />
          <span>Segarkan</span>
        </button>
      </div>
    </div>

    <div
      v-if="notice"
      class="p-3 rounded text-xs font-semibold"
      :class="notice.type === 'ok' ? 'studio-badge-ok' : 'studio-badge-err'"
    >
      {{ notice.text }}
    </div>

    <div v-if="playbook" class="space-y-3">
      <div class="flex flex-wrap items-center gap-2 text-xs font-mono">
        <span
          class="px-2.5 py-1 rounded font-bold uppercase"
          :class="playbook.maturityLevel === 'collecting' ? 'studio-badge-warn' : 'studio-badge-ok'"
        >
          Status: {{ playbook.maturityLevel }} ({{ playbook.totalSamples }} Sampel)
        </span>
        <span class="px-2.5 py-1 rounded" style="background: var(--bg-elevated);">
          Winner: {{ playbook.winnerCount }} | Underperform: {{ playbook.underperformCount }}
        </span>
        <span class="px-2.5 py-1 rounded" style="background: var(--bg-elevated);">
          Rasio AI Director: {{ 100 - playbook.explorationRatioPct }}% Exploit / {{ playbook.explorationRatioPct }}% Explore
        </span>
      </div>

      <p class="text-xs studio-muted">{{ playbook.directorSummary }}</p>

      <div v-if="playbook.totalSamples > 0" class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div class="p-3 rounded space-y-2" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <div class="font-bold inline-flex items-center gap-1">
            <CheckCircle2 class="w-3.5 h-3.5" style="color: var(--status-ok-fg);" />
            <span>Winning Hooks ({{ playbook.winningHooks.length }}/3)</span>
          </div>
          <p v-if="playbook.winningHooks.length === 0" class="text-[11px] studio-muted">Belum ada pola winner.</p>
          <ul v-else class="space-y-1.5 text-[11px]">
            <li v-for="(w, i) in playbook.winningHooks" :key="i" class="p-2 rounded" style="background: var(--bg-surface);">
              <p class="font-semibold">{{ w.pattern }}</p>
              <p class="font-mono text-[10px] studio-muted">{{ w.sampleCount }}x | avg {{ w.avgViews.toLocaleString('id-ID') }} views | {{ w.status }}</p>
            </li>
          </ul>
        </div>

        <div class="p-3 rounded space-y-2" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <div class="font-bold inline-flex items-center gap-1">
            <AlertTriangle class="w-3.5 h-3.5" style="color: var(--status-warn-fg);" />
            <span>Retention Killers ({{ playbook.retentionKillers.length }}/3)</span>
          </div>
          <p v-if="playbook.retentionKillers.length === 0" class="text-[11px] studio-muted">Belum ada pola penghambat retensi.</p>
          <ul v-else class="space-y-1.5 text-[11px]">
            <li v-for="(k, i) in playbook.retentionKillers" :key="i" class="p-2 rounded" style="background: var(--bg-surface);">
              <p class="font-semibold">{{ k.pattern }}</p>
              <p class="font-mono text-[10px] studio-muted">{{ k.sampleCount }}x | {{ k.status }}</p>
            </li>
          </ul>
        </div>

        <div class="p-3 rounded space-y-2" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <div class="font-bold inline-flex items-center gap-1">
            <ShieldCheck class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
            <span>Active Guardrails (&gt;=3 Video)</span>
          </div>
          <p v-if="playbook.activeGuardrails.length === 0" class="text-[11px] studio-muted">
            Terkunci sampai minimal 3 video menunjukkan pola konsisten (mencegah overfitting dari 1 video anomali).
          </p>
          <ul v-else class="space-y-1.5 text-[11px]">
            <li v-for="(g, i) in playbook.activeGuardrails" :key="i" class="p-2 rounded studio-badge-ok">
              <p class="font-semibold">{{ g.pattern }}</p>
              <p class="font-mono text-[10px]">Terbukti di {{ g.sampleCount }} video</p>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>
