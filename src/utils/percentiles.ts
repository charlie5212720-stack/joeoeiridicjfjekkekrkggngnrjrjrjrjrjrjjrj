import type { Prospect } from '../types';

export type AthleticMetricKey =
  | 'maxVerticalInches'
  | 'standingVerticalInches'
  | 'wingspanInches'
  | 'standingReachInches'
  | 'laneAgilitySeconds'
  | 'threeQuarterSprintSeconds'
  | 'handSizeInches'
  | 'heightInches';

interface MetricSpec {
  lowerIsBetter: boolean;
  /** Authentic NBA Draft Combine / active NBA benchmark distribution */
  nbaMean: number;
  nbaSd: number;
}

export const ATHLETIC_METRIC_SPECS: Record<AthleticMetricKey, MetricSpec> = {
  maxVerticalInches: {
    lowerIsBetter: false,
    nbaMean: 35.8,
    nbaSd: 3.6,
  },
  standingVerticalInches: {
    lowerIsBetter: false,
    nbaMean: 29.8,
    nbaSd: 2.9,
  },
  wingspanInches: {
    lowerIsBetter: false,
    nbaMean: 82.6,
    nbaSd: 3.6,
  },
  standingReachInches: {
    lowerIsBetter: false,
    nbaMean: 105.5,
    nbaSd: 4.5,
  },
  laneAgilitySeconds: {
    lowerIsBetter: true,
    nbaMean: 11.05,
    nbaSd: 0.45,
  },
  threeQuarterSprintSeconds: {
    lowerIsBetter: true,
    nbaMean: 3.21,
    nbaSd: 0.13,
  },
  handSizeInches: {
    lowerIsBetter: false,
    nbaMean: 9.25,
    nbaSd: 0.58,
  },
  heightInches: {
    lowerIsBetter: false,
    nbaMean: 78.2,
    nbaSd: 3.2,
  },
};

/** Fast Abramowitz & Stegun normal CDF approximation */
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

function clampPct(p: number): number {
  return Math.max(1, Math.min(99, Math.round(p)));
}

export function formatOrdinal(n: number): string {
  const v = Math.round(n);
  const mod100 = v % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${v}th`;
  switch (v % 10) {
    case 1:
      return `${v}st`;
    case 2:
      return `${v}nd`;
    case 3:
      return `${v}rd`;
    default:
      return `${v}th`;
  }
}

export function getPercentileTone(pct: number): string {
  if (pct >= 80) return 'text-emerald-700';
  if (pct >= 60) return 'text-blue-700';
  if (pct >= 35) return 'text-slate-600';
  return 'text-amber-700';
}

export function getNbaPercentile(key: AthleticMetricKey, value: number): number {
  const spec = ATHLETIC_METRIC_SPECS[key];
  const z = spec.lowerIsBetter ? (spec.nbaMean - value) / spec.nbaSd : (value - spec.nbaMean) / spec.nbaSd;
  return clampPct(normalCdf(z) * 100);
}

/** Precomputes sorted arrays once per dataset for instant O(log n) CBB empirical percentiles */
export function buildCbbDistributionIndex(
  prospects: Prospect[]
): Record<AthleticMetricKey, number[]> {
  const keys = Object.keys(ATHLETIC_METRIC_SPECS) as AthleticMetricKey[];
  const index = {} as Record<AthleticMetricKey, number[]>;
  for (const key of keys) {
    index[key] = prospects.map((p) => p.metrics[key]).sort((a, b) => a - b);
  }
  return index;
}

export function getCbbPercentileFromIndex(
  index: Record<AthleticMetricKey, number[]>,
  key: AthleticMetricKey,
  value: number
): number {
  const sorted = index[key];
  if (!sorted || sorted.length === 0) return 50;
  const spec = ATHLETIC_METRIC_SPECS[key];

  // Binary search for lower & upper bounds to handle ties fairly (mid-rank percentile)
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  const lessCount = lo;

  let hi2 = sorted.length;
  while (lo < hi2) {
    const mid = (lo + hi2) >> 1;
    if (sorted[mid] <= value) lo = mid + 1;
    else hi2 = mid;
  }
  const equalCount = lo - lessCount;

  const rankFraction = (lessCount + 0.5 * equalCount) / sorted.length;
  const pct = spec.lowerIsBetter ? (1 - rankFraction) * 100 : rankFraction * 100;
  return clampPct(pct);
}
