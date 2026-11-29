<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type {
  CampaignLearningPlaybookData,
  PerformanceAutopsy,
  PerformancePlatform,
  ScreenshotExtractPrefill
} from '@clip/shared';
import {
  Activity,
  Upload,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Wand2
} from 'lucide-vue-next';
import { apiRequest } from '~/composables/useApi';

interface PerformanceLogRow {
  id: string;
  platform: PerformancePlatform;
  sourceMethod: string;
  snapshotDate: string;
  externalVideoId: string | null;
  externalTitle: string | null;
  views: number;
  stayedToWatchPct: number | null;
  avgViewDurationSec: number | null;
  avgPctViewed: number | null;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  trafficFypPct: number | null;
  topCountryCode: string | null;
  retentionDropSec: number | null;
  estimatedCpmUsd: number | null;
  verdict: string;
  rootCauseCategory: string;
  autopsy: PerformanceAutopsy | null;
  notes: string | null;
  updatedAt: string;
}

const props = defineProps<{
  clipId: string;
  versionId: string;
  defaultPlatform: PerformancePlatform;
  defaultCountryCode?: string;
}>();

const emit = defineEmits<{
  (e: 'apply-prompt', payload: { prompt: string; presetCodes: string[] }): void;
}>();

const loading = ref(false);
const extracting = ref(false);
const saving = ref(false);
const statusNotice = ref<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
const logs = ref<PerformanceLogRow[]>([]);
const playbook = ref<CampaignLearningPlaybookData | null>(null);
const latestAutopsy = ref<PerformanceAutopsy | null>(null);

// Form Manual Cepat (otomatis terisi / pre-filled setelah baca Screenshot Vision, user cek 2 detik lalu Simpan!)
const formPlatform = ref<PerformancePlatform>(props.defaultPlatform || 'tiktok');
const formSourceMethod = ref<'manual' | 'screenshot_vision'>('manual');
const formExternalVideoId = ref('');
const formViews = ref<number>(0);
const formStayedPct = ref<number | null>(null);
const formAvgViewDur = ref<number | null>(null);
const formAvgPctViewed = ref<number | null>(null);
const formLikes = ref<number>(0);
const formComments = ref<number>(0);
const formShares = ref<number>(0);
const formSaves = ref<number>(0);
const formTrafficFyp = ref<number | null>(null);
const formTopCountry = ref(props.defaultCountryCode || '');
const formDropSec = ref<number | null>(null);
const formCpmUsd = ref<number | null>(null);
const formNotes = ref('');

async function loadPerformance() {
  loading.value = true;
  try {
    const res = await apiRequest<{ logs: PerformanceLogRow[]; playbook: CampaignLearningPlaybookData }>(
      `/api/clips/${props.clipId}/performance`
    );
    logs.value = res.data?.logs ?? [];
    playbook.value = res.data?.playbook ?? null;
    if (logs.value[0]?.autopsy) {
      latestAutopsy.value = logs.value[0].autopsy;
    }
  } catch {
    logs.value = [];
  } finally {
    loading.value = false;
  }
}

async function onScreenshotSelected(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  extracting.value = true;
  statusNotice.value = null;

  try {
    const form = new FormData();
    form.append('screenshot', file);
    const res = await fetch(`/api/clips/${props.clipId}/performance/extract-screenshot`, {
      method: 'POST',
      credentials: 'include',
      body: form
    });
    const payload = (await res.json()) as {
      success: boolean;
      data?: ScreenshotExtractPrefill;
      error?: { message?: string };
    };
    if (!res.ok || !payload.success || !payload.data) {
      throw new Error(payload.error?.message || 'Gagal membaca screenshot analytics.');
    }

    const pre = payload.data.prefill;
    if (pre.platform) formPlatform.value = pre.platform;
    if (typeof pre.views === 'number') formViews.value = pre.views;
    if (typeof pre.stayedToWatchPct === 'number') formStayedPct.value = pre.stayedToWatchPct;
    if (typeof pre.avgViewDurationSec === 'number') formAvgViewDur.value = pre.avgViewDurationSec;
    if (typeof pre.avgPctViewed === 'number') formAvgPctViewed.value = pre.avgPctViewed;
    if (typeof pre.likes === 'number') formLikes.value = pre.likes;
    if (typeof pre.comments === 'number') formComments.value = pre.comments;
    if (typeof pre.shares === 'number') formShares.value = pre.shares;
    if (typeof pre.saves === 'number') formSaves.value = pre.saves;
    if (typeof pre.trafficFypPct === 'number') formTrafficFyp.value = pre.trafficFypPct;
    if (pre.topCountryCode) formTopCountry.value = pre.topCountryCode;
    if (typeof pre.retentionDropSec === 'number') formDropSec.value = pre.retentionDropSec;
    formSourceMethod.value = payload.data.extracted ? 'screenshot_vision' : 'manual';

    statusNotice.value = {
      type: payload.data.extracted ? 'ok' : 'warn',
      text: `${payload.data.confidenceNote} (Belum tersimpan - cek cepat angka di bawah lalu klik "Simpan & Jalankan Autopsi").`
    };
  } catch (err) {
    statusNotice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal mengekstrak screenshot analytics.'
    };
  } finally {
    extracting.value = false;
    input.value = '';
  }
}

async function handleSaveAndAutopsy() {
  saving.value = true;
  statusNotice.value = null;
  try {
    const res = await apiRequest<{
      log: PerformanceLogRow;
      autopsy: PerformanceAutopsy;
      playbook: CampaignLearningPlaybookData;
    }>(`/api/clips/${props.clipId}/performance`, {
      method: 'POST',
      body: JSON.stringify({
        versionId: props.versionId,
        platform: formPlatform.value,
        sourceMethod: formSourceMethod.value,
        externalVideoId: formExternalVideoId.value.trim() || null,
        views: Math.max(0, Number(formViews.value) || 0),
        stayedToWatchPct: formStayedPct.value === null || String(formStayedPct.value) === '' ? null : Number(formStayedPct.value),
        avgViewDurationSec: formAvgViewDur.value === null || String(formAvgViewDur.value) === '' ? null : Number(formAvgViewDur.value),
        avgPctViewed: formAvgPctViewed.value === null || String(formAvgPctViewed.value) === '' ? null : Number(formAvgPctViewed.value),
        likes: Math.max(0, Number(formLikes.value) || 0),
        comments: Math.max(0, Number(formComments.value) || 0),
        shares: Math.max(0, Number(formShares.value) || 0),
        saves: Math.max(0, Number(formSaves.value) || 0),
        trafficFypPct: formTrafficFyp.value === null || String(formTrafficFyp.value) === '' ? null : Number(formTrafficFyp.value),
        topCountryCode: formTopCountry.value.trim() || null,
        retentionDropSec: formDropSec.value === null || String(formDropSec.value) === '' ? null : Number(formDropSec.value),
        estimatedCpmUsd: formCpmUsd.value === null || String(formCpmUsd.value) === '' ? null : Number(formCpmUsd.value),
        notes: formNotes.value.trim() || null
      })
    });
    if (res.data) {
      latestAutopsy.value = res.data.autopsy;
      playbook.value = res.data.playbook;
      statusNotice.value = {
        type: 'ok',
        text: `Autopsi 4 Pilar selesai (${res.data.autopsy.verdictLabel}) & Rolling Campaign Playbook diperbarui (${res.data.playbook.totalSamples} sampel).`
      };
      await loadPerformance();
    }
  } catch (err) {
    statusNotice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal menyimpan metrik performa.'
    };
  } finally {
    saving.value = false;
  }
}

function pillarBadge(status: string): string {
  if (status === 'healthy') return 'studio-badge-ok';
  if (status === 'critical') return 'studio-badge-err';
  return 'studio-badge-warn';
}

onMounted(loadPerformance);
</script>

<template>
  <div class="space-y-4">
    <!-- Panel 1: Upload Screenshot Analytics (Auto Pre-Fill) + Form Verifikasi 2 Detik -->
    <section class="studio-card p-5 space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="space-y-1">
          <h2 class="studio-heading text-base font-bold inline-flex items-center gap-1.5">
            <Activity class="w-4 h-4" style="color: var(--accent-bg);" />
            <span>Autopsi Performa Pasca-Upload (Kenapa Views Sedikit / Viral?)</span>
          </h2>
          <p class="text-xs studio-muted leading-relaxed">
            Unggah screenshot Analytics TikTok Studio / YouTube Studio / Reels untuk mengisi form otomatis (pre-fill), cek 2 detik agar bebas salah baca angka, lalu simpan untuk menjalankan Autopsi 4 Pilar berkorelasi EDL &amp; memperbarui Memori Campaign 70/30.
          </p>
        </div>
        <span
          v-if="playbook"
          class="px-2 py-0.5 rounded font-mono text-[11px] font-bold"
          :class="playbook.maturityLevel === 'collecting' ? 'studio-badge-warn' : 'studio-badge-ok'"
        >
          Memori: {{ playbook.totalSamples }} Sampel ({{ playbook.maturityLevel.toUpperCase() }})
        </span>
      </div>

      <!-- Langkah 1: Upload Screenshot -> Pre-Fill Only -->
      <div
        class="p-3.5 rounded flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style="background: var(--bg-elevated); border: 1px dashed var(--accent-bg);"
      >
        <div class="text-xs space-y-0.5">
          <p class="font-bold">1. Baca Cepat dari Screenshot HP (Opsional - Gemini Vision Gratis)</p>
          <p class="text-[11px] studio-muted">
            Hasil ekstraksi masuk dulu ke form bawah agar Anda bisa memverifikasi angka (`1.2K`, `% Viewed`, dll.) sebelum disimpan.
          </p>
        </div>
        <label class="studio-btn-secondary text-xs cursor-pointer shrink-0">
          <Upload class="w-3.5 h-3.5" />
          <span>{{ extracting ? 'Membaca Screenshot...' : 'Pilih Screenshot (.png/.jpg)' }}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            class="hidden"
            :disabled="extracting"
            @change="onScreenshotSelected"
          />
        </label>
      </div>

      <div
        v-if="statusNotice"
        class="p-3 rounded text-xs font-semibold"
        :class="
          statusNotice.type === 'ok'
            ? 'studio-badge-ok'
            : statusNotice.type === 'warn'
              ? 'studio-badge-warn'
              : 'studio-badge-err'
        "
      >
        {{ statusNotice.text }}
      </div>

      <!-- Langkah 2: Form Cepat Metrik Nyata (Pre-Filled & Editable) -->
      <form class="space-y-3" @submit.prevent="handleSaveAndAutopsy">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div class="space-y-1">
            <label class="font-semibold block">Platform</label>
            <select v-model="formPlatform" class="studio-input !min-h-[38px] text-xs">
              <option value="tiktok">TikTok</option>
              <option value="youtube_shorts">YouTube Shorts</option>
              <option value="youtube_long">YouTube Long</option>
              <option value="instagram_reels">Instagram Reels</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="font-semibold block">Total Views *</label>
            <input v-model.number="formViews" type="number" min="0" required class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>
          <div class="space-y-1">
            <label class="font-semibold block">Stayed / Viewed (%)</label>
            <input v-model.number="formStayedPct" type="number" step="0.1" min="0" max="100" placeholder="mis. 64" class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>
          <div class="space-y-1">
            <label class="font-semibold block">Avg % Viewed</label>
            <input v-model.number="formAvgPctViewed" type="number" step="0.1" min="0" max="500" placeholder="mis. 78" class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>

          <div class="space-y-1">
            <label class="font-semibold block">Drop Grafik di Detik</label>
            <input v-model.number="formDropSec" type="number" step="0.1" min="0" placeholder="mis. 2.8" class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>
          <div class="space-y-1">
            <label class="font-semibold block">Traffic FYP / Feed (%)</label>
            <input v-model.number="formTrafficFyp" type="number" step="0.1" min="0" max="100" placeholder="mis. 82" class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>
          <div class="space-y-1">
            <label class="font-semibold block">Negara Dominan</label>
            <input v-model="formTopCountry" type="text" maxlength="12" placeholder="US / ID" class="studio-input !min-h-[38px] font-mono text-xs uppercase" />
          </div>
          <div class="space-y-1">
            <label class="font-semibold block">Estimasi CPM (USD)</label>
            <input v-model.number="formCpmUsd" type="number" step="0.01" min="0" placeholder="mis. 1.50" class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>

          <div class="space-y-1">
            <label class="font-semibold block">Likes</label>
            <input v-model.number="formLikes" type="number" min="0" class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>
          <div class="space-y-1">
            <label class="font-semibold block">Comments</label>
            <input v-model.number="formComments" type="number" min="0" class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>
          <div class="space-y-1">
            <label class="font-semibold block">Shares</label>
            <input v-model.number="formShares" type="number" min="0" class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>
          <div class="space-y-1">
            <label class="font-semibold block">Saves / Bookmarks</label>
            <input v-model.number="formSaves" type="number" min="0" class="studio-input !min-h-[38px] font-mono text-xs" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <input
            v-model="formExternalVideoId"
            type="text"
            placeholder="Video ID YouTube/TikTok (opsional, untuk sinkron bulk CSV)"
            class="studio-input !min-h-[38px] text-xs font-mono"
          />
          <input
            v-model="formNotes"
            type="text"
            placeholder="Catatan lapangan opsional (mis. pakai sound trending X)"
            class="studio-input !min-h-[38px] text-xs"
          />
        </div>

        <div class="flex justify-end">
          <button type="submit" class="studio-btn-primary text-xs" :disabled="saving">
            <Sparkles class="w-4 h-4" />
            <span>{{ saving ? 'Menganalisis 4 Pilar...' : 'Konfirmasi & Jalankan Autopsi 4 Pilar' }}</span>
          </button>
        </div>
      </form>
    </section>

    <!-- Panel 2: Hasil Autopsi 4 Pilar & Korelasi EDL -->
    <section v-if="latestAutopsy" class="studio-card p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="space-y-1">
          <span
            class="px-2.5 py-1 rounded text-xs font-extrabold uppercase inline-flex items-center gap-1.5"
            :class="
              latestAutopsy.verdict === 'winner'
                ? 'studio-badge-ok'
                : latestAutopsy.verdict === 'needs_packaging'
                  ? 'studio-badge-warn'
                  : 'studio-badge-err'
            "
          >
            <CheckCircle2 v-if="latestAutopsy.verdict === 'winner'" class="w-3.5 h-3.5" />
            <AlertTriangle v-else class="w-3.5 h-3.5" />
            <span>{{ latestAutopsy.verdictLabel }}</span>
          </span>
          <p class="text-xs font-semibold pt-1">{{ latestAutopsy.headlineSummary }}</p>
        </div>

        <div class="flex flex-wrap gap-2 text-[11px] font-mono">
          <span class="px-2 py-1 rounded" style="background: var(--bg-elevated);">
            Weighted Eng: {{ latestAutopsy.engagementRatePct }}%
          </span>
          <span v-if="latestAutopsy.estimatedEarningsUsd !== null" class="px-2 py-1 rounded studio-badge-ok">
            Est. CPM: ${{ latestAutopsy.estimatedEarningsUsd.toFixed(2) }}
          </span>
        </div>
      </div>

      <!-- Gerbang Kelayakan Pencairan Payout Brief (M23B) -->
      <div
        v-if="latestAutopsy.payoutQualificationCheck?.hasBriefRules"
        class="p-4 rounded space-y-3 text-xs"
        style="background: var(--bg-elevated); border: var(--border-width) solid var(--border-color);"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="font-bold">Gerbang Kelayakan Pencairan Payout Brief</p>
            <p class="text-[11px] studio-muted">
              Validasi otomatis terhadap batas views &amp; tabel minimum Engagement Rate dari dokumen brief campaign.
            </p>
          </div>
          <span
            class="px-2.5 py-1 rounded text-[11px] font-mono font-extrabold"
            :class="latestAutopsy.payoutQualificationCheck.eligibleToSubmit ? 'studio-badge-ok' : 'studio-badge-warn'"
          >
            {{
              latestAutopsy.payoutQualificationCheck.eligibleToSubmit
                ? 'LOLOS SYARAT PENCAIRAN'
                : 'BELUM LOLOS SYARAT PENCAIRAN'
            }}
          </span>
        </div>

        <div class="flex flex-wrap gap-2 font-mono text-[11px]">
          <span
            class="px-2 py-1 rounded"
            :class="latestAutopsy.payoutQualificationCheck.viewsPassed ? 'studio-badge-ok' : 'studio-badge-err'"
          >
            Views: {{ latestAutopsy.payoutQualificationCheck.currentViews.toLocaleString('id-ID') }} / Min {{ latestAutopsy.payoutQualificationCheck.requiredMinViews.toLocaleString('id-ID') }}
          </span>
          <span
            v-if="latestAutopsy.payoutQualificationCheck.requiredEngagementRatePct !== null"
            class="px-2 py-1 rounded"
            :class="latestAutopsy.payoutQualificationCheck.engagementPassed ? 'studio-badge-ok' : 'studio-badge-err'"
          >
            ER Standar (Like+Komen+Share+Save): {{ latestAutopsy.payoutQualificationCheck.currentEngagementRatePct.toFixed(2) }}% (Syarat >= {{ latestAutopsy.payoutQualificationCheck.requiredEngagementRatePct }}%)
          </span>
        </div>

        <ul class="space-y-1.5">
          <li
            v-for="(chk, cIdx) in latestAutopsy.payoutQualificationCheck.checklist"
            :key="cIdx"
            class="flex items-start gap-2 text-[11px]"
          >
            <span
              class="px-1.5 py-0.5 rounded font-mono font-bold shrink-0"
              :class="
                chk.status === 'pass'
                  ? 'studio-badge-ok'
                  : chk.status === 'fail'
                    ? 'studio-badge-err'
                    : 'studio-badge-warn'
              "
            >
              {{ chk.status === 'pass' ? 'LOLOS' : chk.status === 'fail' ? 'KURANG' : 'CEK MANUAL' }}
            </span>
            <div>
              <p class="font-semibold">{{ chk.label }}</p>
              <p class="studio-muted">{{ chk.detail }}</p>
            </div>
          </li>
        </ul>

        <p
          v-if="latestAutopsy.payoutQualificationCheck.submissionProofGuide"
          class="p-2.5 rounded text-[11px] font-medium"
          style="background: var(--bg-surface); border: 1px solid var(--border-color);"
        >
          Panduan Bukti Submit: {{ latestAutopsy.payoutQualificationCheck.submissionProofGuide }}
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <article
          v-for="p in latestAutopsy.pillars"
          :key="p.pillar"
          class="p-3.5 rounded space-y-1.5"
          style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold">{{ p.label }}</span>
            <span class="px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase" :class="pillarBadge(p.status)">
              {{ p.status }} ({{ p.score }})
            </span>
          </div>
          <p class="leading-relaxed">{{ p.diagnosis }}</p>
          <p class="text-[11px] font-mono studio-muted">Bukti EDL: {{ p.edlEvidence }}</p>
          <p class="text-[11px] font-semibold">Solusi: {{ p.actionableFix }}</p>
        </article>
      </div>

      <!-- Tombol 1-Klik Kirim Resep Perbaikan ke Tab Edit Prompt -->
      <div
        class="p-3.5 rounded flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        style="background: var(--accent-soft-bg); border: 1.5px solid var(--accent-bg);"
      >
        <div class="space-y-1 min-w-0">
          <div class="font-extrabold">Resep Re-Edit &amp; Re-Upload Terverifikasi:</div>
          <p class="text-[11px] font-mono break-words">{{ latestAutopsy.suggestedReeditPrompt }}</p>
        </div>
        <button
          type="button"
          class="studio-btn-primary text-xs shrink-0"
          @click="emit('apply-prompt', { prompt: latestAutopsy.suggestedReeditPrompt, presetCodes: latestAutopsy.recommendedPresetCodes })"
        >
          <Wand2 class="w-3.5 h-3.5" />
          <span>Kirim ke Tab Edit Prompt</span>
        </button>
      </div>
    </section>

    <!-- Riwayat Snapshot Performa Klip Ini -->
    <section v-if="logs.length > 0" class="studio-card p-4 space-y-2">
      <h3 class="studio-heading text-sm font-bold">Riwayat Catatan Performa Klip ({{ logs.length }})</h3>
      <div class="space-y-1.5">
        <div
          v-for="row in logs"
          :key="row.id"
          class="p-2.5 rounded flex flex-wrap items-center justify-between gap-2 text-xs"
          style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
        >
          <div class="font-mono text-[11px]">
            <strong>{{ row.platform.toUpperCase() }}</strong> | {{ row.snapshotDate }} | {{ row.views.toLocaleString('id-ID') }} views
            <span v-if="row.stayedToWatchPct !== null"> | Stayed {{ row.stayedToWatchPct }}%</span>
            <span v-if="row.avgPctViewed !== null"> | Avg {{ row.avgPctViewed }}%</span>
          </div>
          <span
            class="px-2 py-0.5 rounded text-[10px] font-bold uppercase"
            :class="row.verdict === 'winner' ? 'studio-badge-ok' : 'studio-badge-warn'"
          >
            {{ row.verdict }}
          </span>
        </div>
      </div>
    </section>
  </div>
</template>
