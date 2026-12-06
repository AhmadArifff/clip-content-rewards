<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type {
  BriefAiVisualPolicy,
  CinemaColorGrade,
  DeviceFeasibilityReport,
  GenerateMusicStoryboardInput,
  MusicAudioSourceMode,
  MusicBeatGrid,
  MusicGenerationReceipt,
  MusicHookCaptionKit,
  MusicOutputAudioMode,
  MusicProjectEngineTier,
  MusicRenderJobState,
  MusicShotAsset,
  MusicStoryboard,
  RenderMusicProjectInput
} from '@clip/shared';
import {
  Music2,
  Plus,
  Trash2,
  Upload,
  Activity,
  AudioWaveform,
  Volume2,
  VolumeX,
  Link2
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import DeviceFeasibilityPanel from '~/components/music/DeviceFeasibilityPanel.vue';
import MusicStoryboardPanel from '~/components/music/MusicStoryboardPanel.vue';
import MusicVisualRenderPanel from '~/components/music/MusicVisualRenderPanel.vue';
import MusicAiBridgeAndTtsPanel from '~/components/music/MusicAiBridgeAndTtsPanel.vue';
import { apiRequest } from '~/composables/useApi';
import { useThemeCopy } from '~/composables/useThemeCopy';

interface CampaignOption {
  id: string;
  title: string;
  status: string;
}

interface MusicProjectItem {
  id: string;
  campaignId: string | null;
  campaignTitle: string | null;
  title: string;
  selectedEngineTier: MusicProjectEngineTier;
  audioSourceMode: MusicAudioSourceMode;
  outputAudioMode: MusicOutputAudioMode;
  aiVisualPolicy: BriefAiVisualPolicy;
  audioFilePath: string | null;
  audioOriginalName: string | null;
  audioDurationSec: number | null;
  officialSoundUrl: string | null;
  songTitle: string | null;
  artistName: string | null;
  genre: string | null;
  mood: string | null;
  bpm: number;
  lyricsText: string | null;
  beatGrid: MusicBeatGrid | null;
  storyboard: MusicStoryboard | null;
  hookCaptionKit: MusicHookCaptionKit | null;
  shotAssets: MusicShotAsset[];
  audioStartOffsetSec: number;
  colorGradePreset: CinemaColorGrade;
  lastRenderedClipId: string | null;
  lastOutputVideoPath: string | null;
  lastCoverImagePath: string | null;
  lastRenderDurationMs: number | null;
  lastRenderError: string | null;
  generationReceipts: MusicGenerationReceipt[];
  voiceoverFilePath: string | null;
  voiceoverScriptText: string | null;
  voiceoverProvider: string | null;
  voiceoverEnabled: boolean;
  renderState: MusicRenderJobState;
  status: string;
  createdAt: string;
  updatedAt: string;
}

const route = useRoute();
const copy = useThemeCopy();

const notice = ref<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);
const campaigns = ref<CampaignOption[]>([]);
const projects = ref<MusicProjectItem[]>([]);
const activeProjectId = ref<string | null>(null);

const feasibilityReport = ref<DeviceFeasibilityReport | null>(null);
const loadingDevice = ref(false);
const loadingAiAdvice = ref(false);

const creatingProject = ref(false);
const savingMeta = ref(false);
const uploadingAudio = ref(false);
const analyzingAudio = ref(false);
const generatingStoryboard = ref(false);
const savingStoryboard = ref(false);
const uploadingAsset = ref(false);
const startingRender = ref(false);
const previewCacheBust = ref(Date.now());
let renderPollTimer: ReturnType<typeof setInterval> | null = null;

// Form proyek baru
const newTitle = ref('');
const newCampaignId = ref<string>('');
const newAudioSourceMode = ref<MusicAudioSourceMode>('uploaded_audio');

// Form proyek aktif
const editTitle = ref('');
const editCampaignId = ref<string>('');
const editSelectedTier = ref<MusicProjectEngineTier>('option_a_cpu');
const editAudioSourceMode = ref<MusicAudioSourceMode>('uploaded_audio');
const editOutputAudioMode = ref<MusicOutputAudioMode>('keep_song_100');
const editAiPolicy = ref<BriefAiVisualPolicy>('allowed');
const editSongTitle = ref('');
const editArtistName = ref('');
const editGenre = ref('');
const editMood = ref('');
const editBpm = ref(120);
const editDurationManual = ref(20);
const editOfficialSoundUrl = ref('');
const editLyricsText = ref('');
const requestTranscribeStt = ref(false);

const activeProject = computed(() => projects.value.find((p) => p.id === activeProjectId.value) ?? null);

function syncProjectForm(project: MusicProjectItem | null) {
  if (!project) return;
  editTitle.value = project.title;
  editCampaignId.value = project.campaignId ?? '';
  editSelectedTier.value = project.selectedEngineTier;
  editAudioSourceMode.value = project.audioSourceMode;
  editOutputAudioMode.value = project.outputAudioMode;
  editAiPolicy.value = project.aiVisualPolicy;
  editSongTitle.value = project.songTitle ?? '';
  editArtistName.value = project.artistName ?? '';
  editGenre.value = project.genre ?? '';
  editMood.value = project.mood ?? '';
  editBpm.value = project.bpm || 120;
  editDurationManual.value = Math.round(project.audioDurationSec ?? 20);
  editOfficialSoundUrl.value = project.officialSoundUrl ?? '';
  editLyricsText.value = project.lyricsText ?? '';
}

watch(activeProject, (p) => {
  syncProjectForm(p);
});

async function loadDeviceReadiness(forceRefresh = false) {
  loadingDevice.value = true;
  try {
    const query = new URLSearchParams();
    if (forceRefresh) query.set('refresh', '1');
    const linkedCid = activeProject.value?.campaignId || newCampaignId.value || String(route.query.campaignId ?? '');
    if (linkedCid) query.set('campaignId', linkedCid);
    if (activeProject.value?.aiVisualPolicy) {
      query.set('aiVisualPolicy', activeProject.value.aiVisualPolicy);
    }
    const qs = query.toString() ? `?${query.toString()}` : '';
    const res = await apiRequest<DeviceFeasibilityReport>(`/api/music-studio/device-readiness${qs}`);
    feasibilityReport.value = res.data;
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memindai kesiapan perangkat.' };
  } finally {
    loadingDevice.value = false;
  }
}

async function handleRequestAiFeasibility() {
  loadingAiAdvice.value = true;
  notice.value = null;
  try {
    const linkedCid = activeProject.value?.campaignId || newCampaignId.value || undefined;
    const res = await apiRequest<DeviceFeasibilityReport>('/api/music-studio/device-readiness/ai-advice', {
      method: 'POST',
      body: JSON.stringify({
        forceRefresh: false,
        campaignId: linkedCid,
        aiVisualPolicy: editAiPolicy.value
      })
    });
    feasibilityReport.value = res.data;
    notice.value = {
      type: res.data?.aiEnhanced ? 'ok' : 'warn',
      text: res.data?.aiEnhanced
        ? `Penjelasan mendalam AI berhasil disusun oleh ${res.data.aiProviderLabel}.`
        : 'Kunci AI (Otak Analisis) belum aktif; menampilkan hasil analisis hardware deterministik.'
    };
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal meminta analisis AI.' };
  } finally {
    loadingAiAdvice.value = false;
  }
}

async function loadInitialData() {
  const queryCampaignId = String(route.query.campaignId ?? '').trim();
  if (queryCampaignId) {
    newCampaignId.value = queryCampaignId;
  }

  try {
    const [campRes, projRes] = await Promise.all([
      apiRequest<CampaignOption[]>('/api/campaigns').catch(() => ({ data: [] as CampaignOption[] })),
      apiRequest<MusicProjectItem[]>('/api/music-studio/projects')
    ]);
    campaigns.value = campRes.data ?? [];
    projects.value = projRes.data ?? [];

    if (queryCampaignId) {
      const matchedCamp = campaigns.value.find((c) => c.id === queryCampaignId);
      if (matchedCamp && !newTitle.value) {
        newTitle.value = `Klip Musik - ${matchedCamp.title}`;
      }
      const matchedProj = projects.value.find((p) => p.campaignId === queryCampaignId);
      if (matchedProj) {
        activeProjectId.value = matchedProj.id;
      } else if (projects.value.length > 0) {
        activeProjectId.value = projects.value[0].id;
      }
    } else if (projects.value.length > 0 && !activeProjectId.value) {
      activeProjectId.value = projects.value[0].id;
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat daftar proyek studio musik.' };
  }

  await loadDeviceReadiness(false);

  // Lanjutkan polling progres secara otomatis jika halaman direfresh saat render sedang berjalan
  const active = projects.value.find((p) => p.id === activeProjectId.value);
  if (active && (active.renderState?.status === 'queued' || active.renderState?.status === 'rendering')) {
    startRenderPolling(active.id);
  }
}

onMounted(() => {
  loadInitialData();
});

onUnmounted(() => {
  stopRenderPolling();
});

function stopRenderPolling() {
  if (renderPollTimer) {
    clearInterval(renderPollTimer);
    renderPollTimer = null;
  }
}

function startRenderPolling(projectId: string) {
  stopRenderPolling();
  renderPollTimer = setInterval(async () => {
    try {
      const res = await apiRequest<MusicRenderJobState>(`/api/music-studio/projects/${projectId}/render-status`);
      if (!res.data) return;
      const idx = projects.value.findIndex((p) => p.id === projectId);
      if (idx >= 0) {
        projects.value[idx] = {
          ...projects.value[idx],
          renderState: res.data,
          lastRenderedClipId: res.data.clipId ?? projects.value[idx].lastRenderedClipId,
          lastOutputVideoPath: res.data.outputVideoPath ?? projects.value[idx].lastOutputVideoPath,
          lastCoverImagePath: res.data.coverImagePath ?? projects.value[idx].lastCoverImagePath,
          lastRenderDurationMs: res.data.renderDurationMs ?? projects.value[idx].lastRenderDurationMs,
          lastRenderError: res.data.errorMessage ?? null
        };
      }
      if (res.data.status === 'completed' || res.data.status === 'failed') {
        stopRenderPolling();
        previewCacheBust.value = Date.now();
        if (res.data.status === 'completed') {
          notice.value = {
            type: 'ok',
            text: `${res.data.stageLabel}. Klik "Buka di Clip Inspector" untuk melihat Skor Viral, Upload Playbook & Autopsi.`
          };
        } else {
          notice.value = {
            type: 'err',
            text: res.data.errorMessage || 'Render video musik gagal.'
          };
        }
      }
    } catch {
      stopRenderPolling();
    }
  }, 1500);
}

async function handleUploadVisualAssets(files: File[]) {
  if (!activeProject.value || files.length === 0) return;
  uploadingAsset.value = true;
  notice.value = null;
  let uploadedCount = 0;
  try {
    for (const file of files) {
      const form = new FormData();
      form.append('asset', file);
      const resp = await fetch(`/api/music-studio/projects/${activeProject.value.id}/assets`, {
        method: 'POST',
        credentials: 'include',
        body: form
      });
      const payload = await resp.json();
      if (!resp.ok || !payload.success) {
        throw new Error(payload.error?.message || `Gagal mengunggah ${file.name}.`);
      }
      replaceProjectInList(payload.data);
      uploadedCount += 1;
    }
    notice.value = {
      type: 'ok',
      text: `${uploadedCount} aset visual berhasil diunggah dan siap dipakai mesin render.`
    };
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal mengunggah aset visual.' };
  } finally {
    uploadingAsset.value = false;
  }
}

async function handleAssignVisualAsset(payload: { assetId: string; assignedShotIndex: number | null }) {
  if (!activeProject.value) return;
  try {
    const res = await apiRequest<MusicProjectItem>(
      `/api/music-studio/projects/${activeProject.value.id}/assets/assign`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload)
      }
    );
    if (res.data) {
      replaceProjectInList(res.data);
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memetakan aset ke shot.' };
  }
}

async function handleDeleteVisualAsset(assetId: string) {
  if (!activeProject.value) return;
  try {
    const res = await apiRequest<MusicProjectItem>(
      `/api/music-studio/projects/${activeProject.value.id}/assets/${assetId}`,
      { method: 'DELETE' }
    );
    if (res.data) {
      replaceProjectInList(res.data);
      notice.value = { type: 'ok', text: 'Aset visual berhasil dihapus dari proyek.' };
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus aset visual.' };
  }
}

async function handleStartMusicRender(payload: RenderMusicProjectInput) {
  if (!activeProject.value) return;
  startingRender.value = true;
  notice.value = null;
  try {
    await handleSaveProjectMeta(true);
    const projectId = activeProject.value.id;
    const res = await apiRequest<{ renderState: MusicRenderJobState }>(
      `/api/music-studio/projects/${projectId}/render`,
      {
        method: 'POST',
        body: JSON.stringify(payload)
      }
    );
    if (res.data?.renderState) {
      const idx = projects.value.findIndex((p) => p.id === projectId);
      if (idx >= 0) {
        projects.value[idx] = { ...projects.value[idx], renderState: res.data.renderState };
      }
      startRenderPolling(projectId);
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memulai render video musik.' };
  } finally {
    startingRender.value = false;
  }
}

async function handleCreateProject() {
  if (!newTitle.value.trim()) {
    notice.value = { type: 'err', text: 'Isi nama proyek musik terlebih dahulu.' };
    return;
  }
  creatingProject.value = true;
  notice.value = null;
  try {
    const res = await apiRequest<MusicProjectItem>('/api/music-studio/projects', {
      method: 'POST',
      body: JSON.stringify({
        title: newTitle.value.trim(),
        campaignId: newCampaignId.value || null,
        audioSourceMode: newAudioSourceMode.value,
        outputAudioMode: newAudioSourceMode.value === 'official_sound_manual' ? 'mute_for_official_sound' : 'keep_song_100'
      })
    });
    if (res.data) {
      projects.value.unshift(res.data);
      activeProjectId.value = res.data.id;
      newTitle.value = '';
      notice.value = { type: 'ok', text: `Proyek "${res.data.title}" berhasil dibuat.` };
      await loadDeviceReadiness(false);
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal membuat proyek studio musik.' };
  } finally {
    creatingProject.value = false;
  }
}

function replaceProjectInList(updated: MusicProjectItem) {
  const idx = projects.value.findIndex((p) => p.id === updated.id);
  if (idx >= 0) {
    projects.value[idx] = updated;
  } else {
    projects.value.unshift(updated);
  }
  syncProjectForm(updated);
}

async function handleSaveProjectMeta(silent = false) {
  if (!activeProject.value) return;
  savingMeta.value = true;
  if (!silent) {
    notice.value = null;
  }
  try {
    const res = await apiRequest<MusicProjectItem>(`/api/music-studio/projects/${activeProject.value.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: editTitle.value.trim() || activeProject.value.title,
        campaignId: editCampaignId.value || null,
        selectedEngineTier: editSelectedTier.value,
        audioSourceMode: editAudioSourceMode.value,
        outputAudioMode: editOutputAudioMode.value,
        aiVisualPolicy: editAiPolicy.value,
        songTitle: editSongTitle.value.trim() || null,
        artistName: editArtistName.value.trim() || null,
        genre: editGenre.value.trim() || null,
        mood: editMood.value.trim() || null,
        bpm: Number(editBpm.value) || 120,
        officialSoundUrl: editOfficialSoundUrl.value.trim() || null,
        lyricsText: editLyricsText.value || null
      })
    });
    if (res.data) {
      replaceProjectInList(res.data);
      if (!silent) {
        notice.value = { type: 'ok', text: 'Pengaturan proyek lagu tersimpan.' };
        await loadDeviceReadiness(false);
      }
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan proyek.' };
  } finally {
    savingMeta.value = false;
  }
}

async function handleSelectEngineTier(tier: MusicProjectEngineTier) {
  editSelectedTier.value = tier;
  if (activeProject.value) {
    await handleSaveProjectMeta();
  }
}

async function handleAudioFileChange(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !activeProject.value) return;

  uploadingAudio.value = true;
  notice.value = null;
  try {
    const form = new FormData();
    form.append('audio', file);
    const resp = await fetch(`/api/music-studio/projects/${activeProject.value.id}/audio`, {
      method: 'POST',
      credentials: 'include',
      body: form
    });
    const payload = await resp.json();
    if (!resp.ok || !payload.success) {
      throw new Error(payload.error?.message || 'Gagal mengunggah berkas audio.');
    }
    replaceProjectInList(payload.data);
    notice.value = {
      type: 'ok',
      text: `Audio "${file.name}" diunggah & Beat Grid otomatis terdeteksi (${payload.data.bpm} BPM).`
    };
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal memproses berkas audio.' };
  } finally {
    uploadingAudio.value = false;
    input.value = '';
  }
}

async function handleAnalyzeBeatGrid() {
  if (!activeProject.value) return;
  analyzingAudio.value = true;
  notice.value = null;
  try {
    // Simpan metadata terbaru dulu agar BPM/lirik/mode audio selalu sinkron
    await handleSaveProjectMeta(true);
    const res = await apiRequest<{ project: MusicProjectItem; transcriptNote: string }>(
      `/api/music-studio/projects/${activeProject.value.id}/analyze-audio`,
      {
        method: 'POST',
        body: JSON.stringify({
          bpm: Number(editBpm.value) || 120,
          durationSec: Number(editDurationManual.value) || 20,
          lyricsText: editLyricsText.value,
          genre: editGenre.value.trim() || undefined,
          mood: editMood.value.trim() || undefined,
          transcribeAudio: requestTranscribeStt.value
        })
      }
    );
    if (res.data?.project) {
      replaceProjectInList(res.data.project);
      notice.value = {
        type: 'ok',
        text: `Beat Grid diperbarui (${res.data.project.bpm} BPM, ${res.data.project.beatGrid?.sections.length ?? 0} bagian lagu). ${res.data.transcriptNote || ''}`
      };
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menganalisis ritme & struktur lagu.' };
  } finally {
    analyzingAudio.value = false;
  }
}

async function handleGenerateStoryboard(payload: GenerateMusicStoryboardInput) {
  if (!activeProject.value) return;
  generatingStoryboard.value = true;
  notice.value = null;
  try {
    await handleSaveProjectMeta(true);
    const res = await apiRequest<MusicProjectItem>(
      `/api/music-studio/projects/${activeProject.value.id}/generate-storyboard`,
      {
        method: 'POST',
        body: JSON.stringify(payload)
      }
    );
    if (res.data) {
      replaceProjectInList(res.data);
      notice.value = {
        type: 'ok',
        text: `Storyboard ${res.data.storyboard?.shots.length ?? 0} adegan terkunci beat & Hook/Caption Kit berhasil disusun.`
      };
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menyusun storyboard semantik.' };
  } finally {
    generatingStoryboard.value = false;
  }
}

async function handleSaveStoryboard(payload: { storyboard: MusicStoryboard; hookCaptionKit?: MusicHookCaptionKit }) {
  if (!activeProject.value) return;
  savingStoryboard.value = true;
  notice.value = null;
  try {
    const res = await apiRequest<MusicProjectItem>(
      `/api/music-studio/projects/${activeProject.value.id}/storyboard`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload)
      }
    );
    if (res.data) {
      replaceProjectInList(res.data);
      notice.value = { type: 'ok', text: 'Perubahan storyboard & hasil lint caption berhasil disimpan.' };
    }
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan storyboard.' };
  } finally {
    savingStoryboard.value = false;
  }
}

async function handleDeleteProject(projectId: string) {
  if (!confirm('Hapus proyek studio musik ini beserta berkas audio lokalnya?')) return;
  try {
    await apiRequest(`/api/music-studio/projects/${projectId}`, { method: 'DELETE' });
    projects.value = projects.value.filter((p) => p.id !== projectId);
    if (activeProjectId.value === projectId) {
      activeProjectId.value = projects.value[0]?.id ?? null;
    }
    notice.value = { type: 'ok', text: 'Proyek studio musik berhasil dihapus.' };
  } catch (err) {
    notice.value = { type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus proyek.' };
  }
}
</script>

<template>
  <StudioShell :title="copy.musicStudioTitle" :subtitle="copy.musicStudioSubtitle">
    <div class="space-y-5">
      <!-- Notifikasi Global -->
      <div
        v-if="notice"
        class="p-3 rounded text-xs font-medium"
        :class="notice.type === 'ok' ? 'studio-badge-ok' : notice.type === 'warn' ? 'studio-badge-warn' : 'studio-badge-err'"
      >
        {{ notice.text }}
      </div>

      <!-- PANEL 1: Device Readiness Profiler & AI Feasibility Advisor -->
      <div data-tour="music-feasibility">
        <DeviceFeasibilityPanel
          :report="feasibilityReport"
          :loading="loadingDevice"
          :ai-loading="loadingAiAdvice"
          :selected-tier="editSelectedTier"
          @refresh="loadDeviceReadiness(true)"
          @request-ai="handleRequestAiFeasibility"
          @select-tier="handleSelectEngineTier"
        />
      </div>

      <!-- PANEL 2 (Kiri) & PANEL 3 (Kanan): Proyek Lagu + Beat Grid | Storyboard & Hook Kit -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <!-- PANEL 2: Manajemen Proyek, Input Audio / Official Sound & Beat Grid -->
        <div class="xl:col-span-5 space-y-4">
          <!-- Buat Proyek Baru -->
          <div data-tour="music-project-card" class="studio-card p-4 space-y-3">
            <h2 class="studio-heading text-sm font-bold flex items-center gap-2">
              <Music2 class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
              <span>Proyek Studio Musik</span>
            </h2>

            <form class="space-y-2.5" @submit.prevent="handleCreateProject">
              <input
                v-model="newTitle"
                type="text"
                placeholder="Nama proyek baru (misal: Seeding Lagu Indie Senja)"
                class="studio-input text-xs"
              />
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select v-model="newCampaignId" class="studio-input text-xs">
                  <option value="">Mandiri (Tanpa Campaign)</option>
                  <option v-for="c in campaigns" :key="c.id" :value="c.id">Campaign: {{ c.title }}</option>
                </select>
                <select v-model="newAudioSourceMode" class="studio-input text-xs">
                  <option value="uploaded_audio">Mode: Upload File Lagu</option>
                  <option value="official_sound_manual">Mode: Official Sound + Lirik</option>
                </select>
              </div>
              <button type="submit" class="studio-btn-primary w-full text-xs py-2" :disabled="creatingProject">
                <Plus class="w-4 h-4" />
                <span>{{ creatingProject ? 'Membuat...' : 'Buat Proyek Baru' }}</span>
              </button>
            </form>

            <!-- Daftar Proyek Tersimpan -->
            <div v-if="projects.length > 0" class="space-y-1.5 pt-2" style="border-top: 1px solid var(--border-color);">
              <p class="text-[11px] font-mono uppercase studio-muted">Proyek Tersimpan ({{ projects.length }})</p>
              <div class="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                <div
                  v-for="p in projects"
                  :key="p.id"
                  class="p-2.5 rounded flex items-center justify-between gap-2 cursor-pointer text-xs"
                  :style="
                    p.id === activeProjectId
                      ? { background: 'var(--accent-soft-bg)', color: 'var(--accent-soft-fg)', border: '1px solid var(--accent-bg)' }
                      : { background: 'var(--bg-elevated)', border: '1px solid var(--border-color)' }
                  "
                  @click="activeProjectId = p.id"
                >
                  <div class="min-w-0">
                    <p class="font-bold truncate">{{ p.title }}</p>
                    <p class="text-[10px] font-mono opacity-80 truncate">
                      {{ p.bpm }} BPM | {{ p.campaignTitle || 'Mandiri' }} | {{ p.status }}
                    </p>
                  </div>
                  <button
                    type="button"
                    class="p-1.5 rounded hover:opacity-80 shrink-0"
                    title="Hapus proyek"
                    @click.stop="handleDeleteProject(p.id)"
                  >
                    <Trash2 class="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Konfigurasi Audio, Lirik & Beat Grid Proyek Aktif -->
          <div v-if="activeProject" data-tour="music-audio-card" class="studio-card p-4 space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="studio-heading text-sm font-bold flex items-center gap-1.5">
                <AudioWaveform class="w-4 h-4" style="color: var(--accent-bg);" />
                <span>Sumber Audio, Lirik &amp; Beat Grid</span>
              </h3>
              <span class="px-2 py-0.5 rounded text-[10px] font-mono studio-badge-ok">
                {{ editBpm }} BPM
              </span>
            </div>

            <!-- Saklar Sumber Audio -->
            <div class="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                class="p-2 rounded font-semibold flex items-center justify-center gap-1.5"
                :class="editAudioSourceMode === 'uploaded_audio' ? 'studio-btn-primary' : 'studio-btn-secondary'"
                @click="editAudioSourceMode = 'uploaded_audio'"
              >
                <Upload class="w-3.5 h-3.5" />
                <span>Upload File Lagu</span>
              </button>
              <button
                type="button"
                class="p-2 rounded font-semibold flex items-center justify-center gap-1.5"
                :class="editAudioSourceMode === 'official_sound_manual' ? 'studio-btn-primary' : 'studio-btn-secondary'"
                @click="editAudioSourceMode = 'official_sound_manual'"
              >
                <Link2 class="w-3.5 h-3.5" />
                <span>Official Sound Manual</span>
              </button>
            </div>

            <!-- Upload Audio jika mode uploaded_audio -->
            <div
              v-if="editAudioSourceMode === 'uploaded_audio'"
              class="p-3 rounded space-y-2"
              style="background: var(--bg-elevated); border: 1px dashed var(--border-color);"
            >
              <label class="block text-xs font-semibold">
                Unggah Berkas Lagu (.mp3, .wav, .m4a, .mp4 - maks 150 MB)
              </label>
              <input
                type="file"
                accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,.mp4,.mov,audio/*,video/mp4"
                class="block w-full text-xs"
                :disabled="uploadingAudio"
                @change="handleAudioFileChange"
              />
              <p v-if="uploadingAudio" class="text-[11px] font-mono">Mengunggah &amp; memindai ketukan BPM lokal...</p>
              <p v-else-if="activeProject.audioOriginalName" class="text-[11px] font-mono studio-muted">
                File aktif: <strong>{{ activeProject.audioOriginalName }}</strong> ({{ activeProject.audioDurationSec ?? '-' }}s)
              </p>
            </div>

            <!-- Input Tautan Official Sound jika mode manual -->
            <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div class="space-y-1 sm:col-span-2">
                <label class="block text-[11px] font-semibold">Tautan Official Sound TikTok / Reels (Opsional)</label>
                <input
                  v-model="editOfficialSoundUrl"
                  type="text"
                  placeholder="https://www.tiktok.com/music/..."
                  class="studio-input text-xs"
                />
              </div>
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold">Durasi Target Lagu (detik)</label>
                <input v-model.number="editDurationManual" type="number" min="8" max="360" class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold">Perkiraan BPM Lagu</label>
                <input v-model.number="editBpm" type="number" min="55" max="200" class="studio-input text-xs" />
              </div>
            </div>

            <!-- Metadata Lagu & Lirik -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold">Judul Lagu</label>
                <input v-model="editSongTitle" type="text" placeholder="Contoh: Midnight Rain" class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold">Artis / Band</label>
                <input v-model="editArtistName" type="text" placeholder="Contoh: Indie Artist" class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold">Genre Musik</label>
                <input v-model="editGenre" type="text" placeholder="Folk Rock / Lo-Fi / Pop / Rap" class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold">Mood / Emosi Utama</label>
                <input v-model="editMood" type="text" placeholder="Nostalgic, Anthemic, Melancholic" class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold">Campaign Terhubung</label>
                <select v-model="editCampaignId" class="studio-input text-xs">
                  <option value="">Mandiri (Tanpa Campaign)</option>
                  <option v-for="c in campaigns" :key="c.id" :value="c.id">{{ c.title }}</option>
                </select>
              </div>
              <div class="space-y-1">
                <label class="block text-[11px] font-semibold">Kebijakan Visual AI Brief</label>
                <select v-model="editAiPolicy" class="studio-input text-xs">
                  <option value="allowed">Visual AI Diizinkan</option>
                  <option value="forbidden_no_ai">Dilarang Visual AI (Payout Guard)</option>
                </select>
              </div>
            </div>

            <!-- Saklar Ekspor Audio Final -->
            <div class="space-y-1">
              <p class="text-[11px] font-semibold">Mode Suara Output Final (Persiapan Render M24B)</p>
              <div class="grid grid-cols-2 gap-2 text-[11px]">
                <button
                  type="button"
                  class="p-2 rounded font-semibold flex items-center justify-center gap-1"
                  :class="editOutputAudioMode === 'keep_song_100' ? 'studio-btn-primary' : 'studio-btn-secondary'"
                  @click="editOutputAudioMode = 'keep_song_100'"
                >
                  <Volume2 class="w-3.5 h-3.5" />
                  <span>Audio Lagu 100%</span>
                </button>
                <button
                  type="button"
                  class="p-2 rounded font-semibold flex items-center justify-center gap-1"
                  :class="editOutputAudioMode === 'mute_for_official_sound' ? 'studio-btn-primary' : 'studio-btn-secondary'"
                  @click="editOutputAudioMode = 'mute_for_official_sound'"
                >
                  <VolumeX class="w-3.5 h-3.5" />
                  <span>Mute 0% (Official Sound)</span>
                </button>
              </div>
            </div>

            <div class="space-y-1">
              <label class="block text-[11px] font-semibold">Lirik Lagu / Potongan Baris Kunci</label>
              <textarea
                v-model="editLyricsText"
                rows="4"
                placeholder="Tempel lirik bagian verse/chorus yang ingin divisualisasikan (1 ide per baris)..."
                class="studio-input text-xs"
              />
              <label
                v-if="editAudioSourceMode === 'uploaded_audio' && activeProject.audioFilePath"
                class="flex items-center gap-2 text-[11px] studio-muted pt-1 cursor-pointer"
              >
                <input v-model="requestTranscribeStt" type="checkbox" />
                <span>Transkrip lirik otomatis dari file audio via BYOK STT (jika tersedia)</span>
              </label>
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="studio-btn-secondary flex-1 text-xs py-2"
                :disabled="savingMeta"
                @click="handleSaveProjectMeta(false)"
              >
                <span>{{ savingMeta ? 'Menyimpan...' : 'Simpan Info Lagu' }}</span>
              </button>
              <button
                type="button"
                class="studio-btn-primary flex-1 text-xs py-2"
                :disabled="analyzingAudio"
                @click="handleAnalyzeBeatGrid"
              >
                <Activity class="w-3.5 h-3.5" />
                <span>{{ analyzingAudio ? 'Memindai...' : 'Pindai BPM &amp; Struktur Lagu' }}</span>
              </button>
            </div>

            <!-- Visualisasi Beat Grid & Struktur Lagu -->
            <div
              v-if="activeProject.beatGrid"
              class="p-3 rounded space-y-2 text-xs"
              style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
            >
              <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <span class="font-bold">
                  Beat Grid: {{ activeProject.beatGrid.bpm }} BPM (1 Beat = {{ activeProject.beatGrid.beatIntervalSec }}s | 1 Bar = {{ activeProject.beatGrid.barDurationSec }}s)
                </span>
                <span class="studio-muted">
                  {{ activeProject.beatGrid.sourceMethod === 'ffmpeg_pcm_onset' ? 'FFmpeg Lokal' : 'BPM Manual' }}
                </span>
              </div>

              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="(sec, idx) in activeProject.beatGrid.sections"
                  :key="idx"
                  class="px-2 py-1 rounded text-[10px] font-mono"
                  :class="sec.energyLevel === 'peak' ? 'studio-badge-ok font-bold' : sec.energyLevel === 'high' ? 'studio-badge-warn' : ''"
                  :style="sec.energyLevel === 'peak' || sec.energyLevel === 'high' ? '' : 'background: var(--bg-surface); border: 1px solid var(--border-color);'"
                >
                  {{ sec.label }} ({{ sec.startSec }}s-{{ sec.endSec }}s)
                </span>
              </div>

              <p class="text-[11px] font-mono studio-muted">
                Puncak Energi (Detik): {{ activeProject.beatGrid.energyPeakSeconds.map((s) => `${s}s`).join(', ') }}
              </p>
            </div>
          </div>
        </div>

        <!-- PANEL 3: Editor Storyboard Semantik & Hook/Caption Linter -->
        <div class="xl:col-span-7">
          <MusicStoryboardPanel
            :project-id="activeProject?.id ?? null"
            :storyboard="activeProject?.storyboard ?? null"
            :hook-caption-kit="activeProject?.hookCaptionKit ?? null"
            :ai-visual-policy="editAiPolicy"
            :selected-engine-tier="editSelectedTier"
            :generating="generatingStoryboard"
            :saving="savingStoryboard"
            @generate="handleGenerateStoryboard"
            @save="handleSaveStoryboard"
          />
        </div>
      </div>

      <!-- PANEL 4: Aset Visual Per Shot, Render MP4 (Opsi A / B) & Preview 9:16 -->
      <MusicVisualRenderPanel
        :project-id="activeProject?.id ?? null"
        :storyboard="activeProject?.storyboard ?? null"
        :beat-grid="activeProject?.beatGrid ?? null"
        :shot-assets="activeProject?.shotAssets ?? []"
        :output-audio-mode="editOutputAudioMode"
        :has-uploaded-audio="Boolean(activeProject?.audioFilePath)"
        :audio-start-offset-sec="activeProject?.audioStartOffsetSec ?? 0"
        :color-grade-preset="activeProject?.colorGradePreset ?? 'cinematic_teal_orange'"
        :render-state="activeProject?.renderState ?? null"
        :last-rendered-clip-id="activeProject?.lastRenderedClipId ?? null"
        :last-output-video-path="activeProject?.lastOutputVideoPath ?? null"
        :uploading-asset="uploadingAsset"
        :starting-render="startingRender"
        :preview-cache-bust="previewCacheBust"
        @upload-assets="handleUploadVisualAssets"
        @assign-asset="handleAssignVisualAsset"
        @delete-asset="handleDeleteVisualAsset"
        @render="handleStartMusicRender"
      />
      <!-- PANEL 5: Jembatan Opsional AI Visual (Gratis/BYOK) & Narasi Voiceover TTS -->
      <MusicAiBridgeAndTtsPanel
        :project-id="activeProject?.id ?? null"
        :storyboard="activeProject?.storyboard ?? null"
        :ai-visual-policy="editAiPolicy"
        :generation-receipts="activeProject?.generationReceipts ?? []"
        :voiceover-file-path="activeProject?.voiceoverFilePath ?? null"
        :voiceover-script-text="activeProject?.voiceoverScriptText ?? null"
        :voiceover-provider="activeProject?.voiceoverProvider ?? null"
        :voiceover-enabled="Boolean(activeProject?.voiceoverEnabled)"
        @project-updated="(proj) => replaceProjectInList(proj as MusicProjectItem)"
        @notify="(n) => { notice = n; }"
      />
    </div>
  </StudioShell>
</template>
