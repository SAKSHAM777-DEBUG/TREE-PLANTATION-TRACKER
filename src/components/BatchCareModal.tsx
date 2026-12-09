import { AlertCircle, CheckCircle2, Droplets, X } from 'lucide-react';
import React, { useState } from 'react';
import { useTracker } from '../context/TrackerContext';
import { CareAction, Tree } from '../types/tracker';
import { getTodayISO } from '../utils/dateUtils';

interface BatchCareModalProps {
  selectedTrees: Tree[];
  onClose: () => void;
  onSuccess: () => void;
}

const ROUND_ACTIONS: CareAction[] = [
  'Watering',
  'Weeding',
  'Mulching',
  'Fertilizing',
  'Health Inspection',
];

export function BatchCareModal({
  selectedTrees,
  onClose,
  onSuccess,
}: BatchCareModalProps) {
  const { currentUser, recordBatchCareRound } = useTracker();
  const [date, setDate] = useState(getTodayISO());
  const [action, setAction] = useState<CareAction>('Watering');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeTrees = selectedTrees.filter(
    (t) => t.status !== 'Deceased / Removed'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await recordBatchCareRound({
        tree_ids: activeTrees.map((t) => t.id),
        date,
        action,
        note,
      });
      if (!res.ok) {
        setError(res.error || 'Could not log batch field round.');
        return;
      }
      onSuccess();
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
      aria-labelledby="batch-care-title"
    >
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xl max-w-lg w-full overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Droplets className="h-4 w-4 text-[var(--accent-text)] shrink-0" aria-hidden="true" />
            <div>
              <h2
                id="batch-care-title"
                className="text-base font-bold text-[var(--text-primary)]"
              >
                Quick Field Round ({activeTrees.length} Active Trees)
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Record one field care entry across all selected trees simultaneously.
              </p>
            </div>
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

          <div className="rounded-lg bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] p-3">
            <span className="block text-xs font-semibold text-[var(--text-muted)] mb-2">
              Included Tags ({activeTrees.length}):
            </span>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {activeTrees.map((t) => (
                <span
                  key={t.id}
                  className="font-mono text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded px-2 py-0.5 text-[var(--text-primary)]"
                >
                  {t.tag}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="batch-date"
                className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Round Date <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                id="batch-date"
                type="date"
                max={getTodayISO()}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-mono text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="batch-action"
                className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
              >
                Care Action <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <select
                id="batch-action"
                value={action}
                onChange={(e) => setAction(e.target.value as CareAction)}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                {ROUND_ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="batch-note"
              className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
            >
              Field Round Observation Note <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <textarea
              id="batch-note"
              rows={3}
              required
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setError(null);
              }}
              placeholder={`e.g., Morning watering round by ${currentUser.name}; 15L per basin, topsoil holding moisture well.`}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={activeTrees.length === 0 || submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 whitespace-nowrap"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Logging Care...'
                  : `Log Care for ${activeTrees.length} Trees`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
