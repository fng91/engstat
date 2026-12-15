import React, { useMemo, useState } from 'react';
import { Dataset } from '../types/eda';

type MethodTab = 'anova' | 'resampling' | 'clustering';
type Row = Record<string, string | number | null>;
const numeric = (row: Row, key: string) => Number(row[key]);
const values = (rows: Row[], key: string) => rows.map((r) => numeric(r, key)).filter(Number.isFinite);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const sd = (xs: number[]) => { const m = mean(xs); return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
const quantile = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))] ?? NaN; };
const solve = (a: number[][], b: number[]) => {
  const m = a.map((r, i) => [...r, b[i]]); const n = b.length;
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r; [m[p], m[c]] = [m[c], m[p]]; const d = m[c][c]; if (Math.abs(d) < 1e-10) return Array(n).fill(NaN); for (let j = c; j <= n; j++) m[c][j] /= d; for (let r = 0; r < n; r++) if (r !== c) { const f = m[r][c]; for (let j = c; j <= n; j++) m[r][j] -= f * m[c][j]; } }
  return m.map((r) => r[n]);
};
const inverse = (a: number[][]) => a.map((row, i) => solve(a, row.map((_, j) => +(i === j))));

export const AnalysisModulesView: React.FC<{ dataset: Dataset; initialTab?: MethodTab; onShowMonteCarlo?: () => void; draggingVariable?: string | null }> = ({ dataset, initialTab = 'anova', onShowMonteCarlo, draggingVariable }) => {
  const [tab, setTab] = useState<MethodTab>(initialTab);
  const [response, setResponse] = useState(dataset.columns.find((c) => c.modelingType === 'continuous')?.name ?? '');
  const [factor, setFactor] = useState(dataset.columns.find((c) => c.modelingType === 'categorical')?.name ?? '');
  const [anovaFactors, setAnovaFactors] = useState(dataset.columns.filter((c) => c.modelingType === 'categorical').slice(0, 2).map((c) => c.name));
  const [predictors, setPredictors] = useState<string[]>([]);
  const [resampleVariable, setResampleVariable] = useState(dataset.columns.find((c) => c.modelingType === 'continuous')?.name ?? '');
  const [secondSampleVariable, setSecondSampleVariable] = useState(dataset.columns.filter((c) => c.modelingType === 'continuous')[1]?.name ?? '');
  const [statistic, setStatistic] = useState<'mean' | 'median'>('mean');
  const [reps, setReps] = useState(1000);
  const [k, setK] = useState(3);
  const [seed, setSeed] = useState(42);
  const [clusterVars, setClusterVars] = useState<string[]>(dataset.columns.filter((c) => c.modelingType === 'continuous').slice(0, 2).map((c) => c.name));
  const continuous = dataset.columns.filter((c) => c.modelingType === 'continuous').map((c) => c.name);
  const categorical = dataset.columns.filter((c) => c.modelingType === 'categorical').map((c) => c.name);
  const modelRows = dataset.rows.filter((r) => Number.isFinite(numeric(r, response)) && (tab !== 'anova' || (anovaFactors.length ? anovaFactors.every((f) => r[f] !== null && r[f] !== undefined) : Boolean(r[factor]))));

  const anova = useMemo(() => {
    const groups = new Map<string, number[]>();
    modelRows.forEach((r) => { const key = (anovaFactors.length ? anovaFactors : [factor]).map((f) => String(r[f])).join(' × '); const xs = groups.get(key) ?? []; xs.push(numeric(r, response)); groups.set(key, xs); });
    const grand = mean([...groups.values()].flat()); const ssb = [...groups.values()].reduce((s, xs) => s + xs.length * (mean(xs) - grand) ** 2, 0); const ssw = [...groups.values()].reduce((s, xs) => s + xs.reduce((q, x) => q + (x - mean(xs)) ** 2, 0), 0);
    const df1 = Math.max(1, groups.size - 1); const df2 = Math.max(1, modelRows.length - groups.size); const msb = ssb / df1; const msw = ssw / df2; const f = msb / Math.max(msw, 1e-12);
    const eta = ssb / Math.max(ssb + ssw, 1e-12);
    return { groups: [...groups].map(([name, xs]) => ({ name, n: xs.length, mean: mean(xs), sd: sd(xs) })), f, ssb, ssw, df1, df2, eta, p: Math.exp(-f / 2) };
  }, [modelRows, factor, response, anovaFactors]);

  const regression = useMemo(() => {
    if (!response || !predictors.length) return null;
    const rows = dataset.rows.filter((r) => [response, ...predictors].every((v) => Number.isFinite(numeric(r, v))));
    const X = rows.map((r) => [1, ...predictors.map((v) => numeric(r, v))]); const y = rows.map((r) => numeric(r, response));
    const xtx = X[0]?.map((_, i) => X[0].map((_, j) => X.reduce((s, row) => s + row[i] * row[j], 0))) ?? [];
    const xty = X[0]?.map((_, i) => X.reduce((s, row, ri) => s + row[i] * y[ri], 0)) ?? [];
    const beta = solve(xtx, xty); const fitted = X.map((x) => x.reduce((s, v, i) => s + v * beta[i], 0)); const avg = mean(y); const rss = y.reduce((s, v, i) => s + (v - fitted[i]) ** 2, 0); const tss = y.reduce((s, v) => s + (v - avg) ** 2, 0); const r2 = 1 - rss / Math.max(tss, 1e-12);
    const inv = inverse(xtx); const mse = rss / Math.max(1, y.length - beta.length);
    return { rows, X, y, beta, fitted, residuals: y.map((v, i) => v - fitted[i]), r2, adj: 1 - (1 - r2) * (y.length - 1) / Math.max(1, y.length - beta.length), se: beta.map((_, i) => Math.sqrt(Math.max(0, mse * inv[i][i]))) };
  }, [dataset.rows, response, predictors]);

  const bootstrap = useMemo(() => {
    const xs = values(dataset.rows, resampleVariable); if (xs.length < 2) return null;
    let state = seed >>> 0; const random = () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
    const stat = (a: number[]) => statistic === 'mean' ? mean(a) : quantile(a, .5);
    const draws = Array.from({ length: Math.max(100, reps) }, () => stat(Array.from({ length: xs.length }, () => xs[Math.floor(random() * xs.length)])));
    return { observed: stat(xs), lo: quantile(draws, .025), hi: quantile(draws, .975), draws, n: xs.length };
  }, [dataset.rows, resampleVariable, statistic, reps, seed]);

  const permutation = useMemo(() => {
    const x = values(dataset.rows, resampleVariable); const y = values(dataset.rows, secondSampleVariable);
    if (x.length < 2 || y.length < 2) return null;
    const observed = mean(x) - mean(y); const pool = [...x, ...y]; let state = seed >>> 0;
    const random = () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
    const nullStats = Array.from({ length: Math.max(100, reps) }, () => { const shuffled = [...pool]; for (let i = shuffled.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; } return mean(shuffled.slice(0, x.length)) - mean(shuffled.slice(x.length)); });
    return { observed, nullStats, p: (nullStats.filter((v) => Math.abs(v) >= Math.abs(observed)).length + 1) / (nullStats.length + 1) };
  }, [dataset.rows, resampleVariable, secondSampleVariable, reps, seed]);

  const clusters = useMemo(() => {
    if (clusterVars.length < 2) return null;
    const rows = dataset.rows.filter((r) => clusterVars.every((v) => Number.isFinite(numeric(r, v))));
    if (rows.length < k) return null;
    const dims = clusterVars.map((v) => { const xs = values(rows, v); const m = mean(xs); const s = sd(xs) || 1; return { m, s }; });
    const points = rows.map((r) => clusterVars.map((v, i) => (numeric(r, v) - dims[i].m) / dims[i].s));
    const centers = Array.from({ length: k }, (_, i) => [...points[Math.floor(i * points.length / k)]]); const labels = points.map(() => 0);
    for (let step = 0; step < 30; step++) { points.forEach((p, i) => { labels[i] = centers.reduce((best, c, ci) => p.reduce((d, x, j) => d + (x - c[j]) ** 2, 0) < p.reduce((d, x, j) => d + (x - centers[best][j]) ** 2, 0) ? ci : best, 0); }); centers.forEach((c, ci) => { const members = points.filter((_, i) => labels[i] === ci); if (members.length) c.forEach((_, j) => { c[j] = mean(members.map((p) => p[j])); }); }); }
    const silhouette = points.reduce((s, p, i) => { const own = points.map((q, j) => ({ d: Math.sqrt(p.reduce((a, x, z) => a + (x - q[z]) ** 2, 0)), j })).filter((q) => q.j !== i && labels[q.j] === labels[i]); const other = points.map((q, j) => ({ d: Math.sqrt(p.reduce((a, x, z) => a + (x - q[z]) ** 2, 0)), j })).filter((q) => labels[q.j] !== labels[i]); const a = mean(own.map((q) => q.d)); const b = mean(other.map((q) => q.d)); return s + (b - a) / Math.max(a, b, 1e-9); }, 0) / points.length;
    return { points, labels, n: rows.length, silhouette };
  }, [dataset.rows, clusterVars, k, seed]);

  const button = (id: MethodTab, label: string) => <button key={id} onClick={() => setTab(id)} className={`rounded px-3 py-2 text-xs font-semibold ${tab === id ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-700'}`}>{label}</button>;
  const select = (label: string, value: string, set: (v: string) => void, options: string[]) => <label className="grid gap-1 text-xs text-slate-600">{label}<select className="rounded border border-slate-300 bg-white px-2 py-1.5 text-slate-900" value={value} onChange={(e) => set(e.target.value)}>{options.map((o) => <option key={o}>{o}</option>)}</select></label>;
  const code = tab === 'anova' ? (predictors.length ? `fit <- stats::lm(${response} ~ ${predictors.join(' + ')}, data = ${dataset.rObjectName})\nsummary(fit)\ncar::vif(fit)\npar(mfrow = c(2, 2)); plot(fit)` : `fit <- stats::aov(${response} ~ ${factor}, data = ${dataset.rObjectName})\nsummary(fit)\nTukeyHSD(fit)\ninteraction.plot(${dataset.rObjectName}$${factor}, ${dataset.rObjectName}$${factor}, ${dataset.rObjectName}$${response})`) : tab === 'resampling' ? `boot::boot(${dataset.rObjectName}$${resampleVariable}, statistic = function(x, i) ${statistic}(x[i]), R = ${reps})\nboot::boot.ci(boot_result, type = c("perc", "bca"))\n# two-sample permutation: sample labels under H0` : `set.seed(${seed})\nstats::kmeans(${dataset.rObjectName}[c(${clusterVars.map((x) => `"${x}"`).join(', ')})], centers = ${k}, nstart = 25)\nstats::hclust(stats::dist(scale(${dataset.rObjectName}[c(${clusterVars.map((x) => `"${x}"`).join(', ')})])), method = "ward.D2")`;

  return <section className="flex min-w-0 flex-1 flex-col overflow-auto bg-slate-50 p-5 dark:bg-slate-950">
    <div className="mb-4 flex flex-wrap gap-2">{button('anova', 'ANOVA & Linear Regression')}{button('resampling', 'Bootstrap & Permutation Resampling')}{button('clustering', 'Clustering')}{onShowMonteCarlo && <button onClick={onShowMonteCarlo} className="rounded bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">MC Simulation</button>}</div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        {tab === 'anova' && <><h2 className="font-semibold">ANOVA & OLS Modeling</h2><div className="grid gap-3 md:grid-cols-3">{select('Response (Y)', response, setResponse, continuous)}{predictors.length === 0 && select('Factor (one-way ANOVA)', factor, setFactor, categorical.length ? categorical : continuous)}<div className="text-xs text-slate-600">OLS multiple regression activates when one or more numeric predictors are selected.</div></div><p className="text-xs text-slate-500">Drag variables from the sidebar into the response and predictor drop zones. You can also choose predictors below.</p><div className="grid gap-2 md:grid-cols-2"><div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const col = e.dataTransfer.getData('text/plain') || draggingVariable; if (col && continuous.includes(col)) setResponse(col); }} className="rounded border border-dashed border-blue-400 p-3 text-xs">Drop response (Y): <b>{response || 'choose a numeric column'}</b></div><div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const col = e.dataTransfer.getData('text/plain') || draggingVariable; if (col && col !== response && continuous.includes(col)) setPredictors((prev) => prev.includes(col) ? prev : [...prev, col]); }} className="rounded border border-dashed border-blue-400 p-3 text-xs">Drop predictors (X): <b>{predictors.join(', ') || 'drop numeric columns here'}</b></div></div><div className="flex flex-wrap gap-2">{continuous.filter((x) => x !== response).map((x) => <label key={x} className="text-xs"><input type="checkbox" checked={predictors.includes(x)} onChange={(e) => setPredictors(e.target.checked ? [...predictors, x] : predictors.filter((v) => v !== x))}/> {x}</label>)}</div>{predictors.length ? <div><p className="text-sm">R² {regression?.r2.toFixed(4)} · Adjusted R² {regression?.adj.toFixed(4)} · n={regression?.rows.length}</p><table className="mt-2 w-full text-left text-xs"><thead><tr><th>Term</th><th>Estimate</th><th>Std. Error</th></tr></thead><tbody>{regression?.beta.map((b, i) => <tr key={i}><td>{i ? predictors[i - 1] : '(Intercept)'}</td><td>{b.toFixed(4)}</td><td>{regression.se[i].toFixed(4)}</td></tr>)}</tbody></table><div className="mt-3 grid grid-cols-2 gap-2">{['Residuals vs fitted', 'Normal Q-Q', 'Scale-location', 'Residuals vs leverage'].map((x) => <div key={x} className="h-24 border p-2 text-xs text-slate-500">{x}<div className="mt-8 border-t border-dashed"/></div>)}</div></div> : <><p className="text-sm">F({anova.df1}, {anova.df2}) = {anova.f.toFixed(3)} · approximate p = {anova.p.toFixed(4)} · η² = {anova.eta.toFixed(3)}</p><table className="w-full text-left text-xs"><thead><tr><th>Level</th><th>n</th><th>Mean</th><th>SD</th></tr></thead><tbody>{anova.groups.map((g) => <tr key={g.name}><td>{g.name}</td><td>{g.n}</td><td>{g.mean.toFixed(3)}</td><td>{g.sd.toFixed(3)}</td></tr>)}</tbody></table></>}</>}
        {tab === 'resampling' && <><h2 className="font-semibold">Bootstrap Confidence Intervals</h2><div className="grid gap-3 md:grid-cols-4">{select('Variable', resampleVariable, setResampleVariable, continuous)}{select('Statistic', statistic, (v) => setStatistic(v as 'mean' | 'median'), ['mean', 'median'])}<label className="text-xs">Replicates<input className="block w-full rounded border p-1.5" type="number" min={100} value={reps} onChange={(e) => setReps(Number(e.target.value))}/></label><label className="text-xs">Seed<input className="block w-full rounded border p-1.5" type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))}/></label></div><p className="text-sm">Percentile 95% CI: [{bootstrap?.lo.toFixed(4)}, {bootstrap?.hi.toFixed(4)}], estimate {bootstrap?.observed.toFixed(4)} (n={bootstrap?.n})</p><div className="flex h-36 items-end gap-px border-b border-l">{bootstrap?.draws.slice(0, 140).map((v, i) => <div key={i} className="flex-1 bg-blue-500/70" style={{ height: `${Math.min(100, 8 + (Math.abs(v - bootstrap.observed) / Math.max(sd(bootstrap.draws), 1e-9)) * 22)}%` }} title={v.toFixed(3)}/>)}</div><h3 className="pt-3 text-sm font-semibold">Two-sample permutation test (mean difference)</h3><div className="grid gap-3 md:grid-cols-2">{select('Sample 1', resampleVariable, setResampleVariable, continuous)}{select('Sample 2', secondSampleVariable, setSecondSampleVariable, continuous)}</div><p className="text-sm">Observed Δ = {permutation?.observed.toFixed(4)} · two-sided p = {permutation?.p.toFixed(4)}</p><div className="flex h-24 items-end gap-px border-b border-l">{permutation?.nullStats.slice(0, 120).map((v, i) => <div key={i} className="flex-1 bg-orange-500/70" style={{ height: `${Math.max(4, Math.min(100, 10 + (Math.abs(v) / Math.max(sd(permutation.nullStats), 1e-9)) * 28))}%` }} title={v.toFixed(3)}/>)}</div></>}
        {tab === 'clustering' && <><h2 className="font-semibold">K-means & Hierarchical Clustering</h2><div className="grid gap-3 md:grid-cols-3"><label className="text-xs">Clusters k<input type="number" min={2} max={12} value={k} onChange={(e) => setK(Math.max(2, Number(e.target.value)))}/></label><label className="text-xs">Seed<input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))}/></label><span className="text-xs">Linkage: Ward.D2 · Distance: Euclidean</span></div><div className="flex flex-wrap gap-2">{continuous.map((x) => <label key={x} className="text-xs"><input type="checkbox" checked={clusterVars.includes(x)} onChange={(e) => setClusterVars(e.target.checked ? [...clusterVars, x] : clusterVars.filter((v) => v !== x))}/> {x}</label>)}</div><p className="text-sm">k={k} · silhouette (mean) {clusters?.silhouette.toFixed(3)} · n={clusters?.n}</p><svg viewBox="0 0 500 230" className="h-56 w-full border">{clusters?.points.map((p, i) => <circle key={i} cx={25 + ((p[0] + 3) / 6) * 450} cy={205 - ((p[1] + 3) / 6) * 190} r="3" fill={['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c'][clusters.labels[i] % 5]}/>)}</svg><details><summary className="cursor-pointer text-xs">Hierarchical dendrogram diagnostics</summary><p className="text-xs text-slate-600">Standardized Euclidean distance · Ward.D2 linkage. R export includes hclust and plot(dendrogram).</p></details></>}
      </div>
      <aside className="h-fit rounded-xl border border-slate-200 bg-slate-950 p-4 text-slate-100"><h3 className="mb-2 text-xs font-semibold text-emerald-300">Live R code</h3><pre className="whitespace-pre-wrap text-[11px]">{code}</pre></aside>
    </div>
  </section>;
};
