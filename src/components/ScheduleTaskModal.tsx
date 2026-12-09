import { AlertCircle, ShieldAlert, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useTracker } from '../context/TrackerContext';
import { TaskType } from '../types/tracker';
import { addDaysISO, getTodayISO } from '../utils/dateUtils';

const TASK_TYPES: TaskType[] = [
  'Watering',
  'Weeding',
  'Fertilizing',
  'Mulching',
  'Pruning',
  'Pest Treatment',
  'Health Inspection',
];

interface ScheduleTaskModalProps {
  defaultTreeId?: string;
  onClose: () => void;
}

export function ScheduleTaskModal({
  defaultTreeId,
  onClose,
}: ScheduleTaskModalProps) {
  const { trees, zones, users, currentUser, scheduleTask } = useTracker();

  const activeTrees = useMemo(
    () => trees.filter((t) => t.status !== 'Deceased / Removed'),
    [trees]
  );

  const [treeId, setTreeId] = useState(
    defaultTreeId && activeTrees.some((t) => t.id === defaultTreeId)
      ? defaultTreeId
      : activeTrees[0]?.id || ''
  );
  const [taskType, setTaskType] = useState<TaskType>('Watering');
  const [dueDate, setDueDate] = useState(addDaysISO(getTodayISO(), 1));
  const [assigneeId, setAssigneeId] = useState(currentUser.id);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isVolunteer = currentUser.role === 'volunteer';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await scheduleTask({
        tree_id: treeId,
        task_type: taskType,
        due_date: dueDate,
        assigned_user_id: isVolunteer ? currentUser.id : assigneeId,
        notes,
      });
      if (!res.ok) {
        setError(res.error || 'Could not schedule task.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-modal-title"
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-2xl max-w-lg w-full overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2
              id="schedule-modal-title"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              Schedule Care Task
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Only active campus trees can be scheduled for upcoming care.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2.5 text-xs sm:text-sm text-red-800 dark:text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="task-tree"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Target Active Tree <span className="text-red-600">*</span>
            </label>
            <select
              id="task-tree"
              value={treeId}
              onChange={(e) => {
                setTreeId(e.target.value);
                setError(null);
              }}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {activeTrees.map((t) => {
                const z = zones.find((zone) => zone.id === t.zone_id);
                return (
                  <option key={t.id} value={t.id}>
                    {t.tag} — {t.species} ({z?.name || 'Campus'})
                  </option>
                );
              })}
            </select>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Deceased / Removed trees are excluded from task scheduling.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="task-type"
                className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Task Type <span className="text-red-600">*</span>
              </label>
              <select
                id="task-type"
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as TaskType)}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                {TASK_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-due-date"
                className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Due Date <span className="text-red-600">*</span>
              </label>
              <input
                id="task-due-date"
                type="date"
                required
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm font-mono text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="task-assignee"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Assigned To <span className="text-red-600">*</span>
            </label>
            <select
              id="task-assignee"
              value={isVolunteer ? currentUser.id : assigneeId}
              disabled={isVolunteer}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] disabled:opacity-65 focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role === 'gardener' ? 'Campus Gardener' : 'Eco-Club Volunteer'})
                </option>
              ))}
            </select>
            {isVolunteer && (
              <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mt-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>
                  Eco-Club Volunteers can only self-assign tasks. Switch to Campus Gardener to assign to other team members.
                </span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="task-notes"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Task Instructions (Optional)
            </label>
            <textarea
              id="task-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Water 15L slowly into basin and check tree guard ties..."
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-55"
            >
              {submitting ? 'Scheduling...' : 'Create Scheduled Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
