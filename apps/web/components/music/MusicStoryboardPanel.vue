<script setup lang="ts">
import { ref, watch } from 'vue';
import type {
  BriefAiVisualPolicy,
  GenerateMusicStoryboardInput,
  MusicHookCaptionKit,
  MusicProjectEngineTier,
  MusicStoryboard,
  ShotDirectorCameraMove
} from '@clip/shared';
import {
  Clapperboard,
  Sparkles,
  Save,
  CheckCircle2,
  AlertTriangle,
  Film,
  Hash,
  MessageSquareText
} from 'lucide-vue-next';

const props = defineProps<{
  projectId: string | null;
  storyboard: MusicStoryboard | null;
  hookCaptionKit: MusicHookCaptionKit | null;
  aiVisualPolicy: BriefAiVisualPolicy;
  selectedEngineTier: MusicProjectEngineTier;
  generating: boolean;
  saving: boolean;
}>();

const emit = defineEmits<{
  (e: 'generate', payload: GenerateMusicStoryboardInput): void;
  (e: 'save', payload: { storyboard: MusicStoryboard; hookCaptionKit?: MusicHookCaptionKit }): void;
}>();

const targetDurationSec = ref(18);
const shotCount = ref(5);
const preferredStyle = ref<GenerateMusicStoryboardInput['preferredStyle']>('cinematic_mood');
const visualThemeHint = ref('');

const editableStoryboard = ref<MusicStoryboard | null>(null);
const editableHookKit = ref<MusicHookCaptionKit | null>(null);
const editableHashtagsText = ref('');
const editableHooksText = ref('');

watch(
  () => props.storyboard,
  (val) => {
    editableStoryboard.value = val ? JSON.parse(JSON.stringify(val)) : null;
  },
  { immediate: true }
);

watch(
  () => props.hookCaptionKit,
  (val) => {
    if (val) {
      editableHookKit.value = JSON.parse(JSON.stringify(val));
      editableHashtagsText.value = val.hashtags.join(' ');
      editableHooksText.value = val.hookVariants.join('\n');
    } else {
      editableHookKit.value = null;
      editableHashtagsText.value = '';
      editableHooksText.value = '';
    }
  },
  { immediate: true }
);

const cameraMoveOptions: Array<{ value: ShotDirectorCameraMove; label: string }> = [
  { value: 'push_in', label: 'Push-In (Mendekat Fokus)' },
  { value: 'pull_out', label: 'Pull-Out (Menjauh Reveal)' },
  { value: 'tilt_up', label: 'Tilt Up (Mendongak Vertikal)' },
  { value: 'tilt_down', label: 'Tilt Down (Menurun Vertikal)' },
  { value: 'pedestal_rise', label: 'Pedestal Rise (Naik Lurus 9:16)' },
  { value: 'crane_reveal', label: 'Crane Reveal (Melayang Buka Ruang)' },
  { value: 'depth_parallax_drift', label: 'Depth Parallax Drift (2.5D Halus)' },
  { value: 'static_breathing', label: 'Static Breathing (Stabil Emosional)' },
  { value: 'whip_vertical', label: 'Whip Vertical (Transisi Cepat)' }
];

const styleOptions: Array<{ value: GenerateMusicStoryboardInput['preferredStyle']; label: string }> = [
  { value: 'cinematic_mood', label: 'Sinematik 35mm Mood (Film)' },
  { value: 'anime_aesthetic', label: 'Anime Aesthetic & Langit Senja' },
  { value: 'lyric_kinetic_minimal', label: 'Tipografi Lirik Kinetik Minimal' },
  { value: 'urban_night_neon', label: 'Jalanan Malam Neon (High Energy)' },
  { value: 'golden_hour_folk', label: 'Golden Hour Natural Indie/Folk' }
];

function handleGenerateClick() {
  emit('generate', {
    targetDurationSec: targetDurationSec.value,
    shotCount: shotCount.value,
    preferredStyle: preferredStyle.value,
    visualThemeHint: visualThemeHint.value.trim(),
    selectedEngineTier: props.selectedEngineTier
  });
}

function handleSaveClick() {
  if (!editableStoryboard.value) return;
  let updatedHookKit: MusicHookCaptionKit | undefined;
  if (editableHookKit.value) {
    const hooks = editableHooksText.value
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const tags = editableHashtagsText.value
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    updatedHookKit = {
      ...editableHookKit.value,
      hookVariants: hooks.length > 0 ? hooks.slice(0, 5) : editableHookKit.value.hookVariants,
      hashtags: tags.slice(0, 10)
    };
  }
  emit('save', {
    storyboard: editableStoryboard.value,
    hookCaptionKit: updatedHookKit
  });
}
</script>

<template>
  <div class="studio-card p-4 md:p-5 space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h2 class="studio-heading text-base font-bold flex items-center gap-2">
          <Clapperboard class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
          <span>Storyboard Sinematik Beat-Locked (Shot-Director) &amp; Hook Kit</span>
        </h2>
        <p class="text-xs studio-muted mt-0.5">
          Setiap potongan adegan dikunci ke ketukan beat lagu dengan aturan kamera vertikal 9:16, Frame 0 Poster, dan linter caption 125 karakter.
        </p>
      </div>
      <span
        v-if="editableStoryboard"
        class="px-2 py-0.5 rounded text-[10px] font-mono"
        :class="editableStoryboard.generatedMode === 'byok_ai' ? 'studio-badge-ok' : 'studio-badge-warn'"
      >
        {{ editableStoryboard.generatedMode === 'byok_ai' ? 'Disusun BYOK AI' : 'Mode Deterministik Lokal' }}
      </span>
    </div>

    <div v-if="!projectId" class="p-4 rounded text-xs studio-muted" style="background: var(--bg-elevated);">
      Buat atau pilih proyek lagu di panel sebelah kiri terlebih dahulu untuk mulai menyusun storyboard sinematik.
    </div>

    <template v-else>
      <!-- Kontrol Generasi Storyboard -->
      <div
        class="p-3.5 rounded space-y-3"
        style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
      >
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div class="space-y-1">
            <label for="ms-dur" class="block text-[11px] font-semibold">Target Durasi Klip (detik)</label>
            <input id="ms-dur" v-model.number="targetDurationSec" type="number" min="8" max="60" class="studio-input text-xs" />
          </div>
          <div class="space-y-1">
            <label for="ms-shots" class="block text-[11px] font-semibold">Jumlah Adegan (Shot)</label>
            <input id="ms-shots" v-model.number="shotCount" type="number" min="3" max="8" class="studio-input text-xs" />
          </div>
          <div class="space-y-1">
            <label for="ms-style" class="block text-[11px] font-semibold">Arah Gaya Visual</label>
            <select id="ms-style" v-model="preferredStyle" class="studio-input text-xs">
              <option v-for="s in styleOptions" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
          </div>
        </div>

        <div class="space-y-1">
          <label for="ms-hint" class="block text-[11px] font-semibold">Arahan Tema Visual Tambahan (Opsional)</label>
          <input
            id="ms-hint"
            v-model="visualThemeHint"
            type="text"
            placeholder="Contoh: seseorang berjalan menyusuri jalanan hujan kota malam sambil memakai headphone"
            class="studio-input text-xs"
          />
        </div>

        <button
          type="button"
          class="studio-btn-primary w-full text-xs py-2.5"
          :disabled="generating"
          @click="handleGenerateClick"
        >
          <Sparkles class="w-4 h-4" />
          <span>{{ generating ? 'Menyusun Storyboard & Hook Kit...' : 'Buat Storyboard Sinematik Terkunci Beat' }}</span>
        </button>
      </div>

      <!-- Hasil Storyboard Editable -->
      <template v-if="editableStoryboard">
        <div class="p-3 rounded space-y-1 text-xs" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
          <p class="font-bold">{{ editableStoryboard.themeConcept }}</p>
          <p class="studio-muted">{{ editableStoryboard.visualStyleDirection }}</p>
          <div class="flex flex-wrap gap-1.5 pt-1 font-mono text-[10px]">
            <span class="px-2 py-0.5 rounded studio-badge-ok">{{ editableStoryboard.bpm }} BPM Beat-Locked</span>
            <span class="px-2 py-0.5 rounded" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
              Genre: {{ editableStoryboard.genre }}
            </span>
            <span class="px-2 py-0.5 rounded" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
              Mood: {{ editableStoryboard.mood }}
            </span>
            <span class="px-2 py-0.5 rounded" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
              Total: {{ editableStoryboard.targetDurationSec }}s ({{ editableStoryboard.shots.length }} Shot)
            </span>
          </div>
        </div>

        <!-- Daftar Kartu Shot Editable -->
        <div class="space-y-2.5">
          <div
            v-for="shot in editableStoryboard.shots"
            :key="shot.shotIndex"
            class="p-3 rounded space-y-2"
            style="background: var(--bg-surface); border: 1px solid var(--border-color);"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 text-xs">
                <span class="font-mono font-bold px-2 py-0.5 rounded studio-badge-ok">
                  Shot #{{ shot.shotIndex }}
                </span>
                <span class="font-mono text-[11px] font-semibold">
                  {{ shot.startSec.toFixed(2) }}s - {{ shot.endSec.toFixed(2) }}s
                </span>
                <span class="px-1.5 py-0.5 rounded text-[10px] font-mono" style="background: var(--bg-elevated); border: 1px solid var(--border-color);">
                  {{ shot.sectionLabel }}
                </span>
                <span v-if="shot.isFrameZeroPoster" class="px-1.5 py-0.5 rounded text-[10px] font-mono studio-badge-warn">
                  Frame 0 Poster Hook
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <select v-model="shot.cameraMove" class="studio-input text-[11px] py-1 px-2 w-auto">
                  <option v-for="mv in cameraMoveOptions" :key="mv.value" :value="mv.value">{{ mv.label }}</option>
                </select>
                <select v-model="shot.suggestedAssetSource" class="studio-input text-[11px] py-1 px-2 w-auto">
                  <option value="code_canvas">Opsi A: Code-Artistic Canvas</option>
                  <option value="stock_broll">Opsi A: Stock / B-Roll Lokal</option>
                  <option value="still_25d">Opsi B: Still-to-Film 2.5D</option>
                  <option value="ai_video" :disabled="aiVisualPolicy === 'forbidden_no_ai'">
                    Opsi C: AI Video {{ aiVisualPolicy === 'forbidden_no_ai' ? '(Dilarang Brief)' : '' }}
                  </option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div class="space-y-1">
                <label class="block text-[10px] font-mono uppercase studio-muted">Deskripsi Adegan &amp; Subjek Visual</label>
                <textarea v-model="shot.visualSubjectPrompt" rows="2" class="studio-input text-xs" />
              </div>
              <div class="space-y-1">
                <label class="block text-[10px] font-mono uppercase studio-muted">Teks Layar / Lirik Sinkron</label>
                <textarea v-model="shot.lyricOrTextOverlay" rows="2" class="studio-input text-xs" />
              </div>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] studio-muted">
              <p><strong>Pencahayaan:</strong> {{ shot.environmentAndLighting }}</p>
              <p><strong>Palet Warna:</strong> {{ shot.moodColorPalette }}</p>
            </div>
          </div>
        </div>

        <!-- Instagram-Agent Hook & Caption Linter -->
        <div
          v-if="editableHookKit"
          class="p-3.5 rounded space-y-3"
          style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="studio-heading text-xs font-bold flex items-center gap-1.5">
              <MessageSquareText class="w-4 h-4" style="color: var(--accent-bg);" />
              <span>Linter Hook &amp; Caption Siap Upload (Reels / TikTok / Shorts)</span>
            </h3>
            <div class="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
              <span
                class="px-2 py-0.5 rounded font-bold"
                :class="editableHookKit.hookScore >= 82 ? 'studio-badge-ok' : editableHookKit.hookScore >= 65 ? 'studio-badge-warn' : 'studio-badge-err'"
              >
                Skor Hook: {{ editableHookKit.hookScore }}/100
              </span>
              <span class="px-2 py-0.5 rounded" :class="editableHookKit.foldPasses125Rule ? 'studio-badge-ok' : 'studio-badge-warn'">
                Lipatan 125 Karakter: {{ editableHookKit.foldPasses125Rule ? 'LOLOS' : 'PERLU RINGKAS' }}
              </span>
              <span class="px-2 py-0.5 rounded" :class="editableHookKit.hashtagPassesCap ? 'studio-badge-ok' : 'studio-badge-warn'">
                Hashtag: {{ editableHookKit.hashtagCount }}/5
              </span>
              <span class="px-2 py-0.5 rounded" :class="editableHookKit.antiSlopClean ? 'studio-badge-ok' : 'studio-badge-warn'">
                Anti-Slop: {{ editableHookKit.antiSlopClean ? 'BERSIH' : 'ADA CATATAN' }}
              </span>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div class="space-y-1">
              <label class="block text-[11px] font-semibold">Variasi Hook Pembuka (1 baris per opsi)</label>
              <textarea v-model="editableHooksText" rows="3" class="studio-input text-xs" />
              <ul v-if="editableHookKit.hookScoreNotes.length > 0" class="list-disc pl-4 text-[11px] studio-muted space-y-0.5">
                <li v-for="(n, idx) in editableHookKit.hookScoreNotes" :key="idx">{{ n }}</li>
              </ul>
            </div>

            <div class="space-y-1.5">
              <label class="block text-[11px] font-semibold">Caption Lengkap (Akan Di-lint Otomatis Saat Simpan)</label>
              <textarea v-model="editableHookKit.captionFull" rows="3" class="studio-input text-xs" />
              <div class="p-2 rounded text-[11px]" style="background: var(--bg-surface); border: 1px solid var(--border-color);">
                <p class="font-mono text-[10px] studio-muted">Pratinjau 125 Karakter Pertama (Sebelum Tombol "Lainnya"):</p>
                <p class="mt-0.5">{{ editableHookKit.captionFoldPreview125 }}</p>
              </div>
            </div>
          </div>

          <div class="space-y-1">
            <label class="flex items-center gap-1 text-[11px] font-semibold">
              <Hash class="w-3.5 h-3.5" />
              <span>Hashtag (Pisahkan spasi, ideal maks 5 atau sesuai wajib brief)</span>
            </label>
            <input v-model="editableHashtagsText" type="text" class="studio-input font-mono text-xs" />
          </div>

          <div v-if="editableHookKit.antiSlopWarnings.length > 0" class="p-2 rounded text-[11px] studio-badge-warn space-y-0.5">
            <p class="font-bold flex items-center gap-1">
              <AlertTriangle class="w-3.5 h-3.5" />
              <span>Catatan Kebersihan Teks:</span>
            </p>
            <p v-for="(w, idx) in editableHookKit.antiSlopWarnings" :key="idx">- {{ w }}</p>
          </div>

          <p class="text-[11px] studio-muted flex items-center gap-1.5">
            <CheckCircle2 class="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>{{ editableHookKit.officialSoundSyncTip }}</span>
          </p>
        </div>

        <!-- Tombol Simpan + Info Transisi M24B -->
        <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            class="studio-btn-primary text-xs py-2.5 px-4"
            :disabled="saving"
            @click="handleSaveClick"
          >
            <Save class="w-4 h-4" />
            <span>{{ saving ? 'Menyimpan Draft...' : 'Simpan Perubahan Storyboard &amp; Caption' }}</span>
          </button>

          <div class="flex items-center gap-1.5 text-[11px] studio-muted">
            <Film class="w-4 h-4 shrink-0" />
            <span>Storyboard tersimpan siap langsung dirender ke MP4 pada panel Aset Visual &amp; Render di bawah.</span>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>
