import { AlertCircle, ShieldAlert, X } from 'lucide-react';
import React, { useState } from 'react';
import { useTracker } from '../context/TrackerContext';
import { SurvivalStatus, Tree } from '../types/tracker';

interface StatusUpdateModalProps {
  tree: Tree;
  onClose: () => void;
}

const ALL_STATUSES: SurvivalStatus[] = [
  'Healthy',
  'Needs Attention',
  'Critical',
  'Deceased / Removed',
];

export function StatusUpdateModal({ tree, onClose }: StatusUpdateModalProps) {
  const { currentUser, updateTreeStatus } = useTracker();
  const [selectedStatus, setSelectedStatus] = useState<SurvivalStatus>(tree.status);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isVolunteer = currentUser.role === 'volunteer';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await updateTreeStatus(tree.id, selectedStatus, note);
      if (!res.ok) {
        setError(res.error || 'Unable to update status.');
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
      aria-labelledby="status-modal-title"
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-2xl max-w-md w-full overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 id="status-modal-title" className="text-base font-bold text-[var(--text-primary)]">
              Update Survival Status
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {tree.tag} · {tree.species}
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
              htmlFor="status-select"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              New Survival Status
            </label>
            <select
              id="status-select"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value as SurvivalStatus);
                setError(null);
              }}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              {ALL_STATUSES.map((s) => {
                const disabled = s === 'Deceased / Removed' && isVolunteer;
                return (
                  <option key={s} value={s} disabled={disabled}>
                    {s}
                    {disabled ? ' (Campus Gardener only)' : ''}
                  </option>
                );
              })}
            </select>
            {isVolunteer && (
              <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mt-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                <span>
                  Eco-Club Volunteers cannot mark a tree Deceased / Removed. Switch to Campus Gardener to test that action.
                </span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="status-change-note"
              className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Reason / Status Change Note <span className="text-red-600">*</span>
            </label>
            <textarea
              id="status-change-note"
              rows={3}
              required
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setError(null);
              }}
              placeholder="Explain the field observation or reason for this status change..."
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
              {submitting ? 'Saving...' : 'Save Status Update'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
