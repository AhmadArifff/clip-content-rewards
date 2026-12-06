<script setup lang="ts">
import { ref, watch } from 'vue';
import type { CalendarTimeBandId, PublishStatus } from '@clip/shared';
import { CalendarDays, CheckCircle2, RotateCcw, Save, X } from 'lucide-vue-next';
import { CALENDAR_TIME_BANDS, defaultSlotForBand, resolveTimeBandFromSlot } from '~/utils/calendar-grid';

export interface QuickMoveClipTarget {
  clipId: string;
  angleTitle: string;
  campaignTitle: string;
  campaignDeadlineDate: string | null;
  platformLabel: string;
  scheduledDate: string | null;
  scheduledSlot: string | null;
  publishStatus: PublishStatus;
  publishedUrl: string | null;
  calendarNote: string | null;
}

const props = defineProps<{
  open: boolean;
  target: QuickMoveClipTarget | null;
  saving?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  save: [payload: {
    clipId: string;
    scheduledDate: string | null;
    scheduledSlot: string | null;
    publishStatus: PublishStatus;
    publishedUrl: string | null;
    calendarNote: string | null;
  }];
}>();

const dateVal = ref('');
const slotVal = ref('19:00-21:00 WIB');
const activeBand = ref<CalendarTimeBandId>('evening');
const statusVal = ref<PublishStatus>('scheduled');
const urlVal = ref('');
const noteVal = ref('');

watch(
  () => [props.open, props.target] as const,
  ([isOpen, target]) => {
    if (!isOpen || !target) return;
    dateVal.value = target.scheduledDate ?? '';
    slotVal.value = target.scheduledSlot ?? '19:00-21:00 WIB';
    activeBand.value = resolveTimeBandFromSlot(slotVal.value);
    statusVal.value = target.publishStatus;
    urlVal.value = target.publishedUrl ?? '';
    noteVal.value = target.calendarNote ?? '';
  },
  { immediate: true }
);

function selectBand(bandId: CalendarTimeBandId) {
  activeBand.value = bandId;
  slotVal.value = defaultSlotForBand(bandId);
}

function submitSave(overrideStatus?: PublishStatus) {
  if (!props.target) return;
  let nextStatus: PublishStatus =
    overrideStatus ?? (dateVal.value && statusVal.value === 'unscheduled' ? 'scheduled' : statusVal.value);
  if (!dateVal.value && nextStatus === 'scheduled') {
    nextStatus = 'unscheduled';
  }
  emit('save', {
    clipId: props.target.clipId,
    scheduledDate: dateVal.value || null,
    scheduledSlot: slotVal.value.trim() || null,
    publishStatus: nextStatus,
    publishedUrl: urlVal.value.trim() || null,
    calendarNote: noteVal.value.trim() || null
  });
}

function submitUnschedule() {
  if (!props.target) return;
  emit('save', {
    clipId: props.target.clipId,
    scheduledDate: null,
    scheduledSlot: slotVal.value.trim() || null,
    publishStatus: 'unscheduled',
    publishedUrl: urlVal.value.trim() || null,
    calendarNote: noteVal.value.trim() || null
  });
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && target"
      class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4"
      style="background: rgba(0, 0, 0, 0.55);"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-move-title"
      @click.self="emit('close')"
    >
      <div class="studio-card w-full max-w-lg p-5 space-y-4 max-h-[92vh] overflow-y-auto" style="background: var(--bg-surface);">
        <div class="flex items-start justify-between gap-3">
          <div class="space-y-0.5 min-w-0">
            <p class="text-[11px] font-mono uppercase studio-muted">{{ target.platformLabel }} | {{ target.campaignTitle }}</p>
            <h2 id="quick-move-title" class="studio-heading text-lg font-bold leading-snug break-words">
              Atur &amp; Pindah Jadwal: {{ target.angleTitle }}
            </h2>
            <p v-if="target.campaignDeadlineDate" class="text-xs font-semibold" style="color: var(--status-err-fg);">
              Batas tenggat campaign: {{ target.campaignDeadlineDate }}
            </p>
          </div>
          <button
            type="button"
            class="studio-btn-secondary !min-h-[36px] !px-2 shrink-0"
            aria-label="Tutup modal pindah jadwal"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="space-y-3 text-xs">
          <div class="space-y-1">
            <label for="qm-date" class="block font-semibold">Tanggal Tayang</label>
            <input id="qm-date" v-model="dateVal" type="date" class="studio-input !min-h-[42px] font-mono text-xs" />
          </div>

          <div class="space-y-1.5">
            <span class="block font-semibold">Pilih Pita Jam Cepat</span>
            <div class="grid grid-cols-3 gap-2">
              <button
                v-for="band in CALENDAR_TIME_BANDS"
                :key="band.id"
                type="button"
                class="px-2.5 py-2 rounded text-center font-semibold min-h-[42px] transition-colors"
                :style="
                  activeBand === band.id
                    ? { backgroundColor: 'var(--accent-bg)', color: 'var(--accent-fg)' }
                    : { backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }
                "
                @click="selectBand(band.id)"
              >
                <span class="block text-xs">{{ band.label }}</span>
                <span class="block text-[10px] opacity-80 font-mono">{{ band.rangeLabel }}</span>
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label for="qm-slot" class="block font-semibold">Slot Jam Spesifik</label>
              <input id="qm-slot" v-model="slotVal" type="text" placeholder="19:00-21:00 WIB" class="studio-input !min-h-[40px] font-mono text-xs" />
            </div>
            <div class="space-y-1">
              <label for="qm-status" class="block font-semibold">Status Publikasi</label>
              <select id="qm-status" v-model="statusVal" class="studio-input !min-h-[40px] text-xs py-1">
                <option value="unscheduled">Belum Dijadwalkan</option>
                <option value="scheduled">Terjadwal</option>
                <option value="published">Sudah Tayang</option>
              </select>
            </div>
          </div>

          <div class="space-y-1">
            <label for="qm-url" class="block font-semibold">Tautan Postingan (Opsional)</label>
            <input id="qm-url" v-model="urlVal" type="text" maxlength="280" placeholder="https://www.tiktok.com/@akun/video/..." class="studio-input !min-h-[40px] text-xs" />
          </div>

          <div class="space-y-1">
            <label for="qm-note" class="block font-semibold">Catatan Uploader (Opsional)</label>
            <input id="qm-note" v-model="noteVal" type="text" maxlength="280" placeholder="Misal: pakai sound trending #1, balas komentar 15 menit pertama" class="studio-input !min-h-[40px] text-xs" />
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-2" style="border-top: 1px solid var(--border-color);">
          <button
            v-if="target.scheduledDate"
            type="button"
            class="studio-btn-secondary !min-h-[40px] text-xs studio-muted"
            :disabled="saving"
            @click="submitUnschedule"
          >
            <RotateCcw class="w-3.5 h-3.5" />
            <span>Kembali ke Dock</span>
          </button>
          <span v-else class="inline-flex items-center gap-1 text-[11px] studio-muted">
            <CalendarDays class="w-3.5 h-3.5" />
            <span>Pilih tanggal untuk menjadwalkan</span>
          </span>

          <div class="flex flex-wrap items-center gap-2">
            <button
              v-if="target.publishStatus !== 'published'"
              type="button"
              class="studio-btn-secondary !min-h-[40px] text-xs"
              :disabled="saving"
              @click="submitSave('published')"
            >
              <CheckCircle2 class="w-3.5 h-3.5" />
              <span>Tandai Tayang</span>
            </button>
            <button
              type="button"
              class="studio-btn-primary !min-h-[40px] text-xs"
              :disabled="saving"
              @click="submitSave()"
            >
              <Save class="w-3.5 h-3.5" />
              <span>{{ saving ? 'Menyimpan...' : 'Simpan Jadwal' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
