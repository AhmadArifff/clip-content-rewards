<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import {
  normalizeDeadlineDateIso,
  type AudioDiagnostic,
  type BriefCapabilityAudit,
  type BriefRulebook,
  type MediaAssetType,
  type PlatformTarget,
  type SilenceInterval,
  type TranscriptPayload
} from '@clip/shared';
import {
  ArrowLeft,
  CalendarDays,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Film,
  Volume2,
  VolumeX,
  FileAudio,
  Trash2,
  Image as ImageIcon,
  Subtitles,
  ScanEye,
  Scissors
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import TargetGeneratorPanel from '~/components/studio/TargetGeneratorPanel.vue';
import CampaignMemoryPanel from '~/components/studio/CampaignMemoryPanel.vue';
import BriefCapabilityGuardCard from '~/components/studio/BriefCapabilityGuardCard.vue';
import { apiRequest } from '~/composables/useApi';
import { useChunkedUploader } from '~/composables/useChunkedUploader';
import { useThemeStore } from '~/stores/theme';
import { extractDeadlineDateInput, getDeadlineCountdown } from '~/utils/campaign-deadline';

interface MediaAssetItem {
  id: string;
  assetType: MediaAssetType;
  originalFilename: string;
  fileSizeBytes: number;
  durationSec: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  hasAudio: boolean;
  loudnessLufs: number | null;
  audioDiagnostic: AudioDiagnostic | null;
  silences: SilenceInterval[];
  transcript: TranscriptPayload | null;
  status: string;
  errorMessage: string | null;
}

interface CampaignDetail {
  id: string;
  title: string;
  brandOwner: string;
  platformTargets: PlatformTarget[];
  rewardNotes: string;
  deadlineAt: string | null;
  status: string;
  brief: {
    id: string;
    sourceType: string;
    originalFilename: string | null;
    rawText: string;
    rulebook: BriefRulebook | null;
    capabilityAudit: BriefCapabilityAudit | null;
    confirmedByUser: boolean;
  } | null;
  mediaAssets: MediaAssetItem[];
  batches: Array<{
    id: string;
    status: string;
    requestedCount: number;
    batchDiversityMode: string;
    createdAt: string;
  }>;
}

const route = useRoute();
const themeStore = useThemeStore();
const uploader = useChunkedUploader();

const campaignId = computed(() => String(route.params.id));
const detail = ref<CampaignDetail | null>(null);
const loading = ref(false);
const notice = ref<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);
const deadlineDateInput = ref('');
const savingDeadline = ref(false);
const deadlineCountdown = computed(() => getDeadlineCountdown(detail.value?.deadlineAt));

// Brief Upload & Editable Rulebook State
const pastedBriefText = ref('');
const selectedBriefFile = ref<File | null>(null);
const parsingBrief = ref(false);
const savingRulebook = ref(false);

const editGoal = ref('');
const editMinSec = ref(15);
const editMaxSec = ref(60);
const editTone = ref('');
const editDosText = ref('');
const editDontsText = ref('');
const editHashtagsText = ref('');
const editMentionsText = ref('');

// Media Upload State
const selectedAssetType = ref<MediaAssetType>('raw_video');
const transcribingId = ref<string | null>(null);
const detectingSubtitleId = ref<string | null>(null);
const togglingSubtitleId = ref<string | null>(null);
const scanningRetakesId = ref<string | null>(null);
const savingRetakesId = ref<string | null>(null);
const draftRetakeSelections = ref<Record<string, string[]>>({});

const rawVideos = computed(() => (detail.value?.mediaAssets ?? []).filter((m) => m.assetType === 'raw_video'));
const supportingAssets = computed(() => (detail.value?.mediaAssets ?? []).filter((m) => m.assetType !== 'raw_video'));
const watermarkAssets = computed(() => (detail.value?.mediaAssets ?? []).filter((m) => m.assetType === 'watermark'));
const isReadyForM6 = computed(() => Boolean(detail.value?.brief?.confirmedByUser && rawVideos.value.length > 0));

function syncEditableRulebook(rulebook: BriefRulebook | null) {
  if (!rulebook) return;
  editGoal.value = rulebook.campaignGoal;
  editMinSec.value = rulebook.durationRules.minSec;
  editMaxSec.value = rulebook.durationRules.maxSec;
  editTone.value = rulebook.brandTone;
  editDosText.value = rulebook.mandatoryDos.join('\n');
  editDontsText.value = rulebook.strictDonts.join('\n');
  editHashtagsText.value = rulebook.requiredHashtags.join(', ');
  editMentionsText.value = rulebook.requiredMentions.join(', ');
}

function formatSizeMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(sec: number | null): string {
  if (!sec) return '-';
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function audioModeLabel(mode: AudioDiagnostic['recommendedAudioMode']): string {
  if (mode === 'mute_for_platform_sound') return 'Saran: Mute Asli (0%) + Sound TikTok/YT';
  if (mode === 'ducking_20') return 'Saran: Kecilkan Asli (20%) + Musik Platform';
  return 'Saran: Original Normalized (-14 LUFS)';
}

async function fetchDetail() {
  loading.value = true;
  try {
    const res = await apiRequest<CampaignDetail>(`/api/campaigns/${campaignId.value}`);
    detail.value = res.data;
    deadlineDateInput.value = extractDeadlineDateInput(res.data?.deadlineAt);
    if (res.data?.brief) {
      pastedBriefText.value = res.data.brief.rawText;
      syncEditableRulebook(res.data.brief.rulebook);
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat detail campaign.' };
  } finally {
    loading.value = false;
  }
}

async function handleSaveDeadline(clear = false) {
  savingDeadline.value = true;
  notice.value = null;
  try {
    const nextValue = clear
      ? null
      : deadlineDateInput.value
        ? normalizeDeadlineDateIso(deadlineDateInput.value)
        : null;
    await apiRequest(`/api/campaigns/${campaignId.value}`, {
      method: 'PATCH',
      body: JSON.stringify({ deadlineAt: nextValue })
    });
    if (clear) {
      deadlineDateInput.value = '';
    }
    notice.value = {
      type: 'ok',
      text: nextValue
        ? 'Tenggat waktu campaign berhasil disimpan dan siap menjadi acuan jadwal upload.'
        : 'Tenggat waktu campaign dikosongkan.'
    };
    await fetchDetail();
  } catch (err) {
    notice.value = {
      type: 'err',
      text: err instanceof Error ? err.message : 'Gagal memperbarui tenggat waktu campaign.'
    };
  } finally {
    savingDeadline.value = false;
  }
}

function onBriefFileSelected(ev: Event) {
  const input = ev.target as HTMLInputElement;
  selectedBriefFile.value = input.files?.[0] ?? null;
}

async function handleParseBrief() {
  parsingBrief.value = true;
  notice.value = null;
  try {
    const form = new FormData();
    if (selectedBriefFile.value) {
      form.append('file', selectedBriefFile.value);
    } else if (pastedBriefText.value.trim()) {
      form.append('pastedText', pastedBriefText.value.trim());
    } else {
      notice.value = { type: 'err', text: 'Pilih berkas .pdf/.docx/.doc atau tempel teks brief terlebih dahulu.' };
      return;
    }

    const res = await fetch(`/api/campaigns/${campaignId.value}/brief/upload`, {
      method: 'POST',
      credentials: 'include',
      body: form
    });
    const payload = await res.json();
    if (!res.ok || !payload.success) {
      throw new Error(payload.error?.message || 'Gagal mengekstrak brief.');
    }

    const syncedCount = Number(payload.data.insightsSyncedCount ?? 0);
    const guardSuffix = syncedCount > 0
      ? ` Perisai Kapabilitas mencatat ${syncedCount} temuan penyesuaian ke menu Radar Fitur.`
      : '';
    notice.value = {
      type: payload.data.isLikelyScannedPdf ? 'warn' : 'ok',
      text: `${payload.data.note || 'Aturan brief berhasil diekstrak.'}${guardSuffix}`
    };
    selectedBriefFile.value = null;
    window.dispatchEvent(new CustomEvent('clipstudio:capabilities-updated'));
    await fetchDetail();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal mengekstrak dokumen brief.' };
  } finally {
    parsingBrief.value = false;
  }
}

async function handleConfirmRulebook() {
  savingRulebook.value = true;
  notice.value = null;
  try {
    const existingRb = detail.value?.brief?.rulebook;
    const rulebook: BriefRulebook = {
      campaignGoal: editGoal.value.trim() || 'Konten siap upload sesuai brief',
      targetPlatforms: existingRb?.targetPlatforms?.length
        ? existingRb.targetPlatforms
        : detail.value?.platformTargets?.length
          ? detail.value.platformTargets
          : ['tiktok'],
      durationRules: {
        minSec: Number(editMinSec.value) || 15,
        maxSec: Math.max(Number(editMaxSec.value) || 60, (Number(editMinSec.value) || 15) + 5),
        idealSec: Math.round(((Number(editMinSec.value) || 15) + (Number(editMaxSec.value) || 60)) / 2)
      },
      mandatoryDos: editDosText.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      strictDonts: editDontsText.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      requiredHashtags: editHashtagsText.value.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean),
      requiredMentions: editMentionsText.value.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean),
      brandTone: editTone.value.trim() || 'Natural & Enerjik',
      contentCategory: existingRb?.contentCategory ?? 'general',
      audioPolicy: existingRb?.audioPolicy ?? 'flexible',
      visualSourceMode: existingRb?.visualSourceMode ?? 'approved_footage_only',
      aiVisualPolicy: existingRb?.aiVisualPolicy ?? 'allowed',
      onScreenTextRule: existingRb?.onScreenTextRule,
      payoutQualification: existingRb?.payoutQualification
    };

    await apiRequest(`/api/campaigns/${campaignId.value}/brief`, {
      method: 'PATCH',
      body: JSON.stringify({
        rawText: pastedBriefText.value || undefined,
        rulebook,
        confirmedByUser: true
      })
    });
    notice.value = { type: 'ok', text: 'Aturan brief dikonfirmasi dan siap menjadi acuan AI Director.' };
    await fetchDetail();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan aturan brief.' };
  } finally {
    savingRulebook.value = false;
  }
}

async function onMediaFileSelected(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  notice.value = null;
  try {
    await uploader.uploadMediaFile({
      campaignId: campaignId.value,
      file,
      assetType: selectedAssetType.value
    });
    notice.value = { type: 'ok', text: `Berkas "${file.name}" berhasil diunggah dan diverifikasi FFprobe.` };
    await fetchDetail();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal mengunggah media.' };
  } finally {
    input.value = '';
  }
}

async function handleTranscribe(mediaId: string) {
  transcribingId.value = mediaId;
  notice.value = null;
  try {
    await apiRequest(`/api/media/${mediaId}/transcribe`, { method: 'POST' });
    notice.value = { type: 'ok', text: 'Transkripsi kata per detik berhasil dibuat dan disimpan lokal.' };
    await fetchDetail();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menjalankan transkripsi.' };
  } finally {
    transcribingId.value = null;
  }
}

async function handleDetectEmbeddedSubtitle(mediaId: string) {
  detectingSubtitleId.value = mediaId;
  notice.value = null;
  try {
    const res = await apiRequest<{
      detection: { checked: boolean; hasEmbeddedSubtitles: boolean; note: string };
    }>(`/api/media/${mediaId}/detect-subtitle`, { method: 'POST' });
    const det = res.data?.detection;
    notice.value = {
      type: det?.checked ? 'ok' : 'warn',
      text: det?.note || 'Pemeriksaan subtitle bawaan selesai.'
    };
    await fetchDetail();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memindai subtitle bawaan.' };
  } finally {
    detectingSubtitleId.value = null;
  }
}

async function handleToggleEmbeddedSubtitle(mediaId: string, nextValue: boolean) {
  togglingSubtitleId.value = mediaId;
  notice.value = null;
  try {
    await apiRequest(`/api/media/${mediaId}/embedded-subtitle`, {
      method: 'PATCH',
      body: JSON.stringify({ hasEmbeddedSubtitles: nextValue })
    });
    notice.value = {
      type: 'ok',
      text: nextValue
        ? 'Video ditandai sudah memiliki subtitle bawaan. Subtitle otomatis akan dilewati pada segmen video ini agar tidak dobel.'
        : 'Video ditandai bersih tanpa subtitle bawaan. Subtitle Safe-Zone dapat dirender pada segmen video ini.'
    };
    await fetchDetail();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan status subtitle bawaan.' };
  } finally {
    togglingSubtitleId.value = null;
  }
}

async function handleDeleteMedia(mediaId: string) {
  try {
    await apiRequest(`/api/media/${mediaId}`, { method: 'DELETE' });
    notice.value = { type: 'ok', text: 'Berkas media dihapus.' };
    await fetchDetail();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus media.' };
  }
}

function getSelectedRetakeIds(vid: MediaAssetItem): string[] {
  const existing = draftRetakeSelections.value[vid.id];
  if (existing) return existing;
  const audit = vid.audioDiagnostic?.retakeAudit;
  if (!audit) return [];
  if (audit.savedAt) return [...audit.approvedCutIds];
  return audit.candidates.filter((c) => c.recommended).map((c) => c.id);
}

function toggleRetakeCandidate(vid: MediaAssetItem, candId: string, checked: boolean) {
  const current = new Set(getSelectedRetakeIds(vid));
  if (checked) current.add(candId);
  else current.delete(candId);
  draftRetakeSelections.value = {
    ...draftRetakeSelections.value,
    [vid.id]: Array.from(current)
  };
}

function retakeTypeLabel(type: string): string {
  if (type === 'retake') return 'Retake';
  if (type === 'false_start') return 'Salah Mulai';
  return 'Gagap';
}

async function handleScanRetakes(mediaId: string) {
  scanningRetakesId.value = mediaId;
  notice.value = null;
  try {
    const res = await apiRequest<{
      retakeAudit: NonNullable<AudioDiagnostic['retakeAudit']>;
    }>(`/api/media/${mediaId}/scan-retakes`, { method: 'POST' });
    const count = res.data?.retakeAudit?.candidates?.length ?? 0;
    if (res.data?.retakeAudit) {
      draftRetakeSelections.value = {
        ...draftRetakeSelections.value,
        [mediaId]: res.data.retakeAudit.candidates.filter((c) => c.recommended).map((c) => c.id)
      };
    }
    notice.value = {
      type: 'ok',
      text:
        count > 0
          ? `Ditemukan ${count} kandidat salah ucap/retake. Periksa konteks lalu klik Simpan Potongan Disetujui.`
          : 'Ucapan video bersih! Tidak ditemukan salah ucap, gagap, atau retake yang perlu dipotong.'
    };
    await fetchDetail();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memindai salah ucap.' };
  } finally {
    scanningRetakesId.value = null;
  }
}

async function handleSaveRetakeCuts(vid: MediaAssetItem) {
  savingRetakesId.value = vid.id;
  notice.value = null;
  try {
    const selectedIds = getSelectedRetakeIds(vid);
    const res = await apiRequest<{ approvedCount: number }>(`/api/media/${vid.id}/retake-cuts`, {
      method: 'PATCH',
      body: JSON.stringify({ approvedCutIds: selectedIds })
    });
    const saved = res.data?.approvedCount ?? selectedIds.length;
    notice.value = {
      type: 'ok',
      text:
        saved > 0
          ? `${saved} potongan salah ucap disetujui & akan otomatis dilewati saat Generate Variasi!`
          : 'Daftar potongan dikosongkan; seluruh ucapan asli akan dipertahankan utuh.'
    };
    await fetchDetail();
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan daftar potongan.' };
  } finally {
    savingRetakesId.value = null;
  }
}

onMounted(fetchDetail);
</script>

<template>
  <StudioShell>
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="space-y-1">
          <NuxtLink to="/campaigns" class="inline-flex items-center gap-1.5 text-xs font-semibold studio-muted hover:underline">
            <ArrowLeft class="w-3.5 h-3.5" />
            <span>Kembali ke Daftar Campaign</span>
          </NuxtLink>
          <h1 class="studio-heading text-2xl md:text-3xl font-bold">
            {{ detail?.title || 'Memuat Studio Campaign...' }}
          </h1>
          <p v-if="detail?.brandOwner || detail?.rewardNotes" class="text-xs studio-muted">
            {{ [detail?.brandOwner, detail?.rewardNotes].filter(Boolean).join(' | ') }}
          </p>
        </div>

        <span
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold whitespace-nowrap"
          :class="isReadyForM6 ? 'studio-badge-ok' : 'studio-badge-warn'"
        >
          <CheckCircle2 v-if="isReadyForM6" class="w-4 h-4" />
          <AlertTriangle v-else class="w-4 h-4" />
          <span>{{ isReadyForM6 ? 'Bahan Lengkap (Siap Generator M6)' : 'Lengkapi Brief & Video Mentah' }}</span>
        </span>
      </div>

      <!-- Baris Tenggat Waktu Campaign (Anti-WIB Shift) -->
      <section class="studio-card p-3.5 md:p-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <CalendarDays class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
          <span class="font-bold">Tenggat Waktu Campaign:</span>
          <span
            v-if="deadlineCountdown"
            class="px-2 py-0.5 rounded font-semibold whitespace-nowrap"
            :class="deadlineCountdown.badgeClass"
          >
            {{ deadlineCountdown.dateLabel }} ({{ deadlineCountdown.countdownLabel }})
          </span>
          <span v-else class="studio-muted">Belum diatur (opsional, berguna untuk pengingat batas upload di Kalender)</span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <label for="studio-campaign-deadline" class="sr-only">Tanggal tenggat waktu campaign</label>
          <input
            id="studio-campaign-deadline"
            v-model="deadlineDateInput"
            type="date"
            class="studio-input !w-auto !min-h-[38px] text-xs"
          />
          <button
            type="button"
            class="studio-btn-secondary text-xs !min-h-[38px]"
            :disabled="savingDeadline"
            @click="handleSaveDeadline(false)"
          >
            {{ savingDeadline ? 'Menyimpan...' : 'Simpan Tenggat' }}
          </button>
          <button
            v-if="detail?.deadlineAt"
            type="button"
            class="studio-btn-secondary text-xs !min-h-[38px] studio-muted"
            :disabled="savingDeadline"
            @click="handleSaveDeadline(true)"
          >
            Hapus
          </button>
        </div>
      </section>

      <div
        v-if="notice"
        class="p-3.5 rounded text-sm font-medium"
        :class="
          notice.type === 'ok'
            ? 'studio-badge-ok'
            : notice.type === 'warn'
              ? 'studio-badge-warn'
              : 'studio-badge-err'
        "
        role="status"
      >
        {{ notice.text }}
      </div>

      <div v-if="loading && !detail" class="text-sm studio-muted py-8">Memuat ruang kerja campaign...</div>

      <div v-else-if="detail" class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <!-- ===============================================================
             KOLOM KIRI: TAHAP 1 - DOKUMEN BRIEF & EDITABLE RULEBOOK
             =============================================================== -->
        <section data-tour="studio-brief-section" class="lg:col-span-6 studio-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="studio-heading text-lg font-bold">1. Dokumen Brief Campaign</h2>
              <p class="text-xs studio-muted">Unggah berkas .pdf / .docx / .doc atau tempel isi brief langsung.</p>
            </div>
            <span
              v-if="detail.brief?.confirmedByUser"
              class="px-2 py-0.5 text-xs font-semibold rounded studio-badge-ok whitespace-nowrap"
            >
              Terkonfirmasi
            </span>
          </div>

          <div class="space-y-3 p-3.5 rounded" style="background: var(--bg-elevated); border: var(--border-width) solid var(--border-color);">
            <div class="space-y-1">
              <label for="brief-file" class="block text-xs font-semibold">Unggah File Brief (.pdf, .docx, .doc, .txt)</label>
              <input
                id="brief-file"
                type="file"
                accept=".pdf,.docx,.doc,.txt"
                class="studio-input text-xs"
                @change="onBriefFileSelected"
              />
            </div>

            <div class="space-y-1">
              <label for="brief-paste" class="block text-xs font-semibold">Atau Tempel Teks Brief Langsung</label>
              <textarea
                id="brief-paste"
                v-model="pastedBriefText"
                rows="4"
                placeholder="Tempel persyaratan brief: durasi wajib, hashtag wajib #..., larangan, dan CTA..."
                class="studio-input text-xs"
              />
            </div>

            <button
              type="button"
              class="studio-btn-primary w-full"
              :disabled="parsingBrief"
              @click="handleParseBrief"
            >
              <Upload class="w-4 h-4" />
              <span>{{ parsingBrief ? 'Mengekstrak Aturan Brief...' : 'Ekstrak Aturan Brief Otomatis' }}</span>
            </button>
          </div>

          <!-- Editable Brief Rulebook -->
          <form
            v-if="detail.brief?.rulebook"
            class="space-y-3 pt-2"
            style="border-top: 1px solid var(--border-color);"
            @submit.prevent="handleConfirmRulebook"
          >
            <h3 class="studio-heading text-base font-bold">Ringkasan Aturan Brief (Bisa Disunting)</h3>

            <div class="space-y-1">
              <label for="rb-goal" class="block text-xs font-semibold">Tujuan Utama Campaign</label>
              <input id="rb-goal" v-model="editGoal" type="text" required class="studio-input text-xs" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div class="space-y-1">
                <label for="rb-min" class="block text-xs font-semibold">Durasi Min (detik)</label>
                <input id="rb-min" v-model.number="editMinSec" type="number" min="5" class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label for="rb-max" class="block text-xs font-semibold">Durasi Maks (detik)</label>
                <input id="rb-max" v-model.number="editMaxSec" type="number" min="10" class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label for="rb-tone" class="block text-xs font-semibold">Gaya Bahasa / Tone</label>
                <input id="rb-tone" v-model="editTone" type="text" class="studio-input text-xs" />
              </div>
            </div>

            <div class="space-y-1">
              <label for="rb-dos" class="block text-xs font-semibold">Syarat Wajib / Do's (1 baris per poin)</label>
              <textarea id="rb-dos" v-model="editDosText" rows="3" class="studio-input text-xs" />
            </div>

            <div class="space-y-1">
              <label for="rb-donts" class="block text-xs font-semibold">Larangan Keras / Don'ts (1 baris per poin)</label>
              <textarea id="rb-donts" v-model="editDontsText" rows="2" class="studio-input text-xs" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div class="space-y-1">
                <label for="rb-tags" class="block text-xs font-semibold">Hashtag Wajib</label>
                <input id="rb-tags" v-model="editHashtagsText" type="text" placeholder="#BrandX, #Promo" class="studio-input font-mono text-xs" />
              </div>
              <div class="space-y-1">
                <label for="rb-mentions" class="block text-xs font-semibold">Mention Wajib</label>
                <input id="rb-mentions" v-model="editMentionsText" type="text" placeholder="@brandx" class="studio-input font-mono text-xs" />
              </div>
            </div>

            <div
              v-if="
                detail.brief.rulebook.audioPolicy === 'strict_keep_original' ||
                detail.brief.rulebook.visualSourceMode === 'sound_only_free_visual' ||
                detail.brief.rulebook.aiVisualPolicy === 'forbidden_no_ai' ||
                detail.brief.rulebook.onScreenTextRule?.required ||
                detail.brief.rulebook.payoutQualification
              "
              class="p-3 rounded space-y-1.5 text-[11px]"
              style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
            >
              <p class="font-bold">Aturan Khusus Terdeteksi dari Brief (Aktif Otomatis):</p>
              <div class="flex flex-wrap gap-1.5 font-mono">
                <span
                  v-if="detail.brief.rulebook.visualSourceMode === 'sound_only_free_visual'"
                  class="px-2 py-0.5 rounded studio-badge-ok"
                >
                  Mode Sound-Only (Visual Bebas -> Music Studio)
                </span>
                <span
                  v-if="detail.brief.rulebook.aiVisualPolicy === 'forbidden_no_ai'"
                  class="px-2 py-0.5 rounded studio-badge-err"
                >
                  Larangan Visual/Cover AI (Payout Guard Aktif)
                </span>
                <span
                  v-if="detail.brief.rulebook.audioPolicy === 'strict_keep_original'"
                  class="px-2 py-0.5 rounded studio-badge-ok"
                >
                  Kunci Audio Live Asli 100% (Speed 1.0x, Anti-BGM)
                </span>
                <span
                  v-if="detail.brief.rulebook.onScreenTextRule?.required"
                  class="px-2 py-0.5 rounded studio-badge-ok"
                >
                  Teks Layar Wajib ({{ detail.brief.rulebook.onScreenTextRule.textCase }} | {{ detail.brief.rulebook.onScreenTextRule.angleTextBank.reduce((n, a) => n + a.examples.length, 0) }} contoh kalimat)
                </span>
                <span
                  v-if="(detail.brief.rulebook.payoutQualification?.minViewsToSubmit ?? 0) > 0"
                  class="px-2 py-0.5 rounded studio-badge-warn"
                >
                  Syarat Submit >= {{ detail.brief.rulebook.payoutQualification?.minViewsToSubmit.toLocaleString('id-ID') }} Views
                </span>
                <span
                  v-if="(detail.brief.rulebook.payoutQualification?.engagementTiers.length ?? 0) > 0"
                  class="px-2 py-0.5 rounded studio-badge-warn"
                >
                  {{ detail.brief.rulebook.payoutQualification?.engagementTiers.length }} Tier Minimum Engagement Rate
                </span>
              </div>
            </div>

            <button type="submit" class="studio-btn-primary w-full" :disabled="savingRulebook">
              <CheckCircle2 class="w-4 h-4" />
              <span>{{ savingRulebook ? 'Menyimpan...' : 'Konfirmasi Aturan Brief' }}</span>
            </button>
          </form>

          <BriefCapabilityGuardCard
            v-if="detail.brief"
            :campaign-id="campaignId"
            :audit="detail.brief.capabilityAudit"
            :has-brief="Boolean(detail.brief)"
            @updated="
              (ev) => {
                if (detail?.brief) {
                  detail.brief.capabilityAudit = ev.audit;
                }
                notice = {
                  type: ev.audit.readinessVerdict === 'needs_upgrade' ? 'warn' : 'ok',
                  text: `Audit kapabilitas selesai (${ev.audit.readinessScore}%). ${ev.insightsSyncedCount} poin disinkronkan ke Radar Fitur.`
                };
              }
            "
          />
        </section>

        <!-- ===============================================================
             KOLOM KANAN: TAHAP 2 - VIDEO MENTAH, AUDIO DIAGNOSTIC & ASSETS
             =============================================================== -->
        <section
          data-tour="studio-media-section"
          class="lg:col-span-6 space-y-4"
          :class="themeStore.current === 'daylight-editorial' ? 'studio-card-editorial pt-5' : 'studio-card p-5'"
        >
          <div>
            <h2 class="studio-heading text-lg font-bold">2. Video Mentah & Supporting Assets</h2>
            <p class="text-xs studio-muted">
              Mendukung unggahan bertahap hingga 2 GB (video panjang otomatis dipecah saat transkripsi).
            </p>
          </div>

          <div class="p-3.5 rounded space-y-3" style="background: var(--bg-elevated); border: var(--border-width) solid var(--border-color);">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div class="space-y-1">
                <label for="media-type" class="block text-xs font-semibold">Jenis Berkas</label>
                <select id="media-type" v-model="selectedAssetType" class="studio-input text-xs">
                  <option value="raw_video">Video Mentah Utama (.mp4/.mov)</option>
                  <option value="watermark">Logo / Watermark (.png/.webp)</option>
                  <option value="outro">Bumper Outro (.mp4)</option>
                  <option value="broll">Video B-Roll Tambahan (.mp4)</option>
                </select>
              </div>
              <div class="space-y-1">
                <label for="media-file" class="block text-xs font-semibold">Pilih Berkas Lokal</label>
                <input
                  id="media-file"
                  type="file"
                  :accept="selectedAssetType === 'watermark' ? '.png,.jpg,.jpeg,.webp' : '.mp4,.mov,.mkv,.webm'"
                  :disabled="uploader.uploading.value"
                  class="studio-input text-xs"
                  @change="onMediaFileSelected"
                />
              </div>
            </div>

            <div v-if="uploader.uploading.value" class="space-y-1.5">
              <div class="flex justify-between text-xs font-mono">
                <span>{{ uploader.stageText.value }}</span>
                <span>{{ uploader.progressPct.value }}%</span>
              </div>
              <div class="h-2 w-full rounded overflow-hidden" style="background: var(--bg-surface);">
                <div
                  class="h-full transition-all"
                  :style="{ width: `${uploader.progressPct.value}%`, backgroundColor: 'var(--accent-bg)' }"
                />
              </div>
            </div>
          </div>

          <!-- Daftar Video Mentah + Audio Diagnostic -->
          <div class="space-y-3">
            <h3 class="studio-heading text-base font-bold">Video Mentah ({{ rawVideos.length }})</h3>

            <p v-if="rawVideos.length === 0" class="text-xs studio-muted py-4 text-center">
              Belum ada video mentah diunggah. Pilih berkas MP4/MOV di atas untuk memulai pemeriksaan otomatis.
            </p>

            <article
              v-for="vid in rawVideos"
              :key="vid.id"
              class="p-4 rounded space-y-3"
              style="background: var(--bg-elevated); border: var(--border-width) solid var(--border-color);"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="font-bold text-sm truncate flex items-center gap-1.5">
                    <Film class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                    <span class="truncate">{{ vid.originalFilename }}</span>
                  </p>
                  <p class="font-mono text-[11px] studio-muted mt-0.5">
                    {{ formatDuration(vid.durationSec) }} | {{ vid.width }}x{{ vid.height }} @ {{ vid.fps ?? 30 }}fps | {{ formatSizeMb(vid.fileSizeBytes) }} | {{ vid.silences.length }} jeda hening
                  </p>
                </div>
                <button type="button" class="studio-btn-secondary" aria-label="Hapus media" @click="handleDeleteMedia(vid.id)">
                  <Trash2 class="w-4 h-4" />
                </button>
              </div>

              <!-- Audio Diagnostic Card -->
              <div
                v-if="vid.audioDiagnostic"
                class="p-3 rounded text-xs space-y-1"
                style="background: var(--bg-surface); border: 1px solid var(--border-color);"
              >
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                  <span class="font-bold inline-flex items-center gap-1">
                    <Volume2 v-if="vid.hasAudio" class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
                    <VolumeX v-else class="w-3.5 h-3.5" style="color: var(--status-warn-fg);" />
                    <span>Diagnosa Audio</span>
                  </span>
                  <span class="px-2 py-0.5 rounded font-semibold studio-badge-ok">
                    {{
                      detail.brief?.rulebook?.audioPolicy === 'strict_keep_original'
                        ? 'Kunci Brief: Pertahankan Audio Live 100%'
                        : audioModeLabel(vid.audioDiagnostic.recommendedAudioMode)
                    }}
                  </span>
                </div>
                <p class="studio-muted leading-relaxed">
                  {{
                    detail.brief?.rulebook?.audioPolicy === 'strict_keep_original'
                      ? 'Brief mewajibkan audio live asli tetap utuh 100% tanpa musik tambahan atau perubahan kecepatan (mode ducking/mute dinonaktifkan otomatis).'
                      : vid.audioDiagnostic.reason
                  }}
                </p>
                <div
                  v-if="(vid.audioDiagnostic.energyPeaks?.length ?? 0) > 0"
                  class="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-mono"
                >
                  <span class="font-semibold">Puncak Energi Audio:</span>
                  <span
                    v-for="pk in vid.audioDiagnostic.energyPeaks.slice(0, 4)"
                    :key="pk.startSec"
                    class="px-1.5 py-0.5 rounded"
                    style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
                  >
                    {{ formatDuration(pk.startSec) }} ({{ pk.energyScore }}pt)
                  </span>
                </div>
              </div>

              <!-- Status Subtitle Bawaan (Anti-Double Subtitle M20) -->
              <div
                class="p-3 rounded text-xs space-y-2"
                style="background: var(--bg-surface); border: 1px solid var(--border-color);"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-bold inline-flex items-center gap-1.5">
                    <Subtitles class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
                    <span>Subtitle Bawaan Video</span>
                  </span>
                  <span
                    v-if="vid.audioDiagnostic?.hasEmbeddedSubtitles"
                    class="px-2 py-0.5 rounded font-semibold studio-badge-warn"
                  >
                    Terdeteksi (Auto-Skip Ganda)
                  </span>
                  <span
                    v-else-if="vid.audioDiagnostic?.embeddedSubtitleCheckedAt"
                    class="px-2 py-0.5 rounded font-semibold studio-badge-ok"
                  >
                    Bersih (Tanpa Subtitle Bawaan)
                  </span>
                  <span
                    v-else
                    class="px-2 py-0.5 rounded font-medium studio-muted"
                    style="border: 1px solid var(--border-color);"
                  >
                    Belum Dicek (Otomatis saat Generate)
                  </span>
                </div>

                <p v-if="vid.audioDiagnostic?.hasEmbeddedSubtitles && vid.audioDiagnostic?.embeddedSubtitleSample" class="studio-muted italic">
                  Contoh teks terdeteksi di video: "{{ vid.audioDiagnostic.embeddedSubtitleSample }}"
                </p>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label class="inline-flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
                    <input
                      type="checkbox"
                      :checked="Boolean(vid.audioDiagnostic?.hasEmbeddedSubtitles)"
                      :disabled="togglingSubtitleId === vid.id"
                      class="w-4 h-4 accent-current"
                      @change="handleToggleEmbeddedSubtitle(vid.id, ($event.target as HTMLInputElement).checked)"
                    />
                    <span class="font-medium">Sudah ada subtitle bawaan (jangan timpa)</span>
                  </label>
                  <button
                    type="button"
                    class="studio-btn-secondary text-xs"
                    :disabled="detectingSubtitleId === vid.id"
                    @click="handleDetectEmbeddedSubtitle(vid.id)"
                  >
                    <ScanEye class="w-3.5 h-3.5" />
                    <span>{{ detectingSubtitleId === vid.id ? 'Memindai...' : 'Cek Subtitle (AI)' }}</span>
                  </button>
                </div>
              </div>

              <!-- Transkrip Status & Tombol STT -->
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs studio-muted">
                  <template v-if="vid.transcript?.mode === 'stt_word_level'">
                    Transkrip siap: {{ vid.transcript.words.length }} kata ({{ vid.transcript.chunksProcessed }} chunk)
                  </template>
                  <template v-else-if="vid.transcript?.mode === 'visual_only'">
                    Mode Visual-Only (tanpa dialog)
                  </template>
                  <template v-else>
                    Belum ditranskrip kata per detik
                  </template>
                </span>
                <button
                  v-if="vid.hasAudio"
                  type="button"
                  class="studio-btn-secondary text-xs"
                  :disabled="transcribingId === vid.id"
                  @click="handleTranscribe(vid.id)"
                >
                  <FileAudio class="w-4 h-4" />
                  <span>{{ transcribingId === vid.id ? 'Mentranskrip...' : 'Transkrip Kata (AI)' }}</span>
                </button>
              </div>

              <p
                v-if="vid.transcript?.fullText"
                class="text-xs studio-muted p-2.5 rounded max-h-24 overflow-y-auto"
                style="background: var(--bg-surface);"
              >
                {{ vid.transcript.fullText }}
              </p>

              <!-- Pembersih Salah Ucap / Retake Review-Gated (M25B - $0 Lokal) -->
              <div
                v-if="vid.hasAudio"
                class="p-3 rounded text-xs space-y-2"
                style="background: var(--bg-surface); border: 1px solid var(--border-color);"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="font-bold inline-flex items-center gap-1.5">
                    <Scissors class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
                    <span>Pembersih Salah Ucap &amp; Retake (Review-Gated)</span>
                  </span>
                  <button
                    type="button"
                    class="studio-btn-secondary text-xs !min-h-[34px] !px-2.5"
                    :disabled="scanningRetakesId === vid.id || vid.transcript?.mode !== 'stt_word_level'"
                    @click="handleScanRetakes(vid.id)"
                  >
                    <Scissors class="w-3.5 h-3.5" />
                    <span>{{ scanningRetakesId === vid.id ? 'Memindai...' : 'Pindai Salah Ucap' }}</span>
                  </button>
                </div>

                <p
                  v-if="detail.brief?.rulebook?.audioPolicy === 'strict_keep_original'"
                  class="text-[11px] studio-badge-warn p-2 rounded"
                >
                  Catatan: Brief mengunci audio live asli 100%; pemotongan salah ucap otomatis dilewati saat render demi melindungi payout.
                </p>

                <p v-else-if="vid.transcript?.mode !== 'stt_word_level'" class="text-[11px] studio-muted">
                  Klik <strong>Transkrip Kata (AI)</strong> di atas terlebih dahulu agar sistem bisa memindai gagap, salah mulai, atau pengulangan kalimat secara gratis di lokal.
                </p>

                <template v-else-if="vid.audioDiagnostic?.retakeAudit">
                  <p v-if="vid.audioDiagnostic.retakeAudit.candidates.length === 0" class="text-[11px] studio-badge-ok p-2 rounded">
                    Bersih! Tidak ditemukan kandidat salah ucap atau retake dari {{ vid.audioDiagnostic.retakeAudit.totalWordsScanned }} kata.
                  </p>
                  <div v-else class="space-y-2">
                    <div class="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                      <label
                        v-for="cand in vid.audioDiagnostic.retakeAudit.candidates"
                        :key="cand.id"
                        class="flex items-start gap-2 p-2 rounded cursor-pointer"
                        style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
                      >
                        <input
                          type="checkbox"
                          :checked="getSelectedRetakeIds(vid).includes(cand.id)"
                          class="mt-0.5 w-4 h-4 shrink-0"
                          @change="toggleRetakeCandidate(vid, cand.id, ($event.target as HTMLInputElement).checked)"
                        />
                        <div class="min-w-0 flex-1 space-y-0.5">
                          <div class="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                            <span class="px-1.5 py-0.5 rounded font-bold studio-badge-warn">{{ retakeTypeLabel(cand.type) }}</span>
                            <span>{{ formatDuration(cand.startSec) }} - {{ formatDuration(cand.endSec) }} ({{ cand.durationSec }}s)</span>
                            <span v-if="cand.confidence === 'low'" class="studio-muted">(Cek Penekanan)</span>
                          </div>
                          <p class="text-[11px]">
                            <strong class="text-rose-500">Buang:</strong> "{{ cand.removesText }}"
                            <span class="studio-muted"> -> </span>
                            <strong class="text-emerald-600">Simpan:</strong> "{{ cand.keepsText }}"
                          </p>
                          <p class="text-[10px] studio-muted">{{ cand.reason }}</p>
                        </div>
                      </label>
                    </div>
                    <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span class="text-[11px] studio-muted font-mono">
                        Tersimpan: {{ vid.audioDiagnostic.retakeAudit.approvedCutIds.length }}/{{ vid.audioDiagnostic.retakeAudit.candidates.length }} potongan
                      </span>
                      <button
                        type="button"
                        class="studio-btn-primary text-xs !min-h-[34px] !px-3"
                        :disabled="savingRetakesId === vid.id"
                        @click="handleSaveRetakeCuts(vid)"
                      >
                        <span>
                          {{ savingRetakesId === vid.id ? 'Menyimpan...' : `Simpan ${getSelectedRetakeIds(vid).length} Potongan Disetujui` }}
                        </span>
                      </button>
                    </div>
                  </div>
                </template>
              </div>
            </article>
          </div>

          <!-- Supporting Assets (Watermark / Outro / B-Roll) -->
          <div v-if="supportingAssets.length > 0" class="space-y-2 pt-2" style="border-top: 1px solid var(--border-color);">
            <h3 class="studio-heading text-sm font-bold">Supporting Assets ({{ supportingAssets.length }})</h3>
            <div class="space-y-2">
              <div
                v-for="ast in supportingAssets"
                :key="ast.id"
                class="p-2.5 rounded flex items-center justify-between gap-2 text-xs"
                style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
              >
                <div class="flex items-center gap-2 min-w-0">
                  <ImageIcon class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
                  <span class="font-semibold truncate">{{ ast.originalFilename }}</span>
                  <span class="font-mono uppercase text-[10px] px-1.5 py-0.5 rounded studio-badge-ok">{{ ast.assetType }}</span>
                </div>
                <button type="button" class="studio-btn-secondary" aria-label="Hapus asset" @click="handleDeleteMedia(ast.id)">
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- TAHAP 3: TARGET AUDIENCE MATRIX & MULTI-VARIANT GENERATOR -->
      <div v-if="detail" data-tour="studio-target-generator">
        <TargetGeneratorPanel
          :campaign-id="detail.id"
          :has-raw-video="rawVideos.length > 0"
          :raw-video-count="rawVideos.length"
          :watermarks="watermarkAssets"
          :brief-rulebook="detail.brief?.rulebook ?? null"
        />
      </div>

      <!-- MEMORI CAMPAIGN 70/30 & BULK IMPORT CSV YOUTUBE STUDIO (M22) -->
      <CampaignMemoryPanel v-if="detail" :campaign-id="detail.id" />

      <!-- RIWAYAT BATCH GENERATE -->
      <section v-if="detail && detail.batches.length > 0" data-tour="studio-batch-history" class="studio-card p-5 space-y-3">
        <h2 class="studio-heading text-base font-bold">Riwayat Batch Generate ({{ detail.batches.length }})</h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <NuxtLink
            v-for="b in detail.batches"
            :key="b.id"
            :to="`/campaigns/${detail.id}/batches/${b.id}`"
            class="p-3.5 rounded flex items-center justify-between gap-2 transition-colors"
            style="background: var(--bg-elevated); border: var(--border-width) solid var(--border-color);"
          >
            <div class="text-xs space-y-0.5">
              <p class="font-bold">{{ b.requestedCount }} Variasi ({{ b.batchDiversityMode }})</p>
              <p class="font-mono text-[11px] studio-muted">{{ new Date(b.createdAt).toLocaleString('id-ID') }}</p>
            </div>
            <span
              class="px-2 py-0.5 rounded text-[11px] font-semibold uppercase"
              :class="b.status === 'completed' ? 'studio-badge-ok' : b.status === 'failed' ? 'studio-badge-err' : 'studio-badge-warn'"
            >
              {{ b.status }}
            </span>
          </NuxtLink>
        </div>
      </section>
    </div>
  </StudioShell>
</template>
