import type { Data, Layout } from 'plotly.js';
import {
  Dataset,
  DoeConfig,
  DoeDesignType,
  McFactorConfig,
  McSimConfig,
  UiTheme,
} from '../types/eda';
import { applyThemeToLayout, getThemePlotTokens } from './plotlyTheme';

// Incomplete beta + Student's t CDF for exact coefficient p-values
function logGamma(z: number): number {
  const g = 7;
  const p = [
    0.9999999999998099, 676.5203681218851, -1259.1392167224028,
    771.3234287776531, -176.6150291621406, 12.507343278686905,
    -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) x += p[i] / (zm + i);
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a: number, b: number, x: number): number {
  const maxIter = 120;
  const eps = 3e-7;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < 1e-30) d = 1e-30;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

function regIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

function studentTPValue(tAbs: number, df: number): number {
  if (!Number.isFinite(tAbs) || df <= 0) return 1;
  const x = df / (df + tAbs * tAbs);
  return Math.max(0, Math.min(1, regIncompleteBeta(0.5 * df, 0.5, x)));
}

function invNormalCdf(p: number): number {
  if (p <= 0) return -4;
  if (p >= 1) return 4;
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];
  const plow = 0.02425;
  const phigh = 1 - plow;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (p <= phigh) {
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

// Gauss-Jordan matrix inversion for small p x p matrices
function invertMatrix(m: number[][]): number[][] | null {
  const n = m.length;
  const aug = m.map((row, i) => [
    ...row.map((v, j) => (i === j ? v + 1e-10 : v)),
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(aug[r][i]) > Math.abs(aug[pivot][i])) pivot = r;
    }
    if (Math.abs(aug[pivot][i]) < 1e-12) return null;
    if (pivot !== i) {
      const tmp = aug[i];
      aug[i] = aug[pivot];
      aug[pivot] = tmp;
    }
    const div = aug[i][i];
    for (let j = 0; j < 2 * n; j++) aug[i][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const factor = aug[r][i];
      for (let j = 0; j < 2 * n; j++) aug[r][j] -= factor * aug[i][j];
    }
  }
  return aug.map((row) => row.slice(n));
}

export interface DoeDesignSummary {
  designLabel: string;
  runs: number;
  resolution: string;
  definingRelation: string;
  aliases: string[];
}

export function getDesignMetadata(
  designType: DoeDesignType,
  nFactors: 2 | 3 | 4,
  fractionP: 1 | 2,
  centerPoints: number
): DoeDesignSummary {
  const letters = ['A', 'B', 'C', 'D'].slice(0, nFactors);
  if (designType === 'full_2k') {
    const runs = Math.pow(2, nFactors) + centerPoints;
    return {
      designLabel: `Full Factorial 2^${nFactors}`,
      runs,
      resolution: 'Full (No Aliasing)',
      definingRelation: 'None — all main effects & interactions orthogonal',
      aliases: ['All effects clear up to highest-order interaction'],
    };
  }
  if (designType === 'fractional_2kp') {
    if (nFactors === 3) {
      return {
        designLabel: `2^(3-1) Fractional Factorial`,
        runs: 4 + centerPoints,
        resolution: 'Resolution III',
        definingRelation: 'I = ABC (C = AB)',
        aliases: ['A = BC', 'B = AC', 'C = AB'],
      };
    }
    if (fractionP === 2) {
      return {
        designLabel: `2^(4-2) Fractional Factorial`,
        runs: 4 + centerPoints,
        resolution: 'Resolution III',
        definingRelation: 'I = ABC = ABD = CD',
        aliases: ['A = BC = BD', 'B = AC = AD', 'C = D = AB'],
      };
    }
    return {
      designLabel: `2^(4-1) Fractional Factorial`,
      runs: 8 + centerPoints,
      resolution: 'Resolution IV',
      definingRelation: 'I = ABCD (D = ABC)',
      aliases: [
        'A = BCD (clear of 2FI)',
        'B = ACD (clear of 2FI)',
        'C = ABD (clear of 2FI)',
        'D = ABC (clear of 2FI)',
        'AB = CD',
        'AC = BD',
        'AD = BC',
      ],
    };
  }
  if (designType === 'ccd') {
    const alpha = Math.pow(2, nFactors / 4);
    const runs = Math.pow(2, nFactors) + 2 * nFactors + centerPoints;
    return {
      designLabel: `Central Composite Design (alpha = ${alpha.toFixed(3)})`,
      runs,
      resolution: 'Resolution V+ (RSM Quadratic)',
      definingRelation: `Rotatable CCD over ${letters.join(', ')}`,
      aliases: ['All linear, 2FI, and pure quadratic terms estimable'],
    };
  }
  const bbdBase = nFactors === 4 ? 24 : 12;
  return {
    designLabel: `Box-Behnken Design (3-level RSM)`,
    runs: bbdBase + centerPoints,
    resolution: 'Resolution V+ (RSM Quadratic)',
    definingRelation: `Spherical 3-level incomplete block design (${Math.max(3, nFactors)} factors)`,
    aliases: ['All linear, 2FI, and quadratic effects clear (avoids extreme corners)'],
  };
}

export function generateDoeDesignDataset(
  designType: DoeDesignType,
  nFactors: 2 | 3 | 4,
  fractionP: 1 | 2,
  centerPoints: number
): { dataset: Dataset; factorCols: string[]; responseCol: string } {
  const effectiveK = designType === 'box_behnken' ? (Math.max(3, nFactors) as 3 | 4) : nFactors;
  const factorCols = Array.from({ length: effectiveK }, (_, i) => `X${i + 1}`);
  const codedMatrix: number[][] = [];

  if (designType === 'full_2k') {
    const nBase = Math.pow(2, effectiveK);
    for (let r = 0; r < nBase; r++) {
      codedMatrix.push(
        Array.from({ length: effectiveK }, (_, j) => ((r >> j) & 1 ? 1 : -1))
      );
    }
  } else if (designType === 'fractional_2kp') {
    if (effectiveK === 3) {
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          codedMatrix.push([a, b, a * b]);
        }
      }
    } else if (fractionP === 2) {
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          codedMatrix.push([a, b, a * b, a * b]);
        }
      }
    } else {
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) {
          for (const c of [-1, 1]) {
            codedMatrix.push([a, b, c, a * b * c]);
          }
        }
      }
    }
  } else if (designType === 'ccd') {
    const nBase = Math.pow(2, effectiveK);
    for (let r = 0; r < nBase; r++) {
      codedMatrix.push(
        Array.from({ length: effectiveK }, (_, j) => ((r >> j) & 1 ? 1 : -1))
      );
    }
    const alpha = Number(Math.pow(2, effectiveK / 4).toFixed(3));
    for (let j = 0; j < effectiveK; j++) {
      for (const sign of [-1, 1]) {
        const pt = Array(effectiveK).fill(0);
        pt[j] = sign * alpha;
        codedMatrix.push(pt);
      }
    }
  } else {
    // Box-Behnken for 3 or 4 factors
    for (let i = 0; i < effectiveK; i++) {
      for (let j = i + 1; j < effectiveK; j++) {
        for (const si of [-1, 1]) {
          for (const sj of [-1, 1]) {
            const pt = Array(effectiveK).fill(0);
            pt[i] = si;
            pt[j] = sj;
            codedMatrix.push(pt);
          }
        }
      }
    }
  }

  for (let c = 0; c < centerPoints; c++) {
    codedMatrix.push(Array(effectiveK).fill(0));
  }

  // Deterministic realistic process yield simulation so generated design is immediately analyzable
  let seed = 4219 + effectiveK * 37 + codedMatrix.length;
  const nextNoise = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return ((seed / 4294967296) - 0.5) * 1.1;
  };

  const rows = codedMatrix.map((pt, idx) => {
    const x1 = pt[0] ?? 0;
    const x2 = pt[1] ?? 0;
    const x3 = pt[2] ?? 0;
    const x4 = pt[3] ?? 0;
    const y =
      88.5 +
      3.4 * x1 +
      2.1 * x2 -
      1.5 * x3 +
      0.4 * x4 +
      1.6 * x1 * x2 -
      0.8 * x1 * x3 -
      2.2 * x1 * x1 -
      1.4 * x2 * x2 +
      nextNoise();

    const row: Record<string, string | number | null> = {
      run: idx + 1,
    };
    factorCols.forEach((col, j) => {
      row[col] = Number(pt[j].toFixed(3));
    });
    row.response_y = Number(y.toFixed(2));
    return row;
  });

  const colNames = Object.keys(rows[0] ?? {});
  const columns = colNames.map((name) => {
    const vals = rows.map((r) => r[name]);
    const nums = vals.filter((v): v is number => typeof v === 'number');
    const isCat = name === 'run';
    if (isCat) {
      return {
        name,
        label: name,
        modelingType: 'categorical' as const,
        nonNullCount: rows.length,
        missingCount: 0,
        uniqueCount: rows.length,
      };
    }
    const mean = nums.reduce((s, v) => s + v, 0) / nums.length;
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const sd = Math.sqrt(nums.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, nums.length - 1));
    return {
      name,
      label: name,
      modelingType: 'continuous' as const,
      nonNullCount: nums.length,
      missingCount: 0,
      uniqueCount: new Set(nums).size,
      min,
      max,
      mean,
      sd,
    };
  });

  return {
    dataset: {
      id: `doe-gen-${Date.now()}`,
      name: `DOE::${designType}_${effectiveK}f`,
      rObjectName: 'doe_design',
      sourceLabel: 'Generated DOE Matrix',
      description: `${designType.toUpperCase()} design (${codedMatrix.length} runs, ${effectiveK} factors).`,
      columns,
      rows,
    },
    factorCols,
    responseCol: 'response_y',
  };
}

export interface DoeTermRow {
  term: string;
  kind: 'intercept' | 'main' | 'interaction' | 'quadratic';
  factorA: string;
  factorB?: string;
  estimate: number;
  stdEffect: number;
  se: number | null;
  tStat: number | null;
  pValue: number | null;
  significant: boolean;
}

export interface FactorRange {
  name: string;
  min: number;
  max: number;
  mid: number;
  halfSpan: number;
}

export interface DoeAnalysisResult {
  valid: boolean;
  error?: string;
  nRuns: number;
  r2: number;
  adjR2: number;
  rmse: number;
  dfResid: number;
  criticalEffectThreshold: number;
  thresholdMethod: string;
  factorRanges: FactorRange[];
  terms: DoeTermRow[];
  equationStr: string;
  predictedAtSetting: number;
  predCiHalfWidth: number;
  desirability: number;
  paretoFigure: { data: Data[]; layout: Partial<Layout> };
  halfNormalFigure: { data: Data[]; layout: Partial<Layout> };
  mainEffectsFigure: { data: Data[]; layout: Partial<Layout> };
  interactionFigure: { data: Data[]; layout: Partial<Layout> };
  profilerFigure: { data: Data[]; layout: Partial<Layout> };
  predictAt: (rawValues: Record<string, number>) => { mean: number; ciHalf: number; desirability: number };
  optimizeSettings: () => Record<string, number>;
}

function computeDesirability(
  yPred: number,
  goal: DoeConfig['desirabilityGoal'],
  yMin: number,
  yMax: number,
  targetVal: number
): number {
  const span = Math.max(1e-6, yMax - yMin);
  if (goal === 'maximize') {
    if (yPred <= yMin) return 0;
    if (yPred >= yMax) return 1;
    return (yPred - yMin) / span;
  }
  if (goal === 'minimize') {
    if (yPred >= yMax) return 0;
    if (yPred <= yMin) return 1;
    return (yMax - yPred) / span;
  }
  // target
  if (yPred <= yMin || yPred >= yMax) return 0;
  if (yPred <= targetVal) {
    return (yPred - yMin) / Math.max(1e-6, targetVal - yMin);
  }
  return (yMax - yPred) / Math.max(1e-6, yMax - targetVal);
}

export function computeDoeAnalysis(
  dataset: Dataset,
  config: DoeConfig,
  uiTheme: UiTheme
): DoeAnalysisResult {
  const emptyFig = { data: [], layout: {} };
  const invalid = (msg: string): DoeAnalysisResult => ({
    valid: false,
    error: msg,
    nRuns: 0,
    r2: 0,
    adjR2: 0,
    rmse: 0,
    dfResid: 0,
    criticalEffectThreshold: 0,
    thresholdMethod: '',
    factorRanges: [],
    terms: [],
    equationStr: '',
    predictedAtSetting: 0,
    predCiHalfWidth: 0,
    desirability: 0,
    paretoFigure: emptyFig,
    halfNormalFigure: emptyFig,
    mainEffectsFigure: emptyFig,
    interactionFigure: emptyFig,
    profilerFigure: emptyFig,
    predictAt: () => ({ mean: 0, ciHalf: 0, desirability: 0 }),
    optimizeSettings: () => ({}),
  });

  if (!config.responseCol) return invalid('Assign a numeric Response (Y) variable.');
  const factors = config.factorCols.filter((f) => f && f !== config.responseCol);
  if (factors.length < 2) {
    return invalid('Select at least 2 numeric Factors (X) to analyze main effects, interactions, and profiler.');
  }

  const cleanRows = dataset.rows.filter((r) => {
    const y = Number(r[config.responseCol!]);
    if (!Number.isFinite(y)) return false;
    return factors.every((f) => Number.isFinite(Number(r[f])));
  });

  if (cleanRows.length < factors.length + 2) {
    return invalid(`Need at least ${factors.length + 2} valid runs; found ${cleanRows.length}.`);
  }

  const yVec = cleanRows.map((r) => Number(r[config.responseCol!]));
  const factorRanges: FactorRange[] = factors.map((name) => {
    const vals = cleanRows.map((r) => Number(r[name]));
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const mid = 0.5 * (min + max);
    const halfSpan = Math.max(1e-6, 0.5 * (max - min));
    return { name, min, max, mid, halfSpan };
  });

  const codeRow = (rawMap: Record<string, number>): number[] =>
    factorRanges.map((fr) => (rawMap[fr.name] - fr.mid) / fr.halfSpan);

  const codedRows = cleanRows.map((r) =>
    factorRanges.map((fr) => (Number(r[fr.name]) - fr.mid) / fr.halfSpan)
  );

  // Build candidate model terms keeping df < nRuns - 1
  type TermSpec = {
    term: string;
    kind: DoeTermRow['kind'];
    factorA: string;
    factorB?: string;
    evalFn: (c: number[]) => number;
  };

  const specs: TermSpec[] = [
    { term: '(Intercept)', kind: 'intercept', factorA: 'Intercept', evalFn: () => 1 },
  ];
  factors.forEach((f, idx) => {
    specs.push({ term: f, kind: 'main', factorA: f, evalFn: (c) => c[idx] });
  });

  if (config.includeInteractions && cleanRows.length > specs.length + 2) {
    for (let i = 0; i < factors.length; i++) {
      for (let j = i + 1; j < factors.length; j++) {
        if (specs.length >= cleanRows.length - 1) break;
        specs.push({
          term: `${factors[i]}:${factors[j]}`,
          kind: 'interaction',
          factorA: factors[i],
          factorB: factors[j],
          evalFn: (c) => c[i] * c[j],
        });
      }
    }
  }

  if (config.includeQuadratic) {
    factors.forEach((f, idx) => {
      const distinctLevels = new Set(codedRows.map((c) => Number(c[idx].toFixed(3)))).size;
      if (distinctLevels >= 3 && specs.length < cleanRows.length) {
        specs.push({
          term: `I(${f}^2)`,
          kind: 'quadratic',
          factorA: f,
          evalFn: (c) => c[idx] * c[idx],
        });
      }
    });
  }

  const n = cleanRows.length;
  const p = specs.length;
  const X = codedRows.map((c) => specs.map((s) => s.evalFn(c)));

  // Compute X^T X and X^T y
  const XtX: number[][] = Array.from({ length: p }, () => Array(p).fill(0));
  const Xty: number[] = Array(p).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < p; j++) {
      Xty[j] += X[i][j] * yVec[i];
      for (let k = j; k < p; k++) {
        XtX[j][k] += X[i][j] * X[i][k];
      }
    }
  }
  for (let j = 0; j < p; j++) {
    for (let k = 0; k < j; k++) XtX[j][k] = XtX[k][j];
  }

  const invXtX = invertMatrix(XtX);
  if (!invXtX) {
    return invalid('Design matrix is singular (aliased columns). Disable interactions or quadratic terms.');
  }

  const beta = invXtX.map((row) => row.reduce((s, v, j) => s + v * Xty[j], 0));
  const yHat = X.map((row) => row.reduce((s, v, j) => s + v * beta[j], 0));
  const yMean = yVec.reduce((s, v) => s + v, 0) / n;
  const ssRes = yVec.reduce((s, y, i) => s + (y - yHat[i]) ** 2, 0);
  const ssTot = yVec.reduce((s, y) => s + (y - yMean) ** 2, 0);
  const dfResid = Math.max(0, n - p);
  const mse = dfResid > 0 ? ssRes / dfResid : 0;
  const rmse = Math.sqrt(mse);
  const r2 = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 0;
  const adjR2 = dfResid > 0 && ssTot > 0 ? 1 - ((1 - r2) * (n - 1)) / dfResid : r2;

  // Lenth's PSE for saturated designs (dfResid === 0), else t-test SE
  const rawEffects = specs.slice(1).map((_, idx) => Math.abs(2 * beta[idx + 1]));
  const sortedAbs = [...rawEffects].sort((a, b) => a - b);
  const medianAbs = sortedAbs[Math.floor(sortedAbs.length / 2)] ?? 1e-6;
  const s0 = 1.5 * medianAbs;
  const trimmed = sortedAbs.filter((v) => v <= 2.5 * s0);
  const pse = 1.5 * (trimmed[Math.floor(trimmed.length / 2)] ?? medianAbs);
  const tCrit = dfResid > 0 ? Math.abs(invNormalCdf(0.975)) * (1 + 1.2 / Math.max(1, dfResid)) : 2.57;

  const nonInterceptTerms: DoeTermRow[] = specs.slice(1).map((spec, idx) => {
    const b = beta[idx + 1];
    const stdEffect = 2 * b;
    const se = dfResid > 0 ? Math.sqrt(Math.max(0, mse * invXtX[idx + 1][idx + 1])) : null;
    const tStat = se && se > 1e-12 ? b / se : null;
    const pValue = tStat !== null && dfResid > 0 ? studentTPValue(Math.abs(tStat), dfResid) : null;
    const significant =
      pValue !== null ? pValue < 0.05 : Math.abs(stdEffect) > Math.max(1e-6, 2.57 * pse);
    return {
      term: spec.term,
      kind: spec.kind,
      factorA: spec.factorA,
      factorB: spec.factorB,
      estimate: b,
      stdEffect,
      se,
      tStat,
      pValue,
      significant,
    };
  });

  const interceptRow: DoeTermRow = {
    term: '(Intercept)',
    kind: 'intercept',
    factorA: 'Intercept',
    estimate: beta[0],
    stdEffect: beta[0],
    se: dfResid > 0 ? Math.sqrt(Math.max(0, mse * invXtX[0][0])) : null,
    tStat: null,
    pValue: null,
    significant: true,
  };

  const terms = [interceptRow, ...nonInterceptTerms];
  const criticalEffectThreshold =
    dfResid > 0
      ? tCrit
      : Math.max(1e-6, 2.57 * pse);
  const thresholdMethod = dfResid > 0 ? `t_0.025 (df=${dfResid})` : "Lenth's PSE (saturated)";

  const equationStr =
    `${config.responseCol} = ${beta[0].toFixed(3)} ` +
    nonInterceptTerms
      .map((tr) => `${tr.estimate >= 0 ? '+' : '-'} ${Math.abs(tr.estimate).toFixed(3)}*${tr.term}`)
      .join(' ');

  // Desirability bounds
  const obsMin = Math.min(...yVec);
  const obsMax = Math.max(...yVec);
  const parsedLow = Number(config.lowerBound);
  const parsedHigh = Number(config.upperBound);
  const parsedTarget = Number(config.targetValue);
  const yLow = config.lowerBound.trim() !== '' && Number.isFinite(parsedLow) ? parsedLow : obsMin;
  const yHigh = config.upperBound.trim() !== '' && Number.isFinite(parsedHigh) ? parsedHigh : obsMax;
  const yTarget =
    config.targetValue.trim() !== '' && Number.isFinite(parsedTarget)
      ? parsedTarget
      : 0.5 * (yLow + yHigh);

  const predictAt = (rawMap: Record<string, number>) => {
    const coded = codeRow(rawMap);
    const x0 = specs.map((s) => s.evalFn(coded));
    const mean = x0.reduce((s, v, j) => s + v * beta[j], 0);
    let varPred = 0;
    for (let i = 0; i < p; i++) {
      for (let j = 0; j < p; j++) {
        varPred += x0[i] * invXtX[i][j] * x0[j];
      }
    }
    const sePred = dfResid > 0 ? Math.sqrt(Math.max(0, mse * varPred)) : rmse;
    const ciHalf = tCrit * sePred;
    const desirability = computeDesirability(mean, config.desirabilityGoal, yLow, yHigh, yTarget);
    return { mean, ciHalf, desirability };
  };

  // Current settings & optimizer
  const currentSettings: Record<string, number> = {};
  factorRanges.forEach((fr) => {
    const val = config.factorSettings[fr.name];
    currentSettings[fr.name] = Number.isFinite(val)
      ? Math.min(fr.max, Math.max(fr.min, val))
      : fr.mid;
  });
  const currentPred = predictAt(currentSettings);

  const optimizeSettings = (): Record<string, number> => {
    let bestMap: Record<string, number> = {};
    factorRanges.forEach((fr) => (bestMap[fr.name] = fr.mid));
    let bestD = -1;

    // Coordinate grid + multi-start search
    const starts = 16;
    for (let s = 0; s < starts; s++) {
      const candidate: Record<string, number> = {};
      factorRanges.forEach((fr, idx) => {
        const frac = s === 0 ? 0.5 : (((s * 37 + idx * 17) % 11) / 10);
        candidate[fr.name] = fr.min + frac * (fr.max - fr.min);
      });
      for (let pass = 0; pass < 4; pass++) {
        for (const fr of factorRanges) {
          let localBestVal = candidate[fr.name];
          let localBestD = predictAt(candidate).desirability;
          for (let k = 0; k <= 24; k++) {
            const v = fr.min + (k / 24) * (fr.max - fr.min);
            const trial = { ...candidate, [fr.name]: v };
            const d = predictAt(trial).desirability;
            if (d > localBestD) {
              localBestD = d;
              localBestVal = v;
            }
          }
          candidate[fr.name] = localBestVal;
        }
      }
      const finalD = predictAt(candidate).desirability;
      if (finalD > bestD) {
        bestD = finalD;
        bestMap = { ...candidate };
      }
    }
    factorRanges.forEach((fr) => {
      bestMap[fr.name] = Number(bestMap[fr.name].toFixed(3));
    });
    return bestMap;
  };

  // Theme colors
  const t = getThemePlotTokens(uiTheme);

  // 1. Pareto Chart of Standardized Effects (or |t|)
  const paretoTerms = [...nonInterceptTerms]
    .map((tr) => ({
      term: tr.term,
      metric: tr.tStat !== null ? Math.abs(tr.tStat) : Math.abs(tr.stdEffect),
      significant: tr.significant,
    }))
    .sort((a, b) => a.metric - b.metric);

  const paretoFigure = {
    data: [
      {
        type: 'bar',
        orientation: 'h',
        x: paretoTerms.map((r) => r.metric),
        y: paretoTerms.map((r) => r.term),
        marker: {
          color: paretoTerms.map((r) =>
            r.significant ? t.accentCrimson : t.primaryColor
          ),
        },
        name: dfResid > 0 ? '|t-Statistic|' : '|Effect|',
        hovertemplate: '%{y}: %{x:.3f}<extra></extra>',
      } as Data,
    ],
    layout: applyThemeToLayout(
      {
        title: {
          text:
            dfResid > 0
              ? 'Pareto Chart of Standardized Effects (|t|)'
              : 'Pareto Chart of Absolute Effects (Lenth PSE)',
        },
        margin: { l: 110, r: 24, t: 44, b: 42 },
        xaxis: { title: { text: dfResid > 0 ? '|t-Statistic|' : '|Effect|' } },
        yaxis: { title: { text: '' } },
        shapes: [
          {
            type: 'line',
            x0: criticalEffectThreshold,
            x1: criticalEffectThreshold,
            y0: -0.5,
            y1: paretoTerms.length - 0.5,
            line: { color: t.accentCrimson, width: 1.8, dash: 'dash' },
          },
        ],
        annotations: [
          {
            x: criticalEffectThreshold,
            y: paretoTerms.length - 0.4,
            text: thresholdMethod,
            showarrow: false,
            xanchor: 'left',
            font: { size: 10, color: t.accentCrimson },
          },
        ],
        showlegend: false,
      },
      uiTheme
    ),
  };

  // 2. Half-Normal Probability Plot
  const sortedHalf = [...nonInterceptTerms]
    .map((tr) => ({
      term: tr.term,
      absEff: Math.abs(tr.stdEffect),
      significant: tr.significant,
    }))
    .sort((a, b) => a.absEff - b.absEff);
  const m = sortedHalf.length;
  const hnQuants = sortedHalf.map((_, i) => invNormalCdf(0.5 + 0.5 * ((i + 0.5) / m)));
  const midIdx = Math.max(0, Math.floor(m * 0.5));
  const refSlope =
    hnQuants[midIdx] > 1e-6 ? sortedHalf[midIdx].absEff / hnQuants[midIdx] : 1;

  const halfNormalFigure = {
    data: [
      {
        type: 'scatter',
        mode: 'lines',
        x: [0, Math.max(...hnQuants, 1)],
        y: [0, Math.max(...hnQuants, 1) * refSlope],
        line: { color: t.lineColor, width: 1.5, dash: 'dash' },
        name: 'Reference',
        showlegend: false,
      },
      {
        type: 'scatter',
        mode: 'markers+text',
        x: hnQuants,
        y: sortedHalf.map((s) => s.absEff),
        text: sortedHalf.map((s, idx) => (s.significant || idx >= m - 3 ? s.term : '')),
        textposition: 'top left',
        textfont: { size: 10, color: t.textColor },
        marker: {
          size: 8,
          color: sortedHalf.map((s) => (s.significant ? t.accentCrimson : t.primaryColor)),
        },
        name: 'Effects',
        hovertemplate: '%{text}<br>|Effect|: %{y:.3f}<extra></extra>',
      },
    ] as Data[],
    layout: applyThemeToLayout(
      {
        title: { text: 'Half-Normal Plot of Effects' },
        margin: { l: 55, r: 24, t: 44, b: 46 },
        xaxis: { title: { text: 'Half-Normal Quantile' } },
        yaxis: { title: { text: '|Standardized Effect|' } },
        showlegend: false,
      },
      uiTheme
    ),
  };

  // 3. Main Effects Plot (mean Y at coded Low / Mid / High per factor)
  const palette = t.paletteOverride ?? ['#1D4ED8', '#D97706', '#059669', '#DC2626'];
  const mainTraces: Data[] = [];
  factorRanges.forEach((fr, idx) => {
    const pts: Array<{ lvl: string; val: number }> = [];
    const lowRows = cleanRows.filter((r) => Number(r[fr.name]) <= fr.mid - 0.5 * fr.halfSpan);
    const midRows = cleanRows.filter((r) => Math.abs(Number(r[fr.name]) - fr.mid) <= 0.25 * fr.halfSpan);
    const highRows = cleanRows.filter((r) => Number(r[fr.name]) >= fr.mid + 0.5 * fr.halfSpan);
    if (lowRows.length > 0) {
      pts.push({
        lvl: `${fr.name} Low`,
        val: lowRows.reduce((s, r) => s + Number(r[config.responseCol!]), 0) / lowRows.length,
      });
    }
    if (midRows.length > 0) {
      pts.push({
        lvl: `${fr.name} Mid`,
        val: midRows.reduce((s, r) => s + Number(r[config.responseCol!]), 0) / midRows.length,
      });
    }
    if (highRows.length > 0) {
      pts.push({
        lvl: `${fr.name} High`,
        val: highRows.reduce((s, r) => s + Number(r[config.responseCol!]), 0) / highRows.length,
      });
    }
    mainTraces.push({
      type: 'scatter',
      mode: 'lines+markers',
      name: fr.name,
      x: pts.map((pt) => pt.lvl),
      y: pts.map((pt) => pt.val),
      line: { color: palette[idx % palette.length], width: 2 },
      marker: { size: 7 },
    });
  });

  const mainEffectsFigure = {
    data: mainTraces,
    layout: applyThemeToLayout(
      {
        title: { text: `Main Effects Plot for ${config.responseCol}` },
        margin: { l: 58, r: 20, t: 44, b: 56 },
        yaxis: { title: { text: `Mean ${config.responseCol}` } },
        xaxis: { title: { text: 'Factor Level' } },
        legend: { orientation: 'h', y: -0.22 },
      },
      uiTheme
    ),
  };

  // 4. Interaction Plot (top 2 factors by effect magnitude)
  const sortedMain = [...nonInterceptTerms]
    .filter((tr) => tr.kind === 'main')
    .sort((a, b) => Math.abs(b.stdEffect) - Math.abs(a.stdEffect));
  const fA = sortedMain[0]?.factorA ?? factors[0];
  const fB = sortedMain[1]?.factorA ?? factors[1];
  const rA = factorRanges.find((fr) => fr.name === fA)!;
  const rB = factorRanges.find((fr) => fr.name === fB)!;
  const fixedOthers: Record<string, number> = {};
  factorRanges.forEach((fr) => (fixedOthers[fr.name] = currentSettings[fr.name]));

  const interTraces: Data[] = [
    {
      type: 'scatter',
      mode: 'lines+markers',
      name: `${fB} = ${rB.min.toFixed(2)} (Low)`,
      x: [rA.min, rA.mid, rA.max],
      y: [rA.min, rA.mid, rA.max].map(
        (va) => predictAt({ ...fixedOthers, [fA]: va, [fB]: rB.min }).mean
      ),
      line: { color: t.primaryColor, width: 2.2 },
      marker: { size: 7 },
    },
    {
      type: 'scatter',
      mode: 'lines+markers',
      name: `${fB} = ${rB.max.toFixed(2)} (High)`,
      x: [rA.min, rA.mid, rA.max],
      y: [rA.min, rA.mid, rA.max].map(
        (va) => predictAt({ ...fixedOthers, [fA]: va, [fB]: rB.max }).mean
      ),
      line: { color: t.accentCrimson, width: 2.2, dash: 'dot' },
      marker: { size: 7, symbol: 'square' },
    },
  ];

  const interactionFigure = {
    data: interTraces,
    layout: applyThemeToLayout(
      {
        title: { text: `Interaction Plot: ${fA} × ${fB}` },
        margin: { l: 58, r: 20, t: 44, b: 56 },
        xaxis: { title: { text: fA } },
        yaxis: { title: { text: `Predicted ${config.responseCol}` } },
        legend: { orientation: 'h', y: -0.24 },
      },
      uiTheme
    ),
  };

  // 5. Prediction Profiler Traces (normalized 0..1 sweep across each factor)
  const profTraces: Data[] = [];
  factorRanges.forEach((fr, idx) => {
    const steps = 25;
    const normX = Array.from({ length: steps }, (_, i) => i / (steps - 1));
    const predY = normX.map((u) => {
      const rawVal = fr.min + u * (fr.max - fr.min);
      return predictAt({ ...currentSettings, [fr.name]: rawVal }).mean;
    });
    const curNorm = (currentSettings[fr.name] - fr.min) / Math.max(1e-6, fr.max - fr.min);
    profTraces.push({
      type: 'scatter',
      mode: 'lines',
      name: `${fr.name} = ${currentSettings[fr.name].toFixed(2)}`,
      x: normX.map((u) => Number((u * 100).toFixed(1))),
      y: predY,
      line: { color: palette[idx % palette.length], width: 2.4 },
    });
    profTraces.push({
      type: 'scatter',
      mode: 'markers',
      showlegend: false,
      x: [Number((curNorm * 100).toFixed(1))],
      y: [currentPred.mean],
      marker: { size: 9, color: palette[idx % palette.length], line: { color: '#fff', width: 1.5 } },
      hovertemplate: `${fr.name} = ${currentSettings[fr.name].toFixed(2)}<br>Pred: %{y:.2f}<extra></extra>`,
    });
  });

  const profilerFigure = {
    data: profTraces,
    layout: applyThemeToLayout(
      {
        title: { text: `Prediction Profiler Slices (Predicted ${config.responseCol} = ${currentPred.mean.toFixed(2)})` },
        margin: { l: 58, r: 20, t: 44, b: 56 },
        xaxis: { title: { text: 'Factor Span (% from Low to High)' }, range: [0, 100] },
        yaxis: { title: { text: config.responseCol } },
        legend: { orientation: 'h', y: -0.24 },
      },
      uiTheme
    ),
  };

  return {
    valid: true,
    nRuns: n,
    r2,
    adjR2,
    rmse,
    dfResid,
    criticalEffectThreshold,
    thresholdMethod,
    factorRanges,
    terms,
    equationStr,
    predictedAtSetting: currentPred.mean,
    predCiHalfWidth: currentPred.ciHalf,
    desirability: currentPred.desirability,
    paretoFigure,
    halfNormalFigure,
    mainEffectsFigure,
    interactionFigure,
    profilerFigure,
    predictAt,
    optimizeSettings,
  };
}

export function buildMcConfigFromDoe(
  dataset: Dataset,
  config: DoeConfig,
  analysis: DoeAnalysisResult
): McSimConfig {
  const factors: McFactorConfig[] = analysis.factorRanges.map((fr) => {
    const centerVal =
      config.factorSettings[fr.name] !== undefined
        ? config.factorSettings[fr.name]
        : fr.mid;
    const tolSd = Number(Math.max(1e-4, fr.halfSpan / 4).toFixed(4));
    return {
      id: `f-${fr.name}`,
      name: fr.name,
      dist: 'normal',
      param1: Number(centerVal.toFixed(3)),
      param2: tolSd,
      param3: Number(centerVal.toFixed(3)),
    };
  });

  return {
    mode: 'dataset_model',
    responseCol: config.responseCol ?? dataset.columns[0]?.name ?? null,
    predictorCols: analysis.factorRanges.map((fr) => fr.name),
    formula: 'x1 + x2',
    nTrials: 10000,
    seed: 1234,
    includeResidualNoise: true,
    factors,
    lsl: config.lowerBound,
    usl: config.upperBound,
  };
}

export function generateDoeRCode(dataset: Dataset, config: DoeConfig): string {
  const factors = config.factorCols.filter((f) => f && f !== config.responseCol);
  const fStr = factors.length > 0 ? factors.join(' + ') : 'X1 + X2 + X3';
  const yName = config.responseCol ?? 'yield_pct';

  if (config.designType === 'fractional_2kp') {
    return [
      'library(FrF2)',
      '',
      `# Generate 2^(${config.nFactors}-${config.fractionP}) Fractional Factorial Design`,
      `des <- FrF2(nfactors = ${config.nFactors}, nruns = ${Math.pow(2, Math.max(2, config.nFactors - config.fractionP))}, ncenter = ${config.centerPoints})`,
      'summary(des) # Displays alias structure & design resolution',
      '',
      `# Analyze fitted experimental response on ${dataset.rObjectName}`,
      `fit <- lm(${yName} ~ (${fStr})^2, data = ${dataset.rObjectName})`,
      'summary(fit)',
      'FrF2::DanielPlot(fit, half = TRUE, autolab = TRUE)',
    ].join('\n');
  }

  if (config.designType === 'ccd' || config.designType === 'box_behnken') {
    const rsmFn = config.designType === 'ccd' ? 'rsm::ccd' : 'rsm::bbd';
    return [
      'library(rsm)',
      '',
      `# Generate ${config.designType.toUpperCase()} Response Surface Design`,
      `# des <- ${rsmFn}(~ ${fStr}, n0 = ${config.centerPoints})`,
      '',
      `# Fit Second-Order Response Surface Model (FO + TWI + PQ)`,
      `rsm_fit <- rsm(${yName} ~ SO(${factors.join(', ')}), data = ${dataset.rObjectName})`,
      'summary(rsm_fit)',
      '',
      '# Canonical stationary point & contour slices',
      'canonical(rsm_fit)',
      `par(mfrow = c(1, ${Math.min(3, Math.max(1, factors.length - 1))}))`,
      `contour(rsm_fit, ~ ${factors.join(' + ')}, image = TRUE)`,
    ].join('\n');
  }

  return [
    'library(FrF2)',
    'library(ggplot2)',
    '',
    `# Full 2^${config.nFactors} Factorial Model`,
    `fit <- lm(${yName} ~ (${fStr})^2, data = ${dataset.rObjectName})`,
    'summary(fit)',
    '',
    '# Standardized Effects & Half-Normal Plot',
    'FrF2::DanielPlot(fit, half = TRUE, autolab = TRUE)',
  ].join('\n');
}
