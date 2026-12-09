import type {
  CareVisit,
  GrowthLog,
  ScheduledTask,
  Tree,
  User,
  Zone,
} from '../types/tracker.ts';
import { getTodayISO } from './dateUtils.ts';
import {
  estimateTreeEcoBenefits,
  getDaysSinceLastVisit,
} from './ecoBenefits.ts';

const NATIVE_SPECIES = new Set([
  'Neem',
  'Peepal',
  'Banyan',
  'Ashoka',
  'Jamun',
  'Amaltas',
  'Arjun',
  'Kadam',
  'Mango',
  'Shisham',
]);

export interface CohortRow {
  year: string;
  planted: number;
  active: number;
  healthy: number;
  survivalRatePct: number;
}

export interface ZoneAuditRow {
  zoneId: string;
  zoneName: string;
  zoneCode: string;
  totalTrees: number;
  activeTrees: number;
  healthyTrees: number;
  needsAttentionTrees: number;
  criticalTrees: number;
  deceasedTrees: number;
  careCompliant14dPct: number;
  annualCo2Kg: number;
}

export interface NaacAuditSummary {
  generatedAt: string;
  auditDate: string;
  campusName: string;
  framework: string;
  totalRegistered: number;
  activeTrees: number;
  healthyTrees: number;
  survivalRatePct: number;
  healthyRatePct: number;
  nativeSpeciesTreeCount: number;
  nativeSpeciesRatioPct: number;
  distinctSpeciesCount: number;
  careCompliance14dPct: number;
  totalCareVisits: number;
  totalGrowthMeasurements: number;
  completedScheduledTasks: number;
  annualCo2Kg: number;
  standingCarbonStoredKg: number;
  annualOxygenKg: number;
  annualStormwaterLiters: number;
  cohorts: CohortRow[];
  zoneAudits: ZoneAuditRow[];
}

export function computeNaacAuditSummary(params: {
  campusName: string;
  trees: Tree[];
  zones: Zone[];
  careVisits: CareVisit[];
  growthLogs: GrowthLog[];
  scheduledTasks: ScheduledTask[];
}): NaacAuditSummary {
  const { campusName, trees, zones, careVisits, growthLogs, scheduledTasks } =
    params;

  const active = trees.filter((t) => t.status !== 'Deceased / Removed');
  const healthy = active.filter((t) => t.status === 'Healthy');

  const survivalRatePct =
    trees.length > 0 ? Math.round((active.length / trees.length) * 100) : 0;
  const healthyRatePct =
    active.length > 0 ? Math.round((healthy.length / active.length) * 100) : 0;

  const nativeCount = active.filter((t) => NATIVE_SPECIES.has(t.species)).length;
  const nativeSpeciesRatioPct =
    active.length > 0 ? Math.round((nativeCount / active.length) * 100) : 0;

  const distinctSpeciesCount = new Set(active.map((t) => t.species)).size;

  const visitsByTree = new Map<string, string[]>();
  for (const v of careVisits) {
    const arr = visitsByTree.get(v.tree_id) || [];
    arr.push(v.date);
    visitsByTree.set(v.tree_id, arr);
  }

  let compliantCount = 0;
  let annualCo2Kg = 0;
  let standingCarbonStoredKg = 0;
  let annualOxygenKg = 0;
  let annualStormwaterLiters = 0;

  for (const t of active) {
    const days = getDaysSinceLastVisit(t, visitsByTree.get(t.id) || []);
    if (days !== null && days < 14) {
      compliantCount += 1;
    }
    const est = estimateTreeEcoBenefits(t, growthLogs);
    annualCo2Kg += est.annualCo2Kg;
    standingCarbonStoredKg += est.totalCarbonStoredKg;
    annualOxygenKg += est.annualOxygenKg;
    annualStormwaterLiters += est.annualStormwaterLiters;
  }

  const careCompliance14dPct =
    active.length > 0 ? Math.round((compliantCount / active.length) * 100) : 0;

  // Plantation Cohorts by Year
  const cohortMap = new Map<
    string,
    { planted: number; active: number; healthy: number }
  >();
  for (const t of trees) {
    const yr = typeof t.planted_on === 'string' && t.planted_on.length >= 4 ? t.planted_on.slice(0, 4) : 'Unknown';
    const curr = cohortMap.get(yr) || { planted: 0, active: 0, healthy: 0 };
    curr.planted += 1;
    if (t.status !== 'Deceased / Removed') curr.active += 1;
    if (t.status === 'Healthy') curr.healthy += 1;
    cohortMap.set(yr, curr);
  }

  const cohorts: CohortRow[] = Array.from(cohortMap.entries())
    .map(([year, stats]) => ({
      year,
      planted: stats.planted,
      active: stats.active,
      healthy: stats.healthy,
      survivalRatePct:
        stats.planted > 0
          ? Math.round((stats.active / stats.planted) * 100)
          : 0,
    }))
    .sort((a, b) => a.year.localeCompare(b.year));

  // Zone Audits
  const zoneAudits: ZoneAuditRow[] = zones.map((zone) => {
    const zTrees = trees.filter((t) => t.zone_id === zone.id);
    const zActive = zTrees.filter((t) => t.status !== 'Deceased / Removed');
    const zHealthy = zTrees.filter((t) => t.status === 'Healthy').length;
    const zAttention = zTrees.filter(
      (t) => t.status === 'Needs Attention'
    ).length;
    const zCritical = zTrees.filter((t) => t.status === 'Critical').length;
    const zDeceased = zTrees.filter(
      (t) => t.status === 'Deceased / Removed'
    ).length;

    let zCompliant = 0;
    let zCo2 = 0;
    for (const t of zActive) {
      const days = getDaysSinceLastVisit(t, visitsByTree.get(t.id) || []);
      if (days !== null && days < 14) zCompliant += 1;
      zCo2 += estimateTreeEcoBenefits(t, growthLogs).annualCo2Kg;
    }

    return {
      zoneId: zone.id,
      zoneName: zone.name,
      zoneCode: zone.code,
      totalTrees: zTrees.length,
      activeTrees: zActive.length,
      healthyTrees: zHealthy,
      needsAttentionTrees: zAttention,
      criticalTrees: zCritical,
      deceasedTrees: zDeceased,
      careCompliant14dPct:
        zActive.length > 0 ? Math.round((zCompliant / zActive.length) * 100) : 0,
      annualCo2Kg: Number(zCo2.toFixed(1)),
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    auditDate: getTodayISO(),
    campusName,
    framework: 'NAAC Criterion 7.1 (Green Campus) & Institutional ESG Biodiversity Audit',
    totalRegistered: trees.length,
    activeTrees: active.length,
    healthyTrees: healthy.length,
    survivalRatePct,
    healthyRatePct,
    nativeSpeciesTreeCount: nativeCount,
    nativeSpeciesRatioPct,
    distinctSpeciesCount,
    careCompliance14dPct,
    totalCareVisits: careVisits.length,
    totalGrowthMeasurements: growthLogs.length,
    completedScheduledTasks: scheduledTasks.filter(
      (t) => t.status === 'completed'
    ).length,
    annualCo2Kg: Number(annualCo2Kg.toFixed(1)),
    standingCarbonStoredKg: Number(standingCarbonStoredKg.toFixed(1)),
    annualOxygenKg: Number(annualOxygenKg.toFixed(1)),
    annualStormwaterLiters,
    cohorts,
    zoneAudits,
  };
}

export function buildNaacAuditJson(params: {
  campusName: string;
  preparedBy: User;
  trees: Tree[];
  zones: Zone[];
  careVisits: CareVisit[];
  growthLogs: GrowthLog[];
  scheduledTasks: ScheduledTask[];
}) {
  const summary = computeNaacAuditSummary(params);
  const treeRecords = params.trees.map((t) => {
    const zone = params.zones.find((z) => z.id === t.zone_id);
    const logs = params.growthLogs
      .filter((g) => g.tree_id === t.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const visits = params.careVisits.filter((v) => v.tree_id === t.id);
    const est = estimateTreeEcoBenefits(t, params.growthLogs);
    return {
      tag: t.tag,
      species: t.species,
      botanicalName: t.botanical_name,
      isNative: NATIVE_SPECIES.has(t.species),
      zone: zone?.name || 'Campus',
      location: t.location,
      plantedOn: t.planted_on,
      status: t.status,
      latestHeightCm: logs[0]?.height_cm ?? null,
      latestTrunkDiameterCm: logs[0]?.trunk_diameter_cm ?? null,
      careVisitCount: visits.length,
      estimatedEcoBenefits: est,
    };
  });

  return {
    schemaVersion: '1.0.0',
    preparedBy: {
      name: params.preparedBy.name,
      role: params.preparedBy.role,
      department: params.preparedBy.department,
    },
    auditSummary: summary,
    trees: treeRecords,
  };
}
