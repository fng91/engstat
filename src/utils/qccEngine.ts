import type { Data, Layout } from 'plotly.js';
import { ControlChartType, Dataset, SpcConfig, UiTheme } from '../types/eda';
import { applyThemeToLayout, getThemePlotTokens } from './plotlyTheme';

const D2_TABLE: Record<number, number> = {
  2: 1.128,
  3: 1.693,
  4: 2.059,
  5: 2.326,
  6: 2.534,
  7: 2.704,
  8: 2.847,
  9: 2.97,
  10: 3.078,
  11: 3.173,
  12: 3.258,
  13: 3.336,
  14: 3.407,
  15: 3.472,
  20: 3.735,
  25: 3.931,
};

const D3_TABLE: Record<number, number> = {
  2: 0.853,
  3: 0.888,
  4: 0.88,
  5: 0.864,
  6: 0.848,
  7: 0.833,
  8: 0.82,
  9: 0.808,
  10: 0.797,
  11: 0.787,
  12: 0.778,
  13: 0.77,
  14: 0.763,
  15: 0.756,
  20: 0.729,
  25: 0.708,
};

const C4_TABLE: Record<number, number> = {
  2: 0.7979,
  3: 0.8862,
  4: 0.9213,
  5: 0.94,
  6: 0.9515,
  7: 0.9594,
  8: 0.965,
  9: 0.9693,
  10: 0.9727,
  11: 0.9754,
  12: 0.9776,
  13: 0.9794,
  14: 0.981,
  15: 0.9823,
};

function getD2(n: number): number {
  if (n <= 1) return 1.128;
  if (D2_TABLE[n]) return D2_TABLE[n];
  return 2 * Math.sqrt(Math.log(n)) + 0.577;
}

function getD3(n: number): number {
  if (n <= 1) return 0.853;
  if (D3_TABLE[n]) return D3_TABLE[n];
  return Math.max(0.55, 1.0 - 0.12 * Math.log(n));
}

function getC4(n: number): number {
  if (n <= 1) return 1;
  if (C4_TABLE[n]) return C4_TABLE[n];
  return (4 * (n - 1)) / (4 * n - 3);
}

// Standard normal CDF using Abramowitz & Stegun 7.1.26
function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t) *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

export interface CapabilityMetrics {
  lsl: number | null;
  target: number | null;
  usl: number | null;
  mean: number;
  sdWithin: number;
  sdOverall: number;
  cp: number | null;
  cpl: number | null;
  cpu: number | null;
  cpk: number | null;
  cpm: number | null;
  pp: number | null;
  ppk: number | null;
  expBelowLslPct: number | null;
  expAboveUslPct: number | null;
  expTotalOosPct: number | null;
  obsBelowLslPct: number | null;
  obsAboveUslPct: number | null;
  expectedPpm: number | null;
  nObs: number;
}

export interface QccAnalysisResult {
  valid: boolean;
  error?: string;
  subgroupLabels: string[];
  statistics: number[];
  secondaryStatistics?: number[]; // CUSUM C- values
  center: number;
  ucl: number[];
  lcl: number[];
  phase1Count: number;
  totalGroups: number;
  beyondLimitsIndices: number[];
  violatingRunsIndices: number[];
  sdWithin: number;
  avgSubgroupSize: number;
  controlFigure: {
    data: Data[];
    layout: Partial<Layout>;
  };
  capability: CapabilityMetrics | null;
  capabilityFigure: {
    data: Data[];
    layout: Partial<Layout>;
  } | null;
}

interface SubgroupBucket {
  label: string;
  values: number[];
  sizeVal: number | null;
}

export function computeQccAnalysis(
  dataset: Dataset,
  config: SpcConfig,
  uiTheme: UiTheme = 'light'
): QccAnalysisResult {
  const tokens = getThemePlotTokens(uiTheme);
  const emptyResult = (error: string): QccAnalysisResult => ({
    valid: false,
    error,
    subgroupLabels: [],
    statistics: [],
    center: 0,
    ucl: [],
    lcl: [],
    phase1Count: 0,
    totalGroups: 0,
    beyondLimitsIndices: [],
    violatingRunsIndices: [],
    sdWithin: 0,
    avgSubgroupSize: 1,
    controlFigure: {
      data: [],
      layout: {
        paper_bgcolor: '#FFFFFF',
        plot_bgcolor: '#FFFFFF',
      },
    },
    capability: null,
    capabilityFigure: null,
  });

  if (!config.measurementCol) {
    return emptyResult('Select or drag a numeric measurement variable into Measurement (Y).');
  }

  const mCol = dataset.columns.find((c) => c.name === config.measurementCol);
  if (!mCol || mCol.modelingType !== 'continuous') {
    return emptyResult(`"${config.measurementCol}" must be a continuous numeric column.`);
  }

  // Group into subgroups (qccGroups equivalent)
  const buckets = new Map<string, SubgroupBucket>();
  const allRawValues: number[] = [];
  const phase1RawValues: number[] = [];

  dataset.rows.forEach((row, idx) => {
    const rawVal = row[config.measurementCol!];
    const numVal = typeof rawVal === 'number' ? rawVal : Number(rawVal);
    if (rawVal === null || rawVal === undefined || !Number.isFinite(numVal)) {
      return;
    }

    const groupKey = config.subgroupCol
      ? String(row[config.subgroupCol] ?? idx + 1)
      : String(idx + 1);

    const rawSize = config.sizeCol ? Number(row[config.sizeCol]) : null;
    const sizeVal =
      rawSize !== null && Number.isFinite(rawSize) && rawSize > 0 ? rawSize : null;

    allRawValues.push(numVal);

    const existing = buckets.get(groupKey);
    if (existing) {
      existing.values.push(numVal);
      if (sizeVal !== null) existing.sizeVal = sizeVal;
    } else {
      buckets.set(groupKey, {
        label: groupKey,
        values: [numVal],
        sizeVal,
      });
    }
  });

  const subgroups = Array.from(buckets.values());
  if (subgroups.length < 2) {
    return emptyResult('Need at least 2 subgroups or observations to compute control limits.');
  }

  const totalGroups = subgroups.length;
  const phase1Count = Math.max(
    2,
    Math.min(totalGroups, config.phase1End > 0 ? config.phase1End : totalGroups)
  );
  const phase1Groups = subgroups.slice(0, phase1Count);

  phase1Groups.forEach((g) => {
    g.values.forEach((v) => phase1RawValues.push(v));
  });

  const subgroupLabels = subgroups.map((g) => g.label);
  const kSigma = config.nsigmas;
  const chartType = config.chartType;

  let statistics: number[] = [];
  let secondaryStatistics: number[] | undefined;
  let center = 0;
  let ucl: number[] = [];
  let lcl: number[] = [];
  let sdWithin = 0;
  let avgSubgroupSize =
    phase1Groups.reduce((acc, g) => acc + g.values.length, 0) / phase1Groups.length;

  const isAttributeChart =
    chartType === 'p' || chartType === 'np' || chartType === 'c' || chartType === 'u';

  if (chartType === 'xbar' || chartType === 'R' || chartType === 'S') {
    const p1Means = phase1Groups.map(
      (g) => g.values.reduce((a, b) => a + b, 0) / g.values.length
    );
    const p1Ranges = phase1Groups.map(
      (g) => Math.max(...g.values) - Math.min(...g.values)
    );
    const p1Sds = phase1Groups.map((g) => {
      if (g.values.length < 2) return 0;
      const m = g.values.reduce((a, b) => a + b, 0) / g.values.length;
      return Math.sqrt(
        g.values.reduce((a, b) => a + (b - m) ** 2, 0) / (g.values.length - 1)
      );
    });

    const nAvg = Math.max(2, Math.round(avgSubgroupSize));
    const d2 = getD2(nAvg);
    const d3 = getD3(nAvg);
    const c4 = getC4(nAvg);

    const rBar = p1Ranges.reduce((a, b) => a + b, 0) / p1Ranges.length;
    const sBar = p1Sds.reduce((a, b) => a + b, 0) / p1Sds.length;
    const xBarBar = p1Means.reduce((a, b) => a + b, 0) / p1Means.length;

    sdWithin = chartType === 'S' ? sBar / c4 : rBar / d2;
    if (sdWithin === 0 && allRawValues.length > 1) {
      const mAll = allRawValues.reduce((a, b) => a + b, 0) / allRawValues.length;
      sdWithin = Math.sqrt(
        allRawValues.reduce((a, b) => a + (b - mAll) ** 2, 0) / (allRawValues.length - 1)
      );
    }

    if (chartType === 'xbar') {
      statistics = subgroups.map(
        (g) => g.values.reduce((a, b) => a + b, 0) / g.values.length
      );
      center = xBarBar;
      ucl = subgroups.map((g) => center + kSigma * (sdWithin / Math.sqrt(g.values.length)));
      lcl = subgroups.map((g) => center - kSigma * (sdWithin / Math.sqrt(g.values.length)));
    } else if (chartType === 'R') {
      statistics = subgroups.map((g) => Math.max(...g.values) - Math.min(...g.values));
      center = rBar;
      ucl = subgroups.map((g) => {
        const n = Math.max(2, g.values.length);
        return center + kSigma * getD3(n) * sdWithin;
      });
      lcl = subgroups.map((g) => {
        const n = Math.max(2, g.values.length);
        return Math.max(0, center - kSigma * getD3(n) * sdWithin);
      });
    } else {
      statistics = subgroups.map((g) => {
        if (g.values.length < 2) return 0;
        const m = g.values.reduce((a, b) => a + b, 0) / g.values.length;
        return Math.sqrt(
          g.values.reduce((a, b) => a + (b - m) ** 2, 0) / (g.values.length - 1)
        );
      });
      center = sBar;
      ucl = subgroups.map((g) => {
        const n = Math.max(2, g.values.length);
        const c4n = getC4(n);
        const se = sdWithin * Math.sqrt(Math.max(0, 1 - c4n * c4n));
        return center + kSigma * se;
      });
      lcl = subgroups.map((g) => {
        const n = Math.max(2, g.values.length);
        const c4n = getC4(n);
        const se = sdWithin * Math.sqrt(Math.max(0, 1 - c4n * c4n));
        return Math.max(0, center - kSigma * se);
      });
    }
    void d3;
  } else if (chartType === 'xbar.one') {
    // Individuals chart using moving range of length 2
    statistics = subgroups.map(
      (g) => g.values.reduce((a, b) => a + b, 0) / g.values.length
    );
    const p1 = statistics.slice(0, phase1Count);
    center = p1.reduce((a, b) => a + b, 0) / p1.length;
    const movingRanges: number[] = [];
    for (let i = 1; i < p1.length; i++) {
      movingRanges.push(Math.abs(p1[i] - p1[i - 1]));
    }
    const mrBar =
      movingRanges.length > 0
        ? movingRanges.reduce((a, b) => a + b, 0) / movingRanges.length
        : 0;
    sdWithin = mrBar / getD2(2);
    ucl = subgroups.map(() => center + kSigma * sdWithin);
    lcl = subgroups.map(() => center - kSigma * sdWithin);
  } else if (chartType === 'ewma') {
    const rawMeans = subgroups.map(
      (g) => g.values.reduce((a, b) => a + b, 0) / g.values.length
    );
    const p1Means = rawMeans.slice(0, phase1Count);
    center = p1Means.reduce((a, b) => a + b, 0) / p1Means.length;

    const p1Ranges = phase1Groups.map((g) =>
      g.values.length > 1 ? Math.max(...g.values) - Math.min(...g.values) : 0
    );
    const hasSubgroups = avgSubgroupSize > 1.2;
    if (hasSubgroups) {
      const rBar = p1Ranges.reduce((a, b) => a + b, 0) / p1Ranges.length;
      sdWithin = rBar / getD2(Math.max(2, Math.round(avgSubgroupSize)));
    } else {
      const mrs: number[] = [];
      for (let i = 1; i < p1Means.length; i++) mrs.push(Math.abs(p1Means[i] - p1Means[i - 1]));
      sdWithin =
        (mrs.length > 0 ? mrs.reduce((a, b) => a + b, 0) / mrs.length : 0) / getD2(2);
    }

    const lambda = Math.min(0.95, Math.max(0.05, config.ewmaLambda));
    const seMean = sdWithin / Math.sqrt(Math.max(1, avgSubgroupSize));
    let zPrev = center;
    statistics = [];
    ucl = [];
    lcl = [];

    for (let i = 0; i < rawMeans.length; i++) {
      const z = lambda * rawMeans[i] + (1 - lambda) * zPrev;
      zPrev = z;
      statistics.push(z);
      const factor = Math.sqrt(
        (lambda / (2 - lambda)) * (1 - Math.pow(1 - lambda, 2 * (i + 1)))
      );
      ucl.push(center + kSigma * seMean * factor);
      lcl.push(center - kSigma * seMean * factor);
    }
  } else if (chartType === 'cusum') {
    const rawMeans = subgroups.map(
      (g) => g.values.reduce((a, b) => a + b, 0) / g.values.length
    );
    const p1Means = rawMeans.slice(0, phase1Count);
    center = p1Means.reduce((a, b) => a + b, 0) / p1Means.length;

    const hasSubgroups = avgSubgroupSize > 1.2;
    if (hasSubgroups) {
      const p1Ranges = phase1Groups.map((g) => Math.max(...g.values) - Math.min(...g.values));
      const rBar = p1Ranges.reduce((a, b) => a + b, 0) / p1Ranges.length;
      sdWithin = rBar / getD2(Math.max(2, Math.round(avgSubgroupSize)));
    } else {
      const mrs: number[] = [];
      for (let i = 1; i < p1Means.length; i++) mrs.push(Math.abs(p1Means[i] - p1Means[i - 1]));
      sdWithin =
        (mrs.length > 0 ? mrs.reduce((a, b) => a + b, 0) / mrs.length : 0) / getD2(2);
    }

    const seMean = Math.max(1e-9, sdWithin / Math.sqrt(Math.max(1, avgSubgroupSize)));
    const kShift = config.cusumSeShift / 2;
    const H = config.cusumDecisionInterval;

    let cPlus = 0;
    let cMinus = 0;
    statistics = [];
    secondaryStatistics = [];
    ucl = [];
    lcl = [];

    for (let i = 0; i < rawMeans.length; i++) {
      const z = (rawMeans[i] - center) / seMean;
      cPlus = Math.max(0, z - kShift + cPlus);
      cMinus = Math.min(0, z + kShift + cMinus);
      statistics.push(cPlus);
      secondaryStatistics.push(cMinus);
      ucl.push(H);
      lcl.push(-H);
    }
  } else if (chartType === 'p' || chartType === 'np') {
    const sizes = subgroups.map((g) => g.sizeVal ?? 50);
    const counts = subgroups.map((g) => g.values.reduce((a, b) => a + b, 0));
    const p1Counts = counts.slice(0, phase1Count);
    const p1Sizes = sizes.slice(0, phase1Count);
    const totalDefectives = p1Counts.reduce((a, b) => a + b, 0);
    const totalInspected = p1Sizes.reduce((a, b) => a + b, 0);
    const pBar = Math.min(0.9999, Math.max(0.0001, totalDefectives / Math.max(1, totalInspected)));
    avgSubgroupSize = totalInspected / p1Sizes.length;

    if (chartType === 'p') {
      statistics = counts.map((c, i) => c / sizes[i]);
      center = pBar;
      ucl = sizes.map((n) => Math.min(1, pBar + kSigma * Math.sqrt((pBar * (1 - pBar)) / n)));
      lcl = sizes.map((n) => Math.max(0, pBar - kSigma * Math.sqrt((pBar * (1 - pBar)) / n)));
    } else {
      statistics = counts;
      center = avgSubgroupSize * pBar;
      ucl = sizes.map(
        (n) => n * pBar + kSigma * Math.sqrt(n * pBar * (1 - pBar))
      );
      lcl = sizes.map((n) =>
        Math.max(0, n * pBar - kSigma * Math.sqrt(n * pBar * (1 - pBar)))
      );
    }
  } else if (chartType === 'c' || chartType === 'u') {
    const counts = subgroups.map((g) => g.values.reduce((a, b) => a + b, 0));
    const sizes = subgroups.map((g) => g.sizeVal ?? 1);
    const p1Counts = counts.slice(0, phase1Count);
    const p1Sizes = sizes.slice(0, phase1Count);

    if (chartType === 'c') {
      statistics = counts;
      center = p1Counts.reduce((a, b) => a + b, 0) / p1Counts.length;
      const sd = Math.sqrt(Math.max(0, center));
      ucl = subgroups.map(() => center + kSigma * sd);
      lcl = subgroups.map(() => Math.max(0, center - kSigma * sd));
    } else {
      statistics = counts.map((c, i) => c / sizes[i]);
      const uBar =
        p1Counts.reduce((a, b) => a + b, 0) /
        Math.max(1, p1Sizes.reduce((a, b) => a + b, 0));
      center = uBar;
      ucl = sizes.map((n) => uBar + kSigma * Math.sqrt(Math.max(0, uBar / n)));
      lcl = sizes.map((n) => Math.max(0, uBar - kSigma * Math.sqrt(Math.max(0, uBar / n))));
    }
  }

  // Violation detection (beyond limits & runs >= 7)
  const beyondLimitsIndices: number[] = [];
  const violatingRunsIndices: number[] = [];

  if (chartType === 'cusum' && secondaryStatistics) {
    statistics.forEach((val, i) => {
      if (val > ucl[i] || secondaryStatistics![i] < lcl[i]) {
        beyondLimitsIndices.push(i);
      }
    });
  } else {
    let runLen = 0;
    let lastSide = 0;
    statistics.forEach((val, i) => {
      if (val > ucl[i] || val < lcl[i]) {
        beyondLimitsIndices.push(i);
      }
      const side = val > center ? 1 : val < center ? -1 : 0;
      if (side !== 0 && side === lastSide) {
        runLen++;
      } else {
        runLen = side === 0 ? 0 : 1;
        lastSide = side;
      }
      if (runLen >= 7) {
        violatingRunsIndices.push(i);
      }
    });
  }

  const beyondSet = new Set(beyondLimitsIndices);
  const runSet = new Set(violatingRunsIndices);

  // Build Control Chart Plotly Figure
  const controlTraces: Data[] = [];
  const xCats = subgroupLabels;

  controlTraces.push({
    type: 'scatter',
    mode: 'lines',
    name: chartType === 'cusum' ? 'Decision Interval (+H)' : 'UCL',
    x: xCats,
    y: ucl,
    line: { color: tokens.accentCrimson, width: 1.5, dash: 'dash' },
    hovertemplate: 'UCL: %{y:.4f}<extra></extra>',
  });

  controlTraces.push({
    type: 'scatter',
    mode: 'lines',
    name: chartType === 'cusum' ? 'Target (0)' : 'CL',
    x: xCats,
    y: xCats.map(() => (chartType === 'cusum' ? 0 : center)),
    line: { color: tokens.tickColor, width: 1.4, dash: 'dot' },
    hovertemplate: 'CL: %{y:.4f}<extra></extra>',
  });

  controlTraces.push({
    type: 'scatter',
    mode: 'lines',
    name: chartType === 'cusum' ? 'Decision Interval (-H)' : 'LCL',
    x: xCats,
    y: lcl,
    line: { color: tokens.accentCrimson, width: 1.5, dash: 'dash' },
    hovertemplate: 'LCL: %{y:.4f}<extra></extra>',
  });

  if (chartType === 'cusum' && secondaryStatistics) {
    controlTraces.push({
      type: 'scatter',
      mode: 'lines+markers',
      name: 'CUSUM C+',
      x: xCats,
      y: statistics,
      line: { color: tokens.primaryColor, width: 2 },
      marker: {
        size: 7,
        color: statistics.map((v, i) => (v > ucl[i] ? tokens.accentCrimson : tokens.primaryColor)),
      },
    });
    controlTraces.push({
      type: 'scatter',
      mode: 'lines+markers',
      name: 'CUSUM C-',
      x: xCats,
      y: secondaryStatistics,
      line: { color: tokens.accentEmerald, width: 2 },
      marker: {
        size: 7,
        color: secondaryStatistics.map((v, i) => (v < lcl[i] ? tokens.accentCrimson : tokens.accentEmerald)),
      },
    });
  } else {
    controlTraces.push({
      type: 'scatter',
      mode: 'lines+markers',
      name: `${chartType} statistic`,
      x: xCats,
      y: statistics,
      line: { color: tokens.textColor, width: 1.8 },
      marker: {
        size: statistics.map((_, i) => (beyondSet.has(i) || runSet.has(i) ? 9 : 6)),
        color: statistics.map((_, i) =>
          beyondSet.has(i)
            ? tokens.accentCrimson
            : runSet.has(i)
            ? tokens.accentAmber
            : tokens.primaryColor
        ),
        symbol: statistics.map((_, i) => (beyondSet.has(i) ? 'diamond' : 'circle')),
        line: { color: tokens.paperBg, width: 1 },
      },
      text: statistics.map((val, i) => {
        const status = beyondSet.has(i)
          ? 'Beyond Limits'
          : runSet.has(i)
          ? 'Run Violation (>=7)'
          : 'In Control';
        const phase = i < phase1Count ? 'Phase I (Calibration)' : 'Phase II (New Data)';
        return `Subgroup: ${xCats[i]}<br>Value: ${val.toFixed(4)}<br>UCL: ${ucl[i].toFixed(4)} | LCL: ${lcl[i].toFixed(4)}<br>${phase}<br>Status: ${status}`;
      }),
      hovertemplate: '%{text}<extra></extra>',
    });
  }

  const shapes: NonNullable<Layout['shapes']> = [];
  const annotations: NonNullable<Layout['annotations']> = [];

  if (phase1Count < totalGroups) {
    shapes.push({
      type: 'line',
      xref: 'x',
      yref: 'paper',
      x0: phase1Count - 0.5,
      x1: phase1Count - 0.5,
      y0: 0,
      y1: 1,
      line: { color: '#64748B', width: 1.5, dash: 'dashdot' },
    });
    annotations.push({
      x: phase1Count - 0.5,
      y: 1.03,
      xref: 'x',
      yref: 'paper',
      text: 'Phase I | Phase II',
      showarrow: false,
      font: { size: 11, color: '#475569', family: 'Plus Jakarta Sans, sans-serif' },
    });
  }

  const chartTitleMap: Record<ControlChartType, string> = {
    xbar: `X-bar Chart for ${config.measurementCol}`,
    R: `R (Range) Chart for ${config.measurementCol}`,
    S: `S (Std Dev) Chart for ${config.measurementCol}`,
    'xbar.one': `Individuals (xbar.one) Chart for ${config.measurementCol}`,
    ewma: `EWMA Chart for ${config.measurementCol} (λ = ${config.ewmaLambda})`,
    cusum: `CUSUM Chart for ${config.measurementCol} (H = ${config.cusumDecisionInterval})`,
    p: `p (Proportion Nonconforming) Chart for ${config.measurementCol}`,
    np: `np (Count Nonconforming) Chart for ${config.measurementCol}`,
    c: `c (Count of Defects) Chart for ${config.measurementCol}`,
    u: `u (Defects per Unit) Chart for ${config.measurementCol}`,
  };

  const controlLayout: Partial<Layout> = {
    title: {
      text: chartTitleMap[chartType],
      font: { family: 'Plus Jakarta Sans, sans-serif', size: 14, color: '#0F172A' },
      x: 0.02,
      xanchor: 'left',
    },
    paper_bgcolor: '#FFFFFF',
    plot_bgcolor: '#FFFFFF',
    font: { family: 'Plus Jakarta Sans, sans-serif', size: 12, color: '#334155' },
    margin: { l: 64, r: 24, t: 48, b: 56 },
    xaxis: {
      title: { text: config.subgroupCol ?? 'Sample / Observation' },
      showgrid: true,
      gridcolor: '#F1F5F9',
      tickfont: { size: 11, color: '#64748B' },
    },
    yaxis: {
      title: {
        text:
          chartType === 'cusum'
            ? 'Cumulative Sum (Std Errors)'
            : `${config.measurementCol} (${chartType})`,
      },
      showgrid: true,
      gridcolor: '#F1F5F9',
      tickfont: { size: 11, color: '#64748B' },
    },
    legend: { orientation: 'h', y: -0.22, x: 0, font: { size: 11 } },
    shapes,
    annotations,
    autosize: true,
  };

  // Process Capability Analysis (for continuous charts)
  let capability: CapabilityMetrics | null = null;
  let capabilityFigure: QccAnalysisResult['capabilityFigure'] = null;

  if (!isAttributeChart && config.showCapability && phase1RawValues.length >= 2) {
    const capValues = phase1RawValues;
    const mean = capValues.reduce((a, b) => a + b, 0) / capValues.length;
    const sdOverall = Math.sqrt(
      capValues.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, capValues.length - 1)
    );
    const sigma = sdWithin > 0 ? sdWithin : sdOverall;

    const lslNum = config.lsl.trim() !== '' && Number.isFinite(Number(config.lsl)) ? Number(config.lsl) : null;
    const uslNum = config.usl.trim() !== '' && Number.isFinite(Number(config.usl)) ? Number(config.usl) : null;
    const targetNum =
      config.target.trim() !== '' && Number.isFinite(Number(config.target))
        ? Number(config.target)
        : lslNum !== null && uslNum !== null
        ? (lslNum + uslNum) / 2
        : null;

    if (sigma > 0 && (lslNum !== null || uslNum !== null)) {
      const cp = lslNum !== null && uslNum !== null ? (uslNum - lslNum) / (6 * sigma) : null;
      const cpl = lslNum !== null ? (mean - lslNum) / (3 * sigma) : null;
      const cpu = uslNum !== null ? (uslNum - mean) / (3 * sigma) : null;
      const cpk =
        cpl !== null && cpu !== null ? Math.min(cpl, cpu) : cpl ?? cpu;
      const cpm =
        lslNum !== null && uslNum !== null && targetNum !== null
          ? (uslNum - lslNum) /
            (6 * Math.sqrt(sigma * sigma + (mean - targetNum) * (mean - targetNum)))
          : null;

      const pp =
        sdOverall > 0 && lslNum !== null && uslNum !== null
          ? (uslNum - lslNum) / (6 * sdOverall)
          : null;
      const ppl = lslNum !== null && sdOverall > 0 ? (mean - lslNum) / (3 * sdOverall) : null;
      const ppu = uslNum !== null && sdOverall > 0 ? (uslNum - mean) / (3 * sdOverall) : null;
      const ppk = ppl !== null && ppu !== null ? Math.min(ppl, ppu) : ppl ?? ppu;

      const expBelow = lslNum !== null ? normalCdf((lslNum - mean) / sigma) * 100 : null;
      const expAbove = uslNum !== null ? (1 - normalCdf((uslNum - mean) / sigma)) * 100 : null;
      const expTotal = (expBelow ?? 0) + (expAbove ?? 0);
      const obsBelow =
        lslNum !== null
          ? (capValues.filter((v) => v < lslNum).length / capValues.length) * 100
          : null;
      const obsAbove =
        uslNum !== null
          ? (capValues.filter((v) => v > uslNum).length / capValues.length) * 100
          : null;

      capability = {
        lsl: lslNum,
        target: targetNum,
        usl: uslNum,
        mean,
        sdWithin: sigma,
        sdOverall,
        cp,
        cpl,
        cpu,
        cpk,
        cpm,
        pp,
        ppk,
        expBelowLslPct: expBelow,
        expAboveUslPct: expAbove,
        expTotalOosPct: expTotal,
        obsBelowLslPct: obsBelow,
        obsAboveUslPct: obsAbove,
        expectedPpm: expTotal * 10000,
        nObs: capValues.length,
      };

      // Build Capability Histogram + Normal Curve + Spec Limits
      const minData = Math.min(...capValues, lslNum ?? Infinity);
      const maxData = Math.max(...capValues, uslNum ?? -Infinity);
      const pad = (maxData - minData) * 0.15 || sigma * 3;
      const xStart = minData - pad;
      const xEnd = maxData + pad;
      const curveX: number[] = [];
      const curveYWithin: number[] = [];
      for (let i = 0; i < 80; i++) {
        const x = xStart + ((xEnd - xStart) * i) / 79;
        const pdf =
          (1 / (sigma * Math.sqrt(2 * Math.PI))) *
          Math.exp(-0.5 * Math.pow((x - mean) / sigma, 2));
        curveX.push(x);
        curveYWithin.push(pdf);
      }

      const capShapes: NonNullable<Layout['shapes']> = [];
      const capAnnotations: NonNullable<Layout['annotations']> = [];

      if (lslNum !== null) {
        capShapes.push({
          type: 'line',
          x0: lslNum,
          x1: lslNum,
          y0: 0,
          y1: 1,
          yref: 'paper',
          line: { color: '#DC2626', width: 2, dash: 'dash' },
        });
        capAnnotations.push({
          x: lslNum,
          y: 1.02,
          yref: 'paper',
          text: `LSL (${lslNum})`,
          showarrow: false,
          font: { size: 10, color: '#DC2626' },
        });
      }
      if (targetNum !== null) {
        capShapes.push({
          type: 'line',
          x0: targetNum,
          x1: targetNum,
          y0: 0,
          y1: 1,
          yref: 'paper',
          line: { color: '#16A34A', width: 1.5, dash: 'dot' },
        });
        capAnnotations.push({
          x: targetNum,
          y: 1.02,
          yref: 'paper',
          text: `Target (${targetNum.toFixed(3).replace(/\.?0+$/, '')})`,
          showarrow: false,
          font: { size: 10, color: '#16A34A' },
        });
      }
      if (uslNum !== null) {
        capShapes.push({
          type: 'line',
          x0: uslNum,
          x1: uslNum,
          y0: 0,
          y1: 1,
          yref: 'paper',
          line: { color: '#DC2626', width: 2, dash: 'dash' },
        });
        capAnnotations.push({
          x: uslNum,
          y: 1.02,
          yref: 'paper',
          text: `USL (${uslNum})`,
          showarrow: false,
          font: { size: 10, color: '#DC2626' },
        });
      }

      capabilityFigure = {
        data: [
          {
            type: 'histogram',
            x: capValues,
            histnorm: 'probability density',
            name: 'Observed',
            marker: {
              color: uiTheme === 'dark' ? 'rgba(96, 165, 250, 0.28)' : 'rgba(29, 78, 216, 0.25)',
              line: { color: tokens.primaryColor, width: 1 },
            },
          },
          {
            type: 'scatter',
            mode: 'lines',
            x: curveX,
            y: curveYWithin,
            name: 'Within-Subgroup Normal',
            line: { color: tokens.titleColor, width: 2 },
          },
        ],
        layout: {
          title: {
            text: `Process Capability Analysis (${config.measurementCol})`,
            font: { family: tokens.fontFamily, size: 13, color: tokens.titleColor },
            x: 0.02,
            xanchor: 'left',
          },
          paper_bgcolor: '#FFFFFF',
          plot_bgcolor: '#FFFFFF',
          font: { family: 'Plus Jakarta Sans, sans-serif', size: 11, color: '#334155' },
          margin: { l: 56, r: 20, t: 48, b: 44 },
          xaxis: {
            title: { text: config.measurementCol },
            showgrid: true,
            gridcolor: '#F1F5F9',
          },
          yaxis: {
            title: { text: 'Density' },
            showgrid: true,
            gridcolor: '#F1F5F9',
          },
          legend: { orientation: 'h', y: -0.25, x: 0, font: { size: 10 } },
          shapes: capShapes,
          annotations: capAnnotations,
          autosize: true,
        },
      };
    }
  }

  return {
    valid: true,
    subgroupLabels,
    statistics,
    secondaryStatistics,
    center,
    ucl,
    lcl,
    phase1Count,
    totalGroups,
    beyondLimitsIndices,
    violatingRunsIndices,
    sdWithin,
    avgSubgroupSize,
    controlFigure: {
      data: controlTraces,
      layout: applyThemeToLayout(controlLayout, uiTheme),
    },
    capability,
    capabilityFigure: capabilityFigure
      ? {
          data: capabilityFigure.data,
          layout: applyThemeToLayout(capabilityFigure.layout, uiTheme),
        }
      : null,
  };
}

export function generateQccRCode(dataset: Dataset, config: SpcConfig): string {
  const mCol = config.measurementCol ?? 'diameter';
  const sCol = config.subgroupCol;
  const chart = config.chartType;
  const isAttr = chart === 'p' || chart === 'np' || chart === 'c' || chart === 'u';

  const lines: string[] = [
    '# Install latest qcc from GitHub if needed:',
    '# remotes::install_github("luca-scr/qcc")',
    'library(qcc)',
    'library(ggplot2)',
    'library(plotly)',
    '',
  ];

  if (isAttr) {
    const szExpr = config.sizeCol ? `${dataset.rObjectName}$${config.sizeCol}` : '50';
    if (config.phase1End > 0 && config.phase1End < dataset.rows.length) {
      lines.push(`p1_idx <- 1:${config.phase1End}`);
      lines.push(`p2_idx <- (${config.phase1End} + 1):nrow(${dataset.rObjectName})`);
      lines.push(
        `q <- qcc(${dataset.rObjectName}$${mCol}[p1_idx], type = "${chart}"${
          chart === 'p' || chart === 'np' || chart === 'u'
            ? `, sizes = ${szExpr}[p1_idx]`
            : ''
        }, newdata = ${dataset.rObjectName}$${mCol}[p2_idx]${
          chart === 'p' || chart === 'np' || chart === 'u'
            ? `, newsizes = ${szExpr}[p2_idx]`
            : ''
        }, nsigmas = ${config.nsigmas})`
      );
    } else {
      lines.push(
        `q <- qcc(${dataset.rObjectName}$${mCol}, type = "${chart}"${
          chart === 'p' || chart === 'np' || chart === 'u' ? `, sizes = ${szExpr}` : ''
        }, nsigmas = ${config.nsigmas})`
      );
    }
  } else {
    if (sCol) {
      lines.push(
        `grp_mat <- qccGroups(data = ${dataset.rObjectName}, x = ${mCol}, sample = ${sCol})`
      );
    } else {
      lines.push(`grp_mat <- ${dataset.rObjectName}$${mCol}`);
    }

    const p1Slice =
      config.phase1End > 0
        ? sCol
          ? `grp_mat[1:${config.phase1End}, , drop = FALSE]`
          : `grp_mat[1:${config.phase1End}]`
        : 'grp_mat';
    const p2Slice =
      config.phase1End > 0
        ? sCol
          ? `grp_mat[(${config.phase1End} + 1):nrow(grp_mat), , drop = FALSE]`
          : `grp_mat[(${config.phase1End} + 1):length(grp_mat)]`
        : null;

    if (chart === 'ewma') {
      lines.push(
        `q <- ewma(${p1Slice}, lambda = ${config.ewmaLambda}, nsigmas = ${config.nsigmas}${
          p2Slice ? `, newdata = ${p2Slice}` : ''
        })`
      );
    } else if (chart === 'cusum') {
      lines.push(
        `q <- cusum(${p1Slice}, decision.interval = ${config.cusumDecisionInterval}, se.shift = ${config.cusumSeShift}${
          p2Slice ? `, newdata = ${p2Slice}` : ''
        })`
      );
    } else {
      lines.push(
        `q <- qcc(${p1Slice}, type = "${chart}", nsigmas = ${config.nsigmas}${
          p2Slice ? `, newdata = ${p2Slice}` : ''
        })`
      );
    }
  }

  lines.push('');
  lines.push('# Render interactive Plotly control chart from qcc ggplot2 object');
  lines.push('p_qcc <- plot(q)');
  lines.push('ggplotly(p_qcc)');

  const lsl = config.lsl.trim();
  const usl = config.usl.trim();
  const target = config.target.trim();
  if (!isAttr && config.showCapability && (lsl !== '' || usl !== '')) {
    const lslArg = lsl !== '' ? lsl : 'NA';
    const uslArg = usl !== '' ? usl : 'NA';
    lines.push('');
    lines.push('# Process Capability Analysis (luca-scr/qcc)');
    lines.push(
      `pc <- processCapability(q, spec.limits = c(${lslArg}, ${uslArg})${
        target !== '' ? `, target = ${target}` : ''
      })`
    );
    lines.push('print(pc)');
    lines.push('ggplotly(plot(pc))');
  }

  return lines.join('\n');
}
