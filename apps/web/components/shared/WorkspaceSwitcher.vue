<script setup lang="ts">
import type { StudioWorkspaceId } from '@clip/shared';
import { Clapperboard, LayoutGrid, ShoppingBag } from 'lucide-vue-next';
import { useThemeStore } from '~/stores/theme';
import { resolveWorkspaceHome, useWorkspaceStore } from '~/stores/workspace';

const router = useRouter();
const themeStore = useThemeStore();
const workspaceStore = useWorkspaceStore();

async function switchWorkspace(target: StudioWorkspaceId) {
  workspaceStore.setWorkspace(target);
  const destination = resolveWorkspaceHome(target);
  await router.push(destination);
}
</script>

<template>
  <div
    data-tour="workspace-switcher"
    class="inline-flex flex-wrap items-center gap-1 p-1 max-w-full"
    :style="
      themeStore.current === 'creator-tactile'
        ? {
            backgroundColor: 'var(--bg-elevated)',
            border: '2px solid #0f172a',
            borderRadius: '10px'
          }
        : {
            backgroundColor: 'var(--bg-elevated)',
            border: 'var(--border-width) solid var(--border-color)',
            borderRadius: 'var(--radius-control)'
          }
    "
    role="group"
    aria-label="Jembatan pindah workspace sistem"
  >
    <NuxtLink
      to="/"
      class="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold min-h-[34px] transition-colors studio-muted hover:opacity-90"
      title="Buka halaman Company Profile & Profil Suite"
      aria-label="Kembali ke Beranda Suite"
    >
      <LayoutGrid class="w-3.5 h-3.5 shrink-0" />
      <span class="hidden sm:inline">Suite</span>
    </NuxtLink>

    <button
      type="button"
      class="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold min-h-[34px] transition-all"
      :style="
        workspaceStore.current === 'clipper'
          ? {
              backgroundColor: 'var(--accent-bg)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-control)'
            }
          : {
              backgroundColor: 'transparent',
              color: 'var(--text-muted)',
              borderRadius: 'var(--radius-control)'
            }
      "
      :aria-pressed="workspaceStore.current === 'clipper'"
      @click="switchWorkspace('clipper')"
    >
      <Clapperboard class="w-3.5 h-3.5 shrink-0" />
      <span>Clipper</span>
    </button>

    <button
      type="button"
      class="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold min-h-[34px] transition-all"
      :style="
        workspaceStore.current === 'affiliate'
          ? {
              backgroundColor: 'var(--accent-bg)',
              color: 'var(--accent-fg)',
              borderRadius: 'var(--radius-control)'
            }
          : {
              backgroundColor: 'transparent',
              color: 'var(--text-muted)',
              borderRadius: 'var(--radius-control)'
            }
      "
      :aria-pressed="workspaceStore.current === 'affiliate'"
      @click="switchWorkspace('affiliate')"
    >
      <ShoppingBag class="w-3.5 h-3.5 shrink-0" />
      <span>Affiliate</span>
      <span
        class="px-1 py-0.5 rounded text-[9px] font-mono leading-none uppercase"
        :style="
          workspaceStore.current === 'affiliate'
            ? { backgroundColor: 'rgba(0,0,0,0.2)', color: 'var(--accent-fg)' }
            : { backgroundColor: 'var(--accent-soft-bg)', color: 'var(--accent-soft-fg)' }
        "
      >
        DEV
      </span>
    </button>
  </div>
</template>
