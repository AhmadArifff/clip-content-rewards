import type { CalendarTimeBandId } from '@clip/shared';

const DAY_NAMES_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const DAY_NAMES_FULL_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTH_NAMES_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_NAMES_FULL_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

export interface CalendarTimeBandDef {
  id: CalendarTimeBandId;
  label: string;
  rangeLabel: string;
  defaultSlot: string;
}

export const CALENDAR_TIME_BANDS: CalendarTimeBandDef[] = [
  {
    id: 'morning',
    label: 'Pagi',
    rangeLabel: '07:00 - 11:59',
    defaultSlot: '08:30-10:30 WIB'
  },
  {
    id: 'afternoon',
    label: 'Siang',
    rangeLabel: '12:00 - 17:59',
    defaultSlot: '12:30-14:30 WIB'
  },
  {
    id: 'evening',
    label: 'Malam / Prime',
    rangeLabel: '18:00 - 23:59',
    defaultSlot: '19:00-21:00 WIB'
  }
];

export interface CalendarWeekDayCell {
  dateKey: string;
  dayShort: string;
  dayFull: string;
  dayNumber: number;
  monthShort: string;
  isToday: boolean;
}

export interface CalendarMonthDayCell extends CalendarWeekDayCell {
  inCurrentMonth: boolean;
}

export function todayLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysDateKey(dateKey: string, deltaDays: number): string {
  const dt = new Date(`${dateKey}T12:00:00.000Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function getMondayOfWeek(dateKey: string): string {
  const dt = new Date(`${dateKey}T12:00:00.000Z`);
  const utcDay = dt.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  return addDaysDateKey(dateKey, diffToMonday);
}

export function formatReadableDateId(dateKey: string): string {
  const dt = new Date(`${dateKey}T12:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return dateKey;
  const dayFull = DAY_NAMES_FULL_ID[dt.getUTCDay()] ?? '';
  const dayNum = dt.getUTCDate();
  const monthShort = MONTH_NAMES_SHORT_ID[dt.getUTCMonth()] ?? '';
  return `${dayFull}, ${dayNum} ${monthShort} ${dt.getUTCFullYear()}`;
}

export function formatMonthHeadingId(anchorDateKey: string): string {
  const dt = new Date(`${anchorDateKey}T12:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return anchorDateKey;
  return `${MONTH_NAMES_FULL_ID[dt.getUTCMonth()] ?? ''} ${dt.getUTCFullYear()}`;
}

export function formatWeekRangeHeadingId(weekStartKey: string): string {
  const start = new Date(`${weekStartKey}T12:00:00.000Z`);
  const endKey = addDaysDateKey(weekStartKey, 6);
  const end = new Date(`${endKey}T12:00:00.000Z`);
  const sStr = `${start.getUTCDate()} ${MONTH_NAMES_SHORT_ID[start.getUTCMonth()]}`;
  const eStr = `${end.getUTCDate()} ${MONTH_NAMES_SHORT_ID[end.getUTCMonth()]} ${end.getUTCFullYear()}`;
  return `${sStr} - ${eStr}`;
}

export function buildWeekDays(anchorDateKey: string, todayKey: string = todayLocalDateKey()): CalendarWeekDayCell[] {
  const monday = getMondayOfWeek(anchorDateKey);
  const days: CalendarWeekDayCell[] = [];
  for (let i = 0; i < 7; i++) {
    const key = addDaysDateKey(monday, i);
    const dt = new Date(`${key}T12:00:00.000Z`);
    const dow = dt.getUTCDay();
    days.push({
      dateKey: key,
      dayShort: DAY_NAMES_SHORT_ID[dow] ?? '',
      dayFull: DAY_NAMES_FULL_ID[dow] ?? '',
      dayNumber: dt.getUTCDate(),
      monthShort: MONTH_NAMES_SHORT_ID[dt.getUTCMonth()] ?? '',
      isToday: key === todayKey
    });
  }
  return days;
}

export function buildMonthCells(
  anchorDateKey: string,
  todayKey: string = todayLocalDateKey()
): CalendarMonthDayCell[] {
  const [y, m] = anchorDateKey.split('-').map(Number);
  const firstOfMonth = `${y}-${String(m).padStart(2, '0')}-01`;
  const gridStart = getMondayOfWeek(firstOfMonth);
  const lastDayOfMonthDate = new Date(Date.UTC(y, m, 0, 12, 0, 0));
  const lastDayKey = lastDayOfMonthDate.toISOString().slice(0, 10);

  const cells: CalendarMonthDayCell[] = [];
  let cursor = gridStart;
  for (let i = 0; i < 42; i++) {
    const dt = new Date(`${cursor}T12:00:00.000Z`);
    const dow = dt.getUTCDay();
    const inCurrentMonth = dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1;
    cells.push({
      dateKey: cursor,
      dayShort: DAY_NAMES_SHORT_ID[dow] ?? '',
      dayFull: DAY_NAMES_FULL_ID[dow] ?? '',
      dayNumber: dt.getUTCDate(),
      monthShort: MONTH_NAMES_SHORT_ID[dt.getUTCMonth()] ?? '',
      isToday: cursor === todayKey,
      inCurrentMonth
    });
    cursor = addDaysDateKey(cursor, 1);
    if (i === 34 && cursor > lastDayKey) {
      break;
    }
  }
  return cells;
}

export function resolveTimeBandFromSlot(slot: string | null | undefined): CalendarTimeBandId {
  if (!slot) return 'evening';
  const match = slot.match(/(\d{1,2})[:.](\d{2})/);
  if (!match) {
    const lower = slot.toLowerCase();
    if (lower.includes('pagi')) return 'morning';
    if (lower.includes('siang') || lower.includes('sore')) return 'afternoon';
    return 'evening';
  }
  const hour = Number(match[1]);
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export function defaultSlotForBand(band: CalendarTimeBandId): string {
  return CALENDAR_TIME_BANDS.find((b) => b.id === band)?.defaultSlot ?? '19:00-21:00 WIB';
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export interface IcsScheduleEntry {
  clipId: string;
  angleTitle: string;
  campaignTitle: string;
  platformLabel: string;
  scheduledDate: string;
  scheduledSlot: string | null;
  publishStatus: string;
  viralScoreTotal: number | null;
  calendarNote: string | null;
}

export interface IcsDeadlineEntry {
  id: string;
  title: string;
  deadlineDate: string;
}

export function buildCalendarIcsContent(
  entries: IcsScheduleEntry[],
  deadlines: IcsDeadlineEntry[] = []
): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clip & Commerce AI Studio//Upload Timeline M26B//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH'
  ];

  for (const item of entries) {
    const dateCompact = item.scheduledDate.replace(/-/g, '');
    const slotMatch = item.scheduledSlot?.match(/(\d{1,2})[:.](\d{2})/);
    const startH = slotMatch ? String(Math.min(23, Number(slotMatch[1]))).padStart(2, '0') : '19';
    const startM = slotMatch ? String(Math.min(59, Number(slotMatch[2]))).padStart(2, '0') : '00';
    const endH = String(Math.min(23, Number(startH) + 1)).padStart(2, '0');

    const summary = `[Upload ${item.platformLabel}] ${item.angleTitle}`;
    const descParts = [
      `Campaign: ${item.campaignTitle}`,
      `Slot: ${item.scheduledSlot ?? '19:00-21:00 WIB'}`,
      `Status: ${item.publishStatus}`,
      typeof item.viralScoreTotal === 'number' ? `Skor Viral: ${item.viralScoreTotal}/100` : '',
      item.calendarNote ? `Catatan: ${item.calendarNote}` : ''
    ].filter(Boolean);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:clip-${item.clipId}@clipstudio.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${dateCompact}T${startH}${startM}00`);
    lines.push(`DTEND:${dateCompact}T${endH}${startM}00`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join(' | '))}`);
    lines.push('END:VEVENT');
  }

  for (const dl of deadlines) {
    const dateCompact = dl.deadlineDate.replace(/-/g, '');
    const nextDateCompact = addDaysDateKey(dl.deadlineDate, 1).replace(/-/g, '');
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:deadline-${dl.id}@clipstudio.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dateCompact}`);
    lines.push(`DTEND;VALUE=DATE:${nextDateCompact}`);
    lines.push(`SUMMARY:${escapeIcsText(`[BATAS CAMPAIGN] ${dl.title}`)}`);
    lines.push(`DESCRIPTION:${escapeIcsText('Tenggat akhir upload campaign Clip Content Rewards.')}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
