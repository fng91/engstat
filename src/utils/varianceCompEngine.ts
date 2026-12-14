import type { Data, Layout } from 'plotly.js';
import { Dataset, MultiVariConfig, UiTheme } from '../types/eda';
import { applyThemeToLayout, getThemePlotTokens } from './plotlyTheme';

export interface VarianceComponentRow {
  source: string;
  df: number;
  ss: number;
  ms: number;
  varComp: number;
  pctTotal: number;
  sd: number;
  sixSigma: number;
}

export interface MultiVariAnalysisResult {
  valid: boolean;
  error?: string;
  nObs: number;
  grandMean: number;
  totalSd: number;
  dominantSource: string;
  dominantPct: number;
  components: VarianceComponentRow[];
  multiVariFigure: { data: Data[]; layout: Partial<Layout> };
  varCompBarFigure: { data: Data[]; layout: Partial<Layout> };
}

export function computeMultiVariAnalysis(
  dataset: Dataset,
  config: MultiVariConfig,
  uiTheme: UiTheme
): MultiVariAnalysisResult {
  const emptyFig = { data: [], layout: {} };
  const invalid = (msg: string): MultiVariAnalysisResult => ({
    valid: false,
    error: msg,
    nObs: 0,
    grandMean: 0,
    totalSd: 0,
    dominantSource: '—',
    dominantPct: 0,
    components: [],
    multiVariFigure: emptyFig,
    varCompBarFigure: emptyFig,
  });

  if (!config.measureCol || !config.level1Col) {
    return invalid('Assign at least a numeric Response (Y) and Level 1 hierarchy column (e.g., Lot).');
  }

  const levels = [config.level1Col, config.level2Col, config.level3Col].filter(
    (c): c is string => Boolean(c)
  );
  // Deduplicate level columns while keeping order
  const uniqueLevels = Array.from(new Set(levels));

  interface Obs {
    y: number;
    path: string[];
  }

  const obs: Obs[] = [];
  for (const row of dataset.rows) {
    const y = Number(row[config.measureCol]);
    if (!Number.isFinite(y)) continue;
    const path = uniqueLevels.map((col) => {
      const v = row[col];
      return v !== null && v !== undefined && String(v).trim() !== ''
        ? String(v)
        : 'NA';
    });
    obs.push({ y, path });
  }

  if (obs.length < 4) {
    return invalid('Need at least 4 valid observations across hierarchy groups.');
  }

  const nObs = obs.length;
  const grandMean = obs.reduce((s, o) => s + o.y, 0) / nObs;
  const ssTotal = obs.reduce((s, o) => s + (o.y - grandMean) ** 2, 0);

  // Nested SS partitioning: SS(level_k within level_{k-1}...)
  const depth = uniqueLevels.length;
  const levelStats: Array<{
    name: string;
    df: number;
    ss: number;
    ms: number;
    avgGroupSize: number;
  }> = [];

  let prevPathSs = 0;
  let prevGroupCount = 1;

  for (let d = 0; d < depth; d++) {
    const groups = new Map<string, number[]>();
    for (const o of obs) {
      const key = o.path.slice(0, d + 1).join(' | ');
      const arr = groups.get(key) ?? [];
      arr.push(o.y);
      groups.set(key, arr);
    }

    let ssBetweenGroupsFromGrand = 0;
    for (const vals of groups.values()) {
      const m = vals.reduce((s, v) => s + v, 0) / vals.length;
      ssBetweenGroupsFromGrand += vals.length * (m - grandMean) ** 2;
    }

    const ssNested = Math.max(0, ssBetweenGroupsFromGrand - prevPathSs);
    const dfNested = Math.max(1, groups.size - prevGroupCount);
    const msNested = ssNested / dfNested;
    const avgGroupSize = nObs / Math.max(1, groups.size);

    levelStats.push({
      name:
        d === 0
          ? uniqueLevels[d]
          : `${uniqueLevels[d]} (${uniqueLevels.slice(0, d).join(':')})`,
      df: dfNested,
      ss: ssNested,
      ms: msNested,
      avgGroupSize,
    });

    prevPathSs = ssBetweenGroupsFromGrand;
    prevGroupCount = groups.size;
  }

  const ssWithin = Math.max(0, ssTotal - prevPathSs);
  const dfWithin = Math.max(1, nObs - prevGroupCount);
  const msWithin = ssWithin / dfWithin;

  // Estimate REML-style non-negative nested variance components from bottom up
  const rawVarComps: number[] = Array(depth + 1).fill(0);
  rawVarComps[depth] = msWithin; // Within / Residual
  for (let d = depth - 1; d >= 0; d--) {
    const childMs = d === depth - 1 ? msWithin : levelStats[d + 1].ms;
    const vc = Math.max(
      0,
      (levelStats[d].ms - childMs) / Math.max(1, levelStats[d].avgGroupSize)
    );
    rawVarComps[d] = vc;
  }

  const totalVar = Math.max(
    1e-12,
    rawVarComps.reduce((s, v) => s + v, 0)
  );

  const components: VarianceComponentRow[] = [
    ...levelStats.map((st, idx) => {
      const vc = rawVarComps[idx];
      const sd = Math.sqrt(vc);
      return {
        source: st.name,
        df: st.df,
        ss: st.ss,
        ms: st.ms,
        varComp: vc,
        pctTotal: (vc / totalVar) * 100,
        sd,
        sixSigma: 6 * sd,
      };
    }),
    {
      source: 'Within / Error',
      df: dfWithin,
      ss: ssWithin,
      ms: msWithin,
      varComp: rawVarComps[depth],
      pctTotal: (rawVarComps[depth] / totalVar) * 100,
      sd: Math.sqrt(rawVarComps[depth]),
      sixSigma: 6 * Math.sqrt(rawVarComps[depth]),
    },
  ];

  const dominant = [...components].sort((a, b) => b.pctTotal - a.pctTotal)[0];

  // Build Nested Multi-Vari Chart (grouped by L1 -> L2 -> L3)
  const t = getThemePlotTokens(uiTheme);
  const palette = t.paletteOverride ?? ['#1D4ED8', '#DC2626', '#059669', '#D97706'];

  const cellMap = new Map<
    string,
    { l1: string; l2: string; label: string; ys: number[] }
  >();
  for (const o of obs) {
    const l1 = o.path[0];
    const l2 = o.path[1] ?? o.path[0];
    const l3 = o.path[2] ?? '';
    const key = l3 ? `${l1} · ${l2} · ${l3}` : `${l1} · ${l2}`;
    const existing = cellMap.get(key) ?? { l1, l2, label: key, ys: [] };
    existing.ys.push(o.y);
    cellMap.set(key, existing);
  }

  const cells = Array.from(cellMap.values());
  const l1Order = Array.from(new Set(cells.map((c) => c.l1)));

  // Vertical min-max range stems for within-cell spread
  const stemX: Array<string | null> = [];
  const stemY: Array<number | null> = [];
  cells.forEach((c) => {
    stemX.push(c.label, c.label, null);
    stemY.push(Math.min(...c.ys), Math.max(...c.ys), null);
  });

  const ptX: string[] = [];
  const ptY: number[] = [];
  cells.forEach((c) => {
    c.ys.forEach((y) => {
      ptX.push(c.label);
      ptY.push(y);
    });
  });

  // Connect means within each L1 block
  const mvTraces: Data[] = [
    {
      type: 'scatter',
      mode: 'lines',
      name: 'Within-Subgroup Range',
      x: stemX,
      y: stemY,
      line: { color: t.lineColor, width: 1.5 },
      hoverinfo: 'skip',
    },
    {
      type: 'scatter',
      mode: 'markers',
      name: 'Observations',
      x: ptX,
      y: ptY,
      marker: { size: 5.5, opacity: 0.6, color: t.tickColor },
      hovertemplate: '%{x}<br>Value: %{y:.3f}<extra></extra>',
    },
  ];

  l1Order.forEach((l1Name, idx) => {
    const l1Cells = cells.filter((c) => c.l1 === l1Name);
    mvTraces.push({
      type: 'scatter',
      mode: 'lines+markers',
      name: l1Name,
      x: l1Cells.map((c) => c.label),
      y: l1Cells.map((c) => c.ys.reduce((a, b) => a + b, 0) / c.ys.length),
      line: { color: palette[idx % palette.length], width: 2.2 },
      marker: { size: 7.5 },
    });
  });

  const multiVariFigure = {
    data: mvTraces,
    layout: applyThemeToLayout(
      {
        title: {
          text: `Nested Multi-Vari Chart: ${config.measureCol} (${uniqueLevels.join(' → ')})`,
        },
        margin: { l: 60, r: 24, t: 44, b: 92 },
        xaxis: {
          title: { text: uniqueLevels.join(' / ') },
          tickangle: cells.length > 10 ? -40 : 0,
        },
        yaxis: { title: { text: config.measureCol } },
        shapes: [
          {
            type: 'line',
            x0: 0,
            x1: Math.max(0, cells.length - 1),
            y0: grandMean,
            y1: grandMean,
            line: { color: t.accentCrimson, width: 1.4, dash: 'dot' },
          },
        ],
        legend: { orientation: 'h', y: -0.34 },
      },
      uiTheme
    ),
  };

  const varCompBarFigure = {
    data: [
      {
        type: 'bar',
        orientation: 'h',
        x: [...components].reverse().map((c) => c.pctTotal),
        y: [...components].reverse().map((c) => c.source),
        marker: {
          color: [...components]
            .reverse()
            .map((c) =>
              c.source === dominant.source ? t.accentCrimson : t.primaryColor
            ),
        },
        hovertemplate: '%{y}: %{x:.1f}% of total variance<extra></extra>',
      } as Data,
    ],
    layout: applyThemeToLayout(
      {
        title: { text: 'Variance Component Share (% of Total Variance)' },
        margin: { l: 130, r: 24, t: 44, b: 44 },
        xaxis: { title: { text: '% Variance Contribution' }, range: [0, 105] },
        yaxis: { title: { text: '' } },
        showlegend: false,
      },
      uiTheme
    ),
  };

  return {
    valid: true,
    nObs,
    grandMean,
    totalSd: Math.sqrt(totalVar),
    dominantSource: dominant.source,
    dominantPct: dominant.pctTotal,
    components,
    multiVariFigure,
    varCompBarFigure,
  };
}

export function generateMultiVariRCode(
  dataset: Dataset,
  config: MultiVariConfig
): string {
  const y = config.measureCol ?? 'thickness_nm';
  const levels = [config.level1Col, config.level2Col, config.level3Col].filter(
    (c): c is string => Boolean(c)
  );
  const fmlPath = levels.length > 0 ? levels.join('/') : 'lot/cavity/part';
  const lmerTerms = levels
    .map((_, idx) => `(1 | ${levels.slice(0, idx + 1).join(':')})`)
    .join(' + ');

  return [
    'library(VCA)',
    'library(lme4)',
    '',
    `# 1. Nested ANOVA Variance Component Analysis & Multi-Vari Chart`,
    `vca_fit <- VCA::anovaVCA(${y} ~ ${fmlPath}, Data = ${dataset.rObjectName})`,
    'print(vca_fit)',
    `VCA::varPlot(form = ${y} ~ ${fmlPath}, Data = ${dataset.rObjectName})`,
    '',
    `# 2. REML Variance Components via lme4::lmer()`,
    `reml_fit <- lme4::lmer(${y} ~ ${lmerTerms || '(1 | lot)'}, data = ${dataset.rObjectName}, REML = TRUE)`,
    'print(lme4::VarCorr(reml_fit), comp = c("Variance", "Std.Dev."))',
  ].join('\n');
}
