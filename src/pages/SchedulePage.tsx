import {
  AlertOctagon,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Filter,
  Plus,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CancelTaskModal } from '../components/CancelTaskModal';
import { CompleteTaskModal } from '../components/CompleteTaskModal';
import { ScheduleTaskModal } from '../components/ScheduleTaskModal';
import { TaskStateBadge } from '../components/StatusBadge';
import { useTracker } from '../context/TrackerContext';
import {
  ScheduledTask,
  ScheduleFilterPreset,
  TaskLifecycleStatus,
  TaskType,
} from '../types/tracker';
import {
  formatShortDate,
  getEffectiveTaskStatus,
  getTodayISO,
  isCompletedInLast7Days,
  isTaskDueToday,
} from '../utils/dateUtils';

const TASK_TYPES: TaskType[] = [
  'Watering',
  'Weeding',
  'Fertilizing',
  'Mulching',
  'Pruning',
  'Pest Treatment',
  'Health Inspection',
];

export function SchedulePage({ preset }: { preset?: ScheduleFilterPreset }) {
  const {
    scheduledTasks,
    trees,
    zones,
    users,
    currentUser,
    getUserById,
    getZoneById,
    navigate,
  } = useTracker();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'open' | TaskLifecycleStatus
  >('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [taskTypeFilter, setTaskTypeFilter] = useState<'all' | TaskType>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');

  useEffect(() => {
    if (!preset) return;
    setStatusFilter(preset.statusFilter ?? 'all');
    setZoneFilter(preset.zoneFilter ?? 'all');
    setAssigneeFilter(preset.assigneeFilter ?? 'all');
    setSearchQuery('');
    setTaskTypeFilter('all');
  }, [preset]);

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [completingTask, setCompletingTask] = useState<ScheduledTask | null>(null);
  const [cancellingTask, setCancellingTask] = useState<ScheduledTask | null>(null);

  const todayISO = getTodayISO();

  const summary = useMemo(() => {
    let scheduled = 0;
    let dueToday = 0;
    let overdue = 0;
    let completed7d = 0;

    for (const task of scheduledTasks) {
      const state = getEffectiveTaskStatus(task, todayISO);
      if (state === 'scheduled') scheduled++;
      if (state === 'overdue') overdue++;
      if (isTaskDueToday(task, todayISO)) dueToday++;
      if (isCompletedInLast7Days(task, todayISO)) completed7d++;
    }
    return { scheduled, dueToday, overdue, completed7d };
  }, [scheduledTasks, todayISO]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return scheduledTasks
      .filter((task) => {
        const effectiveState = getEffectiveTaskStatus(task, todayISO);
        const tree = trees.find((t) => t.id === task.tree_id);
        const zone = tree ? getZoneById(tree.zone_id) : undefined;
        const assignee = getUserById(task.assigned_user_id);

        if (statusFilter === 'open') {
          if (effectiveState !== 'scheduled' && effectiveState !== 'overdue') {
            return false;
          }
        } else if (statusFilter !== 'all' && effectiveState !== statusFilter) {
          return false;
        }

        if (assigneeFilter === 'me') {
          if (task.assigned_user_id !== currentUser.id) return false;
        } else if (
          assigneeFilter !== 'all' &&
          task.assigned_user_id !== assigneeFilter
        ) {
          return false;
        }

        if (taskTypeFilter !== 'all' && task.task_type !== taskTypeFilter) {
          return false;
        }

        if (zoneFilter !== 'all' && tree?.zone_id !== zoneFilter) {
          return false;
        }

        if (q) {
          const hay = `${tree?.tag || ''} ${tree?.species || ''} ${zone?.name || ''} ${task.task_type} ${task.notes || ''} ${assignee?.name || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const stateA = getEffectiveTaskStatus(a, todayISO);
        const stateB = getEffectiveTaskStatus(b, todayISO);
        const rank: Record<TaskLifecycleStatus, number> = {
          overdue: 0,
          scheduled: 1,
          completed: 2,
          cancelled: 3,
        };
        if (rank[stateA] !== rank[stateB]) return rank[stateA] - rank[stateB];
        return a.due_date.localeCompare(b.due_date);
      });
  }, [
    scheduledTasks,
    trees,
    currentUser.id,
    searchQuery,
    statusFilter,
    assigneeFilter,
    taskTypeFilter,
    zoneFilter,
    todayISO,
    getUserById,
    getZoneById,
  ]);

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setAssigneeFilter('all');
    setTaskTypeFilter('all');
    setZoneFilter('all');
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Primary CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Care Schedule &amp; Field Tasks
          </h1>
          <p className="text-sm sm:text-[15px] text-[var(--text-muted)] mt-1">
            Coordinate watering, mulching, pruning, and inspections. Completing a task converts it into a Care Visit log.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowScheduleModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Schedule Task</span>
        </button>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">Scheduled</span>
            <CalendarClock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
            {summary.scheduled}
          </p>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">Due Today</span>
            <CalendarCheck2 className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
            {summary.dueToday}
          </p>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">Overdue</span>
            <AlertOctagon className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
            {summary.overdue}
          </p>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">
              Completed (Last 7 Days)
            </span>
            <CheckCircle2 className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300">
            {summary.completed7d}
          </p>
        </div>
      </div>

      {/* Filters & Task List */}
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[230px]">
              <Search
                className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <label htmlFor="task-search" className="sr-only">
                Search scheduled tasks
              </label>
              <input
                id="task-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by tree tag, species, assignee, or task notes..."
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-10 pr-4 py-2.5 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />

              <select
                aria-label="Filter by task status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as 'all' | 'open' | TaskLifecycleStatus
                  )
                }
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="all">All Task States</option>
                <option value="open">Open (Scheduled + Overdue)</option>
                <option value="scheduled">Scheduled</option>
                <option value="overdue">Overdue</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <select
                aria-label="Filter by assignee"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="all">All Assignees</option>
                <option value="me">Assigned to Me ({currentUser.name})</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by task type"
                value={taskTypeFilter}
                onChange={(e) =>
                  setTaskTypeFilter(e.target.value as 'all' | TaskType)
                }
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="all">All Task Types</option>
                {TASK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by campus zone"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="all">All Zones</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs sm:text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-surface-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>

        {filteredTasks.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <CalendarClock className="h-10 w-10 text-[var(--text-muted)] mx-auto" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                No tasks match your filters
              </h3>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Schedule a new care task or reset your active filters.
              </p>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-muted)]">
                  <th className="py-3.5 px-4">Task &amp; Instructions</th>
                  <th className="py-3.5 px-4">Tree &amp; Zone</th>
                  <th className="py-3.5 px-4">Due Date</th>
                  <th className="py-3.5 px-4">Assignee</th>
                  <th className="py-3.5 px-4">State</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {filteredTasks.map((task) => {
                  const tree = trees.find((t) => t.id === task.tree_id);
                  const zone = tree ? getZoneById(tree.zone_id) : undefined;
                  const assignee = getUserById(task.assigned_user_id);
                  const state = getEffectiveTaskStatus(task, todayISO);
                  const isOpen = state === 'scheduled' || state === 'overdue';
                  const isOwner =
                    task.assigned_user_id === currentUser.id ||
                    task.created_by === currentUser.id;
                  const canCancel =
                    isOpen && (currentUser.role === 'gardener' || isOwner);

                  return (
                    <tr
                      key={task.id}
                      className={
                        state === 'cancelled'
                          ? 'bg-slate-100/60 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400'
                          : 'hover:bg-[var(--bg-surface-hover)]'
                      }
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {task.task_type}
                        </div>
                        {task.notes && (
                          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5 max-w-xs">
                            {task.notes}
                          </p>
                        )}
                        {task.cancellation_reason && (
                          <p className="text-xs text-red-700 dark:text-red-400 mt-0.5 max-w-xs">
                            Cancelled: {task.cancellation_reason}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {tree ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigate({ name: 'tree-details', treeId: tree.id })
                            }
                            className="text-left group"
                          >
                            <div className="font-mono text-xs sm:text-sm font-semibold text-[var(--accent-text)] group-hover:underline">
                              {tree.tag}
                            </div>
                            <div className="text-xs text-[var(--text-secondary)]">
                              {tree.species} · {zone?.name}
                            </div>
                          </button>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">Unknown tree</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div
                          className={`text-xs sm:text-sm font-mono tabular-nums font-semibold ${
                            state === 'overdue'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {formatShortDate(task.due_date)}
                        </div>
                        {isTaskDueToday(task, todayISO) && (
                          <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                            Due today
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-sm font-semibold text-[var(--text-primary)]">
                          {assignee?.name || 'Unassigned'}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {assignee?.role === 'gardener'
                            ? 'Campus Gardener'
                            : 'Eco-Club Volunteer'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <TaskStateBadge state={state} />
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {isOpen ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setCompletingTask(task)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Complete</span>
                            </button>
                            <button
                              type="button"
                              disabled={!canCancel}
                              onClick={() => setCancellingTask(task)}
                              title={
                                canCancel
                                  ? 'Cancel task'
                                  : 'Volunteers can only cancel their own tasks'
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs sm:text-sm font-semibold text-[var(--text-secondary)] hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-800 dark:hover:text-red-300 hover:border-red-300 disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Cancel</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs sm:text-sm text-[var(--text-muted)]">
                            {state === 'completed' ? 'Visit recorded' : 'Closed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modals */}
      {showScheduleModal && (
        <ScheduleTaskModal onClose={() => setShowScheduleModal(false)} />
      )}
      {completingTask && (
        <CompleteTaskModal
          task={completingTask}
          onClose={() => setCompletingTask(null)}
        />
      )}
      {cancellingTask && (
        <CancelTaskModal
          task={cancellingTask}
          onClose={() => setCancellingTask(null)}
        />
      )}
    </div>
  );
}
