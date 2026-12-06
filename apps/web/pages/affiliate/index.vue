<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clapperboard,
  Clock,
  Cpu,
  KeyRound,
  LayoutGrid,
  Package,
  ShieldCheck,
  ShoppingBag,
  Users,
  Video
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import { apiRequest } from '~/composables/useApi';
import { useThemeCopy } from '~/composables/useThemeCopy';
import { useWorkspaceStore } from '~/stores/workspace';

const router = useRouter();
const copy = useThemeCopy();
const workspaceStore = useWorkspaceStore();

const readyStats = ref<{
  activeKeysCount: number;
  ffmpegReady: boolean;
  ffmpegVersion: string;
  checked: boolean;
}>({
  activeKeysCount: 0,
  ffmpegReady: false,
  ffmpegVersion: '',
  checked: false
});

const upcomingPillars = [
  {
    code: 'M26B',
    title: 'Kalender Drag & Drop Gaya Google Calendar (7-Day Sprint)',
    statusLabel: 'Aktif Sekarang',
    icon: CalendarDays,
    description:
      'Sudah aktif di menu Kalender! Geser kartu jadwal video antar tanggal & jam tayang dengan animasi halus, penanda evaluasi H+1 / H+3 / H+7 otomatis, ekspor .ics, serta mode pindah cepat mobile.'
  },
  {
    code: 'M26C',
    title: 'Brankas Produk, Info Parser Anti-Overclaim & Brankas Talent UGC',
    statusLabel: 'Tahap Berikutnya',
    icon: Package,
    description:
      'Simpan foto/video produk & deskripsi untuk TikTok Shop, Shopee, Tokopedia (lengkap penjaga klaim terlarang BPOM/medis), ditambah profil foto/klip wajah & tubuh Anda dengan persetujuan eksplisit.'
  },
  {
    code: 'M26D',
    title: 'Generator Video Afiliasi 3-Tier & Safe-Zone Keranjang Marketplace',
    statusLabel: 'Terjadwal',
    icon: Video,
    description:
      'Tier 1 ($0 CPU lokal dari footage produk + klip UGC asli), Tier 2 ($0 2.5D depth-parallax foto produk & model), dan Tier 3 opsional Avatar AI dengan Hardware & Cost Approval Gate. Dilengkapi Safe-Zone Keranjang Kuning/Oranye/Hijau.'
  },
  {
    code: 'M26E',
    title: 'Hub Audit & Evaluasi Tim Virtual 4 Peran (7 Hari ke Depan)',
    statusLabel: 'Terjadwal',
    icon: Users,
    description:
      'Evaluasi kinerja video afiliasi secara berkala dari 4 peran independen (Analis Data, Creative Director, Conversion Strategist, Compliance Guardian) yang langsung melahirkan keputusan Scale, Iterate, atau Kill.'
  }
];

async function switchBackToClipper() {
  workspaceStore.setWorkspace('clipper');
  await router.push('/campaigns');
}

onMounted(async () => {
  workspaceStore.setWorkspace('affiliate');
  try {
    const [keysRes, doctorRes] = await Promise.all([
      apiRequest<{ items: Array<{ isActive?: boolean }> }>('/api/api-keys', { silent: true }).catch(() => null),
      apiRequest<{ ffmpeg?: { available?: boolean; versionLine?: string } }>('/api/system/doctor', { silent: true }).catch(() => null)
    ]);
    const items = keysRes?.data?.items ?? [];
    readyStats.value = {
      activeKeysCount: items.filter((k) => k.isActive !== false).length,
      ffmpegReady: Boolean(doctorRes?.data?.ffmpeg?.available),
      ffmpegVersion: doctorRes?.data?.ffmpeg?.versionLine ?? '',
      checked: true
    };
  } catch {
    readyStats.value.checked = true;
  }
});
</script>

<template>
  <StudioShell>
    <div class="space-y-6">
      <!-- Header Hub Affiliate -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1.5 max-w-3xl">
          <div class="flex flex-wrap items-center gap-2">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold studio-badge-warn">
              <ShoppingBag class="w-3.5 h-3.5" />
              <span>WORKSPACE AFFILIATE | FONDASI M26A AKTIF</span>
            </span>
            <span class="px-2 py-0.5 rounded font-mono text-[11px] studio-muted" style="border: 1px solid var(--border-color);">
              TikTok Shop | Shopee | Tokopedia
            </span>
          </div>
          <h1 class="studio-heading text-2xl md:text-3xl font-bold">{{ copy.affiliateTitle }}</h1>
          <p class="studio-muted text-sm md:text-base">{{ copy.affiliateSubtitle }}</p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="studio-btn-primary text-xs" @click="switchBackToClipper">
            <Clapperboard class="w-4 h-4" />
            <span>Pindah ke Clipper Rewards</span>
          </button>
          <NuxtLink to="/" class="studio-btn-secondary text-xs">
            <LayoutGrid class="w-4 h-4" />
            <span>Beranda Suite</span>
          </NuxtLink>
        </div>
      </div>

      <!-- Banner Transparansi Jujur (Anti Fake Button) -->
      <section
        class="studio-card p-5 space-y-2"
        style="border-left: 4px solid var(--accent-bg);"
      >
        <div class="flex items-center gap-2 font-bold text-sm">
          <ShieldCheck class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
          <span>Status Jujur Pengembangan: Workspace Terpisah Sudah Siap, Modul Produksi Hadir Bertahap</span>
        </div>
        <p class="text-xs md:text-sm studio-muted leading-relaxed">
          Pada tahap <strong>M26A</strong> ini, pemisahan tampilan workspace Affiliate, login kontekstual, dan jembatan pindah 1-klik ke Clipper sudah aktif. Seluruh perangkat bersama di bawah (Brankas API BYOK, Kalender Publikasi, dan Panduan) sudah bisa digunakan sekarang, sementara modul Brankas Produk, Talent UGC, Generator 3-Tier, dan Tim Audit Virtual akan dibuka bertahap pada <strong>M26B hingga M26E</strong> tanpa tombol kosong.
        </p>
      </section>

      <!-- Perangkat Bersama yang Sudah Aktif Sekarang -->
      <section class="space-y-3">
        <h2 class="studio-heading text-lg font-bold flex items-center gap-2">
          <CheckCircle2 class="w-4 h-4" style="color: var(--accent-bg);" />
          <span>Perangkat Bersama Siap Dipakai Sekarang</span>
        </h2>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <article class="studio-card p-5 flex flex-col justify-between gap-4">
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <KeyRound class="w-5 h-5" style="color: var(--accent-bg);" />
                <span
                  class="px-2 py-0.5 rounded text-[10px] font-bold"
                  :class="readyStats.activeKeysCount > 0 && readyStats.ffmpegReady ? 'studio-badge-ok' : 'studio-badge-warn'"
                >
                  {{
                    !readyStats.checked
                      ? 'Mengecek...'
                      : readyStats.activeKeysCount > 0 && readyStats.ffmpegReady
                        ? `${readyStats.activeKeysCount} Kunci + FFmpeg Siap`
                        : `${readyStats.activeKeysCount} Kunci Aktif`
                  }}
                </span>
              </div>
              <h3 class="font-bold text-sm">Brankas API BYOK &amp; Mesin Lokal</h3>
              <p class="text-xs studio-muted leading-relaxed">
                Kunci Gemini, OpenAI, Claude, dan Groq yang Anda simpan di sini otomatis dipakai bersama oleh Clipper Rewards dan Affiliate Studio.
              </p>
            </div>
            <NuxtLink to="/settings/api-keys" class="studio-btn-secondary text-xs w-full justify-between">
              <span>Buka Brankas API</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </NuxtLink>
          </article>

          <article class="studio-card p-5 flex flex-col justify-between gap-4">
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <CalendarDays class="w-5 h-5" style="color: var(--accent-bg);" />
                <span class="px-2 py-0.5 rounded text-[10px] font-bold studio-badge-ok">Aktif (M26B Drag &amp; Drop)</span>
              </div>
              <h3 class="font-bold text-sm">Kalender Timeline Drag &amp; Drop</h3>
              <p class="text-xs studio-muted leading-relaxed">
                Tampilan Mingguan &amp; Bulanan bergaya Google Calendar dengan Drag &amp; Drop, Guard Deadline, Anti-Bentrok, Undo 5 detik, &amp; ekspor .ics.
              </p>
            </div>
            <NuxtLink to="/calendar?workspace=affiliate" class="studio-btn-secondary text-xs w-full justify-between">
              <span>Buka Kalender Publikasi</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </NuxtLink>
          </article>

          <article class="studio-card p-5 flex flex-col justify-between gap-4">
            <div class="space-y-2">
              <div class="flex items-center justify-between gap-2">
                <BookOpen class="w-5 h-5" style="color: var(--accent-bg);" />
                <span class="px-2 py-0.5 rounded text-[10px] font-bold studio-badge-ok">Siap Pakai</span>
              </div>
              <h3 class="font-bold text-sm">Panduan &amp; Pusat Solusi</h3>
              <p class="text-xs studio-muted leading-relaxed">
                Pantau checklist kesiapan perangkat lokal, pelajari alur kerja studio, dan cari langkah cepat bila muncul kendala teknis.
              </p>
            </div>
            <NuxtLink to="/guide" class="studio-btn-secondary text-xs w-full justify-between">
              <span>Buka Panduan Studio</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </NuxtLink>
          </article>
        </div>
      </section>

      <!-- Arsitektur Produksi Affiliate (M26B - M26E) -->
      <section class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="studio-heading text-lg font-bold flex items-center gap-2">
            <Clock class="w-4 h-4 studio-muted" />
            <span>Tahapan Modul Affiliate yang Akan Hadir (M26B - M26E)</span>
          </h2>
          <span class="inline-flex items-center gap-1.5 text-xs studio-muted font-mono">
            <Cpu class="w-3.5 h-3.5" />
            <span>Desain CPU-First $0 + Cost Gate untuk Avatar</span>
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <article
            v-for="item in upcomingPillars"
            :key="item.code"
            class="studio-card p-5 space-y-2.5"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2">
                <component :is="item.icon" class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                <span class="font-mono text-xs font-bold px-2 py-0.5 rounded" style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);">
                  {{ item.code }}
                </span>
              </div>
              <span
                class="px-2 py-0.5 rounded text-[10px] font-bold"
                :class="item.code === 'M26B' ? 'studio-badge-ok' : item.code === 'M26C' ? 'studio-badge-warn' : 'studio-badge-muted'"
              >
                {{ item.statusLabel }}
              </span>
            </div>
            <h3 class="font-bold text-sm">{{ item.title }}</h3>
            <p class="text-xs studio-muted leading-relaxed">{{ item.description }}</p>
          </article>
        </div>
      </section>
    </div>
  </StudioShell>
</template>
