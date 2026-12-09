import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Download,
  Droplets,
  FileCheck2,
  FileJson,
  Leaf,
  Loader2,
  Printer,
  Ruler,
  ShieldCheck,
  TrendingUp,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { SurvivalStatusBadge } from '../components/StatusBadge';
import {
  BackendVerificationReport,
  useTracker,
} from '../context/TrackerContext';
import { formatShortDate } from '../utils/dateUtils';
import {
  estimateTreeEcoBenefits,
  getDaysSinceLastVisit,
} from '../utils/ecoBenefits';
import {
  buildNaacAuditJson,
  computeNaacAuditSummary,
} from '../utils/naacAudit';

export function ReportsPage() {
  const {
    campusName,
    currentUser,
    trees,
    zones,
    users,
    growthLogs,
    careVisits,
    scheduledTasks,
    verifySavedRecordsInBackend,
    navigate,
    pushToast,
  } = useTracker();

  const [verifyingRecords, setVerifyingRecords] = useState(false);
  const [verificationReport, setVerificationReport] =
    useState<BackendVerificationReport | null>(null);

  const audit = useMemo(
    () =>
      computeNaacAuditSummary({
        campusName,
        trees,
        zones,
        careVisits,
        growthLogs,
        scheduledTasks,
      }),
    [campusName, trees, zones, careVisits, growthLogs, scheduledTasks]
  );

  const metrics = useMemo(() => {
    const active = trees.filter((t) => t.status !== 'Deceased / Removed');

    const gains: Array<{
      treeId: string;
      tag: string;
      species: string;
      zoneName: string;
      firstHeight: number;
      latestHeight: number;
      gainCm: number;
      readings: number;
    }> = [];

    for (const tree of active) {
      const logs = growthLogs
        .filter((g) => g.tree_id === tree.id)
        .sort((a, b) => a.date.localeCompare(b.date));
      if (logs.length > 0) {
        const first = logs[0];
        const latest = logs[logs.length - 1];
        const zone = zones.find((z) => z.id === tree.zone_id);
        gains.push({
          treeId: tree.id,
          tag: tree.tag,
          species: tree.species,
          zoneName: zone?.name || 'Campus',
          firstHeight: first.height_cm,
          latestHeight: latest.height_cm,
          gainCm: Number((latest.height_cm - first.height_cm).toFixed(1)),
          readings: logs.length,
        });
      }
    }

    const avgHeight =
      gains.length > 0
        ? Math.round(
            gains.reduce((acc, item) => acc + item.latestHeight, 0) / gains.length
          )
        : 0;

    const avgGain =
      gains.length > 0
        ? Math.round(
            gains.reduce((acc, item) => acc + item.gainCm, 0) / gains.length
          )
        : 0;

    const speciesMap = new Map<string, number>();
    for (const t of trees) {
      speciesMap.set(t.species, (speciesMap.get(t.species) || 0) + 1);
    }
    const bySpecies = Array.from(speciesMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const teamActivity = users
      .map((u) => {
        const visitsCount = careVisits.filter(
          (v) => v.volunteer_id === u.id
        ).length;
        const growthCount = growthLogs.filter(
          (g) => g.recorded_by === u.id
        ).length;
        return {
          user: u,
          visitsCount,
          growthCount,
          totalActions: visitsCount + growthCount,
        };
      })
      .sort((a, b) => b.totalActions - a.totalActions);

    const awaitingCheckup = active
      .map((t) => {
        const dates = careVisits
          .filter((v) => v.tree_id === t.id)
          .map((v) => v.date);
        const days = getDaysSinceLastVisit(t, dates);
        const zone = zones.find((z) => z.id === t.zone_id);
        return { tree: t, zoneName: zone?.name || 'Campus', days };
      })
      .filter((item) => item.days !== null && item.days >= 14)
      .sort((a, b) => (b.days || 0) - (a.days || 0));

    return {
      avgHeight,
      avgGain,
      gains: gains.sort((a, b) => b.gainCm - a.gainCm),
      bySpecies,
      teamActivity,
      awaitingCheckup,
    };
  }, [trees, zones, users, growthLogs, careVisits]);

  const handleDownloadCsv = () => {
    const headers = [
      'Tag',
      'Species',
      'Botanical Name',
      'Campus Zone',
      'Location',
      'Planted On',
      'Status',
      'Latest Height (cm)',
      'Growth Readings',
      'Est. Annual CO2 (kg/yr)',
    ];

    const rows = trees.map((t) => {
      const zone = zones.find((z) => z.id === t.zone_id)?.name || '';
      const logs = growthLogs
        .filter((g) => g.tree_id === t.id)
        .sort((a, b) => b.date.localeCompare(a.date));
      const latestHeight = logs[0]?.height_cm ?? '';
      const est = estimateTreeEcoBenefits(t, growthLogs);
      return [
        t.tag,
        t.species,
        t.botanical_name,
        zone,
        t.location,
        t.planted_on,
        t.status,
        String(latestHeight),
        String(logs.length),
        String(est.annualCo2Kg),
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gla-campus-tree-register.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadNaacJson = () => {
    const payload = buildNaacAuditJson({
      campusName,
      preparedBy: currentUser,
      trees,
      zones,
      careVisits,
      growthLogs,
      scheduledTasks,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gla-naac-esg-audit-${audit.auditDate}.json`;
    link.click();
    URL.revokeObjectURL(url);
    pushToast({
      type: 'success',
      title: 'NAAC / ESG Audit JSON downloaded',
      detail: `${audit.totalRegistered} tree records packaged for ${audit.auditDate}.`,
    });
  };

  const handlePrintPdfAudit = () => {
    window.print();
  };

  const handleVerifyRecords = async () => {
    setVerifyingRecords(true);
    try {
      const report = await verifySavedRecordsInBackend();
      if (report) {
        setVerificationReport(report);
      }
    } finally {
      setVerifyingRecords(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Interactive Screen Reports View */}
      <div className="space-y-6 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Campus Sustainability &amp; Growth Reports
            </h1>
            <p className="text-sm sm:text-[15px] text-[var(--text-muted)] mt-1">
              Live analytics, NAAC Criterion 7.1 / ESG audit compliance, and estimated ecological impact.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleVerifyRecords}
              disabled={verifyingRecords}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {verifyingRecords ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              )}
              <span>{verifyingRecords ? 'Verifying...' : 'Verify Audit Records'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdfAudit}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Export Audit PDF</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadNaacJson}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              <FileJson className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Download Audit JSON</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export CSV Register</span>
            </button>
          </div>
        </div>

        {verificationReport && (
          <section
            aria-label="Audit record verification summary"
            className={`rounded-2xl border p-4 sm:p-5 shadow-xs ${
              verificationReport.valid
                ? 'border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30'
                : 'border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {verificationReport.valid ? (
                  <CheckCircle2
                    className="h-5 w-5 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertCircle
                    className="h-5 w-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div className="space-y-1">
                  <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    {verificationReport.valid
                      ? 'All Saved Campus Records Verified'
                      : `${verificationReport.issues.length} Record Consistency Issue${verificationReport.issues.length === 1 ? '' : 's'} Found`}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums">
                    Checked {verificationReport.counts.trees} trees,{' '}
                    {verificationReport.counts.careVisits} care visits,{' '}
                    {verificationReport.counts.growthLogs} growth logs,{' '}
                    {verificationReport.counts.photos} photos, and{' '}
                    {verificationReport.counts.scheduledTasks} scheduled tasks.
                  </p>
                  {verificationReport.issues.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs sm:text-sm text-amber-900 dark:text-amber-200 list-disc pl-4">
                      {verificationReport.issues.slice(0, 6).map((issue, idx) => (
                        <li key={`${issue.collection}-${issue.recordId}-${idx}`}>
                          <span className="font-semibold">{issue.collection}:</span>{' '}
                          {issue.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVerificationReport(null)}
                aria-label="Dismiss verification summary"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        {/* Top KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">
                Overall Survival Rate
              </span>
              <Leaf className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <p className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
              {audit.survivalRatePct}%
            </p>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 tabular-nums">
              {audit.healthyRatePct}% of active trees in Healthy state
            </p>
          </div>

          <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">
                Avg. Tree Height
              </span>
              <Ruler className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            </div>
            <p className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {metrics.avgHeight} cm
            </p>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 tabular-nums">
              Across {metrics.gains.length} measured active trees
            </p>
          </div>

          <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">
                Avg. Height Gain
              </span>
              <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <p
              className={`mt-2.5 text-3xl font-bold font-mono tabular-nums ${
                metrics.avgGain >= 0
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {metrics.avgGain >= 0 ? `+${metrics.avgGain}` : metrics.avgGain} cm
            </p>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
              From baseline plantation reading
            </p>
          </div>

          <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs sm:text-sm font-semibold text-[var(--text-muted)]">
                Total Care Visits
              </span>
              <BarChart3 className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            </div>
            <p className="mt-2.5 text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {audit.totalCareVisits}
            </p>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 tabular-nums">
              {audit.completedScheduledTasks} converted from scheduled tasks
            </p>
          </div>
        </div>

        {/* NAAC Criterion 7.1 & ESG Audit Scorecard */}
        <section className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div className="flex items-start gap-2.5">
              <FileCheck2
                className="h-5 w-5 text-[var(--accent-text)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  NAAC Criterion 7.1 &amp; Institutional ESG Audit Scorecard
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                  Accreditation-ready green campus biodiversity, native flora ratio, 14-day care compliance, and cohort survival breakdown.
                </p>
              </div>
            </div>
            <span className="text-xs sm:text-sm font-mono tabular-nums text-[var(--text-muted)]">
              Audit Date: {formatShortDate(audit.auditDate)}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] p-3.5">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Native Species Ratio
              </span>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                {audit.nativeSpeciesRatioPct}%
              </p>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {audit.nativeSpeciesTreeCount} of {audit.activeTrees} active trees
              </span>
            </div>

            <div className="rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] p-3.5">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                14-Day Care Compliance
              </span>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                {audit.careCompliance14dPct}%
              </p>
              <span className="text-xs text-[var(--text-muted)]">
                Visited within last 14 days
              </span>
            </div>

            <div className="rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] p-3.5">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Active Flora Diversity
              </span>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
                {audit.distinctSpeciesCount} Species
              </p>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {audit.totalGrowthMeasurements} growth logs recorded
              </span>
            </div>

            <div className="rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] p-3.5">
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Standing Carbon Stored
              </span>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                {audit.standingCarbonStoredKg} kg
              </p>
              <span className="text-xs text-[var(--text-muted)]">
                Allometric CO₂ equivalent
              </span>
            </div>
          </div>

          {/* Plantation Cohort Survival Table */}
          <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="py-3 px-3.5 font-semibold">Plantation Cohort</th>
                  <th className="py-3 px-3.5 font-semibold text-right">
                    Total Planted
                  </th>
                  <th className="py-3 px-3.5 font-semibold text-right">
                    Currently Active
                  </th>
                  <th className="py-3 px-3.5 font-semibold text-right">Healthy</th>
                  <th className="py-3 px-3.5 font-semibold text-right">
                    Cohort Survival Rate
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {audit.cohorts.map((cohort) => (
                  <tr key={cohort.year} className="hover:bg-[var(--bg-surface-hover)]">
                    <td className="py-3 px-3.5 font-mono font-semibold text-[var(--text-primary)]">
                      {cohort.year} Drive
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {cohort.planted}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-[var(--text-primary)]">
                      {cohort.active}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                      {cohort.healthy}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
                      {cohort.survivalRatePct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Campus Estimated Ecological Impact */}
        <section className="bg-[var(--bg-sidebar)] text-white rounded-2xl p-5 sm:p-6 shadow-xs border border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-bold text-white">
                Campus Ecological Impact (Allometric Estimate)
              </h2>
              <p className="text-xs sm:text-sm text-[var(--sidebar-muted)]">
                Calculated dynamically from active tree species, age, and logged trunk/height growth measurements.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white/8 border border-white/12 p-4">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-300 font-medium">
                <Leaf className="h-4 w-4" aria-hidden="true" />
                <span>Annual CO₂ Sequestered</span>
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums">
                {audit.annualCo2Kg} kg/yr
              </p>
            </div>

            <div className="rounded-xl bg-white/8 border border-white/12 p-4">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-300 font-medium">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
                <span>Standing Carbon Stored</span>
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums">
                {audit.standingCarbonStoredKg} kg CO₂e
              </p>
            </div>

            <div className="rounded-xl bg-white/8 border border-white/12 p-4">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-300 font-medium">
                <Wind className="h-4 w-4" aria-hidden="true" />
                <span>Annual Oxygen Output</span>
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums">
                {audit.annualOxygenKg} kg/yr
              </p>
            </div>

            <div className="rounded-xl bg-white/8 border border-white/12 p-4">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-emerald-300 font-medium">
                <Droplets className="h-4 w-4" aria-hidden="true" />
                <span>Stormwater Intercepted</span>
              </div>
              <p className="mt-2 text-2xl font-bold font-mono tabular-nums">
                {audit.annualStormwaterLiters.toLocaleString()} L/yr
              </p>
            </div>
          </div>
        </section>

        {/* Zone Health Breakdown + Species Mix */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Campus Zone Health Breakdown
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Distribution of survival statuses across GLA University zones.
              </p>
            </div>

            <div className="space-y-4">
              {audit.zoneAudits.map((row) => {
                const total = row.totalTrees || 1;
                return (
                  <div key={row.zoneId} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {row.zoneName}{' '}
                        <span className="font-mono text-[var(--text-muted)]">
                          ({row.zoneCode})
                        </span>
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                        {row.healthyTrees} Healthy · {row.needsAttentionTrees} Attention ·{' '}
                        {row.criticalTrees} Critical · {row.deceasedTrees} Deceased
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden flex border border-[var(--border-subtle)]">
                      {row.healthyTrees > 0 && (
                        <div
                          style={{ width: `${(row.healthyTrees / total) * 100}%` }}
                          className="bg-emerald-600"
                          title={`Healthy: ${row.healthyTrees}`}
                        />
                      )}
                      {row.needsAttentionTrees > 0 && (
                        <div
                          style={{
                            width: `${(row.needsAttentionTrees / total) * 100}%`,
                          }}
                          className="bg-amber-500"
                          title={`Needs Attention: ${row.needsAttentionTrees}`}
                        />
                      )}
                      {row.criticalTrees > 0 && (
                        <div
                          style={{ width: `${(row.criticalTrees / total) * 100}%` }}
                          className="bg-red-600"
                          title={`Critical: ${row.criticalTrees}`}
                        />
                      )}
                      {row.deceasedTrees > 0 && (
                        <div
                          style={{ width: `${(row.deceasedTrees / total) * 100}%` }}
                          className="bg-slate-400"
                          title={`Deceased: ${row.deceasedTrees}`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-5 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Species Diversity
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Registered tree count by native &amp; campus shade species.
              </p>
            </div>

            <div className="space-y-3">
              {metrics.bySpecies.map((sp) => {
                const maxCount = metrics.bySpecies[0]?.count || 1;
                return (
                  <div key={sp.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="font-semibold text-[var(--text-primary)]">{sp.name}</span>
                      <span className="font-mono tabular-nums text-[var(--text-muted)]">
                        {sp.count} {sp.count === 1 ? 'tree' : 'trees'}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--bg-surface-subtle)] overflow-hidden">
                      <div
                        style={{ width: `${(sp.count / maxCount) * 100}%` }}
                        className="h-full bg-[var(--accent-primary)] rounded-full"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Team Contributions + Trees Awaiting Checkup */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-[var(--accent-text)]" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Volunteer &amp; Gardener Contributions
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Care visits and growth readings logged by team members.
                </p>
              </div>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {metrics.teamActivity.map((item) => (
                <div
                  key={item.user.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">
                      {item.user.name}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {item.user.role === 'gardener'
                        ? 'Campus Gardener'
                        : 'Eco-Club Volunteer'}{' '}
                      · {item.user.department}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-semibold text-[var(--accent-text)]">
                      {item.visitsCount} visits
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {item.growthCount} growth logs
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-7 bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Trees Awaiting Field Checkup (14+ Days Since Visit)
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Active trees that have not had a logged care visit in two weeks or more.
                </p>
              </div>
            </div>

            {metrics.awaitingCheckup.length === 0 ? (
              <p className="text-sm text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl px-4 py-3">
                All active campus trees have received a care visit within the last 14 days.
              </p>
            ) : (
              <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-xl">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="py-2.5 px-3.5 font-semibold">Tag</th>
                      <th className="py-2.5 px-3.5 font-semibold">Species &amp; Zone</th>
                      <th className="py-2.5 px-3.5 font-semibold">Status</th>
                      <th className="py-2.5 px-3.5 font-semibold text-right">
                        Days Since Visit
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {metrics.awaitingCheckup.map((item) => (
                      <tr
                        key={item.tree.id}
                        onClick={() =>
                          navigate({ name: 'tree-details', treeId: item.tree.id })
                        }
                        className="cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      >
                        <td className="py-2.5 px-3.5 font-mono font-semibold text-[var(--accent-text)]">
                          {item.tree.tag}
                        </td>
                        <td className="py-2.5 px-3.5 text-[var(--text-primary)]">
                          {item.tree.species} ·{' '}
                          <span className="text-[var(--text-muted)]">{item.zoneName}</span>
                        </td>
                        <td className="py-2.5 px-3.5">
                          <SurvivalStatusBadge status={item.tree.status} compact />
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                          {item.days}d
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Growth Leaderboard Table */}
        <section className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Tree Growth Performance Over Time
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Measured vertical height progress from initial plantation baseline to latest field log.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-muted)]">
                  <th className="py-3.5 px-4">Tag</th>
                  <th className="py-3.5 px-4">Species</th>
                  <th className="py-3.5 px-4">Zone</th>
                  <th className="py-3.5 px-4 text-right">Baseline</th>
                  <th className="py-3.5 px-4 text-right">Latest Height</th>
                  <th className="py-3.5 px-4 text-right">Net Gain</th>
                  <th className="py-3.5 px-4 text-right">Readings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {metrics.gains.map((row) => (
                  <tr
                    key={row.treeId}
                    onClick={() =>
                      navigate({ name: 'tree-details', treeId: row.treeId })
                    }
                    className="cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  >
                    <td className="py-3.5 px-4 font-mono text-xs sm:text-sm font-semibold text-[var(--accent-text)]">
                      {row.tag}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[var(--text-primary)]">
                      {row.species}
                    </td>
                    <td className="py-3.5 px-4 text-xs sm:text-sm text-[var(--text-secondary)]">
                      {row.zoneName}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs sm:text-sm tabular-nums text-[var(--text-muted)]">
                      {row.firstHeight} cm
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs sm:text-sm tabular-nums font-semibold text-[var(--text-primary)]">
                      {row.latestHeight} cm
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-mono text-xs sm:text-sm tabular-nums font-semibold ${
                        row.gainCm >= 0
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {row.gainCm >= 0 ? `+${row.gainCm}` : row.gainCm} cm
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs sm:text-sm tabular-nums text-[var(--text-muted)]">
                      {row.readings}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Institutional NAAC / ESG Print-to-PDF Audit Dossier (Visible Only When Printing) */}
      <article className="hidden print:block bg-white text-[#14281D] space-y-6 p-4">
        <header className="border-b-2 border-[#133524] pb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1B4332]">
              GLA University · Department of Computer Engineering &amp; Applications · Eco-Club
            </p>
            <h1 className="text-2xl font-bold text-[#14281D] mt-1">
              Green Campus Plantation &amp; ESG Audit Dossier
            </h1>
            <p className="text-xs text-[#52665A] mt-0.5">
              {audit.framework} · {audit.campusName}
            </p>
          </div>
          <div className="text-right text-xs font-mono tabular-nums text-[#435349]">
            <div>Date: {formatShortDate(audit.auditDate)}</div>
            <div>Prepared by: {currentUser.name}</div>
          </div>
        </header>

        <section className="grid grid-cols-4 gap-3">
          <div className="border border-[#CFD6CC] rounded-md p-3">
            <div className="text-[11px] text-[#5C6B61]">Active Survival Rate</div>
            <div className="text-lg font-bold font-mono tabular-nums">
              {audit.survivalRatePct}% ({audit.activeTrees}/{audit.totalRegistered})
            </div>
          </div>
          <div className="border border-[#CFD6CC] rounded-md p-3">
            <div className="text-[11px] text-[#5C6B61]">Native Species Ratio</div>
            <div className="text-lg font-bold font-mono tabular-nums">
              {audit.nativeSpeciesRatioPct}% ({audit.distinctSpeciesCount} spp.)
            </div>
          </div>
          <div className="border border-[#CFD6CC] rounded-md p-3">
            <div className="text-[11px] text-[#5C6B61]">14-Day Care Compliance</div>
            <div className="text-lg font-bold font-mono tabular-nums">
              {audit.careCompliance14dPct}%
            </div>
          </div>
          <div className="border border-[#CFD6CC] rounded-md p-3">
            <div className="text-[11px] text-[#5C6B61]">Est. Annual CO₂</div>
            <div className="text-lg font-bold font-mono tabular-nums">
              {audit.annualCo2Kg} kg/yr
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#14281D]">
            1. Campus Zone Compliance &amp; Ecological Summary
          </h2>
          <table className="w-full text-left border-collapse text-xs border border-[#CFD6CC]">
            <thead>
              <tr className="bg-[#F5F4F0] border-b border-[#CFD6CC]">
                <th className="py-2 px-2.5">Zone</th>
                <th className="py-2 px-2.5 text-right">Total</th>
                <th className="py-2 px-2.5 text-right">Healthy</th>
                <th className="py-2 px-2.5 text-right">Attention</th>
                <th className="py-2 px-2.5 text-right">Critical</th>
                <th className="py-2 px-2.5 text-right">14d Care %</th>
                <th className="py-2 px-2.5 text-right">Est. CO₂ (kg/yr)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5DF]">
              {audit.zoneAudits.map((z) => (
                <tr key={z.zoneId}>
                  <td className="py-1.5 px-2.5 font-semibold">
                    {z.zoneName} ({z.zoneCode})
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {z.totalTrees}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {z.healthyTrees}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {z.needsAttentionTrees}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {z.criticalTrees}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {z.careCompliant14dPct}%
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {z.annualCo2Kg}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#14281D]">
            2. Plantation Cohort Survival Breakdown
          </h2>
          <table className="w-full text-left border-collapse text-xs border border-[#CFD6CC]">
            <thead>
              <tr className="bg-[#F5F4F0] border-b border-[#CFD6CC]">
                <th className="py-2 px-2.5">Cohort Year</th>
                <th className="py-2 px-2.5 text-right">Planted</th>
                <th className="py-2 px-2.5 text-right">Active</th>
                <th className="py-2 px-2.5 text-right">Healthy</th>
                <th className="py-2 px-2.5 text-right">Survival Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5DF]">
              {audit.cohorts.map((c) => (
                <tr key={c.year}>
                  <td className="py-1.5 px-2.5 font-mono font-semibold">{c.year}</td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {c.planted}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {c.active}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {c.healthy}
                  </td>
                  <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                    {c.survivalRatePct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <footer className="pt-8 grid grid-cols-2 gap-8 text-xs border-t border-[#CFD6CC]">
          <div>
            <p className="font-semibold">Eco-Club Coordinator / Prepared By</p>
            <p className="text-[#52665A] mt-6 border-t border-[#94A39B] pt-1">
              {currentUser.name} · {currentUser.department}
            </p>
          </div>
          <div>
            <p className="font-semibold">Campus Horticulture / IQAC Verification</p>
            <p className="text-[#52665A] mt-6 border-t border-[#94A39B] pt-1">
              Authorized Signature &amp; Seal · {formatShortDate(audit.auditDate)}
            </p>
          </div>
        </footer>
      </article>
    </div>
  );
}
