import type { Data, Layout } from 'plotly.js';
import { Dataset, McFactorConfig, McSimConfig, UiTheme } from '../types/eda';
import { applyThemeToLayout, getThemePlotTokens } from './plotlyTheme';
import { getTCritical } from './summaryStats';

function createRng(seed: number) {
  let s = (Math.floor(seed) || 1234) >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return Math.max(1e-9, s / 4294967296);
  };
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = rng();
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function sampleFactorValue(factor: McFactorConfig, rng: () => number): number {
  const p1 = Number.isFinite(factor.param1) ? factor.param1 : 0;
  const p2 = Number.isFinite(factor.param2) ? factor.param2 : 1;
  const p3 = Number.isFinite(factor.param3) ? factor.param3 : (p1 + p2) / 2;

  switch (factor.dist) {
    case 'fixed':
      return p1;
    case 'uniform': {
      const lo = Math.min(p1, p2);
      const hi = Math.max(p1, p2);
      return lo + rng() * (hi - lo);
    }
    case 'triangular': {
      const a = Math.min(p1, p2);
      const b = Math.max(p1, p2);
      if (b === a) return a;
      const c = Math.min(b, Math.max(a, p3));
      const fc = (c - a) / (b - a);
      const u = rng();
      if (u < fc) {
        return a + Math.sqrt(u * (b - a) * (c - a));
      }
      return b - Math.sqrt((1 - u) * (b - a) * (b - c));
    }
    case 'lognormal': {
      const sd = Math.max(1e-6, Math.abs(p2));
      return Math.exp(p1 + sd * sampleStandardNormal(rng));
    }
    case 'normal':
    default: {
      const sd = Math.max(0, Math.abs(p2));
      return p1 + sd * sampleStandardNormal(rng);
    }
  }
}

// Safe recursive-descent math expression compiler (no eval / new Function)
type ExprEvaluator = (vars: Record<string, number>) => number;

function compileFormula(formulaText: string): { fn: ExprEvaluator | null; error?: string } {
  const input = formulaText.trim();
  if (!input) return { fn: null, error: 'Enter a mathematical formula (e.g. x1 + x2 - x3).' };

  const tokens: Array<{ type: 'num' | 'id' | 'op' | 'lparen' | 'rparen' | 'comma'; val: string }> = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < input.length && /[0-9.eE]/.test(input[i])) {
        if ((input[i] === 'e' || input[i] === 'E') && (input[i + 1] === '+' || input[i + 1] === '-')) {
          numStr += input[i] + input[i + 1];
          i += 2;
        } else {
          numStr += input[i];
          i++;
        }
      }
      const n = Number(numStr);
      if (!Number.isFinite(n)) return { fn: null, error: `Invalid number "${numStr}"` };
      tokens.push({ type: 'num', val: numStr });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < input.length && /[a-zA-Z0-9_.]/.test(input[i])) {
        id += input[i];
        i++;
      }
      tokens.push({ type: 'id', val: id });
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', val: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', val: ')' });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', val: ',' });
      i++;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i++;
      continue;
    }
    return { fn: null, error: `Unexpected character "${ch}"` };
  }

  let pos = 0;

  const parseExpression = (): ExprEvaluator => {
    let left = parseTerm();
    while (pos < tokens.length && tokens[pos].type === 'op' && (tokens[pos].val === '+' || tokens[pos].val === '-')) {
      const op = tokens[pos++].val;
      const right = parseTerm();
      const prevLeft = left;
      left = op === '+' ? (v) => prevLeft(v) + right(v) : (v) => prevLeft(v) - right(v);
    }
    return left;
  };

  const parseTerm = (): ExprEvaluator => {
    let left = parsePower();
    while (pos < tokens.length && tokens[pos].type === 'op' && (tokens[pos].val === '*' || tokens[pos].val === '/')) {
      const op = tokens[pos++].val;
      const right = parsePower();
      const prevLeft = left;
      left =
        op === '*'
          ? (v) => prevLeft(v) * right(v)
          : (v) => {
              const denom = right(v);
              return denom === 0 ? NaN : prevLeft(v) / denom;
            };
    }
    return left;
  };

  const parsePower = (): ExprEvaluator => {
    const base = parseUnary();
    if (pos < tokens.length && tokens[pos].type === 'op' && tokens[pos].val === '^') {
      pos++;
      const exp = parsePower();
      return (v) => Math.pow(base(v), exp(v));
    }
    return base;
  };

  const parseUnary = (): ExprEvaluator => {
    if (pos < tokens.length && tokens[pos].type === 'op' && (tokens[pos].val === '+' || tokens[pos].val === '-')) {
      const op = tokens[pos++].val;
      const inner = parseUnary();
      return op === '-' ? (v) => -inner(v) : inner;
    }
    return parsePrimary();
  };

  const parsePrimary = (): ExprEvaluator => {
    const tok = tokens[pos];
    if (!tok) throw new Error('Unexpected end of expression');

    if (tok.type === 'num') {
      pos++;
      const num = Number(tok.val);
      return () => num;
    }

    if (tok.type === 'lparen') {
      pos++;
      const expr = parseExpression();
      if (!tokens[pos] || tokens[pos].type !== 'rparen') {
        throw new Error('Missing closing parenthesis ")"');
      }
      pos++;
      return expr;
    }

    if (tok.type === 'id') {
      pos++;
      if (tokens[pos]?.type === 'lparen') {
        pos++;
        const args: ExprEvaluator[] = [];
        if (tokens[pos]?.type !== 'rparen') {
          args.push(parseExpression());
          while (tokens[pos]?.type === 'comma') {
            pos++;
            args.push(parseExpression());
          }
        }
        if (!tokens[pos] || tokens[pos].type !== 'rparen') {
          throw new Error(`Missing ")" after function ${tok.val}`);
        }
        pos++;
        const fnName = tok.val.toLowerCase();
        return (v) => {
          const vals = args.map((a) => a(v));
          switch (fnName) {
            case 'sqrt':
              return Math.sqrt(vals[0]);
            case 'abs':
              return Math.abs(vals[0]);
            case 'log':
            case 'ln':
              return Math.log(vals[0]);
            case 'exp':
              return Math.exp(vals[0]);
            case 'sin':
              return Math.sin(vals[0]);
            case 'cos':
              return Math.cos(vals[0]);
            case 'min':
              return Math.min(...vals);
            case 'max':
              return Math.max(...vals);
            default:
              return NaN;
          }
        };
      }
      const varName = tok.val;
      return (v) => (varName in v ? v[varName] : varName === 'pi' ? Math.PI : NaN);
    }

    throw new Error(`Unexpected token "${tok.val}"`);
  };

  try {
    const compiled = parseExpression();
    if (pos < tokens.length) {
      return { fn: null, error: `Unexpected token "${tokens[pos].val}"` };
    }
    return { fn: compiled };
  } catch (err) {
    return {
      fn: null,
      error: err instanceof Error ? err.message : 'Invalid mathematical expression',
    };
  }
}

export interface OlsModelFit {
  response: string;
  predictors: string[];
  intercept: number;
  coefficients: Record<string, number>;
  rSquared: number;
  rmse: number;
  nObs: number;
}

export function fitOlsRegression(
  dataset: Dataset,
  responseCol: string,
  predictorCols: string[]
): { fit: OlsModelFit | null; error?: string } {
  if (predictorCols.length === 0) {
    return { fit: null, error: 'Add at least one numeric predictor factor (X).' };
  }

  const X: number[][] = [];
  const y: number[] = [];

  for (const row of dataset.rows) {
    const yv = Number(row[responseCol]);
    if (row[responseCol] === null || row[responseCol] === undefined || !Number.isFinite(yv)) {
      continue;
    }
    const xRow: number[] = [1];
    let valid = true;
    for (const p of predictorCols) {
      const xv = Number(row[p]);
      if (row[p] === null || row[p] === undefined || !Number.isFinite(xv)) {
        valid = false;
        break;
      }
      xRow.push(xv);
    }
    if (valid) {
      X.push(xRow);
      y.push(yv);
    }
  }

  const n = X.length;
  const k = predictorCols.length + 1;
  if (n <= k) {
    return {
      fit: null,
      error: `Need more complete numeric observations (${n}) than model parameters (${k}).`,
    };
  }

  // Normal equations: (X^T X + ridge) beta = X^T y
  const A: number[][] = Array.from({ length: k }, () => Array(k + 1).fill(0));
  for (let i = 0; i < n; i++) {
    for (let r = 0; r < k; r++) {
      for (let c = 0; c < k; c++) {
        A[r][c] += X[i][r] * X[i][c];
      }
      A[r][k] += X[i][r] * y[i];
    }
  }
  for (let d = 0; d < k; d++) {
    A[d][d] += 1e-9;
  }

  // Gauss-Jordan elimination
  for (let col = 0; col < k; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < k; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[pivotRow][col])) pivotRow = r;
    }
    [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
    const pivot = A[col][col];
    if (Math.abs(pivot) < 1e-12) {
      return { fit: null, error: 'Predictors are collinear; remove duplicate columns.' };
    }
    for (let c = col; c <= k; c++) A[col][c] /= pivot;
    for (let r = 0; r < k; r++) {
      if (r === col) continue;
      const factor = A[r][col];
      for (let c = col; c <= k; c++) {
        A[r][c] -= factor * A[col][c];
      }
    }
  }

  const beta = A.map((row) => row[k]);
  const meanY = y.reduce((a, b) => a + b, 0) / n;
  let sse = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    let pred = 0;
    for (let c = 0; c < k; c++) pred += X[i][c] * beta[c];
    sse += (y[i] - pred) ** 2;
    sst += (y[i] - meanY) ** 2;
  }

  const rSquared = sst > 0 ? Math.max(0, 1 - sse / sst) : 0;
  const rmse = Math.sqrt(sse / Math.max(1, n - k));

  const coefficients: Record<string, number> = {};
  predictorCols.forEach((p, idx) => {
    coefficients[p] = beta[idx + 1];
  });

  return {
    fit: {
      response: responseCol,
      predictors: predictorCols,
      intercept: beta[0],
      coefficients,
      rSquared,
      rmse,
      nObs: n,
    },
  };
}

export interface McSensitivityItem {
  name: string;
  correlation: number;
  varianceSharePct: number;
}

export interface McSimulationResult {
  valid: boolean;
  error?: string;
  modelFit: OlsModelFit | null;
  nTrials: number;
  mean: number;
  sd: number;
  mcSe: number;
  meanCi95Lower: number;
  meanCi95Upper: number;
  min: number;
  p05: number;
  median: number;
  p95: number;
  max: number;
  lsl: number | null;
  usl: number | null;
  pctBelowLsl: number | null;
  pctAboveUsl: number | null;
  pctTotalOos: number | null;
  ppmOos: number | null;
  simulatedCpk: number | null;
  sensitivity: McSensitivityItem[];
  distFigure: { data: Data[]; layout: Partial<Layout> };
  tornadoFigure: { data: Data[]; layout: Partial<Layout> };
}

export function runMonteCarloSimulation(
  dataset: Dataset,
  config: McSimConfig,
  uiTheme: UiTheme = 'light'
): McSimulationResult {
  const tokens = getThemePlotTokens(uiTheme);
  const emptyResult = (error: string, modelFit: OlsModelFit | null = null): McSimulationResult => ({
    valid: false,
    error,
    modelFit,
    nTrials: config.nTrials,
    mean: 0,
    sd: 0,
    mcSe: 0,
    meanCi95Lower: 0,
    meanCi95Upper: 0,
    min: 0,
    p05: 0,
    median: 0,
    p95: 0,
    max: 0,
    lsl: null,
    usl: null,
    pctBelowLsl: null,
    pctAboveUsl: null,
    pctTotalOos: null,
    ppmOos: null,
    simulatedCpk: null,
    sensitivity: [],
    distFigure: { data: [], layout: { paper_bgcolor: tokens.paperBg, plot_bgcolor: tokens.plotBg } },
    tornadoFigure: { data: [], layout: { paper_bgcolor: tokens.paperBg, plot_bgcolor: tokens.plotBg } },
  });

  let modelFit: OlsModelFit | null = null;
  let customFn: ExprEvaluator | null = null;

  if (config.mode === 'dataset_model') {
    if (!config.responseCol) {
      return emptyResult('Drag or select a numeric Response (Y) column.');
    }
    const res = fitOlsRegression(dataset, config.responseCol, config.predictorCols);
    if (!res.fit) {
      return emptyResult(res.error ?? 'Could not fit regression model.');
    }
    modelFit = res.fit;
  } else {
    const compiled = compileFormula(config.formula);
    if (!compiled.fn) {
      return emptyResult(compiled.error ?? 'Invalid formula.');
    }
    customFn = compiled.fn;
  }

  const rng = createRng(config.seed);
  const nTrials = Math.min(50000, Math.max(200, config.nTrials));
  const activeFactors =
    config.mode === 'dataset_model'
      ? config.factors.filter((f) => config.predictorCols.includes(f.name))
      : config.factors;

  const factorSamples: Record<string, number[]> = {};
  activeFactors.forEach((f) => {
    factorSamples[f.name] = new Array(nTrials);
  });

  const outputs: number[] = [];
  const rowVars: Record<string, number> = {};

  for (let t = 0; t < nTrials; t++) {
    for (let fIdx = 0; fIdx < activeFactors.length; fIdx++) {
      const f = activeFactors[fIdx];
      const val = sampleFactorValue(f, rng);
      factorSamples[f.name][t] = val;
      rowVars[f.name] = val;
    }

    let yVal = NaN;
    if (config.mode === 'dataset_model' && modelFit) {
      yVal = modelFit.intercept;
      for (const p of modelFit.predictors) {
        yVal += modelFit.coefficients[p] * (rowVars[p] ?? 0);
      }
      if (config.includeResidualNoise) {
        yVal += modelFit.rmse * sampleStandardNormal(rng);
      }
    } else if (customFn) {
      yVal = customFn(rowVars);
    }

    if (Number.isFinite(yVal)) {
      outputs.push(yVal);
    }
  }

  if (outputs.length < 10) {
    return emptyResult(
      'Simulation produced too few finite outputs. Check formula variables and parameters.',
      modelFit
    );
  }

  const nValid = outputs.length;
  const sorted = [...outputs].sort((a, b) => a - b);
  const mean = outputs.reduce((a, b) => a + b, 0) / nValid;
  const sd = Math.sqrt(
    outputs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, nValid - 1)
  );
  const mcSe = nValid > 0 ? sd / Math.sqrt(nValid) : 0;
  const mcMargin = nValid > 1 ? getTCritical(nValid - 1, 0.95) * mcSe : 0;
  const meanCi95Lower = mean - mcMargin;
  const meanCi95Upper = mean + mcMargin;
  const min = sorted[0];
  const max = sorted[nValid - 1];
  const p05 = sorted[Math.floor(0.05 * (nValid - 1))];
  const median = sorted[Math.floor(0.5 * (nValid - 1))];
  const p95 = sorted[Math.floor(0.95 * (nValid - 1))];

  const lsl =
    config.lsl.trim() !== '' && Number.isFinite(Number(config.lsl))
      ? Number(config.lsl)
      : null;
  const usl =
    config.usl.trim() !== '' && Number.isFinite(Number(config.usl))
      ? Number(config.usl)
      : null;

  const pctBelowLsl =
    lsl !== null ? (outputs.filter((v) => v < lsl).length / nValid) * 100 : null;
  const pctAboveUsl =
    usl !== null ? (outputs.filter((v) => v > usl).length / nValid) * 100 : null;
  const pctTotalOos =
    lsl !== null || usl !== null ? (pctBelowLsl ?? 0) + (pctAboveUsl ?? 0) : null;
  const ppmOos = pctTotalOos !== null ? pctTotalOos * 10000 : null;

  let simulatedCpk: number | null = null;
  if (sd > 0 && (lsl !== null || usl !== null)) {
    const cpl = lsl !== null ? (mean - lsl) / (3 * sd) : null;
    const cpu = usl !== null ? (usl - mean) / (3 * sd) : null;
    simulatedCpk =
      cpl !== null && cpu !== null ? Math.min(cpl, cpu) : cpl ?? cpu;
  }

  // Sensitivity / Variance Contribution via Pearson R^2
  const rawCorrs = activeFactors.map((f) => {
    const xs = factorSamples[f.name];
    if (f.dist === 'fixed') return { name: f.name, corr: 0 };
    const mx = xs.slice(0, nValid).reduce((a, b) => a + b, 0) / nValid;
    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    for (let i = 0; i < nValid; i++) {
      const dx = xs[i] - mx;
      const dy = outputs[i] - mean;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    const denom = Math.sqrt(sxx * syy);
    const corr = denom > 0 ? sxy / denom : 0;
    return { name: f.name, corr };
  });

  const sumR2 = rawCorrs.reduce((acc, c) => acc + c.corr * c.corr, 0) || 1;
  const sensitivity: McSensitivityItem[] = rawCorrs
    .map((c) => ({
      name: c.name,
      correlation: c.corr,
      varianceSharePct: ((c.corr * c.corr) / sumR2) * 100,
    }))
    .sort((a, b) => b.varianceSharePct - a.varianceSharePct);

  // Build Distribution Plotly Figure
  const inSpecVals = outputs.filter(
    (v) => (lsl === null || v >= lsl) && (usl === null || v <= usl)
  );
  const oosVals = outputs.filter(
    (v) => (lsl !== null && v < lsl) || (usl !== null && v > usl)
  );

  const distTraces: Data[] = [
    {
      type: 'histogram',
      x: inSpecVals,
      name: 'In Spec',
      nbinsx: 45,
      opacity: 0.82,
      marker: {
        color: tokens.primaryColor,
        line: { color: tokens.paperBg, width: 0.6 },
      },
    } as Data,
  ];

  if (oosVals.length > 0) {
    distTraces.push({
      type: 'histogram',
      x: oosVals,
      name: 'Out of Spec',
      nbinsx: 45,
      opacity: 0.85,
      marker: {
        color: tokens.accentCrimson,
        line: { color: tokens.paperBg, width: 0.6 },
      },
    } as Data);
  }

  const shapes: NonNullable<Layout['shapes']> = [];
  const annotations: NonNullable<Layout['annotations']> = [];

  if (lsl !== null) {
    shapes.push({
      type: 'line',
      x0: lsl,
      x1: lsl,
      y0: 0,
      y1: 1,
      yref: 'paper',
      line: { color: tokens.accentCrimson, width: 2, dash: 'dash' },
    });
    annotations.push({
      x: lsl,
      y: 1.02,
      yref: 'paper',
      text: `LSL (${lsl})`,
      showarrow: false,
      font: { size: 11, color: tokens.accentCrimson },
    });
  }

  if (usl !== null) {
    shapes.push({
      type: 'line',
      x0: usl,
      x1: usl,
      y0: 0,
      y1: 1,
      yref: 'paper',
      line: { color: tokens.accentCrimson, width: 2, dash: 'dash' },
    });
    annotations.push({
      x: usl,
      y: 1.02,
      yref: 'paper',
      text: `USL (${usl})`,
      showarrow: false,
      font: { size: 11, color: tokens.accentCrimson },
    });
  }

  const targetTitle =
    config.mode === 'dataset_model' && modelFit
      ? `Monte Carlo Simulation: ${modelFit.response} (N = ${nValid.toLocaleString()})`
      : `Monte Carlo Simulation: ${config.formula} (N = ${nValid.toLocaleString()})`;

  const distLayout: Partial<Layout> = {
    title: {
      text: targetTitle,
      font: { family: 'Plus Jakarta Sans, sans-serif', size: 14, color: '#0F172A' },
      x: 0.02,
      xanchor: 'left',
    },
    barmode: 'overlay',
    paper_bgcolor: '#FFFFFF',
    plot_bgcolor: '#FFFFFF',
    font: { family: 'Plus Jakarta Sans, sans-serif', size: 12, color: '#334155' },
    margin: { l: 56, r: 24, t: 48, b: 48 },
    xaxis: {
      title: {
        text: config.mode === 'dataset_model' ? config.responseCol ?? 'Output' : 'Simulated Output',
      },
      showgrid: true,
      gridcolor: '#F1F5F9',
    },
    yaxis: {
      title: { text: 'Trial Count' },
      showgrid: true,
      gridcolor: '#F1F5F9',
    },
    legend: { orientation: 'h', y: -0.22, x: 0, font: { size: 11 } },
    shapes,
    annotations,
    autosize: true,
  };

  // Build Sensitivity Tornado Chart
  const revSens = [...sensitivity].reverse();
  const tornadoTraces: Data[] = [
    {
      type: 'bar',
      orientation: 'h',
      y: revSens.map((s) => s.name),
      x: revSens.map((s) => Number(s.varianceSharePct.toFixed(1))),
      marker: {
        color: revSens.map((s) =>
          s.correlation >= 0 ? tokens.primaryColor : tokens.accentAmber
        ),
      },
      text: revSens.map(
        (s) => `${s.varianceSharePct.toFixed(1)}% (r = ${s.correlation.toFixed(2)})`
      ),
      textposition: 'auto',
      hovertemplate: '%{y}<br>Variance Share: %{x:.1f}%<extra></extra>',
    },
  ];

  const tornadoLayout: Partial<Layout> = {
    title: {
      text: 'Sensitivity: % Contribution to Output Variance',
      font: { family: 'Plus Jakarta Sans, sans-serif', size: 13, color: '#0F172A' },
      x: 0.02,
      xanchor: 'left',
    },
    paper_bgcolor: '#FFFFFF',
    plot_bgcolor: '#FFFFFF',
    font: { family: 'Plus Jakarta Sans, sans-serif', size: 11, color: '#334155' },
    margin: { l: 110, r: 24, t: 42, b: 42 },
    xaxis: {
      title: { text: 'Variance Contribution (%)' },
      range: [0, 105],
      showgrid: true,
      gridcolor: '#F1F5F9',
    },
    yaxis: { automargin: true },
    autosize: true,
  };

  return {
    valid: true,
    modelFit,
    nTrials: nValid,
    mean,
    sd,
    mcSe,
    meanCi95Lower,
    meanCi95Upper,
    min,
    p05,
    median,
    p95,
    max,
    lsl,
    usl,
    pctBelowLsl,
    pctAboveUsl,
    pctTotalOos,
    ppmOos,
    simulatedCpk,
    sensitivity,
    distFigure: { data: distTraces, layout: applyThemeToLayout(distLayout, uiTheme) },
    tornadoFigure: { data: tornadoTraces, layout: applyThemeToLayout(tornadoLayout, uiTheme) },
  };
}

function rSampleCall(factor: McFactorConfig, nVar: string): string {
  switch (factor.dist) {
    case 'fixed':
      return `rep(${factor.param1}, ${nVar})`;
    case 'uniform':
      return `runif(${nVar}, min = ${Math.min(factor.param1, factor.param2)}, max = ${Math.max(
        factor.param1,
        factor.param2
      )})`;
    case 'lognormal':
      return `rlnorm(${nVar}, meanlog = ${factor.param1}, sdlog = ${Math.abs(factor.param2)})`;
    case 'triangular': {
      const a = Math.min(factor.param1, factor.param2);
      const b = Math.max(factor.param1, factor.param2);
      const c = Math.min(b, Math.max(a, factor.param3));
      return `{ u <- runif(${nVar}); fc <- (${c} - ${a}) / (${b} - ${a}); ifelse(u < fc, ${a} + sqrt(u * (${b} - ${a}) * (${c} - ${a})), ${b} - sqrt((1 - u) * (${b} - ${a}) * (${b} - ${c}))) }`;
    }
    case 'normal':
    default:
      return `rnorm(${nVar}, mean = ${factor.param1}, sd = ${Math.abs(factor.param2)})`;
  }
}

export function generateMcRCode(
  dataset: Dataset,
  config: McSimConfig,
  modelFit: OlsModelFit | null
): string {
  const lines: string[] = [
    'library(ggplot2)',
    'library(plotly)',
    '',
    `set.seed(${config.seed})`,
    `n_trials <- ${config.nTrials}`,
    '',
  ];

  const activeFactors =
    config.mode === 'dataset_model'
      ? config.factors.filter((f) => config.predictorCols.includes(f.name))
      : config.factors;

  if (config.mode === 'dataset_model' && config.responseCol && config.predictorCols.length > 0) {
    lines.push(
      `fit <- lm(${config.responseCol} ~ ${config.predictorCols.join(' + ')}, data = ${
        dataset.rObjectName
      })`
    );
    lines.push('summary(fit)');
    lines.push('');
    lines.push('sim_inputs <- data.frame(');
    activeFactors.forEach((f, idx) => {
      const comma = idx < activeFactors.length - 1 ? ',' : '';
      lines.push(`  ${f.name} = ${rSampleCall(f, 'n_trials')}${comma}`);
    });
    lines.push(')');
    lines.push('');
    lines.push('sim_y <- predict(fit, newdata = sim_inputs)');
    if (config.includeResidualNoise && modelFit) {
      lines.push('sim_y <- sim_y + rnorm(n_trials, mean = 0, sd = summary(fit)$sigma)');
    }
  } else {
    activeFactors.forEach((f) => {
      lines.push(`${f.name} <- ${rSampleCall(f, 'n_trials')}`);
    });
    lines.push('');
    const exprR = config.formula.trim().replace(/\^/g, '^');
    lines.push(`sim_y <- ${exprR}`);
  }

  lines.push('');
  lines.push('sim_df <- data.frame(output = sim_y)');

  const lsl = config.lsl.trim();
  const usl = config.usl.trim();
  if (lsl !== '' || usl !== '') {
    lines.push('');
    if (lsl !== '') lines.push(`lsl <- ${lsl}`);
    if (usl !== '') lines.push(`usl <- ${usl}`);
    const conds: string[] = [];
    if (lsl !== '') conds.push('sim_y < lsl');
    if (usl !== '') conds.push('sim_y > usl');
    lines.push(`oos_rate <- mean(${conds.join(' | ')})`);
    lines.push('cat(sprintf("Out-of-Spec: %.2f%% (%.0f PPM)\\n", oos_rate * 100, oos_rate * 1e6))');
  }

  lines.push('');
  lines.push('p <- ggplot(sim_df, aes(x = output)) +');
  lines.push('  geom_histogram(bins = 45, fill = "#1D4ED8", color = "white", alpha = 0.8) +');
  if (lsl !== '') {
    lines.push(`  geom_vline(xintercept = ${lsl}, color = "#DC2626", linetype = "dashed") +`);
  }
  if (usl !== '') {
    lines.push(`  geom_vline(xintercept = ${usl}, color = "#DC2626", linetype = "dashed") +`);
  }
  lines.push('  labs(title = "Monte Carlo Output Distribution", x = "Simulated Output", y = "Count") +');
  lines.push('  theme_minimal()');
  lines.push('');
  lines.push('ggplotly(p)');

  return lines.join('\n');
}
