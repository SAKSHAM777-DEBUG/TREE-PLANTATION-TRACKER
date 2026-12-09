import type { GrowthLog, Tree } from '../types/tracker.ts';
import { isValidCalendarDate } from './dateUtils.ts';

export interface EcoBenefitEstimate {
  annualCo2Kg: number;
  totalCarbonStoredKg: number;
  annualStormwaterLiters: number;
  annualOxygenKg: number;
  basisLabel: string;
}

const SPECIES_GROWTH_FACTORS: Record<
  string,
  { woodDensity: number; canopyCoeff: number }
> = {
  Neem: { woodDensity: 0.69, canopyCoeff: 1.15 },
  Peepal: { woodDensity: 0.54, canopyCoeff: 1.35 },
  Banyan: { woodDensity: 0.56, canopyCoeff: 1.45 },
  Ashoka: { woodDensity: 0.62, canopyCoeff: 0.95 },
  Gulmohar: { woodDensity: 0.58, canopyCoeff: 1.25 },
  Jamun: { woodDensity: 0.67, canopyCoeff: 1.18 },
  Amaltas: { woodDensity: 0.72, canopyCoeff: 1.05 },
  Arjun: { woodDensity: 0.74, canopyCoeff: 1.2 },
};

export function estimateTreeEcoBenefits(
  tree: Tree,
  growthLogs: GrowthLog[]
): EcoBenefitEstimate {
  if (tree.status === 'Deceased / Removed') {
    return {
      annualCo2Kg: 0,
      totalCarbonStoredKg: 0,
      annualStormwaterLiters: 0,
      annualOxygenKg: 0,
      basisLabel: 'Inactive tree (0 ongoing sequestration)',
    };
  }

  const treeLogs = growthLogs
    .filter((g) => g.tree_id === tree.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const latest = treeLogs[0];

  // Calculate age in years (minimum 0.25 yr for saplings)
  let ageYears = 0.5;
  if (isValidCalendarDate(tree.planted_on)) {
    const [y, m, d] = tree.planted_on.split('-').map(Number);
    const planted = new Date(y, m - 1, d);
    const diffDays = Math.max(
      30,
      Math.floor((Date.now() - planted.getTime()) / (1000 * 60 * 60 * 24))
    );
    ageYears = Math.max(0.25, diffDays / 365.25);
  }

  const factor = SPECIES_GROWTH_FACTORS[tree.species] || {
    woodDensity: 0.62,
    canopyCoeff: 1.05,
  };

  // Estimate height (m) and DBH/trunk diameter (cm) from logged measurements or sapling age
  const heightM = latest ? latest.height_cm / 100 : Math.min(3.5, 0.9 + ageYears * 0.65);
  const trunkCm =
    latest?.trunk_diameter_cm || Math.max(1.5, heightM * 1.9);
  const canopyM = latest?.canopy_spread_cm
    ? latest.canopy_spread_cm / 100
    : Math.max(0.45, heightM * 0.55);

  // Simplified young-tree allometric biomass & sequestration model (educational campus estimate)
  const aboveGroundBiomassKg =
    0.055 * factor.woodDensity * Math.pow(trunkCm, 2) * heightM;
  const totalCarbonStoredKg = Number((aboveGroundBiomassKg * 0.5 * 3.67).toFixed(1));

  // Annual CO2 uptake scales with canopy surface, species factor, and health status
  const healthMultiplier =
    tree.status === 'Healthy'
      ? 1.0
      : tree.status === 'Needs Attention'
      ? 0.72
      : 0.45;

  const annualCo2Kg = Number(
    (
      (2.4 + canopyM * 4.2 + trunkCm * 0.85) *
      factor.canopyCoeff *
      healthMultiplier
    ).toFixed(1)
  );

  const annualStormwaterLiters = Math.round(
    (85 + Math.pow(canopyM, 1.4) * 260) * factor.canopyCoeff * healthMultiplier
  );

  const annualOxygenKg = Number((annualCo2Kg * 0.727).toFixed(1));

  return {
    annualCo2Kg,
    totalCarbonStoredKg,
    annualStormwaterLiters,
    annualOxygenKg,
    basisLabel: latest
      ? `Based on ${latest.height_cm} cm height & ${trunkCm.toFixed(1)} cm trunk`
      : `Estimated from ${tree.species} plantation age`,
  };
}

export function getDaysSinceLastVisit(
  tree: Tree,
  visitDates: string[]
): number | null {
  const latestDate =
    visitDates.length > 0
      ? [...visitDates].sort((a, b) => b.localeCompare(a))[0]
      : tree.planted_on;
  if (!isValidCalendarDate(latestDate)) return null;
  const [y, m, d] = latestDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const diff = Math.floor((Date.now() - dt.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}
