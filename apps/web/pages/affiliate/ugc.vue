<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type {
  UgcLightingPreset,
  UgcPersonaStyle,
  UgcPoseFramingPreset,
  UgcReferenceClip,
  UgcVoiceProvider
} from '@clip/shared';
import {
  ArrowLeft,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Mic,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import { apiRequest } from '~/composables/useApi';
import { useWorkspaceStore } from '~/stores/workspace';

interface UgcClipItem extends UgcReferenceClip {
  previewUrl: string;
}

interface UgcTalentItem {
  id: string;
  name: string;
  personaStyle: UgcPersonaStyle;
  poseFramingPreset: UgcPoseFramingPreset;
  lightingPreset: UgcLightingPreset;
  faceImage: { filename: string; previewUrl: string } | null;
  bodyImage: { filename: string; previewUrl: string } | null;
  voiceSample: { filename: string; previewUrl: string } | null;
  referenceClips: UgcClipItem[];
  voiceProvider: UgcVoiceProvider;
  consentConfirmed: boolean;
  consentNote: string;
  tierReadiness: {
    tier1RealUgcReady: boolean;
    tier2Photo25dReady: boolean;
    tier3CloudAvatarReady: boolean;
    summaryNote: string;
  };
}

const workspaceStore = useWorkspaceStore();

const PERSONA_LABELS: Record<UgcPersonaStyle, string> = {
  friendly_reviewer: 'Friendly Reviewer (Santai & Jujur)',
  expert_demo: 'Expert Demo (Informatif & Detail)',
  energetic_host: 'Energetic Host (Cepat & Promo)',
  soft_aesthetic: 'Soft Aesthetic (Tenang & Rapi)'
};

const POSE_FRAMING_LABELS: Record<UgcPoseFramingPreset, string> = {
  close_up_face_product: 'Close-Up Wajah + Produk',
  half_body_demo: 'Half-Body Demo (Setengah Badan)',
  full_body_tryon: 'Full-Body Try-On (Outfit Penuh)',
  hands_only_unboxing: 'Hands-Only Unboxing (Tangan + Produk)'
};

const LIGHTING_LABELS: Record<UgcLightingPreset, string> = {
  natural_window: 'Cahaya Jendela Alami',
  studio_softbox: 'Studio Softbox Rata',
  warm_home: 'Ruang Rumah Hangat',
  crisp_daylight: 'Terang Siang Cerah'
};

const VOICE_LABELS: Record<UgcVoiceProvider, string> = {
  original_audio: 'Suara Asli Rekaman Video User ($0)',
  windows_sapi_free: 'Narasi Windows Offline ($0)',
  audio8_tts: 'Audio8 TTS Server Lokal/LAN ($0)',
  openai_tts: 'BYOK OpenAI TTS (Opsional)'
};

const talents = ref<UgcTalentItem[]>([]);
const selectedId = ref('');
const loading = ref(false);
const showCreateForm = ref(false);
const submitting = ref(false);
const uploadingSlot = ref<string>('');
const notice = ref<{ type: 'ok' | 'err'; text: string } | null>(null);

// Form Buat Profil
const newName = ref('');
const newPersona = ref<UgcPersonaStyle>('friendly_reviewer');
const newFraming = ref<UgcPoseFramingPreset>('half_body_demo');
const newLighting = ref<UgcLightingPreset>('natural_window');
const newVoice = ref<UgcVoiceProvider>('original_audio');
const newConsent = ref(false);
const newConsentNote = ref('');
const clipUploadLabel = ref('Klip Reaksi Pegang Produk');

const selectedTalent = computed(
  () => talents.value.find((t) => t.id === selectedId.value) ?? talents.value[0] ?? null
);

async function fetchTalents() {
  loading.value = true;
  try {
    const res = await apiRequest<UgcTalentItem[]>('/api/affiliate/ugc-talents');
    talents.value = res.data ?? [];
    if (talents.value.length > 0) {
      const exists = talents.value.find((t) => t.id === selectedId.value);
      selectedId.value = (exists ?? talents.value[0]).id;
    } else {
      selectedId.value = '';
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat profil Talent UGC.' };
  } finally {
    loading.value = false;
  }
}

async function handleCreateTalent() {
  if (!newConsent.value) {
    notice.value = {
      type: 'err',
      text: 'Centang konfirmasi kepemilikan atau izin resmi wajah/tubuh terlebih dahulu.'
    };
    return;
  }
  submitting.value = true;
  notice.value = null;
  try {
    const res = await apiRequest<UgcTalentItem>('/api/affiliate/ugc-talents', {
      method: 'POST',
      body: JSON.stringify({
        name: newName.value,
        personaStyle: newPersona.value,
        poseFramingPreset: newFraming.value,
        lightingPreset: newLighting.value,
        voiceProvider: newVoice.value,
        consentConfirmed: newConsent.value,
        consentNote: newConsentNote.value
      })
    });
    newName.value = '';
    newConsent.value = false;
    newConsentNote.value = '';
    showCreateForm.value = false;
    if (res.data?.id) selectedId.value = res.data.id;
    notice.value = { type: 'ok', text: 'Profil Talent UGC berhasil dibuat! Silakan unggah foto wajah, tubuh, atau klip video Anda.' };
    await fetchTalents();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal membuat profil Talent UGC.' };
  } finally {
    submitting.value = false;
  }
}

async function handleUploadUgcSlot(
  ev: Event,
  slot: 'face_image' | 'body_image' | 'reference_clip' | 'voice_sample'
) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !selectedTalent.value) return;

  uploadingSlot.value = slot;
  notice.value = null;
  try {
    const form = new FormData();
    form.append('file', file);
    form.append('slot', slot);
    if (slot === 'reference_clip' && clipUploadLabel.value.trim()) {
      form.append('label', clipUploadLabel.value.trim());
    }
    const res = await fetch(`/api/affiliate/ugc-talents/${selectedTalent.value.id}/assets`, {
      method: 'POST',
      credentials: 'include',
      body: form
    });
    const payload = await res.json();
    if (!res.ok || !payload.success) {
      throw new Error(payload.error?.message || 'Gagal mengunggah aset UGC.');
    }
    notice.value = { type: 'ok', text: `Berkas "${file.name}" tersimpan aman secara lokal di Brankas UGC.` };
    await fetchTalents();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal mengunggah aset UGC.' };
  } finally {
    uploadingSlot.value = '';
    input.value = '';
  }
}

async function handleRemoveAsset(slot: 'face_image' | 'body_image' | 'reference_clip' | 'voice_sample', clipId?: string) {
  if (!selectedTalent.value) return;
  notice.value = null;
  try {
    const qs = clipId ? `?clipId=${encodeURIComponent(clipId)}` : '';
    await apiRequest(`/api/affiliate/ugc-talents/${selectedTalent.value.id}/assets/${slot}${qs}`, {
      method: 'DELETE'
    });
    notice.value = { type: 'ok', text: 'Aset UGC dan berkas fisiknya berhasil dihapus.' };
    await fetchTalents();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus aset UGC.' };
  }
}

async function handleDeleteTalent(id: string) {
  notice.value = null;
  try {
    await apiRequest(`/api/affiliate/ugc-talents/${id}`, { method: 'DELETE' });
    notice.value = { type: 'ok', text: 'Profil Talent UGC dan seluruh berkas fisiknya berhasil dihapus.' };
    if (selectedId.value === id) selectedId.value = '';
    await fetchTalents();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus profil Talent UGC.' };
  }
}

onMounted(async () => {
  workspaceStore.setWorkspace('affiliate');
  await fetchTalents();
});
</script>

<template>
  <StudioShell>
    <div class="space-y-6 min-w-0">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1 max-w-3xl">
          <NuxtLink to="/affiliate" class="inline-flex items-center gap-1.5 text-xs font-semibold studio-muted hover:underline">
            <ArrowLeft class="w-3.5 h-3.5" />
            <span>Kembali ke Brankas Produk</span>
          </NuxtLink>
          <h1 class="studio-heading text-2xl md:text-3xl font-bold flex items-center gap-2">
            <UserCheck class="w-6 h-6 shrink-0" style="color: var(--accent-bg);" />
            <span>Brankas Talent UGC (Wajah, Tubuh, Klip &amp; Suara User)</span>
          </h1>
          <p class="studio-muted text-sm">
            Unggah foto wajah, foto tubuh, klip talking-head/reaksi, dan sampel suara Anda untuk dipakai ulang pada video afiliasi 3-Tier di M26D.
          </p>
        </div>

        <button
          type="button"
          data-tour="ugc-create-btn"
          class="studio-btn-primary text-xs"
          @click="showCreateForm = !showCreateForm"
        >
          <Plus class="w-4 h-4" />
          <span>{{ showCreateForm ? 'Tutup Form' : 'Buat Profil Talent UGC' }}</span>
        </button>
      </div>

      <!-- Banner Privasi Lokal -->
      <div class="studio-card p-4 flex items-start gap-2.5 text-xs" style="border-left: 4px solid var(--accent-bg);">
        <ShieldCheck class="w-4 h-4 shrink-0 mt-0.5" style="color: var(--accent-bg);" />
        <p class="studio-muted leading-relaxed">
          <strong>100% Lokal &amp; Pribadi:</strong> Seluruh foto wajah, foto tubuh, klip video, dan suara Anda disimpan hanya di folder lokal <code>storage/affiliate/ugc/</code> (diabaikan oleh Git) dan tidak pernah dikirim ke layanan luar tanpa persetujuan biaya eksplisit.
        </p>
      </div>

      <div
        v-if="notice"
        class="p-3.5 rounded text-sm font-medium"
        :class="notice.type === 'ok' ? 'studio-badge-ok' : 'studio-badge-err'"
        role="status"
      >
        {{ notice.text }}
      </div>

      <!-- Form Buat Profil Talent UGC -->
      <form v-if="showCreateForm" class="studio-card p-5 space-y-4 text-xs" @submit.prevent="handleCreateTalent">
        <h2 class="studio-heading text-lg font-bold">Buat Profil Talent UGC Baru</h2>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div class="space-y-1">
            <label for="ugc-name" class="block font-semibold">Nama Persona</label>
            <input id="ugc-name" v-model="newName" type="text" required minlength="2" placeholder="Contoh: Arif - Review Santai" class="studio-input text-xs" />
          </div>
          <div class="space-y-1">
            <label for="ugc-persona" class="block font-semibold">Gaya Pembawaan</label>
            <select id="ugc-persona" v-model="newPersona" class="studio-input text-xs py-1">
              <option v-for="(lbl, key) in PERSONA_LABELS" :key="key" :value="key">{{ lbl }}</option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="ugc-framing" class="block font-semibold">Preset Framing &amp; Pose</label>
            <select id="ugc-framing" v-model="newFraming" class="studio-input text-xs py-1">
              <option v-for="(lbl, key) in POSE_FRAMING_LABELS" :key="key" :value="key">{{ lbl }}</option>
            </select>
          </div>
          <div class="space-y-1">
            <label for="ugc-light" class="block font-semibold">Preset Pencahayaan</label>
            <select id="ugc-light" v-model="newLighting" class="studio-input text-xs py-1">
              <option v-for="(lbl, key) in LIGHTING_LABELS" :key="key" :value="key">{{ lbl }}</option>
            </select>
          </div>
          <div class="space-y-1 sm:col-span-2">
            <label for="ugc-voice" class="block font-semibold">Mesin Suara Utama</label>
            <select id="ugc-voice" v-model="newVoice" class="studio-input text-xs py-1">
              <option v-for="(lbl, key) in VOICE_LABELS" :key="key" :value="key">{{ lbl }}</option>
            </select>
          </div>
        </div>

        <label class="flex items-start gap-2.5 p-3 rounded cursor-pointer" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <input id="ugc-consent" v-model="newConsent" type="checkbox" class="w-4 h-4 mt-0.5 shrink-0" />
          <span class="leading-relaxed">
            <strong>Konfirmasi Wajib Kepemilikan / Izin Resmi:</strong> Saya menyatakan bahwa foto wajah, foto tubuh, klip video, dan suara yang diunggah ke profil ini adalah milik saya sendiri atau telah mendapat izin eksplisit untuk produksi konten afiliasi.
          </span>
        </label>

        <div class="flex flex-wrap gap-2">
          <button type="submit" class="studio-btn-primary text-xs" :disabled="submitting">
            <Save class="w-4 h-4" />
            <span>{{ submitting ? 'Menyimpan...' : 'Simpan Profil Talent UGC' }}</span>
          </button>
          <button type="button" class="studio-btn-secondary text-xs" @click="showCreateForm = false">Batal</button>
        </div>
      </form>

      <!-- State Kosong -->
      <section v-if="!loading && talents.length === 0" class="studio-card p-8 text-center space-y-3">
        <UserCheck class="w-10 h-10 mx-auto studio-muted" />
        <h2 class="studio-heading text-lg font-bold">Belum Ada Profil Talent UGC</h2>
        <p class="text-sm studio-muted max-w-lg mx-auto">
          Buat 1 profil persona Anda sekarang agar Anda bisa mengunggah foto wajah, foto tubuh, dan klip talking-head pendek untuk dipakai ulang di berbagai produk affiliate.
        </p>
        <button type="button" class="studio-btn-primary text-xs inline-flex" @click="showCreateForm = true">
          <Plus class="w-4 h-4" />
          <span>Buat Profil Talent Pertama</span>
        </button>
      </section>

      <!-- Master-Detail Talent UGC -->
      <div v-else-if="selectedTalent" class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside class="lg:col-span-4 space-y-2.5">
          <button
            v-for="t in talents"
            :key="t.id"
            type="button"
            class="w-full text-left studio-card p-4 space-y-2"
            :style="selectedTalent.id === t.id ? { borderColor: 'var(--accent-bg)', boxShadow: '0 0 0 1.5px var(--accent-bg)' } : {}"
            @click="selectedId = t.id"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-sm truncate">{{ t.name }}</span>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold studio-badge-ok">Izin Aktif</span>
            </div>
            <p class="text-xs studio-muted">{{ PERSONA_LABELS[t.personaStyle] }}</p>
            <p class="text-[11px] font-mono studio-muted">
              Wajah: {{ t.faceImage ? 'Ada' : '-' }} | Tubuh: {{ t.bodyImage ? 'Ada' : '-' }} | Klip: {{ t.referenceClips.length }}
            </p>
          </button>
        </aside>

        <section class="lg:col-span-8 space-y-5 min-w-0">
          <!-- Indikator Kesiapan 3-Tier Engine -->
          <div class="studio-card p-5 space-y-3">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 class="studio-heading text-xl font-bold">{{ selectedTalent.name }}</h2>
                <p class="text-xs studio-muted">
                  {{ PERSONA_LABELS[selectedTalent.personaStyle] }} | {{ POSE_FRAMING_LABELS[selectedTalent.poseFramingPreset] }} | {{ LIGHTING_LABELS[selectedTalent.lightingPreset] }}
                </p>
              </div>
              <button type="button" class="studio-btn-secondary !min-h-[36px] text-xs studio-muted" @click="handleDeleteTalent(selectedTalent.id)">
                <Trash2 class="w-3.5 h-3.5" />
                <span>Hapus Profil</span>
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div class="p-3 rounded space-y-1" :class="selectedTalent.tierReadiness.tier1RealUgcReady ? 'studio-badge-ok' : 'studio-badge-muted'">
                <p class="font-bold flex items-center gap-1">
                  <CheckCircle2 v-if="selectedTalent.tierReadiness.tier1RealUgcReady" class="w-3.5 h-3.5" />
                  <span>Tier 1: Real UGC ($0 CPU)</span>
                </p>
                <p class="text-[11px] opacity-90">
                  {{ selectedTalent.tierReadiness.tier1RealUgcReady ? `${selectedTalent.referenceClips.length} klip siap komposisi` : 'Butuh >= 1 klip video user' }}
                </p>
              </div>
              <div class="p-3 rounded space-y-1" :class="selectedTalent.tierReadiness.tier2Photo25dReady ? 'studio-badge-ok' : 'studio-badge-muted'">
                <p class="font-bold flex items-center gap-1">
                  <CheckCircle2 v-if="selectedTalent.tierReadiness.tier2Photo25dReady" class="w-3.5 h-3.5" />
                  <span>Tier 2: Photo 2.5D ($0 CPU)</span>
                </p>
                <p class="text-[11px] opacity-90">
                  {{ selectedTalent.tierReadiness.tier2Photo25dReady ? 'Foto persona siap 2.5D' : 'Butuh foto wajah atau tubuh' }}
                </p>
              </div>
              <div class="p-3 rounded space-y-1" :class="selectedTalent.tierReadiness.tier3CloudAvatarReady ? 'studio-badge-warn' : 'studio-badge-muted'">
                <p class="font-bold">Tier 3: Avatar (Opsional M26D)</p>
                <p class="text-[11px] opacity-90">
                  {{ selectedTalent.tierReadiness.tier3CloudAvatarReady ? 'Foto wajah siap (Cost Gate)' : 'Butuh foto wajah jelas' }}
                </p>
              </div>
            </div>
            <p class="text-xs studio-muted">{{ selectedTalent.tierReadiness.summaryNote }}</p>
          </div>

          <!-- 3 Slot Foto Wajah, Foto Tubuh & Sampel Suara -->
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <!-- Foto Wajah -->
            <article class="studio-card p-4 flex flex-col justify-between gap-3 text-xs">
              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <span class="font-bold inline-flex items-center gap-1.5">
                    <ImageIcon class="w-4 h-4" style="color: var(--accent-bg);" />
                    <span>Foto Wajah</span>
                  </span>
                  <button v-if="selectedTalent.faceImage" type="button" class="studio-muted" @click="handleRemoveAsset('face_image')">
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
                <div class="aspect-square rounded overflow-hidden flex items-center justify-center" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                  <img v-if="selectedTalent.faceImage" :src="selectedTalent.faceImage.previewUrl" alt="Foto wajah UGC" class="w-full h-full object-cover" />
                  <span v-else class="studio-muted text-[11px] px-2 text-center">Belum ada foto wajah</span>
                </div>
              </div>
              <label class="studio-btn-secondary !min-h-[38px] text-xs w-full cursor-pointer">
                <Upload class="w-3.5 h-3.5" />
                <span>{{ uploadingSlot === 'face_image' ? 'Mengunggah...' : 'Unggah Foto Wajah' }}</span>
                <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" @change="handleUploadUgcSlot($event, 'face_image')" />
              </label>
            </article>

            <!-- Foto Tubuh -->
            <article class="studio-card p-4 flex flex-col justify-between gap-3 text-xs">
              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <span class="font-bold inline-flex items-center gap-1.5">
                    <ImageIcon class="w-4 h-4" style="color: var(--accent-bg);" />
                    <span>Foto Tubuh / Outfit</span>
                  </span>
                  <button v-if="selectedTalent.bodyImage" type="button" class="studio-muted" @click="handleRemoveAsset('body_image')">
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
                <div class="aspect-square rounded overflow-hidden flex items-center justify-center" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                  <img v-if="selectedTalent.bodyImage" :src="selectedTalent.bodyImage.previewUrl" alt="Foto tubuh UGC" class="w-full h-full object-cover" />
                  <span v-else class="studio-muted text-[11px] px-2 text-center">Belum ada foto tubuh</span>
                </div>
              </div>
              <label class="studio-btn-secondary !min-h-[38px] text-xs w-full cursor-pointer">
                <Upload class="w-3.5 h-3.5" />
                <span>{{ uploadingSlot === 'body_image' ? 'Mengunggah...' : 'Unggah Foto Tubuh' }}</span>
                <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" @change="handleUploadUgcSlot($event, 'body_image')" />
              </label>
            </article>

            <!-- Sampel Suara -->
            <article class="studio-card p-4 flex flex-col justify-between gap-3 text-xs">
              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <span class="font-bold inline-flex items-center gap-1.5">
                    <Mic class="w-4 h-4" style="color: var(--accent-bg);" />
                    <span>Sampel Suara</span>
                  </span>
                  <button v-if="selectedTalent.voiceSample" type="button" class="studio-muted" @click="handleRemoveAsset('voice_sample')">
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
                <p class="text-[11px] studio-muted">{{ VOICE_LABELS[selectedTalent.voiceProvider] }}</p>
                <div class="p-3 rounded flex flex-col items-center justify-center min-h-[110px]" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                  <audio v-if="selectedTalent.voiceSample" :src="selectedTalent.voiceSample.previewUrl" controls class="w-full" />
                  <span v-else class="studio-muted text-[11px] text-center">Opsional (.mp3/.wav/.m4a) untuk referensi intonasi suara</span>
                </div>
              </div>
              <label class="studio-btn-secondary !min-h-[38px] text-xs w-full cursor-pointer">
                <Upload class="w-3.5 h-3.5" />
                <span>{{ uploadingSlot === 'voice_sample' ? 'Mengunggah...' : 'Unggah Sampel Suara' }}</span>
                <input type="file" class="sr-only" accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,.m4a,.mp3,.wav,.ogg" @change="handleUploadUgcSlot($event, 'voice_sample')" />
              </label>
            </article>
          </div>

          <!-- Galeri Klip Video Referensi Talking-Head / Reaksi (Tier 1 $0 CPU) -->
          <div class="studio-card p-5 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 class="studio-heading text-base font-bold flex items-center gap-2">
                  <Film class="w-4 h-4" style="color: var(--accent-bg);" />
                  <span>Klip Video Reaksi / Talking-Head User ({{ selectedTalent.referenceClips.length }}/8)</span>
                </h3>
                <p class="text-xs studio-muted">Dipakai oleh Tier 1 Real UGC Composer ($0 CPU lokal) untuk split-screen atau picture-in-picture bersama produk.</p>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <input v-model="clipUploadLabel" type="text" placeholder="Label klip (mis. Reaksi Kaget)" class="studio-input !w-44 !min-h-[38px] text-xs" />
                <label class="studio-btn-primary !min-h-[38px] text-xs cursor-pointer">
                  <Upload class="w-3.5 h-3.5" />
                  <span>{{ uploadingSlot === 'reference_clip' ? 'Memeriksa FFprobe...' : 'Unggah Klip UGC' }}</span>
                  <input type="file" class="sr-only" accept="video/mp4,video/quicktime,video/webm,.mkv" @change="handleUploadUgcSlot($event, 'reference_clip')" />
                </label>
              </div>
            </div>

            <div v-if="selectedTalent.referenceClips.length === 0" class="p-4 rounded text-center text-xs studio-muted" style="border: 1px dashed var(--border-color);">
              Belum ada klip video user. Unggah 1-3 klip pendek Anda berbicara atau bereaksi (5-15 detik) agar Tier 1 Real UGC siap 100% gratis di laptop.
            </div>

            <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <article
                v-for="clip in selectedTalent.referenceClips"
                :key="clip.id"
                class="rounded overflow-hidden"
                style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
              >
                <video :src="clip.previewUrl" controls preload="metadata" class="w-full aspect-video bg-black object-contain" />
                <div class="p-3 text-xs flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <p class="font-bold truncate">{{ clip.label }}</p>
                    <p class="text-[11px] studio-muted truncate">{{ clip.originalFilename }}</p>
                    <p class="font-mono text-[10px] studio-muted mt-0.5">
                      {{ clip.durationSec ?? '-' }}s | {{ clip.width ?? '-' }}x{{ clip.height ?? '-' }} | Audio: {{ clip.hasAudio ? 'Ada' : 'Mute' }}
                    </p>
                  </div>
                  <button type="button" class="studio-muted hover:opacity-80 shrink-0" @click="handleRemoveAsset('reference_clip', clip.id)">
                    <Trash2 class="w-4 h-4" />
                  </button>
                </div>
              </article>
            </div>
          </div>
        </section>
      </div>
    </div>
  </StudioShell>
</template>
