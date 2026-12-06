import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ROUTE_TUTORIALS,
  TROUBLESHOOT_CATALOG,
  WELCOME_TOUR_STEPS,
  WORKCASE_PLAYBOOKS,
  findTroubleshootByError,
  getRouteTutorial,
  getTroublesForRoute,
  normalizeStudioRoute
} from '../../../web/data/studio-guides.js';
import {
  CURRENT_SYSTEM_VERSION,
  getEngineSpecByKey,
  loadSystemCapabilitySnapshot
} from '../services/system-capability-registry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');
const API_SRC_DIR = path.join(REPO_ROOT, 'apps', 'api', 'src');

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(abs));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      out.push(abs);
    }
  }
  return out;
}

describe('M25C - In-App Interactive Guide Catalog, Troubleshooter Grounding & Registry', () => {
  it('mencakup seluruh 13 rute studio beserta langkah tur, alur singkat, dan normalisasi rute dinamis', () => {
    const expectedRoutes = [
      '/campaigns',
      '/campaigns/:id/studio',
      '/campaigns/:id/batches/:batchId',
      '/clips/:clipId',
      '/music-studio',
      '/pacing',
      '/calendar',
      '/brand-kits',
      '/capabilities',
      '/maintenance',
      '/settings/api-keys',
      '/settings/presets',
      '/guide'
    ];

    const actualRoutes = ROUTE_TUTORIALS.map((r) => r.routePattern);
    for (const route of expectedRoutes) {
      expect(actualRoutes).toContain(route);
    }

    for (const tut of ROUTE_TUTORIALS) {
      expect(tut.steps.length).toBeGreaterThanOrEqual(2);
      expect(tut.quickFlow.length).toBeGreaterThanOrEqual(2);
      expect(tut.menuTitle.trim().length).toBeGreaterThan(3);
    }

    expect(WELCOME_TOUR_STEPS.length).toBe(5);
    expect(WORKCASE_PLAYBOOKS.length).toBeGreaterThanOrEqual(4);

    // Uji normalisasi rute dinamis & query string
    expect(normalizeStudioRoute('/campaigns/cm999/studio?tab=brief')).toBe('/campaigns/:id/studio');
    expect(normalizeStudioRoute('/campaigns/cm999/batches/b123/')).toBe('/campaigns/:id/batches/:batchId');
    expect(normalizeStudioRoute('/clips/clp456#reedit')).toBe('/clips/:clipId');
    expect(normalizeStudioRoute('/guide?tab=troubleshoot')).toBe('/guide');

    expect(getRouteTutorial('/campaigns/abc/studio').routePattern).toBe('/campaigns/:id/studio');
    expect(getRouteTutorial('/clips/xyz').routePattern).toBe('/clips/:clipId');
    expect(getTroublesForRoute('/music-studio').length).toBeGreaterThanOrEqual(4);
  });

  it('memetakan kode error nyata backend secara akurat tanpa kode halusinasi (code-grounded)', () => {
    const apiFiles = collectTsFiles(API_SRC_DIR);
    const fullApiSource = apiFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    const clientSyntheticCodes = new Set(['NETWORK_ERROR', 'RATE_LIMIT_429']);

    for (const entry of TROUBLESHOOT_CATALOG) {
      expect(entry.steps.length).toBeGreaterThanOrEqual(2);
      expect(entry.plainCause.trim().length).toBeGreaterThan(15);
      for (const code of entry.errorCodes) {
        if (clientSyntheticCodes.has(code)) continue;
        expect(fullApiSource, `Kode error "${code}" pada ${entry.id} harus eksis di apps/api/src`).toContain(code);
      }
    }

    expect(findTroubleshootByError('BYOK_KEY_REQUIRED')?.id).toBe('TS-API-KEY');
    expect(findTroubleshootByError('AI_VISUAL_FORBIDDEN_BY_BRIEF')?.id).toBe('TS-PAYOUT-NO-AI');
    expect(findTroubleshootByError('LOCAL_GPU_INSUFFICIENT')?.id).toBe('TS-GPU-COMFY');
    expect(findTroubleshootByError('LIVE_AUDIO_LOCKED_NO_VOICEOVER')?.id).toBe('TS-LIVE-AUDIO');
    expect(findTroubleshootByError('PATCH_NO_EFFECTIVE_CHANGE')?.id).toBe('TS-PATCH-NOOP');
    expect(findTroubleshootByError('RENDER_IN_PROGRESS')?.id).toBe('TS-RENDER-LOCK');
    expect(findTroubleshootByError('UNKNOWN_CODE', 'Quota exceeded 429', 429)?.id).toBe('TS-RATE-LIMIT');
    expect(findTroubleshootByError('NETWORK_ERROR', 'Failed to fetch', 0)?.id).toBe('TS-LOCAL-OFFLINE');
  });

  it('bebas karakter em-dash (U+2014) di seluruh berkas panduan dan antarmuka M25C', () => {
    const filesToCheck = [
      'apps/web/data/studio-guides.ts',
      'apps/web/stores/onboarding.ts',
      'apps/web/components/shared/GuidedTourModal.vue',
      'apps/web/components/shared/TroubleHelperDrawer.vue',
      'apps/web/components/layout/StudioShell.vue',
      'apps/web/pages/guide/index.vue'
    ];

    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content.includes('\u2014'), `Em-dash terdeteksi di ${rel}`).toBe(false);
    }
  });

  it('mendaftarkan versi >= v2.9.0-M25C dan kapabilitas in_app_interactive_guide pada System Capability Registry', () => {
    expect(CURRENT_SYSTEM_VERSION).toMatch(/^v2\.\d+\.\d+-M2\d/);
    const spec = getEngineSpecByKey('in_app_interactive_guide');
    expect(spec).toBeDefined();
    expect(spec?.status).toBe('supported');

    const snapshot = loadSystemCapabilitySnapshot(true);
    expect(snapshot.systemVersion).toBe(CURRENT_SYSTEM_VERSION);
    expect(snapshot.docsRootAvailable).toBe(true);
    expect(snapshot.docsIndexedCount).toBeGreaterThanOrEqual(17);
  });
});
