<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Clapperboard,
  Music2,
  Activity,
  CalendarDays,
  Palette,
  Radar,
  HardDrive,
  KeyRound,
  SlidersHorizontal,
  BookOpen,
  ShoppingBag,
  UserCheck,
  HelpCircle,
  Compass,
  LifeBuoy,
  RotateCcw,
  LogOut,
  Cpu,
  Users
} from 'lucide-vue-next';
import { apiRequest } from '~/composables/useApi';
import { useAuthStore } from '~/stores/auth';
import { useOnboardingStore } from '~/stores/onboarding';
import { useThemeStore } from '~/stores/theme';
import { useWorkspaceStore } from '~/stores/workspace';
import { useThemeCopy } from '~/composables/useThemeCopy';
import { getRouteTutorial } from '~/data/studio-guides';
import BrandLogo from '~/components/shared/BrandLogo.vue';
import ThemeSwitcher from '~/components/shared/ThemeSwitcher.vue';
import WorkspaceSwitcher from '~/components/shared/WorkspaceSwitcher.vue';
import GuidedTourModal from '~/components/shared/GuidedTourModal.vue';
import TroubleHelperDrawer from '~/components/shared/TroubleHelperDrawer.vue';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const onboarding = useOnboardingStore();
const themeStore = useThemeStore();
const workspaceStore = useWorkspaceStore();
const copy = useThemeCopy();

const helpMenuOpen = ref(false);

const currentRouteTutorial = computed(() => getRouteTutorial(route.path));

const activeWorkspaceBrand = computed(() =>
  workspaceStore.current === 'affiliate'
    ? {
        titleEditing: 'Affiliate Studio',
        titleEditorial: 'Affiliate Commerce Studio',
        titleTactile: 'Affiliate Desk',
        subtitle: 'Workspace Afiliasi Marketplace (M26)'
      }
    : {
        titleEditing: 'ClipStudio Local',
        titleEditorial: 'Clip Content Rewards',
        titleTactile: 'ClipRewards Desk',
        subtitle: copy.value.brandSubtitle
      }
);

function isNavItemActive(to: string): boolean {
  const basePath = to.split('?')[0];
  if (basePath === '/affiliate') {
    return route.path === '/affiliate';
  }
  return route.path === basePath || route.path.startsWith(`${basePath}/`);
}

const maintenanceAlerts = ref<{ criticalCount: number; warningCount: number; totalAlerts: number }>({
  criticalCount: 0,
  warningCount: 0,
  totalAlerts: 0
});

const capabilityAlerts = ref<{ criticalCount: number; openDiscoveredCount: number }>({
  criticalCount: 0,
  openDiscoveredCount: 0
});

const navItems = computed(() => {
  if (workspaceStore.current === 'affiliate') {
    return [
      { to: '/affiliate', label: copy.value.navAffiliateHub, icon: ShoppingBag, badge: 0, badgeCritical: false, tourKey: 'nav-affiliate-hub' },
      { to: '/affiliate/ugc', label: copy.value.navAffiliateUgc, icon: UserCheck, badge: 0, badgeCritical: false, tourKey: 'nav-affiliate-ugc' },
      { to: '/affiliate/studio', label: copy.value.navAffiliateStudio, icon: Clapperboard, badge: 0, badgeCritical: false, tourKey: 'nav-affiliate-studio' },
      { to: '/calendar?workspace=affiliate', label: copy.value.navCalendar, icon: CalendarDays, badge: 0, badgeCritical: false, tourKey: '' },
      { to: '/audit?workspace=affiliate', label: copy.value.navAuditHub, icon: Users, badge: 0, badgeCritical: false, tourKey: 'nav-audit-hub' },
      {
        to: '/maintenance',
        label: copy.value.navMaintenance,
        icon: HardDrive,
        badge: maintenanceAlerts.value.totalAlerts,
        badgeCritical: maintenanceAlerts.value.criticalCount > 0,
        tourKey: ''
      },
      { to: '/settings/api-keys', label: copy.value.navApiKeys, icon: KeyRound, badge: 0, badgeCritical: false, tourKey: 'nav-api-keys' },
      { to: '/settings/presets', label: copy.value.navPresets, icon: SlidersHorizontal, badge: 0, badgeCritical: false, tourKey: '' },
      { to: '/guide', label: copy.value.navGuide, icon: BookOpen, badge: 0, badgeCritical: false, tourKey: 'nav-guide' }
    ];
  }

  return [
    { to: '/campaigns', label: copy.value.navCampaigns, icon: Clapperboard, badge: 0, badgeCritical: false, tourKey: 'nav-campaigns' },
    { to: '/music-studio', label: copy.value.navMusicStudio, icon: Music2, badge: 0, badgeCritical: false, tourKey: 'nav-music-studio' },
    { to: '/pacing', label: copy.value.navPacing, icon: Activity, badge: 0, badgeCritical: false, tourKey: '' },
    { to: '/calendar', label: copy.value.navCalendar, icon: CalendarDays, badge: 0, badgeCritical: false, tourKey: '' },
    { to: '/audit?workspace=clipper', label: copy.value.navAuditHub, icon: Users, badge: 0, badgeCritical: false, tourKey: 'nav-audit-hub' },
    { to: '/brand-kits', label: copy.value.navBrandKits, icon: Palette, badge: 0, badgeCritical: false, tourKey: '' },
    {
      to: '/capabilities',
      label: copy.value.navCapabilities,
      icon: Radar,
      badge: capabilityAlerts.value.openDiscoveredCount,
      badgeCritical: capabilityAlerts.value.criticalCount > 0,
      tourKey: ''
    },
    {
      to: '/maintenance',
      label: copy.value.navMaintenance,
      icon: HardDrive,
      badge: maintenanceAlerts.value.totalAlerts,
      badgeCritical: maintenanceAlerts.value.criticalCount > 0,
      tourKey: ''
    },
    { to: '/settings/api-keys', label: copy.value.navApiKeys, icon: KeyRound, badge: 0, badgeCritical: false, tourKey: 'nav-api-keys' },
    { to: '/settings/presets', label: copy.value.navPresets, icon: SlidersHorizontal, badge: 0, badgeCritical: false, tourKey: '' },
    { to: '/guide', label: copy.value.navGuide, icon: BookOpen, badge: 0, badgeCritical: false, tourKey: 'nav-guide' }
  ];
});

async function refreshCapabilityAlerts() {
  if (!auth.user) return;
  try {
    const capRes = await apiRequest<{ criticalCount: number; openDiscoveredCount: number }>(
      '/api/capabilities/alert-summary',
      { silent: true }
    );
    if (capRes?.data) {
      capabilityAlerts.value = capRes.data;
    }
  } catch {
    // Abaikan agar navigasi utama tidak pernah terganggu
  }
}

function handleStartCurrentTour() {
  helpMenuOpen.value = false;
  onboarding.startRouteTour(route.path);
}

function handleOpenTroubleForPage() {
  helpMenuOpen.value = false;
  onboarding.openTroubleDrawer({ tab: 'current' });
}

function handleReplayWelcome() {
  helpMenuOpen.value = false;
  onboarding.openWelcomeModal();
}

async function handleGoToGuidePage() {
  helpMenuOpen.value = false;
  await router.push('/guide');
}

function handleDocumentClick(event: MouseEvent) {
  if (!helpMenuOpen.value) return;
  const target = event.target as HTMLElement | null;
  if (!target?.closest('[data-help-menu-root="true"]')) {
    helpMenuOpen.value = false;
  }
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && helpMenuOpen.value) {
    helpMenuOpen.value = false;
  }
}

let pendingTourTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  () => auth.user?.id,
  (userId) => {
    if (userId) {
      onboarding.hydrate(userId, route.path);
    }
  },
  { immediate: true }
);

watch(
  () => [route.path, route.query.workspace] as const,
  async ([newPath, queryWs]) => {
    helpMenuOpen.value = false;
    workspaceStore.syncFromRoute(newPath, queryWs);
    if (onboarding.pendingTourRoute) {
      await nextTick();
      if (pendingTourTimer) clearTimeout(pendingTourTimer);
      pendingTourTimer = setTimeout(() => {
        onboarding.consumePendingTour(newPath);
      }, 180);
    }
  }
);

onMounted(async () => {
  workspaceStore.syncFromRoute(route.path, route.query.workspace);
  document.addEventListener('click', handleDocumentClick);
  window.addEventListener('keydown', handleGlobalKeydown);

  if (auth.user?.id) {
    onboarding.hydrate(auth.user.id, route.path);
    if (onboarding.pendingTourRoute) {
      await nextTick();
      pendingTourTimer = setTimeout(() => {
        onboarding.consumePendingTour(route.path);
      }, 180);
    }
  }

  if (!auth.user) return;
  window.addEventListener('clipstudio:capabilities-updated', refreshCapabilityAlerts);
  try {
    const [maintRes, capRes] = await Promise.all([
      apiRequest<{ criticalCount: number; warningCount: number; totalAlerts: number }>(
        '/api/maintenance/alert-summary',
        { silent: true }
      ).catch(() => null),
      apiRequest<{ criticalCount: number; openDiscoveredCount: number }>(
        '/api/capabilities/alert-summary',
        { silent: true }
      ).catch(() => null)
    ]);
    if (maintRes?.data) {
      maintenanceAlerts.value = maintRes.data;
    }
    if (capRes?.data) {
      capabilityAlerts.value = capRes.data;
    }
  } catch {
    // Abaikan agar navigasi utama tidak pernah terganggu
  }
});

onUnmounted(() => {
  if (pendingTourTimer) clearTimeout(pendingTourTimer);
  document.removeEventListener('click', handleDocumentClick);
  window.removeEventListener('keydown', handleGlobalKeydown);
  window.removeEventListener('clipstudio:capabilities-updated', refreshCapabilityAlerts);
});

async function handleLogout() {
  helpMenuOpen.value = false;
  const currentWs = workspaceStore.current;
  onboarding.resetSessionOnly();
  await auth.logout();
  await router.push(`/login?workspace=${currentWs}`);
}
</script>

<template>
  <div class="min-h-screen">
    <!-- =====================================================================
         SLICING 1: EDITING ROOM (Left Compact Console Rail + Top Telemetry Bar)
         ===================================================================== -->
    <div v-if="themeStore.current === 'editing-room'" class="min-h-screen flex flex-col md:flex-row">
      <aside
        class="w-full md:w-60 shrink-0 flex flex-col justify-between p-4"
        style="background: var(--bg-surface); border-right: 1px solid var(--border-color); border-bottom: 1px solid var(--border-color);"
      >
        <div class="space-y-6">
          <div class="flex items-center justify-between md:block">
            <NuxtLink to="/" class="flex items-center gap-2.5 hover:opacity-90">
              <BrandLogo size="md" />
              <div class="min-w-0">
                <span class="font-mono text-[10px] tracking-widest uppercase px-1.5 py-0.5 rounded studio-badge-ok">
                  {{ copy.shortTag }}
                </span>
                <p class="studio-heading text-sm font-bold mt-1 tracking-tight leading-tight">{{ activeWorkspaceBrand.titleEditing }}</p>
                <p class="text-[11px] studio-muted truncate">{{ activeWorkspaceBrand.subtitle }}</p>
              </div>
            </NuxtLink>
          </div>

          <nav data-tour="shell-nav" class="flex md:flex-col gap-1 overflow-x-auto" aria-label="Navigasi utama">
            <NuxtLink
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              :data-tour="item.tourKey || undefined"
              class="flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded whitespace-nowrap min-h-[44px] transition-colors"
              :style="
                isNavItemActive(item.to)
                  ? { backgroundColor: 'var(--accent-soft-bg)', color: 'var(--accent-soft-fg)', borderLeft: '3px solid var(--accent-bg)' }
                  : { color: 'var(--text-muted)' }
              "
            >
              <component :is="item.icon" class="w-4 h-4 shrink-0" />
              <span>{{ item.label }}</span>
              <span
                v-if="item.badge > 0"
                class="ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none"
                :class="item.badgeCritical ? 'studio-badge-err' : 'studio-badge-warn'"
              >
                {{ item.badge }}
              </span>
            </NuxtLink>
          </nav>
        </div>

        <div class="hidden md:flex flex-col gap-3 pt-4" style="border-top: 1px solid var(--border-color);">
          <div class="text-xs">
            <p class="font-semibold truncate">{{ auth.user?.name }}</p>
            <p class="studio-muted font-mono text-[11px] truncate">{{ auth.user?.email }}</p>
          </div>
          <button type="button" class="studio-btn-secondary w-full justify-start" @click="handleLogout">
            <LogOut class="w-4 h-4" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      <div class="flex-1 min-w-0 flex flex-col">
        <header
          class="px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3"
          style="background: var(--bg-surface); border-bottom: 1px solid var(--border-color);"
        >
          <div class="flex items-center gap-3 flex-wrap">
            <WorkspaceSwitcher />
            <div class="hidden xl:flex items-center gap-2 font-mono text-xs studio-muted">
              <Cpu class="w-4 h-4" style="color: var(--accent-bg);" />
              <span>LOCAL ENGINE: FFMPEG + SQLITE WAL</span>
            </div>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <!-- Tombol Panduan (?) Persisten -->
            <div class="relative" data-help-menu-root="true">
              <button
                type="button"
                data-tour="header-help-btn"
                class="studio-btn-secondary text-xs !min-h-[38px] !px-3"
                :aria-expanded="helpMenuOpen"
                aria-haspopup="menu"
                @click.stop="helpMenuOpen = !helpMenuOpen"
              >
                <HelpCircle class="w-4 h-4" style="color: var(--accent-bg);" />
                <span>{{ copy.helpButtonLabel }}</span>
              </button>

              <div
                v-if="helpMenuOpen"
                role="menu"
                class="studio-card fixed inset-x-4 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-72 p-2 space-y-1 z-50"
                style="background: var(--bg-surface);"
              >
                <p class="px-2.5 py-1.5 text-[11px] font-mono studio-muted truncate" style="border-bottom: 1px solid var(--border-color);">
                  Halaman: {{ currentRouteTutorial.shortLabel }}
                </p>
                <button
                  type="button"
                  role="menuitem"
                  class="w-full text-left px-2.5 py-2 rounded text-xs font-semibold flex items-center gap-2 hover:opacity-90"
                  style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                  @click="handleStartCurrentTour"
                >
                  <Compass class="w-4 h-4 shrink-0" />
                  <span>Mulai Tur Halaman Ini</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="w-full text-left px-2.5 py-2 rounded text-xs font-medium flex items-center gap-2 hover:bg-white/5"
                  @click="handleOpenTroubleForPage"
                >
                  <LifeBuoy class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                  <span>Ada Kendala? Buka Laci Solusi</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="w-full text-left px-2.5 py-2 rounded text-xs font-medium flex items-center gap-2 hover:bg-white/5"
                  @click="handleGoToGuidePage"
                >
                  <BookOpen class="w-4 h-4 shrink-0" />
                  <span>Buka Panduan &amp; Workcase</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="w-full text-left px-2.5 py-2 rounded text-xs font-medium flex items-center gap-2 studio-muted hover:bg-white/5"
                  @click="handleReplayWelcome"
                >
                  <RotateCcw class="w-4 h-4 shrink-0" />
                  <span>Ulangi Tur Pengenalan Awal</span>
                </button>
              </div>
            </div>

            <ThemeSwitcher />
            <button type="button" class="studio-btn-secondary md:hidden" @click="handleLogout">
              <LogOut class="w-4 h-4" />
            </button>
          </div>
        </header>

        <main class="flex-1 p-4 md:p-6 max-w-6xl w-full">
          <slot />
        </main>
      </div>
    </div>

    <!-- =====================================================================
         SLICING 2: DAYLIGHT EDITORIAL (Centered Magazine Masthead Topbar)
         ===================================================================== -->
    <div v-else-if="themeStore.current === 'daylight-editorial'" class="min-h-screen flex flex-col">
      <header style="background: var(--bg-surface); border-bottom: 1px solid var(--border-color);">
        <div class="max-w-5xl mx-auto px-4 md:px-8 py-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3 flex-wrap">
              <NuxtLink to="/" class="flex items-center gap-3 hover:opacity-90">
                <BrandLogo size="md" />
                <div>
                  <p class="text-[11px] uppercase tracking-[0.2em] studio-muted font-semibold">{{ copy.shortTag }}</p>
                  <h1 class="studio-heading text-2xl font-semibold tracking-tight leading-tight">{{ activeWorkspaceBrand.titleEditorial }}</h1>
                </div>
              </NuxtLink>
              <WorkspaceSwitcher />
            </div>
            <div class="flex items-center gap-3 flex-wrap">
              <!-- Tombol Panduan (?) Persisten -->
              <div class="relative" data-help-menu-root="true">
                <button
                  type="button"
                  data-tour="header-help-btn"
                  class="studio-btn-secondary text-xs !min-h-[38px] !px-3"
                  :aria-expanded="helpMenuOpen"
                  aria-haspopup="menu"
                  @click.stop="helpMenuOpen = !helpMenuOpen"
                >
                  <HelpCircle class="w-4 h-4" style="color: var(--accent-bg);" />
                  <span>{{ copy.helpButtonLabel }}</span>
                </button>

                <div
                  v-if="helpMenuOpen"
                  role="menu"
                  class="studio-card fixed inset-x-4 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-72 p-2 space-y-1 z-50"
                  style="background: var(--bg-surface);"
                >
                  <p class="px-2.5 py-1.5 text-[11px] font-mono studio-muted truncate" style="border-bottom: 1px solid var(--border-color);">
                    Halaman: {{ currentRouteTutorial.shortLabel }}
                  </p>
                  <button
                    type="button"
                    role="menuitem"
                    class="w-full text-left px-2.5 py-2 rounded text-xs font-semibold flex items-center gap-2"
                    style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                    @click="handleStartCurrentTour"
                  >
                    <Compass class="w-4 h-4 shrink-0" />
                    <span>Mulai Tur Halaman Ini</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    class="w-full text-left px-2.5 py-2 rounded text-xs font-medium flex items-center gap-2 hover:opacity-80"
                    @click="handleOpenTroubleForPage"
                  >
                    <LifeBuoy class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                    <span>Ada Kendala? Buka Laci Solusi</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    class="w-full text-left px-2.5 py-2 rounded text-xs font-medium flex items-center gap-2 hover:opacity-80"
                    @click="handleGoToGuidePage"
                  >
                    <BookOpen class="w-4 h-4 shrink-0" />
                    <span>Buka Panduan &amp; Workcase</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    class="w-full text-left px-2.5 py-2 rounded text-xs font-medium flex items-center gap-2 studio-muted hover:opacity-80"
                    @click="handleReplayWelcome"
                  >
                    <RotateCcw class="w-4 h-4 shrink-0" />
                    <span>Ulangi Tur Pengenalan Awal</span>
                  </button>
                </div>
              </div>

              <ThemeSwitcher />
              <button type="button" class="studio-btn-secondary" @click="handleLogout">
                <LogOut class="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>

          <nav data-tour="shell-nav" class="flex items-center gap-6 overflow-x-auto pt-2" style="border-top: 1px solid var(--border-color);" aria-label="Navigasi editorial">
            <NuxtLink
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              :data-tour="item.tourKey || undefined"
              class="inline-flex items-center gap-2 pb-2.5 text-sm font-medium whitespace-nowrap transition-colors min-h-[40px]"
              :style="
                isNavItemActive(item.to)
                  ? { color: 'var(--accent-bg)', borderBottom: '2px solid var(--accent-bg)' }
                  : { color: 'var(--text-muted)', borderBottom: '2px solid transparent' }
              "
            >
              <component :is="item.icon" class="w-4 h-4" />
              <span>{{ item.label }}</span>
              <span
                v-if="item.badge > 0"
                class="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none"
                :class="item.badgeCritical ? 'studio-badge-err' : 'studio-badge-warn'"
              >
                {{ item.badge }}
              </span>
            </NuxtLink>
            <span class="ml-auto hidden sm:inline text-xs studio-muted">{{ auth.user?.name }}</span>
          </nav>
        </div>
      </header>

      <main class="flex-1 max-w-5xl w-full mx-auto px-4 md:px-8 py-8">
        <slot />
      </main>
    </div>

    <!-- =====================================================================
         SLICING 3: CREATOR TACTILE (Floating Neo-Tactile Pill Dock)
         ===================================================================== -->
    <div v-else class="min-h-screen flex flex-col">
      <div class="px-4 md:px-6 pt-4">
        <header class="max-w-6xl mx-auto studio-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 flex-wrap">
            <NuxtLink to="/" class="flex items-center gap-3 hover:opacity-90">
              <BrandLogo size="md" />
              <div>
                <p class="studio-heading text-base font-bold leading-tight">{{ activeWorkspaceBrand.titleTactile }}</p>
                <p class="text-xs studio-muted">{{ activeWorkspaceBrand.subtitle }}</p>
              </div>
            </NuxtLink>
            <WorkspaceSwitcher />
          </div>

          <nav data-tour="shell-nav" class="flex items-center gap-2 flex-wrap" aria-label="Navigasi workbench">
            <NuxtLink
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              :data-tour="item.tourKey || undefined"
              class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold transition-transform min-h-[40px]"
              :style="
                isNavItemActive(item.to)
                  ? {
                      backgroundColor: 'var(--accent-bg)',
                      color: 'var(--accent-fg)',
                      border: '2px solid #0f172a',
                      borderRadius: '10px',
                      boxShadow: '2px 2px 0px #0f172a'
                    }
                  : {
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '2px solid #0f172a',
                      borderRadius: '10px'
                    }
              "
            >
              <component :is="item.icon" class="w-4 h-4" />
              <span>{{ item.label }}</span>
              <span
                v-if="item.badge > 0"
                class="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none"
                :class="item.badgeCritical ? 'studio-badge-err' : 'studio-badge-warn'"
              >
                {{ item.badge }}
              </span>
            </NuxtLink>
          </nav>

          <div class="flex items-center gap-2 flex-wrap">
            <!-- Tombol Panduan (?) Persisten -->
            <div class="relative" data-help-menu-root="true">
              <button
                type="button"
                data-tour="header-help-btn"
                class="studio-btn-secondary text-xs !min-h-[38px] !px-3"
                :aria-expanded="helpMenuOpen"
                aria-haspopup="menu"
                @click.stop="helpMenuOpen = !helpMenuOpen"
              >
                <HelpCircle class="w-4 h-4" style="color: var(--accent-bg);" />
                <span>{{ copy.helpButtonLabel }}</span>
              </button>

              <div
                v-if="helpMenuOpen"
                role="menu"
                class="studio-card fixed inset-x-4 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-72 p-2 space-y-1 z-50"
                style="background: var(--bg-surface);"
              >
                <p class="px-2.5 py-1.5 text-[11px] font-mono studio-muted truncate" style="border-bottom: 1px solid var(--border-color);">
                  Halaman: {{ currentRouteTutorial.shortLabel }}
                </p>
                <button
                  type="button"
                  role="menuitem"
                  class="w-full text-left px-2.5 py-2 rounded text-xs font-semibold flex items-center gap-2"
                  style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                  @click="handleStartCurrentTour"
                >
                  <Compass class="w-4 h-4 shrink-0" />
                  <span>Mulai Tur Halaman Ini</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="w-full text-left px-2.5 py-2 rounded text-xs font-medium flex items-center gap-2 hover:opacity-80"
                  @click="handleOpenTroubleForPage"
                >
                  <LifeBuoy class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                  <span>Ada Kendala? Buka Laci Solusi</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="w-full text-left px-2.5 py-2 rounded text-xs font-medium flex items-center gap-2 hover:opacity-80"
                  @click="handleGoToGuidePage"
                >
                  <BookOpen class="w-4 h-4 shrink-0" />
                  <span>Buka Panduan &amp; Workcase</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="w-full text-left px-2.5 py-2 rounded text-xs font-medium flex items-center gap-2 studio-muted hover:opacity-80"
                  @click="handleReplayWelcome"
                >
                  <RotateCcw class="w-4 h-4 shrink-0" />
                  <span>Ulangi Tur Pengenalan Awal</span>
                </button>
              </div>
            </div>

            <ThemeSwitcher />
            <button type="button" class="studio-btn-secondary" @click="handleLogout" aria-label="Keluar">
              <LogOut class="w-4 h-4" />
            </button>
          </div>
        </header>
      </div>

      <main class="flex-1 max-w-6xl w-full mx-auto px-4 md:px-6 py-6">
        <slot />
      </main>
    </div>

    <!-- Overlay Global Tur Interaktif & Laci Solusi Kontekstual (M25C) -->
    <GuidedTourModal />
    <TroubleHelperDrawer />
  </div>
</template>
