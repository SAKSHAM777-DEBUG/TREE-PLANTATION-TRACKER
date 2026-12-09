import type { ScheduledTask, TaskLifecycleStatus } from '../types/tracker.ts';

function formatLocalISODate(dt: Date): string {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toLocalISODate(isoOrDate: string): string {
  if (!isoOrDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) {
    return isoOrDate.split('T')[0] || '';
  }
  return formatLocalISODate(dt);
}

export function getTodayISO(): string {
  return formatLocalISODate(new Date());
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatLocalISODate(dt);
}

export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(year, month - 1, day);
  return (
    dt.getFullYear() === year &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  );
}

export function isFutureDate(dateStr: string): boolean {
  if (!isValidCalendarDate(dateStr)) return false;
  return dateStr > getTodayISO();
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const datePart = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  if (!isValidCalendarDate(datePart)) return dateStr;
  const [y, m, d] = datePart.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoStr: string): string {
  if (!isoStr) return '—';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function calculateTreeAge(plantedOn: string): string {
  if (!isValidCalendarDate(plantedOn)) return 'Unknown';
  const [y, m, d] = plantedOn.split('-').map(Number);
  const planted = new Date(y, m - 1, d);
  const today = new Date();
  const diffMs = today.getTime() - planted.getTime();
  const totalDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));

  if (totalDays < 30) {
    return `${totalDays} ${totalDays === 1 ? 'day' : 'days'}`;
  }
  const months =
    (today.getFullYear() - planted.getFullYear()) * 12 +
    (today.getMonth() - planted.getMonth());
  if (months < 12) {
    return `${months} ${months === 1 ? 'mo' : 'mos'}`;
  }
  const years = Math.floor(months / 12);
  const remMonths = months % 12;
  if (remMonths === 0) {
    return `${years} ${years === 1 ? 'yr' : 'yrs'}`;
  }
  return `${years} ${years === 1 ? 'yr' : 'yrs'} ${remMonths} ${remMonths === 1 ? 'mo' : 'mos'}`;
}

export function getEffectiveTaskStatus(
  task: ScheduledTask,
  todayISO: string = getTodayISO()
): TaskLifecycleStatus {
  if (task.status === 'completed') return 'completed';
  if (task.status === 'cancelled') return 'cancelled';
  if (task.due_date < todayISO) return 'overdue';
  return 'scheduled';
}

export function isTaskDueToday(
  task: ScheduledTask,
  todayISO: string = getTodayISO()
): boolean {
  return task.status === 'scheduled' && task.due_date === todayISO;
}

export function isTaskDueThisWeek(
  task: ScheduledTask,
  todayISO: string = getTodayISO()
): boolean {
  if (task.status !== 'scheduled') return false;
  const weekEnd = addDaysISO(todayISO, 6);
  return task.due_date <= weekEnd;
}

export function isCompletedInLast7Days(
  task: ScheduledTask,
  todayISO: string = getTodayISO()
): boolean {
  if (task.status !== 'completed' || !task.completed_at) return false;
  const completedDate = toLocalISODate(task.completed_at);
  const sevenDaysAgo = addDaysISO(todayISO, -7);
  return completedDate >= sevenDaysAgo && completedDate <= todayISO;
}
