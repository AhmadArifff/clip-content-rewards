const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function extractDeadlineDateInput(deadlineAt: string | null | undefined): string {
  if (!deadlineAt) return '';
  const match = String(deadlineAt).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

export function formatDeadlineDateId(deadlineAt: string | null | undefined): string {
  const datePart = extractDeadlineDateInput(deadlineAt);
  if (!datePart) return '';
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return datePart;
  return `${d} ${MONTHS_ID[m - 1]} ${y}`;
}

export interface DeadlineCountdownInfo {
  dateLabel: string;
  countdownLabel: string;
  badgeClass: 'studio-badge-ok' | 'studio-badge-warn' | 'studio-badge-err';
  diffDays: number;
}

export function getDeadlineCountdown(
  deadlineAt: string | null | undefined,
  now: Date = new Date()
): DeadlineCountdownInfo | null {
  const datePart = extractDeadlineDateInput(deadlineAt);
  if (!datePart) return null;

  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return null;

  const targetUtcDay = Date.UTC(y, m - 1, d);
  const todayLocalUtcDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((targetUtcDay - todayLocalUtcDay) / 86_400_000);
  const dateLabel = formatDeadlineDateId(datePart);

  if (diffDays < 0) {
    return {
      dateLabel,
      countdownLabel: `Lewat ${Math.abs(diffDays)} hari`,
      badgeClass: 'studio-badge-err',
      diffDays
    };
  }
  if (diffDays === 0) {
    return {
      dateLabel,
      countdownLabel: 'Hari Ini!',
      badgeClass: 'studio-badge-err',
      diffDays
    };
  }
  if (diffDays <= 3) {
    return {
      dateLabel,
      countdownLabel: `Sisa ${diffDays} hari`,
      badgeClass: 'studio-badge-warn',
      diffDays
    };
  }
  return {
    dateLabel,
    countdownLabel: `Sisa ${diffDays} hari`,
    badgeClass: 'studio-badge-ok',
    diffDays
  };
}
