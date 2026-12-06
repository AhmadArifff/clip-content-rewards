<script setup lang="ts">
import { AlertTriangle, CalendarX2 } from 'lucide-vue-next';
import { formatReadableDateId } from '~/utils/calendar-grid';

defineProps<{
  open: boolean;
  clipTitle: string;
  campaignTitle: string;
  targetDate: string;
  deadlineDate: string;
}>();

const emit = defineEmits<{
  cancel: [];
  confirm: [];
}>();
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center p-4"
      style="background: rgba(0, 0, 0, 0.58);"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="deadline-guard-title"
      @click.self="emit('cancel')"
    >
      <div class="studio-card w-full max-w-md p-5 space-y-4" style="background: var(--bg-surface); border-color: var(--status-err-fg);">
        <div class="flex items-start gap-3">
          <span class="w-10 h-10 rounded-lg inline-flex items-center justify-center shrink-0 studio-badge-err">
            <CalendarX2 class="w-5 h-5" />
          </span>
          <div class="space-y-1">
            <h2 id="deadline-guard-title" class="studio-heading text-base font-bold">
              Jadwal Melewati Tenggat Campaign!
            </h2>
            <p class="text-xs studio-muted leading-relaxed">
              Anda memindahkan klip <strong>{{ clipTitle }}</strong> ({{ campaignTitle }}) ke tanggal
              <strong>{{ formatReadableDateId(targetDate) }}</strong>, melewati tenggat akhir campaign
              <strong>{{ formatReadableDateId(deadlineDate) }}</strong>.
            </p>
          </div>
        </div>

        <div class="p-3 rounded text-xs studio-badge-warn flex items-start gap-2">
          <AlertTriangle class="w-4 h-4 shrink-0 mt-0.5" />
          <span>Video yang tayang setelah campaign ditutup berisiko tidak dihitung untuk pencairan reward payout.</span>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2">
          <button type="button" class="studio-btn-primary !min-h-[40px] text-xs" @click="emit('cancel')">
            Batalkan (Tetap Aman)
          </button>
          <button type="button" class="studio-btn-secondary !min-h-[40px] text-xs" @click="emit('confirm')">
            Tetap Pindahkan Lewat Tenggat
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
