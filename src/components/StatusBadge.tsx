import {
  AlertOctagon,
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import { SurvivalStatus, TaskLifecycleStatus } from '../types/tracker';

export function SurvivalStatusBadge({
  status,
  compact = false,
}: {
  status: SurvivalStatus;
  compact?: boolean;
}) {
  const config: Record<
    SurvivalStatus,
    {
      icon: typeof CheckCircle2;
      textColor: string;
      bgColor: string;
      borderColor: string;
      label: string;
    }
  > = {
    Healthy: {
      icon: CheckCircle2,
      textColor: 'text-emerald-900 dark:text-emerald-200',
      bgColor: 'bg-emerald-50 dark:bg-emerald-950/70',
      borderColor: 'border-emerald-300 dark:border-emerald-800',
      label: 'Healthy',
    },
    'Needs Attention': {
      icon: AlertTriangle,
      textColor: 'text-amber-900 dark:text-amber-200',
      bgColor: 'bg-amber-50 dark:bg-amber-950/70',
      borderColor: 'border-amber-300 dark:border-amber-800',
      label: 'Needs Attention',
    },
    Critical: {
      icon: AlertOctagon,
      textColor: 'text-red-900 dark:text-red-200',
      bgColor: 'bg-red-50 dark:bg-red-950/70',
      borderColor: 'border-red-300 dark:border-red-800',
      label: 'Critical',
    },
    'Deceased / Removed': {
      icon: Ban,
      textColor: 'text-slate-800 dark:text-slate-200',
      bgColor: 'bg-slate-100 dark:bg-slate-800/80',
      borderColor: 'border-slate-300 dark:border-slate-700',
      label: 'Deceased / Removed',
    },
  };

  const c = config[status];
  const Icon = c.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-semibold whitespace-nowrap ${
        compact ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs'
      } ${c.bgColor} ${c.textColor} ${c.borderColor}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{c.label}</span>
    </span>
  );
}

export function TaskStateBadge({ state }: { state: TaskLifecycleStatus }) {
  const config: Record<
    TaskLifecycleStatus,
    {
      icon: typeof Clock;
      textColor: string;
      bgColor: string;
      borderColor: string;
      label: string;
    }
  > = {
    scheduled: {
      icon: CalendarClock,
      textColor: 'text-emerald-900 dark:text-emerald-200',
      bgColor: 'bg-emerald-50 dark:bg-emerald-950/70',
      borderColor: 'border-emerald-300 dark:border-emerald-800',
      label: 'Scheduled',
    },
    overdue: {
      icon: AlertOctagon,
      textColor: 'text-red-900 dark:text-red-200',
      bgColor: 'bg-red-50 dark:bg-red-950/70',
      borderColor: 'border-red-300 dark:border-red-800',
      label: 'Overdue',
    },
    completed: {
      icon: CheckCircle2,
      textColor: 'text-teal-900 dark:text-teal-200',
      bgColor: 'bg-teal-50 dark:bg-teal-950/70',
      borderColor: 'border-teal-300 dark:border-teal-800',
      label: 'Completed',
    },
    cancelled: {
      icon: XCircle,
      textColor: 'text-slate-700 dark:text-slate-300',
      bgColor: 'bg-slate-100 dark:bg-slate-800/80',
      borderColor: 'border-slate-300 dark:border-slate-700',
      label: 'Cancelled',
    },
  };

  const c = config[state];
  const Icon = c.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${c.bgColor} ${c.textColor} ${c.borderColor}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{c.label}</span>
    </span>
  );
}
