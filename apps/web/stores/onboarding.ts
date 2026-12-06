import { defineStore } from 'pinia';
import {
  WELCOME_TOUR_STEPS,
  findTroubleshootByError,
  getRouteTutorial,
  normalizeStudioRoute,
  type GuideTourStep,
  type TroubleshootEntry
} from '~/data/studio-guides';

export type WelcomeStatus = 'pending' | 'completed' | 'skipped';

interface PersistedOnboardingState {
  welcomeStatus: WelcomeStatus;
  completedRoutes: string[];
  updatedAt: string;
}

export interface CapturedRuntimeError {
  code: string;
  message: string;
  statusCode: number;
  routePath: string;
  matchedEntryId: string | null;
  occurredAt: number;
}

const STORAGE_PREFIX = 'clip_studio_onboarding_v1:';
const IGNORED_ERROR_CODES = new Set([
  'UNAUTHORIZED',
  'INVALID_SESSION',
  'INVALID_CREDENTIALS',
  'SETUP_ALREADY_COMPLETED'
]);

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export const useOnboardingStore = defineStore('onboarding', {
  state: () => ({
    hydratedUserId: null as string | null,
    welcomeStatus: 'pending' as WelcomeStatus,
    completedRoutes: [] as string[],

    // State tampilan Welcome Modal & Tur Interaktif
    welcomeModalOpen: false,
    tourActive: false,
    tourMode: 'route' as 'welcome' | 'route',
    tourRoutePattern: '/campaigns' as string,
    tourTitle: '' as string,
    tourSteps: [] as GuideTourStep[],
    tourStepIndex: 0,
    pendingTourRoute: null as string | null,

    // State Contextual Trouble Helper Drawer & Floating Pill
    troubleDrawerOpen: false,
    troubleDrawerTab: 'current' as 'current' | 'all',
    selectedTroubleId: null as string | null,
    lastRuntimeError: null as CapturedRuntimeError | null,
    errorPillVisible: false
  }),

  getters: {
    activeTourStep(state): GuideTourStep | null {
      if (!state.tourActive || state.tourSteps.length === 0) return null;
      return state.tourSteps[state.tourStepIndex] ?? state.tourSteps[0] ?? null;
    },
    isLastTourStep(state): boolean {
      return state.tourSteps.length === 0 || state.tourStepIndex >= state.tourSteps.length - 1;
    },
    matchedLastTrouble(state): TroubleshootEntry | null {
      if (!state.lastRuntimeError) return null;
      return findTroubleshootByError(
        state.lastRuntimeError.code,
        state.lastRuntimeError.message,
        state.lastRuntimeError.statusCode
      );
    }
  },

  actions: {
    hydrate(userId: string | null | undefined, currentRoutePath?: string) {
      if (!import.meta.client || !userId) return;
      if (this.hydratedUserId === userId) return;

      this.hydratedUserId = userId;
      let loaded: PersistedOnboardingState | null = null;
      try {
        const raw = localStorage.getItem(getStorageKey(userId));
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedOnboardingState>;
          if (
            parsed &&
            (parsed.welcomeStatus === 'pending' ||
              parsed.welcomeStatus === 'completed' ||
              parsed.welcomeStatus === 'skipped')
          ) {
            loaded = {
              welcomeStatus: parsed.welcomeStatus,
              completedRoutes: Array.isArray(parsed.completedRoutes)
                ? parsed.completedRoutes.filter((v): v is string => typeof v === 'string')
                : [],
              updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
            };
          }
        }
      } catch {
        loaded = null;
      }

      if (loaded) {
        this.welcomeStatus = loaded.welcomeStatus;
        this.completedRoutes = loaded.completedRoutes;
      } else {
        this.welcomeStatus = 'pending';
        this.completedRoutes = [];
      }

      const normalized = currentRoutePath ? normalizeStudioRoute(currentRoutePath) : '';
      const isAuthPage = normalized === '/login' || normalized === '/setup';
      if (this.welcomeStatus === 'pending' && !isAuthPage && !this.tourActive) {
        this.welcomeModalOpen = true;
      }
    },

    persist() {
      if (!import.meta.client || !this.hydratedUserId) return;
      const payload: PersistedOnboardingState = {
        welcomeStatus: this.welcomeStatus,
        completedRoutes: this.completedRoutes,
        updatedAt: new Date().toISOString()
      };
      try {
        localStorage.setItem(getStorageKey(this.hydratedUserId), JSON.stringify(payload));
      } catch {
        // Abaikan jika browser membatasi kuota localStorage
      }
    },

    openWelcomeModal() {
      this.tourActive = false;
      this.troubleDrawerOpen = false;
      this.welcomeModalOpen = true;
    },

    skipWelcome() {
      this.welcomeStatus = 'skipped';
      this.welcomeModalOpen = false;
      this.tourActive = false;
      this.persist();
    },

    startWelcomeTour() {
      this.welcomeModalOpen = false;
      this.troubleDrawerOpen = false;
      this.tourMode = 'welcome';
      this.tourRoutePattern = 'welcome';
      this.tourTitle = 'Tur Pengenalan Clip Content Rewards';
      this.tourSteps = WELCOME_TOUR_STEPS;
      this.tourStepIndex = 0;
      this.tourActive = true;
    },

    startRouteTour(rawRoutePath: string) {
      const tutorial = getRouteTutorial(rawRoutePath);
      this.welcomeModalOpen = false;
      this.troubleDrawerOpen = false;
      this.tourMode = 'route';
      this.tourRoutePattern = tutorial.routePattern;
      this.tourTitle = `Panduan: ${tutorial.menuTitle}`;
      this.tourSteps = tutorial.steps;
      this.tourStepIndex = 0;
      this.tourActive = true;
      this.pendingTourRoute = null;
    },

    queueRouteTour(routePath: string) {
      this.pendingTourRoute = normalizeStudioRoute(routePath);
    },

    consumePendingTour(currentRoutePath: string) {
      if (!this.pendingTourRoute) return;
      const normalized = normalizeStudioRoute(currentRoutePath);
      if (normalized === this.pendingTourRoute) {
        this.pendingTourRoute = null;
        this.startRouteTour(currentRoutePath);
      }
    },

    nextStep() {
      if (!this.tourActive) return;
      if (this.tourStepIndex < this.tourSteps.length - 1) {
        this.tourStepIndex += 1;
        return;
      }
      this.finishTour();
    },

    prevStep() {
      if (!this.tourActive) return;
      if (this.tourStepIndex > 0) {
        this.tourStepIndex -= 1;
      }
    },

    skipTour() {
      if (this.tourMode === 'welcome' && this.welcomeStatus === 'pending') {
        this.welcomeStatus = 'skipped';
        this.persist();
      }
      this.tourActive = false;
    },

    finishTour() {
      if (this.tourMode === 'welcome') {
        this.welcomeStatus = 'completed';
      } else if (this.tourRoutePattern && !this.completedRoutes.includes(this.tourRoutePattern)) {
        this.completedRoutes.push(this.tourRoutePattern);
      }
      this.tourActive = false;
      this.persist();
    },

    resetOnboarding(openWelcomeImmediately = true) {
      this.welcomeStatus = 'pending';
      this.completedRoutes = [];
      this.tourActive = false;
      this.troubleDrawerOpen = false;
      this.persist();
      if (openWelcomeImmediately) {
        this.welcomeModalOpen = true;
      }
    },

    reportRuntimeError(payload: {
      code: string;
      message: string;
      statusCode: number;
      routePath?: string;
    }) {
      if (!import.meta.client) return;
      const upperCode = (payload.code || '').toUpperCase();
      if (payload.statusCode === 401 || IGNORED_ERROR_CODES.has(upperCode)) {
        return;
      }

      const routePath =
        payload.routePath || (typeof window !== 'undefined' ? window.location.pathname : '/');
      if (routePath === '/login' || routePath === '/setup') {
        return;
      }

      const matched = findTroubleshootByError(upperCode, payload.message, payload.statusCode);
      this.lastRuntimeError = {
        code: upperCode || 'REQUEST_FAILED',
        message: payload.message || 'Permintaan gagal diproses.',
        statusCode: payload.statusCode,
        routePath,
        matchedEntryId: matched?.id ?? null,
        occurredAt: Date.now()
      };
      this.errorPillVisible = true;
    },

    dismissErrorPill() {
      this.errorPillVisible = false;
    },

    openTroubleDrawer(options?: { tab?: 'current' | 'all'; troubleId?: string | null }) {
      this.welcomeModalOpen = false;
      this.tourActive = false;
      this.troubleDrawerTab = options?.tab ?? 'current';
      this.selectedTroubleId = options?.troubleId ?? this.lastRuntimeError?.matchedEntryId ?? null;
      this.troubleDrawerOpen = true;
    },

    closeTroubleDrawer() {
      this.troubleDrawerOpen = false;
    },

    resetSessionOnly() {
      this.hydratedUserId = null;
      this.welcomeModalOpen = false;
      this.tourActive = false;
      this.troubleDrawerOpen = false;
      this.errorPillVisible = false;
      this.lastRuntimeError = null;
    }
  }
});
