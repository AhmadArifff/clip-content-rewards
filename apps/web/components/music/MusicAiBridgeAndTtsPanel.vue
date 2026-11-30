<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type {
  AiMediaBridgeMode,
  AiMediaCostEstimate,
  AiMediaProviderChoice,
  BriefAiVisualPolicy,
  MusicGenerationReceipt,
  MusicStoryboard,
  SynthesizeMusicTtsInput,
  TtsProviderChoice
} from '@clip/shared';
import {
  Wand2,
  Mic,
  ShieldAlert,
  CheckCircle2,
  DollarSign,
  Cpu,
  Upload,
  Sparkles,
  FileCode2
} from 'lucide-vue-next';
import { apiRequest } from '~/composables/useApi';

const props = defineProps<{
  projectId: string | null;
  storyboard: MusicStoryboard | null;
  aiVisualPolicy: BriefAiVisualPolicy;
  generationReceipts: MusicGenerationReceipt[];
  voiceoverFilePath: string | null;
  voiceoverScriptText: string | null;
  voiceoverProvider: string | null;
  voiceoverEnabled: boolean;
}>();

const emit = defineEmits<{
  (e: 'project-updated', project: unknown): void;
  (e: 'notify', payload: { type: 'ok' | 'warn' | 'err'; text: string }): void;
}>();

const activeTab = ref<'ai_bridge' | 'voiceover_tts'>('ai_bridge');

// --- Tab 1: AI Visual Bridge ---
const mode = ref<AiMediaBridgeMode>('option_b_cloud_image');
const provider = ref<AiMediaProviderChoice>('pollinations_free');
const selectedShots = ref<number[]>([]);
const forceRegenerate = ref(false);
const comfyEndpointUrl = ref('http://127.0.0.1:8188');
const comfyWorkflowJson = ref('');
const comfyValidation = ref<{ valid: boolean; format: string; message: string } | null>(null);

const estimating = ref(false);
const generating = ref(false);
const estimate = ref<AiMediaCostEstimate | null>(null);
const confirmCostApproval = ref(false);

// --- Tab 2: Voiceover TTS ---
const ttsProvider = ref<TtsProviderChoice>('windows_sapi_free');
const ttsScript = ref('');
const ttsVoice = ref('alloy');
const ttsSpeed = ref(1.0);
const audio8EndpointUrl = ref('http://127.0.0.1:8010');
const enableVoOnRender = ref(true);
const synthesizingTts = ref(false);
const uploadingVo = ref(false);
const voCacheBust = ref(Date.now());

watch(
  () => props.storyboard,
  (sb) => {
    selectedShots.value = sb ? sb.shots.map((s) => s.shotIndex) : [];
    estimate.value = null;
    confirmCostApproval.value = false;
  },
  { immediate: true }
);

watch(
  () => [props.voiceoverScriptText, props.voiceoverEnabled] as const,
  ([script, enabled]) => {
    ttsScript.value = script ?? '';
    enableVoOnRender.value = Boolean(enabled);
  },
  { immediate: true }
);

watch(mode, (m) => {
  estimate.value = null;
  confirmCostApproval.value = false;
  if (m === 'option_c1_comfyui_local') {
    provider.value = 'comfyui_local';
  } else if (m === 'option_c2_cloud_video') {
    provider.value = 'fal';
  } else if (provider.value === 'comfyui_local') {
    provider.value = 'pollinations_free';
  }
});

watch([provider, comfyEndpointUrl, comfyWorkflowJson], () => {
  estimate.value = null;
  confirmCostApproval.value = false;
});

const estimatedChunkCount = computed(() => {
  const len = ttsScript.value.trim().length;
  if (len === 0) return 0;
  return Math.max(1, Math.ceil(len / 145));
});

const voAudioSrc = computed(() => {
  if (!props.projectId || !props.voiceoverFilePath) return '';
  return `/api/music-studio/projects/${props.projectId}/voiceover/audio?v=${voCacheBust.value}`;
});

function toggleShot(idx: number) {
  estimate.value = null;
  confirmCostApproval.value = false;
  if (selectedShots.value.includes(idx)) {
    selectedShots.value = selectedShots.value.filter((n) => n !== idx);
  } else {
    selectedShots.value = [...selectedShots.value, idx].sort((a, b) => a - b);
  }
}

async function handleValidateComfyJson() {
  if (!comfyWorkflowJson.value.trim()) {
    comfyValidation.value = { valid: false, format: 'invalid_json', message: 'Tempel JSON workflow ComfyUI terlebih dahulu.' };
    return;
  }
  try {
    const res = await apiRequest<{ valid: boolean; format: string; message: string }>(
      '/api/music-studio/comfyui/validate-workflow',
      {
        method: 'POST',
        body: JSON.stringify({ workflowJson: comfyWorkflowJson.value })
      }
    );
    comfyValidation.value = res.data;
  } catch (err) {
    comfyValidation.value = {
      valid: false,
      format: 'invalid_json',
      message: err instanceof Error ? err.message : 'Gagal memvalidasi workflow JSON.'
    };
  }
}

async function handleEstimateCost() {
  if (!props.projectId || selectedShots.value.length === 0) {
    emit('notify', { type: 'err', text: 'Pilih minimal 1 shot target pada Storyboard.' });
    return;
  }
  estimating.value = true;
  confirmCostApproval.value = false;
  try {
    const res = await apiRequest<AiMediaCostEstimate>(
      `/api/music-studio/projects/${props.projectId}/ai-media/estimate`,
      {
        method: 'POST',
        body: JSON.stringify({
          mode: mode.value,
          provider: provider.value,
          shotIndices: selectedShots.value,
          forceRegenerate: forceRegenerate.value,
          comfyEndpointUrl: mode.value === 'option_c1_comfyui_local' ? comfyEndpointUrl.value : undefined,
          comfyWorkflowJson: mode.value === 'option_c1_comfyui_local' ? comfyWorkflowJson.value : undefined
        })
      }
    );
    estimate.value = res.data;
    if (res.data?.isFreeMode && !res.data.policyBlocked && !res.data.hardwareBlocked) {
      confirmCostApproval.value = true;
    }
  } catch (err) {
    emit('notify', { type: 'err', text: err instanceof Error ? err.message : 'Gagal menghitung estimasi biaya AI.' });
  } finally {
    estimating.value = false;
  }
}

async function handleGenerateAiMedia() {
  if (!props.projectId || !estimate.value?.costApprovalToken) return;
  generating.value = true;
  try {
    const res = await apiRequest<{
      project: unknown;
      generatedShotIndices: number[];
      skippedCachedShotIndices: number[];
      failedShots: Array<{ shotIndex: number; reason: string }>;
    }>(`/api/music-studio/projects/${props.projectId}/ai-media/generate`, {
      method: 'POST',
      body: JSON.stringify({
        mode: mode.value,
        provider: provider.value,
        shotIndices: selectedShots.value,
        forceRegenerate: forceRegenerate.value,
        confirmCostApproval: confirmCostApproval.value,
        costApprovalToken: estimate.value.costApprovalToken,
        comfyEndpointUrl: mode.value === 'option_c1_comfyui_local' ? comfyEndpointUrl.value : undefined,
        comfyWorkflowJson: mode.value === 'option_c1_comfyui_local' ? comfyWorkflowJson.value : undefined
      })
    });
    if (res.data?.project) {
      emit('project-updated', res.data.project);
      const okCount = res.data.generatedShotIndices.length;
      const skipCount = res.data.skippedCachedShotIndices.length;
      const failCount = res.data.failedShots.length;
      const failDetail = failCount > 0 ? ` (${failCount} shot gagal: ${res.data.failedShots[0].reason})` : '';
      emit('notify', {
        type: failCount > 0 && okCount === 0 ? 'err' : failCount > 0 ? 'warn' : 'ok',
        text: `Selesai: ${okCount} shot baru dipasang otomatis ke Galeri Panel 4, ${skipCount} shot pakai cache $0${failDetail}.`
      });
      estimate.value = null;
      confirmCostApproval.value = false;
    }
  } catch (err) {
    emit('notify', { type: 'err', text: err instanceof Error ? err.message : 'Gagal menjalankan generator AI visual.' });
  } finally {
    generating.value = false;
  }
}

async function handleSynthesizeTts() {
  if (!props.projectId || ttsScript.value.trim().length < 3) {
    emit('notify', { type: 'err', text: 'Tuliskan naskah narasi minimal 3 karakter terlebih dahulu.' });
    return;
  }
  synthesizingTts.value = true;
  try {
    const payload: SynthesizeMusicTtsInput = {
      scriptText: ttsScript.value.trim(),
      provider: ttsProvider.value,
      voiceName: ttsVoice.value,
      speed: Number(ttsSpeed.value) || 1.0,
      audio8EndpointUrl: ttsProvider.value === 'audio8_tts' ? audio8EndpointUrl.value.trim() : undefined,
      enableOnRender: enableVoOnRender.value
    };
    const res = await apiRequest<{
      project: unknown;
      durationSec: number;
      chunkCount: number;
    }>(`/api/music-studio/projects/${props.projectId}/voiceover/synthesize`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res.data?.project) {
      emit('project-updated', res.data.project);
      voCacheBust.value = Date.now();
      emit('notify', {
        type: 'ok',
        text: `Narasi TTS selesai (${res.data.durationSec}s dari ${res.data.chunkCount} chunk <=150 karakter) & siap dicampur auto-ducking saat render!`
      });
    }
  } catch (err) {
    emit('notify', { type: 'err', text: err instanceof Error ? err.message : 'Gagal mensintesis suara narasi TTS.' });
  } finally {
    synthesizingTts.value = false;
  }
}

async function handleUploadVoFile(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || !props.projectId) return;
  uploadingVo.value = true;
  try {
    const form = new FormData();
    form.append('voiceover', file);
    const resp = await fetch(`/api/music-studio/projects/${props.projectId}/voiceover/upload`, {
      method: 'POST',
      credentials: 'include',
      body: form
    });
    const payload = await resp.json();
    if (!resp.ok || !payload.success) {
      throw new Error(payload.error?.message || 'Gagal mengunggah berkas voiceover.');
    }
    emit('project-updated', payload.data);
    voCacheBust.value = Date.now();
    emit('notify', { type: 'ok', text: `Audio narasi "${file.name}" berhasil dipasang & aktif untuk render.` });
  } catch (err) {
    emit('notify', { type: 'err', text: err instanceof Error ? err.message : 'Gagal mengunggah voiceover.' });
  } finally {
    uploadingVo.value = false;
    input.value = '';
  }
}

async function handleToggleVoEnabled() {
  if (!props.projectId) return;
  try {
    const res = await apiRequest<unknown>(`/api/music-studio/projects/${props.projectId}/voiceover/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({
        voiceoverEnabled: enableVoOnRender.value,
        voiceoverScriptText: ttsScript.value
      })
    });
    if (res.data) {
      emit('project-updated', res.data);
    }
  } catch (err) {
    enableVoOnRender.value = !enableVoOnRender.value;
    emit('notify', { type: 'err', text: err instanceof Error ? err.message : 'Gagal mengubah status voiceover.' });
  }
}
</script>

<template>
  <section class="studio-card p-4 md:p-5 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="studio-heading text-base font-bold flex items-center gap-2">
          <Wand2 class="w-4 h-4 shrink-0" style="color: var(--accent-bg);" />
          <span>Jembatan AI Visual Opsional (Opsi B / C) &amp; Narasi Voiceover TTS</span>
        </h2>
        <p class="text-xs studio-muted mt-0.5">
          Tersedia jalur <strong>100% Gratis ($0)</strong> (Pollinations Keyframe + Windows Offline TTS / Audio8 TTS lokal) maupun BYOK Cloud Pro dengan Gerbang Estimasi Biaya &amp; Payout Guard ketat.
        </p>
      </div>

      <div class="flex items-center gap-1.5 text-xs">
        <button
          type="button"
          class="px-3 py-1.5 rounded font-semibold flex items-center gap-1.5"
          :class="activeTab === 'ai_bridge' ? 'studio-btn-primary' : 'studio-btn-secondary'"
          @click="activeTab = 'ai_bridge'"
        >
          <Sparkles class="w-3.5 h-3.5" />
          <span>AI Keyframe &amp; Video Bridge</span>
        </button>
        <button
          type="button"
          class="px-3 py-1.5 rounded font-semibold flex items-center gap-1.5"
          :class="activeTab === 'voiceover_tts' ? 'studio-btn-primary' : 'studio-btn-secondary'"
          @click="activeTab = 'voiceover_tts'"
        >
          <Mic class="w-3.5 h-3.5" />
          <span>Narasi Voiceover (TTS / VO)</span>
        </button>
      </div>
    </div>

    <div v-if="!projectId || !storyboard" class="p-4 rounded text-xs studio-muted" style="background: var(--bg-elevated);">
      Susun Storyboard pada proyek aktif terlebih dahulu untuk mengakses AI Visual Bridge dan Narasi Voiceover TTS.
    </div>

    <!-- TAB 1: AI VISUAL BRIDGE (OPSI B CLOUD/FREE IMAGE, OPSI C1 COMFYUI, OPSI C2 CLOUD VIDEO) -->
    <div v-else-if="activeTab === 'ai_bridge'" class="space-y-4 text-xs">
      <div v-if="aiVisualPolicy === 'forbidden_no_ai'" class="p-3 rounded studio-badge-err flex items-start gap-2">
        <ShieldAlert class="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          <strong>Payout Guard Aktif (Dilarang Visual AI):</strong> Brief campaign ini melarang gambar/video buatan AI. Seluruh tombol generator AI dikunci otomatis agar klaim payout Anda aman. Gunakan Opsi A Canvas/B-Roll lokal atau unggah foto non-AI pada Panel 4.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="space-y-1">
          <label class="block text-[11px] font-semibold">Mode Generator</label>
          <select v-model="mode" class="studio-input text-xs" :disabled="aiVisualPolicy === 'forbidden_no_ai'">
            <option value="option_b_cloud_image">Opsi B: Isi Keyframe 9:16 untuk Kamera 2.5D Lokal (Rekomendasi RAM 8 GB)</option>
            <option value="option_c1_comfyui_local">Opsi C1: ComfyUI GPU Lokal / LAN (:8188, Wajib CUDA >= 8 GB)</option>
            <option value="option_c2_cloud_video">Opsi C2: Cloud BYOK AI Video 5s (fal.ai - Berbayar)</option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block text-[11px] font-semibold">Penyedia Generator</label>
          <select v-model="provider" class="studio-input text-xs" :disabled="aiVisualPolicy === 'forbidden_no_ai'">
            <template v-if="mode === 'option_b_cloud_image'">
              <option value="pollinations_free">Pollinations Free 9:16 ($0 - 100% Gratis Tanpa API Key)</option>
              <option value="gemini">Google Gemini Image (Gratis Free Tier / BYOK)</option>
              <option value="fal">fal.ai Flux Schnell (BYOK ~$0.015/shot)</option>
              <option value="openai">OpenAI Image gpt-image-1 (BYOK ~$0.04/shot)</option>
            </template>
            <option v-else-if="mode === 'option_c1_comfyui_local'" value="comfyui_local">
              ComfyUI Server Lokal / LAN ($0 API)
            </option>
            <option v-else value="fal">
              fal.ai Cloud Video Wan2.1 / Kling (~$0.35/shot)
            </option>
          </select>
        </div>
      </div>

      <!-- Konfigurasi ComfyUI Khusus Opsi C1 -->
      <div
        v-if="mode === 'option_c1_comfyui_local'"
        class="p-3 rounded space-y-2.5"
        style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
      >
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div class="space-y-1">
            <label class="block text-[11px] font-semibold">URL Server ComfyUI (Lokal / LAN Privat)</label>
            <input v-model="comfyEndpointUrl" type="text" placeholder="http://127.0.0.1:8188" class="studio-input font-mono text-xs" />
          </div>
          <div class="flex items-end">
            <button type="button" class="studio-btn-secondary w-full py-2 text-xs" @click="handleValidateComfyJson">
              <FileCode2 class="w-3.5 h-3.5" />
              <span>Validasi Format API Prompt JSON</span>
            </button>
          </div>
        </div>
        <div class="space-y-1">
          <label class="block text-[11px] font-semibold">Workflow ComfyUI (Wajib "Save API Format", bukan Canvas UI JSON)</label>
          <textarea
            v-model="comfyWorkflowJson"
            rows="3"
            placeholder='{"6":{"class_type":"CLIPTextEncode","inputs":{"text":"..."}}}'
            class="studio-input font-mono text-[11px]"
          />
        </div>
        <p
          v-if="comfyValidation"
          class="p-2 rounded text-[11px]"
          :class="comfyValidation.valid ? 'studio-badge-ok' : 'studio-badge-err'"
        >
          {{ comfyValidation.message }}
        </p>
      </div>

      <!-- Pemilih Shot Target -->
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-[11px] font-semibold">Pilih Shot Target dari Storyboard:</p>
          <label class="flex items-center gap-1.5 text-[11px] studio-muted cursor-pointer">
            <input v-model="forceRegenerate" type="checkbox" @change="estimate = null" />
            <span>Paksa buat ulang shot yang sudah ada di cache receipt</span>
          </label>
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="shot in storyboard.shots"
            :key="shot.shotIndex"
            type="button"
            class="px-2.5 py-1.5 rounded text-[11px] font-mono"
            :class="selectedShots.includes(shot.shotIndex) ? 'studio-btn-primary' : 'studio-btn-secondary'"
            @click="toggleShot(shot.shotIndex)"
          >
            Shot #{{ shot.shotIndex }} ({{ shot.sectionLabel }})
            <span v-if="generationReceipts.some((r) => r.shotIndex === shot.shotIndex)" class="opacity-80"> [Cache]</span>
          </button>
        </div>
      </div>

      <!-- Langkah 1: Hitung Estimasi Biaya & Cek Hardware/Policy -->
      <button
        type="button"
        class="studio-btn-secondary w-full py-2.5 text-xs font-bold"
        :disabled="estimating || selectedShots.length === 0 || aiVisualPolicy === 'forbidden_no_ai'"
        @click="handleEstimateCost"
      >
        <DollarSign class="w-4 h-4" />
        <span>{{ estimating ? 'Memeriksa Hardware & Menghitung Biaya...' : 'Langkah 1: Hitung Estimasi Biaya & Cek Keamanan Perangkat' }}</span>
      </button>

      <!-- Langkah 2: Nota Estimasi Biaya & Gerbang Persetujuan Eksplisit -->
      <div
        v-if="estimate"
        class="p-3.5 rounded space-y-3"
        style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="font-bold flex items-center gap-1.5">
            <Cpu class="w-4 h-4" style="color: var(--accent-bg);" />
            <span>Nota Estimasi: {{ estimate.modelLabel }}</span>
          </p>
          <span class="px-2 py-0.5 rounded font-mono font-bold text-[11px]" :class="estimate.isFreeMode ? 'studio-badge-ok' : 'studio-badge-warn'">
            {{ estimate.isFreeMode ? '$0.00 (100% GRATIS)' : `~$${estimate.totalEstimatedCostUsd.toFixed(3)} USD` }}
          </span>
        </div>

        <p class="text-[11px] studio-muted">{{ estimate.currencyNote }}</p>
        <p class="text-[11px] font-mono">
          Akan diproses: <strong>{{ estimate.shotsToGenerate.length }} shot</strong> ({{ estimate.shotsToGenerate.map((s) => `#${s}`).join(', ') || '-' }})
          | Dilewati (Cache $0): <strong>{{ estimate.shotsSkippedCached.length }} shot</strong>
        </p>

        <div v-if="estimate.policyBlocked" class="p-2.5 rounded studio-badge-err text-[11px]">
          {{ estimate.policyBlockReason }}
        </div>
        <div v-else-if="estimate.hardwareBlocked" class="p-2.5 rounded studio-badge-err text-[11px]">
          {{ estimate.hardwareBlockReason }}
        </div>

        <template v-else>
          <label class="flex items-center gap-2 text-xs cursor-pointer">
            <input v-model="confirmCostApproval" type="checkbox" />
            <span>
              Saya memahami &amp; menyetujui estimasi {{ estimate.isFreeMode ? 'gratis ($0)' : `~$${estimate.totalEstimatedCostUsd.toFixed(3)} USD` }} ini untuk mengisi Galeri Shot Panel 4.
            </span>
          </label>

          <button
            type="button"
            class="studio-btn-primary w-full py-2.5 text-xs font-bold"
            :disabled="generating || !confirmCostApproval || !estimate.costApprovalToken"
            @click="handleGenerateAiMedia"
          >
            <Sparkles class="w-4 h-4" />
            <span>{{ generating ? 'Sedang Membuat Aset Visual...' : 'Langkah 2: Generate & Pasang Otomatis ke Galeri Shot Panel 4' }}</span>
          </button>
        </template>
      </div>
    </div>

    <!-- TAB 2: NARASI VOICEOVER TTS (WINDOWS OFFLINE GRATIS / AUDIO8 TTS / OPENAI / UPLOAD VO) -->
    <div v-else class="space-y-4 text-xs">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div class="space-y-1">
          <label class="block text-[11px] font-semibold">Mesin Suara Narasi (TTS)</label>
          <select v-model="ttsProvider" class="studio-input text-xs">
            <option value="windows_sapi_free">Windows Offline TTS ($0 - 100% Gratis Lokal)</option>
            <option value="audio8_tts">Audio8 TTS Server Lokal/LAN ($0 - 23 Bahasa / ID)</option>
            <option value="openai">OpenAI TTS BYOK (tts-1 / gpt-4o-mini-tts)</option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block text-[11px] font-semibold">Kecepatan Bicara ({{ ttsSpeed.toFixed(2) }}x)</label>
          <input v-model.number="ttsSpeed" type="range" min="0.8" max="1.3" step="0.05" class="w-full" />
        </div>

        <div v-if="ttsProvider === 'audio8_tts'" class="space-y-1">
          <label class="block text-[11px] font-semibold">URL Server Audio8 TTS (:8010 / :8080 / :8024)</label>
          <input v-model="audio8EndpointUrl" type="text" placeholder="http://127.0.0.1:8010" class="studio-input font-mono text-xs" />
        </div>
        <div v-else-if="ttsProvider === 'openai'" class="space-y-1">
          <label class="block text-[11px] font-semibold">Suara OpenAI</label>
          <select v-model="ttsVoice" class="studio-input text-xs">
            <option value="alloy">Alloy</option>
            <option value="nova">Nova</option>
            <option value="onyx">Onyx</option>
            <option value="shimmer">Shimmer</option>
          </select>
        </div>
        <div v-else class="space-y-1">
          <label class="block text-[11px] font-semibold">Status Mesin Gratis</label>
          <p class="p-2 rounded text-[11px] studio-badge-ok">100% Offline Windows ($0, Tanpa API Key)</p>
        </div>
      </div>

      <div class="space-y-1">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label class="text-[11px] font-semibold">Naskah Narasi Voiceover</label>
          <span class="text-[10px] font-mono studio-muted">
            {{ ttsScript.trim().length }} karakter (~{{ estimatedChunkCount }} chunk aman &lt;=150 karakter)
          </span>
        </div>
        <textarea
          v-model="ttsScript"
          rows="3"
          placeholder="Tulis narasi pembuka atau storytelling lagu di sini. Naskah panjang otomatis dipecah per 150 karakter lalu dinormalisasi -14 LUFS..."
          class="studio-input text-xs"
        />
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
        <button
          type="button"
          class="studio-btn-primary py-2.5 text-xs font-bold"
          :disabled="synthesizingTts || ttsScript.trim().length < 3"
          @click="handleSynthesizeTts"
        >
          <Mic class="w-4 h-4" />
          <span>{{ synthesizingTts ? 'Mensintesis & Menormalisasi Suara...' : 'Sintesis Suara Narasi (-14 LUFS)' }}</span>
        </button>

        <div class="p-2.5 rounded flex items-center gap-2" style="background: var(--bg-elevated); border: 1px dashed var(--border-color);">
          <Upload class="w-4 h-4 shrink-0 studio-muted" />
          <div class="min-w-0 flex-1">
            <p class="text-[11px] font-semibold">Atau Unggah Rekaman VO Sendiri (.wav/.mp3)</p>
            <input
              type="file"
              accept=".wav,.mp3,.m4a,.ogg,audio/*"
              class="block w-full text-[11px] mt-0.5"
              :disabled="uploadingVo"
              @change="handleUploadVoFile"
            />
          </div>
        </div>
      </div>

      <!-- Pratinjau Audio VO & Saklar Auto-Ducking Saat Render -->
      <div
        v-if="voiceoverFilePath"
        class="p-3.5 rounded space-y-2.5"
        style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-xs font-bold flex items-center gap-1.5">
            <CheckCircle2 class="w-4 h-4 text-emerald-500" />
            <span>Audio Narasi Siap ({{ voiceoverProvider || 'TTS' }})</span>
          </p>
          <label class="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input v-model="enableVoOnRender" type="checkbox" @change="handleToggleVoEnabled" />
            <span>Campur saat Render MP4 (Lagu latar otomatis ducking 25%)</span>
          </label>
        </div>

        <audio :key="voAudioSrc" :src="voAudioSrc" controls class="w-full h-9" />
      </div>
    </div>
  </section>
</template>
