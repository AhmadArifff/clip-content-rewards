<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  LifeBuoy,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Wrench
} from 'lucide-vue-next';
import type { DoctorReport } from '~/components/studio/DoctorPanel.vue';
import StudioShell from '~/components/layout/StudioShell.vue';
import { apiRequest } from '~/composables/useApi';
import { useThemeCopy } from '~/composables/useThemeCopy';
import {
  ROUTE_TUTORIALS,
  TROUBLESHOOT_CATALOG,
  WORKCASE_PLAYBOOKS,
  type RouteTutorial,
  type TroubleshootEntry
} from '~/data/studio-guides';
import { useOnboardingStore } from '~/stores/onboarding';

type GuideTab = 'checklist' | 'workcases' | 'menus' | 'troubleshoot';

const route = useRoute();
const router = useRouter();
const copy = useThemeCopy();
const onboarding = useOnboardingStore();

const activeTab = ref<GuideTab>('checklist');
const selectedWorkcaseId = ref<string>(WORKCASE_PLAYBOOKS[0].id);
const menuCategoryFilter = ref<'all' | RouteTutorial['category']>('all');
const troubleCategoryFilter = ref<'all' | TroubleshootEntry['category']>('all');
const troubleSearch = ref('');
const previewTutorial = ref<RouteTutorial | null>(null);

const MENU_CATEGORY_OPTIONS: ReadonlyArray<{ id: 'all' | RouteTutorial['category']; label: string }> = [
  { id: 'all', label: 'Semua Menu' },
  { id: 'mulai', label: 'Mulai & Setup' },
  { id: 'produksi', label: 'Produksi Video' },
  { id: 'kualitas', label: 'Kualitas & Publikasi' },
  { id: 'utilitas', label: 'Utilitas & Disk' }
];

const TROUBLE_CATEGORY_OPTIONS: ReadonlyArray<{ id: 'all' | TroubleshootEntry['category']; label: string }> = [
  { id: 'all', label: 'Semua Kategori' },
  { id: 'api_ai', label: 'API & AI' },
  { id: 'brief_media', label: 'Brief & Media' },
  { id: 'render_audio', label: 'Render & Audio' },
  { id: 'music_studio', label: 'Music Studio' },
  { id: 'export_disk', label: 'Ekspor & Disk' }
];

// State Live Checklist (Read-Only dari endpoint eksisting)
const loadingLive = ref(false);
const doctorOk = ref(false);
const ffmpegLabel = ref('Memeriksa...');
const activeKeysCount = ref(0);
const hasBrainKey = ref(false);
const hasSttKey = ref(false);
const campaignsCount = ref(0);
const musicProjectsCount = ref(0);

const liveChecklistItems = computed(() => [
  {
    id: 'check-ffmpeg',
    title: '1. Mesin Lokal FFmpeg & SQLite Siap',
    done: doctorOk.value,
    optional: false,
    statusText: doctorOk.value ? `Siap (${ffmpegLabel.value})` : 'Perlu dicek di System Doctor',
    desc: 'Memastikan mesin pemotong video, subtitle Safe-Zone, efek suara SFX, dan Audio Mix QA Meter siap berjalan lokal.',
    ctaLabel: 'Buka System Doctor',
    ctaTo: '/settings/api-keys'
  },
  {
    id: 'check-brain-key',
    title: '2. Pasang Minimal 1 Kunci AI Otak Analisis (BYOK)',
    done: hasBrainKey.value,
    optional: false,
    statusText: hasBrainKey.value ? `${activeKeysCount.value} kunci aktif terpasang` : 'Belum ada kunci Brain aktif',
    desc: 'Disarankan Google Gemini gratis (gemini-2.5-flash) agar studio bisa mengekstrak brief, menyusun potongan EDL, dan menilai skor viral.',
    ctaLabel: hasBrainKey.value ? 'Kelola Brankas API' : 'Pasang Kunci Gemini Gratis',
    ctaTo: '/settings/api-keys'
  },
  {
    id: 'check-stt-key',
    title: '3. Transkripsi Cepat Groq Whisper (Opsional Disarankan)',
    done: hasSttKey.value,
    optional: true,
    statusText: hasSttKey.value ? 'Groq / STT aktif' : 'Fallback Gemini STT otomatis (bisa tambah Groq)',
    desc: 'Mempercepat transkripsi kata untuk subtitle presisi & fitur Pindai Salah Ucap / Retake Cutter pada video talking-head.',
    ctaLabel: 'Tambah Kunci STT',
    ctaTo: '/settings/api-keys'
  },
  {
    id: 'check-campaign',
    title: '4. Buat Campaign Pertama & Ekstrak Brief',
    done: campaignsCount.value > 0,
    optional: false,
    statusText: campaignsCount.value > 0 ? `${campaignsCount.value} campaign tersimpan` : 'Belum ada campaign',
    desc: 'Unggah dokumen brief (.pdf/.docx) dan video mentah di Studio Campaign untuk menghasilkan 1-10 variasi klip 9:16.',
    ctaLabel: campaignsCount.value > 0 ? 'Buka Daftar Campaign' : 'Buat Campaign Pertama',
    ctaTo: '/campaigns'
  },
  {
    id: 'check-music',
    title: '5. Coba Music Studio untuk Brief Sound-Only (Opsional)',
    done: musicProjectsCount.value > 0,
    optional: true,
    statusText: musicProjectsCount.value > 0 ? `${musicProjectsCount.value} proyek musik` : 'Siap dipakai kapan saja',
    desc: 'Khusus brief seeding lagu tanpa footage mentah: cek kelayakan perangkat, deteksi BPM/chorus, dan render lokal gratis ($0).',
    ctaLabel: 'Buka Music Studio',
    ctaTo: '/music-studio'
  }
]);

const completedChecklistCount = computed(
  () => liveChecklistItems.value.filter((item) => item.done).length
);

const selectedWorkcase = computed(
  () => WORKCASE_PLAYBOOKS.find((w) => w.id === selectedWorkcaseId.value) ?? WORKCASE_PLAYBOOKS[0]
);

const filteredMenuTutorials = computed(() => {
  if (menuCategoryFilter.value === 'all') return ROUTE_TUTORIALS;
  return ROUTE_TUTORIALS.filter((item) => item.category === menuCategoryFilter.value);
});

const filteredTroubles = computed(() => {
  const q = troubleSearch.value.trim().toLowerCase();
  return TROUBLESHOOT_CATALOG.filter((entry) => {
    if (troubleCategoryFilter.value !== 'all' && entry.category !== troubleCategoryFilter.value) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      entry.id,
      entry.title,
      entry.symptom,
      entry.plainCause,
      ...entry.errorCodes,
      ...entry.steps
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
});

async function loadLiveReadiness() {
  loadingLive.value = true;
  try {
    const [doctorRes, keysRes, campRes, musicRes] = await Promise.all([
      apiRequest<DoctorReport>('/api/system/doctor', { silent: true }).catch(() => null),
      apiRequest<{ items: Array<{ id: string; role: string; isActive: boolean }> }>('/api/api-keys', { silent: true }).catch(() => null),
      apiRequest<Array<{ id: string }>>('/api/campaigns', { silent: true }).catch(() => null),
      apiRequest<Array<{ id: string }>>('/api/music-studio/projects', { silent: true }).catch(() => null)
    ]);

    if (doctorRes?.data) {
      doctorOk.value = Boolean(doctorRes.data.ffmpeg?.available && doctorRes.data.ffprobe?.available);
      ffmpegLabel.value = doctorRes.data.ffmpeg?.versionLine || 'FFmpeg Lokal';
    }
    const keyItems = keysRes?.data?.items;
    if (Array.isArray(keyItems)) {
      const active = keyItems.filter((k) => k.isActive);
      activeKeysCount.value = active.length;
      hasBrainKey.value = active.some((k) => k.role === 'brain');
      hasSttKey.value = active.some((k) => k.role === 'stt');
    }
    if (Array.isArray(campRes?.data)) {
      campaignsCount.value = campRes.data.length;
    }
    if (Array.isArray(musicRes?.data)) {
      musicProjectsCount.value = musicRes.data.length;
    }
  } finally {
    loadingLive.value = false;
  }
}

async function launchTourOnRoute(tutorial: RouteTutorial) {
  if (!tutorial.openRoute) {
    previewTutorial.value = tutorial;
    return;
  }
  if (tutorial.openRoute === '/guide') {
    onboarding.startRouteTour('/guide');
    return;
  }
  onboarding.queueRouteTour(tutorial.openRoute);
  await router.push(tutorial.openRoute);
}

function categoryBadgeText(cat: RouteTutorial['category']): string {
  const map: Record<RouteTutorial['category'], string> = {
    mulai: 'Mulai & Setup',
    produksi: 'Produksi Video',
    kualitas: 'Kualitas & Publikasi',
    utilitas: 'Utilitas & Disk'
  };
  return map[cat];
}

function troubleCategoryLabel(cat: TroubleshootEntry['category']): string {
  const map: Record<TroubleshootEntry['category'], string> = {
    api_ai: 'API & AI',
    brief_media: 'Brief & Media',
    render_audio: 'Render & Audio',
    music_studio: 'Music Studio',
    export_disk: 'Ekspor & Disk'
  };
  return map[cat];
}

function severityBadgeClass(severity: TroubleshootEntry['severity']): string {
  if (severity === 'high') return 'studio-badge-err';
  if (severity === 'medium') return 'studio-badge-warn';
  return 'studio-badge-ok';
}

onMounted(() => {
  const qTab = typeof route.query.tab === 'string' ? route.query.tab : '';
  if (qTab === 'checklist' || qTab === 'workcases' || qTab === 'menus' || qTab === 'troubleshoot') {
    activeTab.value = qTab;
  }
  loadLiveReadiness();
});
</script>

<template>
  <StudioShell>
    <div class="space-y-6 min-w-0">
      <!-- Header Halaman Panduan -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1 min-w-0">
          <h1 class="studio-heading text-2xl md:text-3xl font-bold">{{ copy.guideTitle }}</h1>
          <p class="studio-muted text-sm md:text-base max-w-3xl">{{ copy.guideSubtitle }}</p>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            data-tour="guide-replay-btn"
            class="studio-btn-primary text-xs"
            @click="onboarding.openWelcomeModal()"
          >
            <RotateCcw class="w-4 h-4" />
            <span>Ulangi Tur Pengenalan</span>
          </button>
          <button
            type="button"
            class="studio-btn-secondary text-xs"
            @click="onboarding.openTroubleDrawer({ tab: 'all' })"
          >
            <LifeBuoy class="w-4 h-4" />
            <span>Buka Laci Solusi</span>
          </button>
        </div>
      </div>

      <!-- Bar Navigasi 4 Tab -->
      <div
        data-tour="guide-tabs"
        class="grid grid-cols-2 lg:grid-cols-4 gap-2 p-1.5 rounded"
        style="background: var(--bg-surface); border: var(--border-width) solid var(--border-color);"
        role="tablist"
        aria-label="Bagian panduan studio"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'checklist'"
          class="min-h-[44px] px-3 py-2 rounded text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
          :style="activeTab === 'checklist' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { color: 'var(--text-muted)' }"
          @click="activeTab = 'checklist'"
        >
          <CheckCircle2 class="w-4 h-4 shrink-0" />
          <span>1. Mulai Cepat ({{ completedChecklistCount }}/5)</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'workcases'"
          class="min-h-[44px] px-3 py-2 rounded text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
          :style="activeTab === 'workcases' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { color: 'var(--text-muted)' }"
          @click="activeTab = 'workcases'"
        >
          <Sparkles class="w-4 h-4 shrink-0" />
          <span>2. Alur Workcase ({{ WORKCASE_PLAYBOOKS.length }})</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'menus'"
          class="min-h-[44px] px-3 py-2 rounded text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
          :style="activeTab === 'menus' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { color: 'var(--text-muted)' }"
          @click="activeTab = 'menus'"
        >
          <Compass class="w-4 h-4 shrink-0" />
          <span>3. Panduan {{ ROUTE_TUTORIALS.length }} Menu</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'troubleshoot'"
          class="min-h-[44px] px-3 py-2 rounded text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
          :style="activeTab === 'troubleshoot' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { color: 'var(--text-muted)' }"
          @click="activeTab = 'troubleshoot'"
        >
          <Wrench class="w-4 h-4 shrink-0" />
          <span>4. Pusat Solusi ({{ TROUBLESHOOT_CATALOG.length }})</span>
        </button>
      </div>

      <!-- =====================================================================
           TAB 1: LIVE QUICK-START CHECKLIST
           ===================================================================== -->
      <section v-if="activeTab === 'checklist'" class="space-y-4">
        <div class="studio-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div class="space-y-1">
            <h2 class="studio-heading text-lg font-bold">Checklist Kesiapan Studio Anda (Live)</h2>
            <p class="text-xs studio-muted">
              Status di bawah dibaca otomatis dari kondisi nyata akun dan mesin lokal Anda saat ini.
            </p>
          </div>
          <div class="flex items-center gap-2.5">
            <span class="px-3 py-1 rounded text-xs font-bold font-mono studio-badge-ok">
              {{ completedChecklistCount }} / {{ liveChecklistItems.length }} SIAP
            </span>
            <button type="button" class="studio-btn-secondary text-xs !min-h-[38px]" :disabled="loadingLive" @click="loadLiveReadiness">
              <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': loadingLive }" />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div class="space-y-3">
          <article
            v-for="item in liveChecklistItems"
            :key="item.id"
            class="studio-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div class="space-y-1.5 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span
                  class="px-2 py-0.5 rounded text-[11px] font-bold"
                  :class="item.done ? 'studio-badge-ok' : item.optional ? 'studio-badge-warn' : 'studio-badge-err'"
                >
                  {{ item.done ? 'SIAP' : item.optional ? 'OPSIONAL' : 'WAJIB' }}
                </span>
                <h3 class="studio-heading text-sm md:text-base font-bold">{{ item.title }}</h3>
              </div>
              <p class="text-xs studio-muted leading-relaxed">{{ item.desc }}</p>
              <p class="text-[11px] font-mono opacity-90">Status aktual: {{ item.statusText }}</p>
            </div>

            <NuxtLink :to="item.ctaTo" class="studio-btn-secondary text-xs shrink-0 justify-center">
              <span>{{ item.ctaLabel }}</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </NuxtLink>
          </article>
        </div>

        <div
          class="p-4 rounded text-xs flex flex-wrap items-center justify-between gap-3"
          style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
        >
          <p class="leading-relaxed">
            <strong>Tips Cepat:</strong> Di setiap halaman studio, tombol <strong>Panduan (?)</strong> di pojok kanan atas selalu tersedia untuk menjalankan tur khusus halaman itu atau membuka laci troubleshooting.
          </p>
          <button type="button" class="studio-btn-secondary text-xs !min-h-[36px]" @click="onboarding.resetOnboarding(true)">
            <RotateCcw class="w-3.5 h-3.5" />
            <span>Reset Progres Tur Saya</span>
          </button>
        </div>
      </section>

      <!-- =====================================================================
           TAB 2: 4 ALUR WORKCASE END-TO-END
           ===================================================================== -->
      <section v-else-if="activeTab === 'workcases'" class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-4 space-y-2.5">
          <button
            v-for="wc in WORKCASE_PLAYBOOKS"
            :key="wc.id"
            type="button"
            class="w-full text-left p-4 rounded space-y-1.5 transition"
            :style="
              selectedWorkcase.id === wc.id
                ? {
                    background: 'var(--accent-soft-bg)',
                    color: 'var(--accent-soft-fg)',
                    border: '2px solid var(--accent-bg)'
                  }
                : {
                    background: 'var(--bg-surface)',
                    border: 'var(--border-width) solid var(--border-color)'
                  }
            "
            @click="selectedWorkcaseId = wc.id"
          >
            <span class="inline-block px-2 py-0.5 rounded text-[10px] font-bold studio-badge-ok">
              {{ wc.badge }}
            </span>
            <p class="font-bold text-sm leading-snug">{{ wc.title }}</p>
            <p class="text-[11px] opacity-85 leading-relaxed">{{ wc.estimatedCost }}</p>
          </button>
        </div>

        <div class="lg:col-span-8 studio-card p-5 space-y-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="space-y-1.5">
              <span class="inline-block px-2 py-0.5 rounded text-[11px] font-bold studio-badge-ok">
                {{ selectedWorkcase.badge }}
              </span>
              <h2 class="studio-heading text-xl font-bold">{{ selectedWorkcase.title }}</h2>
              <p class="text-xs md:text-sm studio-muted leading-relaxed">{{ selectedWorkcase.subtitle }}</p>
            </div>
            <NuxtLink :to="selectedWorkcase.startRoute" class="studio-btn-primary text-xs shrink-0">
              <PlayCircle class="w-4 h-4" />
              <span>Mulai Workcase Ini</span>
            </NuxtLink>
          </div>

          <div
            class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded text-xs"
            style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
          >
            <div>
              <p class="text-[10px] font-mono uppercase studio-muted">Cocok Untuk</p>
              <p class="font-semibold mt-0.5">{{ selectedWorkcase.idealFor }}</p>
            </div>
            <div>
              <p class="text-[10px] font-mono uppercase studio-muted">Estimasi Biaya</p>
              <p class="font-semibold mt-0.5">{{ selectedWorkcase.estimatedCost }}</p>
            </div>
            <div>
              <p class="text-[10px] font-mono uppercase studio-muted">Perkiraan Waktu</p>
              <p class="font-semibold mt-0.5">{{ selectedWorkcase.durationNote }}</p>
            </div>
          </div>

          <ol class="space-y-3">
            <li
              v-for="step in selectedWorkcase.steps"
              :key="step.stepNumber"
              class="p-4 rounded space-y-2"
              style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span
                    class="w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-bold shrink-0"
                    style="background: var(--accent-bg); color: var(--accent-fg);"
                  >
                    {{ step.stepNumber }}
                  </span>
                  <h3 class="font-bold text-sm">{{ step.title }}</h3>
                </div>
                <NuxtLink
                  v-if="step.route"
                  :to="step.route"
                  class="text-xs font-bold inline-flex items-center gap-1 hover:underline"
                  style="color: var(--accent-bg);"
                >
                  <span>{{ step.routeLabel }}</span>
                  <ArrowRight class="w-3.5 h-3.5" />
                </NuxtLink>
                <span v-else class="text-[11px] font-mono studio-muted">{{ step.routeLabel }}</span>
              </div>

              <p class="text-xs leading-relaxed studio-muted">{{ step.detail }}</p>

              <p
                v-if="step.guardNote"
                class="text-[11px] p-2 rounded flex items-start gap-1.5 studio-badge-warn"
              >
                <AlertTriangle class="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{{ step.guardNote }}</span>
              </p>
            </li>
          </ol>
        </div>
      </section>

      <!-- =====================================================================
           TAB 3: DIREKTORI PANDUAN PER-MENU (13 RUTE STUDIO)
           ===================================================================== -->
      <section v-else-if="activeTab === 'menus'" class="space-y-4">
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="cat in MENU_CATEGORY_OPTIONS"
            :key="cat.id"
            type="button"
            class="px-3 py-1.5 rounded text-xs font-bold min-h-[38px]"
            :style="
              menuCategoryFilter === cat.id
                ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' }
                : { background: 'var(--bg-surface)', color: 'var(--text-muted)', border: '1px solid var(--border-color)' }
            "
            @click="menuCategoryFilter = cat.id"
          >
            {{ cat.label }}
          </button>
        </div>

        <!-- Pratinjau Langkah untuk Rute Kontekstual (Studio / Batch / Clip) -->
        <div
          v-if="previewTutorial"
          class="studio-card p-5 space-y-3"
          style="border-color: var(--accent-bg);"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <span class="text-[11px] font-mono uppercase studio-muted">Pratinjau Alur {{ previewTutorial.routePattern }}</span>
              <h3 class="studio-heading text-lg font-bold">{{ previewTutorial.menuTitle }}</h3>
              <p v-if="previewTutorial.requiresContextNote" class="text-xs studio-badge-warn px-2.5 py-1 rounded inline-block">
                {{ previewTutorial.requiresContextNote }}
              </p>
            </div>
            <button type="button" class="studio-btn-secondary text-xs !min-h-[36px]" @click="previewTutorial = null">
              Tutup Pratinjau
            </button>
          </div>
          <ol class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <li
              v-for="(s, idx) in previewTutorial.steps"
              :key="s.id"
              class="p-3.5 rounded space-y-1 text-xs"
              style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
            >
              <p class="font-bold">{{ idx + 1 }}. {{ s.title }}</p>
              <p class="studio-muted leading-relaxed">{{ s.description }}</p>
            </li>
          </ol>
          <div class="flex flex-wrap gap-2">
            <NuxtLink to="/campaigns" class="studio-btn-primary text-xs !min-h-[38px]">
              <span>Buka Daftar Campaign untuk Masuk ke Halaman Ini</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </NuxtLink>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <article
            v-for="tut in filteredMenuTutorials"
            :key="tut.routePattern"
            class="studio-card p-5 flex flex-col justify-between gap-4"
          >
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span
                  class="px-2 py-0.5 rounded text-[10px] font-bold"
                  style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                >
                  {{ categoryBadgeText(tut.category) }}
                </span>
                <span
                  v-if="onboarding.completedRoutes.includes(tut.routePattern)"
                  class="px-2 py-0.5 rounded text-[10px] font-bold studio-badge-ok"
                >
                  Tur Selesai
                </span>
                <span v-else class="font-mono text-[10px] studio-muted">{{ tut.routePattern }}</span>
              </div>

              <div class="space-y-1">
                <h3 class="studio-heading text-base font-bold">{{ tut.menuTitle }}</h3>
                <p class="text-xs studio-muted leading-relaxed">{{ tut.summary }}</p>
              </div>

              <ul class="space-y-1.5 text-xs">
                <li v-for="(line, lIdx) in tut.quickFlow" :key="lIdx" class="flex items-start gap-2">
                  <span class="font-mono text-[11px] font-bold shrink-0" style="color: var(--accent-bg);">
                    {{ lIdx + 1 }}.
                  </span>
                  <span class="leading-snug">{{ line }}</span>
                </li>
              </ul>

              <p v-if="tut.requiresContextNote" class="text-[11px] studio-muted italic">
                Catatan masuk: {{ tut.requiresContextNote }}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2 pt-2" style="border-top: 1px solid var(--border-color);">
              <button
                type="button"
                class="studio-btn-primary text-xs !min-h-[38px]"
                @click="launchTourOnRoute(tut)"
              >
                <Compass class="w-3.5 h-3.5" />
                <span>{{ tut.openRoute ? 'Mulai Tur di Menu Ini' : 'Lihat Langkah Tur' }}</span>
              </button>
              <NuxtLink
                v-if="tut.openRoute"
                :to="tut.openRoute"
                class="studio-btn-secondary text-xs !min-h-[38px]"
              >
                <span>Buka Menu</span>
                <ArrowRight class="w-3.5 h-3.5" />
              </NuxtLink>
              <NuxtLink
                v-else
                to="/campaigns"
                class="studio-btn-secondary text-xs !min-h-[38px]"
              >
                <span>Pilih dari Campaign</span>
                <ArrowRight class="w-3.5 h-3.5" />
              </NuxtLink>
            </div>
          </article>
        </div>
      </section>

      <!-- =====================================================================
           TAB 4: PUSAT TROUBLESHOOTING CEPAT
           ===================================================================== -->
      <section v-else class="space-y-4">
        <div class="studio-card p-4 space-y-3">
          <div class="relative">
            <Search class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 studio-muted pointer-events-none" />
            <input
              v-model="troubleSearch"
              type="text"
              placeholder="Ketik pesan error atau gejala (misal: 429, PDF scan, Payout Guard, ComfyUI, Audio8, Render terkunci)..."
              class="studio-input text-xs !pl-9"
            />
          </div>

          <div class="flex flex-wrap gap-2">
            <button
              v-for="cat in TROUBLE_CATEGORY_OPTIONS"
              :key="cat.id"
              type="button"
              class="px-3 py-1.5 rounded text-xs font-bold min-h-[36px]"
              :style="
                troubleCategoryFilter === cat.id
                  ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' }
                  : { background: 'var(--bg-elevated)', color: 'var(--text-muted)' }
              "
              @click="troubleCategoryFilter = cat.id"
            >
              {{ cat.label }}
            </button>
          </div>
        </div>

        <div v-if="filteredTroubles.length === 0" class="studio-card p-8 text-center space-y-2">
          <p class="font-bold text-sm">Tidak ditemukan solusi yang cocok.</p>
          <p class="text-xs studio-muted">Coba gunakan kata kunci lebih pendek seperti "API", "audio", "PDF", atau "render".</p>
        </div>

        <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <article
            v-for="entry in filteredTroubles"
            :key="entry.id"
            class="studio-card p-5 flex flex-col justify-between gap-3.5"
          >
            <div class="space-y-2.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold" :class="severityBadgeClass(entry.severity)">
                    {{ troubleCategoryLabel(entry.category) }}
                  </span>
                  <span class="font-mono text-[10px] studio-muted">{{ entry.id }}</span>
                </div>
              </div>

              <h3 class="studio-heading text-base font-bold leading-snug">{{ entry.title }}</h3>
              <p class="text-xs studio-muted leading-relaxed">
                <strong>Gejala:</strong> {{ entry.symptom }}
              </p>
              <p class="text-xs leading-relaxed">
                <strong>Penyebab:</strong> {{ entry.plainCause }}
              </p>

              <div class="space-y-1 text-xs">
                <p class="font-bold">Langkah Perbaikan:</p>
                <ol class="list-decimal list-inside space-y-1 studio-muted leading-relaxed">
                  <li v-for="(stepText, idx) in entry.steps" :key="idx">{{ stepText }}</li>
                </ol>
              </div>

              <div class="flex flex-wrap gap-1 pt-1">
                <span
                  v-for="code in entry.errorCodes"
                  :key="code"
                  class="font-mono text-[10px] px-1.5 py-0.5 rounded"
                  style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
                >
                  {{ code }}
                </span>
              </div>
            </div>

            <div
              v-if="entry.primaryAction || entry.secondaryAction"
              class="flex flex-wrap gap-2 pt-3"
              style="border-top: 1px solid var(--border-color);"
            >
              <NuxtLink
                v-if="entry.primaryAction"
                :to="entry.primaryAction.to"
                class="studio-btn-primary text-xs !min-h-[38px]"
              >
                <span>{{ entry.primaryAction.label }}</span>
                <ArrowRight class="w-3.5 h-3.5" />
              </NuxtLink>
              <NuxtLink
                v-if="entry.secondaryAction"
                :to="entry.secondaryAction.to"
                class="studio-btn-secondary text-xs !min-h-[38px]"
              >
                <span>{{ entry.secondaryAction.label }}</span>
              </NuxtLink>
            </div>
          </article>
        </div>
      </section>
    </div>
  </StudioShell>
</template>
