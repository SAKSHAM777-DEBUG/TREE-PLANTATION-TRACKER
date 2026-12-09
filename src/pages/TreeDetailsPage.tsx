import {
  AlertCircle,
  ArrowLeft,
  CalendarPlus,
  Camera,
  Clock,
  Droplets,
  ImageOff,
  Leaf,
  MapPin,
  QrCode,
  Ruler,
  ShieldAlert,
  Sparkles,
  Trees,
  User as UserIcon,
  Wind,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { AIAssistantDrawer } from '../components/AIAssistantDrawer';
import { GrowthChart } from '../components/GrowthChart';
import { PhotoCaptureField } from '../components/PhotoCaptureField';
import { ScheduleTaskModal } from '../components/ScheduleTaskModal';
import { SurvivalStatusBadge } from '../components/StatusBadge';
import { StatusUpdateModal } from '../components/StatusUpdateModal';
import { TreeQrTagModal } from '../components/TreeQrTagModal';
import { useTracker } from '../context/TrackerContext';
import { CareAction, SurvivalStatus } from '../types/tracker';
import {
  calculateTreeAge,
  formatDateTime,
  formatShortDate,
  getTodayISO,
} from '../utils/dateUtils';
import {
  estimateTreeEcoBenefits,
  getDaysSinceLastVisit,
} from '../utils/ecoBenefits';

const CARE_ACTIONS: CareAction[] = [
  'Watering',
  'Weeding',
  'Fertilizing',
  'Mulching',
  'Pruning',
  'Pest Treatment',
  'Health Inspection',
];

export function TreeDetailsPage({ treeId }: { treeId: string }) {
  const {
    trees,
    careVisits,
    growthLogs,
    photos,
    currentUser,
    syncMode,
    cloudLoading,
    getUserById,
    getZoneById,
    recordCareVisit,
    addGrowthLog,
    navigate,
  } = useTracker();

  const tree = trees.find(
    (t) =>
      t.id === treeId ||
      t.tag.toUpperCase() === treeId.trim().toUpperCase()
  );

  // Care Visit Form state
  const [visitDate, setVisitDate] = useState(getTodayISO());
  const [visitAction, setVisitAction] = useState<CareAction>('Watering');
  const [visitNote, setVisitNote] = useState('');
  const [visitNewStatus, setVisitNewStatus] = useState<SurvivalStatus | ''>('');
  const [visitPhotoDataUrl, setVisitPhotoDataUrl] = useState<string | undefined>();
  const [visitPhotoCaption, setVisitPhotoCaption] = useState('');
  const [visitError, setVisitError] = useState<string | null>(null);
  const [visitSubmitting, setVisitSubmitting] = useState(false);
  const [showAIAssistant, setShowAIAssistant] = useState(false);

  // Growth Log Form state
  const [growthDate, setGrowthDate] = useState(getTodayISO());
  const [heightCm, setHeightCm] = useState('');
  const [trunkCm, setTrunkCm] = useState('');
  const [canopyCm, setCanopyCm] = useState('');
  const [growthNotes, setGrowthNotes] = useState('');
  const [growthError, setGrowthError] = useState<string | null>(null);
  const [growthSubmitting, setGrowthSubmitting] = useState(false);

  // Modals & Lightbox
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<string | null>(null);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>({});

  const isVolunteer = currentUser.role === 'volunteer';

  useEffect(() => {
    if (isVolunteer && visitNewStatus === 'Deceased / Removed') {
      setVisitNewStatus('');
    }
  }, [isVolunteer, visitNewStatus]);

  const treeVisits = useMemo(() => {
    if (!tree) return [];
    return careVisits
      .filter((v) => v.tree_id === tree.id)
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.created_at.localeCompare(a.created_at)
      );
  }, [careVisits, tree]);

  const treeGrowthLogs = useMemo(() => {
    if (!tree) return [];
    return growthLogs
      .filter((g) => g.tree_id === tree.id)
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.created_at.localeCompare(a.created_at)
      );
  }, [growthLogs, tree]);

  const treePhotos = useMemo(() => {
    if (!tree) return [];
    return photos
      .filter((p) => p.tree_id === tree.id)
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.created_at.localeCompare(a.created_at)
      );
  }, [photos, tree]);

  if (!tree && syncMode === 'cloud' && cloudLoading) {
    return (
      <div className="max-w-lg mx-auto bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-8 text-center space-y-3 mt-8">
        <div className="h-12 w-12 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center mx-auto animate-pulse">
          <Trees className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-bold text-[var(--text-primary)]">
          Loading campus tree details...
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Syncing records for “{treeId}” from campus cloud storage.
        </p>
      </div>
    );
  }

  // 404 Tree Not Found Screen (FR-301)
  if (!tree) {
    return (
      <div className="max-w-lg mx-auto bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-8 text-center space-y-4 mt-8">
        <div className="h-12 w-12 rounded-full bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
          <Trees className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <span className="text-xs font-mono font-semibold text-[var(--text-muted)]">
            404 · Tree Not Found
          </span>
          <h1 className="text-xl font-bold text-[var(--text-primary)] mt-1">
            No tree found for “{treeId}”
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            This physical tag or tree ID does not exist in the current campus register.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ name: 'trees' })}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Return to Tree Map &amp; List</span>
        </button>
      </div>
    );
  }

  const zone = getZoneById(tree.zone_id);
  const updatedByUser = getUserById(tree.status_updated_by);
  const isDeceased = tree.status === 'Deceased / Removed';

  const latestGrowth = treeGrowthLogs[0];
  const ecoBenefits = estimateTreeEcoBenefits(tree, treeGrowthLogs);
  const daysSinceVisit = getDaysSinceLastVisit(
    tree,
    treeVisits.map((v) => v.date)
  );
  const lightboxPhoto = treePhotos.find((p) => p.id === lightboxPhotoId) || null;

  const handleRecordVisitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (visitSubmitting) return;
    setVisitSubmitting(true);
    try {
      const res = await recordCareVisit({
        tree_id: tree.id,
        date: visitDate,
        action: visitAction,
        note: visitNote,
        new_status: visitNewStatus,
        photo_data_url: visitPhotoDataUrl,
        photo_caption: visitPhotoCaption,
      });

      if (!res.ok) {
        setVisitError(res.error || 'Could not save care visit.');
        return;
      }

      setVisitNote('');
      setVisitNewStatus('');
      setVisitPhotoDataUrl(undefined);
      setVisitPhotoCaption('');
      setVisitError(null);
      setShowAIAssistant(false);
    } finally {
      setVisitSubmitting(false);
    }
  };

  const handleGrowthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (growthSubmitting) return;
    setGrowthSubmitting(true);
    try {
      const res = await addGrowthLog({
        tree_id: tree.id,
        date: growthDate,
        height_cm: Number(heightCm),
        trunk_diameter_cm: trunkCm.trim() !== '' ? Number(trunkCm) : undefined,
        canopy_spread_cm: canopyCm.trim() !== '' ? Number(canopyCm) : undefined,
        notes: growthNotes,
      });
      if (!res.ok) {
        setGrowthError(res.error || 'Could not record growth measurement.');
        return;
      }
      setHeightCm('');
      setTrunkCm('');
      setCanopyCm('');
      setGrowthNotes('');
      setGrowthError(null);
    } finally {
      setGrowthSubmitting(false);
    }
  };

  // Growth delta calculation (chronological asc)
  const chronologicalAsc = [...treeGrowthLogs].reverse();
  const deltaById = new Map<string, number>();
  chronologicalAsc.forEach((log, idx) => {
    if (idx > 0) {
      deltaById.set(
        log.id,
        Number((log.height_cm - chronologicalAsc[idx - 1].height_cm).toFixed(1))
      );
    }
  });

  return (
    <>
      <div className={showQrModal ? 'space-y-6 print:hidden' : 'space-y-6'}>
      {/* Top Breadcrumb + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate({ name: 'trees' })}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Tree Map &amp; List</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <QrCode className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Weatherproof QR Tag</span>
          </button>
          <button
            type="button"
            onClick={() => setShowScheduleModal(true)}
            disabled={isDeceased}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 disabled:cursor-not-allowed"
            title={
              isDeceased
                ? 'Cannot schedule tasks for a Deceased / Removed tree'
                : 'Schedule a future care task'
            }
          >
            <CalendarPlus className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Schedule Care Task</span>
          </button>
          <button
            type="button"
            onClick={() => setShowStatusModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
          >
            <span>Update Status</span>
          </button>
        </div>
      </div>

      {/* Tree Dossier Profile Header */}
      <section className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-sm font-bold text-[var(--accent-text)] bg-[var(--accent-soft)] border border-[var(--accent-soft-border)] rounded-lg px-2.5 py-1">
                {tree.tag}
              </span>
              <SurvivalStatusBadge status={tree.status} />
              {!isDeceased && daysSinceVisit !== null && (
                <span
                  className={`text-xs font-semibold ${
                    daysSinceVisit >= 14
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  · Last visited{' '}
                  {daysSinceVisit === 0 ? 'today' : `${daysSinceVisit}d ago`}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] pt-0.5">
              {tree.species}{' '}
              <span className="text-base sm:text-lg font-normal italic text-[var(--text-muted)]">
                ({tree.botanical_name})
              </span>
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                {zone?.name} · {tree.location}
              </span>
              <span>·</span>
              <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                {tree.lat.toFixed(5)}° N, {tree.lng.toFixed(5)}° E
              </span>
              <span>·</span>
              <span>
                Planted {formatShortDate(tree.planted_on)} ({calculateTreeAge(tree.planted_on)})
              </span>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs text-[var(--text-muted)] space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[var(--text-primary)] font-semibold text-sm">
              <UserIcon className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span>
                Updated by {updatedByUser?.name || 'Campus Staff'}
              </span>
            </div>
            <div className="font-mono tabular-nums text-xs">
              on {formatDateTime(tree.status_updated_at)}
            </div>
          </div>
        </div>

        {/* Quick Dossier Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-4 border-t border-[var(--border-subtle)]">
          <div>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Latest Height
            </span>
            <p className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {latestGrowth ? `${latestGrowth.height_cm} cm` : '—'}
            </p>
          </div>
          <div>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Trunk Diameter
            </span>
            <p className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {latestGrowth?.trunk_diameter_cm
                ? `${latestGrowth.trunk_diameter_cm} cm`
                : '—'}
            </p>
          </div>
          <div>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Canopy Spread
            </span>
            <p className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {latestGrowth?.canopy_spread_cm
                ? `${latestGrowth.canopy_spread_cm} cm`
                : '—'}
            </p>
          </div>
          <div>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Recorded Visits
            </span>
            <p className="text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {treeVisits.length}
            </p>
          </div>
        </div>

        {/* Estimated Ecological Benefits Strip */}
        <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2">
              <Leaf className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <div>
                <div className="text-xs text-[var(--text-muted)]">Est. Annual CO₂</div>
                <div className="text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {ecoBenefits.annualCo2Kg} kg/yr
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Wind className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <div>
                <div className="text-xs text-[var(--text-muted)]">Est. Oxygen Output</div>
                <div className="text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {ecoBenefits.annualOxygenKg} kg/yr
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Droplets className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <div>
                <div className="text-xs text-[var(--text-muted)]">Stormwater Intercepted</div>
                <div className="text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {ecoBenefits.annualStormwaterLiters} L/yr
                </div>
              </div>
            </div>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            Allometric Estimate · {ecoBenefits.basisLabel}
          </span>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Care Visit + AI Assistant + Growth Over Time */}
        <div className="lg:col-span-7 space-y-6">
          {/* Record Care Visit Form */}
          <section className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Record Care Visit
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Log field care performed by {currentUser.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAIAssistant((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                  showAIAssistant
                    ? 'border-amber-400 bg-amber-100 dark:bg-amber-900/60 text-amber-950 dark:text-amber-100'
                    : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                }`}
              >
                <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>
                  {showAIAssistant
                    ? 'Hide AI Health Assistant'
                    : 'Use AI Health Assistant'}
                </span>
              </button>
            </div>

            {showAIAssistant && (
              <AIAssistantDrawer
                species={tree.species}
                plantedOn={tree.planted_on}
                attachedPhotoDataUrl={visitPhotoDataUrl}
                onChangeAttachedPhoto={setVisitPhotoDataUrl}
                onClose={() => setShowAIAssistant(false)}
                onApplyToForm={({
                  draftedNote,
                  suggestedStatus,
                  recommendedAction,
                }) => {
                  setVisitNote(draftedNote);
                  if (suggestedStatus) {
                    setVisitNewStatus(suggestedStatus);
                  }
                  if (recommendedAction) {
                    setVisitAction(recommendedAction);
                  }
                  setVisitError(null);
                }}
              />
            )}

            <form onSubmit={handleRecordVisitSubmit} noValidate className="space-y-4">
              {visitError && (
                <div className="flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs sm:text-sm text-red-800 dark:text-red-200">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{visitError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label
                    htmlFor="visit-date"
                    className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    Visit Date <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="visit-date"
                    type="date"
                    min={tree.planted_on}
                    max={getTodayISO()}
                    value={visitDate}
                    onChange={(e) => {
                      setVisitDate(e.target.value);
                      setVisitError(null);
                    }}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm font-mono focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="visit-action"
                    className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    Care Action <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="visit-action"
                    value={visitAction}
                    onChange={(e) => setVisitAction(e.target.value as CareAction)}
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    {CARE_ACTIONS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="visit-status"
                    className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)] mb-1.5"
                  >
                    Optional Status
                  </label>
                  <select
                    id="visit-status"
                    value={visitNewStatus}
                    onChange={(e) =>
                      setVisitNewStatus(e.target.value as SurvivalStatus | '')
                    }
                    className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    <option value="">Keep Current ({tree.status})</option>
                    <option value="Healthy">Healthy</option>
                    <option value="Needs Attention">Needs Attention</option>
                    <option value="Critical">Critical</option>
                    <option value="Deceased / Removed" disabled={isVolunteer}>
                      Deceased / Removed {isVolunteer ? '(Gardener only)' : ''}
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="visit-note"
                  className="block text-xs sm:text-sm font-semibold text-[var(--text-primary)] mb-1.5"
                >
                  Observation Note <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="visit-note"
                  rows={3}
                  value={visitNote}
                  onChange={(e) => {
                    setVisitNote(e.target.value);
                    setVisitError(null);
                  }}
                  placeholder="Describe soil moisture, foliage health, watering volume, or actions taken..."
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <PhotoCaptureField
                photoDataUrl={visitPhotoDataUrl}
                onChangePhoto={setVisitPhotoDataUrl}
                caption={visitPhotoCaption}
                onChangeCaption={setVisitPhotoCaption}
                onError={setVisitError}
                label="Attach Field Photo (Camera or Upload, ≤ 5 MB)"
                compact
              />

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={visitSubmitting}
                  className="rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-55 transition-colors"
                >
                  {visitSubmitting ? 'Saving Care Visit...' : 'Save Care Visit'}
                </button>
              </div>
            </form>
          </section>

          {/* Growth Over Time Section */}
          <section className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Growth Over Time
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Track height, trunk diameter, and canopy spread measurements across semesters.
              </p>
            </div>

            <GrowthChart logs={treeGrowthLogs} species={tree.species} />

            {/* Log Growth Form */}
            <form
              onSubmit={handleGrowthSubmit}
              noValidate
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ruler className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Log New Growth Measurement
                  </h3>
                </div>
                {isDeceased && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Disabled for inactive tree
                  </span>
                )}
              </div>

              {growthError && (
                <div className="flex items-start gap-2 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{growthError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label
                    htmlFor="growth-date"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Date <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="growth-date"
                    type="date"
                    disabled={isDeceased}
                    min={tree.planted_on}
                    max={getTodayISO()}
                    value={growthDate}
                    onChange={(e) => {
                      setGrowthDate(e.target.value);
                      setGrowthError(null);
                    }}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs sm:text-sm font-mono"
                  />
                </div>

                <div>
                  <label
                    htmlFor="growth-height"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Height (cm) <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="growth-height"
                    type="number"
                    step="0.5"
                    min="1"
                    max="5000"
                    disabled={isDeceased}
                    value={heightCm}
                    onChange={(e) => {
                      setHeightCm(e.target.value);
                      setGrowthError(null);
                    }}
                    placeholder="e.g. 248"
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs sm:text-sm font-mono"
                  />
                </div>

                <div>
                  <label
                    htmlFor="growth-trunk"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Trunk Dia. (cm)
                  </label>
                  <input
                    id="growth-trunk"
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="500"
                    disabled={isDeceased}
                    value={trunkCm}
                    onChange={(e) => {
                      setTrunkCm(e.target.value);
                      setGrowthError(null);
                    }}
                    placeholder="e.g. 4.9"
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs sm:text-sm font-mono"
                  />
                </div>

                <div>
                  <label
                    htmlFor="growth-canopy"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Canopy (cm)
                  </label>
                  <input
                    id="growth-canopy"
                    type="number"
                    step="1"
                    min="1"
                    max="3000"
                    disabled={isDeceased}
                    value={canopyCm}
                    onChange={(e) => {
                      setCanopyCm(e.target.value);
                      setGrowthError(null);
                    }}
                    placeholder="e.g. 150"
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs sm:text-sm font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  disabled={isDeceased}
                  value={growthNotes}
                  onChange={(e) => setGrowthNotes(e.target.value)}
                  placeholder="Optional growth note (e.g. Post-monsoon new shoots measured)"
                  aria-label="Growth measurement note"
                  className="flex-1 min-w-[200px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={isDeceased || growthSubmitting}
                  className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] disabled:opacity-50"
                >
                  {growthSubmitting ? 'Logging...' : 'Log Growth'}
                </button>
              </div>
            </form>

            {/* Growth Readings Log Table */}
            {treeGrowthLogs.length > 0 && (
              <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-xl">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-muted)]">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3 text-right">Height</th>
                      <th className="py-2.5 px-3 text-right">Change</th>
                      <th className="py-2.5 px-3 text-right">Trunk</th>
                      <th className="py-2.5 px-3 text-right">Canopy</th>
                      <th className="py-2.5 px-3">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-xs sm:text-sm">
                    {treeGrowthLogs.map((log) => {
                      const delta = deltaById.get(log.id);
                      const recorder = getUserById(log.recorded_by);
                      return (
                        <tr key={log.id} className="hover:bg-[var(--bg-surface-hover)]">
                          <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                            {formatShortDate(log.date)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                            {log.height_cm} cm
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {delta === undefined ? (
                              <span className="text-[var(--text-muted)]">Baseline</span>
                            ) : (
                              <span
                                className={
                                  delta >= 0
                                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                    : 'text-amber-700 dark:text-amber-400'
                                }
                              >
                                {delta >= 0 ? `+${delta}` : delta} cm
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                            {log.trunk_diameter_cm ? `${log.trunk_diameter_cm} cm` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                            {log.canopy_spread_cm ? `${log.canopy_spread_cm} cm` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                            <div>{recorder?.name || 'Staff'}</div>
                            {log.notes && (
                              <div className="text-xs text-[var(--text-muted)] truncate max-w-[180px]">
                                {log.notes}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Photo Gallery + Care & Status Audit Timeline */}
        <div className="lg:col-span-5 space-y-6">
          {/* Chronological Photo Gallery */}
          <section className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Photo Gallery
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Sorted newest first ({treePhotos.length}{' '}
                  {treePhotos.length === 1 ? 'photo' : 'photos'})
                </p>
              </div>
            </div>

            {treePhotos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] p-6 text-center space-y-2">
                <Camera className="h-8 w-8 text-[var(--text-muted)] mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  No field photos uploaded yet
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Use the camera or upload button in Record Care Visit to build a visual growth archive.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {treePhotos.map((photo) => {
                  const uploader = getUserById(photo.uploaded_by);
                  const isBroken = brokenPhotoIds[photo.id];
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setLightboxPhotoId(photo.id)}
                      className="group text-left rounded-xl border border-[var(--border-subtle)] overflow-hidden bg-[var(--bg-surface-subtle)] hover:border-[var(--accent-primary)] transition-colors"
                    >
                      {isBroken ? (
                        <div className="h-36 flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 gap-1">
                          <ImageOff className="h-6 w-6" aria-hidden="true" />
                          <span className="text-xs">Photo unavailable</span>
                        </div>
                      ) : (
                        <img
                          src={photo.storage_path}
                          alt={photo.caption || `Field photo of ${tree.tag}`}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenPhotoIds((prev) => ({
                              ...prev,
                              [photo.id]: true,
                            }))
                          }
                          className="w-full h-36 object-cover group-hover:scale-[1.02] transition-transform"
                        />
                      )}
                      <div className="p-3 space-y-1">
                        <div className="text-xs font-mono text-[var(--text-muted)]">
                          {formatShortDate(photo.date)} · {uploader?.name || 'Staff'}
                        </div>
                        <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)] line-clamp-2">
                          {photo.caption || 'Field check snapshot'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Care Visit & Status Audit Timeline */}
          <section className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Care &amp; Status Audit Timeline
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Chronological history of field care visits, task completions, and status updates.
              </p>
            </div>

            {treeVisits.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)] py-4 text-center">
                No care visits logged yet.
              </p>
            ) : (
              <ol className="space-y-4">
                {treeVisits.map((visit, idx) => {
                  const actor = getUserById(visit.volunteer_id);
                  return (
                    <li
                      key={visit.id}
                      className={`relative pl-5 ${
                        idx < treeVisits.length - 1
                          ? 'pb-4 border-b border-[var(--border-subtle)]'
                          : ''
                      }`}
                    >
                      <span
                        className="absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--accent-primary)]"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {visit.action}
                          {visit.linked_task_id && (
                            <span className="ml-1.5 text-xs font-normal text-[var(--accent-text)]">
                              (From Scheduled Task)
                            </span>
                          )}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                          {formatShortDate(visit.date)}
                        </span>
                      </div>

                      <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {visit.note}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                        <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {actor?.name || 'Staff'} (
                            {actor?.role === 'gardener' ? 'Gardener' : 'Volunteer'}) ·{' '}
                            {formatDateTime(visit.created_at)}
                          </span>
                        </span>
                        {visit.recorded_status && (
                          <SurvivalStatusBadge status={visit.recorded_status} compact />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>

      {/* Modals */}
      {showStatusModal && (
        <StatusUpdateModal
          tree={tree}
          onClose={() => setShowStatusModal(false)}
        />
      )}

      {showScheduleModal && (
        <ScheduleTaskModal
          defaultTreeId={tree.id}
          onClose={() => setShowScheduleModal(false)}
        />
      )}

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxPhotoId(null)}
        >
          <div
            className="bg-[var(--bg-surface)] rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-[var(--border-subtle)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {tree.tag} · {formatShortDate(lightboxPhoto.date)}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Uploaded by {getUserById(lightboxPhoto.uploaded_by)?.name || 'Staff'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhotoId(null)}
                aria-label="Close photo preview"
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={lightboxPhoto.storage_path}
              alt={lightboxPhoto.caption || tree.tag}
              referrerPolicy="no-referrer"
              className="w-full max-h-[70vh] object-contain bg-[var(--bg-surface-subtle)]"
            />
            {lightboxPhoto.caption && (
              <p className="px-5 py-3 text-sm text-[var(--text-secondary)] border-t border-[var(--border-subtle)]">
                {lightboxPhoto.caption}
              </p>
            )}
          </div>
        </div>
      )}
      </div>

      {showQrModal && (
        <TreeQrTagModal
          tree={tree}
          zone={zone}
          onClose={() => setShowQrModal(false)}
        />
      )}
    </>
  );
}
