import type { Data, Layout, LayoutAxis, Scene, Shape } from 'plotly.js';
import {
  ColorPalette,
  ColumnSummary,
  DataRow,
  Dataset,
  DropZones,
  PlotGeom,
  PlotOptions,
  UiTheme,
} from '../types/eda';
import { getThemeAxisConfig, getThemePlotTokens } from './plotlyTheme';
import { computeDescriptiveStats, getTCritical } from './summaryStats';

const PALETTES: Record<ColorPalette, string[]> = {
  'Okabe-Ito': [
    '#0072B2',
    '#E69F00',
    '#009E73',
    '#D55E00',
    '#CC79A7',
    '#56B4E9',
    '#F0E442',
    '#333333',
  ],
  Tableau10: [
    '#4E79A7',
    '#F28E2B',
    '#E15759',
    '#76B7B2',
    '#59A14F',
    '#EDC948',
    '#B07AA1',
    '#FF9DA7',
  ],
  Set1: [
    '#E41A1C',
    '#377EB8',
    '#4DAF4A',
    '#984EA3',
    '#FF7F00',
    '#A65628',
    '#F781BF',
    '#666666',
  ],
  Dark2: [
    '#1B9E77',
    '#D95F02',
    '#7570B3',
    '#E7298A',
    '#66A61E',
    '#E6AB02',
    '#A6761D',
    '#666666',
  ],
  Viridis: [
    '#440154',
    '#414487',
    '#2A788E',
    '#22A884',
    '#7AD151',
    '#FDE725',
  ],
};

const MARKER_SYMBOLS = [
  'circle',
  'square',
  'diamond',
  'triangle-up',
  'cross',
  'x',
  'star',
];

export function resolveEffectiveGeom(
  geom: PlotGeom,
  zones: DropZones,
  colMap: Map<string, ColumnSummary>
): Exclude<PlotGeom, 'auto'> {
  if (geom !== 'auto') return geom;

  const xCol = zones.x ? colMap.get(zones.x) : undefined;
  const yCol = zones.y ? colMap.get(zones.y) : undefined;

  if (xCol && yCol) {
    if (xCol.modelingType === 'continuous' && yCol.modelingType === 'continuous') {
      return 'point';
    }
    if (xCol.modelingType === 'categorical' && yCol.modelingType === 'continuous') {
      return 'boxplot';
    }
    if (xCol.modelingType === 'continuous' && yCol.modelingType === 'categorical') {
      return 'boxplot';
    }
    return 'bar';
  }

  if (xCol && !yCol) {
    return xCol.modelingType === 'continuous' ? 'histogram' : 'bar';
  }

  if (!xCol && yCol) {
    return yCol.modelingType === 'continuous' ? 'boxplot' : 'bar';
  }

  return 'point';
}

function getNumeric(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function computeLinearFit(
  xs: number[],
  ys: number[],
  confLevel = 0.95,
  steps = 40
) {
  const n = xs.length;
  if (n < 3) return null;

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    sxx += dx * dx;
    sxy += dx * (ys[i] - meanY);
  }
  if (sxx === 0) return null;

  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;

  let sse = 0;
  for (let i = 0; i < n; i++) {
    const pred = intercept + slope * xs[i];
    sse += (ys[i] - pred) ** 2;
  }
  const df = Math.max(1, n - 2);
  const se = Math.sqrt(sse / df);
  const tCrit = getTCritical(df, confLevel);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const fitX: number[] = [];
  const fitY: number[] = [];
  const upper: number[] = [];
  const lower: number[] = [];

  for (let i = 0; i < steps; i++) {
    const x = minX + ((maxX - minX) * i) / (steps - 1);
    const y = intercept + slope * x;
    const margin = tCrit * se * Math.sqrt(1 / n + (x - meanX) ** 2 / sxx);
    fitX.push(x);
    fitY.push(y);
    upper.push(y + margin);
    lower.push(y - margin);
  }

  return { fitX, fitY, upper, lower };
}

function computeLoessFit(
  xs: number[],
  ys: number[],
  confLevel = 0.95,
  span = 0.65,
  steps = 40
) {
  const n = xs.length;
  if (n < 5) return computeLinearFit(xs, ys, confLevel, steps);

  const paired = xs.map((x, i) => ({ x, y: ys[i] })).sort((a, b) => a.x - b.x);
  const minX = paired[0].x;
  const maxX = paired[n - 1].x;
  if (maxX === minX) return null;

  const k = Math.max(4, Math.floor(n * span));
  const fitX: number[] = [];
  const fitY: number[] = [];
  const upper: number[] = [];
  const lower: number[] = [];

  for (let s = 0; s < steps; s++) {
    const x0 = minX + ((maxX - minX) * s) / (steps - 1);
    const dists = paired.map((p) => ({
      ...p,
      d: Math.abs(p.x - x0),
    }));
    dists.sort((a, b) => a.d - b.d);
    const neighborhood = dists.slice(0, k);
    const maxD = neighborhood[neighborhood.length - 1].d || 1e-6;

    let sumW = 0;
    let sumWX = 0;
    let sumWY = 0;
    let sumWXX = 0;
    let sumWXY = 0;

    for (const pt of neighborhood) {
      const u = Math.min(1, pt.d / maxD);
      const w = Math.pow(1 - Math.pow(u, 3), 3);
      sumW += w;
      sumWX += w * pt.x;
      sumWY += w * pt.y;
      sumWXX += w * pt.x * pt.x;
      sumWXY += w * pt.x * pt.y;
    }

    const denom = sumW * sumWXX - sumWX * sumWX;
    let yHat: number;
    if (Math.abs(denom) < 1e-10) {
      yHat = sumWY / (sumW || 1);
    } else {
      const b1 = (sumW * sumWXY - sumWX * sumWY) / denom;
      const b0 = (sumWY - b1 * sumWX) / sumW;
      yHat = b0 + b1 * x0;
    }

    let wResSq = 0;
    for (const pt of neighborhood) {
      const u = Math.min(1, pt.d / maxD);
      const w = Math.pow(1 - Math.pow(u, 3), 3);
      wResSq += w * (pt.y - yHat) ** 2;
    }
    const tCrit = getTCritical(Math.max(1, k - 1), confLevel);
    const localSE = Math.sqrt(wResSq / Math.max(1, sumW)) * (tCrit / Math.sqrt(k));

    fitX.push(x0);
    fitY.push(yHat);
    upper.push(yHat + localSE);
    lower.push(yHat - localSE);
  }

  return { fitX, fitY, upper, lower };
}

function computeKDE(vals: number[], steps = 60) {
  if (vals.length < 2) return null;
  const n = vals.length;
  const mean = vals.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1)) || 1;
  const bandwidth = 1.06 * sd * Math.pow(n, -0.2);
  const min = Math.min(...vals) - bandwidth * 1.5;
  const max = Math.max(...vals) + bandwidth * 1.5;

  const xs: number[] = [];
  const ys: number[] = [];
  const norm = 1 / (n * bandwidth * Math.sqrt(2 * Math.PI));

  for (let i = 0; i < steps; i++) {
    const x = min + ((max - min) * i) / (steps - 1);
    let sum = 0;
    for (let j = 0; j < n; j++) {
      const z = (x - vals[j]) / bandwidth;
      sum += Math.exp(-0.5 * z * z);
    }
    xs.push(x);
    ys.push(sum * norm);
  }

  return { xs, ys };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const MARKER_SYMBOLS_3D = ['circle', 'square', 'diamond', 'cross', 'x'] as const;
const usesNistPlotStyle = (theme: UiTheme) => theme === 'nist' || theme === 'win95';

function mapPaletteToColorscale(palette: ColorPalette, uiTheme: UiTheme): string {
  if (palette === 'Viridis') return 'Viridis';
  if (palette === 'Tableau10') return 'Cividis';
  if (palette === 'Set1') return 'Portland';
  if (palette === 'Dark2') return 'YlGnBu';
  return usesNistPlotStyle(uiTheme) ? 'YlGnBu' : 'Viridis';
}

function solveLinearSystem(matrix: number[][], rhs: number[]): number[] | null {
  const p = rhs.length;
  const aug = matrix.map((row, i) => [...row, rhs[i]]);

  for (let col = 0; col < p; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(aug[col][col]);
    for (let r = col + 1; r < p; r++) {
      const val = Math.abs(aug[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }
    if (maxVal < 1e-12) return null;
    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }

    const pivot = aug[col][col];
    for (let c = col; c <= p; c++) {
      aug[col][c] /= pivot;
    }
    for (let r = 0; r < p; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let c = col; c <= p; c++) {
        aug[r][c] -= factor * aug[col][c];
      }
    }
  }

  return aug.map((row) => row[p]);
}

function computeQuadraticSurfaceGrid(
  xs: number[],
  ys: number[],
  zs: number[],
  gridSize = 28
): { gx: number[]; gy: number[]; gz: number[][]; rSquared: number | null } | null {
  const n = xs.length;
  if (n < 4) return null;

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  if (maxX === minX || maxY === minY) return null;

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  const sdX = Math.sqrt(xs.reduce((a, b) => a + (b - meanX) ** 2, 0) / n) || 1;
  const sdY = Math.sqrt(ys.reduce((a, b) => a + (b - meanY) ** 2, 0) / n) || 1;

  const useQuadratic = n >= 8;
  const p = useQuadratic ? 6 : 3;

  const basis = (x: number, y: number): number[] => {
    const u = (x - meanX) / sdX;
    const v = (y - meanY) / sdY;
    return useQuadratic ? [1, u, v, u * u, v * v, u * v] : [1, u, v];
  };

  const xtx = Array.from({ length: p }, () => Array(p).fill(0));
  const xtz = Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    const row = basis(xs[i], ys[i]);
    for (let r = 0; r < p; r++) {
      xtz[r] += row[r] * zs[i];
      for (let c = 0; c < p; c++) {
        xtx[r][c] += row[r] * row[c];
      }
    }
  }

  // Mild ridge stabilization on non-intercept terms for collinear engineering designs
  for (let r = 1; r < p; r++) {
    xtx[r][r] += 1e-3;
  }

  const beta = solveLinearSystem(xtx, xtz);
  if (!beta) return null;

  const evalAt = (x: number, y: number) => {
    const row = basis(x, y);
    let pred = 0;
    for (let k = 0; k < p; k++) pred += row[k] * beta[k];
    return pred;
  };

  const meanZ = zs.reduce((a, b) => a + b, 0) / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = evalAt(xs[i], ys[i]);
    ssRes += (zs[i] - pred) ** 2;
    ssTot += (zs[i] - meanZ) ** 2;
  }
  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : null;

  const gx: number[] = [];
  const gy: number[] = [];
  for (let i = 0; i < gridSize; i++) {
    gx.push(minX + ((maxX - minX) * i) / (gridSize - 1));
    gy.push(minY + ((maxY - minY) * i) / (gridSize - 1));
  }

  const gz: number[][] = [];
  for (let yi = 0; yi < gridSize; yi++) {
    const rowVals: number[] = [];
    for (let xi = 0; xi < gridSize; xi++) {
      rowVals.push(evalAt(gx[xi], gy[yi]));
    }
    gz.push(rowVals);
  }

  return { gx, gy, gz, rSquared };
}

function computeBivariateKdeGrid(
  xs: number[],
  ys: number[],
  gridSize = 28
): { gx: number[]; gy: number[]; gz: number[][] } | null {
  const n = xs.length;
  if (n < 3) return null;

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  const sdX = Math.sqrt(xs.reduce((a, b) => a + (b - meanX) ** 2, 0) / Math.max(1, n - 1)) || 1;
  const sdY = Math.sqrt(ys.reduce((a, b) => a + (b - meanY) ** 2, 0) / Math.max(1, n - 1)) || 1;

  const hx = Math.max(1e-6, 1.06 * sdX * Math.pow(n, -1 / 6));
  const hy = Math.max(1e-6, 1.06 * sdY * Math.pow(n, -1 / 6));

  const minX = Math.min(...xs) - hx * 0.75;
  const maxX = Math.max(...xs) + hx * 0.75;
  const minY = Math.min(...ys) - hy * 0.75;
  const maxY = Math.max(...ys) + hy * 0.75;
  if (maxX === minX || maxY === minY) return null;

  const gx: number[] = [];
  const gy: number[] = [];
  for (let i = 0; i < gridSize; i++) {
    gx.push(minX + ((maxX - minX) * i) / (gridSize - 1));
    gy.push(minY + ((maxY - minY) * i) / (gridSize - 1));
  }

  const norm = 1 / (2 * Math.PI * n * hx * hy);
  const gz: number[][] = [];
  for (let yi = 0; yi < gridSize; yi++) {
    const rowVals: number[] = [];
    for (let xi = 0; xi < gridSize; xi++) {
      let sum = 0;
      for (let k = 0; k < n; k++) {
        const zx = (gx[xi] - xs[k]) / hx;
        const zy = (gy[yi] - ys[k]) / hy;
        sum += Math.exp(-0.5 * (zx * zx + zy * zy));
      }
      rowVals.push(sum * norm);
    }
    gz.push(rowVals);
  }

  return { gx, gy, gz };
}

export interface BuiltPlotlyFigure {
  data: Data[];
  layout: Partial<Layout>;
  effectiveGeom: Exclude<PlotGeom, 'auto'>;
  summaryNote: string;
}

export function buildPlotlyFigure(
  dataset: Dataset,
  zones: DropZones,
  geom: PlotGeom,
  options: PlotOptions,
  selectedIndices: Set<number>,
  uiTheme: UiTheme = 'light'
): BuiltPlotlyFigure {
  const colMap = new Map(dataset.columns.map((c) => [c.name, c]));
  const effectiveGeom = resolveEffectiveGeom(geom, zones, colMap);
  const effectiveTheme: UiTheme =
    options.theme === 'theme_nist'
      ? 'nist'
      : options.theme === 'theme_dark'
      ? 'dark'
      : uiTheme;
  const themeTokens = getThemePlotTokens(effectiveTheme);
  const palette =
    usesNistPlotStyle(effectiveTheme) && options.palette === 'Okabe-Ito'
      ? themeTokens.paletteOverride ?? PALETTES['Okabe-Ito']
      : effectiveTheme === 'dark' && options.palette === 'Okabe-Ito'
      ? themeTokens.paletteOverride ?? PALETTES['Okabe-Ito']
      : PALETTES[options.palette] ?? PALETTES['Okabe-Ito'];
  const colorscale = mapPaletteToColorscale(options.palette, effectiveTheme);

  const xCol = zones.x ? colMap.get(zones.x) : undefined;
  const yCol = zones.y ? colMap.get(zones.y) : undefined;
  const colorCol = zones.color ? colMap.get(zones.color) : undefined;
  const zCol = zones.z
    ? colMap.get(zones.z)
    : colorCol?.modelingType === 'continuous' &&
      (effectiveGeom === 'contour' ||
        effectiveGeom === 'surface' ||
        effectiveGeom === 'scatter3d')
    ? colorCol
    : undefined;
  const sizeCol = zones.size ? colMap.get(zones.size) : undefined;
  const shapeCol = zones.shape ? colMap.get(zones.shape) : undefined;

  if (!xCol && !yCol) {
    return {
      data: [],
      layout: getBaseThemeLayout(
        options,
        'Drag variables to X or Y drop zones to render',
        uiTheme
      ),
      effectiveGeom,
      summaryNote: 'Drop at least one variable into X or Y.',
    };
  }

  if ((effectiveGeom === 'contour' || effectiveGeom === 'surface') && (!xCol || !yCol)) {
    return {
      data: [],
      layout: getBaseThemeLayout(
        options,
        'Assign both X and Y variables for Contour / 3D Surface',
        uiTheme
      ),
      effectiveGeom,
      summaryNote: 'Assign continuous X and Y variables (plus optional Z response).',
    };
  }

  if (effectiveGeom === 'scatter3d' && (!xCol || !yCol || !zCol)) {
    return {
      data: [],
      layout: getBaseThemeLayout(
        options,
        'Assign X, Y, and Z variables for 3D Scatter Plot',
        uiTheme
      ),
      effectiveGeom,
      summaryNote: 'Assign continuous X, Y, and Z variables to render 3D scatter.',
    };
  }

  // Faceting partitions
  const facetXLevels = zones.facetX
    ? Array.from(
        new Set(
          dataset.rows
            .map((r) => r[zones.facetX!])
            .filter((v) => v !== null && v !== undefined && v !== '')
            .map(String)
        )
      ).slice(0, 6)
    : [null];

  const facetYLevels = zones.facetY
    ? Array.from(
        new Set(
          dataset.rows
            .map((r) => r[zones.facetY!])
            .filter((v) => v !== null && v !== undefined && v !== '')
            .map(String)
        )
      ).slice(0, 5)
    : [null];

  const nCols = Math.max(1, facetXLevels.length);
  const nRows = Math.max(1, facetYLevels.length);
  const hasSelection = selectedIndices.size > 0;

  // Determine discrete color groups if colorCol is categorical or low cardinality
  const isColorContinuous =
    colorCol?.modelingType === 'continuous' &&
    (effectiveGeom === 'point' ||
      effectiveGeom === 'smooth' ||
      effectiveGeom === 'scatter3d');

  const colorLevels: Array<string | null> =
    colorCol && !isColorContinuous
      ? Array.from(
          new Set(
            dataset.rows
              .map((r) => r[colorCol.name])
              .filter((v) => v !== null && v !== undefined && v !== '')
              .map(String)
          )
        ).slice(0, 12)
      : [null];

  const shapeLevels: string[] = shapeCol
    ? Array.from(
        new Set(
          dataset.rows
            .map((r) => r[shapeCol.name])
            .filter((v) => v !== null && v !== undefined && v !== '')
            .map(String)
        )
      ).slice(0, 7)
    : [];

  // Size scaling helper
  let sizeMin = 0;
  let sizeMax = 1;
  if (sizeCol && sizeCol.min !== undefined && sizeCol.max !== undefined) {
    sizeMin = sizeCol.min;
    sizeMax = sizeCol.max === sizeCol.min ? sizeCol.min + 1 : sizeCol.max;
  }

  const traces: Data[] = [];
  const legendShown = new Set<string>();
  let fittedR2: number | null = null;

  for (let rIdx = 0; rIdx < nRows; rIdx++) {
    for (let cIdx = 0; cIdx < nCols; cIdx++) {
      const fy = facetYLevels[rIdx];
      const fx = facetXLevels[cIdx];
      const axisNum = rIdx * nCols + cIdx + 1;
      const xaxisName = axisNum === 1 ? 'x' : `x${axisNum}`;
      const yaxisName = axisNum === 1 ? 'y' : `y${axisNum}`;
      const sceneName = axisNum === 1 ? 'scene' : `scene${axisNum}`;

      const cellRows: Array<{ row: DataRow; idx: number }> = [];
      dataset.rows.forEach((row, idx) => {
        if (fx !== null && String(row[zones.facetX!]) !== fx) return;
        if (fy !== null && String(row[zones.facetY!]) !== fy) return;
        cellRows.push({ row, idx });
      });

      if (cellRows.length === 0) continue;

      for (let gIdx = 0; gIdx < colorLevels.length; gIdx++) {
        const colorLevel = colorLevels[gIdx];
        const groupColor = palette[gIdx % palette.length];
        const groupRows =
          colorLevel === null
            ? cellRows
            : cellRows.filter(({ row }) => String(row[colorCol!.name]) === colorLevel);

        if (groupRows.length === 0) continue;

        const legendName = colorLevel ?? (yCol?.name || xCol?.name || 'Series');
        const showLegend = colorLevel !== null && !legendShown.has(legendName);
        if (showLegend) legendShown.add(legendName);

        const hoverTexts = groupRows.map(({ row, idx }) => {
          const parts = [`Row #${idx + 1}`];
          if (xCol) parts.push(`${xCol.name}: ${row[xCol.name] ?? 'NA'}`);
          if (yCol) parts.push(`${yCol.name}: ${row[yCol.name] ?? 'NA'}`);
          if (zCol && zCol.name !== colorCol?.name) {
            parts.push(`${zCol.name}: ${row[zCol.name] ?? 'NA'}`);
          }
          if (colorCol) parts.push(`${colorCol.name}: ${row[colorCol.name] ?? 'NA'}`);
          if (sizeCol) parts.push(`${sizeCol.name}: ${row[sizeCol.name] ?? 'NA'}`);
          if (shapeCol) parts.push(`${shapeCol.name}: ${row[shapeCol.name] ?? 'NA'}`);
          return parts.join('<br>');
        });

        const buildMarkerColors = (defaultColor: string) => {
          if (isColorContinuous && colorCol) {
            return groupRows.map(({ row }) => getNumeric(row[colorCol.name]) ?? 0);
          }
          if (!hasSelection) return hexToRgba(defaultColor, options.alpha);
          return groupRows.map(({ idx }) =>
            selectedIndices.has(idx)
              ? hexToRgba(defaultColor, Math.min(1, options.alpha + 0.15))
              : hexToRgba(defaultColor, 0.14)
          );
        };

        const buildMarkerSizes = () => {
          if (!sizeCol) return options.pointSize;
          return groupRows.map(({ row }) => {
            const v = getNumeric(row[sizeCol.name]);
            if (v === null) return options.pointSize;
            const norm = (v - sizeMin) / (sizeMax - sizeMin);
            return 5 + norm * 16;
          });
        };

        const buildMarkerSymbols = () => {
          if (!shapeCol) return 'circle';
          return groupRows.map(({ row }) => {
            const val = String(row[shapeCol.name] ?? '');
            const idx = shapeLevels.indexOf(val);
            return MARKER_SYMBOLS[Math.max(0, idx) % MARKER_SYMBOLS.length];
          });
        };

        if (effectiveGeom === 'point' || effectiveGeom === 'smooth') {
          const xVals = groupRows.map(({ row }) =>
            xCol ? row[xCol.name] : row[yCol!.name]
          );
          const yVals = groupRows.map(({ row }) =>
            yCol ? row[yCol.name] : 1
          );

          traces.push({
            type: 'scatter',
            mode: 'markers',
            name: legendName,
            legendgroup: legendName,
            showlegend: showLegend,
            xaxis: xaxisName,
            yaxis: yaxisName,
            x: xVals,
            y: yVals,
            customdata: groupRows.map(({ idx }) => idx),
            text: hoverTexts,
            hovertemplate: '%{text}<extra></extra>',
            marker: {
              color: buildMarkerColors(groupColor),
              colorscale: isColorContinuous ? 'Viridis' : undefined,
              showscale: isColorContinuous && rIdx === 0 && cIdx === 0,
              colorbar: isColorContinuous
                ? { title: { text: colorCol!.name }, thickness: 12, len: 0.7 }
                : undefined,
              size: buildMarkerSizes(),
              symbol: buildMarkerSymbols(),
              line: {
                width: hasSelection ? 1 : 0.6,
                color: 'rgba(15, 23, 42, 0.25)',
              },
            },
          });

          if (
            effectiveGeom === 'point' &&
            options.errorBarMode !== 'none' &&
            ((xCol?.modelingType === 'categorical' && yCol?.modelingType === 'continuous') ||
              (xCol?.modelingType === 'continuous' && yCol?.modelingType === 'categorical'))
          ) {
            const isHoriz = xCol.modelingType === 'continuous' && yCol.modelingType === 'categorical';
            const catName = isHoriz ? yCol.name : xCol.name;
            const numName = isHoriz ? xCol.name : yCol.name;
            const buckets = new Map<string, number[]>();
            groupRows.forEach(({ row }) => {
              const k = String(row[catName] ?? 'NA');
              const nv = getNumeric(row[numName]);
              if (nv !== null) {
                const arr = buckets.get(k) ?? [];
                arr.push(nv);
                buckets.set(k, arr);
              }
            });
            const keys = Array.from(buckets.keys());
            const ciPct = Math.round(options.confLevel * 100);
            const statList = keys.map((k) =>
              computeDescriptiveStats(buckets.get(k)!, options.confLevel)
            );
            const means = statList.map((s) => s?.mean ?? 0);
            const errs = statList.map((s) =>
              !s
                ? 0
                : options.errorBarMode === 'se'
                ? s.se
                : options.errorBarMode === 'ci'
                ? s.ciMargin
                : s.sd
            );
            const hoverStats = keys.map((k, idx) => {
              const s = statList[idx];
              if (!s) return k;
              return `${k}<br>Mean ${numName}: ${s.mean.toFixed(3)}<br>SE: ${s.se.toFixed(3)} · SD: ${s.sd.toFixed(3)}<br>${ciPct}% CI: [${s.ciLower.toFixed(3)}, ${s.ciUpper.toFixed(3)}]<br>N = ${s.n}`;
            });
            const errCfg = {
              type: 'data' as const,
              array: errs,
              visible: true,
              color: themeTokens.titleColor,
              thickness: 1.8,
              width: 5,
            };

            traces.push({
              type: 'scatter',
              mode: 'markers',
              name: `${legendName} Mean`,
              legendgroup: legendName,
              showlegend: false,
              xaxis: xaxisName,
              yaxis: yaxisName,
              x: isHoriz ? means : keys,
              y: isHoriz ? keys : means,
              error_x: isHoriz ? errCfg : undefined,
              error_y: !isHoriz ? errCfg : undefined,
              text: hoverStats,
              hovertemplate: '%{text}<extra></extra>',
              marker: {
                symbol: 'diamond',
                size: 9,
                color: themeTokens.paperBg,
                line: { color: groupColor, width: 2 },
              },
            });
          }

          if (effectiveGeom === 'smooth' && xCol?.modelingType === 'continuous' && yCol?.modelingType === 'continuous') {
            const pairedX: number[] = [];
            const pairedY: number[] = [];
            groupRows.forEach(({ row }) => {
              const xv = getNumeric(row[xCol.name]);
              const yv = getNumeric(row[yCol.name]);
              if (xv !== null && yv !== null) {
                pairedX.push(xv);
                pairedY.push(yv);
              }
            });

            const fit =
              options.smoothMethod === 'lm'
                ? computeLinearFit(pairedX, pairedY, options.confLevel)
                : computeLoessFit(pairedX, pairedY, options.confLevel);

            if (fit) {
              const ciPct = Math.round(options.confLevel * 100);
              if (options.showCI) {
                traces.push({
                  type: 'scatter',
                  mode: 'lines',
                  x: [...fit.fitX, ...fit.fitX.slice().reverse()],
                  y: [...fit.upper, ...fit.lower.slice().reverse()],
                  fill: 'toself',
                  fillcolor: hexToRgba(groupColor, 0.14),
                  line: { color: 'transparent', width: 0 },
                  name: `${legendName} ${ciPct}% CI`,
                  legendgroup: legendName,
                  showlegend: false,
                  hoverinfo: 'skip',
                  xaxis: xaxisName,
                  yaxis: yaxisName,
                });
              }

              traces.push({
                type: 'scatter',
                mode: 'lines',
                x: fit.fitX,
                y: fit.fitY,
                line: { color: groupColor, width: 2.5 },
                name: `${legendName} (${options.smoothMethod})`,
                legendgroup: legendName,
                showlegend: colorLevel === null && rIdx === 0 && cIdx === 0,
                xaxis: xaxisName,
                yaxis: yaxisName,
                hovertemplate: `${options.smoothMethod} fit<br>${xCol.name}: %{x:.2f}<br>${yCol.name}: %{y:.2f}<extra></extra>`,
              });
            }
          }
        } else if (effectiveGeom === 'line') {
          const sorted = [...groupRows].sort((a, b) => {
            const av = xCol ? getNumeric(a.row[xCol.name]) : a.idx;
            const bv = xCol ? getNumeric(b.row[xCol.name]) : b.idx;
            if (av !== null && bv !== null) return av - bv;
            return String(a.row[xCol?.name ?? ''] ?? '').localeCompare(
              String(b.row[xCol?.name ?? ''] ?? '')
            );
          });

          traces.push({
            type: 'scatter',
            mode: 'lines+markers',
            name: legendName,
            legendgroup: legendName,
            showlegend: showLegend,
            xaxis: xaxisName,
            yaxis: yaxisName,
            x: sorted.map(({ row }) => (xCol ? row[xCol.name] : row[yCol!.name])),
            y: sorted.map(({ row }) => (yCol ? row[yCol.name] : 1)),
            customdata: sorted.map(({ idx }) => idx),
            line: { color: groupColor, width: 2 },
            marker: { size: Math.max(4, options.pointSize - 2), color: groupColor },
          });
        } else if (effectiveGeom === 'bar') {
          if (xCol && !yCol) {
            // Counts per category
            const counts = new Map<string, number>();
            groupRows.forEach(({ row }) => {
              const k = String(row[xCol.name] ?? 'NA');
              counts.set(k, (counts.get(k) ?? 0) + 1);
            });
            const keys = Array.from(counts.keys());
            traces.push({
              type: 'bar',
              name: legendName,
              legendgroup: legendName,
              showlegend: showLegend,
              xaxis: xaxisName,
              yaxis: yaxisName,
              x: keys,
              y: keys.map((k) => counts.get(k) ?? 0),
              marker: { color: hexToRgba(groupColor, Math.max(0.55, options.alpha)) },
            });
          } else if (xCol && yCol) {
            // Mean of Y per X category with optional SE / CI / SD error bars
            const groups = new Map<string, number[]>();
            groupRows.forEach(({ row }) => {
              const k = String(row[xCol.name] ?? 'NA');
              const yv = getNumeric(row[yCol.name]);
              if (yv !== null) {
                const arr = groups.get(k) ?? [];
                arr.push(yv);
                groups.set(k, arr);
              }
            });
            const keys = Array.from(groups.keys());
            const ciPct = Math.round(options.confLevel * 100);
            const statsList = keys.map((k) =>
              computeDescriptiveStats(groups.get(k)!, options.confLevel)
            );
            const means = statsList.map((s) => s?.mean ?? 0);
            const errVals = statsList.map((s) =>
              !s
                ? 0
                : options.errorBarMode === 'se'
                ? s.se
                : options.errorBarMode === 'ci'
                ? s.ciMargin
                : options.errorBarMode === 'sd'
                ? s.sd
                : 0
            );
            const barHover = keys.map((k, idx) => {
              const s = statsList[idx];
              if (!s) return k;
              return `${k}<br>Mean ${yCol.name}: ${s.mean.toFixed(3)}<br>SE: ${s.se.toFixed(3)} · SD: ${s.sd.toFixed(3)}<br>${ciPct}% CI: [${s.ciLower.toFixed(3)}, ${s.ciUpper.toFixed(3)}]<br>N = ${s.n}`;
            });

            traces.push({
              type: 'bar',
              name: legendName,
              legendgroup: legendName,
              showlegend: showLegend,
              xaxis: xaxisName,
              yaxis: yaxisName,
              x: keys,
              y: means,
              text: barHover,
              textposition: 'none',
              marker: { color: hexToRgba(groupColor, Math.max(0.6, options.alpha)) },
              error_y:
                options.errorBarMode !== 'none'
                  ? {
                      type: 'data',
                      array: errVals,
                      visible: true,
                      color: themeTokens.titleColor,
                      thickness: 1.5,
                      width: 5,
                    }
                  : undefined,
              hovertemplate: '%{text}<extra></extra>',
            });
          } else if (!xCol && yCol) {
            const counts = new Map<string, number>();
            groupRows.forEach(({ row }) => {
              const k = String(row[yCol.name] ?? 'NA');
              counts.set(k, (counts.get(k) ?? 0) + 1);
            });
            const keys = Array.from(counts.keys());
            traces.push({
              type: 'bar',
              orientation: 'h',
              name: legendName,
              legendgroup: legendName,
              showlegend: showLegend,
              xaxis: xaxisName,
              yaxis: yaxisName,
              y: keys,
              x: keys.map((k) => counts.get(k) ?? 0),
              marker: { color: hexToRgba(groupColor, Math.max(0.6, options.alpha)) },
            });
          }
        } else if (effectiveGeom === 'boxplot' || effectiveGeom === 'violin') {
          const isHorizontal = xCol?.modelingType === 'continuous' && yCol?.modelingType === 'categorical';
          const numCol = isHorizontal ? xCol : yCol ?? xCol;
          const catCol = isHorizontal ? yCol : xCol?.modelingType === 'categorical' ? xCol : undefined;

          if (numCol) {
            const vals = groupRows.map(({ row }) => getNumeric(row[numCol.name]));
            const cats = catCol
              ? groupRows.map(({ row }) => String(row[catCol.name] ?? 'NA'))
              : groupRows.map(() => colorLevel ?? numCol.name);

            if (effectiveGeom === 'boxplot') {
              traces.push({
                type: 'box',
                name: legendName,
                legendgroup: legendName,
                showlegend: showLegend,
                xaxis: xaxisName,
                yaxis: yaxisName,
                x: isHorizontal ? vals : cats,
                y: isHorizontal ? cats : vals,
                boxpoints: options.overlayPointsOnBox ? 'all' : 'outliers',
                jitter: 0.35,
                pointpos: 0,
                marker: {
                  color: groupColor,
                  size: Math.max(4, options.pointSize - 2),
                  opacity: options.alpha,
                },
                fillcolor: hexToRgba(groupColor, 0.28),
                line: { color: groupColor, width: 1.5 },
              });
            } else {
              traces.push({
                type: 'violin',
                name: legendName,
                legendgroup: legendName,
                showlegend: showLegend,
                xaxis: xaxisName,
                yaxis: yaxisName,
                x: isHorizontal ? vals : cats,
                y: isHorizontal ? cats : vals,
                box: { visible: true },
                meanline: { visible: true },
                points: options.overlayPointsOnBox ? 'all' : false,
                jitter: 0.25,
                marker: { color: groupColor, size: 4, opacity: options.alpha },
                fillcolor: hexToRgba(groupColor, 0.3),
                line: { color: groupColor, width: 1.5 },
              });
            }

            // Overlay summary Mean + SE / CI / SD error bars on box/violin when enabled
            if (options.errorBarMode !== 'none') {
              const buckets = new Map<string, number[]>();
              groupRows.forEach(({ row }) => {
                const k = catCol
                  ? String(row[catCol.name] ?? 'NA')
                  : colorLevel ?? numCol.name;
                const nv = getNumeric(row[numCol.name]);
                if (nv !== null) {
                  const arr = buckets.get(k) ?? [];
                  arr.push(nv);
                  buckets.set(k, arr);
                }
              });
              const keys = Array.from(buckets.keys());
              const ciPct = Math.round(options.confLevel * 100);
              const statsList = keys.map((k) =>
                computeDescriptiveStats(buckets.get(k)!, options.confLevel)
              );
              const means = statsList.map((s) => s?.mean ?? 0);
              const errs = statsList.map((s) =>
                !s
                  ? 0
                  : options.errorBarMode === 'se'
                  ? s.se
                  : options.errorBarMode === 'ci'
                  ? s.ciMargin
                  : s.sd
              );
              const hoverStats = keys.map((k, idx) => {
                const s = statsList[idx];
                if (!s) return k;
                return `${k}<br>Mean ${numCol.name}: ${s.mean.toFixed(3)}<br>SE: ${s.se.toFixed(3)} · SD: ${s.sd.toFixed(3)}<br>${ciPct}% CI: [${s.ciLower.toFixed(3)}, ${s.ciUpper.toFixed(3)}]<br>N = ${s.n}`;
              });
              const errCfg = {
                type: 'data' as const,
                array: errs,
                visible: true,
                color: themeTokens.titleColor,
                thickness: 1.7,
                width: 5,
              };

              traces.push({
                type: 'scatter',
                mode: 'markers',
                name: `${legendName} Mean`,
                legendgroup: legendName,
                showlegend: false,
                xaxis: xaxisName,
                yaxis: yaxisName,
                x: isHorizontal ? means : keys,
                y: isHorizontal ? keys : means,
                error_x: isHorizontal ? errCfg : undefined,
                error_y: !isHorizontal ? errCfg : undefined,
                text: hoverStats,
                hovertemplate: '%{text}<extra></extra>',
                marker: {
                  symbol: 'diamond',
                  size: 8,
                  color: themeTokens.paperBg,
                  line: { color: groupColor, width: 2 },
                },
              });
            }
          }
        } else if (effectiveGeom === 'histogram') {
          const targetCol = xCol ?? yCol!;
          const vals = groupRows
            .map(({ row }) => getNumeric(row[targetCol.name]))
            .filter((v): v is number => v !== null);

          traces.push({
            type: 'histogram',
            name: legendName,
            legendgroup: legendName,
            showlegend: showLegend,
            xaxis: xaxisName,
            yaxis: yaxisName,
            x: xCol ? vals : undefined,
            y: !xCol && yCol ? vals : undefined,
            opacity: Math.min(0.85, Math.max(0.45, options.alpha)),
            marker: {
              color: groupColor,
              line: { color: '#FFFFFF', width: 0.8 },
            },
          });
        } else if (effectiveGeom === 'density') {
          const targetCol = xCol ?? yCol!;
          const vals = groupRows
            .map(({ row }) => getNumeric(row[targetCol.name]))
            .filter((v): v is number => v !== null);
          const kde = computeKDE(vals);
          if (kde) {
            traces.push({
              type: 'scatter',
              mode: 'lines',
              fill: 'tozeroy',
              fillcolor: hexToRgba(groupColor, 0.22),
              line: { color: groupColor, width: 2 },
              name: legendName,
              legendgroup: legendName,
              showlegend: showLegend,
              xaxis: xaxisName,
              yaxis: yaxisName,
              x: kde.xs,
              y: kde.ys,
              hovertemplate: `${targetCol.name}: %{x:.2f}<br>Density: %{y:.4f}<extra></extra>`,
            });
          }
        } else if (effectiveGeom === 'ci') {
          const ciPct = Math.round(options.confLevel * 100);
          const isHorizCat =
            xCol?.modelingType === 'continuous' && yCol?.modelingType === 'categorical';
          const isSingleHoriz = Boolean(xCol?.modelingType === 'continuous' && !yCol);
          const isSingleVert = Boolean(!xCol && yCol?.modelingType === 'continuous');
          const isBothCont =
            xCol?.modelingType === 'continuous' && yCol?.modelingType === 'continuous';

          if (isBothCont && xCol && yCol) {
            const xAll = cellRows
              .map(({ row }) => getNumeric(row[xCol.name]))
              .filter((v): v is number => v !== null);
            const uniqueX = Array.from(new Set(xAll)).sort((a, b) => a - b);
            const useDiscreteX = uniqueX.length > 0 && uniqueX.length <= 16;

            if (useDiscreteX) {
              const buckets = new Map<number, number[]>();
              groupRows.forEach(({ row }) => {
                const xv = getNumeric(row[xCol.name]);
                const yv = getNumeric(row[yCol.name]);
                if (xv !== null && yv !== null) {
                  const arr = buckets.get(xv) ?? [];
                  arr.push(yv);
                  buckets.set(xv, arr);
                }
              });
              const xsSorted = Array.from(buckets.keys()).sort((a, b) => a - b);
              const statsList = xsSorted.map((xv) =>
                computeDescriptiveStats(buckets.get(xv)!, options.confLevel)
              );
              const dodgeOffset =
                colorLevels.length > 1 && xsSorted.length > 1
                  ? (gIdx - (colorLevels.length - 1) / 2) *
                    Math.min(
                      0.18,
                      Math.abs(xsSorted[1] - xsSorted[0]) * 0.18
                    )
                  : 0;

              if (options.overlayPointsOnBox) {
                traces.push({
                  type: 'scatter',
                  mode: 'markers',
                  name: `${legendName} pts`,
                  legendgroup: legendName,
                  showlegend: false,
                  xaxis: xaxisName,
                  yaxis: yaxisName,
                  x: groupRows.map(({ row }) => getNumeric(row[xCol.name])),
                  y: groupRows.map(({ row }) => getNumeric(row[yCol.name])),
                  customdata: groupRows.map(({ idx }) => idx),
                  hoverinfo: 'skip',
                  marker: {
                    color: hexToRgba(groupColor, 0.26),
                    size: Math.max(4, options.pointSize - 3),
                  },
                });
              }

              traces.push({
                type: 'scatter',
                mode: 'markers',
                name: legendName,
                legendgroup: legendName,
                showlegend: showLegend,
                xaxis: xaxisName,
                yaxis: yaxisName,
                x: xsSorted.map((xv) => xv + dodgeOffset),
                y: statsList.map((s) => s?.mean ?? 0),
                error_y: {
                  type: 'data',
                  array: statsList.map((s) => s?.ciMargin ?? 0),
                  visible: true,
                  color: groupColor,
                  thickness: 2,
                  width: 6,
                },
                text: xsSorted.map((xv, idx) => {
                  const s = statsList[idx];
                  if (!s) return String(xv);
                  return `${xCol.name}: ${xv}${colorLevel ? ` (${colorLevel})` : ''}<br>Mean ${yCol.name}: ${s.mean.toFixed(3)}<br>${ciPct}% CI: [${s.ciLower.toFixed(3)}, ${s.ciUpper.toFixed(3)}]<br>Margin (±): ${s.ciMargin.toFixed(3)}<br>SE: ${s.se.toFixed(3)} · SD: ${s.sd.toFixed(3)}<br>N = ${s.n}`;
                }),
                hovertemplate: '%{text}<extra></extra>',
                marker: {
                  symbol: 'circle',
                  size: Math.max(8, options.pointSize + 1),
                  color: groupColor,
                  line: { color: themeTokens.paperBg, width: 1.5 },
                },
              });
            } else if (xAll.length > 0) {
              const minX = Math.min(...xAll);
              const maxX = Math.max(...xAll);
              const numBins = 6;
              const span = maxX === minX ? 1 : (maxX - minX) / numBins;
              const binCenters: number[] = [];
              const binLabels: string[] = [];
              const binBuckets: number[][] = Array.from({ length: numBins }, () => []);

              for (let b = 0; b < numBins; b++) {
                const lo = minX + b * span;
                const hi = b === numBins - 1 ? maxX : minX + (b + 1) * span;
                binCenters.push((lo + hi) / 2);
                binLabels.push(`[${lo.toFixed(1)}, ${hi.toFixed(1)}]`);
              }

              groupRows.forEach(({ row }) => {
                const xv = getNumeric(row[xCol.name]);
                const yv = getNumeric(row[yCol.name]);
                if (xv !== null && yv !== null) {
                  const rawBin = Math.floor((xv - minX) / span);
                  const bIdx = Math.max(0, Math.min(numBins - 1, rawBin));
                  binBuckets[bIdx].push(yv);
                }
              });

              const activeBins = binBuckets
                .map((vals, bIdx) => ({
                  bIdx,
                  vals,
                  stats: computeDescriptiveStats(vals, options.confLevel),
                }))
                .filter((item): item is { bIdx: number; vals: number[]; stats: NonNullable<ReturnType<typeof computeDescriptiveStats>> } => item.stats !== null);

              const dodgeOffset =
                colorLevels.length > 1
                  ? (gIdx - (colorLevels.length - 1) / 2) * span * 0.14
                  : 0;

              if (options.overlayPointsOnBox) {
                traces.push({
                  type: 'scatter',
                  mode: 'markers',
                  name: `${legendName} pts`,
                  legendgroup: legendName,
                  showlegend: false,
                  xaxis: xaxisName,
                  yaxis: yaxisName,
                  x: groupRows.map(({ row }) => getNumeric(row[xCol.name])),
                  y: groupRows.map(({ row }) => getNumeric(row[yCol.name])),
                  customdata: groupRows.map(({ idx }) => idx),
                  hoverinfo: 'skip',
                  marker: {
                    color: hexToRgba(groupColor, 0.22),
                    size: Math.max(4, options.pointSize - 3),
                  },
                });
              }

              traces.push({
                type: 'scatter',
                mode: 'lines+markers',
                name: legendName,
                legendgroup: legendName,
                showlegend: showLegend,
                xaxis: xaxisName,
                yaxis: yaxisName,
                x: activeBins.map((b) => binCenters[b.bIdx] + dodgeOffset),
                y: activeBins.map((b) => b.stats.mean),
                line: { color: hexToRgba(groupColor, 0.45), width: 1.5, dash: 'dot' },
                error_y: {
                  type: 'data',
                  array: activeBins.map((b) => b.stats.ciMargin),
                  visible: true,
                  color: groupColor,
                  thickness: 2,
                  width: 6,
                },
                text: activeBins.map((b) => {
                  const s = b.stats;
                  return `${xCol.name} bin ${binLabels[b.bIdx]}${colorLevel ? ` (${colorLevel})` : ''}<br>Mean ${yCol.name}: ${s.mean.toFixed(3)}<br>${ciPct}% CI: [${s.ciLower.toFixed(3)}, ${s.ciUpper.toFixed(3)}]<br>Margin (±): ${s.ciMargin.toFixed(3)}<br>SE: ${s.se.toFixed(3)} · SD: ${s.sd.toFixed(3)}<br>N = ${s.n}`;
                }),
                hovertemplate: '%{text}<extra></extra>',
                marker: {
                  symbol: 'circle',
                  size: Math.max(8, options.pointSize + 1),
                  color: groupColor,
                  line: { color: themeTokens.paperBg, width: 1.5 },
                },
              });
            }
          } else {
            const isHoriz = isHorizCat || isSingleHoriz;
            const numCol = isHoriz ? xCol : yCol ?? xCol;
            const catCol = isHoriz
              ? yCol?.modelingType === 'categorical'
                ? yCol
                : undefined
              : xCol?.modelingType === 'categorical'
              ? xCol
              : undefined;

            if (numCol && (catCol || isSingleHoriz || isSingleVert)) {
              const allCatLevels = catCol
                ? Array.from(
                    new Set(
                      cellRows.map(({ row }) => String(row[catCol.name] ?? 'NA'))
                    )
                  )
                : [colorLevel ?? numCol.name];

              const buckets = new Map<string, Array<{ val: number; idx: number }>>();
              groupRows.forEach(({ row, idx }) => {
                const k = catCol
                  ? String(row[catCol.name] ?? 'NA')
                  : colorLevel ?? numCol.name;
                const nv = getNumeric(row[numCol.name]);
                if (nv !== null) {
                  const arr = buckets.get(k) ?? [];
                  arr.push({ val: nv, idx });
                  buckets.set(k, arr);
                }
              });

              const keys = Array.from(buckets.keys());
              const statsList = keys.map((k) =>
                computeDescriptiveStats(
                  buckets.get(k)!.map((item) => item.val),
                  options.confLevel
                )
              );
              const means = statsList.map((s) => s?.mean ?? 0);
              const margins = statsList.map((s) => s?.ciMargin ?? 0);

              const useNumericDodge = Boolean(catCol && colorLevels.length > 1);
              const dodgeStep =
                colorLevels.length > 1
                  ? Math.min(0.2, 0.6 / colorLevels.length)
                  : 0;
              const dodgeOffset = useNumericDodge
                ? (gIdx - (colorLevels.length - 1) / 2) * dodgeStep
                : 0;

              const catPositions = keys.map((k) =>
                useNumericDodge ? allCatLevels.indexOf(k) + dodgeOffset : k
              );

              if (options.overlayPointsOnBox) {
                const ptCats: Array<string | number> = [];
                const ptVals: number[] = [];
                const ptIndices: number[] = [];
                keys.forEach((k) => {
                  const basePos = useNumericDodge
                    ? allCatLevels.indexOf(k) + dodgeOffset
                    : k;
                  buckets.get(k)!.forEach(({ val, idx }) => {
                    ptCats.push(basePos);
                    ptVals.push(val);
                    ptIndices.push(idx);
                  });
                });

                traces.push({
                  type: 'scatter',
                  mode: 'markers',
                  name: `${legendName} pts`,
                  legendgroup: legendName,
                  showlegend: false,
                  xaxis: xaxisName,
                  yaxis: yaxisName,
                  x: isHoriz ? ptVals : ptCats,
                  y: isHoriz ? ptCats : ptVals,
                  customdata: ptIndices,
                  hoverinfo: 'skip',
                  marker: {
                    color: hexToRgba(groupColor, 0.25),
                    size: Math.max(4, options.pointSize - 3),
                  },
                });
              }

              const hoverStats = keys.map((k, idx) => {
                const s = statsList[idx];
                if (!s) return k;
                const grpHeader =
                  catCol && colorLevel ? `${k} · ${colorLevel}` : k;
                return `${grpHeader}<br>Mean ${numCol.name}: ${s.mean.toFixed(3)}<br>${ciPct}% CI: [${s.ciLower.toFixed(3)}, ${s.ciUpper.toFixed(3)}]<br>Margin (±): ${s.ciMargin.toFixed(3)}<br>SE: ${s.se.toFixed(3)} · SD: ${s.sd.toFixed(3)}<br>N = ${s.n}`;
              });

              const errCfg = {
                type: 'data' as const,
                array: margins,
                visible: true,
                color: groupColor,
                thickness: 2.2,
                width: 7,
              };

              traces.push({
                type: 'scatter',
                mode: 'markers',
                name: legendName,
                legendgroup: legendName,
                showlegend: showLegend,
                xaxis: xaxisName,
                yaxis: yaxisName,
                x: isHoriz ? means : catPositions,
                y: isHoriz ? catPositions : means,
                error_x: isHoriz ? errCfg : undefined,
                error_y: !isHoriz ? errCfg : undefined,
                text: hoverStats,
                hovertemplate: '%{text}<extra></extra>',
                marker: {
                  symbol: 'circle',
                  size: Math.max(8, options.pointSize + 2),
                  color: groupColor,
                  line: { color: themeTokens.paperBg, width: 1.5 },
                },
              });
            }
          }
        } else if (effectiveGeom === 'bin2d') {
          const xs = groupRows.map(({ row }) => (xCol ? row[xCol.name] : null));
          const ys = groupRows.map(({ row }) => (yCol ? row[yCol.name] : null));
          traces.push({
            type: 'histogram2d',
            name: legendName,
            xaxis: xaxisName,
            yaxis: yaxisName,
            x: xs,
            y: ys,
            colorscale: 'Viridis',
            showscale: rIdx === 0 && cIdx === 0,
            colorbar: { title: { text: 'Count' }, thickness: 12, len: 0.7 },
          });
        } else if (effectiveGeom === 'contour' && xCol && yCol) {
          if (gIdx === 0) {
            const cXs: number[] = [];
            const cYs: number[] = [];
            const cZs: number[] = [];
            const hasContinuousZ = zCol?.modelingType === 'continuous';

            cellRows.forEach(({ row }) => {
              const xv = getNumeric(row[xCol.name]);
              const yv = getNumeric(row[yCol.name]);
              if (xv === null || yv === null) return;
              if (hasContinuousZ && zCol) {
                const zv = getNumeric(row[zCol.name]);
                if (zv === null) return;
                cZs.push(zv);
              }
              cXs.push(xv);
              cYs.push(yv);
            });

            if (hasContinuousZ && zCol) {
              const grid = computeQuadraticSurfaceGrid(cXs, cYs, cZs, 32);
              if (grid) {
                if (grid.rSquared !== null) fittedR2 = grid.rSquared;
                traces.push({
                  type: 'contour',
                  name: `${zCol.name} Surface`,
                  showlegend: false,
                  xaxis: xaxisName,
                  yaxis: yaxisName,
                  x: grid.gx,
                  y: grid.gy,
                  z: grid.gz,
                  colorscale,
                  ncontours: 14,
                  contours: {
                    coloring: 'heatmap',
                    showlabels: true,
                    labelfont: {
                      size: 10,
                      color: themeTokens.titleColor,
                      family: themeTokens.fontFamily,
                    },
                  },
                  line: { width: 1.2 },
                  showscale: rIdx === 0 && cIdx === 0,
                  colorbar: { title: { text: zCol.name }, thickness: 12, len: 0.72 },
                  hovertemplate: `${xCol.name}: %{x:.3f}<br>${yCol.name}: %{y:.3f}<br>Predicted ${zCol.name}: %{z:.3f}<extra></extra>`,
                });
              }
            } else {
              const kde = computeBivariateKdeGrid(cXs, cYs, 32);
              if (kde) {
                traces.push({
                  type: 'contour',
                  name: 'Density Contour',
                  showlegend: false,
                  xaxis: xaxisName,
                  yaxis: yaxisName,
                  x: kde.gx,
                  y: kde.gy,
                  z: kde.gz,
                  colorscale,
                  ncontours: 12,
                  contours: {
                    coloring: 'heatmap',
                    showlabels: true,
                    labelfont: {
                      size: 10,
                      color: themeTokens.titleColor,
                      family: themeTokens.fontFamily,
                    },
                  },
                  line: { width: 1.1 },
                  showscale: rIdx === 0 && cIdx === 0,
                  colorbar: { title: { text: 'Density' }, thickness: 12, len: 0.72 },
                  hovertemplate: `${xCol.name}: %{x:.3f}<br>${yCol.name}: %{y:.3f}<br>Density: %{z:.4f}<extra></extra>`,
                });
              }
            }
          }

          if (options.overlayPointsOnBox) {
            const ptXs: number[] = [];
            const ptYs: number[] = [];
            const ptIndices: number[] = [];
            const ptHover: string[] = [];

            groupRows.forEach(({ row, idx }, rowPos) => {
              const xv = getNumeric(row[xCol.name]);
              const yv = getNumeric(row[yCol.name]);
              if (xv === null || yv === null) return;
              ptXs.push(xv);
              ptYs.push(yv);
              ptIndices.push(idx);
              ptHover.push(hoverTexts[rowPos]);
            });

            if (ptXs.length > 0) {
              traces.push({
                type: 'scatter',
                mode: 'markers',
                name: legendName,
                legendgroup: legendName,
                showlegend: showLegend,
                xaxis: xaxisName,
                yaxis: yaxisName,
                x: ptXs,
                y: ptYs,
                customdata: ptIndices,
                text: ptHover,
                hovertemplate: '%{text}<extra></extra>',
                marker: {
                  color: !hasSelection
                    ? hexToRgba(groupColor, Math.min(1, options.alpha + 0.1))
                    : ptIndices.map((idx) =>
                        selectedIndices.has(idx)
                          ? hexToRgba(groupColor, 1)
                          : hexToRgba(groupColor, 0.2)
                      ),
                  size: Math.max(5, options.pointSize - 1),
                  line: { color: themeTokens.paperBg, width: 1 },
                },
              });
            }
          }
        } else if (effectiveGeom === 'scatter3d' && xCol && yCol && zCol) {
          const xs3: number[] = [];
          const ys3: number[] = [];
          const zs3: number[] = [];
          const idx3: number[] = [];
          const hover3: string[] = [];
          const colorNums3: number[] = [];
          const sizes3: number[] = [];
          const symbols3: string[] = [];

          groupRows.forEach(({ row, idx }, rowPos) => {
            const xv = getNumeric(row[xCol.name]);
            const yv = getNumeric(row[yCol.name]);
            const zv = getNumeric(row[zCol.name]);
            if (xv === null || yv === null || zv === null) return;
            xs3.push(xv);
            ys3.push(yv);
            zs3.push(zv);
            idx3.push(idx);
            hover3.push(hoverTexts[rowPos]);

            if (isColorContinuous && colorCol) {
              colorNums3.push(getNumeric(row[colorCol.name]) ?? zv);
            }
            if (sizeCol) {
              const sv = getNumeric(row[sizeCol.name]);
              if (sv === null) {
                sizes3.push(options.pointSize);
              } else {
                const norm = (sv - sizeMin) / (sizeMax - sizeMin);
                sizes3.push(4 + norm * 12);
              }
            }
            if (shapeCol) {
              const sval = String(row[shapeCol.name] ?? '');
              const sIdx = shapeLevels.indexOf(sval);
              symbols3.push(MARKER_SYMBOLS_3D[Math.max(0, sIdx) % MARKER_SYMBOLS_3D.length]);
            }
          });

          if (xs3.length > 0) {
            const markerColor3d = isColorContinuous
              ? colorNums3
              : !hasSelection
              ? hexToRgba(groupColor, options.alpha)
              : idx3.map((idx) =>
                  selectedIndices.has(idx)
                    ? hexToRgba(groupColor, Math.min(1, options.alpha + 0.15))
                    : hexToRgba(groupColor, 0.16)
                );

            traces.push({
              type: 'scatter3d',
              mode: 'markers',
              name: legendName,
              legendgroup: legendName,
              showlegend: showLegend,
              scene: sceneName,
              x: xs3,
              y: ys3,
              z: zs3,
              customdata: idx3,
              text: hover3,
              hovertemplate: '%{text}<extra></extra>',
              marker: {
                color: markerColor3d,
                colorscale: isColorContinuous ? colorscale : undefined,
                showscale: isColorContinuous && rIdx === 0 && cIdx === 0,
                colorbar: isColorContinuous
                  ? { title: { text: colorCol!.name }, thickness: 12, len: 0.72 }
                  : undefined,
                size: sizeCol ? sizes3 : Math.max(4, options.pointSize - 1),
                symbol: shapeCol ? symbols3 : 'circle',
                line: { color: themeTokens.paperBg, width: 0.5 },
              },
            } as unknown as Data);
          }
        } else if (effectiveGeom === 'surface' && xCol && yCol) {
          if (gIdx === 0) {
            const sXs: number[] = [];
            const sYs: number[] = [];
            const sZs: number[] = [];
            const hasContinuousZ = zCol?.modelingType === 'continuous';

            cellRows.forEach(({ row }) => {
              const xv = getNumeric(row[xCol.name]);
              const yv = getNumeric(row[yCol.name]);
              if (xv === null || yv === null) return;
              if (hasContinuousZ && zCol) {
                const zv = getNumeric(row[zCol.name]);
                if (zv === null) return;
                sZs.push(zv);
              }
              sXs.push(xv);
              sYs.push(yv);
            });

            if (hasContinuousZ && zCol) {
              const grid = computeQuadraticSurfaceGrid(sXs, sYs, sZs, 28);
              if (grid) {
                if (grid.rSquared !== null) fittedR2 = grid.rSquared;
                traces.push({
                  type: 'surface',
                  name: `${zCol.name} Surface`,
                  showlegend: false,
                  scene: sceneName,
                  x: grid.gx,
                  y: grid.gy,
                  z: grid.gz,
                  colorscale,
                  opacity: Math.max(0.55, options.alpha),
                  showscale: rIdx === 0 && cIdx === 0,
                  colorbar: { title: { text: zCol.name }, thickness: 12, len: 0.72 },
                  contours: {
                    z: {
                      show: true,
                      usecolormap: true,
                      highlightcolor: themeTokens.titleColor,
                      project: { z: true },
                    },
                  },
                  hovertemplate: `${xCol.name}: %{x:.3f}<br>${yCol.name}: %{y:.3f}<br>Predicted ${zCol.name}: %{z:.3f}<extra></extra>`,
                } as unknown as Data);
              }
            } else {
              const kde = computeBivariateKdeGrid(sXs, sYs, 28);
              if (kde) {
                traces.push({
                  type: 'surface',
                  name: 'Density Surface',
                  showlegend: false,
                  scene: sceneName,
                  x: kde.gx,
                  y: kde.gy,
                  z: kde.gz,
                  colorscale,
                  opacity: Math.max(0.55, options.alpha),
                  showscale: rIdx === 0 && cIdx === 0,
                  colorbar: { title: { text: 'Density' }, thickness: 12, len: 0.72 },
                  contours: {
                    z: {
                      show: true,
                      usecolormap: true,
                      highlightcolor: themeTokens.titleColor,
                      project: { z: true },
                    },
                  },
                  hovertemplate: `${xCol.name}: %{x:.3f}<br>${yCol.name}: %{y:.3f}<br>Density: %{z:.4f}<extra></extra>`,
                } as unknown as Data);
              }
            }
          }

          if (options.overlayPointsOnBox && zCol?.modelingType === 'continuous') {
            const ptXs: number[] = [];
            const ptYs: number[] = [];
            const ptZs: number[] = [];
            const ptIdx: number[] = [];
            const ptHover: string[] = [];

            groupRows.forEach(({ row, idx }, rowPos) => {
              const xv = getNumeric(row[xCol.name]);
              const yv = getNumeric(row[yCol.name]);
              const zv = getNumeric(row[zCol.name]);
              if (xv === null || yv === null || zv === null) return;
              ptXs.push(xv);
              ptYs.push(yv);
              ptZs.push(zv);
              ptIdx.push(idx);
              ptHover.push(hoverTexts[rowPos]);
            });

            if (ptXs.length > 0) {
              traces.push({
                type: 'scatter3d',
                mode: 'markers',
                name: legendName,
                legendgroup: legendName,
                showlegend: showLegend,
                scene: sceneName,
                x: ptXs,
                y: ptYs,
                z: ptZs,
                customdata: ptIdx,
                text: ptHover,
                hovertemplate: '%{text}<extra></extra>',
                marker: {
                  color: !hasSelection
                    ? hexToRgba(groupColor, 0.92)
                    : ptIdx.map((idx) =>
                        selectedIndices.has(idx)
                          ? hexToRgba(groupColor, 1)
                          : hexToRgba(groupColor, 0.18)
                      ),
                  size: Math.max(3.5, options.pointSize - 2),
                  line: { color: themeTokens.paperBg, width: 0.5 },
                },
              } as unknown as Data);
            }
          }
        }
      }
    }
  }

  // Construct facet grid layout
  const defaultTitle = buildDefaultTitle(effectiveGeom, xCol, yCol, zones);
  const layout = getBaseThemeLayout(
    options,
    options.customTitle.trim() || defaultTitle,
    uiTheme
  );

  const annotations: NonNullable<Layout['annotations']> = [];
  const shapes: Array<Partial<Shape>> = [];
  const gapX = nCols > 1 ? 0.045 : 0;
  const gapY = nRows > 1 ? 0.07 : 0;
  const colWidth = (1 - gapX * (nCols - 1)) / nCols;
  const rowHeight = (1 - gapY * (nRows - 1)) / nRows;

  const isHorizontalBox =
    (effectiveGeom === 'boxplot' ||
      effectiveGeom === 'violin' ||
      effectiveGeom === 'ci') &&
    xCol?.modelingType === 'continuous' &&
    (yCol?.modelingType === 'categorical' || !yCol);

  const ciPctLabel = Math.round(options.confLevel * 100);
  const xLabel =
    effectiveGeom === 'histogram' || effectiveGeom === 'density'
      ? xCol?.name ?? 'Density'
      : effectiveGeom === 'ci' && isHorizontalBox && xCol
      ? `Mean ${xCol.name} (${ciPctLabel}% CI)`
      : xCol?.name ?? (effectiveGeom === 'bar' ? 'Count' : '');

  const yLabel =
    effectiveGeom === 'histogram'
      ? 'Count'
      : effectiveGeom === 'density'
      ? 'Density'
      : effectiveGeom === 'bar' && !yCol
      ? 'Count'
      : effectiveGeom === 'ci' && !isHorizontalBox && yCol
      ? `Mean ${yCol.name} (${ciPctLabel}% CI)`
      : yCol && xCol
      ? effectiveGeom === 'bar' && !isHorizontalBox
        ? `Mean ${yCol.name}`
        : yCol.name
      : yCol?.name ?? '';

  // For dodged categorical CI plots (when Color is assigned), compute shared tick labels
  const dodgedCatCol =
    effectiveGeom === 'ci' && colorLevels.length > 1
      ? isHorizontalBox && yCol?.modelingType === 'categorical'
        ? yCol
        : !isHorizontalBox && xCol?.modelingType === 'categorical'
        ? xCol
        : undefined
      : undefined;

  const is3dGeom = effectiveGeom === 'scatter3d' || effectiveGeom === 'surface';
  const zAxisLabel =
    zCol?.name ?? (effectiveGeom === 'surface' ? 'Density' : 'Z');

  for (let rIdx = 0; rIdx < nRows; rIdx++) {
    for (let cIdx = 0; cIdx < nCols; cIdx++) {
      const axisNum = rIdx * nCols + cIdx + 1;
      const x0 = cIdx * (colWidth + gapX);
      const x1 = x0 + colWidth;
      const y1 = 1 - rIdx * (rowHeight + gapY);
      const y0 = y1 - rowHeight;

      if (is3dGeom) {
        const sceneKey = axisNum === 1 ? 'scene' : `scene${axisNum}`;
        const sceneAxisBase = {
          showgrid: true,
          gridcolor: themeTokens.gridColor,
          showline: true,
          linecolor: themeTokens.lineColor,
          zerolinecolor: themeTokens.lineColor,
          showbackground: true,
          backgroundcolor: themeTokens.plotBg,
          tickfont: {
            size: 10,
            color: themeTokens.tickColor,
            family: themeTokens.fontFamily,
          },
        };
        const sceneCfg: Partial<Scene> = {
          domain: { x: [x0, x1], y: [y0, y1] },
          bgcolor: themeTokens.plotBg,
          dragmode: 'orbit',
          aspectmode: 'cube',
          xaxis: {
            ...sceneAxisBase,
            title: {
              text: xLabel,
              font: {
                size: 11,
                color: themeTokens.titleColor,
                family: themeTokens.fontFamily,
              },
            },
          },
          yaxis: {
            ...sceneAxisBase,
            title: {
              text: yLabel,
              font: {
                size: 11,
                color: themeTokens.titleColor,
                family: themeTokens.fontFamily,
              },
            },
          },
          zaxis: {
            ...sceneAxisBase,
            title: {
              text: zAxisLabel,
              font: {
                size: 11,
                color: themeTokens.titleColor,
                family: themeTokens.fontFamily,
              },
            },
          },
        };
        (layout as Record<string, unknown>)[sceneKey] = sceneCfg;
      } else {
        const xKey = axisNum === 1 ? 'xaxis' : `xaxis${axisNum}`;
        const yKey = axisNum === 1 ? 'yaxis' : `yaxis${axisNum}`;

        let catTicks: { tickvals: number[]; ticktext: string[] } | undefined;
        if (dodgedCatCol) {
          const fy = facetYLevels[rIdx];
          const fx = facetXLevels[cIdx];
          const levels = Array.from(
            new Set(
              dataset.rows
                .filter((row) => {
                  if (fx !== null && String(row[zones.facetX!]) !== fx) return false;
                  if (fy !== null && String(row[zones.facetY!]) !== fy) return false;
                  return true;
                })
                .map((row) => String(row[dodgedCatCol.name] ?? 'NA'))
            )
          );
          catTicks = {
            tickvals: levels.map((_, i) => i),
            ticktext: levels,
          };
        }

        const xAxisCfg: Partial<LayoutAxis> = {
          ...getAxisTheme(options, uiTheme),
          domain: [x0, x1],
          anchor: (axisNum === 1 ? 'y' : `y${axisNum}`) as LayoutAxis['anchor'],
          type: options.logX && xCol?.modelingType === 'continuous' ? 'log' : undefined,
          ...(catTicks && !isHorizontalBox ? catTicks : {}),
          title:
            rIdx === nRows - 1
              ? { text: nCols > 1 && cIdx === Math.floor(nCols / 2) ? xLabel : nCols === 1 ? xLabel : '', standoff: 10 }
              : undefined,
          showticklabels: rIdx === nRows - 1,
        };

        const yAxisCfg: Partial<LayoutAxis> = {
          ...getAxisTheme(options, uiTheme),
          domain: [y0, y1],
          anchor: (axisNum === 1 ? 'x' : `x${axisNum}`) as LayoutAxis['anchor'],
          type: options.logY && yCol?.modelingType === 'continuous' ? 'log' : undefined,
          ...(catTicks && isHorizontalBox ? catTicks : {}),
          title:
            cIdx === 0
              ? { text: nRows > 1 && rIdx === Math.floor(nRows / 2) ? yLabel : nRows === 1 ? yLabel : '', standoff: 8 }
              : undefined,
          showticklabels: cIdx === 0,
        };

        (layout as Record<string, unknown>)[xKey] = xAxisCfg;
        (layout as Record<string, unknown>)[yKey] = yAxisCfg;
      }

      // Facet X strip banner above top row
      if (zones.facetX && rIdx === 0) {
        const label = `${zones.facetX}: ${facetXLevels[cIdx]}`;
        annotations.push({
          text: `<b>${label}</b>`,
          x: (x0 + x1) / 2,
          y: 1.03,
          xref: 'paper',
          yref: 'paper',
          xanchor: 'center',
          yanchor: 'bottom',
          showarrow: false,
          font: { size: 11, color: themeTokens.titleColor, family: themeTokens.fontFamily },
        });
      }

      // Facet Y strip banner on right column
      if (zones.facetY && cIdx === nCols - 1) {
        const label = `${zones.facetY}: ${facetYLevels[rIdx]}`;
        annotations.push({
          text: `<b>${label}</b>`,
          x: 1.015,
          y: (y0 + y1) / 2,
          xref: 'paper',
          yref: 'paper',
          xanchor: 'left',
          yanchor: 'middle',
          textangle: '90',
          showarrow: false,
          font: { size: 11, color: themeTokens.titleColor, family: themeTokens.fontFamily },
        });
      }
    }
  }

  if (is3dGeom) {
    layout.dragmode = 'orbit';
  } else if (effectiveGeom === 'bar' && colorLevels.length > 1) {
    layout.barmode = 'group';
  } else if (effectiveGeom === 'histogram' && colorLevels.length > 1) {
    layout.barmode = 'overlay';
  }

  if (annotations.length > 0) {
    layout.annotations = annotations;
  }
  if (shapes.length > 0) {
    layout.shapes = shapes;
  }
  if (zones.facetX || zones.facetY) {
    layout.margin = {
      ...(layout.margin ?? {}),
      t: zones.facetX ? 66 : 48,
      r: zones.facetY ? 56 : 24,
    };
  }

  const r2Note =
    fittedR2 !== null ? ` · RSM R² = ${(fittedR2 * 100).toFixed(1)}%` : '';
  const summaryNote = `${dataset.rows.length} rows · ${traces.length} trace${traces.length === 1 ? '' : 's'} · geom_${effectiveGeom}${r2Note}`;

  return {
    data: traces,
    layout,
    effectiveGeom,
    summaryNote,
  };
}

function buildDefaultTitle(
  geom: Exclude<PlotGeom, 'auto'>,
  xCol: ColumnSummary | undefined,
  yCol: ColumnSummary | undefined,
  zones: DropZones
): string {
  const geomLabels: Record<Exclude<PlotGeom, 'auto'>, string> = {
    point: 'Scatter Plot',
    smooth: 'Trend & Smoother',
    line: 'Line Trajectory',
    bar: 'Bar Summary',
    ci: 'Confidence Intervals',
    boxplot: 'Box Plot Distribution',
    violin: 'Violin Distribution',
    histogram: 'Histogram',
    density: 'Kernel Density',
    bin2d: '2D Density Heatmap',
    contour: 'Contour Surface Plot',
    scatter3d: '3D Scatter Plot',
    surface: '3D Response Surface',
  };

  const parts: string[] = [geomLabels[geom]];
  if ((geom === 'contour' || geom === 'scatter3d' || geom === 'surface') && zones.z && xCol && yCol) {
    parts.push(`${zones.z} vs (${xCol.name}, ${yCol.name})`);
  } else if (yCol && xCol) {
    parts.push(`${yCol.name} vs ${xCol.name}`);
  } else if (xCol) {
    parts.push(`of ${xCol.name}`);
  } else if (yCol) {
    parts.push(`of ${yCol.name}`);
  }
  if (zones.color) {
    parts.push(`by ${zones.color}`);
  }
  return parts.join(' ');
}

function getAxisTheme(options: PlotOptions, uiTheme: UiTheme): Partial<LayoutAxis> {
  if (options.theme === 'theme_nist') {
    return getThemeAxisConfig('nist');
  }
  if (options.theme === 'theme_dark') {
    return getThemeAxisConfig('dark');
  }
  if (uiTheme === 'dark' || usesNistPlotStyle(uiTheme)) {
    return getThemeAxisConfig(uiTheme);
  }
  if (options.theme === 'theme_classic') {
    return {
      showgrid: false,
      zeroline: false,
      showline: true,
      linecolor: '#334155',
      linewidth: 1,
      ticks: 'outside',
      tickfont: { size: 11, color: '#475569' },
      title: { font: { size: 12, color: '#0F172A' } },
    };
  }
  if (options.theme === 'theme_bw') {
    return {
      showgrid: true,
      gridcolor: '#E2E8F0',
      zeroline: false,
      showline: true,
      mirror: true,
      linecolor: '#475569',
      linewidth: 1,
      tickfont: { size: 11, color: '#475569' },
    };
  }
  if (options.theme === 'theme_light') {
    return {
      showgrid: true,
      gridcolor: '#F1F5F9',
      zeroline: false,
      showline: true,
      mirror: true,
      linecolor: '#CBD5E1',
      linewidth: 1,
      tickfont: { size: 11, color: '#475569' },
    };
  }
  return getThemeAxisConfig('light');
}

function getBaseThemeLayout(
  options: PlotOptions,
  titleText: string,
  uiTheme: UiTheme
): Partial<Layout> {
  const effectiveTheme: UiTheme =
    options.theme === 'theme_nist'
      ? 'nist'
      : options.theme === 'theme_dark'
      ? 'dark'
      : uiTheme;
  const tokens = getThemePlotTokens(effectiveTheme);

  return {
    title: {
      text: titleText,
      font: {
        family: tokens.fontFamily,
        size: usesNistPlotStyle(effectiveTheme) ? 13 : 14,
        color: tokens.titleColor,
      },
      x: usesNistPlotStyle(effectiveTheme) ? 0.5 : 0.02,
      xanchor: usesNistPlotStyle(effectiveTheme) ? 'center' : 'left',
    },
    paper_bgcolor: tokens.paperBg,
    plot_bgcolor: tokens.plotBg,
    font: {
      family: tokens.fontFamily,
      size: usesNistPlotStyle(effectiveTheme) ? 11 : 12,
      color: tokens.textColor,
    },
    hovermode: 'closest',
    dragmode: 'lasso',
    margin: { l: 64, r: 24, t: 48, b: 56 },
    legend: {
      orientation: 'h',
      y: -0.18,
      x: 0,
      font: { size: 11, color: tokens.textColor, family: tokens.fontFamily },
    },
    autosize: true,
  };
}

