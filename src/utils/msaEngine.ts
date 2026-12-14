import type { Data, Layout } from 'plotly.js';
import { Dataset, MsaConfig, UiTheme } from '../types/eda';
import { applyThemeToLayout, getThemePlotTokens } from './plotlyTheme';

export interface AnovaRow {
  source: string;
  df: number;
  ss: number;
  ms: number;
  fValue: number | null;
  pValue: number | null;
}

export interface VarianceComponentRow {
  source: string;
  varComp: number;
  pctContribution: number;
  stdDev: number;
  studyVar: number;
  pctStudyVar: number;
  pctTolerance: number | null;
}

export interface GageRrResult {
  valid: boolean;
  error?: string;
  studyType: 'crossed' | 'nested';
  nObs: number;
  nParts: number;
  nOperators: number;
  replicatesAvg: number;
  interactionPooled: boolean;
  anovaRows: AnovaRow[];
  varCompRows: VarianceComponentRow[];
  grrPctStudyVar: number;
  grrPctTolerance: number | null;
  grrPctContribution: number;
  ndc: number;
  status: 'Acceptable' | 'Marginal' | 'Unacceptable';
  tolerance: number | null;
  componentsFigure: { data: Data[]; layout: Partial<Layout> };
  xbarByOpFigure: { data: Data[]; layout: Partial<Layout> };
  rByOpFigure: { data: Data[]; layout: Partial<Layout> };
  interactionFigure: { data: Data[]; layout: Partial<Layout> };
}

export interface AppraiserAgreementRow {
  appraiser: string;
  nParts: number;
  nTrials: number;
  withinAgreePct: number;
  withinKappa: number;
  vsStandardPct: number | null;
  vsStandardKappa: number | null;
  vsStandardCiLow: number | null;
  vsStandardCiHigh: number | null;
}

export interface AttributeAgreementResult {
  valid: boolean;
  error?: string;
  nParts: number;
  nAppraisers: number;
  hasReference: boolean;
  appraisers: AppraiserAgreementRow[];
  betweenAppraisersPct: number;
  betweenFleissKappa: number;
  allVsStandardPct: number | null;
  allVsStandardKappa: number | null;
  agreementFigure: { data: Data[]; layout: Partial<Layout> };
}

function getNumeric(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

// Lanczos log-gamma for exact F-distribution p-values
function gammaLn(z: number): number {
  const g = 7;
  const c = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - gammaLn(1 - z);
  }
  const zm = z - 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) {
    x += c[i] / (zm + i);
  }
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function betaCf(a: number, b: number, x: number): number {
  const maxIter = 200;
  const eps = 3e-12;
  const fpMin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

function regularizedBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    gammaLn(a + b) - gammaLn(a) - gammaLn(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaCf(a, b, x)) / a;
  }
  return 1 - (bt * betaCf(b, a, 1 - x)) / b;
}

function fDistPValue(f: number, df1: number, df2: number): number | null {
  if (!Number.isFinite(f) || f < 0 || df1 <= 0 || df2 <= 0) return null;
  if (f === 0) return 1;
  const x = df2 / (df2 + df1 * f);
  return Math.max(0, Math.min(1, regularizedBeta(df2 / 2, df1 / 2, x)));
}

const A2_CONST: Record<number, number> = {
  2: 1.88,
  3: 1.023,
  4: 0.729,
  5: 0.577,
  6: 0.483,
  7: 0.419,
  8: 0.373,
  9: 0.337,
  10: 0.308,
};

const D4_CONST: Record<number, number> = {
  2: 3.267,
  3: 2.574,
  4: 2.282,
  5: 2.114,
  6: 2.004,
  7: 1.924,
  8: 1.864,
  9: 1.816,
  10: 1.777,
};

function emptyFig(): { data: Data[]; layout: Partial<Layout> } {
  return { data: [], layout: {} };
}

export function computeGageRrAnalysis(
  dataset: Dataset,
  config: MsaConfig,
  uiTheme: UiTheme = 'light'
): GageRrResult {
  const baseInvalid = (error: string): GageRrResult => ({
    valid: false,
    error,
    studyType: config.studyType,
    nObs: 0,
    nParts: 0,
    nOperators: 0,
    replicatesAvg: 0,
    interactionPooled: false,
    anovaRows: [],
    varCompRows: [],
    grrPctStudyVar: 0,
    grrPctTolerance: null,
    grrPctContribution: 0,
    ndc: 1,
    status: 'Unacceptable',
    tolerance: null,
    componentsFigure: emptyFig(),
    xbarByOpFigure: emptyFig(),
    rByOpFigure: emptyFig(),
    interactionFigure: emptyFig(),
  });

  if (!config.partCol || !config.operatorCol || !config.measureCol) {
    return baseInvalid('Assign Part, Operator, and Measurement columns to compute Gage R&R.');
  }

  interface Obs {
    part: string;
    op: string;
    y: number;
  }

  const obs: Obs[] = [];
  dataset.rows.forEach((row) => {
    const p = row[config.partCol!];
    const o = row[config.operatorCol!];
    const y = getNumeric(row[config.measureCol!]);
    if (p === null || p === undefined || p === '' || o === null || o === undefined || o === '' || y === null) {
      return;
    }
    obs.push({ part: String(p), op: String(o), y });
  });

  if (obs.length < 6) {
    return baseInvalid('At least 6 valid Gage R&R measurements are required.');
  }

  const partLevels = Array.from(new Set(obs.map((d) => d.part)));
  const opLevels = Array.from(new Set(obs.map((d) => d.op)));
  const a = partLevels.length;
  const b = opLevels.length;

  if (a < 2 || b < 2) {
    return baseInvalid('Gage R&R requires at least 2 distinct Parts and 2 distinct Operators.');
  }

  const N = obs.length;
  const grandMean = obs.reduce((s, d) => s + d.y, 0) / N;

  // Group by cell (op, part)
  const cellMap = new Map<string, number[]>();
  const opMap = new Map<string, number[]>();
  const partMap = new Map<string, number[]>();

  obs.forEach((d) => {
    const ck = `${d.op}__||__${d.part}`;
    if (!cellMap.has(ck)) cellMap.set(ck, []);
    cellMap.get(ck)!.push(d.y);

    if (!opMap.has(d.op)) opMap.set(d.op, []);
    opMap.get(d.op)!.push(d.y);

    if (!partMap.has(d.part)) partMap.set(d.part, []);
    partMap.get(d.part)!.push(d.y);
  });

  const ssTotal = obs.reduce((s, d) => s + (d.y - grandMean) ** 2, 0);

  let ssRepeat = 0;
  cellMap.forEach((vals) => {
    const m = vals.reduce((s, v) => s + v, 0) / vals.length;
    vals.forEach((v) => {
      ssRepeat += (v - m) ** 2;
    });
  });

  const dfRepeatRaw = Math.max(1, N - cellMap.size);
  const replicatesAvg = N / Math.max(1, cellMap.size);

  let anovaRows: AnovaRow[] = [];
  let varRepeat = 0;
  let varOperator = 0;
  let varInteraction = 0;
  let varPart = 0;
  let interactionPooled = false;

  if (config.studyType === 'crossed') {
    let ssPart = 0;
    partMap.forEach((vals) => {
      const m = vals.reduce((s, v) => s + v, 0) / vals.length;
      ssPart += vals.length * (m - grandMean) ** 2;
    });

    let ssOp = 0;
    opMap.forEach((vals) => {
      const m = vals.reduce((s, v) => s + v, 0) / vals.length;
      ssOp += vals.length * (m - grandMean) ** 2;
    });

    const ssBetweenCells = Array.from(cellMap.values()).reduce((acc, vals) => {
      const m = vals.reduce((s, v) => s + v, 0) / vals.length;
      return acc + vals.length * (m - grandMean) ** 2;
    }, 0);

    const ssInter = Math.max(0, ssBetweenCells - ssPart - ssOp);
    const dfPart = Math.max(1, a - 1);
    const dfOp = Math.max(1, b - 1);
    const dfInter = Math.max(1, dfPart * dfOp);

    const msPart = ssPart / dfPart;
    const msOp = ssOp / dfOp;
    const msInter = ssInter / dfInter;
    const msRepeatRaw = ssRepeat / dfRepeatRaw;

    const fInter = msRepeatRaw > 0 ? msInter / msRepeatRaw : null;
    const pInter = fInter !== null ? fDistPValue(fInter, dfInter, dfRepeatRaw) : null;

    const shouldPool =
      config.poolInteraction && (pInter === null || pInter > config.alphaPool);

    if (shouldPool) {
      interactionPooled = true;
      const dfErrPooled = dfRepeatRaw + dfInter;
      const ssErrPooled = ssRepeat + ssInter;
      const msErrPooled = ssErrPooled / Math.max(1, dfErrPooled);

      const fPart = msErrPooled > 0 ? msPart / msErrPooled : null;
      const fOp = msErrPooled > 0 ? msOp / msErrPooled : null;

      anovaRows = [
        {
          source: config.partCol,
          df: dfPart,
          ss: ssPart,
          ms: msPart,
          fValue: fPart,
          pValue: fPart !== null ? fDistPValue(fPart, dfPart, dfErrPooled) : null,
        },
        {
          source: config.operatorCol,
          df: dfOp,
          ss: ssOp,
          ms: msOp,
          fValue: fOp,
          pValue: fOp !== null ? fDistPValue(fOp, dfOp, dfErrPooled) : null,
        },
        {
          source: 'Repeatability (Pooled)',
          df: dfErrPooled,
          ss: ssErrPooled,
          ms: msErrPooled,
          fValue: null,
          pValue: null,
        },
        {
          source: 'Total',
          df: N - 1,
          ss: ssTotal,
          ms: ssTotal / Math.max(1, N - 1),
          fValue: null,
          pValue: null,
        },
      ];

      varRepeat = msErrPooled;
      varInteraction = 0;
      varOperator = Math.max(0, (msOp - msErrPooled) / (a * replicatesAvg));
      varPart = Math.max(0, (msPart - msErrPooled) / (b * replicatesAvg));
    } else {
      const fPart = msInter > 0 ? msPart / msInter : null;
      const fOp = msInter > 0 ? msOp / msInter : null;

      anovaRows = [
        {
          source: config.partCol,
          df: dfPart,
          ss: ssPart,
          ms: msPart,
          fValue: fPart,
          pValue: fPart !== null ? fDistPValue(fPart, dfPart, dfInter) : null,
        },
        {
          source: config.operatorCol,
          df: dfOp,
          ss: ssOp,
          ms: msOp,
          fValue: fOp,
          pValue: fOp !== null ? fDistPValue(fOp, dfOp, dfInter) : null,
        },
        {
          source: `${config.partCol} × ${config.operatorCol}`,
          df: dfInter,
          ss: ssInter,
          ms: msInter,
          fValue: fInter,
          pValue: pInter,
        },
        {
          source: 'Repeatability',
          df: dfRepeatRaw,
          ss: ssRepeat,
          ms: msRepeatRaw,
          fValue: null,
          pValue: null,
        },
        {
          source: 'Total',
          df: N - 1,
          ss: ssTotal,
          ms: ssTotal / Math.max(1, N - 1),
          fValue: null,
          pValue: null,
        },
      ];

      varRepeat = msRepeatRaw;
      varInteraction = Math.max(0, (msInter - msRepeatRaw) / replicatesAvg);
      varOperator = Math.max(0, (msOp - msInter) / (a * replicatesAvg));
      varPart = Math.max(0, (msPart - msInter) / (b * replicatesAvg));
    }
  } else {
    // Nested Gage R&R: Part(Operator)
    let ssOp = 0;
    opMap.forEach((vals) => {
      const m = vals.reduce((s, v) => s + v, 0) / vals.length;
      ssOp += vals.length * (m - grandMean) ** 2;
    });

    let ssPartInOp = 0;
    cellMap.forEach((vals, key) => {
      const opName = key.split('__||__')[0];
      const opVals = opMap.get(opName)!;
      const opMean = opVals.reduce((s, v) => s + v, 0) / opVals.length;
      const cellMean = vals.reduce((s, v) => s + v, 0) / vals.length;
      ssPartInOp += vals.length * (cellMean - opMean) ** 2;
    });

    const dfOp = Math.max(1, b - 1);
    const dfPartInOp = Math.max(1, cellMap.size - b);
    const msOp = ssOp / dfOp;
    const msPartInOp = ssPartInOp / dfPartInOp;
    const msRepeat = ssRepeat / dfRepeatRaw;

    const fOp = msPartInOp > 0 ? msOp / msPartInOp : null;
    const fPart = msRepeat > 0 ? msPartInOp / msRepeat : null;

    anovaRows = [
      {
        source: config.operatorCol,
        df: dfOp,
        ss: ssOp,
        ms: msOp,
        fValue: fOp,
        pValue: fOp !== null ? fDistPValue(fOp, dfOp, dfPartInOp) : null,
      },
      {
        source: `${config.partCol}(${config.operatorCol})`,
        df: dfPartInOp,
        ss: ssPartInOp,
        ms: msPartInOp,
        fValue: fPart,
        pValue: fPart !== null ? fDistPValue(fPart, dfPartInOp, dfRepeatRaw) : null,
      },
      {
        source: 'Repeatability',
        df: dfRepeatRaw,
        ss: ssRepeat,
        ms: msRepeat,
        fValue: null,
        pValue: null,
      },
      {
        source: 'Total',
        df: N - 1,
        ss: ssTotal,
        ms: ssTotal / Math.max(1, N - 1),
        fValue: null,
        pValue: null,
      },
    ];

    const avgPartsPerOp = cellMap.size / b;
    varRepeat = msRepeat;
    varPart = Math.max(0, (msPartInOp - msRepeat) / replicatesAvg);
    varOperator = Math.max(0, (msOp - msPartInOp) / (avgPartsPerOp * replicatesAvg));
    varInteraction = 0;
  }

  const varRepro = varOperator + varInteraction;
  const varGrr = varRepeat + varRepro;
  const varTotal = Math.max(1e-12, varGrr + varPart);
  const sdTotal = Math.sqrt(varTotal);

  const lslNum = getNumeric(config.lsl);
  const uslNum = getNumeric(config.usl);
  const tolerance =
    lslNum !== null && uslNum !== null && uslNum > lslNum ? uslNum - lslNum : null;
  const kSigma = config.studyVarMultiplier;

  const makeVarRow = (source: string, v: number): VarianceComponentRow => {
    const sd = Math.sqrt(Math.max(0, v));
    const sv = kSigma * sd;
    return {
      source,
      varComp: v,
      pctContribution: (v / varTotal) * 100,
      stdDev: sd,
      studyVar: sv,
      pctStudyVar: (sd / sdTotal) * 100,
      pctTolerance: tolerance !== null ? (sv / tolerance) * 100 : null,
    };
  };

  const varCompRows: VarianceComponentRow[] = [
    makeVarRow('Total Gage R&R', varGrr),
    makeVarRow('  Repeatability', varRepeat),
    makeVarRow('  Reproducibility', varRepro),
    makeVarRow(`    ${config.operatorCol}`, varOperator),
    ...(config.studyType === 'crossed' && !interactionPooled
      ? [makeVarRow(`    ${config.partCol} × ${config.operatorCol}`, varInteraction)]
      : []),
    makeVarRow('Part-to-Part', varPart),
    makeVarRow('Total Variation', varTotal),
  ];

  const grrSd = Math.sqrt(varGrr);
  const partSd = Math.sqrt(varPart);
  const grrPctStudyVar = (grrSd / sdTotal) * 100;
  const grrPctContribution = (varGrr / varTotal) * 100;
  const grrPctTolerance =
    tolerance !== null ? ((kSigma * grrSd) / tolerance) * 100 : null;
  const ndc =
    grrSd > 0 ? Math.max(1, Math.floor(1.41 * (partSd / grrSd))) : 99;

  const status: GageRrResult['status'] =
    grrPctStudyVar < 10
      ? 'Acceptable'
      : grrPctStudyVar <= 30
      ? 'Marginal'
      : 'Unacceptable';

  const t = getThemePlotTokens(uiTheme);
  const palette = t.paletteOverride ?? ['#0072B2', '#E69F00', '#009E73', '#D55E00', '#CC79A7'];

  // 1. Components of Variation Bar Chart
  const compCategories = ['Total Gage R&R', 'Repeatability', 'Reproducibility', 'Part-to-Part'];
  const compVars = [varGrr, varRepeat, varRepro, varPart];
  const pctContribVals = compVars.map((v) => (v / varTotal) * 100);
  const pctStudyVals = compVars.map((v) => (Math.sqrt(v) / sdTotal) * 100);
  const pctTolVals =
    tolerance !== null
      ? compVars.map((v) => ((kSigma * Math.sqrt(v)) / tolerance) * 100)
      : null;

  const compTraces: Data[] = [
    {
      type: 'bar',
      name: '%Contribution',
      x: compCategories,
      y: pctContribVals,
      marker: { color: t.primaryColor },
    },
    {
      type: 'bar',
      name: '%Study Var',
      x: compCategories,
      y: pctStudyVals,
      marker: { color: t.accentAmber },
    },
    ...(pctTolVals
      ? [
          {
            type: 'bar' as const,
            name: '%Tolerance',
            x: compCategories,
            y: pctTolVals,
            marker: { color: t.accentEmerald },
          },
        ]
      : []),
  ];

  const componentsFigure = {
    data: compTraces,
    layout: applyThemeToLayout(
      {
        title: { text: 'Components of Variation' },
        barmode: 'group',
        margin: { l: 52, r: 16, t: 40, b: 48 },
        yaxis: { title: { text: 'Percent (%)' }, rangemode: 'tozero' },
        legend: { orientation: 'h', y: -0.22 },
        shapes: [
          {
            type: 'line',
            xref: 'paper',
            x0: 0,
            x1: 1,
            y0: 10,
            y1: 10,
            line: { color: t.accentEmerald, width: 1.2, dash: 'dot' },
          },
          {
            type: 'line',
            xref: 'paper',
            x0: 0,
            x1: 1,
            y0: 30,
            y1: 30,
            line: { color: t.accentCrimson, width: 1.2, dash: 'dash' },
          },
        ],
      },
      uiTheme
    ),
  };

  // 2 & 3. X-bar and R Charts by Operator
  const cellMeansByOp: Array<{ label: string; op: string; part: string; mean: number; range: number }> = [];
  opLevels.forEach((op) => {
    partLevels.forEach((part) => {
      const vals = cellMap.get(`${op}__||__${part}`);
      if (!vals || vals.length === 0) return;
      const m = vals.reduce((s, v) => s + v, 0) / vals.length;
      const r = Math.max(...vals) - Math.min(...vals);
      cellMeansByOp.push({ label: `${op} · ${part}`, op, part, mean: m, range: r });
    });
  });

  const avgR =
    cellMeansByOp.reduce((s, c) => s + c.range, 0) /
    Math.max(1, cellMeansByOp.length);
  const nCell = Math.max(2, Math.min(10, Math.round(replicatesAvg)));
  const a2 = A2_CONST[nCell] ?? 1.023;
  const d4 = D4_CONST[nCell] ?? 2.574;
  const uclXbar = grandMean + a2 * avgR;
  const lclXbar = grandMean - a2 * avgR;
  const uclR = d4 * avgR;

  const xbarTraces: Data[] = opLevels.map((op, idx) => {
    const pts = cellMeansByOp.filter((c) => c.op === op);
    return {
      type: 'scatter',
      mode: 'lines+markers',
      name: op,
      x: pts.map((p) => p.label),
      y: pts.map((p) => p.mean),
      line: { color: palette[idx % palette.length], width: 1.8 },
      marker: { size: 6, color: palette[idx % palette.length] },
    };
  });

  const xbarByOpFigure = {
    data: xbarTraces,
    layout: applyThemeToLayout(
      {
        title: { text: `X-bar Chart by ${config.operatorCol}` },
        margin: { l: 56, r: 16, t: 40, b: 56 },
        xaxis: { showticklabels: false, title: { text: `${config.operatorCol} × ${config.partCol}` } },
        yaxis: { title: { text: 'Part Mean' } },
        legend: { orientation: 'h', y: -0.22 },
        shapes: [
          {
            type: 'line',
            xref: 'paper',
            x0: 0,
            x1: 1,
            y0: grandMean,
            y1: grandMean,
            line: { color: t.textColor, width: 1.2 },
          },
          {
            type: 'line',
            xref: 'paper',
            x0: 0,
            x1: 1,
            y0: uclXbar,
            y1: uclXbar,
            line: { color: t.accentCrimson, width: 1.2, dash: 'dash' },
          },
          {
            type: 'line',
            xref: 'paper',
            x0: 0,
            x1: 1,
            y0: lclXbar,
            y1: lclXbar,
            line: { color: t.accentCrimson, width: 1.2, dash: 'dash' },
          },
        ],
      },
      uiTheme
    ),
  };

  const rTraces: Data[] = opLevels.map((op, idx) => {
    const pts = cellMeansByOp.filter((c) => c.op === op);
    return {
      type: 'scatter',
      mode: 'lines+markers',
      name: op,
      x: pts.map((p) => p.label),
      y: pts.map((p) => p.range),
      line: { color: palette[idx % palette.length], width: 1.8 },
      marker: { size: 6, color: palette[idx % palette.length] },
    };
  });

  const rByOpFigure = {
    data: rTraces,
    layout: applyThemeToLayout(
      {
        title: { text: `Range (R) Chart by ${config.operatorCol}` },
        margin: { l: 56, r: 16, t: 40, b: 56 },
        xaxis: { showticklabels: false, title: { text: `${config.operatorCol} × ${config.partCol}` } },
        yaxis: { title: { text: 'Sample Range' }, rangemode: 'tozero' },
        legend: { orientation: 'h', y: -0.22 },
        shapes: [
          {
            type: 'line',
            xref: 'paper',
            x0: 0,
            x1: 1,
            y0: avgR,
            y1: avgR,
            line: { color: t.textColor, width: 1.2 },
          },
          {
            type: 'line',
            xref: 'paper',
            x0: 0,
            x1: 1,
            y0: uclR,
            y1: uclR,
            line: { color: t.accentCrimson, width: 1.2, dash: 'dash' },
          },
        ],
      },
      uiTheme
    ),
  };

  // 4. Part × Operator Interaction Plot
  const interTraces: Data[] = opLevels.map((op, idx) => {
    const ys = partLevels.map((part) => {
      const vals = cellMap.get(`${op}__||__${part}`);
      if (!vals || vals.length === 0) return null;
      return vals.reduce((s, v) => s + v, 0) / vals.length;
    });
    return {
      type: 'scatter',
      mode: 'lines+markers',
      name: op,
      x: partLevels,
      y: ys,
      line: { color: palette[idx % palette.length], width: 2 },
      marker: { size: 6, color: palette[idx % palette.length] },
    };
  });

  const interactionFigure = {
    data: interTraces,
    layout: applyThemeToLayout(
      {
        title: { text: `${config.partCol} × ${config.operatorCol} Interaction` },
        margin: { l: 56, r: 16, t: 40, b: 56 },
        xaxis: { title: { text: config.partCol } },
        yaxis: { title: { text: `Mean ${config.measureCol}` } },
        legend: { orientation: 'h', y: -0.22 },
      },
      uiTheme
    ),
  };

  return {
    valid: true,
    studyType: config.studyType,
    nObs: N,
    nParts: a,
    nOperators: b,
    replicatesAvg,
    interactionPooled,
    anovaRows,
    varCompRows,
    grrPctStudyVar,
    grrPctTolerance,
    grrPctContribution,
    ndc,
    status,
    tolerance,
    componentsFigure,
    xbarByOpFigure,
    rByOpFigure,
    interactionFigure,
  };
}

function computeCohensKappa(pairs: Array<[string, string]>): number {
  const n = pairs.length;
  if (n === 0) return 0;
  const cats = Array.from(new Set(pairs.flatMap((p) => p)));
  const po = pairs.filter(([a, b]) => a === b).length / n;
  let pe = 0;
  cats.forEach((c) => {
    const p1 = pairs.filter(([a]) => a === c).length / n;
    const p2 = pairs.filter(([, b]) => b === c).length / n;
    pe += p1 * p2;
  });
  if (pe >= 1) return po === 1 ? 1 : 0;
  return (po - pe) / (1 - pe);
}

function computeFleissKappa(matrixCounts: number[][]): number {
  // matrixCounts[i][j] = number of raters assigning unit i to category j
  const N = matrixCounts.length;
  if (N === 0) return 0;
  const k = matrixCounts[0].length;
  if (k < 2) return 1;

  let pBar = 0;
  let totalAssignments = 0;
  const colSums = Array(k).fill(0);
  let validItems = 0;

  matrixCounts.forEach((row) => {
    const ni = row.reduce((s, v) => s + v, 0);
    if (ni < 2) return;
    validItems++;
    totalAssignments += ni;
    let sumSq = 0;
    for (let j = 0; j < k; j++) {
      colSums[j] += row[j];
      sumSq += row[j] * row[j];
    }
    pBar += (sumSq - ni) / (ni * (ni - 1));
  });

  if (validItems === 0 || totalAssignments === 0) return 0;
  pBar /= validItems;
  let pe = 0;
  for (let j = 0; j < k; j++) {
    const pj = colSums[j] / totalAssignments;
    pe += pj * pj;
  }
  if (pe >= 1) return pBar === 1 ? 1 : 0;
  return (pBar - pe) / (1 - pe);
}

function wilsonCi(k: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const p = k / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / denom;
  return [Math.max(0, center - margin) * 100, Math.min(1, center + margin) * 100];
}

export function computeAttributeAgreement(
  dataset: Dataset,
  config: MsaConfig,
  uiTheme: UiTheme = 'light'
): AttributeAgreementResult {
  const empty = (error: string): AttributeAgreementResult => ({
    valid: false,
    error,
    nParts: 0,
    nAppraisers: 0,
    hasReference: false,
    appraisers: [],
    betweenAppraisersPct: 0,
    betweenFleissKappa: 0,
    allVsStandardPct: null,
    allVsStandardKappa: null,
    agreementFigure: emptyFig(),
  });

  if (!config.partCol || !config.operatorCol || !config.ratingCol) {
    return empty('Assign Part, Appraiser (Operator), and Rating columns for Attribute Agreement.');
  }

  interface AttrObs {
    part: string;
    app: string;
    rating: string;
    ref: string | null;
  }

  const obs: AttrObs[] = [];
  dataset.rows.forEach((row) => {
    const part = row[config.partCol!];
    const app = row[config.operatorCol!];
    const rating = row[config.ratingCol!];
    const ref = config.referenceCol ? row[config.referenceCol] : null;
    if (
      part === null ||
      part === undefined ||
      part === '' ||
      app === null ||
      app === undefined ||
      app === '' ||
      rating === null ||
      rating === undefined ||
      rating === ''
    ) {
      return;
    }
    obs.push({
      part: String(part),
      app: String(app),
      rating: String(rating),
      ref: ref !== null && ref !== undefined && ref !== '' ? String(ref) : null,
    });
  });

  if (obs.length < 4) {
    return empty('At least 4 attribute inspection records are required.');
  }

  const partLevels = Array.from(new Set(obs.map((d) => d.part)));
  const appLevels = Array.from(new Set(obs.map((d) => d.app)));
  const categories = Array.from(new Set(obs.map((d) => d.rating)));
  const hasReference = Boolean(config.referenceCol && obs.some((d) => d.ref !== null));

  const refByPart = new Map<string, string>();
  if (hasReference) {
    obs.forEach((d) => {
      if (d.ref !== null && !refByPart.has(d.part)) {
        refByPart.set(d.part, d.ref);
      }
    });
  }

  const appraisers: AppraiserAgreementRow[] = appLevels.map((app) => {
    const appObs = obs.filter((d) => d.app === app);
    const byPart = new Map<string, string[]>();
    appObs.forEach((d) => {
      if (!byPart.has(d.part)) byPart.set(d.part, []);
      byPart.get(d.part)!.push(d.rating);
    });

    let repeatAgree = 0;
    let repeatDenom = 0;
    const withinMat: number[][] = [];
    let maxTrials = 1;

    byPart.forEach((ratings) => {
      maxTrials = Math.max(maxTrials, ratings.length);
      if (ratings.length >= 2) {
        repeatDenom++;
        if (ratings.every((r) => r === ratings[0])) repeatAgree++;
        withinMat.push(categories.map((c) => ratings.filter((r) => r === c).length));
      }
    });

    const withinAgreePct = repeatDenom > 0 ? (repeatAgree / repeatDenom) * 100 : 100;
    const withinKappa = withinMat.length > 0 ? computeFleissKappa(withinMat) : 1;

    let vsStandardPct: number | null = null;
    let vsStandardKappa: number | null = null;
    let vsStandardCiLow: number | null = null;
    let vsStandardCiHigh: number | null = null;

    if (hasReference) {
      let stdMatch = 0;
      let stdParts = 0;
      const pairs: Array<[string, string]> = [];
      byPart.forEach((ratings, part) => {
        const ref = refByPart.get(part);
        if (!ref) return;
        stdParts++;
        if (ratings.every((r) => r === ref)) stdMatch++;
        ratings.forEach((r) => pairs.push([r, ref]));
      });
      vsStandardPct = stdParts > 0 ? (stdMatch / stdParts) * 100 : null;
      vsStandardKappa = pairs.length > 0 ? computeCohensKappa(pairs) : null;
      if (stdParts > 0) {
        const [lo, hi] = wilsonCi(stdMatch, stdParts);
        vsStandardCiLow = lo;
        vsStandardCiHigh = hi;
      }
    }

    return {
      appraiser: app,
      nParts: byPart.size,
      nTrials: maxTrials,
      withinAgreePct,
      withinKappa,
      vsStandardPct,
      vsStandardKappa,
      vsStandardCiLow,
      vsStandardCiHigh,
    };
  });

  // Between appraisers
  let betweenAgree = 0;
  let allVsStd = 0;
  let stdPartCount = 0;
  const betweenMat: number[][] = [];
  const allPairsVsRef: Array<[string, string]> = [];

  partLevels.forEach((part) => {
    const pObs = obs.filter((d) => d.part === part);
    const counts = categories.map((c) => pObs.filter((d) => d.rating === c).length);
    betweenMat.push(counts);
    if (pObs.length > 0 && pObs.every((d) => d.rating === pObs[0].rating)) {
      betweenAgree++;
    }
    const ref = refByPart.get(part);
    if (ref) {
      stdPartCount++;
      if (pObs.every((d) => d.rating === ref)) allVsStd++;
      pObs.forEach((d) => allPairsVsRef.push([d.rating, ref]));
    }
  });

  const betweenAppraisersPct =
    partLevels.length > 0 ? (betweenAgree / partLevels.length) * 100 : 0;
  const betweenFleissKappa = computeFleissKappa(betweenMat);
  const allVsStandardPct =
    hasReference && stdPartCount > 0 ? (allVsStd / stdPartCount) * 100 : null;
  const allVsStandardKappa =
    hasReference && allPairsVsRef.length > 0
      ? computeCohensKappa(allPairsVsRef)
      : null;

  const t = getThemePlotTokens(uiTheme);
  const traces: Data[] = [
    {
      type: 'bar',
      name: 'Within-Appraiser %',
      x: appraisers.map((a) => a.appraiser),
      y: appraisers.map((a) => a.withinAgreePct),
      marker: { color: t.primaryColor },
    },
    ...(hasReference
      ? [
          {
            type: 'bar' as const,
            name: 'Appraiser vs Standard %',
            x: appraisers.map((a) => a.appraiser),
            y: appraisers.map((a) => a.vsStandardPct ?? 0),
            marker: { color: t.accentEmerald },
          },
        ]
      : []),
  ];

  const agreementFigure = {
    data: traces,
    layout: applyThemeToLayout(
      {
        title: { text: 'Appraiser Repeatability & Standard Agreement' },
        barmode: 'group',
        margin: { l: 52, r: 16, t: 40, b: 48 },
        yaxis: { title: { text: 'Agreement (%)' }, range: [0, 105] },
        legend: { orientation: 'h', y: -0.22 },
        shapes: [
          {
            type: 'line',
            xref: 'paper',
            x0: 0,
            x1: 1,
            y0: 90,
            y1: 90,
            line: { color: t.accentEmerald, width: 1.2, dash: 'dash' },
          },
        ],
      },
      uiTheme
    ),
  };

  return {
    valid: true,
    nParts: partLevels.length,
    nAppraisers: appLevels.length,
    hasReference,
    appraisers,
    betweenAppraisersPct,
    betweenFleissKappa,
    allVsStandardPct,
    allVsStandardKappa,
    agreementFigure,
  };
}

export function generateMsaRCode(dataset: Dataset, config: MsaConfig): string {
  if (config.mode === 'attribute') {
    const part = config.partCol ?? 'part';
    const app = config.operatorCol ?? 'appraiser';
    const rating = config.ratingCol ?? 'rating';
    const ref = config.referenceCol;

    return [
      'library(irr)',
      'library(tidyr)',
      '',
      `# Attribute Agreement & Kappa Analysis (${dataset.rObjectName})`,
      `df <- ${dataset.rObjectName}`,
      `wide_mat <- tidyr::pivot_wider(df, id_cols = ${part}, names_from = ${app}, values_from = ${rating}, values_fn = dplyr::first)`,
      `irr::kappam.fleiss(as.matrix(wide_mat[, -1]))`,
      ...(ref
        ? [
            '',
            `# Appraiser vs Reference Standard (${ref})`,
            `by(df, df$${app}, function(sub) irr::kappa2(sub[, c("${rating}", "${ref}")]))`,
          ]
        : []),
    ].join('\n');
  }

  const part = config.partCol ?? 'part';
  const op = config.operatorCol ?? 'operator';
  const meas = config.measureCol ?? 'measurement';
  const lsl = getNumeric(config.lsl);
  const usl = getNumeric(config.usl);
  const tol = lsl !== null && usl !== null && usl > lsl ? usl - lsl : null;

  return [
    'library(SixSigma)',
    '',
    `# ${config.studyType === 'nested' ? 'Nested' : 'Crossed'} Gage R&R Study (${dataset.rObjectName})`,
    'grr_res <- SixSigma::ss.rr(',
    `  var = ${meas},`,
    `  part = ${part},`,
    `  appr = ${op},`,
    `  data = ${dataset.rObjectName},`,
    `  method = "${config.studyType}",`,
    ...(tol !== null ? [`  tolerance = ${tol.toFixed(4)},`] : []),
    `  sigma = ${config.studyVarMultiplier},`,
    `  alphaLim = ${config.poolInteraction ? config.alphaPool : 0}`,
    ')',
    '',
    'grr_res$anovaTable',
    'grr_res$varComp',
  ].join('\n');
}
