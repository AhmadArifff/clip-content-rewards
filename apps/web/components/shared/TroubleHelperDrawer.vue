<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Compass,
  LifeBuoy,
  Search,
  Wrench,
  X
} from 'lucide-vue-next';
import {
  TROUBLESHOOT_CATALOG,
  getRouteTutorial,
  getTroublesForRoute,
  type TroubleshootEntry
} from '~/data/studio-guides';
import { useOnboardingStore } from '~/stores/onboarding';

const route = useRoute();
const router = useRouter();
const onboarding = useOnboardingStore();

const searchQuery = ref('');
const expandedId = ref<string | null>(null);

const currentTutorial = computed(() => getRouteTutorial(route.path));
const currentRouteTroubles = computed(() => getTroublesForRoute(route.path));

const displayedTroubles = computed<TroubleshootEntry[]>(() => {
  const base =
    onboarding.troubleDrawerTab === 'current' ? currentRouteTroubles.value : TROUBLESHOOT_CATALOG;
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return base;
  return TROUBLESHOOT_CATALOG.filter((entry) => {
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

function severityBadgeClass(severity: TroubleshootEntry['severity']): string {
  if (severity === 'high') return 'studio-badge-err';
  if (severity === 'medium') return 'studio-badge-warn';
  return 'studio-badge-ok';
}

function severityLabel(severity: TroubleshootEntry['severity']): string {
  if (severity === 'high') return 'Prioritas Tinggi';
  if (severity === 'medium') return 'Perlu Dicek';
  return 'Tips Cepat';
}

async function navigateAndClose(targetPath: string) {
  onboarding.closeTroubleDrawer();
  onboarding.dismissErrorPill();
  await router.push(targetPath);
}

function startCurrentPageTour() {
  onboarding.closeTroubleDrawer();
  onboarding.startRouteTour(route.path);
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && onboarding.troubleDrawerOpen) {
    onboarding.closeTroubleDrawer();
  }
}

watch(
  () => [onboarding.troubleDrawerOpen, onboarding.selectedTroubleId],
  () => {
    if (onboarding.troubleDrawerOpen && onboarding.selectedTroubleId) {
      expandedId.value = onboarding.selectedTroubleId;
    }
  },
  { immediate: true }
);

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <!-- =========================================================================
         FLOATING PILL BANTUAN ERROR NON-INTRUSIF (POJOK KANAN BAWAH)
         ========================================================================= -->
    <div
      v-if="onboarding.errorPillVisible && onboarding.lastRuntimeError && !onboarding.troubleDrawerOpen"
      class="fixed bottom-4 right-4 z-[60] max-w-[calc(100vw-2rem)] sm:max-w-sm"
      role="status"
      aria-live="polite"
    >
      <div
        class="studio-card p-3.5 space-y-2.5"
        style="background: var(--bg-surface); border-color: var(--status-err-fg);"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-start gap-2 min-w-0">
            <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" style="color: var(--status-err-fg);" />
            <div class="min-w-0 space-y-0.5">
              <p class="text-xs font-bold leading-snug">
                {{ onboarding.matchedLastTrouble?.title || 'Terjadi Kendala Operasional' }}
              </p>
              <p class="text-[11px] studio-muted line-clamp-2">
                {{ onboarding.lastRuntimeError.message }}
              </p>
            </div>
          </div>
          <button
            type="button"
            class="p-1 rounded studio-muted hover:opacity-80 shrink-0"
            aria-label="Tutup pengingat bantuan"
            @click="onboarding.dismissErrorPill()"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="font-mono text-[10px] px-1.5 py-0.5 rounded studio-badge-err truncate">
            {{ onboarding.lastRuntimeError.code }}
          </span>
          <button
            type="button"
            class="studio-btn-primary text-xs !min-h-[34px] !py-1 !px-3 shrink-0"
            @click="
              onboarding.openTroubleDrawer({
                tab: onboarding.matchedLastTrouble ? 'all' : 'current',
                troubleId: onboarding.matchedLastTrouble?.id ?? null
              })
            "
          >
            <Wrench class="w-3.5 h-3.5" />
            <span>Lihat Cara Perbaiki</span>
          </button>
        </div>
      </div>
    </div>

    <!-- =========================================================================
         SLIDE-OVER CONTEXTUAL TROUBLE HELPER DRAWER
         ========================================================================= -->
    <div
      v-if="onboarding.troubleDrawerOpen"
      class="fixed inset-0 z-[72] flex justify-end bg-black/55 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trouble-drawer-title"
      @click.self="onboarding.closeTroubleDrawer()"
    >
      <aside
        class="w-full max-w-lg h-full flex flex-col overflow-hidden"
        style="background: var(--bg-surface); color: var(--text-primary); border-left: var(--border-width) solid var(--border-color);"
      >
        <!-- Header Drawer -->
        <div
          class="p-4 flex items-start justify-between gap-3 shrink-0"
          style="background: var(--bg-elevated); border-bottom: 1px solid var(--border-color);"
        >
          <div class="space-y-0.5 min-w-0">
            <p class="text-[11px] font-mono uppercase studio-muted">Asisten Solusi Kontekstual</p>
            <h2 id="trouble-drawer-title" class="studio-heading text-base md:text-lg font-bold flex items-center gap-2">
              <LifeBuoy class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
              <span class="truncate">Bantuan &amp; Troubleshooting</span>
            </h2>
            <p class="text-xs studio-muted truncate">Halaman aktif: {{ currentTutorial.menuTitle }}</p>
          </div>
          <button
            type="button"
            class="studio-btn-secondary !px-2.5 !min-h-[38px] shrink-0"
            aria-label="Tutup laci bantuan"
            @click="onboarding.closeTroubleDrawer()"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- Bar Aksi Cepat Halaman Ini -->
        <div class="px-4 py-3 flex flex-wrap gap-2 shrink-0" style="border-bottom: 1px solid var(--border-color);">
          <button
            type="button"
            class="studio-btn-primary text-xs !min-h-[38px] flex-1 justify-center"
            @click="startCurrentPageTour"
          >
            <Compass class="w-3.5 h-3.5" />
            <span>Mulai Tur Halaman Ini</span>
          </button>
          <button
            type="button"
            class="studio-btn-secondary text-xs !min-h-[38px] flex-1 justify-center"
            @click="navigateAndClose('/guide')"
          >
            <BookOpen class="w-3.5 h-3.5" />
            <span>Buka Panduan Lengkap</span>
          </button>
        </div>

        <!-- Konten Scrollable -->
        <div class="flex-1 overflow-y-auto p-4 space-y-4">
          <!-- Kartu Error Terakhir yang Tertangkap Otomatis -->
          <div
            v-if="onboarding.lastRuntimeError"
            class="p-3.5 rounded space-y-2.5"
            style="background: var(--status-err-bg); border: 1px solid var(--status-err-fg);"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="space-y-0.5 min-w-0">
                <span class="font-mono text-[10px] font-bold uppercase" style="color: var(--status-err-fg);">
                  Kendala Terakhir Terdeteksi ({{ onboarding.lastRuntimeError.code }})
                </span>
                <p class="text-xs font-bold leading-snug" style="color: var(--text-primary);">
                  {{ onboarding.matchedLastTrouble?.title || onboarding.lastRuntimeError.message }}
                </p>
              </div>
              <button
                type="button"
                class="text-[11px] font-semibold underline shrink-0"
                @click="
                  onboarding.lastRuntimeError = null;
                  onboarding.dismissErrorPill();
                "
              >
                Bersihkan
              </button>
            </div>

            <template v-if="onboarding.matchedLastTrouble">
              <p class="text-xs leading-relaxed">
                <strong>Kenapa terjadi:</strong> {{ onboarding.matchedLastTrouble.plainCause }}
              </p>
              <ol class="list-decimal list-inside space-y-1 text-xs leading-relaxed">
                <li v-for="(stepText, idx) in onboarding.matchedLastTrouble.steps" :key="idx">
                  {{ stepText }}
                </li>
              </ol>
              <div class="flex flex-wrap gap-2 pt-1">
                <button
                  v-if="onboarding.matchedLastTrouble.primaryAction"
                  type="button"
                  class="studio-btn-primary text-xs !min-h-[36px]"
                  @click="navigateAndClose(onboarding.matchedLastTrouble.primaryAction.to)"
                >
                  <span>{{ onboarding.matchedLastTrouble.primaryAction.label }}</span>
                  <ArrowRight class="w-3.5 h-3.5" />
                </button>
                <button
                  v-if="onboarding.matchedLastTrouble.secondaryAction"
                  type="button"
                  class="studio-btn-secondary text-xs !min-h-[36px]"
                  @click="navigateAndClose(onboarding.matchedLastTrouble.secondaryAction.to)"
                >
                  <span>{{ onboarding.matchedLastTrouble.secondaryAction.label }}</span>
                </button>
              </div>
            </template>
            <p v-else class="text-xs leading-relaxed">
              Pesan sistem: "{{ onboarding.lastRuntimeError.message }}". Gunakan pencarian di bawah atau cek System Doctor di Brankas API.
            </p>
          </div>

          <!-- Pencarian & Tab Filter -->
          <div class="space-y-2.5">
            <div class="relative">
              <Search class="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 studio-muted pointer-events-none" />
              <input
                v-model="searchQuery"
                type="text"
                placeholder="Cari gejala, misal: PDF kosong, 429, audio live, GPU..."
                class="studio-input text-xs !pl-9 !min-h-[40px]"
              />
            </div>

            <div class="grid grid-cols-2 gap-2" role="tablist" aria-label="Filter daftar troubleshooting">
              <button
                type="button"
                role="tab"
                :aria-selected="onboarding.troubleDrawerTab === 'current'"
                class="py-2 px-3 rounded text-xs font-bold transition"
                :style="
                  onboarding.troubleDrawerTab === 'current'
                    ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' }
                    : { background: 'var(--bg-elevated)', color: 'var(--text-muted)' }
                "
                @click="onboarding.troubleDrawerTab = 'current'"
              >
                Halaman Ini ({{ currentRouteTroubles.length }})
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="onboarding.troubleDrawerTab === 'all'"
                class="py-2 px-3 rounded text-xs font-bold transition"
                :style="
                  onboarding.troubleDrawerTab === 'all'
                    ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' }
                    : { background: 'var(--bg-elevated)', color: 'var(--text-muted)' }
                "
                @click="onboarding.troubleDrawerTab = 'all'"
              >
                Semua Kendala ({{ TROUBLESHOOT_CATALOG.length }})
              </button>
            </div>
          </div>

          <!-- Daftar Kartu Troubleshooting -->
          <div v-if="displayedTroubles.length === 0" class="p-6 text-center rounded text-xs studio-muted" style="background: var(--bg-elevated);">
            Tidak ada panduan kendala yang cocok dengan kata kunci "{{ searchQuery }}".
          </div>

          <div v-else class="space-y-2.5">
            <article
              v-for="item in displayedTroubles"
              :key="item.id"
              class="rounded overflow-hidden"
              style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
            >
              <button
                type="button"
                class="w-full text-left p-3.5 space-y-1.5 flex items-start justify-between gap-2"
                @click="expandedId = expandedId === item.id ? null : item.id"
              >
                <div class="space-y-1 min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="px-1.5 py-0.5 rounded text-[10px] font-bold" :class="severityBadgeClass(item.severity)">
                      {{ severityLabel(item.severity) }}
                    </span>
                    <span class="font-mono text-[10px] studio-muted">{{ item.id }}</span>
                  </div>
                  <p class="text-xs font-bold leading-snug">{{ item.title }}</p>
                  <p class="text-[11px] studio-muted leading-snug">{{ item.symptom }}</p>
                </div>
                <span class="text-xs font-mono shrink-0 studio-muted">
                  {{ expandedId === item.id ? '-' : '+' }}
                </span>
              </button>

              <div
                v-if="expandedId === item.id"
                class="px-3.5 pb-3.5 pt-2.5 space-y-2.5 text-xs"
                style="border-top: 1px solid var(--border-color); background: var(--bg-surface);"
              >
                <p class="leading-relaxed">
                  <strong>Penyebab Awam:</strong> {{ item.plainCause }}
                </p>
                <div class="space-y-1">
                  <p class="font-bold">Langkah Perbaikan:</p>
                  <ol class="list-decimal list-inside space-y-1 leading-relaxed studio-muted">
                    <li v-for="(stepText, sIdx) in item.steps" :key="sIdx">{{ stepText }}</li>
                  </ol>
                </div>
                <div class="flex flex-wrap gap-1 pt-0.5">
                  <span
                    v-for="errCode in item.errorCodes"
                    :key="errCode"
                    class="font-mono text-[10px] px-1.5 py-0.5 rounded"
                    style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
                  >
                    {{ errCode }}
                  </span>
                </div>
                <div v-if="item.primaryAction || item.secondaryAction" class="flex flex-wrap gap-2 pt-1">
                  <button
                    v-if="item.primaryAction"
                    type="button"
                    class="studio-btn-primary text-xs !min-h-[36px]"
                    @click="navigateAndClose(item.primaryAction.to)"
                  >
                    <span>{{ item.primaryAction.label }}</span>
                    <ArrowRight class="w-3.5 h-3.5" />
                  </button>
                  <button
                    v-if="item.secondaryAction"
                    type="button"
                    class="studio-btn-secondary text-xs !min-h-[36px]"
                    @click="navigateAndClose(item.secondaryAction.to)"
                  >
                    <span>{{ item.secondaryAction.label }}</span>
                  </button>
                </div>
              </div>
            </article>
          </div>
        </div>
      </aside>
    </div>
  </Teleport>
</template>
