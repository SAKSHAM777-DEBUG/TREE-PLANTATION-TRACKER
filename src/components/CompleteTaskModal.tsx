import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import React, { useState } from 'react';
import { useTracker } from '../context/TrackerContext';
import { ScheduledTask, SurvivalStatus } from '../types/tracker';
import { PhotoCaptureField } from './PhotoCaptureField';

interface CompleteTaskModalProps {
  task: ScheduledTask;
  onClose: () => void;
}

export function CompleteTaskModal({ task, onClose }: CompleteTaskModalProps) {
  const { trees, currentUser, completeTask } = useTracker();
  const tree = trees.find((t) => t.id === task.tree_id);

  const [note, setNote] = useState('');
  const [newStatus, setNewStatus] = useState<SurvivalStatus | ''>('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [photoCaption, setPhotoCaption] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isVolunteer = currentUser.role === 'volunteer';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await completeTask({
        task_id: task.id,
        note,
        new_status: newStatus,
        photo_data_url: photoDataUrl,
        photo_caption: photoCaption,
      });
      if (!res.ok) {
        setError(res.error || 'Unable to complete task.');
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
      aria-labelledby="complete-task-title"
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-2xl max-w-lg w-full overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2
              id="complete-task-title"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              Complete Care Task
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {task.task_type} · {tree?.tag || 'Tree'} ({tree?.species})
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
          <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-soft-border)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] leading-relaxed">
            Completing this task marks it <span className="font-semibold">Completed</span> and automatically creates a linked <span className="font-semibold">{task.task_type}</span> Care Visit record in {tree?.tag}’s timeline.
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2.5 text-xs text-red-800 dark:text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="complete-note"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Completion Observation Note <span className="text-red-600">*</span>
            </label>
            <textarea
              id="complete-note"
              rows={3}
              required
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setError(null);
              }}
              placeholder="Describe work completed and current tree condition..."
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="complete-status"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Update Tree Survival Status (Optional)
            </label>
            <select
              id="complete-status"
              value={newStatus}
              onChange={(e) =>
                setNewStatus(e.target.value as SurvivalStatus | '')
              }
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="">Keep Current ({tree?.status})</option>
              <option value="Healthy">Healthy</option>
              <option value="Needs Attention">Needs Attention</option>
              <option value="Critical">Critical</option>
              <option value="Deceased / Removed" disabled={isVolunteer}>
                Deceased / Removed {isVolunteer ? '(Gardener only)' : ''}
              </option>
            </select>
          </div>

          <PhotoCaptureField
            photoDataUrl={photoDataUrl}
            onChangePhoto={setPhotoDataUrl}
            caption={photoCaption}
            onChangeCaption={setPhotoCaption}
            onError={setError}
            label="Optional Completion Photo (≤ 5 MB)"
            compact
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-55"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Completing...' : 'Confirm Completion'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
