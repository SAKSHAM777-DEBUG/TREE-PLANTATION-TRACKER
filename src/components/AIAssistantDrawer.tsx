import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Info,
  Languages,
  Loader2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  AIAssessmentResult,
  SoilMoisture,
  SurvivalStatus,
  TaskType,
} from '../types/tracker';
import {
  runDeterministicHealthAssessment,
  SYMPTOM_OPTIONS,
} from '../utils/aiAssessment';
import { PhotoCaptureField } from './PhotoCaptureField';
import { SurvivalStatusBadge } from './StatusBadge';

interface AIAssistantDrawerProps {
  species: string;
  plantedOn: string;
  attachedPhotoDataUrl?: string;
  onChangeAttachedPhoto?: (dataUrl: string | undefined) => void;
  onApplyToForm: (payload: {
    draftedNote: string;
    suggestedStatus: Exclude<SurvivalStatus, 'Deceased / Removed'> | null;
    recommendedAction?: TaskType;
  }) => void;
  onClose: () => void;
}

const LANG_STORAGE_KEY = 'gla_canopy_ai_lang_v1';

export function AIAssistantDrawer({
  species,
  plantedOn,
  attachedPhotoDataUrl,
  onChangeAttachedPhoto,
  onApplyToForm,
  onClose,
}: AIAssistantDrawerProps) {
  const [language, setLanguage] = useState<'en' | 'hi'>(() => {
    try {
      return window.localStorage.getItem(LANG_STORAGE_KEY) === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [soilMoisture, setSoilMoisture] = useState<SoilMoisture>('Unknown');
  const [rawNotes, setRawNotes] = useState('');
  const [localPhoto, setLocalPhoto] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [result, setResult] = useState<AIAssessmentResult | null>(null);
  const [editableDraftNote, setEditableDraftNote] = useState('');

  const effectivePhoto = attachedPhotoDataUrl ?? localPhoto;
  const handlePhotoUpdate = (next: string | undefined) => {
    setLocalPhoto(next);
    onChangeAttachedPhoto?.(next);
  };

  const toggleSymptom = (symptom: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(symptom)
        ? prev.filter((s) => s !== symptom)
        : [...prev, symptom]
    );
  };

  const handleLanguageChange = (nextLang: 'en' | 'hi') => {
    setLanguage(nextLang);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch {
      // ignore storage errors
    }
  };

  const handleGenerate = async () => {
    setLoading(true);
    setFallbackNotice(null);

    try {
      const res = await fetch('/api/ai/health-triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          species,
          plantedOn,
          observedSymptoms: selectedSymptoms,
          soilMoisture,
          userRawNotes: rawNotes,
          photoDataUrl: effectivePhoto,
          language,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as AIAssessmentResult;
        setResult(data);
        setEditableDraftNote(data.drafted_visit_note || '');
        return;
      }

      if (res.status === 400) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setResult({
          execution_mode: 'Live API Connected',
          confidence_level: 'insufficient_data',
          suggested_status: null,
          drafted_visit_note: '',
          recommended_follow_up: null,
          caution_disclaimer:
            'Guidance only — attach a tree photo, pick symptoms, or enter 5+ chars of notes.',
          abstained_reason:
            errData.error ||
            'Select at least one symptom, enter 5+ characters of notes, or attach a field photo.',
        });
        setEditableDraftNote('');
        return;
      }

      // 503 / 502 / 429 -> deterministic fallback so field volunteers are never blocked
      const fallback = runDeterministicHealthAssessment({
        species,
        planted_on: plantedOn,
        observed_symptoms: selectedSymptoms,
        soil_moisture: soilMoisture,
        user_raw_notes: rawNotes,
      });
      setFallbackNotice(
        language === 'hi'
          ? 'लाइव Gemini सेवा अस्थायी रूप से उपलब्ध नहीं थी, इसलिए नियम-आधारित ऑफ़लाइन सुझाव दिखाया गया है।'
          : 'Live Gemini Vision was unavailable; using deterministic symptom fallback.'
      );
      setResult(fallback);
      setEditableDraftNote(fallback.drafted_visit_note);
    } catch {
      const fallback = runDeterministicHealthAssessment({
        species,
        planted_on: plantedOn,
        observed_symptoms: selectedSymptoms,
        soil_moisture: soilMoisture,
        user_raw_notes: rawNotes,
      });
      setFallbackNotice(
        language === 'hi'
          ? 'नेटवर्क अनुपलब्ध है; ऑफ़लाइन नियम-आधारित सुझाव दिखाया गया है।'
          : 'Network unavailable; using offline deterministic symptom fallback.'
      );
      setResult(fallback);
      setEditableDraftNote(fallback.drafted_visit_note);
    } finally {
      setLoading(false);
    }
  };

  const handleDiscard = () => {
    setResult(null);
    setEditableDraftNote('');
    setFallbackNotice(null);
  };

  const confidenceLabels: Record<
    AIAssessmentResult['confidence_level'],
    { label: string; style: string }
  > = {
    high: {
      label: 'High Confidence',
      style:
        'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800',
    },
    medium: {
      label: 'Medium Confidence',
      style:
        'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800',
    },
    low: {
      label: 'Low Confidence · Escalate',
      style:
        'bg-red-50 dark:bg-red-950/70 text-red-800 dark:text-red-200 border-red-200 dark:border-red-800',
    },
    insufficient_data: {
      label: 'Insufficient Information',
      style:
        'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700',
    },
  };

  const isLiveMode = result?.execution_mode === 'Live API Connected';

  return (
    <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-emerald-200/80 dark:border-emerald-800/60">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles
              className="h-4 w-4 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
              AI Plant Health &amp; Vision Triage
            </h3>
            <span className="inline-flex items-center rounded-md border border-emerald-300 dark:border-emerald-700 bg-emerald-100/80 dark:bg-emerald-900/60 px-2 py-0.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              Live Gemini Vision &amp; Triage
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
            Inspects your field photo &amp; signs into an editable Care Visit draft. Does not auto-save or replace a Campus Gardener diagnosis.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Triage output language"
            className="inline-flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5"
          >
            <Languages className="h-3.5 w-3.5 text-[var(--text-muted)] ml-1.5 mr-1" aria-hidden="true" />
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              className={`px-2 py-0.5 rounded text-xs font-semibold ${
                language === 'en'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('hi')}
              className={`px-2 py-0.5 rounded text-xs font-semibold ${
                language === 'hi'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              हिंदी
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Health Assessment Assistant"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Optional Field Photo for Gemini Vision */}
      <PhotoCaptureField
        photoDataUrl={effectivePhoto}
        onChangePhoto={handlePhotoUpdate}
        label="Field Photo for Gemini Vision Analysis (Optional)"
        compact
      />

      {/* Step 1: Multi-select Observed Symptoms */}
      <div>
        <span className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)] mb-2">
          1. Select Observed Field Signs
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {SYMPTOM_OPTIONS.map((symptom) => {
            const checked = selectedSymptoms.includes(symptom);
            return (
              <label
                key={symptom}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm cursor-pointer transition-colors ${
                  checked
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleSymptom(symptom)}
                  className="rounded border-[var(--border-strong)] text-[var(--accent-primary)] focus:ring-[var(--focus-ring)]"
                />
                <span>{symptom}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Step 2 & 3: Soil Moisture + Raw Notes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label
            htmlFor="ai-soil-moisture"
            className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)] mb-1.5"
          >
            2. Soil Moisture
          </label>
          <select
            id="ai-soil-moisture"
            value={soilMoisture}
            onChange={(e) => setSoilMoisture(e.target.value as SoilMoisture)}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="Unknown">Unknown / Not Checked</option>
            <option value="Dry">Dry</option>
            <option value="Optimal / Moist">Optimal / Moist</option>
            <option value="Waterlogged">Waterlogged</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="ai-raw-notes"
            className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)] mb-1.5"
          >
            3. Optional Field Notes
          </label>
          <input
            id="ai-raw-notes"
            type="text"
            value={rawNotes}
            onChange={(e) => setRawNotes(e.target.value)}
            placeholder="e.g., Lower leaves curling near shade guard, soil feels dusty"
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-60 transition-colors"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          <span>
            {loading
              ? 'Analyzing with Gemini...'
              : effectivePhoto
              ? 'Analyze Photo & Signs with Gemini'
              : 'Generate Assessment Suggestion'}
          </span>
        </button>
        {result && (
          <button
            type="button"
            onClick={handleDiscard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
          >
            Discard Suggestion
          </button>
        )}
      </div>

      {fallbackNotice && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          {fallbackNotice}
        </div>
      )}

      {/* Suggestion Output Card */}
      {result && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-xs font-semibold ${
                  confidenceLabels[result.confidence_level].style
                }`}
              >
                {confidenceLabels[result.confidence_level].label}
              </span>
              <span
                className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                  isLiveMode
                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                    : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                }`}
              >
                {isLiveMode ? 'Live Gemini Vision' : 'Deterministic Fallback'}
              </span>
            </div>

            {result.suggested_status && (
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <span>Suggested Status:</span>
                <SurvivalStatusBadge status={result.suggested_status} compact />
              </div>
            )}
          </div>

          {result.visual_findings && (
            <div className="flex items-start gap-2 rounded-lg bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] px-3 py-2.5 text-xs sm:text-sm text-[var(--text-primary)]">
              <Eye className="h-4 w-4 text-[var(--accent-text)] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span className="font-semibold">Visual Observations: </span>
                <span>{result.visual_findings}</span>
              </div>
            </div>
          )}

          {result.confidence_level === 'insufficient_data' ? (
            <div className="flex items-start gap-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <Info className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
              <p>{result.abstained_reason}</p>
            </div>
          ) : (
            <>
              {result.abstained_reason && (
                <div className="flex items-start gap-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 p-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <p>{result.abstained_reason}</p>
                </div>
              )}

              <div>
                <label
                  htmlFor="ai-editable-note"
                  className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)] mb-1"
                >
                  Drafted Observation Note (Editable before applying)
                </label>
                <textarea
                  id="ai-editable-note"
                  rows={3}
                  value={editableDraftNote}
                  onChange={(e) => setEditableDraftNote(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              {result.recommended_follow_up && (
                <div className="rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-soft-border)] px-3 py-2.5 text-xs sm:text-sm text-[var(--text-primary)]">
                  <span className="font-semibold">Recommended Follow-Up:</span>{' '}
                  {result.recommended_follow_up.action} (in{' '}
                  {result.recommended_follow_up.suggested_days_from_now}{' '}
                  {result.recommended_follow_up.suggested_days_from_now === 1
                    ? 'day'
                    : 'days'}
                  ) — {result.recommended_follow_up.summary}
                </div>
              )}

              <div className="flex items-start gap-2 text-xs text-[var(--text-muted)]">
                <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <p>{result.caution_disclaimer}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onApplyToForm({
                      draftedNote: editableDraftNote,
                      suggestedStatus: result.suggested_status,
                      recommendedAction: result.recommended_follow_up?.action,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Apply to Form (Editable)</span>
                </button>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  Discard Suggestion
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
