import { defineStore } from 'pinia';
import type { StudioWorkspaceId } from '@clip/shared';

const WORKSPACE_STORAGE_KEY = 'clip_suite_workspace_v1';

const CLIPPER_EXCLUSIVE_PREFIXES = [
  '/campaigns',
  '/clips',
  '/music-studio',
  '/pacing',
  '/brand-kits',
  '/capabilities'
];

export function parseWorkspaceId(raw: unknown): StudioWorkspaceId | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === 'clipper' || value === 'affiliate') {
    return value;
  }
  return null;
}

export function resolveWorkspaceHome(workspace: StudioWorkspaceId): string {
  return workspace === 'affiliate' ? '/affiliate' : '/campaigns';
}

export function inferWorkspaceFromPath(path: string): StudioWorkspaceId | null {
  const clean = (path || '/').split('?')[0].split('#')[0];
  if (clean === '/affiliate' || clean.startsWith('/affiliate/')) {
    return 'affiliate';
  }
  if (CLIPPER_EXCLUSIVE_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`))) {
    return 'clipper';
  }
  return null;
}

export const useWorkspaceStore = defineStore('workspace', {
  state: () => ({
    current: 'clipper' as StudioWorkspaceId,
    hydrated: false
  }),

  getters: {
    isAffiliate: (state) => state.current === 'affiliate',
    isClipper: (state) => state.current === 'clipper',
    currentHomeRoute: (state) => resolveWorkspaceHome(state.current)
  },

  actions: {
    hydrate() {
      if (this.hydrated) return;
      if (import.meta.client) {
        const saved = parseWorkspaceId(window.localStorage.getItem(WORKSPACE_STORAGE_KEY));
        if (saved) {
          this.current = saved;
        }
      }
      this.hydrated = true;
    },

    setWorkspace(workspace: StudioWorkspaceId) {
      this.current = workspace;
      this.hydrated = true;
      if (import.meta.client) {
        window.localStorage.setItem(WORKSPACE_STORAGE_KEY, workspace);
      }
    },

    syncFromRoute(path: string, queryWorkspace?: unknown) {
      this.hydrate();
      const fromQuery = parseWorkspaceId(queryWorkspace);
      if (fromQuery) {
        this.setWorkspace(fromQuery);
        return this.current;
      }
      const inferred = inferWorkspaceFromPath(path);
      if (inferred) {
        this.setWorkspace(inferred);
      }
      return this.current;
    }
  }
});
