<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  formatStudioPlatformLabel,
  type CalendarEvaluationCheckpoint,
  type CalendarTimeBandId,
  type PublishStatus
} from '@clip/shared';
import {
  AlertTriangle,
  ArrowRightLeft,
  Award,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Flag,
  GripVertical,
  LayoutGrid,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Table2
} from 'lucide-vue-next';
import StudioShell from '~/components/layout/StudioShell.vue';
import CalendarQuickMoveModal, { type QuickMoveClipTarget } from '~/components/calendar/CalendarQuickMoveModal.vue';
import CalendarDeadlineGuardModal from '~/components/calendar/CalendarDeadlineGuardModal.vue';
import { apiRequest } from '~/composables/useApi';
import { useThemeCopy } from '~/composables/useThemeCopy';
import { useWorkspaceStore } from '~/stores/workspace';
import {
  CALENDAR_TIME_BANDS,
  addDaysDateKey,
  buildCalendarIcsContent,
  buildMonthCells,
  buildWeekDays,
  defaultSlotForBand,
  formatMonthHeadingId,
  formatReadableDateId,
  formatWeekRangeHeadingId,
  getMondayOfWeek,
  resolveTimeBandFromSlot,
  todayLocalDateKey
} from '~/utils/calendar-grid';

interface CalendarCampaignOption {
  id: string;
  title: string;
  brandOwner: string | null;
  deadlineDate: string | null;
}

interface CalendarSummary {
  totalReadyClips: number;
  scheduledCount: number;
  publishedCount: number;
  unscheduledCount: number;
  approvedCount: number;
  briefPassCount: number;
  avgViralScore: number;
  afterDeadlineCount: number;
  collisionCount: number;
  evaluationCheckpointsCount: number;
}

interface CalendarClipItem {
  itemType?: 'clipper' | 'affiliate';
  clipId: string;
  batchId: string;
  campaignId: string;
  campaignTitle: string;
  campaignDeadlineDate: string | null;
  brandOwner: string | null;
  sequenceIndex: number;
  angleTitle: string;
  hookSummary: string | null;
  platform: string;
  countryCode: string;
  ageGroup: string;
  isApproved: boolean;
  publishStatus: PublishStatus;
  scheduledDate: string | null;
  scheduledSlot: string | null;
  isAfterDeadline: boolean;
  hasTimeCollision: boolean;
  collisionNote: string | null;
  publishedUrl: string | null;
  calendarNote: string | null;
  versionNumber: number;
  actualDurationSec: number | null;
  viralScoreTotal: number | null;
  briefCompliance: string | null;
  framingMode: string | null;
  audioSummary: string;
  recommendedTimezone: string;
  recommendedSlots: string[];
  titleOption1: string;
  mandatoryHashtags: string;
}

interface CalendarOverviewResponse {
  campaigns: CalendarCampaignOption[];
  summary: CalendarSummary;
  evaluationCheckpoints: CalendarEvaluationCheckpoint[];
  items: CalendarClipItem[];
}

interface DraftSchedule {
  scheduledDate: string;
  scheduledSlot: string;
  publishStatus: PublishStatus;
  publishedUrl: string;
  calendarNote: string;
}

interface PendingMoveIntent {
  clip: CalendarClipItem;
  targetDate: string | null;
  targetSlot: string | null;
  targetStatus: PublishStatus;
  publishedUrl?: string | null;
  calendarNote?: string | null;
}

interface UndoRecord {
  clipId: string;
  angleTitle: string;
  message: string;
  prevDate: string | null;
  prevSlot: string | null;
  prevStatus: PublishStatus;
  prevUrl: string | null;
  prevNote: string | null;
}

const route = useRoute();
const copy = useThemeCopy();
const workspaceStore = useWorkspaceStore();

const todayKey = todayLocalDateKey();
const campaigns = ref<CalendarCampaignOption[]>([]);
const summary = ref<CalendarSummary>({
  totalReadyClips: 0,
  scheduledCount: 0,
  publishedCount: 0,
  unscheduledCount: 0,
  approvedCount: 0,
  briefPassCount: 0,
  avgViralScore: 0,
  afterDeadlineCount: 0,
  collisionCount: 0,
  evaluationCheckpointsCount: 0
});
const evaluationCheckpoints = ref<CalendarEvaluationCheckpoint[]>([]);
const items = ref<CalendarClipItem[]>([]);
const drafts = ref<Record<string, DraftSchedule>>({});

const filterCampaignId = ref(typeof route.query.campaignId === 'string' ? route.query.campaignId : '');
const filterPlatform = ref('all');
const filterStatus = ref('all');
const filterOnlyApproved = ref(false);
const viewMode = ref<'week' | 'month' | 'table'>('week');
const dockTab = ref<'all' | 'approved'>('all');
const anchorDateKey = ref(todayKey);
const mobileSelectedDateKey = ref(todayKey);
const dockExpandedMobile = ref(true);

// Drag & Drop + Animasi + Undo State
const draggingClipId = ref<string | null>(null);
const dragOverCellKey = ref<string | null>(null);
const recentlySettledClipId = ref<string | null>(null);
const undoState = ref<UndoRecord | null>(null);
let undoTimer: ReturnType<typeof setTimeout> | null = null;
let settleTimer: ReturnType<typeof setTimeout> | null = null;

// Modals State
const quickMoveOpen = ref(false);
const quickMoveTarget = ref<QuickMoveClipTarget | null>(null);
const deadlineGuardIntent = ref<PendingMoveIntent | null>(null);

const loading = ref(false);
const autoScheduling = ref(false);
const exportingExcel = ref(false);
const savingClipId = ref('');
const errorMsg = ref('');
const noticeMsg = ref('');
const warningMsg = ref('');

const isAffiliateContext = computed(() => {
  if (route.query.workspace === 'affiliate') return true;
  if (route.query.workspace === 'clipper') return false;
  return workspaceStore.current === 'affiliate';
});

const weekStartKey = computed(() => getMondayOfWeek(anchorDateKey.value));
const weekDays = computed(() => buildWeekDays(anchorDateKey.value, todayKey));
const monthCells = computed(() => buildMonthCells(anchorDateKey.value, todayKey));

const periodHeading = computed(() => {
  if (viewMode.value === 'month') return formatMonthHeadingId(anchorDateKey.value);
  return formatWeekRangeHeadingId(weekStartKey.value);
});

const deadlinesByDate = computed(() => {
  const map = new Map<string, CalendarCampaignOption[]>();
  for (const camp of campaigns.value) {
    if (!camp.deadlineDate) continue;
    if (filterCampaignId.value && camp.id !== filterCampaignId.value) continue;
    const arr = map.get(camp.deadlineDate) ?? [];
    arr.push(camp);
    map.set(camp.deadlineDate, arr);
  }
  return map;
});

const checkpointsByDate = computed(() => {
  const map = new Map<string, CalendarEvaluationCheckpoint[]>();
  for (const cp of evaluationCheckpoints.value) {
    const arr = map.get(cp.targetDate) ?? [];
    arr.push(cp);
    map.set(cp.targetDate, arr);
  }
  return map;
});

const unscheduledDockClips = computed(() => {
  return items.value
    .filter((item) => !item.scheduledDate || item.publishStatus === 'unscheduled')
    .sort((a, b) => {
      if (a.isApproved !== b.isApproved) return a.isApproved ? -1 : 1;
      return (b.viralScoreTotal ?? 0) - (a.viralScoreTotal ?? 0);
    });
});

const dockVisibleClips = computed(() => {
  if (dockTab.value === 'approved') {
    return unscheduledDockClips.value.filter((c) => c.isApproved);
  }
  return unscheduledDockClips.value;
});

const dockApprovedCount = computed(() => unscheduledDockClips.value.filter((c) => c.isApproved).length);

const scheduledItems = computed(() =>
  items.value.filter((item) => Boolean(item.scheduledDate) && item.publishStatus !== 'unscheduled')
);

const clipsByDateMap = computed(() => {
  const map = new Map<string, CalendarClipItem[]>();
  for (const item of scheduledItems.value) {
    if (!item.scheduledDate) continue;
    const arr = map.get(item.scheduledDate) ?? [];
    arr.push(item);
    map.set(item.scheduledDate, arr);
  }
  return map;
});

const draggingClipObj = computed(() =>
  draggingClipId.value ? items.value.find((i) => i.clipId === draggingClipId.value) ?? null : null
);

function getClipsForDayBand(dateKey: string, bandId: CalendarTimeBandId): CalendarClipItem[] {
  const list = clipsByDateMap.value.get(dateKey) ?? [];
  return list.filter((item) => resolveTimeBandFromSlot(item.scheduledSlot) === bandId);
}

function getClipsForDate(dateKey: string): CalendarClipItem[] {
  return clipsByDateMap.value.get(dateKey) ?? [];
}

function getDeadlinesForDate(dateKey: string): CalendarCampaignOption[] {
  return deadlinesByDate.value.get(dateKey) ?? [];
}

function getCheckpointsForDate(dateKey: string): CalendarEvaluationCheckpoint[] {
  return checkpointsByDate.value.get(dateKey) ?? [];
}

function isDropOverDeadline(dateKey: string): boolean {
  const clip = draggingClipObj.value;
  if (!clip?.campaignDeadlineDate) return false;
  return dateKey > clip.campaignDeadlineDate;
}

function platformBadgeLabel(platform: string): string {
  return formatStudioPlatformLabel(platform);
}

function platformShortTag(platform: string): string {
  if (platform === 'tiktok') return 'TikTok';
  if (platform === 'instagram_reels') return 'IG Reels';
  if (platform === 'youtube_shorts') return 'YT Shorts';
  if (platform === 'youtube_long') return 'YT 16:9';
  if (platform === 'tiktok_shop') return 'TT Shop';
  if (platform === 'shopee_video') return 'Shopee';
  if (platform === 'tokopedia') return 'Tokped';
  return platform;
}

function publishStatusLabel(status: PublishStatus): string {
  if (status === 'published') return 'Sudah Tayang';
  if (status === 'scheduled') return 'Terjadwal';
  return 'Belum Dijadwalkan';
}

function publishStatusBadgeClass(status: PublishStatus): string {
  if (status === 'published') return 'studio-badge-ok';
  if (status === 'scheduled') return 'studio-badge-warn';
  return 'studio-badge-muted';
}

function scoreBadgeClass(score: number | null): string {
  if (typeof score !== 'number') return 'studio-badge-warn';
  if (score >= 80) return 'studio-badge-ok';
  if (score >= 65) return 'studio-badge-warn';
  return 'studio-badge-err';
}

function isAffiliateItem(clip?: { itemType?: 'clipper' | 'affiliate' } | null): boolean {
  return clip?.itemType === 'affiliate' || isAffiliateContext.value;
}

function detailRouteForItem(clipId: string, itemType?: 'clipper' | 'affiliate'): string {
  if (itemType === 'affiliate' || isAffiliateContext.value) {
    return `/affiliate/studio?projectId=${encodeURIComponent(clipId)}`;
  }
  return `/clips/${clipId}`;
}

function auditRouteForCheckpoint(clipId: string, label: string): string {
  const ws = isAffiliateContext.value ? 'affiliate' : 'clipper';
  const stage = label.toLowerCase().replace('+', '');
  return `/audit?workspace=${ws}&entityId=${encodeURIComponent(clipId)}&stage=${encodeURIComponent(stage)}`;
}

function buildQueryParams(): string {
  const qs = new URLSearchParams();
  if (isAffiliateContext.value) qs.set('workspace', 'affiliate');
  if (filterCampaignId.value) qs.set('campaignId', filterCampaignId.value);
  if (filterPlatform.value !== 'all') qs.set('platform', filterPlatform.value);
  if (filterStatus.value !== 'all') qs.set('publishStatus', filterStatus.value);
  if (filterOnlyApproved.value) qs.set('onlyApproved', 'true');
  const str = qs.toString();
  return str ? `?${str}` : '';
}

function hydrateDrafts(list: CalendarClipItem[]) {
  const next: Record<string, DraftSchedule> = {};
  for (const item of list) {
    next[item.clipId] = {
      scheduledDate: item.scheduledDate ?? '',
      scheduledSlot: item.scheduledSlot ?? item.recommendedSlots[0] ?? '19:00-21:00 WIB',
      publishStatus: item.publishStatus,
      publishedUrl: item.publishedUrl ?? '',
      calendarNote: item.calendarNote ?? ''
    };
  }
  drafts.value = next;
}

function shiftPeriod(direction: -1 | 1) {
  if (viewMode.value === 'month') {
    const [y, m] = anchorDateKey.value.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + direction, 1, 12, 0, 0));
    anchorDateKey.value = dt.toISOString().slice(0, 10);
    return;
  }
  anchorDateKey.value = addDaysDateKey(anchorDateKey.value, direction * 7);
  mobileSelectedDateKey.value = getMondayOfWeek(anchorDateKey.value);
}

function goToToday() {
  anchorDateKey.value = todayKey;
  mobileSelectedDateKey.value = todayKey;
}

function triggerSettleAnimation(clipId: string) {
  recentlySettledClipId.value = clipId;
  if (settleTimer) clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    recentlySettledClipId.value = null;
  }, 420);
}

function pushUndoToast(record: UndoRecord) {
  undoState.value = record;
  if (undoTimer) clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    undoState.value = null;
  }, 5500);
}

async function fetchCalendar() {
  loading.value = true;
  errorMsg.value = '';
  try {
    const res = await apiRequest<CalendarOverviewResponse>(`/api/calendar${buildQueryParams()}`);
    if (res.data) {
      campaigns.value = res.data.campaigns;
      summary.value = res.data.summary;
      evaluationCheckpoints.value = res.data.evaluationCheckpoints ?? [];
      items.value = res.data.items;
      hydrateDrafts(res.data.items);
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal memuat data kalender konten.';
  } finally {
    loading.value = false;
  }
}

async function executeScheduleMove(intent: PendingMoveIntent, skipUndo = false) {
  const targetClip = items.value.find((c) => c.clipId === intent.clip.clipId);
  if (!targetClip) return;

  const prevSnapshot: UndoRecord = {
    clipId: targetClip.clipId,
    angleTitle: targetClip.angleTitle,
    message: intent.targetDate
      ? `Dipindahkan ke ${formatReadableDateId(intent.targetDate)} (${intent.targetSlot ?? '19:00-21:00 WIB'})`
      : 'Dikembalikan ke Dock Siap Upload',
    prevDate: targetClip.scheduledDate,
    prevSlot: targetClip.scheduledSlot,
    prevStatus: targetClip.publishStatus,
    prevUrl: targetClip.publishedUrl,
    prevNote: targetClip.calendarNote
  };

  // Optimistic UI update + animasi mendarat
  targetClip.scheduledDate = intent.targetDate;
  targetClip.scheduledSlot = intent.targetSlot;
  targetClip.publishStatus = intent.targetStatus;
  if (intent.publishedUrl !== undefined) targetClip.publishedUrl = intent.publishedUrl;
  if (intent.calendarNote !== undefined) targetClip.calendarNote = intent.calendarNote;
  targetClip.isAfterDeadline = Boolean(
    intent.targetDate && targetClip.campaignDeadlineDate && intent.targetDate > targetClip.campaignDeadlineDate
  );
  triggerSettleAnimation(targetClip.clipId);

  savingClipId.value = targetClip.clipId;
  errorMsg.value = '';
  warningMsg.value = '';

  try {
    const scheduleEndpoint = isAffiliateItem(targetClip)
      ? `/api/affiliate/projects/${targetClip.clipId}/schedule`
      : `/api/clips/${targetClip.clipId}/schedule`;
    await apiRequest(scheduleEndpoint, {
      method: 'PATCH',
      body: JSON.stringify({
        scheduledDate: intent.targetDate,
        scheduledSlot: intent.targetSlot,
        publishStatus: intent.targetStatus,
        ...(intent.publishedUrl !== undefined ? { publishedUrl: intent.publishedUrl } : {}),
        ...(intent.calendarNote !== undefined ? { calendarNote: intent.calendarNote } : {})
      })
    });

    if (!skipUndo) {
      pushUndoToast(prevSnapshot);
    } else {
      noticeMsg.value = 'Perubahan jadwal berhasil dibatalkan (Undo).';
    }
    await fetchCalendar();
  } catch (err) {
    // Auto-rollback bila HTTP PATCH gagal
    targetClip.scheduledDate = prevSnapshot.prevDate;
    targetClip.scheduledSlot = prevSnapshot.prevSlot;
    targetClip.publishStatus = prevSnapshot.prevStatus;
    targetClip.publishedUrl = prevSnapshot.prevUrl;
    targetClip.calendarNote = prevSnapshot.prevNote;
    errorMsg.value = err instanceof Error ? err.message : 'Gagal memperbarui jadwal klip. Jadwal dikembalikan ke posisi asal.';
  } finally {
    savingClipId.value = '';
  }
}

async function requestScheduleMove(intent: PendingMoveIntent) {
  const clip = intent.clip;
  if (
    intent.targetDate &&
    clip.campaignDeadlineDate &&
    intent.targetDate > clip.campaignDeadlineDate &&
    intent.targetStatus !== 'unscheduled'
  ) {
    deadlineGuardIntent.value = intent;
    return;
  }
  await executeScheduleMove(intent);
}

async function confirmDeadlineGuardMove() {
  const intent = deadlineGuardIntent.value;
  deadlineGuardIntent.value = null;
  if (!intent) return;
  await executeScheduleMove(intent);
}

async function handleUndoMove() {
  const rec = undoState.value;
  undoState.value = null;
  if (undoTimer) clearTimeout(undoTimer);
  if (!rec) return;
  const clip = items.value.find((c) => c.clipId === rec.clipId);
  if (!clip) return;
  await executeScheduleMove(
    {
      clip,
      targetDate: rec.prevDate,
      targetSlot: rec.prevSlot,
      targetStatus: rec.prevStatus,
      publishedUrl: rec.prevUrl,
      calendarNote: rec.prevNote
    },
    true
  );
}

// HTML5 Drag & Drop Handlers
function onDragStart(event: DragEvent, clip: CalendarClipItem) {
  draggingClipId.value = clip.clipId;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', clip.clipId);
  }
}

function onDragEnd() {
  draggingClipId.value = null;
  dragOverCellKey.value = null;
}

function onCellDragOver(event: DragEvent, cellKey: string) {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  dragOverCellKey.value = cellKey;
}

function onCellDragLeave(cellKey: string) {
  if (dragOverCellKey.value === cellKey) {
    dragOverCellKey.value = null;
  }
}

async function onDropToWeekCell(event: DragEvent, dateKey: string, bandId: CalendarTimeBandId) {
  event.preventDefault();
  const clipId = event.dataTransfer?.getData('text/plain') || draggingClipId.value;
  onDragEnd();
  if (!clipId) return;
  const clip = items.value.find((c) => c.clipId === clipId);
  if (!clip) return;

  const targetSlot = defaultSlotForBand(bandId);
  const nextStatus: PublishStatus = clip.publishStatus === 'published' ? 'published' : 'scheduled';
  if (clip.scheduledDate === dateKey && clip.scheduledSlot === targetSlot && clip.publishStatus === nextStatus) {
    return;
  }

  await requestScheduleMove({
    clip,
    targetDate: dateKey,
    targetSlot,
    targetStatus: nextStatus
  });
}

async function onDropToMonthCell(event: DragEvent, dateKey: string) {
  event.preventDefault();
  const clipId = event.dataTransfer?.getData('text/plain') || draggingClipId.value;
  onDragEnd();
  if (!clipId) return;
  const clip = items.value.find((c) => c.clipId === clipId);
  if (!clip) return;

  const targetSlot = clip.scheduledSlot || clip.recommendedSlots[0] || '19:00-21:00 WIB';
  const nextStatus: PublishStatus = clip.publishStatus === 'published' ? 'published' : 'scheduled';
  if (clip.scheduledDate === dateKey && clip.publishStatus === nextStatus) {
    return;
  }

  await requestScheduleMove({
    clip,
    targetDate: dateKey,
    targetSlot,
    targetStatus: nextStatus
  });
}

async function onDropToDock(event: DragEvent) {
  event.preventDefault();
  const clipId = event.dataTransfer?.getData('text/plain') || draggingClipId.value;
  onDragEnd();
  if (!clipId) return;
  const clip = items.value.find((c) => c.clipId === clipId);
  if (!clip || clip.publishStatus === 'unscheduled') return;

  await executeScheduleMove({
    clip,
    targetDate: null,
    targetSlot: clip.scheduledSlot,
    targetStatus: 'unscheduled'
  });
}

// Quick-Move Modal (Mobile 390px + Desktop Edit)
function openQuickMove(clip: CalendarClipItem) {
  quickMoveTarget.value = {
    clipId: clip.clipId,
    angleTitle: clip.angleTitle,
    campaignTitle: clip.campaignTitle,
    campaignDeadlineDate: clip.campaignDeadlineDate,
    platformLabel: platformBadgeLabel(clip.platform),
    scheduledDate: clip.scheduledDate ?? mobileSelectedDateKey.value,
    scheduledSlot: clip.scheduledSlot,
    publishStatus: clip.publishStatus,
    publishedUrl: clip.publishedUrl,
    calendarNote: clip.calendarNote
  };
  quickMoveOpen.value = true;
}

async function handleQuickMoveSave(payload: {
  clipId: string;
  scheduledDate: string | null;
  scheduledSlot: string | null;
  publishStatus: PublishStatus;
  publishedUrl: string | null;
  calendarNote: string | null;
}) {
  const clip = items.value.find((c) => c.clipId === payload.clipId);
  quickMoveOpen.value = false;
  if (!clip) return;

  const finalDate =
    payload.publishStatus === 'published' && !payload.scheduledDate
      ? todayLocalDateKey()
      : payload.scheduledDate;

  await requestScheduleMove({
    clip,
    targetDate: finalDate,
    targetSlot: payload.scheduledSlot,
    targetStatus: payload.publishStatus,
    publishedUrl: payload.publishedUrl,
    calendarNote: payload.calendarNote
  });
}

async function handleMarkPublishedQuick(clip: CalendarClipItem) {
  await executeScheduleMove({
    clip,
    targetDate: clip.scheduledDate ?? todayLocalDateKey(),
    targetSlot: clip.scheduledSlot ?? clip.recommendedSlots[0] ?? '19:00-21:00 WIB',
    targetStatus: 'published'
  });
}

// Table Mode Inline Save (Backward Compatible dengan M14)
async function handleSaveTableRow(clipId: string, overrideStatus?: PublishStatus) {
  const draft = drafts.value[clipId];
  const clip = items.value.find((c) => c.clipId === clipId);
  if (!draft || !clip) return;

  const nextStatus = overrideStatus ?? draft.publishStatus;
  const nextDate =
    overrideStatus === 'published' && !draft.scheduledDate
      ? todayLocalDateKey()
      : draft.scheduledDate || null;

  await requestScheduleMove({
    clip,
    targetDate: nextDate,
    targetSlot: draft.scheduledSlot.trim() || null,
    targetStatus: nextStatus,
    publishedUrl: draft.publishedUrl.trim() || null,
    calendarNote: draft.calendarNote.trim() || null
  });
}

async function handleAutoSchedule() {
  autoScheduling.value = true;
  errorMsg.value = '';
  noticeMsg.value = '';
  warningMsg.value = '';
  try {
    const res = await apiRequest<{
      scheduledCount: number;
      startDate: string;
      skippedPastDeadlineCount?: number;
      deadlineWarning?: string | null;
    }>('/api/calendar/auto-schedule', {
      method: 'POST',
      body: JSON.stringify({
        campaignId: filterCampaignId.value || undefined,
        startDate: todayLocalDateKey(),
        onlyApproved: filterOnlyApproved.value,
        maxPerPlatformPerDay: 2,
        respectDeadline: true
      })
    });

    const count = res.data?.scheduledCount ?? 0;
    noticeMsg.value =
      count > 0
        ? `Berhasil menjadwalkan otomatis ${count} variasi klip ke slot jam optimal mulai ${res.data?.startDate}!`
        : 'Semua variasi pada filter ini sudah terjadwal atau sudah tayang.';
    if (res.data?.deadlineWarning) {
      warningMsg.value = res.data.deadlineWarning;
    }
    await fetchCalendar();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal menjadwalkan klip otomatis.';
  } finally {
    autoScheduling.value = false;
  }
}

function handleExportIcs() {
  errorMsg.value = '';
  noticeMsg.value = '';
  const entries = scheduledItems.value
    .filter((i) => Boolean(i.scheduledDate))
    .map((i) => ({
      clipId: i.clipId,
      angleTitle: i.angleTitle,
      campaignTitle: i.campaignTitle,
      platformLabel: platformShortTag(i.platform),
      scheduledDate: i.scheduledDate!,
      scheduledSlot: i.scheduledSlot,
      publishStatus: publishStatusLabel(i.publishStatus),
      viralScoreTotal: i.viralScoreTotal,
      calendarNote: i.calendarNote
    }));

  const deadlines = campaigns.value
    .filter((c) => Boolean(c.deadlineDate))
    .map((c) => ({ id: c.id, title: c.title, deadlineDate: c.deadlineDate! }));

  if (entries.length === 0 && deadlines.length === 0) {
    errorMsg.value = 'Belum ada jadwal upload atau tenggat campaign untuk diekspor ke Google Calendar (.ics).';
    return;
  }

  const ics = buildCalendarIcsContent(entries, deadlines);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `jadwal-upload-studio-${todayLocalDateKey().replace(/-/g, '')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  noticeMsg.value = `Berkas kalender .ics berhasil diunduh (${entries.length} jadwal upload + ${deadlines.length} tenggat). Impor ke Google Calendar HP Anda!`;
}

async function handleExportExcel() {
  errorMsg.value = '';
  noticeMsg.value = '';

  if (items.value.length === 0) {
    errorMsg.value = 'Tidak ada data variasi klip yang cocok dengan filter untuk diekspor ke Excel.';
    return;
  }

  exportingExcel.value = true;
  try {
    const response = await fetch(`/api/export/calendar.xlsx${buildQueryParams()}`, {
      method: 'GET',
      credentials: 'include'
    });

    if (!response.ok) {
      let msg = 'Gagal menyusun laporan Excel (.xlsx).';
      try {
        const errPayload = (await response.json()) as { error?: { message?: string } };
        if (errPayload.error?.message) msg = errPayload.error.message;
      } catch {
        // Gunakan pesan default
      }
      errorMsg.value = msg;
      return;
    }

    const blob = await response.blob();
    const disp = response.headers.get('content-disposition') || '';
    const match = disp.match(/filename="([^"]+)"/i);
    const filename = match?.[1] || `laporan-kalender-${Date.now()}.xlsx`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    noticeMsg.value = `Laporan Excel 3-sheet berhasil diunduh: ${filename}`;
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Gagal mengunduh laporan Excel.';
  } finally {
    exportingExcel.value = false;
  }
}

watch([filterCampaignId, filterPlatform, filterStatus, filterOnlyApproved], () => {
  void fetchCalendar();
});

watch(isAffiliateContext, () => {
  filterCampaignId.value = '';
  filterPlatform.value = 'all';
  filterStatus.value = 'all';
  void fetchCalendar();
});

onMounted(() => {
  workspaceStore.syncFromRoute(route.path, route.query.workspace);
  void fetchCalendar();
});

onUnmounted(() => {
  if (undoTimer) clearTimeout(undoTimer);
  if (settleTimer) clearTimeout(settleTimer);
});
</script>

<template>
  <StudioShell>
    <div class="space-y-5 min-w-0">
      <!-- Header & Primary Actions -->
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1 min-w-0">
          <h1 class="studio-heading text-2xl md:text-3xl font-bold inline-flex items-center gap-2">
            <CalendarDays class="w-6 h-6 shrink-0" style="color: var(--accent-bg);" />
            <span>{{ copy.calendarTitle }}</span>
          </h1>
          <p class="text-sm studio-muted max-w-2xl leading-relaxed">
            Seret kartu klip langsung ke kotak tanggal &amp; pita jam ala Google Calendar (atau klik <strong>Pindah</strong> di HP), pantau pita merah tenggat campaign, dan ekspor ke Excel maupun Google Calendar (<code>.ics</code>).
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <NuxtLink
            v-if="isAffiliateContext"
            to="/affiliate/studio"
            class="studio-btn-primary text-xs"
          >
            <Sparkles class="w-4 h-4" />
            <span>Susun Sprint 7 Hari Affiliate</span>
          </NuxtLink>

          <button
            v-else
            type="button"
            class="studio-btn-primary text-xs"
            :disabled="autoScheduling || loading"
            @click="handleAutoSchedule"
          >
            <Sparkles class="w-4 h-4" />
            <span>{{ autoScheduling ? 'Menjadwalkan...' : 'Auto-Jadwalkan Sebelum Tenggat' }}</span>
          </button>

          <button
            type="button"
            class="studio-btn-secondary text-xs !min-h-[44px]"
            :disabled="loading"
            @click="handleExportIcs"
          >
            <CalendarPlus class="w-4 h-4" style="color: var(--accent-bg);" />
            <span>Impor Google Cal (.ics)</span>
          </button>

          <button
            v-if="!isAffiliateContext"
            type="button"
            class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold min-h-[44px] transition"
            style="background: var(--status-ok-bg); color: var(--status-ok-fg); border: 1.5px solid var(--status-ok-fg);"
            :disabled="exportingExcel || loading"
            @click="handleExportExcel"
          >
            <FileSpreadsheet class="w-4 h-4" />
            <span>{{ exportingExcel ? 'Menyusun .xlsx...' : 'Unduh Excel (.xlsx)' }}</span>
          </button>
        </div>
      </div>

      <!-- Strip Konteks Affiliate Saat Dibuka dari Workspace Affiliate -->
      <div
        v-if="isAffiliateContext"
        class="studio-card p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
        style="border-left: 4px solid var(--accent-bg);"
      >
        <div class="flex items-start gap-2.5 min-w-0">
          <ShoppingBag class="w-4 h-4 shrink-0 mt-0.5" style="color: var(--accent-bg);" />
          <div class="space-y-0.5">
            <p class="font-bold">Kalender Sprint 7 Hari Affiliate (TikTok Shop, Shopee Video &amp; Tokopedia)</p>
            <p class="studio-muted">
              Seret kartu video Affiliate langsung ke kotak tanggal &amp; pita jam untuk menjadwalkan ulang sprint, mencegah bentrok &lt;2 jam di marketplace yang sama, serta mengaktifkan pin evaluasi H+1/H+3/H+7.
            </p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <NuxtLink to="/affiliate/studio" class="studio-btn-secondary !min-h-[36px] text-xs">
            <span>Buka Studio Affiliate</span>
          </NuxtLink>
          <NuxtLink to="/affiliate" class="studio-btn-secondary !min-h-[36px] text-xs">
            <span>Brankas Produk</span>
          </NuxtLink>
        </div>
      </div>

      <div v-if="errorMsg" class="p-3.5 rounded text-sm font-medium studio-badge-err" role="alert">{{ errorMsg }}</div>
      <div v-if="warningMsg" class="p-3.5 rounded text-sm font-medium studio-badge-warn">{{ warningMsg }}</div>
      <div v-if="noticeMsg" class="p-3.5 rounded text-sm font-medium studio-badge-ok">{{ noticeMsg }}</div>

      <!-- 4 Kartu KPI Ringkasan -->
      <section class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div class="studio-card p-4 space-y-1">
          <span class="text-xs font-semibold studio-muted">Total Klip Siap</span>
          <p class="studio-heading text-2xl font-extrabold font-mono">{{ summary.totalReadyClips }}</p>
          <span class="text-[11px] studio-muted">Final: {{ summary.approvedCount }} | Brief PASS: {{ summary.briefPassCount }}</span>
        </div>

        <div class="studio-card p-4 space-y-1">
          <span class="text-xs font-semibold studio-muted">Terjadwal &amp; Dock</span>
          <p class="studio-heading text-2xl font-extrabold font-mono" style="color: var(--status-warn-fg);">
            {{ summary.scheduledCount }}
          </p>
          <span class="text-[11px] studio-muted">Di Dock Siap Upload: {{ summary.unscheduledCount }}</span>
        </div>

        <div class="studio-card p-4 space-y-1">
          <span class="text-xs font-semibold studio-muted">Sudah Tayang &amp; Audit</span>
          <p class="studio-heading text-2xl font-extrabold font-mono" style="color: var(--status-ok-fg);">
            {{ summary.publishedCount }}
          </p>
          <span class="text-[11px] studio-muted">Pin Evaluasi H+1/3/7: {{ summary.evaluationCheckpointsCount }}</span>
        </div>

        <div class="studio-card p-4 space-y-1">
          <span class="text-xs font-semibold studio-muted">Kesehatan Jadwal</span>
          <p
            class="studio-heading text-2xl font-extrabold font-mono"
            :style="{
              color:
                summary.afterDeadlineCount > 0
                  ? 'var(--status-err-fg)'
                  : summary.collisionCount > 0
                    ? 'var(--status-warn-fg)'
                    : 'var(--accent-bg)'
            }"
          >
            {{ summary.afterDeadlineCount + summary.collisionCount === 0 ? 'Aman' : `${summary.afterDeadlineCount + summary.collisionCount} Cek` }}
          </p>
          <span class="text-[11px] studio-muted">
            Lewat Tenggat: {{ summary.afterDeadlineCount }} | Bentrok &lt;2j: {{ summary.collisionCount }}
          </span>
        </div>
      </section>

      <!-- Bar Filter, Navigasi Periode & Switch 3 Mode Tampilan -->
      <section class="studio-card p-4 space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="space-y-1">
            <label for="cal-campaign" class="block text-xs font-semibold">{{ isAffiliateContext ? 'Produk Affiliate' : 'Campaign' }}</label>
            <select id="cal-campaign" v-model="filterCampaignId" class="studio-input !min-h-[40px] text-xs py-1">
              <option value="">{{ isAffiliateContext ? 'Semua Produk Affiliate' : 'Semua Campaign' }}</option>
              <option v-for="c in campaigns" :key="c.id" :value="c.id">
                {{ c.title }}{{ c.deadlineDate ? ` (Tenggat: ${c.deadlineDate})` : '' }}
              </option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="cal-platform" class="block text-xs font-semibold">{{ isAffiliateContext ? 'Marketplace' : 'Platform' }}</label>
            <select id="cal-platform" v-model="filterPlatform" class="studio-input !min-h-[40px] text-xs py-1">
              <option value="all">{{ isAffiliateContext ? 'Semua Marketplace' : 'Semua Platform' }}</option>
              <template v-if="isAffiliateContext">
                <option value="tiktok_shop">TikTok Shop (Keranjang Kuning)</option>
                <option value="shopee_video">Shopee Video (Keranjang Oranye)</option>
                <option value="tokopedia">Tokopedia Video</option>
              </template>
              <template v-else>
                <option value="tiktok">TikTok (9:16)</option>
                <option value="instagram_reels">Instagram Reels (9:16)</option>
                <option value="youtube_shorts">YouTube Shorts (9:16)</option>
                <option value="youtube_long">YouTube Standard (16:9)</option>
              </template>
            </select>
          </div>

          <div class="space-y-1">
            <label for="cal-status" class="block text-xs font-semibold">Status Publikasi</label>
            <select id="cal-status" v-model="filterStatus" class="studio-input !min-h-[40px] text-xs py-1">
              <option value="all">Semua Status</option>
              <option value="unscheduled">Belum Dijadwalkan</option>
              <option value="scheduled">Terjadwal</option>
              <option value="published">Sudah Tayang</option>
            </select>
          </div>

          <div class="flex items-center gap-2 pt-3 lg:pt-5">
            <label class="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer min-h-[38px]">
              <input id="cal-approved" v-model="filterOnlyApproved" type="checkbox" class="w-4 h-4 accent-emerald-600" />
              <span>Hanya Klip Final</span>
            </label>
          </div>
        </div>

        <div
          class="pt-3 flex flex-wrap items-center justify-between gap-3"
          style="border-top: 1px solid var(--border-color);"
        >
          <!-- Navigasi Periode Google Calendar -->
          <div v-if="viewMode !== 'table'" class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              class="studio-btn-secondary !min-h-[36px] !px-2.5 text-xs"
              aria-label="Periode sebelumnya"
              @click="shiftPeriod(-1)"
            >
              <ChevronLeft class="w-4 h-4" />
            </button>
            <button
              type="button"
              class="studio-btn-secondary !min-h-[36px] !px-3 text-xs font-bold"
              @click="goToToday"
            >
              Hari Ini
            </button>
            <button
              type="button"
              class="studio-btn-secondary !min-h-[36px] !px-2.5 text-xs"
              aria-label="Periode berikutnya"
              @click="shiftPeriod(1)"
            >
              <ChevronRight class="w-4 h-4" />
            </button>
            <span class="studio-heading font-bold text-sm md:text-base ml-1">{{ periodHeading }}</span>
          </div>
          <div v-else class="text-xs studio-muted font-medium">
            Menampilkan seluruh variasi siap tayang dalam bentuk tabel matriks lengkap.
          </div>

          <!-- Pemilih 3 Mode Tampilan -->
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              class="px-3 py-2 rounded text-xs font-bold inline-flex items-center gap-1.5 min-h-[38px]"
              :style="viewMode === 'week' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-elevated)' }"
              @click="viewMode = 'week'"
            >
              <Clock class="w-3.5 h-3.5" />
              <span>Mingguan (7 Hari)</span>
            </button>
            <button
              type="button"
              class="px-3 py-2 rounded text-xs font-bold inline-flex items-center gap-1.5 min-h-[38px]"
              :style="viewMode === 'month' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-elevated)' }"
              @click="viewMode = 'month'"
            >
              <LayoutGrid class="w-3.5 h-3.5" />
              <span>Bulanan</span>
            </button>
            <button
              type="button"
              class="px-3 py-2 rounded text-xs font-bold inline-flex items-center gap-1.5 min-h-[38px]"
              :style="viewMode === 'table' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-elevated)' }"
              @click="viewMode = 'table'"
            >
              <Table2 class="w-3.5 h-3.5" />
              <span>Tabel Matriks</span>
            </button>
            <button
              type="button"
              class="studio-btn-secondary !min-h-[38px] !px-2.5"
              title="Segarkan data kalender"
              :disabled="loading"
              @click="fetchCalendar"
            >
              <RefreshCw class="w-4 h-4" :class="{ 'animate-spin': loading }" />
            </button>
          </div>
        </div>
      </section>

      <!-- State Kosong -->
      <section v-if="!loading && items.length === 0" class="studio-card p-8 text-center space-y-3">
        <CalendarDays class="w-10 h-10 mx-auto studio-muted" />
        <h2 class="studio-heading text-lg font-bold">
          {{ isAffiliateContext ? 'Belum Ada Jadwal Video Affiliate pada Filter Ini' : 'Belum Ada Klip Siap Tayang pada Filter Ini' }}
        </h2>
        <p class="text-sm studio-muted max-w-md mx-auto">
          {{
            isAffiliateContext
              ? 'Buka Studio Video Affiliate dan klik Auto-Generate Sprint 7 Hari untuk membuat 7 jadwal video produk otomatis.'
              : 'Buat variasi video pada menu Campaign terlebih dahulu atau longgarkan filter status agar klip muncul di Dock Siap Upload & Kalender.'
          }}
        </p>
        <NuxtLink :to="isAffiliateContext ? '/affiliate/studio' : '/campaigns'" class="studio-btn-primary text-xs inline-flex">
          <span>{{ isAffiliateContext ? 'Buka Studio Video Affiliate' : 'Buka Daftar Campaign' }}</span>
        </NuxtLink>
      </section>

      <!-- ===================================================================
           MODE 1 & 2: GOOGLE CALENDAR INTERAKTIF (DOCK + MINGGUAN / BULANAN)
           =================================================================== -->
      <div v-else-if="viewMode === 'week' || viewMode === 'month'" class="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <!-- DOCK KIRI / ATAS: KLIP SIAP DIJADWALKAN (DROP TARGET UNSCHEDULE) -->
        <aside
          class="xl:col-span-3 studio-card p-3.5 space-y-3 cal-dropzone"
          :class="{ 'cal-dropzone-active': dragOverCellKey === 'dock' }"
          @dragover="onCellDragOver($event, 'dock')"
          @dragleave="onCellDragLeave('dock')"
          @drop="onDropToDock"
        >
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="studio-heading text-sm font-bold">Dock Siap Upload</h2>
              <p class="text-[11px] studio-muted">Seret ke grid atau klik Pindah</p>
            </div>
            <button
              type="button"
              class="xl:hidden studio-btn-secondary !min-h-[32px] !px-2 text-[11px]"
              @click="dockExpandedMobile = !dockExpandedMobile"
            >
              {{ dockExpandedMobile ? 'Lipat' : `Buka (${unscheduledDockClips.length})` }}
            </button>
          </div>

          <div class="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              class="flex-1 py-1.5 px-2 rounded font-bold transition-colors"
              :style="dockTab === 'all' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-elevated)' }"
              @click="dockTab = 'all'"
            >
              Semua Siap ({{ unscheduledDockClips.length }})
            </button>
            <button
              type="button"
              class="flex-1 py-1.5 px-2 rounded font-bold transition-colors"
              :style="dockTab === 'approved' ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : { background: 'var(--bg-elevated)' }"
              @click="dockTab = 'approved'"
            >
              Final ({{ dockApprovedCount }})
            </button>
          </div>

          <div v-show="dockExpandedMobile" class="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
            <div
              v-if="dockVisibleClips.length === 0"
              class="p-3 rounded text-center text-xs studio-muted"
              style="border: 1px dashed var(--border-color);"
            >
              {{
                dockTab === 'approved' && unscheduledDockClips.length > 0
                  ? 'Belum ada klip ditandai FINAL. Klik tab Semua Siap di atas untuk melihat semua klip siap upload.'
                  : 'Semua klip sudah masuk jadwal! Seret kartu dari kalender ke sini jika ingin membatalkan jadwal.'
              }}
            </div>

            <TransitionGroup name="cal-flip" tag="div" class="space-y-2">
              <article
                v-for="clip in dockVisibleClips"
                :key="clip.clipId"
                draggable="true"
                class="p-2.5 rounded cursor-grab active:cursor-grabbing cal-card-lift space-y-1.5 text-xs"
                :class="{
                  'cal-card-dragging': draggingClipId === clip.clipId,
                  'cal-settle-pop': recentlySettledClipId === clip.clipId
                }"
                style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
                @dragstart="onDragStart($event, clip)"
                @dragend="onDragEnd"
              >
                <div class="flex items-start justify-between gap-1.5">
                  <div class="flex items-center gap-1 flex-wrap min-w-0">
                    <GripVertical class="w-3.5 h-3.5 studio-muted shrink-0" />
                    <span class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold" style="background: var(--bg-surface);">
                      {{ platformShortTag(clip.platform) }}
                    </span>
                    <span class="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold" :class="scoreBadgeClass(clip.viralScoreTotal)">
                      {{ clip.viralScoreTotal ?? '-' }}
                    </span>
                    <span v-if="clip.isApproved" class="px-1.5 py-0.5 rounded text-[10px] font-bold studio-badge-ok">FINAL</span>
                  </div>
                  <button
                    type="button"
                    class="px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
                    style="background: var(--accent-soft-bg); color: var(--accent-soft-fg);"
                    @click="openQuickMove(clip)"
                  >
                    <ArrowRightLeft class="w-3 h-3" />
                    <span>Pindah</span>
                  </button>
                </div>

                <p class="font-bold leading-snug line-clamp-2">{{ clip.angleTitle }}</p>
                <p class="text-[11px] studio-muted truncate">{{ clip.campaignTitle }}</p>
                <p
                  v-if="clip.campaignDeadlineDate"
                  class="text-[10px] font-mono font-semibold inline-flex items-center gap-1"
                  style="color: var(--status-err-fg);"
                >
                  <Flag class="w-3 h-3" />
                  <span>Tenggat: {{ clip.campaignDeadlineDate }}</span>
                </p>
              </article>
            </TransitionGroup>
          </div>
        </aside>

        <!-- KANVAS KALENDER UTAMA -->
        <section class="xl:col-span-9 min-w-0 space-y-3">
          <!-- MODE 1A: WEEK VIEW DESKTOP (7 HARI x 3 PITA JAM) -->
          <div v-if="viewMode === 'week'" class="space-y-3">
            <!-- Mobile Day Switcher Strip (Hanya layar < md agar 390px lega tanpa horizontal scroll paksa) -->
            <div class="md:hidden studio-card p-3 space-y-3">
              <div class="grid grid-cols-7 gap-1">
                <button
                  v-for="day in weekDays"
                  :key="day.dateKey"
                  type="button"
                  class="py-1.5 px-1 rounded text-center text-[11px] font-bold transition-colors"
                  :style="
                    mobileSelectedDateKey === day.dateKey
                      ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' }
                      : day.isToday
                        ? { background: 'var(--accent-soft-bg)', color: 'var(--accent-soft-fg)' }
                        : { background: 'var(--bg-elevated)' }
                  "
                  @click="mobileSelectedDateKey = day.dateKey"
                >
                  <span class="block text-[10px] opacity-80">{{ day.dayShort }}</span>
                  <span class="block font-mono">{{ day.dayNumber }}</span>
                  <span
                    v-if="getClipsForDate(day.dateKey).length > 0"
                    class="inline-block w-1.5 h-1.5 rounded-full mt-0.5"
                    :style="{ background: mobileSelectedDateKey === day.dateKey ? 'var(--accent-fg)' : 'var(--accent-bg)' }"
                  />
                </button>
              </div>

              <div class="space-y-2">
                <p class="font-bold text-xs">{{ formatReadableDateId(mobileSelectedDateKey) }}</p>

                <div
                  v-for="dl in getDeadlinesForDate(mobileSelectedDateKey)"
                  :key="dl.id"
                  class="p-2 rounded text-xs font-bold studio-badge-err flex items-center gap-1.5"
                >
                  <Flag class="w-3.5 h-3.5 shrink-0" />
                  <span>BATAS CAMPAIGN: {{ dl.title }}</span>
                </div>

                <div v-if="getClipsForDate(mobileSelectedDateKey).length === 0" class="p-4 text-center text-xs studio-muted rounded" style="border: 1px dashed var(--border-color);">
                  Belum ada jadwal di tanggal ini. Pilih klip di Dock atas lalu tekan <strong>Pindah</strong>.
                </div>

                <article
                  v-for="clip in getClipsForDate(mobileSelectedDateKey)"
                  :key="clip.clipId"
                  class="p-3 rounded space-y-2 text-xs"
                  style="background: var(--bg-elevated); border: 1px solid var(--border-color);"
                >
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <span class="font-mono font-bold">{{ clip.scheduledSlot ?? '19:00-21:00 WIB' }}</span>
                    <span class="px-1.5 py-0.5 rounded text-[10px] font-bold" :class="publishStatusBadgeClass(clip.publishStatus)">
                      {{ publishStatusLabel(clip.publishStatus) }}
                    </span>
                  </div>
                  <p class="font-bold">{{ clip.angleTitle }}</p>
                  <p class="text-[11px] studio-muted">{{ platformShortTag(clip.platform) }} | {{ clip.campaignTitle }}</p>
                  <div v-if="clip.isAfterDeadline" class="px-2 py-1 rounded text-[10px] font-bold studio-badge-err">
                    Melewati Tenggat Campaign ({{ clip.campaignDeadlineDate }})
                  </div>
                  <div v-if="clip.hasTimeCollision" class="px-2 py-1 rounded text-[10px] font-bold studio-badge-warn">
                    {{ clip.collisionNote }}
                  </div>
                  <div class="flex flex-wrap gap-1.5 pt-1">
                    <button type="button" class="studio-btn-secondary !min-h-[34px] text-xs flex-1" @click="openQuickMove(clip)">
                      <ArrowRightLeft class="w-3.5 h-3.5" />
                      <span>Pindah</span>
                    </button>
                    <button
                      v-if="clip.publishStatus !== 'published'"
                      type="button"
                      class="studio-btn-primary !min-h-[34px] text-xs flex-1"
                      @click="handleMarkPublishedQuick(clip)"
                    >
                      <CheckCircle2 class="w-3.5 h-3.5" />
                      <span>Tayang</span>
                    </button>
                  </div>
                </article>
              </div>
            </div>

            <!-- Desktop Week Grid (md+) -->
            <div class="hidden md:block studio-card overflow-x-auto">
              <div class="min-w-[780px]">
                <!-- Header 7 Hari -->
                <div
                  class="grid grid-cols-8 text-xs"
                  style="background: var(--bg-elevated); border-bottom: 1px solid var(--border-color);"
                >
                  <div class="p-2.5 font-mono font-bold studio-muted flex items-center">Pita Jam</div>
                  <div
                    v-for="day in weekDays"
                    :key="day.dateKey"
                    class="p-2.5 space-y-1"
                    :style="{
                      borderLeft: '1px solid var(--border-color)',
                      backgroundColor: day.isToday ? 'var(--accent-soft-bg)' : 'transparent'
                    }"
                  >
                    <div class="flex items-center justify-between gap-1">
                      <span class="font-bold" :style="day.isToday ? { color: 'var(--accent-soft-fg)' } : {}">
                        {{ day.dayShort }}
                      </span>
                      <span
                        class="font-mono text-xs px-1.5 py-0.5 rounded font-bold"
                        :style="day.isToday ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : {}"
                      >
                        {{ day.dayNumber }} {{ day.monthShort }}
                      </span>
                    </div>

                    <!-- Garis / Pita Merah Deadline Campaign -->
                    <div
                      v-for="dl in getDeadlinesForDate(day.dateKey)"
                      :key="dl.id"
                      class="px-1.5 py-0.5 rounded text-[10px] font-bold studio-badge-err truncate flex items-center gap-1"
                      :title="`Batas akhir campaign: ${dl.title}`"
                    >
                      <Flag class="w-3 h-3 shrink-0" />
                      <span class="truncate">BATAS: {{ dl.title }}</span>
                    </div>

                    <!-- Pin Evaluasi H+1 / H+3 / H+7 -->
                    <NuxtLink
                      v-for="cp in getCheckpointsForDate(day.dateKey).slice(0, 2)"
                      :key="`${cp.clipId}-${cp.label}`"
                      :to="auditRouteForCheckpoint(cp.clipId, cp.label)"
                      class="block px-1.5 py-0.5 rounded text-[10px] font-mono font-bold truncate hover:opacity-85"
                      style="background: var(--bg-surface); border: 1px dashed var(--accent-bg); color: var(--accent-bg);"
                      :title="`Checkpoint evaluasi ${cp.label} untuk ${cp.angleTitle} (klik buka Rapat Tim Audit Virtual)`"
                    >
                      Audit {{ cp.label }}: {{ cp.angleTitle }}
                    </NuxtLink>
                  </div>
                </div>

                <!-- 3 Baris Pita Jam (Pagi / Siang / Malam) -->
                <div
                  v-for="band in CALENDAR_TIME_BANDS"
                  :key="band.id"
                  class="grid grid-cols-8"
                  style="border-bottom: 1px solid var(--border-color);"
                >
                  <div class="p-2.5 text-xs space-y-0.5" style="background: var(--bg-elevated);">
                    <p class="font-bold">{{ band.label }}</p>
                    <p class="font-mono text-[10px] studio-muted">{{ band.rangeLabel }}</p>
                  </div>

                  <div
                    v-for="day in weekDays"
                    :key="`${day.dateKey}-${band.id}`"
                    class="p-1.5 min-h-[126px] cal-dropzone space-y-1.5"
                    :class="{
                      'cal-dropzone-active': dragOverCellKey === `w-${day.dateKey}-${band.id}` && !isDropOverDeadline(day.dateKey),
                      'cal-dropzone-danger': dragOverCellKey === `w-${day.dateKey}-${band.id}` && isDropOverDeadline(day.dateKey)
                    }"
                    style="border-left: 1px solid var(--border-color);"
                    @dragover="onCellDragOver($event, `w-${day.dateKey}-${band.id}`)"
                    @dragleave="onCellDragLeave(`w-${day.dateKey}-${band.id}`)"
                    @drop="onDropToWeekCell($event, day.dateKey, band.id)"
                  >
                    <TransitionGroup name="cal-flip" tag="div" class="space-y-1.5">
                      <article
                        v-for="clip in getClipsForDayBand(day.dateKey, band.id)"
                        :key="clip.clipId"
                        draggable="true"
                        class="p-2 rounded cursor-grab active:cursor-grabbing cal-card-lift space-y-1 text-[11px]"
                        :class="{
                          'cal-card-dragging': draggingClipId === clip.clipId,
                          'cal-settle-pop': recentlySettledClipId === clip.clipId
                        }"
                        :style="{
                          backgroundColor: 'var(--bg-surface)',
                          border: clip.isAfterDeadline
                            ? '1.5px solid var(--status-err-fg)'
                            : clip.hasTimeCollision
                              ? '1.5px solid var(--status-warn-fg)'
                              : '1px solid var(--border-color)',
                          borderLeft:
                            clip.publishStatus === 'published'
                              ? '3px solid var(--status-ok-fg)'
                              : '3px solid var(--accent-bg)'
                        }"
                        @dragstart="onDragStart($event, clip)"
                        @dragend="onDragEnd"
                      >
                        <div class="flex items-center justify-between gap-1">
                          <span class="font-mono text-[10px] font-bold truncate" style="color: var(--accent-bg);">
                            {{ platformShortTag(clip.platform) }}
                          </span>
                          <span class="font-mono text-[10px] font-bold px-1 rounded" :class="scoreBadgeClass(clip.viralScoreTotal)">
                            {{ clip.viralScoreTotal ?? '-' }}
                          </span>
                        </div>

                        <p class="font-bold leading-snug line-clamp-2" :title="clip.angleTitle">
                          {{ clip.angleTitle }}
                        </p>
                        <p class="font-mono text-[10px] studio-muted truncate">
                          {{ clip.scheduledSlot ?? band.defaultSlot }}
                        </p>

                        <div v-if="clip.isAfterDeadline" class="px-1 py-0.5 rounded text-[9px] font-bold studio-badge-err flex items-center gap-1">
                          <AlertTriangle class="w-2.5 h-2.5 shrink-0" />
                          <span class="truncate">Lewat Tenggat!</span>
                        </div>
                        <div v-else-if="clip.hasTimeCollision" class="px-1 py-0.5 rounded text-[9px] font-bold studio-badge-warn flex items-center gap-1" :title="clip.collisionNote ?? ''">
                          <AlertTriangle class="w-2.5 h-2.5 shrink-0" />
                          <span class="truncate">Bentrok &lt;2j</span>
                        </div>

                        <div class="flex items-center justify-between gap-1 pt-1" style="border-top: 1px solid var(--border-color);">
                          <button
                            type="button"
                            class="text-[10px] font-bold hover:underline"
                            style="color: var(--accent-bg);"
                            @click="openQuickMove(clip)"
                          >
                            Pindah
                          </button>
                          <div class="flex items-center gap-1.5">
                            <button
                              v-if="clip.publishStatus !== 'published'"
                              type="button"
                              class="text-[10px] font-bold studio-muted hover:underline"
                              title="Tandai Sudah Tayang"
                              @click="handleMarkPublishedQuick(clip)"
                            >
                              Tayang
                            </button>
                            <span v-else class="text-[10px] font-bold" style="color: var(--status-ok-fg);">Live</span>
                            <NuxtLink :to="detailRouteForItem(clip.clipId, clip.itemType)" class="studio-muted hover:opacity-80" :title="isAffiliateItem(clip) ? 'Buka Studio Affiliate' : 'Buka Inspektor Klip'">
                              <ExternalLink class="w-3 h-3" />
                            </NuxtLink>
                          </div>
                        </div>
                      </article>
                    </TransitionGroup>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- MODE 2: MONTH VIEW GRID ALA GOOGLE CALENDAR -->
          <div v-else-if="viewMode === 'month'" class="studio-card overflow-x-auto">
            <div class="min-w-[680px]">
              <div
                class="grid grid-cols-7 text-xs font-bold text-center"
                style="background: var(--bg-elevated); border-bottom: 1px solid var(--border-color);"
              >
                <div v-for="d in ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']" :key="d" class="p-2">
                  {{ d }}
                </div>
              </div>

              <div class="grid grid-cols-7">
                <div
                  v-for="cell in monthCells"
                  :key="cell.dateKey"
                  class="min-h-[116px] p-1.5 cal-dropzone space-y-1 text-[11px]"
                  :class="{
                    'cal-dropzone-active': dragOverCellKey === `m-${cell.dateKey}` && !isDropOverDeadline(cell.dateKey),
                    'cal-dropzone-danger': dragOverCellKey === `m-${cell.dateKey}` && isDropOverDeadline(cell.dateKey)
                  }"
                  :style="{
                    borderRight: '1px solid var(--border-color)',
                    borderBottom: '1px solid var(--border-color)',
                    opacity: cell.inCurrentMonth ? 1 : 0.48
                  }"
                  @dragover="onCellDragOver($event, `m-${cell.dateKey}`)"
                  @dragleave="onCellDragLeave(`m-${cell.dateKey}`)"
                  @drop="onDropToMonthCell($event, cell.dateKey)"
                >
                  <div class="flex items-center justify-between gap-1">
                    <span
                      class="font-mono text-xs font-bold px-1.5 py-0.5 rounded"
                      :style="cell.isToday ? { background: 'var(--accent-bg)', color: 'var(--accent-fg)' } : {}"
                    >
                      {{ cell.dayNumber }}
                    </span>
                    <span v-if="getClipsForDate(cell.dateKey).length > 0" class="font-mono text-[10px] studio-muted">
                      {{ getClipsForDate(cell.dateKey).length }}
                    </span>
                  </div>

                  <div
                    v-for="dl in getDeadlinesForDate(cell.dateKey)"
                    :key="dl.id"
                    class="px-1 py-0.5 rounded text-[9px] font-bold studio-badge-err truncate"
                    :title="`Batas Campaign: ${dl.title}`"
                  >
                    BATAS: {{ dl.title }}
                  </div>

                  <NuxtLink
                    v-for="cp in getCheckpointsForDate(cell.dateKey).slice(0, 1)"
                    :key="`${cp.clipId}-${cp.label}`"
                    :to="auditRouteForCheckpoint(cp.clipId, cp.label)"
                    class="block px-1 py-0.5 rounded text-[9px] font-mono font-bold truncate"
                    style="border: 1px dashed var(--accent-bg); color: var(--accent-bg);"
                  >
                    Audit {{ cp.label }}
                  </NuxtLink>

                  <TransitionGroup name="cal-flip" tag="div" class="space-y-1">
                    <button
                      v-for="clip in getClipsForDate(cell.dateKey)"
                      :key="clip.clipId"
                      type="button"
                      draggable="true"
                      class="w-full text-left px-1.5 py-1 rounded cal-card-lift text-[10px] font-semibold truncate block"
                      :class="{
                        'cal-card-dragging': draggingClipId === clip.clipId,
                        'cal-settle-pop': recentlySettledClipId === clip.clipId,
                        'studio-badge-err': clip.isAfterDeadline,
                        'studio-badge-ok': !clip.isAfterDeadline && clip.publishStatus === 'published',
                        'studio-badge-warn': !clip.isAfterDeadline && clip.publishStatus !== 'published' && clip.hasTimeCollision
                      }"
                      :style="
                        !clip.isAfterDeadline && clip.publishStatus !== 'published' && !clip.hasTimeCollision
                          ? { background: 'var(--accent-soft-bg)', color: 'var(--accent-soft-fg)' }
                          : {}
                      "
                      :title="`${clip.angleTitle} (${clip.scheduledSlot ?? ''}) - Klik untuk pindah/edit`"
                      @dragstart="onDragStart($event, clip)"
                      @dragend="onDragEnd"
                      @click="openQuickMove(clip)"
                    >
                      {{ platformShortTag(clip.platform) }}: {{ clip.angleTitle }}
                    </button>
                  </TransitionGroup>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- ===================================================================
           MODE 3: TABEL MATRIKS LENGKAP (COMPATIBLE M14 + EDIT INLINE)
           =================================================================== -->
      <section v-else class="studio-card overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr style="background: var(--bg-elevated); border-bottom: 1px solid var(--border-color);">
                <th class="p-3 font-bold whitespace-nowrap">Tanggal &amp; Jam</th>
                <th class="p-3 font-bold whitespace-nowrap">Campaign &amp; Variasi</th>
                <th class="p-3 font-bold whitespace-nowrap">Platform</th>
                <th class="p-3 font-bold whitespace-nowrap text-right">Skor</th>
                <th class="p-3 font-bold whitespace-nowrap">Peringatan</th>
                <th class="p-3 font-bold whitespace-nowrap">Status</th>
                <th class="p-3 font-bold whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in items"
                :key="item.clipId"
                style="border-bottom: 1px solid var(--border-color);"
              >
                <td class="p-3 font-mono whitespace-nowrap">
                  <div v-if="drafts[item.clipId]" class="space-y-1">
                    <input
                      v-model="drafts[item.clipId].scheduledDate"
                      type="date"
                      class="studio-input !min-h-[34px] text-xs font-mono !w-36"
                    />
                    <input
                      v-model="drafts[item.clipId].scheduledSlot"
                      type="text"
                      class="studio-input !min-h-[32px] text-[11px] font-mono !w-36"
                    />
                  </div>
                </td>
                <td class="p-3 min-w-[200px]">
                  <div class="font-bold flex items-center gap-1.5 flex-wrap">
                    <span>{{ item.angleTitle }}</span>
                    <span v-if="item.isApproved" class="px-1.5 py-0.5 rounded text-[10px] studio-badge-ok">FINAL</span>
                  </div>
                  <div class="studio-muted text-[11px]">
                    {{ item.campaignTitle }} (v{{ item.versionNumber }})
                    <span v-if="item.campaignDeadlineDate"> | Tenggat: {{ item.campaignDeadlineDate }}</span>
                  </div>
                </td>
                <td class="p-3 whitespace-nowrap">{{ platformBadgeLabel(item.platform) }}</td>
                <td class="p-3 text-right font-mono font-bold">
                  <span class="px-1.5 py-0.5 rounded inline-flex items-center gap-1" :class="scoreBadgeClass(item.viralScoreTotal)">
                    <Award class="w-3 h-3" />
                    {{ item.viralScoreTotal ?? '-' }}
                  </span>
                </td>
                <td class="p-3 whitespace-nowrap">
                  <span v-if="item.isAfterDeadline" class="px-2 py-0.5 rounded text-[10px] font-bold studio-badge-err">
                    Lewat Tenggat
                  </span>
                  <span v-else-if="item.hasTimeCollision" class="px-2 py-0.5 rounded text-[10px] font-bold studio-badge-warn">
                    Bentrok &lt;2j
                  </span>
                  <span v-else class="inline-flex items-center gap-1 text-[11px] studio-muted">
                    <ShieldCheck class="w-3.5 h-3.5" style="color: var(--accent-bg);" />
                    <span>Aman</span>
                  </span>
                </td>
                <td class="p-3 whitespace-nowrap">
                  <span class="px-2 py-0.5 rounded font-bold uppercase text-[10px]" :class="publishStatusBadgeClass(item.publishStatus)">
                    {{ publishStatusLabel(item.publishStatus) }}
                  </span>
                </td>
                <td class="p-3 whitespace-nowrap">
                  <div class="flex items-center gap-1.5">
                    <button
                      type="button"
                      class="studio-btn-secondary !min-h-[34px] !px-2.5 text-xs"
                      :disabled="savingClipId === item.clipId"
                      @click="handleSaveTableRow(item.clipId)"
                    >
                      <Save class="w-3.5 h-3.5" />
                      <span>Simpan</span>
                    </button>
                    <button
                      v-if="item.publishStatus !== 'published'"
                      type="button"
                      class="studio-btn-primary !min-h-[34px] !px-2.5 text-xs"
                      :disabled="savingClipId === item.clipId"
                      @click="handleSaveTableRow(item.clipId, 'published')"
                    >
                      <CheckCircle2 class="w-3.5 h-3.5" />
                      <span>Tayang</span>
                    </button>
                    <NuxtLink :to="detailRouteForItem(item.clipId, item.itemType)" class="studio-btn-secondary !min-h-[34px] !px-2 text-xs" :title="isAffiliateItem(item) ? 'Buka Studio Affiliate' : 'Inspektor'">
                      <ExternalLink class="w-3.5 h-3.5" />
                    </NuxtLink>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Floating Toast Undo 5 Detik -->
    <Teleport to="body">
      <div
        v-if="undoState"
        class="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-lg studio-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg"
        style="background: var(--bg-surface); border-color: var(--accent-bg);"
        role="status"
        aria-live="polite"
      >
        <div class="text-xs min-w-0">
          <p class="font-bold truncate">{{ undoState.angleTitle }}</p>
          <p class="studio-muted">{{ undoState.message }}</p>
        </div>
        <button
          type="button"
          class="studio-btn-primary !min-h-[36px] !px-3 text-xs shrink-0"
          @click="handleUndoMove"
        >
          <RotateCcw class="w-3.5 h-3.5" />
          <span>Urungkan (Undo)</span>
        </button>
      </div>
    </Teleport>

    <!-- Modal Pindah Cepat Mobile & Edit Lengkap -->
    <CalendarQuickMoveModal
      :open="quickMoveOpen"
      :target="quickMoveTarget"
      :saving="Boolean(savingClipId)"
      @close="quickMoveOpen = false"
      @save="handleQuickMoveSave"
    />

    <!-- Modal Guard Melewati Tenggat Campaign -->
    <CalendarDeadlineGuardModal
      :open="Boolean(deadlineGuardIntent)"
      :clip-title="deadlineGuardIntent?.clip.angleTitle ?? ''"
      :campaign-title="deadlineGuardIntent?.clip.campaignTitle ?? ''"
      :target-date="deadlineGuardIntent?.targetDate ?? ''"
      :deadline-date="deadlineGuardIntent?.clip.campaignDeadlineDate ?? ''"
      @cancel="deadlineGuardIntent = null"
      @confirm="confirmDeadlineGuardMove"
    />
  </StudioShell>
</template>
