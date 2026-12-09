import { AlertCircle, X } from 'lucide-react';
import React, { useState } from 'react';
import { useTracker } from '../context/TrackerContext';
import { ScheduledTask } from '../types/tracker';

interface CancelTaskModalProps {
  task: ScheduledTask;
  onClose: () => void;
}

export function CancelTaskModal({ task, onClose }: CancelTaskModalProps) {
  const { trees, cancelTask } = useTracker();
  const tree = trees.find((t) => t.id === task.tree_id);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await cancelTask(task.id, reason);
      if (!res.ok) {
        setError(res.error || 'Could not cancel task.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-task-title"
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xl max-w-md w-full overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2
              id="cancel-task-title"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              Cancel Scheduled Task
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {task.task_type} · {tree?.tag || 'Tree'}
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
            <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 px-3 py-2.5 text-xs text-red-800 dark:text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="cancel-reason"
              className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Cancellation Reason <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <textarea
              id="cancel-reason"
              rows={3}
              required
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
              placeholder="e.g., Heavy rain already watered the zone, or task superseded..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
            >
              Keep Task
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-55 whitespace-nowrap"
            >
              {submitting ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
