import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CalendarClock,
  CheckCircle2,
  Droplets,
  Filter,
  Plus,
  QrCode,
  RotateCcw,
  Ruler,
  Search,
  Trees,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BatchCareModal } from '../components/BatchCareModal';
import { BatchQrPrintModal } from '../components/BatchQrPrintModal';
import { CampusMap } from '../components/CampusMap';
import { SurvivalStatusBadge } from '../components/StatusBadge';
import { useTracker } from '../context/TrackerContext';
import { SurvivalStatus, TreesFilterPreset } from '../types/tracker';
import {
  calculateTreeAge,
  formatShortDate,
  getTodayISO,
  isTaskDueThisWeek,
} from '../utils/dateUtils';
import { getDaysSinceLastVisit } from '../utils/ecoBenefits';

type ActivityFilter = 'active' | 'all' | 'inactive';

export function TreesPage({ preset }: { preset?: TreesFilterPreset }) {
  const { trees, zones, careVisits, growthLogs, scheduledTasks, navigate } =
    useTracker();

  const [searchQuery, setSearchQuery] = useState('');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('active');
  const [statusFilter, setStatusFilter] = useState<'all' | SurvivalStatus>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [speciesFilter, setSpeciesFilter] = useState<string>('all');
  const [onlyNeedsCheckup, setOnlyNeedsCheckup] = useState(false);

  useEffect(() => {
    if (!preset) return;
    setSearchQuery(preset.searchQuery ?? '');
    setActivityFilter(preset.activityFilter ?? 'active');
    setStatusFilter(preset.statusFilter ?? 'all');
    setZoneFilter(preset.zoneFilter ?? 'all');
    setSpeciesFilter(preset.speciesFilter ?? 'all');
    setOnlyNeedsCheckup(Boolean(preset.onlyNeedsCheckup));
  }, [preset]);

  const [highlightedTreeId, setHighlightedTreeId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [showBatchQrModal, setShowBatchQrModal] = useState(false);

  const todayISO = getTodayISO();

  const speciesOptions = useMemo(() => {
    const set = new Set(trees.map((t) => t.species));
    return Array.from(set).sort();
  }, [trees]);

  const visitDatesByTree = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const v of careVisits) {
      const list = map.get(v.tree_id) || [];
      list.push(v.date);
      map.set(v.tree_id, list);
    }
    return map;
  }, [careVisits]);

  const daysSinceVisitByTree = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const t of trees) {
      map.set(t.id, getDaysSinceLastVisit(t, visitDatesByTree.get(t.id) || []));
    }
    return map;
  }, [trees, visitDatesByTree]);

  // Dashboard Summary Metrics
  const summary = useMemo(() => {
    const activeTrees = trees.filter((t) => t.status !== 'Deceased / Removed');
    const healthyCount = activeTrees.filter((t) => t.status === 'Healthy').length;
    const attentionCount = activeTrees.filter(
      (t) => t.status === 'Needs Attention' || t.status === 'Critical'
    ).length;
    const criticalCount = activeTrees.filter((t) => t.status === 'Critical').length;

    const activeTreeIds = new Set(activeTrees.map((t) => t.id));
    const dueThisWeekTrees = new Set(
      scheduledTasks
        .filter((task) => activeTreeIds.has(task.tree_id) && isTaskDueThisWeek(task, todayISO))
        .map((task) => task.tree_id)
    );

    const overdueCareCount = activeTrees.filter((t) => {
      const days = daysSinceVisitByTree.get(t.id);
      return days !== null && days !== undefined && days >= 14;
    }).length;

    return {
      totalRegistered: trees.length,
      activeCount: activeTrees.length,
      healthyCount,
      healthyPct:
        activeTrees.length > 0
          ? Math.round((healthyCount / activeTrees.length) * 100)
          : 0,
      attentionCount,
      criticalCount,
      dueThisWeekCount: dueThisWeekTrees.size,
      overdueCareCount,
    };
  }, [trees, scheduledTasks, todayISO, daysSinceVisitByTree]);

  // Filtered Trees (synchronized between Map & List)
  const filteredTrees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return trees.filter((tree) => {
      const isDeceased = tree.status === 'Deceased / Removed';

      if (activityFilter === 'active' && isDeceased) return false;
      if (activityFilter === 'inactive' && !isDeceased) return false;

      if (statusFilter !== 'all' && tree.status !== statusFilter) return false;
      if (zoneFilter !== 'all' && tree.zone_id !== zoneFilter) return false;
      if (speciesFilter !== 'all' && tree.species !== speciesFilter) return false;

      if (onlyNeedsCheckup) {
        if (isDeceased) return false;
        const days = daysSinceVisitByTree.get(tree.id);
        if (days === null || days === undefined || days < 14) return false;
      }

      if (q) {
        const zoneName = zones.find((z) => z.id === tree.zone_id)?.name || '';
        const haystack = `${tree.tag} ${tree.species} ${tree.botanical_name} ${tree.location} ${zoneName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    trees,
    zones,
    searchQuery,
    activityFilter,
    statusFilter,
    zoneFilter,
    speciesFilter,
    onlyNeedsCheckup,
    daysSinceVisitByTree,
  ]);

  const latestHeightByTree = useMemo(() => {
    const map = new Map<string, number>();
    const sorted = [...growthLogs].sort((a, b) => b.date.localeCompare(a.date));
    for (const log of sorted) {
      if (!map.has(log.tree_id)) {
        map.set(log.tree_id, log.height_cm);
      }
    }
    return map;
  }, [growthLogs]);

  const resetFilters = () => {
    setSearchQuery('');
    setActivityFilter('active');
    setStatusFilter('all');
    setZoneFilter('all');
    setSpeciesFilter('all');
    setOnlyNeedsCheckup(false);
  };

  const hasCustomFilter =
    searchQuery.trim() !== '' ||
    activityFilter !== 'active' ||
    statusFilter !== 'all' ||
    zoneFilter !== 'all' ||
    speciesFilter !== 'all' ||
    onlyNeedsCheckup;

  const activeFilteredTrees = filteredTrees.filter(
    (t) => t.status !== 'Deceased / Removed'
  );
  const selectedActiveTrees = trees.filter(
    (t) => selectedIds.includes(t.id) && t.status !== 'Deceased / Removed'
  );

  const toggleSelectTree = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllActive = () => {
    const activeIds = activeFilteredTrees.map((t) => t.id);
    const allSelected =
      activeIds.length > 0 && activeIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !activeIds.includes(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...activeIds])));
    }
  };

  return (
    <>
      <div className={showBatchQrModal ? 'space-y-6 print:hidden' : 'space-y-6'}>
      {/* Page Title & Primary CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Tree Map &amp; Campus Register
          </h1>
          <p className="text-sm sm:text-[15px] text-[var(--text-muted)] mt-1">
            Track sapling survival, zone distribution, and field care across GLA University.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowBatchQrModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <QrCode className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <span>
              {selectedActiveTrees.length > 0
                ? `Print QR Tags (${selectedActiveTrees.length})`
                : 'Print QR Tags'}
            </span>
          </button>
          {selectedActiveTrees.length > 0 && (
            <button
              type="button"
              onClick={() => setShowBatchModal(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 px-4 py-2.5 text-sm font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors whitespace-nowrap shrink-0"
            >
              <Droplets className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span>Quick Field Round ({selectedActiveTrees.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate({ name: 'add-tree' })}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Register New Tree</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">
              Registered Trees
            </span>
            <Trees className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {summary.totalRegistered}
            </span>
            <span className="text-xs sm:text-sm text-[var(--text-muted)]">
              {summary.activeCount} active
            </span>
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">
              Healthy Trees
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
              {summary.healthyCount}
            </span>
            <span className="text-xs sm:text-sm text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
              {summary.healthyPct}% of active
            </span>
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">
              Needing Attention
            </span>
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
              {summary.attentionCount}
            </span>
            <span className="text-xs sm:text-sm text-[var(--text-muted)] tabular-nums">
              {summary.criticalCount} critical
            </span>
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">
              Care Due This Week
            </span>
            <CalendarClock className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {summary.dueThisWeekCount}
            </span>
            <button
              type="button"
              onClick={() => navigate({ name: 'schedule' })}
              className="text-xs sm:text-sm font-semibold text-[var(--accent-text)] hover:underline"
            >
              View schedule →
            </button>
          </div>
        </div>
      </div>

      {/* Synchronized Interactive Campus Map */}
      <CampusMap
        zones={zones}
        trees={filteredTrees}
        selectedZoneId={zoneFilter}
        onSelectZone={setZoneFilter}
        highlightedTreeId={highlightedTreeId}
        onHighlightTree={setHighlightedTreeId}
        onOpenTree={(id) => navigate({ name: 'tree-details', treeId: id })}
      />

      {/* Search, Filters & Synchronized Tree Register List */}
      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs overflow-hidden">
        {/* Filter Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <label htmlFor="tree-search" className="sr-only">
                  Search trees by tag, species, location, or pasted QR URL
                </label>
                <input
                  id="tree-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const qrMatch = raw.match(/#?\/trees\/([^/?#\s]+)/i);
                    setSearchQuery(qrMatch ? decodeURIComponent(qrMatch[1]) : raw);
                  }}
                  placeholder="Search or paste QR tag URL (e.g. GLA-NEEM-042)..."
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] pl-10 pr-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--bg-surface)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              {(() => {
                const q = searchQuery.trim().toUpperCase();
                const exactTree = q
                  ? trees.find(
                      (t) =>
                        t.tag.toUpperCase() === q || t.id.toUpperCase() === q
                    )
                  : undefined;
                if (!exactTree) return null;
                return (
                  <button
                    type="button"
                    onClick={() =>
                      navigate({ name: 'tree-details', treeId: exactTree.id })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] whitespace-nowrap shrink-0"
                  >
                    <span>Open {exactTree.tag}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                );
              })()}
            </div>

            {/* Active vs. Inactive Segmented Control */}
            <div
              className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]"
              role="group"
              aria-label="Filter active or inactive trees"
            >
              {(
                [
                  { id: 'active', label: 'Active Only' },
                  { id: 'all', label: 'All Trees' },
                  { id: 'inactive', label: 'Deceased / Inactive' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActivityFilter(tab.id);
                    if (tab.id === 'active' && statusFilter === 'Deceased / Removed') {
                      setStatusFilter('all');
                    }
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                    activityFilter === tab.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--text-muted)]">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Filters:</span>
            </div>

            <div>
              <label htmlFor="filter-status" className="sr-only">
                Filter by survival status
              </label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => {
                  const val = e.target.value as 'all' | SurvivalStatus;
                  setStatusFilter(val);
                  if (val === 'Deceased / Removed' && activityFilter === 'active') {
                    setActivityFilter('all');
                  }
                }}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="Healthy">Healthy</option>
                <option value="Needs Attention">Needs Attention</option>
                <option value="Critical">Critical</option>
                <option value="Deceased / Removed">Deceased / Removed</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-zone" className="sr-only">
                Filter by campus zone
              </label>
              <select
                id="filter-zone"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="all">All Campus Zones</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-species" className="sr-only">
                Filter by species
              </label>
              <select
                id="filter-species"
                value={speciesFilter}
                onChange={(e) => setSpeciesFilter(e.target.value)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs sm:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="all">All Species</option>
                {speciesOptions.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setOnlyNeedsCheckup((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                onlyNeedsCheckup
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
              }`}
            >
              <span>No Visit 14d+ ({summary.overdueCareCount})</span>
            </button>

            {hasCustomFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs sm:text-sm font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-surface-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset filters</span>
              </button>
            )}

            <span className="ml-auto text-xs sm:text-sm text-[var(--text-muted)] tabular-nums">
              Showing {filteredTrees.length} of {trees.length} trees
            </span>
          </div>
        </div>

        {/* Tree Register Table / Empty State */}
        {filteredTrees.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Trees className="h-10 w-10 text-[var(--text-muted)] mx-auto" aria-hidden="true" />
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                No trees match your current filters
              </h3>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Try clearing your search query or resetting zone and status filters.
              </p>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset filters</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-muted)]">
                  <th className="py-3.5 pl-4 pr-2 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all active trees for field round"
                      checked={
                        activeFilteredTrees.length > 0 &&
                        activeFilteredTrees.every((t) => selectedIds.includes(t.id))
                      }
                      onChange={toggleSelectAllActive}
                      className="rounded border-[var(--border-strong)] text-[var(--accent-primary)] focus:ring-[var(--focus-ring)]"
                    />
                  </th>
                  <th className="py-3.5 px-3">Physical Tag</th>
                  <th className="py-3.5 px-3">Species</th>
                  <th className="py-3.5 px-3">Campus Zone &amp; Spot</th>
                  <th className="py-3.5 px-3">Planted / Age</th>
                  <th className="py-3.5 px-3 text-right">Height</th>
                  <th className="py-3.5 px-3 text-right">Last Visit</th>
                  <th className="py-3.5 px-3">Survival Status</th>
                  <th className="py-3.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                {filteredTrees.map((tree) => {
                  const zone = zones.find((z) => z.id === tree.zone_id);
                  const isDeceased = tree.status === 'Deceased / Removed';
                  const latestHeight = latestHeightByTree.get(tree.id);
                  const daysSince = daysSinceVisitByTree.get(tree.id);
                  const isSelected = selectedIds.includes(tree.id);

                  return (
                    <tr
                      key={tree.id}
                      onMouseEnter={() => setHighlightedTreeId(tree.id)}
                      onMouseLeave={() => setHighlightedTreeId(null)}
                      onClick={() => navigate({ name: 'tree-details', treeId: tree.id })}
                      className={`cursor-pointer transition-colors ${
                        isDeceased
                          ? 'bg-slate-100/70 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                          : isSelected
                          ? 'bg-[var(--accent-soft)]'
                          : 'hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      <td
                        className="py-3.5 pl-4 pr-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          disabled={isDeceased}
                          checked={isSelected}
                          onChange={() => toggleSelectTree(tree.id)}
                          aria-label={`Select ${tree.tag} for batch field round`}
                          className="rounded border-[var(--border-strong)] text-[var(--accent-primary)] focus:ring-[var(--focus-ring)] disabled:opacity-40"
                        />
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-xs sm:text-sm font-semibold ${
                              isDeceased
                                ? 'text-slate-500 dark:text-slate-400 line-through'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {tree.tag}
                          </span>
                          {isDeceased && (
                            <span className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                              <Ban className="h-3 w-3" aria-hidden="true" />
                              INACTIVE / DECEASED
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {tree.species}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] italic">
                          {tree.botanical_name}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-medium text-[var(--text-secondary)]">
                          {zone?.name || 'Campus'}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] truncate max-w-[220px]">
                          {tree.location}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="text-xs sm:text-sm font-mono tabular-nums text-[var(--text-primary)]">
                          {formatShortDate(tree.planted_on)}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {calculateTreeAge(tree.planted_on)}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {latestHeight ? (
                          <span className="inline-flex items-center gap-1 font-mono text-xs sm:text-sm font-medium tabular-nums text-[var(--text-secondary)]">
                            <Ruler className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                            {latestHeight} cm
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {isDeceased ? (
                          <span className="text-xs text-[var(--text-muted)]">—</span>
                        ) : daysSince !== null && daysSince !== undefined ? (
                          <span
                            className={`text-xs sm:text-sm font-mono tabular-nums ${
                              daysSince >= 14
                                ? 'font-semibold text-amber-700 dark:text-amber-300'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {daysSince === 0 ? 'Today' : `${daysSince}d ago`}
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <SurvivalStatusBadge status={tree.status} compact />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate({ name: 'tree-details', treeId: tree.id });
                          }}
                          className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[var(--accent-text)] hover:underline"
                        >
                          <span>Open</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showBatchModal && (
        <BatchCareModal
          selectedTrees={selectedActiveTrees}
          onClose={() => setShowBatchModal(false)}
          onSuccess={() => setSelectedIds([])}
        />
      )}
      </div>

      {showBatchQrModal && (
        <BatchQrPrintModal
          trees={trees}
          zones={zones}
          initialSelectedIds={
            selectedActiveTrees.length > 0
              ? selectedActiveTrees.map((t) => t.id)
              : activeFilteredTrees.map((t) => t.id)
          }
          onClose={() => setShowBatchQrModal(false)}
        />
      )}
    </>
  );
}
