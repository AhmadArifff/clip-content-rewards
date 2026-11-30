<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type {
  DeviceFeasibilityReport,
  EngineOptionFeasibility,
  MusicEngineOptionKey,
  MusicProjectEngineTier
} from '@clip/shared';
import {
  Cpu,
  HardDrive,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Clock,
  Sliders,
  Wrench
} from 'lucide-vue-next';

const props = defineProps<{
  report: DeviceFeasibilityReport | null;
  loading: boolean;
  aiLoading: boolean;
  selectedTier: MusicProjectEngineTier;
}>();

const emit = defineEmits<{
  (e: 'refresh'): void;
  (e: 'request-ai'): void;
  (e: 'select-tier', tier: MusicProjectEngineTier): void;
}>();

const expandedOptionKey = ref<MusicEngineOptionKey>('option_a_cpu');

watch(
  () => props.report?.recommendedDefaultOption,
  (nextDefault) => {
    if (nextDefault) {
      expandedOptionKey.value = nextDefault;
    }
  },
  { immediate: true }
);

const activeOption = computed<EngineOptionFeasibility | null>(() => {
  if (!props.report) return null;
  return (
    props.report.options.find((o) => o.optionKey === expandedOptionKey.value) ??
    props.report.options[0] ??
    null
  );
});

function verdictBadgeClass(verdict: EngineOptionFeasibility['verdict']): string {
  if (verdict === 'recommended') return 'studio-badge-ok';
  if (verdict === 'possible_with_caution') return 'studio-badge-warn';
  return 'studio-badge-err';
}

function stageLabel(stage: EngineOptionFeasibility['availabilityStage']): string {
  if (stage === 'ready_m24a') return 'Aktif (M24A)';
  if (stage === 'renderer_m24b') return 'Renderer Hadir di M24B';
  return 'Jembatan Opsional M24C';
}

function handleCardClick(opt: EngineOptionFeasibility) {
  expandedOptionKey.value = opt.optionKey;
}

function handleChooseOption(opt: EngineOptionFeasibility) {
  expandedOptionKey.value = opt.optionKey;
  if (opt.blockedByBriefPolicy) return;
  if (opt.optionKey === 'option_c1_local_gpu' && opt.verdict === 'not_recommended_cloud_only') return;
  emit('select-tier', opt.selectableTier);
}
</script>

<template>
  <section class="studio-card p-4 md:p-5 space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="space-y-1 min-w-0">
        <div class="flex items-center gap-2">
          <Cpu class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
          <h2 class="studio-heading text-base font-bold">
            Profil Perangkat Lokal &amp; Advisor Kelayakan AI (Opsi A / B / C)
          </h2>
        </div>
        <p class="text-xs studio-muted">
          Sistem membaca spesifikasi nyata komputer Anda dan membandingkannya dengan syarat Opsi A (CPU Gratis), Opsi B (Still-to-Film 2.5D), dan Opsi C (GPU Lokal / Cloud) secara jujur sebelum produksi dimulai.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="studio-btn-secondary text-xs py-2 px-3"
          :disabled="loading"
          @click="emit('refresh')"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="loading ? 'animate-spin' : ''" />
          <span>{{ loading ? 'Memindai...' : 'Pindai Ulang Perangkat' }}</span>
        </button>
        <button
          type="button"
          class="studio-btn-primary text-xs py-2 px-3"
          :disabled="loading || aiLoading || !report"
          @click="emit('request-ai')"
        >
          <Sparkles class="w-3.5 h-3.5" />
          <span>{{ aiLoading ? 'Menganalisis AI...' : 'Penjelasan Mendalam AI (BYOK)' }}</span>
        </button>
      </div>
    </div>

    <div v-if="loading && !report" class="p-4 rounded text-xs studio-muted" style="background: var(--bg-elevated);">
      Sedang membaca spesifikasi CPU, RAM, GPU/VRAM, ruang penyimpanan, dan status FFmpeg lokal...
    </div>

    <template v-else-if="report">
      <!-- Bar Telemetri Perangkat Nyata -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        <div class="p-3 rounded space-y-1" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <p class="text-[11px] font-mono uppercase studio-muted">Prosesor (CPU)</p>
          <p class="font-bold truncate" :title="report.hardware.cpuModel">{{ report.hardware.cpuModel }}</p>
          <p class="text-[11px] font-mono studio-muted">{{ report.hardware.cpuLogicalCores }} Thread Logis ({{ report.hardware.arch }})</p>
        </div>

        <div class="p-3 rounded space-y-1" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <p class="text-[11px] font-mono uppercase studio-muted">Memori (RAM)</p>
          <p class="font-bold">{{ report.hardware.ramTotalGB }} GB Total</p>
          <p class="text-[11px] font-mono" :class="report.hardware.ramFreeGB < 1.5 ? 'text-amber-500 font-semibold' : 'studio-muted'">
            Tersedia saat ini: {{ report.hardware.ramFreeGB }} GB
          </p>
        </div>

        <div class="p-3 rounded space-y-1" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <p class="text-[11px] font-mono uppercase studio-muted">Kartu Grafis (GPU / VRAM)</p>
          <p class="font-bold truncate" :title="report.hardware.gpuName">{{ report.hardware.gpuName }}</p>
          <p class="text-[11px] font-mono studio-muted">
            VRAM: {{ report.hardware.gpuVramMB }} MB | {{ report.hardware.isCudaCapable ? 'CUDA Siap' : 'Non-CUDA' }}
          </p>
        </div>

        <div class="p-3 rounded space-y-1" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <p class="text-[11px] font-mono uppercase studio-muted flex items-center gap-1">
            <HardDrive class="w-3.5 h-3.5" />
            <span>Disk &amp; Mesin Lokal</span>
          </p>
          <p class="font-bold">{{ report.hardware.diskFreeGB }} GB Disk Bebas</p>
          <p class="text-[11px] font-mono studio-muted">
            FFmpeg: {{ report.hardware.ffmpegAvailable ? 'Aktif' : 'Tidak Ada' }} | ComfyUI: {{ report.hardware.comfyUiReachable ? 'Online' : 'Offline' }}
          </p>
        </div>
      </div>

      <!-- Ringkasan Eksekutif -->
      <div
        class="p-3 rounded text-xs leading-relaxed flex flex-wrap items-start justify-between gap-2"
        style="background: var(--bg-elevated); border-left: 3px solid var(--accent-bg);"
      >
        <p class="flex-1 min-w-[240px]">{{ report.executiveSummary }}</p>
        <div class="flex flex-wrap items-center gap-1.5 font-mono text-[10px] shrink-0">
          <span
            class="px-2 py-0.5 rounded"
            :class="report.aiVisualPolicy === 'forbidden_no_ai' ? 'studio-badge-err' : 'studio-badge-ok'"
          >
            Kebijakan Brief: {{ report.aiVisualPolicy === 'forbidden_no_ai' ? 'Dilarang Visual AI' : 'Visual Bebas' }}
          </span>
          <span v-if="report.aiEnhanced" class="px-2 py-0.5 rounded studio-badge-ok">
            Diperkaya AI: {{ report.aiProviderLabel }}
          </span>
          <span v-else class="px-2 py-0.5 rounded" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
            Analisis Deterministik Hardware
          </span>
        </div>
      </div>

      <!-- Peringatan Payout Guard jika Brief melarang Visual AI -->
      <div
        v-if="report.aiVisualPolicy === 'forbidden_no_ai'"
        class="p-3 rounded text-xs flex items-start gap-2 studio-badge-err"
      >
        <ShieldAlert class="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          <strong>Payout Guard Aktif (Brief Melarang Visual AI):</strong> Opsi C (AI Video) dan mode gambar AI pada Opsi B dikunci otomatis agar klaim bayaran Anda tidak gugur. Gunakan <strong>Opsi A (100% Non-AI CPU)</strong> atau unggah foto/ilustrasi asli pada Opsi B.
        </p>
      </div>

      <!-- 4 Kartu Kelayakan Opsi A / B / C1 / C2 -->
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div
          v-for="opt in report.options"
          :key="opt.optionKey"
          class="p-3.5 rounded flex flex-col justify-between gap-3 cursor-pointer transition-all"
          :style="
            expandedOptionKey === opt.optionKey
              ? { background: 'var(--bg-elevated)', border: '2px solid var(--accent-bg)' }
              : { background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }
          "
          @click="handleCardClick(opt)"
        >
          <div class="space-y-2">
            <div class="flex items-start justify-between gap-2">
              <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold" :class="verdictBadgeClass(opt.verdict)">
                {{ opt.verdictLabel }}
              </span>
              <span class="text-[10px] font-mono studio-muted text-right">
                {{ stageLabel(opt.availabilityStage) }}
              </span>
            </div>

            <h3 class="studio-heading text-xs font-bold leading-snug">
              {{ opt.title }}
            </h3>
            <p class="text-[11px] font-mono studio-muted">{{ opt.shortBadge }}</p>
            <p class="text-[11px] leading-snug">{{ opt.costSummary }}</p>

            <p v-if="opt.blockedByBriefPolicy" class="text-[11px] font-semibold p-2 rounded studio-badge-err">
              {{ opt.policyBlockReason }}
            </p>
          </div>

          <div class="flex items-center justify-between gap-2 pt-2" style="border-top: 1px solid var(--border-color);">
            <button
              type="button"
              class="text-[11px] font-semibold underline"
              style="color: var(--accent-bg);"
              @click.stop="handleCardClick(opt)"
            >
              {{ expandedOptionKey === opt.optionKey ? 'Detail Terbuka' : 'Lihat 5 Dimensi' }}
            </button>

            <button
              type="button"
              class="text-[11px] font-bold px-2.5 py-1 rounded"
              :class="selectedTier === opt.selectableTier && !(opt.optionKey === 'option_c1_local_gpu' && opt.verdict === 'not_recommended_cloud_only') ? 'studio-badge-ok' : 'studio-btn-secondary'"
              :disabled="opt.blockedByBriefPolicy || (opt.optionKey === 'option_c1_local_gpu' && opt.verdict === 'not_recommended_cloud_only')"
              @click.stop="handleChooseOption(opt)"
            >
              {{
                opt.blockedByBriefPolicy
                  ? 'Terkunci Brief'
                  : opt.optionKey === 'option_c1_local_gpu' && opt.verdict === 'not_recommended_cloud_only'
                    ? 'Non-CUDA'
                    : selectedTier === opt.selectableTier
                      ? 'Terpilih'
                      : 'Pilih Mesin'
              }}
            </button>
          </div>
        </div>
      </div>

      <!-- Drawer Detail 5 Dimensi Opsi Aktif -->
      <div
        v-if="activeOption"
        class="p-4 rounded space-y-3"
        style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <CheckCircle2 v-if="activeOption.verdict === 'recommended'" class="w-4 h-4 text-emerald-500 shrink-0" />
            <AlertTriangle v-else-if="activeOption.verdict === 'possible_with_caution'" class="w-4 h-4 text-amber-500 shrink-0" />
            <ShieldAlert v-else class="w-4 h-4 text-rose-500 shrink-0" />
            <h3 class="studio-heading text-sm font-bold">
              Analisis Detail 5 Dimensi: {{ activeOption.title }}
            </h3>
          </div>
          <span class="px-2 py-0.5 rounded text-[11px] font-mono font-bold" :class="verdictBadgeClass(activeOption.verdict)">
            {{ activeOption.verdictLabel }}
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div class="p-3 rounded space-y-1" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
            <p class="font-bold flex items-center gap-1.5">
              <Cpu class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
              <span>1. Dampak ke Perangkat (Impact)</span>
            </p>
            <p class="leading-relaxed studio-muted">{{ activeOption.hardwareImpact }}</p>
            <p class="text-[11px] font-mono pt-1">Syarat Minimum: {{ activeOption.minimumRequirements }}</p>
          </div>

          <div class="p-3 rounded space-y-1" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
            <p class="font-bold flex items-center gap-1.5">
              <Clock class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
              <span>2. Estimasi Lama &amp; Biaya</span>
            </p>
            <p class="leading-relaxed studio-muted">{{ activeOption.renderEta }}</p>
            <p class="text-[11px] font-mono pt-1">Biaya: {{ activeOption.costSummary }}</p>
          </div>

          <div class="p-3 rounded space-y-1" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
            <p class="font-bold flex items-center gap-1.5">
              <Sliders class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
              <span>3. Ekspektasi Hasil &amp; Pengaturan Ideal</span>
            </p>
            <p class="leading-relaxed studio-muted">{{ activeOption.resultQuality }}</p>
            <ul v-if="activeOption.recommendedSettings.length > 0" class="list-disc pl-4 space-y-0.5 text-[11px] pt-1">
              <li v-for="(tip, idx) in activeOption.recommendedSettings" :key="idx">{{ tip }}</li>
            </ul>
          </div>

          <div class="p-3 rounded space-y-1.5" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
            <p class="font-bold flex items-center gap-1.5">
              <Wrench class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
              <span>4. Potensi Bug Lapangan &amp; Solusi Mitigasi Otomatis</span>
            </p>
            <div v-for="(pit, idx) in activeOption.knownPitfalls" :key="idx" class="text-[11px] space-y-0.5 pb-1.5 last:pb-0">
              <p class="font-semibold">Risiko: {{ pit.risk }}</p>
              <p class="studio-muted">Solusi: {{ pit.mitigation }}</p>
            </div>
          </div>
        </div>

        <div
          v-if="activeOption.aiDetailedAdvice"
          class="p-3 rounded text-xs space-y-1"
          style="background: var(--accent-soft-bg); color: var(--accent-soft-fg); border: 1px solid var(--accent-bg);"
        >
          <p class="font-bold flex items-center gap-1.5">
            <Sparkles class="w-3.5 h-3.5" />
            <span>5. Catatan Mendalam AI Khusus Perangkat Anda</span>
          </p>
          <p class="leading-relaxed">{{ activeOption.aiDetailedAdvice }}</p>
        </div>
      </div>
    </template>
  </section>
</template>
