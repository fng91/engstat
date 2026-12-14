import { ColumnSummary, Dataset, DropZones } from '../types/eda';

/**
 * Computes the two-sided Student's t critical value t_{alpha/2, df}
 * for confidenceLevel in (0, 1) (e.g. 0.90, 0.95, 0.99).
 * Uses exact integration of the Student's t PDF via Simpson's rule + bisection
 * for small/moderate df and Cornish-Fisher asymptotic expansion for df >= 200.
 */
export function getTCritical(df: number, confidenceLevel = 0.95): number {
  if (df <= 0 || !Number.isFinite(df)) return 1.959964;

  const alpha = Math.min(0.5, Math.max(1e-6, 1 - confidenceLevel));
  const targetTwoSided = 1 - alpha / 2;

  // Standard normal inverse (Acklam rational approximation)
  const zCrit = inverseNormalCdf(targetTwoSided);

  if (df >= 200) {
    // Cornish-Fisher expansion
    const z = zCrit;
    const z3 = z * z * z;
    const z5 = z3 * z * z;
    return z + (z3 + z) / (4 * df) + (5 * z5 + 16 * z3 + 3 * z) / (96 * df * df);
  }

  // Exact numeric CDF via log-gamma + composite Simpson integration on [0, t]
  const logHalf = -0.5 * Math.log(df * Math.PI);
  const logGammaRatio = logGamma((df + 1) / 2) - logGamma(df / 2);
  const coef = Math.exp(logGammaRatio + logHalf);

  const studentCdf = (tVal: number): number => {
    if (tVal === 0) return 0.5;
    const absT = Math.abs(tVal);
    const steps = 64;
    const h = absT / steps;
    const pdf = (u: number) => coef * Math.pow(1 + (u * u) / df, -(df + 1) / 2);
    let sum = pdf(0) + pdf(absT);
    for (let i = 1; i < steps; i++) {
      sum += (i % 2 === 0 ? 2 : 4) * pdf(i * h);
    }
    const integral = (h / 3) * sum;
    return tVal >= 0 ? Math.min(1, 0.5 + integral) : Math.max(0, 0.5 - integral);
  };

  let lo = zCrit * 0.95;
  let hi = df === 1 ? 650 : df === 2 ? 40 : zCrit * 3.5;
  while (studentCdf(hi) < targetTwoSided && hi < 1000) {
    hi *= 2;
  }

  for (let iter = 0; iter < 40; iter++) {
    const mid = 0.5 * (lo + hi);
    if (studentCdf(mid) < targetTwoSided) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm1 = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zm1 + i);
  }
  const t = zm1 + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm1 + 0.5) * Math.log(t) - t + Math.log(x);
}

function inverseNormalCdf(p: number): number {
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.383577518672690e2, -3.066479806614716e1, 2.506628277459239e0,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838e0,
    -2.549732539343734e0, 4.374664141464968e0, 2.938163982698783e0,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996e0,
    3.754408661907416e0,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

export interface DescriptiveStats {
  n: number;
  missing: number;
  mean: number;
  sd: number;
  se: number;
  tCrit: number;
  ciMargin: number;
  ciLower: number;
  ciUpper: number;
  min: number;
  q25: number;
  median: number;
  q75: number;
  iqr: number;
  max: number;
  cvPct: number | null;
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  if (sorted.length === 1) return sorted[0];
  const idx = p * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function computeDescriptiveStats(
  values: number[],
  confidenceLevel = 0.95,
  missing = 0
): DescriptiveStats | null {
  const finite = values.filter((v) => Number.isFinite(v));
  const n = finite.length;
  if (n === 0) return null;

  const sorted = [...finite].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[n - 1];
  const q25 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q75 = quantile(sorted, 0.75);
  const iqr = q75 - q25;

  const mean = finite.reduce((acc, v) => acc + v, 0) / n;
  const variance =
    n > 1 ? finite.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const se = n > 0 ? sd / Math.sqrt(n) : 0;
  const tCrit = n > 1 ? getTCritical(n - 1, confidenceLevel) : 0;
  const ciMargin = n > 1 ? tCrit * se : 0;
  const ciLower = mean - ciMargin;
  const ciUpper = mean + ciMargin;
  const cvPct = Math.abs(mean) > 1e-12 ? (sd / Math.abs(mean)) * 100 : null;

  return {
    n,
    missing,
    mean,
    sd,
    se,
    tCrit,
    ciMargin,
    ciLower,
    ciUpper,
    min,
    q25,
    median,
    q75,
    iqr,
    max,
    cvPct,
  };
}

export interface GroupedSummaryRow {
  groupKey: string;
  xLevel: string;
  colorLevel: string | null;
  facetLabel: string | null;
  stats: DescriptiveStats;
}

export interface GroupedSummaryResult {
  targetColumn: string | null;
  groupByLabel: string;
  confidenceLevel: number;
  isBrushedSubset: boolean;
  overall: DescriptiveStats | null;
  groups: GroupedSummaryRow[];
}

export function computeGroupedSummaryStats(
  dataset: Dataset,
  zones: DropZones,
  selectedIndices: Set<number>,
  confidenceLevel = 0.95
): GroupedSummaryResult {
  const colMap = new Map<string, ColumnSummary>(
    dataset.columns.map((c) => [c.name, c])
  );
  const xCol = zones.x ? colMap.get(zones.x) : undefined;
  const yCol = zones.y ? colMap.get(zones.y) : undefined;
  const colorCol = zones.color ? colMap.get(zones.color) : undefined;

  // Pick primary continuous response variable
  let targetCol: ColumnSummary | undefined;
  if (yCol?.modelingType === 'continuous') {
    targetCol = yCol;
  } else if (xCol?.modelingType === 'continuous') {
    targetCol = xCol;
  } else {
    targetCol = dataset.columns.find((c) => c.modelingType === 'continuous');
  }

  if (!targetCol) {
    return {
      targetColumn: null,
      groupByLabel: 'None',
      confidenceLevel,
      isBrushedSubset: selectedIndices.size > 0,
      overall: null,
      groups: [],
    };
  }

  const isBrushedSubset = selectedIndices.size > 0;
  const activeRows = isBrushedSubset
    ? dataset.rows.filter((_, idx) => selectedIndices.has(idx))
    : dataset.rows;

  const groupXCol =
    xCol && xCol.name !== targetCol.name && xCol.modelingType === 'categorical'
      ? xCol
      : yCol && yCol.name !== targetCol.name && yCol.modelingType === 'categorical'
      ? yCol
      : undefined;

  const groupColorCol =
    colorCol &&
    colorCol.name !== targetCol.name &&
    colorCol.modelingType === 'categorical'
      ? colorCol
      : undefined;

  const facetCols = [zones.facetX, zones.facetY].filter(
    (f): f is string => Boolean(f) && f !== targetCol!.name
  );

  const groupParts: string[] = [];
  if (groupXCol) groupParts.push(groupXCol.name);
  if (groupColorCol && groupColorCol.name !== groupXCol?.name) {
    groupParts.push(groupColorCol.name);
  }
  facetCols.forEach((fc) => {
    if (!groupParts.includes(fc)) groupParts.push(fc);
  });

  const overallVals: number[] = [];
  let overallMissing = 0;

  const buckets = new Map<
    string,
    {
      xLevel: string;
      colorLevel: string | null;
      facetLabel: string | null;
      vals: number[];
      missing: number;
    }
  >();

  for (const row of activeRows) {
    const raw = row[targetCol.name];
    const num =
      raw !== null && raw !== undefined && raw !== '' ? Number(raw) : NaN;
    const isValid = Number.isFinite(num);
    if (isValid) {
      overallVals.push(num);
    } else {
      overallMissing++;
    }

    if (groupParts.length > 0) {
      const xLevel = groupXCol
        ? String(row[groupXCol.name] ?? 'NA')
        : 'All';
      const colorLevel = groupColorCol
        ? String(row[groupColorCol.name] ?? 'NA')
        : null;
      const facetLabel =
        facetCols.length > 0
          ? facetCols.map((fc) => `${fc}=${row[fc] ?? 'NA'}`).join(', ')
          : null;

      const key = `${xLevel}__${colorLevel ?? ''}__${facetLabel ?? ''}`;
      let b = buckets.get(key);
      if (!b) {
        b = { xLevel, colorLevel, facetLabel, vals: [], missing: 0 };
        buckets.set(key, b);
      }
      if (isValid) {
        b.vals.push(num);
      } else {
        b.missing++;
      }
    }
  }

  const overall = computeDescriptiveStats(
    overallVals,
    confidenceLevel,
    overallMissing
  );

  const groups: GroupedSummaryRow[] = [];
  buckets.forEach((b, key) => {
    const stats = computeDescriptiveStats(b.vals, confidenceLevel, b.missing);
    if (stats) {
      groups.push({
        groupKey: key,
        xLevel: b.xLevel,
        colorLevel: b.colorLevel,
        facetLabel: b.facetLabel,
        stats,
      });
    }
  });

  return {
    targetColumn: targetCol.name,
    groupByLabel: groupParts.length > 0 ? groupParts.join(' × ') : 'Overall',
    confidenceLevel,
    isBrushedSubset,
    overall,
    groups,
  };
}
