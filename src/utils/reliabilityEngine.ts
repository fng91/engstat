import type { Data, Layout } from 'plotly.js';
import { Dataset, ReliabilityConfig, UiTheme } from '../types/eda';
import { applyThemeToLayout, getThemePlotTokens } from './plotlyTheme';

function normalPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

function invNormalCdf(p: number): number {
  const clamped = Math.min(0.999999, Math.max(1e-6, p));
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
  if (clamped < plow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= phigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

interface LifeObs {
  t: number;
  failed: boolean;
  group: string;
}

function isCensoredValue(raw: unknown, censoredCode: string): boolean {
  if (raw === null || raw === undefined) return false;
  const s = String(raw).trim().toLowerCase();
  if (censoredCode.trim() !== '' && s === censoredCode.trim().toLowerCase()) {
    return true;
  }
  return (
    s === '0' ||
    s === 'censored' ||
    s === 'censor' ||
    s === 'suspended' ||
    s === 'right' ||
    s === 'false' ||
    s === 'c'
  );
}

// Kaplan-Meier survival + Nelson/Benard failure probability points for censored data
function computeFailurePoints(obs: LifeObs[]): Array<{ t: number; fProb: number }> {
  const sorted = [...obs].sort((a, b) => a.t - b.t);
  let surv = 1.0;
  let nAtRisk = sorted.length;
  const pts: Array<{ t: number; fProb: number }> = [];
  let i = 0;
  while (i < sorted.length) {
    const tVal = sorted[i].t;
    let dCount = 0;
    let cCount = 0;
    while (i < sorted.length && sorted[i].t === tVal) {
      if (sorted[i].failed) dCount++;
      else cCount++;
      i++;
    }
    if (dCount > 0 && nAtRisk > 0) {
      surv *= 1 - dCount / nAtRisk;
      const adjF = Math.min(0.992, Math.max(0.005, (1 - surv) * (sorted.length / (sorted.length + 0.4))));
      pts.push({ t: tVal, fProb: adjF });
    }
    nAtRisk -= dCount + cCount;
  }
  return pts;
}

// Right-censored Weibull MLE via Newton-Raphson on profile score equation
function fitWeibullCensoredMle(obs: LifeObs[]): {
  beta: number;
  eta: number;
  varLogBeta: number;
  varLogEta: number;
  covLog: number;
} {
  const failures = obs.filter((o) => o.failed);
  const r = failures.length;
  const sumLogFail = failures.reduce((s, o) => s + Math.log(o.t), 0);
  const meanLogFail = sumLogFail / Math.max(1, r);

  // Score g(b) = 1/b + meanLogFail - sum(t^b * ln t) / sum(t^b) = 0
  let beta = 1.5;
  for (let iter = 0; iter < 50; iter++) {
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    for (const o of obs) {
      const lnt = Math.log(o.t);
      const tb = Math.pow(o.t, Math.min(30, Math.max(-30, beta)));
      s0 += tb;
      s1 += tb * lnt;
      s2 += tb * lnt * lnt;
    }
    const g = 1 / beta + meanLogFail - s1 / Math.max(1e-18, s0);
    const dg = -1 / (beta * beta) - (s2 * s0 - s1 * s1) / Math.max(1e-18, s0 * s0);
    const step = g / Math.min(-1e-9, dg);
    const nextBeta = Math.min(25, Math.max(0.15, beta - 0.8 * step));
    if (Math.abs(nextBeta - beta) < 1e-6) {
      beta = nextBeta;
      break;
    }
    beta = nextBeta;
  }

  const sumTb = obs.reduce((s, o) => s + Math.pow(o.t, beta), 0);
  const eta = Math.pow(sumTb / Math.max(1, r), 1 / beta);

  // Observed Fisher information in log-location/log-scale (u = ln(eta), s = 1/beta)
  const scaleS = 1 / beta;
  const logEta = Math.log(eta);
  let iUU = 0;
  let iUS = 0;
  let iSS = 0;
  for (const o of obs) {
    const z = (Math.log(o.t) - logEta) / scaleS;
    const ez = Math.exp(Math.min(20, z));
    iUU += ez / (scaleS * scaleS);
    iUS += (ez * (1 + z) - (o.failed ? 1 : 0)) / (scaleS * scaleS);
    iSS += (ez * (z * z + 2 * z) + (o.failed ? 1 : 0)) / (scaleS * scaleS);
  }
  // Standardize asymptotic variance fallback when small sample
  const det = Math.max(1e-9, iUU * iSS - iUS * iUS);
  const varLogEta = Math.min(2.0, Math.max(1e-5, iSS / det));
  const varS = Math.min(1.0, Math.max(1e-5, iUU / det));
  const covUS = -iUS / det;
  const varLogBeta = varS / Math.max(1e-6, scaleS * scaleS);
  const covLog = -covUS / scaleS;

  return { beta, eta, varLogBeta, varLogEta, covLog };
}

// Right-censored LogNormal MLE via coordinate/gradient ascent
function fitLogNormalCensoredMle(obs: LifeObs[]): {
  mu: number;
  sigma: number;
  varMu: number;
  varLogSigma: number;
} {
  const failLogs = obs.filter((o) => o.failed).map((o) => Math.log(o.t));
  let mu = failLogs.reduce((s, v) => s + v, 0) / Math.max(1, failLogs.length);
  let sigma = Math.max(
    0.15,
    Math.sqrt(
      failLogs.reduce((s, v) => s + (v - mu) ** 2, 0) / Math.max(1, failLogs.length - 1)
    )
  );

  const logLik = (m: number, s: number): number => {
    let ll = 0;
    for (const o of obs) {
      const z = (Math.log(o.t) - m) / s;
      if (o.failed) {
        ll += Math.log(Math.max(1e-18, normalPdf(z) / (s * o.t)));
      } else {
        ll += Math.log(Math.max(1e-18, 1 - normalCdf(z)));
      }
    }
    return ll;
  };

  let curLL = logLik(mu, sigma);
  let stepM = 0.1 * sigma;
  let stepS = 0.08 * sigma;
  for (let iter = 0; iter < 60; iter++) {
    let improved = false;
    for (const dm of [-stepM, stepM]) {
      const cand = logLik(mu + dm, sigma);
      if (cand > curLL) {
        mu += dm;
        curLL = cand;
        improved = true;
      }
    }
    for (const ds of [-stepS, stepS]) {
      if (sigma + ds > 0.05) {
        const cand = logLik(mu, sigma + ds);
        if (cand > curLL) {
          sigma += ds;
          curLL = cand;
          improved = true;
        }
      }
    }
    if (!improved) {
      stepM *= 0.6;
      stepS *= 0.6;
      if (stepM < 1e-5 && stepS < 1e-5) break;
    }
  }

  const r = Math.max(2, failLogs.length);
  return {
    mu,
    sigma,
    varMu: (sigma * sigma) / r,
    varLogSigma: 0.5 / r,
  };
}

export interface GroupLifeRow {
  group: string;
  nTotal: number;
  nFailed: number;
  nCensored: number;
  param1Label: string;
  param1: number; // beta or mu
  param2Label: string;
  param2: number; // eta or sigma
  b10: number;
  b10Low: number;
  b10High: number;
  b50: number;
  b50Low: number;
  b50High: number;
  b90: number;
}

export interface AltExtrapolation {
  modelLabel: string;
  slope: number;
  intercept: number;
  activationEnergyEv: number | null;
  powerExponentN: number | null;
  r2: number;
  useStress: number;
  extrapolatedEta: number;
  extrapolatedB10: number;
  extrapolatedB50: number;
}

export interface ReliabilityAnalysisResult {
  valid: boolean;
  error?: string;
  totalUnits: number;
  totalFailed: number;
  totalCensored: number;
  groups: GroupLifeRow[];
  alt: AltExtrapolation | null;
  probFigure: { data: Data[]; layout: Partial<Layout> };
  survivalFigure: { data: Data[]; layout: Partial<Layout> };
  hazardFigure: { data: Data[]; layout: Partial<Layout> };
  altFigure: { data: Data[]; layout: Partial<Layout> } | null;
}

export function computeReliabilityAnalysis(
  dataset: Dataset,
  config: ReliabilityConfig,
  uiTheme: UiTheme
): ReliabilityAnalysisResult {
  const emptyFig = { data: [], layout: {} };
  const invalid = (msg: string): ReliabilityAnalysisResult => ({
    valid: false,
    error: msg,
    totalUnits: 0,
    totalFailed: 0,
    totalCensored: 0,
    groups: [],
    alt: null,
    probFigure: emptyFig,
    survivalFigure: emptyFig,
    hazardFigure: emptyFig,
    altFigure: null,
  });

  if (!config.timeCol) {
    return invalid('Assign a positive numeric Time / Cycles column.');
  }

  const obs: LifeObs[] = [];
  for (const row of dataset.rows) {
    const t = Number(row[config.timeCol]);
    if (!Number.isFinite(t) || t <= 0) continue;
    const censored = config.censorCol
      ? isCensoredValue(row[config.censorCol], config.censoredCode)
      : false;
    const grpRaw = config.groupCol ? row[config.groupCol] : 'All Units';
    const group =
      grpRaw !== null && grpRaw !== undefined && String(grpRaw).trim() !== ''
        ? String(grpRaw)
        : 'All Units';
    obs.push({ t, failed: !censored, group });
  }

  if (obs.length < 4) {
    return invalid('Need at least 4 valid positive failure/censored observations.');
  }

  const byGroup = new Map<string, LifeObs[]>();
  obs.forEach((o) => {
    const arr = byGroup.get(o.group) ?? [];
    arr.push(o);
    byGroup.set(o.group, arr);
  });

  const zConf = invNormalCdf(0.5 + config.confLevel / 2);
  const tTokens = getThemePlotTokens(uiTheme);
  const palette = tTokens.paletteOverride ?? ['#1D4ED8', '#DC2626', '#059669', '#D97706', '#7C3AED'];

  const groups: GroupLifeRow[] = [];
  const probTraces: Data[] = [];
  const survTraces: Data[] = [];
  const hazTraces: Data[] = [];

  const allTimes = obs.map((o) => o.t);
  const maxT = Math.max(...allTimes) * 1.15;
  const minT = Math.max(1e-3, Math.min(...allTimes) * 0.6);

  // Weibull linearized probability grid ticks
  const probTicks = [0.01, 0.05, 0.1, 0.2, 0.5, 0.8, 0.95];
  const probTransform = (p: number) =>
    config.dist === 'weibull'
      ? Math.log(-Math.log(1 - Math.min(0.995, Math.max(0.002, p))))
      : invNormalCdf(Math.min(0.995, Math.max(0.002, p)));

  let grpIdx = 0;
  for (const [grpName, grpObs] of byGroup.entries()) {
    const nFailed = grpObs.filter((o) => o.failed).length;
    if (nFailed < 2) continue;
    const color = palette[grpIdx % palette.length];
    grpIdx++;

    const pts = computeFailurePoints(grpObs);
    probTraces.push({
      type: 'scatter',
      mode: 'markers',
      name: `${grpName} (Obs)`,
      x: pts.map((p) => p.t),
      y: pts.map((p) => probTransform(p.fProb)),
      marker: { size: 7, color },
      hovertemplate: `${grpName}<br>Time: %{x:.1f}<br>Unreliability: %{customdata:.1f}%<extra></extra>`,
      customdata: pts.map((p) => p.fProb * 100),
    });

    const tGrid = Array.from({ length: 80 }, (_, i) => minT + ((maxT - minT) * i) / 79);

    if (config.dist === 'weibull') {
      const fit = fitWeibullCensoredMle(grpObs);
      const qTime = (p: number) => fit.eta * Math.pow(-Math.log(1 - p), 1 / fit.beta);
      const seLnQp = (p: number) => {
        const yP = Math.log(-Math.log(1 - p));
        const dLnBeta = -yP / (fit.beta * fit.beta);
        const varLnT =
          fit.varLogEta +
          dLnBeta * dLnBeta * fit.varLogBeta +
          2 * dLnBeta * fit.covLog * fit.beta;
        return Math.sqrt(Math.max(1e-5, varLnT));
      };

      const b10 = qTime(0.1);
      const b50 = qTime(0.5);
      const b90 = qTime(0.9);
      const se10 = seLnQp(0.1);
      const se50 = seLnQp(0.5);

      groups.push({
        group: grpName,
        nTotal: grpObs.length,
        nFailed,
        nCensored: grpObs.length - nFailed,
        param1Label: 'Shape (β)',
        param1: fit.beta,
        param2Label: 'Scale (η)',
        param2: fit.eta,
        b10,
        b10Low: b10 * Math.exp(-zConf * se10),
        b10High: b10 * Math.exp(zConf * se10),
        b50,
        b50Low: b50 * Math.exp(-zConf * se50),
        b50High: b50 * Math.exp(zConf * se50),
        b90,
      });

      const linePs = [0.01, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.96];
      const lineTs = linePs.map((p) => qTime(p));
      probTraces.push({
        type: 'scatter',
        mode: 'lines',
        name: `${grpName} Fit (β=${fit.beta.toFixed(2)})`,
        x: lineTs,
        y: linePs.map((p) => probTransform(p)),
        line: { color, width: 2.2 },
      });

      // Bounds for single-group plot to keep multi-group clean
      if (byGroup.size === 1) {
        probTraces.push(
          {
            type: 'scatter',
            mode: 'lines',
            name: `${Math.round(config.confLevel * 100)}% Lower Bound`,
            x: linePs.map((p, idx) => lineTs[idx] * Math.exp(-zConf * seLnQp(p))),
            y: linePs.map((p) => probTransform(p)),
            line: { color, width: 1.3, dash: 'dash' },
          },
          {
            type: 'scatter',
            mode: 'lines',
            name: `${Math.round(config.confLevel * 100)}% Upper Bound`,
            x: linePs.map((p, idx) => lineTs[idx] * Math.exp(zConf * seLnQp(p))),
            y: linePs.map((p) => probTransform(p)),
            line: { color, width: 1.3, dash: 'dash' },
          }
        );
      }

      survTraces.push({
        type: 'scatter',
        mode: 'lines',
        name: grpName,
        x: tGrid,
        y: tGrid.map((t) => Math.exp(-Math.pow(t / fit.eta, fit.beta)) * 100),
        line: { color, width: 2.2 },
      });

      hazTraces.push({
        type: 'scatter',
        mode: 'lines',
        name: `${grpName} (β=${fit.beta.toFixed(2)})`,
        x: tGrid,
        y: tGrid.map((t) => (fit.beta / fit.eta) * Math.pow(t / fit.eta, fit.beta - 1)),
        line: { color, width: 2.2 },
      });
    } else {
      const fit = fitLogNormalCensoredMle(grpObs);
      const qTime = (p: number) => Math.exp(fit.mu + invNormalCdf(p) * fit.sigma);
      const seLnQp = (p: number) => {
        const z = invNormalCdf(p);
        return Math.sqrt(Math.max(1e-5, fit.varMu + z * z * fit.sigma * fit.sigma * fit.varLogSigma));
      };
      const b10 = qTime(0.1);
      const b50 = qTime(0.5);
      const b90 = qTime(0.9);
      groups.push({
        group: grpName,
        nTotal: grpObs.length,
        nFailed,
        nCensored: grpObs.length - nFailed,
        param1Label: 'Location (μ)',
        param1: fit.mu,
        param2Label: 'Scale (σ)',
        param2: fit.sigma,
        b10,
        b10Low: b10 * Math.exp(-zConf * seLnQp(0.1)),
        b10High: b10 * Math.exp(zConf * seLnQp(0.1)),
        b50,
        b50Low: b50 * Math.exp(-zConf * seLnQp(0.5)),
        b50High: b50 * Math.exp(zConf * seLnQp(0.5)),
        b90,
      });

      const linePs = [0.01, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.96];
      probTraces.push({
        type: 'scatter',
        mode: 'lines',
        name: `${grpName} LogNormal`,
        x: linePs.map((p) => qTime(p)),
        y: linePs.map((p) => probTransform(p)),
        line: { color, width: 2.2 },
      });

      survTraces.push({
        type: 'scatter',
        mode: 'lines',
        name: grpName,
        x: tGrid,
        y: tGrid.map((t) => (1 - normalCdf((Math.log(t) - fit.mu) / fit.sigma)) * 100),
        line: { color, width: 2.2 },
      });

      hazTraces.push({
        type: 'scatter',
        mode: 'lines',
        name: grpName,
        x: tGrid,
        y: tGrid.map((t) => {
          const z = (Math.log(t) - fit.mu) / fit.sigma;
          const pdf = normalPdf(z) / (fit.sigma * t);
          const rel = Math.max(1e-6, 1 - normalCdf(z));
          return pdf / rel;
        }),
        line: { color, width: 2.2 },
      });
    }
  }

  if (groups.length === 0) {
    return invalid('No groups had at least 2 uncensored failures to estimate parameters.');
  }

  const probFigure = {
    data: probTraces,
    layout: applyThemeToLayout(
      {
        title: {
          text: `${config.dist === 'weibull' ? 'Weibull' : 'LogNormal'} Probability Plot`,
        },
        margin: { l: 64, r: 24, t: 44, b: 50 },
        xaxis: {
          title: { text: `${config.timeCol} (Log Scale)` },
          type: 'log',
        },
        yaxis: {
          title: { text: 'Unreliability F(t) %' },
          tickvals: probTicks.map((p) => probTransform(p)),
          ticktext: probTicks.map((p) => `${(p * 100).toFixed(0)}%`),
        },
        legend: { orientation: 'h', y: -0.22 },
      },
      uiTheme
    ),
  };

  const survivalFigure = {
    data: survTraces,
    layout: applyThemeToLayout(
      {
        title: { text: 'Reliability / Survival Curve R(t)' },
        margin: { l: 58, r: 20, t: 44, b: 48 },
        xaxis: { title: { text: config.timeCol } },
        yaxis: { title: { text: 'Survival Probability (%)' }, range: [0, 102] },
        legend: { orientation: 'h', y: -0.24 },
      },
      uiTheme
    ),
  };

  const hazardFigure = {
    data: hazTraces,
    layout: applyThemeToLayout(
      {
        title: { text: 'Instantaneous Hazard Rate h(t)' },
        margin: { l: 64, r: 20, t: 44, b: 48 },
        xaxis: { title: { text: config.timeCol } },
        yaxis: { title: { text: 'Hazard Rate h(t)' } },
        legend: { orientation: 'h', y: -0.24 },
      },
      uiTheme
    ),
  };

  // Accelerated Life Extrapolation (Arrhenius or Inverse Power)
  let alt: AltExtrapolation | null = null;
  let altFigure: { data: Data[]; layout: Partial<Layout> } | null = null;

  if (config.altModel !== 'none' && groups.length >= 2) {
    const numericStressPts = groups
      .map((g) => {
        const sVal = Number(g.group);
        const charLife = config.dist === 'weibull' ? g.param2 : Math.exp(g.param1);
        return { stress: sVal, eta: charLife, b10: g.b10, b50: g.b50 };
      })
      .filter((pt) => Number.isFinite(pt.stress) && (config.altModel === 'arrhenius' || pt.stress > 0));

    if (numericStressPts.length >= 2) {
      const kB = 8.617333e-5;
      const transX = (s: number) =>
        config.altModel === 'arrhenius' ? 1 / (s + 273.15) : Math.log(s);

      const xs = numericStressPts.map((pt) => transX(pt.stress));
      const ys = numericStressPts.map((pt) => Math.log(pt.eta));
      const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
      const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
      const sxx = xs.reduce((s, x) => s + (x - meanX) ** 2, 0);
      const sxy = xs.reduce((s, x, i) => s + (x - meanX) * (ys[i] - meanY), 0);
      const syy = ys.reduce((s, y) => s + (y - meanY) ** 2, 0);

      if (sxx > 1e-14) {
        const slope = sxy / sxx;
        const intercept = meanY - slope * meanX;
        const r2 = syy > 0 ? Math.min(1, (sxy * sxy) / (sxx * syy)) : 1;

        const defaultUse = config.altModel === 'arrhenius' ? 55 : Math.min(...numericStressPts.map((p) => p.stress)) * 0.5;
        const parsedUse = Number(config.useStressValue);
        const useStress =
          config.useStressValue.trim() !== '' && Number.isFinite(parsedUse)
            ? parsedUse
            : defaultUse;

        const extrapolatedEta = Math.exp(intercept + slope * transX(useStress));
        const avgBeta =
          groups.reduce((s, g) => s + g.param1, 0) / groups.length;
        const extrapolatedB10 =
          config.dist === 'weibull'
            ? extrapolatedEta * Math.pow(-Math.log(0.9), 1 / avgBeta)
            : extrapolatedEta * Math.exp(invNormalCdf(0.1) * avgBeta);
        const extrapolatedB50 =
          config.dist === 'weibull'
            ? extrapolatedEta * Math.pow(Math.LN2, 1 / avgBeta)
            : extrapolatedEta;

        alt = {
          modelLabel:
            config.altModel === 'arrhenius' ? 'Arrhenius (Temp °C)' : 'Inverse Power Law',
          slope,
          intercept,
          activationEnergyEv: config.altModel === 'arrhenius' ? slope * kB : null,
          powerExponentN: config.altModel === 'inverse_power' ? -slope : null,
          r2,
          useStress,
          extrapolatedEta,
          extrapolatedB10,
          extrapolatedB50,
        };

        const sortedStress = [...numericStressPts].sort((a, b) => a.stress - b.stress);
        const allS = [useStress, ...sortedStress.map((p) => p.stress)].sort((a, b) => a - b);

        altFigure = {
          data: [
            {
              type: 'scatter',
              mode: 'lines',
              name: 'ALT Extrapolation',
              x: allS,
              y: allS.map((s) => Math.exp(intercept + slope * transX(s))),
              line: { color: tTokens.primaryColor, width: 2.2 },
            },
            {
              type: 'scatter',
              mode: 'markers',
              name: 'Observed Stress η / Median',
              x: sortedStress.map((p) => p.stress),
              y: sortedStress.map((p) => p.eta),
              marker: { size: 9, color: tTokens.accentCrimson },
            },
            {
              type: 'scatter',
              mode: 'markers',
              name: `Use Condition (${useStress})`,
              x: [useStress],
              y: [extrapolatedEta],
              marker: { size: 11, symbol: 'diamond', color: tTokens.accentEmerald },
            },
          ] as Data[],
          layout: applyThemeToLayout(
            {
              title: {
                text: `${alt.modelLabel} Life-Stress Relationship (R² = ${(r2 * 100).toFixed(1)}%)`,
              },
              margin: { l: 64, r: 20, t: 44, b: 48 },
              xaxis: { title: { text: config.groupCol ?? 'Stress' } },
              yaxis: { title: { text: 'Characteristic Life η (Log Scale)' }, type: 'log' },
              legend: { orientation: 'h', y: -0.24 },
            },
            uiTheme
          ),
        };
      }
    }
  }

  return {
    valid: true,
    totalUnits: obs.length,
    totalFailed: obs.filter((o) => o.failed).length,
    totalCensored: obs.filter((o) => !o.failed).length,
    groups,
    alt,
    probFigure,
    survivalFigure,
    hazardFigure,
    altFigure,
  };
}

export function generateReliabilityRCode(
  dataset: Dataset,
  config: ReliabilityConfig
): string {
  const tCol = config.timeCol ?? 'hours';
  const cCol = config.censorCol ?? 'event';
  const distName = config.dist === 'weibull' ? 'weibull' : 'lognormal';

  const lines = [
    'library(survival)',
    '',
    `# Create binary failure indicator (1 = Failed, 0 = Right-Censored)`,
    config.censorCol
      ? `${dataset.rObjectName}$is_event <- as.integer(!(tolower(as.character(${dataset.rObjectName}$${cCol})) %in% c("0", "censored", "suspended", "false", "${config.censoredCode.toLowerCase()}")))`
      : `${dataset.rObjectName}$is_event <- 1L`,
    '',
    config.groupCol
      ? `surv_fit <- survreg(Surv(${tCol}, is_event) ~ factor(${config.groupCol}), data = ${dataset.rObjectName}, dist = "${distName}")`
      : `surv_fit <- survreg(Surv(${tCol}, is_event) ~ 1, data = ${dataset.rObjectName}, dist = "${distName}")`,
    'summary(surv_fit)',
    '',
    '# Extract B10, B50, B90 life quantiles with confidence intervals',
    'predict(surv_fit, type = "quantile", p = c(0.10, 0.50, 0.90), se.fit = TRUE)',
  ];

  if (config.altModel !== 'none' && config.groupCol) {
    lines.push(
      '',
      `# ${config.altModel === 'arrhenius' ? 'Arrhenius' : 'Inverse-Power'} Accelerated Life Model`,
      config.altModel === 'arrhenius'
        ? `alt_fit <- survreg(Surv(${tCol}, is_event) ~ I(1 / (${config.groupCol} + 273.15)), data = ${dataset.rObjectName}, dist = "${distName}")`
        : `alt_fit <- survreg(Surv(${tCol}, is_event) ~ log(${config.groupCol}), data = ${dataset.rObjectName}, dist = "${distName}")`,
      'summary(alt_fit)'
    );
  }

  return lines.join('\n');
}
