<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import type { StudioWorkspaceId } from '@clip/shared';
import {
  ArrowLeft,
  ArrowRight,
  Clapperboard,
  Eye,
  EyeOff,
  ShoppingBag,
  ShieldCheck
} from 'lucide-vue-next';
import { useAuthStore } from '~/stores/auth';
import { useThemeStore } from '~/stores/theme';
import {
  parseWorkspaceId,
  resolveWorkspaceHome,
  useWorkspaceStore
} from '~/stores/workspace';
import { useThemeCopy } from '~/composables/useThemeCopy';
import BrandLogo from '~/components/shared/BrandLogo.vue';
import ThemeSwitcher from '~/components/shared/ThemeSwitcher.vue';

const REMEMBER_EMAIL_KEY = 'clip_studio_remembered_email';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const themeStore = useThemeStore();
const workspaceStore = useWorkspaceStore();
const copy = useThemeCopy();

const selectedWorkspace = ref<StudioWorkspaceId>('clipper');
const name = ref('');
const email = ref('');
const password = ref('');
const rememberMe = ref(true);
const showPassword = ref(false);
const submitting = ref(false);
const errorMsg = ref('');

const workspaceMeta = computed(() => {
  if (selectedWorkspace.value === 'affiliate') {
    return {
      badge: 'AFFILIATE COMMERCE STUDIO (M26 IN DEV)',
      badgeClass: 'studio-badge-warn',
      headline: auth.needsSetup
        ? 'Buat Akun Lokal untuk Affiliate & Clipper Suite'
        : 'Masuk ke Affiliate Commerce Studio',
      subheadline: auth.needsSetup
        ? 'Satu akun lokal melindungi Brankas Produk, Talent UGC, dan Brankas API BYOK untuk kedua sistem.'
        : 'Masuk dengan akun lokal yang sama untuk membuka Hub Affiliate (TikTok Shop, Shopee, Tokopedia) dan berpindah ke Clipper kapan saja.',
      protectedTitle: 'Yang Disiapkan untuk Workspace Affiliate & Suite:',
      bullets: [
        'Satu login + Brankas API BYOK (AES-256-GCM) bersama dengan Clip Content Rewards.',
        'Hub Affiliate terpisah tanpa bercampur dengan antrean campaign clipper.',
        'Jembatan 1-klik ke Clipper Rewards, Kalender Upload, dan Panduan Studio.'
      ],
      submitLabel: auth.needsSetup ? 'Aktifkan Studio & Buka Affiliate' : 'Masuk ke Affiliate Studio'
    };
  }

  return {
    badge: `${copy.value.shortTag} | CLIP CONTENT REWARDS (LIVE)`,
    badgeClass: 'studio-badge-ok',
    headline: auth.needsSetup ? copy.value.setupHeadline : copy.value.loginHeadline,
    subheadline: auth.needsSetup ? copy.value.setupSubheadline : copy.value.loginSubheadline,
    protectedTitle: 'Yang Dilindungi Sesi Lokal Ini:',
    bullets: [
      'Brankas API Key BYOK terenkripsi AES-256-GCM di perangkat Anda.',
      'Dokumen brief campaign, tenggat waktu, transkrip video, dan riwayat variasi klip.',
      'Preset audio lapangan, Semantic Music Studio, dan jembatan 1-klik ke Affiliate Studio.'
    ],
    submitLabel: auth.needsSetup ? 'Aktifkan Studio & Buka Clipper' : 'Masuk ke Clipper Rewards'
  };
});

function selectTargetWorkspace(target: StudioWorkspaceId) {
  selectedWorkspace.value = target;
  workspaceStore.setWorkspace(target);
}

watch(
  () => route.query.workspace,
  (val) => {
    const parsed = parseWorkspaceId(val);
    if (parsed) {
      selectedWorkspace.value = parsed;
      workspaceStore.setWorkspace(parsed);
    }
  },
  { immediate: true }
);

onMounted(() => {
  workspaceStore.hydrate();
  const fromQuery = parseWorkspaceId(route.query.workspace);
  selectedWorkspace.value = fromQuery ?? workspaceStore.current;
  workspaceStore.setWorkspace(selectedWorkspace.value);

  if (auth.isAuthenticated) {
    void router.replace(resolveWorkspaceHome(selectedWorkspace.value));
    return;
  }

  if (typeof window !== 'undefined') {
    const savedEmail = window.localStorage.getItem(REMEMBER_EMAIL_KEY);
    if (savedEmail) {
      email.value = savedEmail;
      rememberMe.value = true;
    }
  }
});

async function handleSubmit() {
  errorMsg.value = '';
  submitting.value = true;
  try {
    if (auth.needsSetup) {
      await auth.setupAdmin({
        name: name.value,
        email: email.value,
        password: password.value,
        rememberMe: rememberMe.value
      });
    } else {
      await auth.login({
        email: email.value,
        password: password.value,
        rememberMe: rememberMe.value
      });
    }

    if (typeof window !== 'undefined') {
      if (rememberMe.value) {
        window.localStorage.setItem(REMEMBER_EMAIL_KEY, email.value.trim().toLowerCase());
      } else {
        window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
    }

    workspaceStore.setWorkspace(selectedWorkspace.value);
    await router.push(resolveWorkspaceHome(selectedWorkspace.value));
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal masuk ke studio.';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="min-h-screen flex flex-col justify-between p-4 md:p-8">
    <header class="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3 flex-wrap">
        <NuxtLink to="/" class="flex items-center gap-2.5 hover:opacity-90">
          <BrandLogo size="md" />
          <div>
            <span class="studio-heading font-bold text-base block leading-tight">Clip &amp; Commerce AI Studio</span>
            <span class="text-[11px] studio-muted font-mono">Dual-Workspace Local Suite</span>
          </div>
        </NuxtLink>
        <NuxtLink to="/" class="studio-btn-secondary text-xs !min-h-[36px] !px-3">
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>Beranda Suite</span>
        </NuxtLink>
      </div>
      <ThemeSwitcher />
    </header>

    <main class="max-w-5xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
      <!-- Kolom Kiri: Konteks Sistem Terpilih & Value Proposition -->
      <section class="lg:col-span-6 space-y-4">
        <span
          class="inline-block px-2.5 py-1 text-xs font-bold uppercase tracking-wider rounded"
          :class="workspaceMeta.badgeClass"
        >
          {{ workspaceMeta.badge }}
        </span>
        <h1 class="studio-heading text-3xl md:text-4xl font-bold leading-tight">
          {{ workspaceMeta.headline }}
        </h1>
        <p class="studio-muted text-base leading-relaxed">
          {{ workspaceMeta.subheadline }}
        </p>

        <div
          class="p-4 text-sm space-y-2"
          :class="themeStore.current === 'daylight-editorial' ? 'studio-card-editorial pt-4' : 'studio-card'"
        >
          <p class="font-semibold flex items-center gap-2">
            <ShieldCheck class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
            <span>{{ workspaceMeta.protectedTitle }}</span>
          </p>
          <ul class="space-y-1 studio-muted list-disc pl-5">
            <li v-for="(item, idx) in workspaceMeta.bullets" :key="idx">{{ item }}</li>
          </ul>
        </div>
      </section>

      <!-- Kolom Kanan: Formulir Auth + Pemilih Target Sistem -->
      <section class="lg:col-span-6">
        <form class="studio-card p-6 md:p-7 space-y-4" @submit.prevent="handleSubmit">
          <div>
            <h2 class="studio-heading text-xl font-bold">
              {{ auth.needsSetup ? 'Buat Akun Pemilik Studio' : 'Masuk Studio Lokal' }}
            </h2>
            <p class="text-xs studio-muted mt-1">
              {{ auth.needsSetup ? 'Hanya dilakukan sekali pada pemasangan pertama.' : 'Satu akun lokal untuk mengakses Clipper Rewards dan Affiliate Studio.' }}
            </p>
          </div>

          <!-- Pemilih Sistem Tujuan -->
          <div class="space-y-1.5">
            <span class="block text-xs font-semibold studio-muted">Pilih Sistem Tujuan Setelah Masuk:</span>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-label="Pilih workspace tujuan">
              <button
                type="button"
                class="flex items-center justify-between gap-2 px-3 py-2.5 rounded text-left text-xs font-semibold transition-all min-h-[44px]"
                :style="
                  selectedWorkspace === 'clipper'
                    ? {
                        backgroundColor: 'var(--accent-soft-bg)',
                        color: 'var(--accent-soft-fg)',
                        border: '2px solid var(--accent-bg)'
                      }
                    : {
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-muted)',
                        border: '1px solid var(--border-color)'
                      }
                "
                :aria-pressed="selectedWorkspace === 'clipper'"
                @click="selectTargetWorkspace('clipper')"
              >
                <span class="flex items-center gap-2 min-w-0">
                  <Clapperboard class="w-4 h-4 shrink-0" />
                  <span class="truncate">Clipper Rewards</span>
                </span>
                <span class="px-1.5 py-0.5 rounded text-[10px] font-mono studio-badge-ok shrink-0">LIVE</span>
              </button>

              <button
                type="button"
                class="flex items-center justify-between gap-2 px-3 py-2.5 rounded text-left text-xs font-semibold transition-all min-h-[44px]"
                :style="
                  selectedWorkspace === 'affiliate'
                    ? {
                        backgroundColor: 'var(--accent-soft-bg)',
                        color: 'var(--accent-soft-fg)',
                        border: '2px solid var(--accent-bg)'
                      }
                    : {
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-muted)',
                        border: '1px solid var(--border-color)'
                      }
                "
                :aria-pressed="selectedWorkspace === 'affiliate'"
                @click="selectTargetWorkspace('affiliate')"
              >
                <span class="flex items-center gap-2 min-w-0">
                  <ShoppingBag class="w-4 h-4 shrink-0" />
                  <span class="truncate">Affiliate Studio</span>
                </span>
                <span class="px-1.5 py-0.5 rounded text-[10px] font-mono studio-badge-warn shrink-0">DEV</span>
              </button>
            </div>
          </div>

          <div
            v-if="errorMsg"
            class="p-3 rounded text-sm font-medium studio-badge-err"
            role="alert"
          >
            {{ errorMsg }}
          </div>

          <div v-if="auth.needsSetup" class="space-y-1.5">
            <label for="setup-name" class="block text-sm font-semibold">Nama Pemilik</label>
            <input
              id="setup-name"
              v-model="name"
              type="text"
              required
              minlength="2"
              placeholder="Contoh: Ahmad Arif"
              class="studio-input"
            />
          </div>

          <div class="space-y-1.5">
            <label for="auth-email" class="block text-sm font-semibold">Email</label>
            <input
              id="auth-email"
              v-model="email"
              type="email"
              required
              autocomplete="username"
              placeholder="nama@studio.local"
              class="studio-input"
            />
          </div>

          <div class="space-y-1.5">
            <label for="auth-password" class="block text-sm font-semibold">Kata Sandi</label>
            <div class="relative">
              <input
                id="auth-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                required
                :autocomplete="auth.needsSetup ? 'new-password' : 'current-password'"
                :minlength="auth.needsSetup ? 8 : 1"
                placeholder="Minimal 8 karakter"
                class="studio-input pr-10"
              />
              <button
                type="button"
                class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded studio-muted hover:opacity-80"
                :aria-label="showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <label class="flex items-center gap-2 text-xs cursor-pointer select-none">
            <input
              id="auth-remember-me"
              v-model="rememberMe"
              type="checkbox"
              class="w-4 h-4 rounded"
            />
            <span>Ingat saya selama 30 hari (tetap masuk &amp; simpan email terakhir di browser ini)</span>
          </label>

          <button type="submit" class="studio-btn-primary w-full" :disabled="submitting">
            <span>{{ submitting ? 'Memproses...' : workspaceMeta.submitLabel }}</span>
            <ArrowRight class="w-4 h-4" />
          </button>
        </form>
      </section>
    </main>

    <footer class="max-w-5xl w-full mx-auto text-xs studio-muted flex flex-wrap justify-between gap-2">
      <span>Berjalan lokal tanpa biaya server cloud. Anda tetap bisa berpindah sistem kapan saja dari header studio.</span>
      <span>Coba ganti tema di pojok kanan atas untuk merasakan 3 gaya studio berbeda.</span>
    </footer>
  </div>
</template>
