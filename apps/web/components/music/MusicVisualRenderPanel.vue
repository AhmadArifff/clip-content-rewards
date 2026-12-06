<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type {
  CinemaColorGrade,
  MusicBeatGrid,
  MusicOutputAudioMode,
  MusicRenderJobState,
  MusicShotAsset,
  MusicStoryboard,
  MusicTransitionStyle,
  PlatformTarget,
  RenderMusicProjectInput,
  SfxPackMode,
  SfxPresetId
} from '@clip/shared';
import {
  Film,
  ImagePlus,
  Video,
  Trash2,
  Play,
  Download,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Volume2
} from 'lucide-vue-next';

const props = defineProps<{
  projectId: string | null;
  storyboard: MusicStoryboard | null;
  beatGrid: MusicBeatGrid | null;
  shotAssets: MusicShotAsset[];
  outputAudioMode: MusicOutputAudioMode;
  hasUploadedAudio: boolean;
  audioStartOffsetSec: number;
  colorGradePreset: CinemaColorGrade;
  renderState: MusicRenderJobState | null;
  lastRenderedClipId: string | null;
  lastOutputVideoPath: string | null;
  uploadingAsset: boolean;
  startingRender: boolean;
  previewCacheBust: number;
}>();

const emit = defineEmits<{
  (e: 'upload-assets', files: File[]): void;
  (e: 'assign-asset', payload: { assetId: string; assignedShotIndex: number | null }): void;
  (e: 'delete-asset', assetId: string): void;
  (e: 'render', payload: RenderMusicProjectInput): void;
}>();

const audioOffset = ref(0);
const colorGrade = ref<CinemaColorGrade>('cinematic_teal_orange');
const transitionStyle = ref<MusicTransitionStyle>('fade');
const burnInLyrics = ref(true);
const sfxPack = ref<SfxPackMode>('off');
const sfxVolume = ref(0.32);
const playingMusicSfx = ref<SfxPresetId | null>(null);
const saveToCampaignClip = ref(true);
const targetPlatform = ref<PlatformTarget>('tiktok');
const targetCountry = ref('ID');

const isMusicSfxLockedOff = computed(
  () => props.outputAudioMode === 'mute_for_official_sound' || !props.hasUploadedAudio
);

watch(isMusicSfxLockedOff, (locked) => {
  if (locked) sfxPack.value = 'off';
});

function playMusicSfxPreview(presetId: SfxPresetId) {
  if (typeof window === 'undefined') return;
  const audio = new Audio(`/api/sfx/preview/${presetId}`);
  playingMusicSfx.value = presetId;
  audio.onended = () => {
    if (playingMusicSfx.value === presetId) playingMusicSfx.value = null;
  };
  audio.onerror = () => {
    if (playingMusicSfx.value === presetId) playingMusicSfx.value = null;
  };
  void audio.play().catch(() => {
    if (playingMusicSfx.value === presetId) playingMusicSfx.value = null;
  });
}

watch(
  () => props.audioStartOffsetSec,
  (v) => {
    audioOffset.value = Number(v ?? 0);
  },
  { immediate: true }
);

watch(
  () => props.colorGradePreset,
  (v) => {
    if (v) colorGrade.value = v;
  },
  { immediate: true }
);

const isRenderingNow = computed(() => {
  const st = props.renderState?.status;
  return props.startingRender || st === 'queued' || st === 'rendering';
});

const hasRenderedVideo = computed(() =>
  Boolean(props.projectId && (props.lastOutputVideoPath || props.renderState?.outputVideoPath))
);

const effectiveClipId = computed(() => props.renderState?.clipId || props.lastRenderedClipId || null);

const previewVideoUrl = computed(() => {
  if (!props.projectId || !hasRenderedVideo.value) return '';
  return `/api/music-studio/projects/${props.projectId}/preview-video?v=${props.previewCacheBust}`;
});

const previewCoverUrl = computed(() => {
  if (!props.projectId || !hasRenderedVideo.value) return '';
  return `/api/music-studio/projects/${props.projectId}/preview-cover?v=${props.previewCacheBust}`;
});

const downloadVideoUrl = computed(() => {
  if (!props.projectId || !hasRenderedVideo.value) return '';
  return `/api/music-studio/projects/${props.projectId}/preview-video?download=1`;
});

const downloadCoverUrl = computed(() => {
  if (!props.projectId || !hasRenderedVideo.value) return '';
  return `/api/music-studio/projects/${props.projectId}/preview-cover?download=1`;
});

const shotRenderPlanPreview = computed(() => {
  if (!props.storyboard) return [];
  const pool = props.shotAssets.filter((a) => a.assignedShotIndex === null);
  return props.storyboard.shots.map((shot) => {
    const exact = props.shotAssets.find((a) => a.assignedShotIndex === shot.shotIndex);
    let chosen: MusicShotAsset | null = exact ?? null;
    if (!chosen && pool.length > 0) {
      if (shot.suggestedAssetSource === 'still_25d') {
        const imgs = pool.filter((a) => a.kind === 'image');
        chosen = imgs.length > 0 ? imgs[(shot.shotIndex - 1) % imgs.length] : pool[(shot.shotIndex - 1) % pool.length];
      } else if (shot.suggestedAssetSource === 'stock_broll') {
        const vids = pool.filter((a) => a.kind === 'video');
        chosen = vids.length > 0 ? vids[(shot.shotIndex - 1) % vids.length] : pool[(shot.shotIndex - 1) % pool.length];
      } else {
        chosen = pool[(shot.shotIndex - 1) % pool.length];
      }
    }
    const modeLabel = !chosen
      ? 'Opsi A1: Code-Artistic Canvas ($0)'
      : chosen.kind === 'image'
        ? `Opsi B: Still-to-Film 2.5D (${chosen.originalName})`
        : `Opsi A2: Local B-Roll (${chosen.originalName})`;
    return {
      shotIndex: shot.shotIndex,
      sectionLabel: shot.sectionLabel,
      cameraMove: shot.cameraMove,
      modeLabel
    };
  });
});

function handleFilesPicked(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  if (files.length > 0) {
    emit('upload-assets', files);
  }
  input.value = '';
}

function handleAssignChange(assetId: string, ev: Event) {
  const raw = (ev.target as HTMLSelectElement).value;
  const parsed = raw === '' ? null : Number.parseInt(raw, 10);
  emit('assign-asset', {
    assetId,
    assignedShotIndex: parsed !== null && Number.isFinite(parsed) ? parsed : null
  });
}

function handleStartRender() {
  emit('render', {
    audioStartOffsetSec: Math.max(0, Number(audioOffset.value) || 0),
    colorGradePreset: colorGrade.value,
    transitionStyle: transitionStyle.value,
    burnInLyrics: burnInLyrics.value,
    sfxPack: isMusicSfxLockedOff.value ? 'off' : sfxPack.value,
    sfxVolume: sfxVolume.value,
    saveToCampaignClip: saveToCampaignClip.value,
    targetPlatform: targetPlatform.value,
    targetCountry: targetCountry.value
  });
}
</script>

<template>
  <section class="studio-card p-4 md:p-5 space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 class="studio-heading text-base font-bold flex items-center gap-2">
          <Film class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
          <span>Aset Visual Per Shot, Render MP4 Lokal (Opsi A &amp; B) &amp; Pratinjau 9:16</span>
        </h2>
        <p class="text-xs studio-muted mt-0.5">
          Unggah foto estetik (Opsi B: Kamera 2.5D hemat RAM) atau klip B-Roll lokal (Opsi A2), atau biarkan kosong untuk merender Opsi A1 Code-Artistic Canvas 100% gratis otomatis!
        </p>
      </div>
      <span
        v-if="renderState"
        class="px-2 py-0.5 rounded text-[10px] font-mono font-bold"
        :class="
          renderState.status === 'completed'
            ? 'studio-badge-ok'
            : renderState.status === 'failed'
              ? 'studio-badge-err'
              : renderState.status === 'rendering' || renderState.status === 'queued'
                ? 'studio-badge-warn'
                : ''
        "
        :style="renderState.status === 'idle' ? 'background: var(--bg-elevated); border: 1px solid var(--border-color);' : ''"
      >
        {{ renderState.status === 'completed' ? 'MP4 Siap' : renderState.status === 'rendering' ? `Merender ${renderState.progressPct}%` : renderState.status === 'queued' ? 'Antrean' : renderState.status === 'failed' ? 'Gagal' : 'Siap Render' }}
      </span>
    </div>

    <div v-if="!projectId || !storyboard" class="p-4 rounded text-xs studio-muted" style="background: var(--bg-elevated);">
      Susun Storyboard pada panel di atas terlebih dahulu untuk membuka mesin render MP4 1080x1920 Opsi A &amp; Opsi B.
    </div>

    <div v-else class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <!-- KIRI: Galeri Aset Visual & Konfigurasi Render -->
      <div class="xl:col-span-7 space-y-4">
        <!-- Upload Aset Visual Opsional -->
        <div
          class="p-3.5 rounded space-y-2.5"
          style="background: var(--bg-elevated); border: 1px dashed var(--border-color);"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="text-xs font-bold flex items-center gap-1.5">
              <ImagePlus class="w-4 h-4" style="color: var(--accent-bg);" />
              <span>Tambahkan Foto 2.5D (.jpg/.png/.webp) atau Video B-Roll (.mp4/.mov)</span>
            </label>
            <span class="text-[10px] font-mono studio-muted">{{ shotAssets.length }}/16 aset</span>
          </div>
          <input
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.webm,image/*,video/*"
            class="block w-full text-xs"
            :disabled="uploadingAsset || isRenderingNow"
            @change="handleFilesPicked"
          />
          <p v-if="uploadingAsset" class="text-[11px] font-mono">Memverifikasi &amp; menyimpan aset visual...</p>
          <p v-else class="text-[11px] studio-muted">
            Tips: Foto otomatis dianimasikan dengan gerak kamera 2.5D Shot-Director (skala aman 540x960 anti-lag RAM 8 GB). Shot tanpa aset otomatis memakai Opsi A1 Code-Artistic Canvas.
          </p>
        </div>

        <!-- Galeri Aset Terunggah -->
        <div v-if="shotAssets.length > 0" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div
            v-for="asset in shotAssets"
            :key="asset.id"
            class="p-2.5 rounded flex items-center gap-2.5 text-xs"
            style="background: var(--bg-surface); border: 1px solid var(--border-color);"
          >
            <div
              class="w-12 h-16 rounded overflow-hidden shrink-0 flex items-center justify-center"
              style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
            >
              <img
                v-if="asset.kind === 'image'"
                :src="`/api/music-studio/projects/${projectId}/assets/${asset.id}/file`"
                :alt="asset.originalName"
                class="w-full h-full object-cover"
              />
              <Video v-else class="w-5 h-5 studio-muted" />
            </div>

            <div class="min-w-0 flex-1 space-y-1">
              <p class="font-semibold truncate" :title="asset.originalName">{{ asset.originalName }}</p>
              <p class="text-[10px] font-mono studio-muted">
                {{ asset.kind === 'image' ? 'Foto 2.5D' : `B-Roll ${asset.durationSec ?? '-'}s` }} | {{ asset.width }}x{{ asset.height }}
              </p>
              <div class="flex items-center gap-1.5">
                <select
                  :value="asset.assignedShotIndex ?? ''"
                  class="studio-input text-[10px] py-1 px-1.5 flex-1"
                  :disabled="isRenderingNow"
                  @change="handleAssignChange(asset.id, $event)"
                >
                  <option value="">Auto-Pool (Otomatis)</option>
                  <option v-for="s in storyboard.shots" :key="s.shotIndex" :value="s.shotIndex">
                    Khusus Shot #{{ s.shotIndex }} ({{ s.sectionLabel }})
                  </option>
                </select>
                <button
                  type="button"
                  class="p-1.5 rounded hover:opacity-80"
                  title="Hapus aset"
                  :disabled="isRenderingNow"
                  @click="emit('delete-asset', asset.id)"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Ringkasan Rencana Mesin per Shot -->
        <div class="p-3 rounded space-y-1.5 text-[11px]" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <p class="font-bold flex items-center gap-1.5">
            <Sparkles class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
            <span>Peta Mesin Render Per Shot:</span>
          </p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <div
              v-for="plan in shotRenderPlanPreview"
              :key="plan.shotIndex"
              class="px-2 py-1.5 rounded font-mono text-[10px] truncate"
              style="background: var(--bg-surface); border: 1px solid var(--border-color);"
              :title="plan.modeLabel"
            >
              <strong>#{{ plan.shotIndex }} ({{ plan.sectionLabel }}):</strong> {{ plan.modeLabel }}
            </div>
          </div>
        </div>

        <!-- Pengaturan Render & Detik Mulai Lagu -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div class="space-y-1">
            <label for="ms-audio-offset" class="block text-[11px] font-semibold">
              Mulai Lagu di Detik (Offset Chorus)
            </label>
            <input
              id="ms-audio-offset"
              v-model.number="audioOffset"
              type="number"
              min="0"
              step="0.5"
              class="studio-input text-xs"
              :disabled="!hasUploadedAudio || outputAudioMode === 'mute_for_official_sound'"
            />
            <div
              v-if="hasUploadedAudio && outputAudioMode === 'keep_song_100' && beatGrid && beatGrid.energyPeakSeconds.length > 0"
              class="flex flex-wrap gap-1 pt-0.5"
            >
              <button
                type="button"
                class="px-1.5 py-0.5 rounded text-[10px] font-mono studio-btn-secondary"
                @click="audioOffset = 0"
              >
                0s
              </button>
              <button
                v-for="sec in beatGrid.energyPeakSeconds"
                :key="sec"
                type="button"
                class="px-1.5 py-0.5 rounded text-[10px] font-mono studio-btn-secondary"
                @click="audioOffset = sec"
              >
                Peak {{ sec }}s
              </button>
            </div>
          </div>

          <div class="space-y-1">
            <label for="ms-grade" class="block text-[11px] font-semibold">Preset Color Grading Film</label>
            <select id="ms-grade" v-model="colorGrade" class="studio-input text-xs">
              <option value="cinematic_teal_orange">Cinematic Teal &amp; Orange</option>
              <option value="warm_holiday_film">Warm Indie Film</option>
              <option value="viral_high_contrast">Viral High Contrast</option>
              <option value="moody_cinema">Moody Cinema Night</option>
              <option value="natural">Natural (Tanpa Grading)</option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="ms-trans" class="block text-[11px] font-semibold">Transisi Antar Beat (`xfade`)</label>
            <select id="ms-trans" v-model="transitionStyle" class="studio-input text-xs">
              <option value="fade">Fade Halus (Sinematik)</option>
              <option value="dissolve">Dissolve Dreamy</option>
              <option value="smoothleft">Smooth Slide Left</option>
              <option value="circleopen">Circle Reveal</option>
              <option value="cut">Hard Cut Tepat di Beat</option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div class="space-y-1">
              <label for="ms-plat" class="block text-[11px] font-semibold">Target Platform</label>
              <select id="ms-plat" v-model="targetPlatform" class="studio-input text-xs">
                <option value="tiktok">TikTok</option>
                <option value="instagram_reels">Instagram Reels</option>
                <option value="youtube_shorts">YouTube Shorts</option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="ms-country" class="block text-[11px] font-semibold">Negara Target</label>
              <select id="ms-country" v-model="targetCountry" class="studio-input text-xs">
                <option value="ID">Indonesia (ID)</option>
                <option value="US">United States (US)</option>
                <option value="UK">United Kingdom (UK)</option>
                <option value="MY">Malaysia (MY)</option>
                <option value="SG">Singapore (SG)</option>
                <option value="GLOBAL">Global (EN)</option>
              </select>
            </div>
          </div>
          <div class="space-y-1 sm:col-span-2">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <label for="ms-sfx-pack" class="block text-[11px] font-semibold">
                Efek Suara Transisi Beat (SFX Gratis Lokal)
              </label>
              <div class="flex flex-wrap items-center gap-1">
                <button
                  v-for="item in ([
                    { id: 'whoosh_transition', label: 'Whoosh' },
                    { id: 'cinematic_riser', label: 'Riser' },
                    { id: 'impact_boom', label: 'Boom' },
                    { id: 'camera_shutter', label: 'Shutter' }
                  ] as const)"
                  :key="item.id"
                  type="button"
                  class="px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 studio-btn-secondary"
                  @click="playMusicSfxPreview(item.id)"
                >
                  <Volume2 class="w-3 h-3" />
                  <span>{{ playingMusicSfx === item.id ? 'Diputar...' : item.label }}</span>
                </button>
              </div>
            </div>
            <select
              id="ms-sfx-pack"
              v-model="sfxPack"
              class="studio-input text-xs"
              :disabled="isMusicSfxLockedOff"
            >
              <option value="off">Mati (Audio Lagu Murni)</option>
              <option value="minimal_pro">Minimal Pro (Hook Pop + Whoosh di Beat)</option>
              <option value="energetic_shorts">Shorts Energik (Whoosh + Shutter + Tick)</option>
              <option value="cinematic_build">Sinematik Build (Riser + Impact Boom di Chorus)</option>
            </select>
            <p v-if="isMusicSfxLockedOff" class="text-[10px] studio-muted">
              Otomatis nonaktif pada mode Mute 0% (Official Sound) agar audio tetap hening (&lt; -60 dB).
            </p>
          </div>
        </div>

        <div class="space-y-1.5 text-xs">
          <label class="flex items-center gap-2 cursor-pointer">
            <input v-model="burnInLyrics" type="checkbox" />
            <span>Tampilkan Hook &amp; Lirik Sinkron pada Video (ASS Safe-Zone bebas emoji kotak)</span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input v-model="saveToCampaignClip" type="checkbox" />
            <span>Simpan otomatis sebagai Clip Campaign (mewarisi Skor Viral, Upload Playbook, Kritikus, Kalender &amp; ZIP)</span>
          </label>
          <p
            v-if="outputAudioMode === 'keep_song_100' && !hasUploadedAudio"
            class="p-2 rounded text-[11px] studio-badge-warn"
          >
            Catatan Audio: Mode suara diatur ke Audio Lagu 100%, namun belum ada berkas lagu yang diunggah. Render akan otomatis menghasilkan video Mute 0% (siap tempel Official Sound).
          </p>
        </div>

        <!-- Tombol Render Utama & Progress Bar -->
        <div class="space-y-2">
          <button
            type="button"
            class="studio-btn-primary w-full py-3 text-xs font-bold"
            :disabled="isRenderingNow"
            @click="handleStartRender"
          >
            <Loader2 v-if="isRenderingNow" class="w-4 h-4 animate-spin" />
            <Play v-else class="w-4 h-4" />
            <span>{{ isRenderingNow ? `Sedang Merender (${renderState?.progressPct ?? 10}%)...` : 'Render Video Sinematik 1080x1920 (Gratis Lokal)' }}</span>
          </button>

          <div
            v-if="renderState && (renderState.status === 'queued' || renderState.status === 'rendering')"
            class="space-y-1"
          >
            <div class="w-full h-2 rounded overflow-hidden" style="background: var(--bg-elevated);">
              <div
                class="h-full transition-all duration-300"
                :style="{ width: `${renderState.progressPct}%`, backgroundColor: 'var(--accent-bg)' }"
              />
            </div>
            <p class="text-[11px] font-mono studio-muted">{{ renderState.stageLabel }}</p>
          </div>

          <div
            v-if="renderState?.status === 'failed' && renderState.errorMessage"
            class="p-2.5 rounded text-xs studio-badge-err flex items-start gap-2"
          >
            <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" />
            <span>{{ renderState.errorMessage }}</span>
          </div>
        </div>
      </div>

      <!-- KANAN: Live 9:16 Video Player & Integrasi Clip Inspector -->
      <div class="xl:col-span-5">
        <div
          class="p-4 rounded space-y-3 flex flex-col items-center"
          style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
        >
          <p class="text-xs font-bold self-start">Pratinjau Video Musik 9:16 (1080x1920)</p>

          <template v-if="hasRenderedVideo">
            <video
              :key="previewVideoUrl"
              :src="previewVideoUrl"
              :poster="previewCoverUrl"
              controls
              playsinline
              class="w-full max-w-[260px] aspect-[9/16] rounded object-cover bg-black"
              style="border: 1px solid var(--border-color);"
            />

            <div class="w-full space-y-2 text-xs">
              <div class="p-2.5 rounded flex items-center gap-2 studio-badge-ok">
                <CheckCircle2 class="w-4 h-4 shrink-0" />
                <span class="truncate">{{ renderState?.stageLabel || 'Video MP4 siap tayang' }}</span>
              </div>

              <NuxtLink
                v-if="effectiveClipId"
                :to="`/clips/${effectiveClipId}`"
                class="studio-btn-primary w-full py-2.5 text-xs justify-center"
              >
                <ExternalLink class="w-3.5 h-3.5" />
                <span>Buka di Clip Inspector (Skor Viral, Playbook &amp; Autopsi)</span>
              </NuxtLink>

              <div class="grid grid-cols-2 gap-2">
                <a :href="downloadVideoUrl" class="studio-btn-secondary py-2 text-xs justify-center">
                  <Download class="w-3.5 h-3.5" />
                  <span>Unduh MP4</span>
                </a>
                <a :href="downloadCoverUrl" class="studio-btn-secondary py-2 text-xs justify-center">
                  <Download class="w-3.5 h-3.5" />
                  <span>Unduh Cover</span>
                </a>
              </div>
            </div>
          </template>

          <div v-else class="w-full py-12 px-4 text-center space-y-2 text-xs studio-muted">
            <Film class="w-8 h-8 mx-auto opacity-50" />
            <p class="font-semibold">Belum Ada Video MP4 Dirender</p>
            <p>
              Klik <strong>Render Video Sinematik 1080x1920</strong> di sebelah kiri untuk merakit video 9:16 lengkap dengan transisi beat, audio, dan sampul asli.
            </p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
