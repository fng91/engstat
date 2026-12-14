import type { Data, Layout } from 'plotly.js';
import { Dataset, DistFamily, DistFitConfig, UiTheme } from '../types/eda';
import { applyThemeToLayout, getThemePlotTokens } from './plotlyTheme';

export interface FittedDistribution {
  family: DistFamily;
  label: string;
  valid: boolean;
  reason?: string;
  paramSummary: string;
  params: number[];
  logLik: number;
  aic: number;
  bic: number;
  adStat: number;
  adPValue: number | null;
  pdf: (x: number) => number;
  cdf: (x: number) => number;
  quantile: (p: number) => number;
}

export interface QuantileCapabilityResult {
  pp: number | null;
  ppl: number | null;
  ppu: number | null;
  ppk: number | null;
  xLow: number;
  xMed: number;
  xHigh: number;
  expBelowLslPct: number | null;
  expAboveUslPct: number | null;
  expTotalPpm: number | null;
  obsBelowLslPct: number | null;
  obsAboveUslPct: number | null;
}

export interface BoxCoxResult {
  optimalLambda: number;
  appliedLambda: number;
  transformedAdStat: number;
  transformedPp: number | null;
  transformedPpk: number | null;
  transformedPpm: number | null;
}

export interface DistCapabilityAnalysis {
  valid: boolean;
  error?: string;
  n: number;
  mean: number;
  sd: number;
  skewness: number;
  kurtosisExcess: number;
  fits: FittedDistribution[];
  selectedFit: FittedDistribution | null;
  normalCapability: QuantileCapabilityResult | null;
  selectedCapability: QuantileCapabilityResult | null;
  boxCox: BoxCoxResult | null;
  densityFigure: { data: Data[]; layout: Partial<Layout> };
  qqFigure: { data: Data[]; layout: Partial<Layout> };
}

function getNumeric(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

// Standard Normal PDF, CDF, and Acklam inverse CDF
function normalPdf(x: number, mu = 0, sigma = 1): number {
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

function normalCdf(x: number, mu = 0, sigma = 1): number {
  const z = (x - mu) / sigma;
  const sign = z < 0 ? -1 : 1;
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2));
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-(z * z) / 2);
  return 0.5 * (1 + sign * y);
}

function normalQuantile(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;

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

function gammaLn(z: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - gammaLn(1 - z);
  }
  const zm = z - 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (zm + i);
  const t = zm + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

function digamma(x: number): number {
  let result = 0;
  let v = x;
  while (v < 7) {
    result -= 1 / v;
    v += 1;
  }
  const r = 1 / v;
  const r2 = r * r;
  result +=
    Math.log(v) -
    0.5 * r -
    r2 * (1 / 12 - r2 * (1 / 120 - r2 * (1 / 252 - r2 / 240)));
  return result;
}

function trigamma(x: number): number {
  let result = 0;
  let v = x;
  while (v < 7) {
    result += 1 / (v * v);
    v += 1;
  }
  const r = 1 / v;
  const r2 = r * r;
  result +=
    r +
    0.5 * r2 +
    r * r2 * (1 / 6 - r2 * (1 / 30 - r2 * (1 / 42 - r2 / 30)));
  return result;
}

function regularizedGammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  if (a <= 0) return 0;
  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
    }
    return Math.min(1, Math.max(0, sum * Math.exp(-x + a * Math.log(x) - gammaLn(a))));
  }

  let b = x + 1 - a;
  let c = 1 / 1e-30;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = b + an / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return Math.min(1, Math.max(0, 1 - h * Math.exp(-x + a * Math.log(x) - gammaLn(a))));
}

function gammaQuantile(p: number, shape: number, rate: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return Infinity;
  // Bisection + Newton starting from Wilson-Hilferty approximation
  const z = normalQuantile(p);
  const wh = Math.max(
    1e-6,
    shape * Math.pow(1 - 1 / (9 * shape) + z / (3 * Math.sqrt(shape)), 3)
  );
  let lo = 1e-9;
  let hi = Math.max(wh * 4, shape * 8);
  while (regularizedGammaP(shape, hi) < p && hi < 1e9) {
    hi *= 2;
  }
  let mid = Math.min(hi, Math.max(lo, wh));
  for (let iter = 0; iter < 60; iter++) {
    const cdfVal = regularizedGammaP(shape, mid);
    if (Math.abs(cdfVal - p) < 1e-9) break;
    if (cdfVal < p) lo = mid;
    else hi = mid;
    mid = 0.5 * (lo + hi);
  }
  return mid / rate;
}

// Anderson-Darling A^2 statistic and approximate Stephens p-value
function computeAndersonDarling(
  sorted: number[],
  cdfFn: (x: number) => number
): { adStat: number; adPValue: number | null } {
  const n = sorted.length;
  if (n < 3) return { adStat: NaN, adPValue: null };
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const f1 = Math.min(1 - 1e-12, Math.max(1e-12, cdfFn(sorted[i])));
    const f2 = Math.min(1 - 1e-12, Math.max(1e-12, cdfFn(sorted[n - 1 - i])));
    sum += (2 * (i + 1) - 1) * (Math.log(f1) + Math.log(1 - f2));
  }
  const adStat = -n - sum / n;
  const a2Star = adStat * (1 + 0.75 / n + 2.25 / (n * n));
  let pVal: number;
  if (a2Star >= 0.6) {
    pVal = Math.exp(1.2937 - 5.709 * a2Star + 0.0186 * a2Star * a2Star);
  } else if (a2Star > 0.34) {
    pVal = Math.exp(0.9177 - 4.279 * a2Star - 1.38 * a2Star * a2Star);
  } else if (a2Star > 0.2) {
    pVal = 1 - Math.exp(-8.318 + 42.796 * a2Star - 59.938 * a2Star * a2Star);
  } else {
    pVal = 1 - Math.exp(-13.436 + 101.14 * a2Star - 223.73 * a2Star * a2Star);
  }
  return { adStat, adPValue: Math.min(1, Math.max(0, pVal)) };
}

function fitNormal(sorted: number[]): FittedDistribution {
  const n = sorted.length;
  const mu = sorted.reduce((a, b) => a + b, 0) / n;
  const sigma = Math.max(
    1e-9,
    Math.sqrt(sorted.reduce((a, b) => a + (b - mu) ** 2, 0) / n)
  );
  const pdf = (x: number) => normalPdf(x, mu, sigma);
  const cdf = (x: number) => normalCdf(x, mu, sigma);
  const quantile = (p: number) => mu + sigma * normalQuantile(p);
  const logLik = sorted.reduce((s, x) => s + Math.log(Math.max(1e-300, pdf(x))), 0);
  const k = 2;
  const aic = 2 * k - 2 * logLik;
  const bic = k * Math.log(n) - 2 * logLik;
  const { adStat, adPValue } = computeAndersonDarling(sorted, cdf);
  return {
    family: 'normal',
    label: 'Normal',
    valid: true,
    paramSummary: `μ=${mu.toFixed(3)}, σ=${sigma.toFixed(3)}`,
    params: [mu, sigma],
    logLik,
    aic,
    bic,
    adStat,
    adPValue,
    pdf,
    cdf,
    quantile,
  };
}

function fitLogNormal(sorted: number[]): FittedDistribution {
  if (sorted[0] <= 0) {
    return {
      family: 'lognormal',
      label: 'LogNormal',
      valid: false,
      reason: 'Requires all values > 0',
      paramSummary: 'N/A (x ≤ 0)',
      params: [],
      logLik: -Infinity,
      aic: Infinity,
      bic: Infinity,
      adStat: Infinity,
      adPValue: null,
      pdf: () => 0,
      cdf: () => 0,
      quantile: () => 0,
    };
  }
  const n = sorted.length;
  const logs = sorted.map((x) => Math.log(x));
  const muLog = logs.reduce((a, b) => a + b, 0) / n;
  const sdLog = Math.max(
    1e-9,
    Math.sqrt(logs.reduce((a, b) => a + (b - muLog) ** 2, 0) / n)
  );
  const pdf = (x: number) =>
    x <= 0 ? 0 : normalPdf(Math.log(x), muLog, sdLog) / x;
  const cdf = (x: number) => (x <= 0 ? 0 : normalCdf(Math.log(x), muLog, sdLog));
  const quantile = (p: number) => Math.exp(muLog + sdLog * normalQuantile(p));
  const logLik = sorted.reduce((s, x) => s + Math.log(Math.max(1e-300, pdf(x))), 0);
  const k = 2;
  const { adStat, adPValue } = computeAndersonDarling(sorted, cdf);
  return {
    family: 'lognormal',
    label: 'LogNormal',
    valid: true,
    paramSummary: `μ_log=${muLog.toFixed(3)}, σ_log=${sdLog.toFixed(3)}`,
    params: [muLog, sdLog],
    logLik,
    aic: 2 * k - 2 * logLik,
    bic: k * Math.log(n) - 2 * logLik,
    adStat,
    adPValue,
    pdf,
    cdf,
    quantile,
  };
}

function fitWeibull(sorted: number[]): FittedDistribution {
  if (sorted[0] <= 0) {
    return {
      family: 'weibull',
      label: 'Weibull',
      valid: false,
      reason: 'Requires all values > 0',
      paramSummary: 'N/A (x ≤ 0)',
      params: [],
      logLik: -Infinity,
      aic: Infinity,
      bic: Infinity,
      adStat: Infinity,
      adPValue: null,
      pdf: () => 0,
      cdf: () => 0,
      quantile: () => 0,
    };
  }
  const n = sorted.length;
  const logs = sorted.map((x) => Math.log(x));
  const meanLog = logs.reduce((a, b) => a + b, 0) / n;
  const sdLog =
    Math.sqrt(logs.reduce((a, b) => a + (b - meanLog) ** 2, 0) / Math.max(1, n - 1)) ||
    0.5;
  let kShape = Math.max(0.2, Math.min(20, 1.28 / sdLog));

  // Newton-Raphson on profile likelihood equation
  for (let iter = 0; iter < 40; iter++) {
    let sumXk = 0;
    let sumXkLog = 0;
    let sumXkLog2 = 0;
    for (let i = 0; i < n; i++) {
      const lx = logs[i];
      const xk = Math.exp(kShape * lx);
      sumXk += xk;
      sumXkLog += xk * lx;
      sumXkLog2 += xk * lx * lx;
    }
    const r1 = sumXkLog / sumXk;
    const g = 1 / kShape + meanLog - r1;
    const dr1 = (sumXkLog2 * sumXk - sumXkLog * sumXkLog) / (sumXk * sumXk);
    const gp = -1 / (kShape * kShape) - dr1;
    const step = g / gp;
    kShape = Math.max(0.1, Math.min(80, kShape - step));
    if (Math.abs(step) < 1e-8) break;
  }

  const lambda = Math.pow(
    sorted.reduce((s, x) => s + Math.pow(x, kShape), 0) / n,
    1 / kShape
  );

  const pdf = (x: number) => {
    if (x <= 0) return 0;
    const z = x / lambda;
    return (kShape / lambda) * Math.pow(z, kShape - 1) * Math.exp(-Math.pow(z, kShape));
  };
  const cdf = (x: number) =>
    x <= 0 ? 0 : 1 - Math.exp(-Math.pow(x / lambda, kShape));
  const quantile = (p: number) =>
    p <= 0 ? 0 : lambda * Math.pow(-Math.log(Math.max(1e-12, 1 - p)), 1 / kShape);

  const logLik = sorted.reduce((s, x) => s + Math.log(Math.max(1e-300, pdf(x))), 0);
  const { adStat, adPValue } = computeAndersonDarling(sorted, cdf);

  return {
    family: 'weibull',
    label: 'Weibull',
    valid: true,
    paramSummary: `k=${kShape.toFixed(3)}, λ=${lambda.toFixed(3)}`,
    params: [kShape, lambda],
    logLik,
    aic: 4 - 2 * logLik,
    bic: 2 * Math.log(n) - 2 * logLik,
    adStat,
    adPValue,
    pdf,
    cdf,
    quantile,
  };
}

function fitGamma(sorted: number[]): FittedDistribution {
  if (sorted[0] <= 0) {
    return {
      family: 'gamma',
      label: 'Gamma',
      valid: false,
      reason: 'Requires all values > 0',
      paramSummary: 'N/A (x ≤ 0)',
      params: [],
      logLik: -Infinity,
      aic: Infinity,
      bic: Infinity,
      adStat: Infinity,
      adPValue: null,
      pdf: () => 0,
      cdf: () => 0,
      quantile: () => 0,
    };
  }
  const n = sorted.length;
  const meanX = sorted.reduce((a, b) => a + b, 0) / n;
  const meanLog = sorted.reduce((a, b) => a + Math.log(b), 0) / n;
  const s = Math.max(1e-8, Math.log(meanX) - meanLog);
  let alpha = (3 - s + Math.sqrt((s - 3) ** 2 + 24 * s)) / (12 * s);
  alpha = Math.max(0.05, alpha);

  for (let iter = 0; iter < 25; iter++) {
    const f = Math.log(alpha) - digamma(alpha) - s;
    const fp = 1 / alpha - trigamma(alpha);
    const next = Math.max(0.02, alpha - f / fp);
    if (Math.abs(next - alpha) < 1e-8) {
      alpha = next;
      break;
    }
    alpha = next;
  }

  const rate = alpha / meanX;
  const logNorm = alpha * Math.log(rate) - gammaLn(alpha);

  const pdf = (x: number) =>
    x <= 0 ? 0 : Math.exp(logNorm + (alpha - 1) * Math.log(x) - rate * x);
  const cdf = (x: number) => (x <= 0 ? 0 : regularizedGammaP(alpha, rate * x));
  const quantile = (p: number) => gammaQuantile(p, alpha, rate);

  const logLik = sorted.reduce((acc, x) => acc + Math.log(Math.max(1e-300, pdf(x))), 0);
  const { adStat, adPValue } = computeAndersonDarling(sorted, cdf);

  return {
    family: 'gamma',
    label: 'Gamma',
    valid: true,
    paramSummary: `α=${alpha.toFixed(3)}, β=${rate.toFixed(3)}`,
    params: [alpha, rate],
    logLik,
    aic: 4 - 2 * logLik,
    bic: 2 * Math.log(n) - 2 * logLik,
    adStat,
    adPValue,
    pdf,
    cdf,
    quantile,
  };
}

function fitExponential(sorted: number[]): FittedDistribution {
  if (sorted[0] <= 0) {
    return {
      family: 'exponential',
      label: 'Exponential',
      valid: false,
      reason: 'Requires all values > 0',
      paramSummary: 'N/A (x ≤ 0)',
      params: [],
      logLik: -Infinity,
      aic: Infinity,
      bic: Infinity,
      adStat: Infinity,
      adPValue: null,
      pdf: () => 0,
      cdf: () => 0,
      quantile: () => 0,
    };
  }
  const n = sorted.length;
  const meanX = sorted.reduce((a, b) => a + b, 0) / n;
  const rate = 1 / Math.max(1e-9, meanX);
  const pdf = (x: number) => (x < 0 ? 0 : rate * Math.exp(-rate * x));
  const cdf = (x: number) => (x < 0 ? 0 : 1 - Math.exp(-rate * x));
  const quantile = (p: number) =>
    p <= 0 ? 0 : -Math.log(Math.max(1e-12, 1 - p)) / rate;
  const logLik = sorted.reduce((acc, x) => acc + Math.log(Math.max(1e-300, pdf(x))), 0);
  const { adStat, adPValue } = computeAndersonDarling(sorted, cdf);

  return {
    family: 'exponential',
    label: 'Exponential',
    valid: true,
    paramSummary: `λ=${rate.toFixed(4)}`,
    params: [rate],
    logLik,
    aic: 2 - 2 * logLik,
    bic: Math.log(n) - 2 * logLik,
    adStat,
    adPValue,
    pdf,
    cdf,
    quantile,
  };
}

function computeQuantileCapability(
  fit: FittedDistribution,
  rawSorted: number[],
  lsl: number | null,
  usl: number | null
): QuantileCapabilityResult | null {
  if (lsl === null && usl === null) return null;
  const xLow = fit.quantile(0.00135);
  const xMed = fit.quantile(0.5);
  const xHigh = fit.quantile(0.99865);

  const pp =
    lsl !== null && usl !== null && xHigh > xLow
      ? (usl - lsl) / (xHigh - xLow)
      : null;
  const ppl = lsl !== null && xMed > xLow ? (xMed - lsl) / (xMed - xLow) : null;
  const ppu = usl !== null && xHigh > xMed ? (usl - xMed) / (xHigh - xMed) : null;
  const ppk =
    ppl !== null && ppu !== null
      ? Math.min(ppl, ppu)
      : ppl !== null
      ? ppl
      : ppu;

  const expBelow = lsl !== null ? fit.cdf(lsl) : 0;
  const expAbove = usl !== null ? Math.max(0, 1 - fit.cdf(usl)) : 0;

  const n = rawSorted.length;
  const obsBelowLslPct =
    lsl !== null ? (rawSorted.filter((v) => v < lsl).length / n) * 100 : null;
  const obsAboveUslPct =
    usl !== null ? (rawSorted.filter((v) => v > usl).length / n) * 100 : null;

  return {
    pp,
    ppl,
    ppu,
    ppk,
    xLow,
    xMed,
    xHigh,
    expBelowLslPct: lsl !== null ? expBelow * 100 : null,
    expAboveUslPct: usl !== null ? expAbove * 100 : null,
    expTotalPpm: (expBelow + expAbove) * 1e6,
    obsBelowLslPct,
    obsAboveUslPct,
  };
}

function boxCoxTransform(x: number, lambda: number): number {
  if (Math.abs(lambda) < 1e-6) return Math.log(x);
  return (Math.pow(x, lambda) - 1) / lambda;
}

function computeBoxCoxAnalysis(
  sorted: number[],
  lsl: number | null,
  usl: number | null,
  lambdaOverride: number | null
): BoxCoxResult | null {
  if (sorted.length < 5 || sorted[0] <= 0) return null;

  const n = sorted.length;
  const sumLog = sorted.reduce((s, x) => s + Math.log(x), 0);

  let bestLambda = 1;
  let bestLl = -Infinity;
  for (let lam = -3; lam <= 3.0001; lam += 0.05) {
    const l = Math.round(lam * 100) / 100;
    const ys = sorted.map((x) => boxCoxTransform(x, l));
    const m = ys.reduce((a, b) => a + b, 0) / n;
    const varY = Math.max(1e-12, ys.reduce((a, b) => a + (b - m) ** 2, 0) / n);
    const ll = -0.5 * n * Math.log(varY) + (l - 1) * sumLog;
    if (ll > bestLl) {
      bestLl = ll;
      bestLambda = l;
    }
  }

  const appliedLambda = lambdaOverride !== null ? lambdaOverride : bestLambda;
  const transformed = sorted.map((x) => boxCoxTransform(x, appliedLambda)).sort((a, b) => a - b);
  const tFit = fitNormal(transformed);
  const tMean = tFit.params[0];
  const tSd = tFit.params[1];

  const tLsl = lsl !== null && lsl > 0 ? boxCoxTransform(lsl, appliedLambda) : null;
  const tUsl = usl !== null && usl > 0 ? boxCoxTransform(usl, appliedLambda) : null;

  const transformedPp =
    tLsl !== null && tUsl !== null && tSd > 0
      ? (tUsl - tLsl) / (6 * tSd)
      : null;
  const tPpl = tLsl !== null && tSd > 0 ? (tMean - tLsl) / (3 * tSd) : null;
  const tPpu = tUsl !== null && tSd > 0 ? (tUsl - tMean) / (3 * tSd) : null;
  const transformedPpk =
    tPpl !== null && tPpu !== null
      ? Math.min(tPpl, tPpu)
      : tPpl !== null
      ? tPpl
      : tPpu;

  const pLo = tLsl !== null ? normalCdf(tLsl, tMean, tSd) : 0;
  const pHi = tUsl !== null ? Math.max(0, 1 - normalCdf(tUsl, tMean, tSd)) : 0;

  return {
    optimalLambda: bestLambda,
    appliedLambda,
    transformedAdStat: tFit.adStat,
    transformedPp,
    transformedPpk,
    transformedPpm:
      tLsl !== null || tUsl !== null ? (pLo + pHi) * 1e6 : null,
  };
}

export function computeDistCapabilityAnalysis(
  dataset: Dataset,
  config: DistFitConfig,
  uiTheme: UiTheme = 'light'
): DistCapabilityAnalysis {
  const empty = (error: string): DistCapabilityAnalysis => ({
    valid: false,
    error,
    n: 0,
    mean: 0,
    sd: 0,
    skewness: 0,
    kurtosisExcess: 0,
    fits: [],
    selectedFit: null,
    normalCapability: null,
    selectedCapability: null,
    boxCox: null,
    densityFigure: { data: [], layout: {} },
    qqFigure: { data: [], layout: {} },
  });

  if (!config.measureCol) {
    return empty('Drop or select a continuous numeric variable to fit distributions.');
  }

  const values: number[] = [];
  dataset.rows.forEach((r) => {
    const v = getNumeric(r[config.measureCol!]);
    if (v !== null) values.push(v);
  });

  if (values.length < 5) {
    return empty('At least 5 valid numeric observations are required.');
  }

  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((a, b) => a + b, 0) / n;
  const sd = Math.max(
    1e-9,
    Math.sqrt(sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1))
  );
  const m3 = sorted.reduce((a, b) => a + ((b - mean) / sd) ** 3, 0) / n;
  const m4 = sorted.reduce((a, b) => a + ((b - mean) / sd) ** 4, 0) / n;

  const fits = [
    fitNormal(sorted),
    fitLogNormal(sorted),
    fitWeibull(sorted),
    fitGamma(sorted),
    fitExponential(sorted),
  ].sort((a, b) => a.aic - b.aic);

  const selectedFit =
    fits.find((f) => f.family === config.selectedDist && f.valid) ??
    fits.find((f) => f.valid) ??
    null;

  const lsl = getNumeric(config.lsl);
  const target = getNumeric(config.target);
  const usl = getNumeric(config.usl);

  const normalFit = fits.find((f) => f.family === 'normal') ?? null;
  const normalCapability = normalFit
    ? computeQuantileCapability(normalFit, sorted, lsl, usl)
    : null;
  const selectedCapability = selectedFit
    ? computeQuantileCapability(selectedFit, sorted, lsl, usl)
    : null;

  const lamOverride = getNumeric(config.boxCoxLambdaOverride);
  const boxCox = computeBoxCoxAnalysis(sorted, lsl, usl, lamOverride);

  const t = getThemePlotTokens(uiTheme);
  const minX = sorted[0];
  const maxX = sorted[n - 1];
  const span = Math.max(1e-6, maxX - minX);
  const gridMin = minX - span * 0.12;
  const gridMax = maxX + span * 0.15;
  const steps = 120;
  const xs = Array.from(
    { length: steps },
    (_, i) => gridMin + ((gridMax - gridMin) * i) / (steps - 1)
  );

  const densityTraces: Data[] = [
    {
      type: 'histogram',
      name: 'Observed',
      x: sorted,
      histnorm: 'probability density',
      nbinsx: Math.min(30, Math.max(10, Math.round(Math.sqrt(n) * 1.4))),
      marker: {
        color: uiTheme === 'dark' ? 'rgba(96,165,250,0.32)' : 'rgba(29,78,216,0.22)',
        line: { color: t.primaryColor, width: 1 },
      },
    } as Data,
  ];

  if (normalFit && selectedFit && selectedFit.family !== 'normal') {
    densityTraces.push({
      type: 'scatter',
      mode: 'lines',
      name: 'Normal Reference',
      x: xs,
      y: xs.map((x) => normalFit.pdf(x)),
      line: { color: t.textColor, width: 1.6, dash: 'dot' },
    });
  }

  if (selectedFit) {
    densityTraces.push({
      type: 'scatter',
      mode: 'lines',
      name: `${selectedFit.label} Fit`,
      x: xs,
      y: xs.map((x) => selectedFit.pdf(x)),
      line: { color: t.accentCrimson, width: 2.5 },
    });
  }

  const shapes: NonNullable<Layout['shapes']> = [];
  const annotations: NonNullable<Layout['annotations']> = [];
  if (lsl !== null) {
    shapes.push({
      type: 'line',
      x0: lsl,
      x1: lsl,
      yref: 'paper',
      y0: 0,
      y1: 1,
      line: { color: t.accentCrimson, width: 1.8, dash: 'dash' },
    });
    annotations.push({
      x: lsl,
      y: 1,
      yref: 'paper',
      text: 'LSL',
      showarrow: false,
      yanchor: 'bottom',
      font: { size: 10, color: t.accentCrimson, family: t.fontFamily },
    });
  }
  if (target !== null) {
    shapes.push({
      type: 'line',
      x0: target,
      x1: target,
      yref: 'paper',
      y0: 0,
      y1: 1,
      line: { color: t.accentEmerald, width: 1.4, dash: 'dot' },
    });
  }
  if (usl !== null) {
    shapes.push({
      type: 'line',
      x0: usl,
      x1: usl,
      yref: 'paper',
      y0: 0,
      y1: 1,
      line: { color: t.accentCrimson, width: 1.8, dash: 'dash' },
    });
    annotations.push({
      x: usl,
      y: 1,
      yref: 'paper',
      text: 'USL',
      showarrow: false,
      yanchor: 'bottom',
      font: { size: 10, color: t.accentCrimson, family: t.fontFamily },
    });
  }

  const densityFigure = {
    data: densityTraces,
    layout: applyThemeToLayout(
      {
        title: {
          text: `${config.measureCol}: ${selectedFit?.label ?? 'Distribution'} Fit vs Capability Limits`,
        },
        margin: { l: 54, r: 18, t: 46, b: 48 },
        xaxis: { title: { text: config.measureCol } },
        yaxis: { title: { text: 'Density' } },
        legend: { orientation: 'h', y: -0.2 },
        shapes,
        annotations,
      },
      uiTheme
    ),
  };

  // Interactive Probability / Q-Q Plot with 95% confidence envelope
  const qqTraces: Data[] = [];
  if (selectedFit) {
    const probs = sorted.map((_, i) => (i + 1 - 0.3) / (n + 0.4));
    const theoQ = probs.map((p) => selectedFit.quantile(p));
    const envLow = probs.map((p) => {
      const seP = 1.96 * Math.sqrt((p * (1 - p)) / n);
      return selectedFit.quantile(Math.max(0.001, p - seP));
    });
    const envHigh = probs.map((p) => {
      const seP = 1.96 * Math.sqrt((p * (1 - p)) / n);
      return selectedFit.quantile(Math.min(0.999, p + seP));
    });

    const minQ = Math.min(...theoQ, ...sorted);
    const maxQ = Math.max(...theoQ, ...sorted);

    qqTraces.push(
      {
        type: 'scatter',
        mode: 'lines',
        name: '95% CI Lower',
        x: theoQ,
        y: envLow,
        line: { width: 1, dash: 'dot', color: t.gridColor },
        showlegend: false,
      },
      {
        type: 'scatter',
        mode: 'lines',
        name: '95% CI Upper',
        x: theoQ,
        y: envHigh,
        fill: 'tonexty',
        fillcolor: uiTheme === 'dark' ? 'rgba(96,165,250,0.12)' : 'rgba(29,78,216,0.08)',
        line: { width: 1, dash: 'dot', color: t.gridColor },
        showlegend: true,
      },
      {
        type: 'scatter',
        mode: 'lines',
        name: 'Identity (y = x)',
        x: [minQ, maxQ],
        y: [minQ, maxQ],
        line: { color: t.accentCrimson, width: 1.6, dash: 'dash' },
      },
      {
        type: 'scatter',
        mode: 'markers',
        name: 'Sample Quantiles',
        x: theoQ,
        y: sorted,
        marker: { color: t.primaryColor, size: 6, opacity: 0.85 },
      }
    );
  }

  const qqFigure = {
    data: qqTraces,
    layout: applyThemeToLayout(
      {
        title: { text: `${selectedFit?.label ?? ''} Q-Q Probability Plot` },
        margin: { l: 54, r: 18, t: 42, b: 48 },
        xaxis: { title: { text: `Theoretical ${selectedFit?.label ?? ''} Quantiles` } },
        yaxis: { title: { text: `Observed ${config.measureCol}` } },
        legend: { orientation: 'h', y: -0.2 },
      },
      uiTheme
    ),
  };

  return {
    valid: true,
    n,
    mean,
    sd,
    skewness: m3,
    kurtosisExcess: m4 - 3,
    fits,
    selectedFit,
    normalCapability,
    selectedCapability,
    boxCox,
    densityFigure,
    qqFigure,
  };
}

export function generateDistFitRCode(dataset: Dataset, config: DistFitConfig): string {
  const col = config.measureCol ?? 'measurement';
  const rDist = config.selectedDist === 'lognormal' ? 'lnorm' : config.selectedDist === 'exponential' ? 'exp' : config.selectedDist;
  const lsl = getNumeric(config.lsl);
  const usl = getNumeric(config.usl);

  const lines = [
    'library(fitdistrplus)',
    'library(goftest)',
    'library(MASS)',
    '',
    `x <- na.omit(${dataset.rObjectName}$${col})`,
    '',
    '# Fit candidate parametric distributions',
    'fits <- list(',
    '  normal      = fitdistrplus::fitdist(x, "norm"),',
    '  lognormal   = fitdistrplus::fitdist(x[x > 0], "lnorm"),',
    '  weibull     = fitdistrplus::fitdist(x[x > 0], "weibull"),',
    '  gamma       = fitdistrplus::fitdist(x[x > 0], "gamma"),',
    '  exponential = fitdistrplus::fitdist(x[x > 0], "exp")',
    ')',
    '',
    'fitdistrplus::gofstat(fits)',
    `fit_sel <- fits[["${config.selectedDist}"]]`,
    'fitdistrplus::qqcomp(fit_sel)',
  ];

  if (lsl !== null || usl !== null) {
    lines.push(
      '',
      '# ISO 22514 Quantile-based Non-Normal Capability (Pp / Ppk)',
      `q_fn <- get("q${rDist}", mode = "function")`,
      `est <- as.list(fit_sel$estimate)`,
      'q00135 <- do.call(q_fn, c(list(p = 0.00135), est))',
      'q50    <- do.call(q_fn, c(list(p = 0.50), est))',
      'q99865 <- do.call(q_fn, c(list(p = 0.99865), est))',
      ...(lsl !== null && usl !== null
        ? [`pp  <- (${usl} - ${lsl}) / (q99865 - q00135)`]
        : []),
      ...(lsl !== null ? [`ppl <- (q50 - ${lsl}) / (q50 - q00135)`] : []),
      ...(usl !== null ? [`ppu <- (${usl} - q50) / (q99865 - q50)`] : []),
      'ppk <- min(c(' +
        [lsl !== null ? 'ppl' : null, usl !== null ? 'ppu' : null]
          .filter(Boolean)
          .join(', ') +
        '))'
    );
  }

  if (config.useBoxCox) {
    lines.push(
      '',
      '# Box-Cox Optimal Power Transformation',
      'bc <- MASS::boxcox(x ~ 1, lambda = seq(-3, 3, by = 0.05), plotit = FALSE)',
      'lambda_opt <- bc$x[which.max(bc$y)]',
      'x_trans <- if (abs(lambda_opt) < 1e-4) log(x) else (x^lambda_opt - 1) / lambda_opt'
    );
  }

  return lines.join('\n');
}
