<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';
import type { MemeClipAssetDto, MemeClipCategory } from '@clip/shared';
import { X, Upload, Trash2, Film, Sparkles } from 'lucide-vue-next';
import { apiRequest } from '~/composables/useApi';

const props = defineProps<{
  open: boolean;
  clips: MemeClipAssetDto[];
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'updated'): void;
}>();

const title = ref('');
const category = ref<MemeClipCategory>('shock');
const selectedFile = ref<File | null>(null);
const uploading = ref(false);
const deletingId = ref<string | null>(null);
const errorMsg = ref('');
const successMsg = ref('');

const CATEGORY_LABELS: Record<MemeClipCategory, string> = {
  shock: 'Kaget / Plot-Twist',
  laugh: 'Komedi / Lucu',
  money: 'Promo / Cuan',
  agree: 'Setuju / Reaksi',
  transition: 'Transisi Cepat'
};

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0] ?? null;
  selectedFile.value = file;
  if (file && !title.value.trim()) {
    title.value = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
  }
}

async function handleUpload() {
  if (!selectedFile.value) {
    errorMsg.value = 'Pilih berkas video meme (.mp4, .mov, atau .webm) terlebih dahulu.';
    return;
  }
  uploading.value = true;
  errorMsg.value = '';
  successMsg.value = '';
  try {
    const formData = new FormData();
    formData.append('file', selectedFile.value);
    formData.append('title', title.value.trim());
    formData.append('category', category.value);

    const res = await fetch('/api/meme-vault/upload', {
      method: 'POST',
      credentials: 'include',
      body: formData
    });
    const body = (await res.json()) as {
      success?: boolean;
      data?: MemeClipAssetDto;
      error?: { message?: string };
    };
    if (!res.ok || !body.success) {
      errorMsg.value = body.error?.message || 'Gagal mengunggah klip meme.';
      return;
    }

    title.value = '';
    selectedFile.value = null;
    successMsg.value = `Klip "${body.data?.title}" (${body.data?.durationSec}s) tersimpan di Brankas Meme.`;
    emit('updated');
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal mengunggah klip meme.';
  } finally {
    uploading.value = false;
  }
}

async function handleDelete(id: string) {
  deletingId.value = id;
  errorMsg.value = '';
  successMsg.value = '';
  try {
    await apiRequest(`/api/meme-vault/${id}`, { method: 'DELETE' });
    successMsg.value = 'Klip meme berhasil dihapus.';
    emit('updated');
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal menghapus klip meme.';
  } finally {
    deletingId.value = null;
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) {
    emit('close');
  }
}

onMounted(() => {
  if (import.meta.client) window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  if (import.meta.client) window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      style="background: rgba(0, 0, 0, 0.68);"
      role="dialog"
      aria-modal="true"
      aria-label="Kelola Brankas Klip Meme Lokal"
      @click.self="emit('close')"
    >
      <div
        class="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-xl p-5 md:p-6 space-y-5 shadow-2xl"
        style="background: var(--bg-surface); border: var(--border-width) solid var(--border-color); color: var(--text-primary);"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="studio-heading text-lg font-bold inline-flex items-center gap-2">
              <Sparkles class="w-4 h-4" style="color: var(--accent-bg);" />
              <span>Brankas Klip Meme &amp; Reaksi Lokal ($0)</span>
            </h3>
            <p class="text-xs studio-muted mt-0.5">
              Simpan klip reaksi pendek (maks 12 detik, .mp4/.mov/.webm) untuk disisipkan otomatis ke video promosi atau campaign yang mengizinkan footage tambahan.
            </p>
          </div>
          <button
            type="button"
            class="studio-btn-secondary px-2.5 py-1.5 text-xs"
            aria-label="Tutup jendela brankas meme"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div v-if="errorMsg" class="p-3 rounded text-xs font-semibold studio-badge-err">{{ errorMsg }}</div>
        <div v-if="successMsg" class="p-3 rounded text-xs font-semibold studio-badge-ok">{{ successMsg }}</div>

        <!-- Form Upload Klip Meme -->
        <div
          class="p-4 rounded-lg space-y-3"
          style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
        >
          <p class="text-xs font-bold">Unggah Klip Meme / Reaksi Baru (Maks 25 MB, Durasi 0.3 - 12 detik)</p>
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div class="space-y-1">
              <label for="mv-title" class="block text-[11px] font-semibold">Nama Klip</label>
              <input
                id="mv-title"
                v-model="title"
                type="text"
                placeholder="Misal: Kaget Zoom In"
                class="studio-input text-xs"
              />
            </div>
            <div class="space-y-1">
              <label for="mv-cat" class="block text-[11px] font-semibold">Kategori Emosi</label>
              <select id="mv-cat" v-model="category" class="studio-input text-xs">
                <option value="shock">Kaget / Plot-Twist (Vine Boom)</option>
                <option value="laugh">Komedi / Lucu (Cartoon Boing)</option>
                <option value="money">Promo / Cuan (Cha-Ching)</option>
                <option value="agree">Setuju / Reaksi (Hook Pop)</option>
                <option value="transition">Transisi Cepat (Record Scratch)</option>
              </select>
            </div>
            <div class="space-y-1">
              <label for="mv-file" class="block text-[11px] font-semibold">Berkas Video (.mp4 / .mov / .webm)</label>
              <input
                id="mv-file"
                type="file"
                accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                class="studio-input text-xs"
                @change="onFileChange"
              />
            </div>
          </div>

          <div class="flex justify-end">
            <button
              type="button"
              class="studio-btn-primary text-xs"
              :disabled="uploading || !selectedFile"
              @click="handleUpload"
            >
              <Upload class="w-4 h-4" />
              <span>{{ uploading ? 'Memeriksa & Menyimpan...' : 'Simpan ke Brankas Meme' }}</span>
            </button>
          </div>
        </div>

        <!-- Daftar Koleksi Klip Meme -->
        <div class="space-y-2.5">
          <div class="flex items-center justify-between">
            <p class="text-xs font-bold">Koleksi Tersimpan ({{ clips.length }} klip)</p>
          </div>

          <div
            v-if="clips.length === 0"
            class="p-6 rounded-lg text-center text-xs studio-muted"
            style="background: var(--bg-elevated); border: 1px dashed var(--border-color);"
          >
            <Film class="w-6 h-6 mx-auto mb-2 opacity-60" />
            Belum ada klip meme lokal. Unggah 1-3 klip reaksi singkat favorit Anda di atas.
          </div>

          <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <article
              v-for="clip in clips"
              :key="clip.id"
              class="p-3 rounded-lg space-y-2"
              style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
            >
              <video
                :src="`/api/meme-vault/${clip.id}/stream`"
                controls
                preload="metadata"
                class="w-full h-36 rounded object-cover bg-black"
              />
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-xs font-bold truncate">{{ clip.title }}</p>
                  <p class="text-[11px] studio-muted font-mono">
                    {{ CATEGORY_LABELS[clip.category] || clip.category }} | {{ clip.durationSec }}s
                  </p>
                </div>
                <button
                  type="button"
                  class="studio-btn-secondary px-2 py-1 text-[11px] shrink-0"
                  :disabled="deletingId === clip.id"
                  @click="handleDelete(clip.id)"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                  <span>{{ deletingId === clip.id ? '...' : 'Hapus' }}</span>
                </button>
              </div>
            </article>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
