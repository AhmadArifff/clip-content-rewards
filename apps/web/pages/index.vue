<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { PublicSuiteOverview, StudioWorkspaceId } from '@clip/shared';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clapperboard,
  Clock,
  Cpu,
  KeyRound,
  Layers,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users
} from 'lucide-vue-next';
import { apiRequest } from '~/composables/useApi';
import { useAuthStore } from '~/stores/auth';
import { useThemeStore } from '~/stores/theme';
import { resolveWorkspaceHome, useWorkspaceStore } from '~/stores/workspace';
import BrandLogo from '~/components/shared/BrandLogo.vue';
import ThemeSwitcher from '~/components/shared/ThemeSwitcher.vue';

const router = useRouter();
const auth = useAuthStore();
const themeStore = useThemeStore();
const workspaceStore = useWorkspaceStore();

const FALLBACK_OVERVIEW: PublicSuiteOverview = {
  suiteName: 'Clip & Commerce AI Studio',
  suiteTagline:
    'Dua workspace produksi video lokal ($0 biaya render) yang terpisah rapi namun terhubung 1-klik: Clip Content Rewards untuk campaign CPM dan Affiliate Commerce Studio untuk video produk & UGC marketplace.',
  systemVersion: 'v2.14.0-M26E',
  localExecutionGuarantee:
    '100% Lokal di Perangkat Anda (FFmpeg + SQLite WAL + Brankas BYOK AES-256-GCM)',
  hardwareProfileNote:
    'CPU-First ramah laptop 8 GB RAM; fitur AI Visual/Avatar opsional selalu melalui gerbang persetujuan biaya & hardware.',
  stats: {
    liveCapabilitiesCount: 23,
    docsIndexedCount: 22,
    activeWorkspacesCount: 2,
    inDevWorkspacesCount: 0,
    supportedPlatformsCount: 6
  },
  workspaces: [
    {
      id: 'clipper',
      name: 'Clip Content Rewards',
      shortLabel: 'Clipper Rewards',
      badge: 'LIVE & SIAP PRODUKSI',
      status: 'live',
      tagline:
        'Ubah brief campaign PDF/DOCX dan rekaman mentah (atau lagu sound-only) menjadi batch klip vertikal 9:16 patuh brief, skor viral terukur, serta siap cair payout.',
      moneyPath:
        'Brief Compliance + Hook 3 Detik + Audio QA -> Retensi & Views Tinggi -> Syarat Payout Campaign CPM Cair',
      targetPlatforms: ['TikTok 9:16', 'Instagram Reels', 'YouTube Shorts', 'YouTube 16:9'],
      readyFeatures: [
        'Parser Brief PDF/DOCX + Payout Guard & Kunci Audio Live Asli 100%',
        'AI Auto-Editor Batch 3-10 Variasi (EDL JSON + Safe-Zone + Smart SFX $0)',
        'Semantic Music Video Studio (/music-studio) untuk brief sound-only visual bebas',
        'Retake/Mistake Cutter (Review-Gated) & Audio Mix Loudness QA Meter (BS.1770)',
        'Autopsi Algoritma 4 Pilar, Originality Shield, Brand Kit & Panduan Interaktif (/guide)',
        'Input & Pengingat Tenggat Waktu Campaign (anti-geser timezone WIB)'
      ],
      upcomingFeatures: [
        'M26B: Kalender Drag & Drop gaya Google Calendar lengkap garis batas deadline campaign',
        'M26E: Hub Audit & Evaluasi Tim Virtual 4 Peran (Keputusan Scale / Iterate / Kill)'
      ],
      loginRoute: '/login?workspace=clipper',
      homeRoute: '/campaigns'
    },
    {
      id: 'affiliate',
      name: 'Affiliate Commerce Studio',
      shortLabel: 'Affiliate Studio',
      badge: 'DALAM PENGEMBANGAN (M26)',
      status: 'in_development',
      tagline:
        'Workspace terpisah khusus konten afiliasi TikTok Shop, Shopee Video, dan Tokopedia dengan Brankas Produk, UGC wajah/tubuh pemilik, dan rencana posting 7 hari ke depan.',
      moneyPath:
        'Info Produk Akurat + Safe-Zone Keranjang Kuning + UGC Konsisten -> Klik Keranjang & Order -> Komisi Afiliasi Cair',
      targetPlatforms: ['TikTok Shop', 'Shopee Video', 'Tokopedia Video'],
      readyFeatures: [
        'M26A: Hub Workspace Affiliate terpisah, Login Kontekstual & Jembatan Switcher 1-Klik',
        'Brankas API BYOK bersama (AES-256-GCM) & System Doctor lokal siap pakai',
        'Akses langsung Kalender Publikasi bersama & Pusat Panduan (/guide)'
      ],
      upcomingFeatures: [
        'M26B: Kalender Drag & Drop 7-Day Sprint dengan penanda jadwal evaluasi H+1, H+3, H+7',
        'M26C: Brankas Produk, Info Parser Anti-Overclaim & Brankas Talent UGC (foto/klip/suara berizin)',
        'M26D: Generator Video Afiliasi 3-Tier (CPU $0, 2.5D UGC, hingga Avatar GPU/Cloud dengan Cost Gate) + Safe-Zone Keranjang',
        'M26E: Hub Audit & Evaluasi Tim Virtual 4 Peran lintas 7 hari ke depan (Analis, Kreatif, Konversi, Kepatuhan)'
      ],
      loginRoute: '/login?workspace=affiliate',
      homeRoute: '/affiliate'
    }
  ],
  sharedPillars: [
    {
      id: 'single-local-vault',
      title: 'Satu Akun Lokal & Brankas BYOK Bersama',
      status: 'live',
      description:
        'Login sekali untuk dua sistem. Kunci API Gemini, OpenAI, Claude, dan Groq tetap terenkripsi AES-256-GCM di mesin Anda tanpa input ulang.'
    },
    {
      id: 'google-calendar-timeline',
      title: 'Kalender Timeline Drag & Drop (Clipper & Affiliate)',
      status: 'in_development',
      description:
        'Jadwal upload interaktif bergaya Google Calendar di M26B: lengkap pengingat deadline campaign Clipper, sprint 7 hari Affiliate, dan Undo cepat.'
    },
    {
      id: 'virtual-team-audit',
      title: 'Hub Audit & Evaluasi Tim Virtual 4 Peran',
      status: 'planned',
      description:
        'Evaluasi terstruktur H+1, H+3, H+7 hingga minggu berikutnya dari 4 sudut pandang independen untuk menghasilkan aksi Scale, Iterate, atau Kill.'
    },
    {
      id: 'guided-troubleshooter',
      title: 'Panduan Interaktif & Laci Solusi (/guide)',
      status: 'live',
      description:
        'Checklist kesiapan studio live, tur langkah demi langkah per menu, dan pencocokan solusi otomatis berbasis kode kendala aktual.'
    }
  ],
  roadmap: [
    {
      code: 'M26A',
      title: 'Company Profile, Login Kontekstual, Switcher 1-Klik & Tenggat Campaign',
      status: 'live',
      statusLabel: 'Aktif Sekarang',
      workspaceScope: 'shared',
      summary:
        'Beranda Suite (/), endpoint overview publik zero-PII, pemilihan workspace sejak login, switcher 1-klik di 3 tema, hub Affiliate jujur, dan tenggat waktu campaign.'
    },
    {
      code: 'M26B',
      title: 'Kalender Timeline Interaktif Drag & Drop Gaya Google Calendar',
      status: 'in_development',
      statusLabel: 'Tahap Berikutnya',
      workspaceScope: 'shared',
      summary:
        'Tampilan bulanan & mingguan drag-and-drop dengan animasi halus, penjaga deadline campaign Clipper, penanda evaluasi H+1/H+3/H+7, dan tombol pindah cepat mobile.'
    },
    {
      code: 'M26C',
      title: 'Brankas Produk Affiliate, Info Parser Anti-Overclaim & Talent UGC',
      status: 'planned',
      statusLabel: 'Terjadwal',
      workspaceScope: 'affiliate',
      summary:
        'Unggah foto/video produk + deskripsi untuk TikTok Shop, Shopee, Tokopedia, serta profil foto/klip wajah & tubuh user berizin eksplisit.'
    },
    {
      code: 'M26D',
      title: 'Generator Video Afiliasi 3-Tier & Safe-Zone Keranjang Marketplace',
      status: 'planned',
      statusLabel: 'Terjadwal',
      workspaceScope: 'affiliate',
      summary:
        'Render lokal $0 (Tier 1 & 2.5D Tier 2) dan opsi Avatar Tier 3 ber-Cost Gate, lengkap Safe-Zone Keranjang Kuning/Oranye/Hijau dan auto-isi sprint 7 hari.'
    },
    {
      code: 'M26E',
      title: 'Hub Audit & Evaluasi Tim Virtual 4 Peran (Clipper + Affiliate)',
      status: 'planned',
      statusLabel: 'Terjadwal',
      workspaceScope: 'shared',
      summary:
        'Meja evaluasi kinerja 7 hari ke depan dengan 4 peran independen (Analis, Kreatif, Strategis/Konversi, Kepatuhan) yang langsung memasok rencana sprint berikutnya.'
    }
  ],
  generatedAt: ''
};

const overview = ref<PublicSuiteOverview>(FALLBACK_OVERVIEW);

const statusBadgeClass = (status: 'live' | 'in_development' | 'planned') => {
  if (status === 'live') return 'studio-badge-ok';
  if (status === 'in_development') return 'studio-badge-warn';
  return 'studio-badge-muted';
};

const scopeLabel = (scope: 'shared' | 'clipper' | 'affiliate') => {
  if (scope === 'affiliate') return 'Affiliate';
  if (scope === 'clipper') return 'Clipper';
  return 'Clipper + Affiliate';
};

const activeHomeLink = computed(() => resolveWorkspaceHome(workspaceStore.current));

async function handleEnterWorkspace(workspaceId: StudioWorkspaceId) {
  workspaceStore.setWorkspace(workspaceId);
  if (auth.isAuthenticated) {
    await router.push(resolveWorkspaceHome(workspaceId));
    return;
  }
  await router.push(`/login?workspace=${workspaceId}`);
}

onMounted(async () => {
  workspaceStore.hydrate();
  try {
    const res = await apiRequest<PublicSuiteOverview>('/api/system/public-overview', {
      silent: true
    });
    if (res?.data) {
      overview.value = res.data;
    }
  } catch {
    // Tetap tampilkan ringkasan bawaan tanpa memunculkan error toast di halaman profil publik
  }
});
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <!-- Top Header Company Profile -->
    <header
      class="sticky top-0 z-30"
      style="background: var(--bg-surface); border-bottom: 1px solid var(--border-color);"
    >
      <div class="max-w-6xl mx-auto px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <BrandLogo size="md" />
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="studio-heading font-bold text-base leading-tight truncate">
                {{ overview.suiteName }}
              </span>
              <span class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold studio-badge-ok">
                {{ overview.systemVersion }}
              </span>
            </div>
            <p class="text-[11px] studio-muted font-mono truncate">
              Local AI Video Suite | Clipper + Affiliate
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 flex-wrap">
          <ThemeSwitcher />
          <NuxtLink
            v-if="auth.isAuthenticated"
            :to="activeHomeLink"
            class="studio-btn-primary text-xs !min-h-[38px] !px-3.5"
          >
            <span>Buka Workspace ({{ workspaceStore.current === 'affiliate' ? 'Affiliate' : 'Clipper' }})</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </NuxtLink>
          <NuxtLink
            v-else
            to="/login?workspace=clipper"
            class="studio-btn-primary text-xs !min-h-[38px] !px-3.5"
          >
            <span>Masuk Studio</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </NuxtLink>
        </div>
      </div>
    </header>

    <main class="flex-1 max-w-6xl w-full mx-auto px-4 md:px-6 py-8 md:py-10 space-y-10">
      <!-- Hero Company Profile -->
      <section class="space-y-6">
        <div class="space-y-3 max-w-4xl">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono font-bold uppercase tracking-wider"
              style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
            >
              <Cpu class="w-3.5 h-3.5" />
              <span>{{ overview.localExecutionGuarantee }}</span>
            </span>
            <span
              v-if="auth.isAuthenticated && auth.user"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold studio-badge-ok"
            >
              <ShieldCheck class="w-3.5 h-3.5" />
              <span>Masuk sebagai {{ auth.user.name }}</span>
            </span>
          </div>

          <h1 class="studio-heading text-3xl md:text-5xl font-bold leading-tight tracking-tight">
            Dua Workspace Video AI Lokal dalam Satu Suite Terpadu
          </h1>
          <p class="studio-muted text-base md:text-lg leading-relaxed">
            {{ overview.suiteTagline }}
          </p>
        </div>

        <!-- Fakta Kapabilitas Nyata (Zero Fake Metrics) -->
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div
            class="p-4 space-y-1"
            :class="themeStore.current === 'daylight-editorial' ? 'studio-card-editorial' : 'studio-card'"
          >
            <p class="text-[11px] font-mono uppercase studio-muted">Kapabilitas Engine Aktif</p>
            <p class="studio-heading text-2xl font-bold">{{ overview.stats.liveCapabilitiesCount }} Modul</p>
            <p class="text-xs studio-muted">Terverifikasi pada Registry Lokal</p>
          </div>
          <div
            class="p-4 space-y-1"
            :class="themeStore.current === 'daylight-editorial' ? 'studio-card-editorial' : 'studio-card'"
          >
            <p class="text-[11px] font-mono uppercase studio-muted">Pemisahan Sistem</p>
            <p class="studio-heading text-2xl font-bold">2 Workspace</p>
            <p class="text-xs studio-muted">1 Live + 1 Dalam Pengembangan</p>
          </div>
          <div
            class="p-4 space-y-1"
            :class="themeStore.current === 'daylight-editorial' ? 'studio-card-editorial' : 'studio-card'"
          >
            <p class="text-[11px] font-mono uppercase studio-muted">Cakupan Platform</p>
            <p class="studio-heading text-2xl font-bold">{{ overview.stats.supportedPlatformsCount }} Kanal</p>
            <p class="text-xs studio-muted">TikTok, Reels, YT, Shopee, Tokopedia</p>
          </div>
          <div
            class="p-4 space-y-1"
            :class="themeStore.current === 'daylight-editorial' ? 'studio-card-editorial' : 'studio-card'"
          >
            <p class="text-[11px] font-mono uppercase studio-muted">Biaya Server Render</p>
            <p class="studio-heading text-2xl font-bold">$0 Lokal</p>
            <p class="text-xs studio-muted">FFmpeg 8.1.2 + Kunci AI BYOK Anda</p>
          </div>
        </div>
      </section>

      <!-- Dual-Workspace Launcher Cards -->
      <section class="space-y-4" aria-labelledby="workspace-chooser-heading">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="workspace-chooser-heading" class="studio-heading text-2xl font-bold">
              Pilih Workspace yang Ingin Anda Jalankan
            </h2>
            <p class="text-sm studio-muted">
              Kedua sistem dipisah tampilannya agar fokus kerja tidak tercampur, namun cukup 1 akun lokal &amp; 1-klik untuk berpindah kapan saja.
            </p>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <article
            v-for="ws in overview.workspaces"
            :key="ws.id"
            class="studio-card p-6 flex flex-col justify-between gap-5"
          >
            <div class="space-y-4">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span
                    class="w-10 h-10 rounded-lg inline-flex items-center justify-center shrink-0"
                    style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                  >
                    <Clapperboard v-if="ws.id === 'clipper'" class="w-5 h-5" />
                    <ShoppingBag v-else class="w-5 h-5" />
                  </span>
                  <div>
                    <h3 class="studio-heading text-xl font-bold leading-tight">{{ ws.name }}</h3>
                    <p class="text-xs studio-muted font-mono">{{ ws.shortLabel }}</p>
                  </div>
                </div>
                <span
                  class="px-2.5 py-1 rounded text-[11px] font-bold uppercase tracking-wide whitespace-nowrap"
                  :class="statusBadgeClass(ws.status)"
                >
                  {{ ws.badge }}
                </span>
              </div>

              <p class="text-sm studio-muted leading-relaxed">
                {{ ws.tagline }}
              </p>

              <!-- Jalur Nilai Komersial -->
              <div
                class="p-3 rounded text-xs space-y-1"
                style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
              >
                <p class="font-bold uppercase tracking-wider text-[10px] studio-muted">
                  Alur Nilai &amp; Hasil Akhir
                </p>
                <p class="font-medium leading-relaxed">{{ ws.moneyPath }}</p>
              </div>

              <!-- Platform Targets -->
              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="plat in ws.targetPlatforms"
                  :key="plat"
                  class="px-2 py-0.5 rounded font-mono text-[11px]"
                  style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                >
                  {{ plat }}
                </span>
              </div>

              <!-- Fitur Sudah Aktif -->
              <div class="space-y-2">
                <p class="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
                  <span>{{ ws.id === 'clipper' ? 'Fitur Sudah Live & Siap Pakai' : 'Fondasi Aktif Sekarang (M26A)' }}</span>
                </p>
                <ul class="space-y-1.5 text-xs studio-muted">
                  <li v-for="(feat, i) in ws.readyFeatures" :key="i" class="flex items-start gap-2">
                    <span class="mt-1 w-1.5 h-1.5 rounded-full shrink-0" style="background: var(--accent-bg);" />
                    <span>{{ feat }}</span>
                  </li>
                </ul>
              </div>

              <!-- Fitur Akan Ditambahkan -->
              <div class="space-y-2 pt-2" style="border-top: 1px solid var(--border-color);">
                <p class="text-xs font-bold uppercase tracking-wider studio-muted flex items-center gap-1.5">
                  <Clock class="w-3.5 h-3.5" />
                  <span>Peningkatan Bertahap (Roadmap M26)</span>
                </p>
                <ul class="space-y-1.5 text-xs studio-muted">
                  <li v-for="(up, i) in ws.upcomingFeatures" :key="i" class="flex items-start gap-2">
                    <span class="mt-1 w-1.5 h-1.5 rounded-full shrink-0 opacity-60" style="background: var(--text-muted);" />
                    <span>{{ up }}</span>
                  </li>
                </ul>
              </div>
            </div>

            <div class="pt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                class="w-full"
                :class="ws.id === 'clipper' ? 'studio-btn-primary' : 'studio-btn-secondary'"
                @click="handleEnterWorkspace(ws.id)"
              >
                <span>
                  {{
                    auth.isAuthenticated
                      ? ws.id === 'clipper'
                        ? 'Buka Workspace Clip Content Rewards'
                        : 'Buka Hub Affiliate Studio'
                      : ws.id === 'clipper'
                        ? 'Masuk ke Clip Content Rewards'
                        : 'Masuk ke Affiliate Studio'
                  }}
                </span>
                <ArrowRight class="w-4 h-4" />
              </button>
            </div>
          </article>
        </div>
      </section>

      <!-- Fondasi Bersama (Shared Core Infrastructure) -->
      <section class="space-y-4">
        <div>
          <h2 class="studio-heading text-2xl font-bold">Fondasi Bersama Lintas Kedua Sistem</h2>
          <p class="text-sm studio-muted">
            Satu kali konfigurasi keamanan dan mesin lokal melayani Clipper Content Rewards maupun Affiliate Commerce Studio.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div
            v-for="pillar in overview.sharedPillars"
            :key="pillar.id"
            class="studio-card p-5 space-y-2"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2">
                <KeyRound v-if="pillar.id === 'single-local-vault'" class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                <CalendarDays v-else-if="pillar.id === 'google-calendar-timeline'" class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                <Users v-else-if="pillar.id === 'virtual-team-audit'" class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                <Sparkles v-else class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                <h3 class="font-bold text-sm">{{ pillar.title }}</h3>
              </div>
              <span
                class="px-2 py-0.5 rounded text-[10px] font-bold uppercase whitespace-nowrap"
                :class="statusBadgeClass(pillar.status)"
              >
                {{ pillar.status === 'live' ? 'Aktif' : pillar.status === 'in_development' ? 'Tahap M26B' : 'Tahap M26E' }}
              </span>
            </div>
            <p class="text-xs studio-muted leading-relaxed">{{ pillar.description }}</p>
          </div>
        </div>
      </section>

      <!-- Peta Pengembangan Transparan M26A - M26E -->
      <section class="space-y-4">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 class="studio-heading text-2xl font-bold flex items-center gap-2">
              <Layers class="w-5 h-5" style="color: var(--accent-bg);" />
              <span>Peta Pengembangan Transparan (M26A - M26E)</span>
            </h2>
            <p class="text-sm studio-muted">
              Setiap pilar dibangun, diuji, dan diaudit satu per satu agar stabil di perangkat lokal tanpa fitur palsu.
            </p>
          </div>
        </div>

        <div class="space-y-3">
          <div
            v-for="item in overview.roadmap"
            :key="item.code"
            class="studio-card p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3"
          >
            <div class="space-y-1 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-xs font-bold px-2 py-0.5 rounded" style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);">
                  {{ item.code }}
                </span>
                <h3 class="font-bold text-sm md:text-base">{{ item.title }}</h3>
              </div>
              <p class="text-xs studio-muted leading-relaxed">{{ item.summary }}</p>
            </div>
            <div class="flex items-center gap-2 shrink-0 flex-wrap">
              <span class="px-2 py-0.5 rounded text-[11px] font-mono studio-muted" style="border: 1px solid var(--border-color);">
                {{ scopeLabel(item.workspaceScope) }}
              </span>
              <span
                class="px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap"
                :class="statusBadgeClass(item.status)"
              >
                {{ item.statusLabel }}
              </span>
            </div>
          </div>
        </div>
      </section>
    </main>

    <footer
      class="mt-8 py-5 px-4 md:px-6 text-xs studio-muted"
      style="border-top: 1px solid var(--border-color); background: var(--bg-surface);"
    >
      <div class="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <span>{{ overview.hardwareProfileNote }}</span>
        <span class="font-mono">{{ overview.systemVersion }} | 3 Tema Studio Tersedia</span>
      </div>
    </footer>
  </div>
</template>
