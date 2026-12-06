<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Lightbulb,
  Sparkles,
  X
} from 'lucide-vue-next';
import { WORKCASE_PLAYBOOKS, normalizeStudioRoute } from '~/data/studio-guides';
import { useOnboardingStore } from '~/stores/onboarding';
import { useThemeStore } from '~/stores/theme';

const route = useRoute();
const router = useRouter();
const onboarding = useOnboardingStore();
const themeStore = useThemeStore();

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

const spotlightRect = ref<RectBox | null>(null);
const viewportWidth = ref(1280);
const viewportHeight = ref(800);

const activeStep = computed(() => onboarding.activeTourStep);
const isMobile = computed(() => viewportWidth.value < 768);

const quickWorkcases = computed(() => WORKCASE_PLAYBOOKS.slice(0, 3));

function updateViewport() {
  if (!import.meta.client) return;
  viewportWidth.value = window.innerWidth;
  viewportHeight.value = window.innerHeight;
}

function measureSpotlight(scrollIntoTarget = false) {
  if (!import.meta.client) return;
  updateViewport();
  const selector = activeStep.value?.targetSelector;
  if (!onboarding.tourActive || !selector) {
    spotlightRect.value = null;
    return;
  }

  const el = document.querySelector(selector) as HTMLElement | null;
  if (!el) {
    spotlightRect.value = null;
    return;
  }

  if (scrollIntoTarget) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  }

  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) {
    spotlightRect.value = null;
    return;
  }

  const pad = 6;
  const top = Math.max(4, rect.top - pad);
  const left = Math.max(4, rect.left - pad);
  const width = Math.min(viewportWidth.value - left - 4, rect.width + pad * 2);
  const height = Math.min(viewportHeight.value - top - 4, rect.height + pad * 2);

  spotlightRect.value = { top, left, width, height };
}

const floatingCardStyle = computed<Record<string, string>>(() => {
  const emptyStyle: Record<string, string> = {};
  if (isMobile.value || !spotlightRect.value) {
    return emptyStyle;
  }
  const rect = spotlightRect.value;
  const cardWidth = 400;
  const estimatedHeight = 290;
  const margin = 16;

  // Prioritas tampil di bawah elemen target; jika tidak muat pindah ke atas
  let top = rect.top + rect.height + margin;
  if (top + estimatedHeight > viewportHeight.value - margin) {
    top = Math.max(margin, rect.top - estimatedHeight - margin);
  }
  if (top + estimatedHeight > viewportHeight.value - margin) {
    top = Math.max(margin, Math.round((viewportHeight.value - estimatedHeight) / 2));
  }

  let left = rect.left;
  if (left + cardWidth > viewportWidth.value - margin) {
    left = Math.max(margin, viewportWidth.value - cardWidth - margin);
  }
  left = Math.max(margin, left);

  const positioned: Record<string, string> = {
    position: 'fixed',
    top: `${top}px`,
    left: `${left}px`,
    width: `${cardWidth}px`,
    maxWidth: 'calc(100vw - 2rem)'
  };
  return positioned;
});

function handleKeydown(event: KeyboardEvent) {
  if (onboarding.welcomeModalOpen) {
    if (event.key === 'Escape') {
      onboarding.skipWelcome();
    }
    return;
  }
  if (!onboarding.tourActive) return;

  if (event.key === 'Escape') {
    onboarding.skipTour();
  } else if (event.key === 'ArrowRight') {
    onboarding.nextStep();
  } else if (event.key === 'ArrowLeft') {
    onboarding.prevStep();
  }
}

async function handleSelectWorkcase(startRoute: string) {
  onboarding.skipWelcome();
  if (normalizeStudioRoute(route.path) === normalizeStudioRoute(startRoute)) {
    onboarding.startRouteTour(startRoute);
    return;
  }
  onboarding.queueRouteTour(startRoute);
  await router.push(startRoute);
}

async function handleStepAction(targetRoute: string) {
  onboarding.finishTour();
  await router.push(targetRoute);
}

let measureTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleMeasure(scrollIntoTarget = false) {
  if (measureTimer) clearTimeout(measureTimer);
  measureSpotlight(scrollIntoTarget);
  measureTimer = setTimeout(() => {
    measureSpotlight(false);
  }, 260);
}

watch(
  () => [onboarding.tourActive, onboarding.tourStepIndex, activeStep.value?.id, themeStore.current],
  async () => {
    await nextTick();
    scheduleMeasure(true);
  }
);

function onWindowViewportChange() {
  if (onboarding.tourActive) {
    measureSpotlight(false);
  }
}

onMounted(() => {
  updateViewport();
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('resize', onWindowViewportChange, { passive: true });
  window.addEventListener('scroll', onWindowViewportChange, { passive: true });
});

onUnmounted(() => {
  if (measureTimer) clearTimeout(measureTimer);
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('resize', onWindowViewportChange);
  window.removeEventListener('scroll', onWindowViewportChange);
});
</script>

<template>
  <!-- =========================================================================
       MODE 1: WELCOME MODAL USER BARU (DENGAN TOMBOL LEWATI SETARA)
       ========================================================================= -->
  <Teleport to="body">
    <div
      v-if="onboarding.welcomeModalOpen"
      class="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-tour-title"
      @click.self="onboarding.skipWelcome()"
    >
      <div
        class="studio-card w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 md:p-6 space-y-5"
        style="background: var(--bg-surface); color: var(--text-primary);"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="space-y-1.5">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold studio-badge-ok">
              <Sparkles class="w-3.5 h-3.5" />
              <span>SELAMAT DATANG DI STUDIO LOKAL ($0 RENDER)</span>
            </span>
            <h2 id="welcome-tour-title" class="studio-heading text-xl md:text-2xl font-bold leading-tight">
              Siap Mulai Produksi Konten Lebih Cepat?
            </h2>
            <p class="text-xs md:text-sm studio-muted leading-relaxed">
              Ikuti tur singkat 5 langkah untuk mengenal alur studio, atau langsung pilih jalur produksi Anda hari ini. Anda selalu bisa melewati dan membuka panduan lagi kapan saja dari tombol <strong>Panduan (?)</strong> di pojok kanan atas.
            </p>
          </div>
          <button
            type="button"
            class="studio-btn-secondary !px-2.5 !min-h-[38px] shrink-0"
            aria-label="Lewati dan tutup sambutan"
            @click="onboarding.skipWelcome()"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="space-y-2.5">
          <p class="text-xs font-bold uppercase tracking-wide studio-muted">
            Atau langsung loncat ke alur sesuai jenis brief Anda:
          </p>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button
              v-for="wc in quickWorkcases"
              :key="wc.id"
              type="button"
              class="text-left p-3.5 rounded space-y-1.5 transition hover:opacity-95"
              style="background: var(--bg-elevated); border: var(--border-width) solid var(--border-color);"
              @click="handleSelectWorkcase(wc.startRoute)"
            >
              <span
                class="inline-block px-2 py-0.5 rounded text-[10px] font-bold"
                style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
              >
                {{ wc.badge }}
              </span>
              <p class="font-bold text-xs leading-snug">{{ wc.title }}</p>
              <p class="text-[11px] studio-muted leading-relaxed line-clamp-3">{{ wc.idealFor }}</p>
              <span class="inline-flex items-center gap-1 text-[11px] font-bold pt-1" style="color: var(--accent-bg);">
                <span>Buka &amp; Dipandu</span>
                <ArrowRight class="w-3 h-3" />
              </span>
            </button>
          </div>
        </div>

        <div
          class="pt-4 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5"
          style="border-top: 1px solid var(--border-color);"
        >
          <button
            type="button"
            data-testid="welcome-skip-btn"
            class="studio-btn-secondary w-full sm:w-auto justify-center"
            @click="onboarding.skipWelcome()"
          >
            <span>Lewati, Saya Sudah Paham</span>
          </button>

          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <NuxtLink
              to="/guide"
              class="studio-btn-secondary justify-center"
              @click="onboarding.skipWelcome()"
            >
              <BookOpen class="w-4 h-4" />
              <span>Buka Buku Panduan</span>
            </NuxtLink>
            <button
              type="button"
              data-testid="welcome-start-tour-btn"
              class="studio-btn-primary justify-center"
              @click="onboarding.startWelcomeTour()"
            >
              <Compass class="w-4 h-4" />
              <span>Mulai Tur Pengenalan (5 Langkah)</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- =========================================================================
         MODE 2: STEP-BY-STEP SPOTLIGHT / FLOATING GUIDED TOUR
         ========================================================================= -->
    <div v-if="onboarding.tourActive && activeStep" class="fixed inset-0 z-[75] pointer-events-none">
      <!-- Backdrop ringan -->
      <div
        class="fixed inset-0 bg-black/45 pointer-events-auto"
        aria-hidden="true"
        @click="onboarding.skipTour()"
      />

      <!-- Bingkai Sorotan Elemen Target (Desktop jika elemen ditemukan) -->
      <div
        v-if="spotlightRect && !isMobile"
        class="fixed rounded-md pointer-events-none transition-all duration-200"
        :style="{
          top: `${spotlightRect.top}px`,
          left: `${spotlightRect.left}px`,
          width: `${spotlightRect.width}px`,
          height: `${spotlightRect.height}px`,
          border: '3px solid var(--accent-bg)',
          boxShadow: '0 0 0 4px rgba(16, 185, 129, 0.25)',
          zIndex: 76
        }"
      />

      <!-- Kartu Langkah Tur (Menempel dekat target di desktop, atau floating bawah di mobile/fallback) -->
      <div
        class="pointer-events-auto"
        :class="
          !isMobile && spotlightRect
            ? ''
            : 'fixed inset-x-4 bottom-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:bottom-8 sm:w-[440px] max-w-full'
        "
        :style="{ ...floatingCardStyle, zIndex: 77 }"
        role="dialog"
        aria-modal="true"
        aria-labelledby="active-tour-step-title"
      >
        <div
          class="studio-card p-4 md:p-5 space-y-3.5"
          style="background: var(--bg-surface); color: var(--text-primary);"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-1 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span
                  class="px-2 py-0.5 rounded font-mono text-[10px] font-bold"
                  style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                >
                  LANGKAH {{ onboarding.tourStepIndex + 1 }} / {{ onboarding.tourSteps.length }}
                </span>
                <span class="text-[11px] studio-muted truncate">{{ onboarding.tourTitle }}</span>
              </div>
              <h3 id="active-tour-step-title" class="studio-heading text-base font-bold leading-snug">
                {{ activeStep.title }}
              </h3>
            </div>
            <button
              type="button"
              class="p-1.5 rounded studio-muted hover:opacity-80 shrink-0"
              aria-label="Tutup tur panduan"
              @click="onboarding.skipTour()"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <p class="text-xs md:text-sm leading-relaxed">
            {{ activeStep.description }}
          </p>

          <div
            v-if="activeStep.tip"
            class="p-2.5 rounded text-xs flex items-start gap-2"
            style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
          >
            <Lightbulb class="w-4 h-4 shrink-0 mt-0.5" style="color: var(--accent-bg);" />
            <p class="leading-relaxed studio-muted">{{ activeStep.tip }}</p>
          </div>

          <div v-if="activeStep.actionRoute && activeStep.actionLabel" class="pt-0.5">
            <button
              type="button"
              class="studio-btn-secondary w-full justify-center text-xs !min-h-[38px]"
              @click="handleStepAction(activeStep.actionRoute)"
            >
              <span>{{ activeStep.actionLabel }}</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </button>
          </div>

          <!-- Indikator titik langkah -->
          <div class="flex items-center gap-1.5 pt-1" aria-hidden="true">
            <span
              v-for="(stepItem, idx) in onboarding.tourSteps"
              :key="stepItem.id"
              class="h-1.5 rounded-full transition-all"
              :style="{
                width: idx === onboarding.tourStepIndex ? '22px' : '8px',
                backgroundColor: idx <= onboarding.tourStepIndex ? 'var(--accent-bg)' : 'var(--border-color)'
              }"
            />
          </div>

          <div
            class="pt-3 flex items-center justify-between gap-2 flex-wrap"
            style="border-top: 1px solid var(--border-color);"
          >
            <button
              type="button"
              class="text-xs font-semibold studio-muted hover:underline py-1.5 px-1"
              @click="onboarding.skipTour()"
            >
              Lewati Tur
            </button>

            <div class="flex items-center gap-2">
              <button
                v-if="onboarding.tourStepIndex > 0"
                type="button"
                class="studio-btn-secondary text-xs !min-h-[38px] !px-3"
                @click="onboarding.prevStep()"
              >
                <ArrowLeft class="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                class="studio-btn-primary text-xs !min-h-[38px] !px-3.5"
                @click="onboarding.nextStep()"
              >
                <CheckCircle2 v-if="onboarding.isLastTourStep" class="w-3.5 h-3.5" />
                <span>{{ onboarding.isLastTourStep ? 'Selesai' : 'Lanjut' }}</span>
                <ArrowRight v-if="!onboarding.isLastTourStep" class="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
