import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  FlaskConical,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Dataset,
  DoeConfig,
  DoeDesignType,
  DoeGoalType,
  McSimConfig,
  UiTheme,
} from '../types/eda';
import {
  buildMcConfigFromDoe,
  computeDoeAnalysis,
  generateDoeDesignDataset,
  generateDoeRCode,
  getDesignMetadata,
} from '../utils/doeEngine';

interface DoeViewProps {
  dataset: Dataset;
  config: DoeConfig;
  onChangeConfig: (next: DoeConfig) => void;
  draggingVariable: string | null;
  onLoadDoePreset: (datasetId: 'doe_ccd_yield' | 'doe_fractional') => void;
  onLoadGeneratedDataset: (ds: Dataset, nextConfig: DoeConfig) => void;
  onSendToMonteCarlo: (mcConfig: McSimConfig) => void;
  uiTheme: UiTheme;
}

const DESIGN_TYPES: Array<{ id: DoeDesignType; label: string }> = [
  { id: 'full_2k', label: 'Full Factorial 2^k' },
  { id: 'fractional_2kp', label: 'Fractional 2^(k-p)' },
  { id: 'ccd', label: 'Central Composite (CCD)' },
  { id: 'box_behnken', label: 'Box-Behnken (BBD)' },
];

export const DoeView: React.FC<DoeViewProps> = ({
  dataset,
  config,
  onChangeConfig,
  draggingVariable,
  onLoadDoePreset,
  onLoadGeneratedDataset,
  onSendToMonteCarlo,
  uiTheme,
}) => {
  const paretoRef = useRef<HTMLDivElement>(null);
  const halfNormRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const interRef = useRef<HTMLDivElement>(null);
  const profilerRef = useRef<HTMLDivElement>(null);

  const [showRCode, setShowRCode] = useState(true);
  const [copied, setCopied] = useState(false);
  const [isOverDrop, setIsOverDrop] = useState(false);

  const numericColumns = useMemo(
    () =>
      dataset.columns
        .filter((c) => c.modelingType === 'continuous')
        .map((c) => c.name),
    [dataset.columns]
  );

  const designMeta = useMemo(
    () =>
      getDesignMetadata(
        config.designType,
        config.nFactors,
        config.fractionP,
        config.centerPoints
      ),
    [config.designType, config.nFactors, config.fractionP, config.centerPoints]
  );

  const analysis = useMemo(
    () => computeDoeAnalysis(dataset, config, uiTheme),
    [dataset, config, uiTheme]
  );

  const rCode = useMemo(
    () => generateDoeRCode(dataset, config),
    [dataset, config]
  );

  useEffect(() => {
    if (!analysis.valid) return;
    const targets: Array<
      [HTMLDivElement | null, { data: Plotly.Data[]; layout: Partial<Plotly.Layout> }]
    > = [
      [paretoRef.current, analysis.paretoFigure],
      [halfNormRef.current, analysis.halfNormalFigure],
      [mainRef.current, analysis.mainEffectsFigure],
      [interRef.current, analysis.interactionFigure],
      [profilerRef.current, analysis.profilerFigure],
    ];
    const observers: ResizeObserver[] = [];
    targets.forEach(([el, fig]) => {
      if (!el) return;
      Plotly.react(el, fig.data, fig.layout, {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['sendDataToCloud'],
      });
      const obs = new ResizeObserver(() => Plotly.Plots.resize(el));
      obs.observe(el);
      observers.push(obs);
    });
    return () => observers.forEach((o) => o.disconnect());
  }, [analysis]);

  const handleGenerateDesign = () => {
    const gen = generateDoeDesignDataset(
      config.designType,
      config.nFactors,
      config.fractionP,
      config.centerPoints
    );
    const nextCfg: DoeConfig = {
      ...config,
      responseCol: gen.responseCol,
      factorCols: gen.factorCols,
      includeInteractions: true,
      includeQuadratic:
        config.designType === 'ccd' || config.designType === 'box_behnken',
      factorSettings: {},
    };
    onLoadGeneratedDataset(gen.dataset, nextCfg);
  };

  const handleOptimize = () => {
    if (!analysis.valid) return;
    const opt = analysis.optimizeSettings();
    onChangeConfig({ ...config, factorSettings: opt });
  };

  const handleSendMc = () => {
    if (!analysis.valid) return;
    onSendToMonteCarlo(buildMcConfigFromDoe(dataset, config, analysis));
  };

  const handleToggleFactor = (col: string) => {
    if (col === config.responseCol) return;
    const exists = config.factorCols.includes(col);
    const nextFactors = exists
      ? config.factorCols.filter((c) => c !== col)
      : [...config.factorCols, col];
    onChangeConfig({ ...config, factorCols: nextFactors });
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(rCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="flex flex-1 min-w-0 flex-col bg-slate-50 dark:bg-slate-950 nist:bg-[#EFECE6] win95:bg-[#C0C0C0]">
      {/* DOE Design Generator & Preset Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800 nist:rounded-none nist:bg-[#E5E2DA] win95:rounded-none win95:bg-[#DFDFDF]">
            {DESIGN_TYPES.map((dt) => (
              <button
                key={dt.id}
                type="button"
                onClick={() => onChangeConfig({ ...config, designType: dt.id })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none win95:rounded-none ${
                  config.designType === dt.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white nist:bg-[#003366] nist:text-white win95:bg-[#000080] win95:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white nist:text-slate-800 win95:text-black'
                }`}
              >
                {dt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <label className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <span>Factors</span>
              <select
                aria-label="Number of DOE factors"
                value={config.nFactors}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    nFactors: Number(e.target.value) as 2 | 3 | 4,
                  })
                }
                className="rounded border border-slate-200 bg-white px-1.5 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value={2}>2</option>
                <option value={3}>3</option>
                <option value={4}>4</option>
              </select>
            </label>

            {config.designType === 'fractional_2kp' && config.nFactors === 4 && (
              <label className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                <span>p</span>
                <select
                  aria-label="Fractional exponent p"
                  value={config.fractionP}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      fractionP: Number(e.target.value) as 1 | 2,
                    })
                  }
                  className="rounded border border-slate-200 bg-white px-1.5 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value={1}>1 (8 runs, Res IV)</option>
                  <option value={2}>2 (4 runs, Res III)</option>
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={handleGenerateDesign}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-blue-600 nist:rounded-none nist:bg-[#003366] win95:rounded-none win95:bg-[#000080]"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Generate Matrix ({designMeta.runs} runs)
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dataset.id !== 'doe_ccd_yield' && (
            <button
              type="button"
              onClick={() => onLoadDoePreset('doe_ccd_yield')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:rounded-none nist:border-slate-500 nist:bg-white win95:rounded-none win95:bg-[#C0C0C0] win95:text-black"
            >
              Load rsm::ccd
            </button>
          )}
          {dataset.id !== 'doe_fractional' && (
            <button
              type="button"
              onClick={() => onLoadDoePreset('doe_fractional')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:rounded-none nist:border-slate-500 nist:bg-white win95:rounded-none win95:bg-[#C0C0C0] win95:text-black"
            >
              Load FrF2::2^(4-1)
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowRCode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors nist:rounded-none win95:rounded-none ${
              showRCode
                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950 dark:text-blue-200 nist:border-[#003366] nist:bg-[#003366] nist:text-white win95:bg-[#000080] win95:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:border-slate-500 nist:bg-white'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            DOE Script
          </button>
        </div>
      </div>

      {/* Design Resolution & Alias Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900/60 nist:border-slate-400 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#DFDFDF]">
        <div className="flex flex-wrap items-center gap-2 font-mono text-slate-700 dark:text-slate-300 win95:text-black">
          <span className="font-semibold text-blue-800 dark:text-blue-300 nist:text-[#003366] win95:text-[#000080]">
            {designMeta.designLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold">{designMeta.resolution}</span>
          <span aria-hidden="true">·</span>
          <span>{designMeta.definingRelation}</span>
        </div>
        <div className="font-mono text-slate-500 dark:text-slate-400 truncate max-w-xl">
          Aliases: {designMeta.aliases.slice(0, 4).join(' | ')}
        </div>
      </div>

      {/* Variable Mapping Bar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#EFECE6] win95:border-[#808080] win95:bg-[#C0C0C0]">
        {/* Response Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsOverDrop(true);
          }}
          onDragLeave={() => setIsOverDrop(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsOverDrop(false);
            const col = e.dataTransfer.getData('text/plain');
            if (col) {
              onChangeConfig({
                ...config,
                responseCol: col,
                factorCols: config.factorCols.filter((f) => f !== col),
              });
            }
          }}
          className={`flex items-center gap-2 rounded-md border border-dashed px-3 py-1 text-xs min-w-[200px] nist:rounded-none win95:rounded-none ${
            isOverDrop
              ? 'border-blue-600 bg-blue-50'
              : draggingVariable
              ? 'border-blue-400 bg-blue-50/40'
              : 'border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-950'
          }`}
        >
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Response (Y):
          </span>
          {config.responseCol ? (
            <div className="flex items-center gap-1">
              <span className="font-mono font-semibold text-blue-800 dark:text-blue-300 nist:text-[#003366]">
                {config.responseCol}
              </span>
              <button
                type="button"
                aria-label={`Remove ${config.responseCol}`}
                onClick={() => onChangeConfig({ ...config, responseCol: null })}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <select
              aria-label="DOE response variable"
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  onChangeConfig({
                    ...config,
                    responseCol: e.target.value,
                    factorCols: config.factorCols.filter((f) => f !== e.target.value),
                  });
                }
              }}
              className="bg-transparent font-mono text-xs focus:outline-none"
            >
              <option value="">Select response...</option>
              {numericColumns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Factor Toggles */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
            Factors (X):
          </span>
          {numericColumns
            .filter((c) => c !== config.responseCol)
            .map((col) => {
              const active = config.factorCols.includes(col);
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => handleToggleFactor(col)}
                  className={`rounded border px-2 py-0.5 font-mono text-[11px] transition-colors nist:rounded-none win95:rounded-none ${
                    active
                      ? 'border-blue-600 bg-blue-50 font-semibold text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200 nist:border-[#003366] nist:bg-[#003366] nist:text-white win95:bg-[#000080] win95:text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {col}
                </button>
              );
            })}
        </div>

        <div className="ml-auto flex items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeInteractions}
              onChange={(e) =>
                onChangeConfig({ ...config, includeInteractions: e.target.checked })
              }
              className="accent-blue-700 nist:accent-[#003366]"
            />
            <span>2FI Interactions</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeQuadratic}
              onChange={(e) =>
                onChangeConfig({ ...config, includeQuadratic: e.target.checked })
              }
              className="accent-blue-700 nist:accent-[#003366]"
            />
            <span>Quadratic (RSM)</span>
          </label>
        </div>
      </div>

      {/* Main Content + R Script Drawer */}
      <div className="flex flex-1 min-h-0 flex-col xl:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
          {!analysis.valid ? (
            <div className="flex h-72 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
              <FlaskConical className="h-9 w-9 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 nist:text-[#003366]">
                Configure DOE Factors &amp; Response
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                {analysis.error}
              </p>
            </div>
          ) : (
            <>
              {/* Model Fit & Desirability Profiler Card */}
              <section className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080] win95:bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#000080] win95:text-white">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366] win95:text-white">
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Desirability &amp; Prediction Profiler</span>
                    <span className="font-mono font-normal text-slate-500 dark:text-slate-400 win95:text-slate-200 tabular-nums">
                      · R² = {(analysis.r2 * 100).toFixed(1)}% · Adj-R² = {(analysis.adjR2 * 100).toFixed(1)}% · RMSE = {analysis.rmse.toFixed(3)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleOptimize}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-600 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0 dark:bg-emerald-950/50 dark:text-emerald-300 nist:rounded-none win95:rounded-none win95:bg-[#C0C0C0] win95:text-black"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Optimize Desirability
                    </button>
                    <button
                      type="button"
                      onClick={handleSendMc}
                      className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 dark:bg-blue-600 nist:rounded-none nist:bg-[#003366] win95:rounded-none win95:bg-[#000080]"
                    >
                      <span>Feed Model to MC Simulation</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 nist:divide-slate-400 win95:divide-[#808080]">
                  {/* Left: Interactive Factor Sliders + Desirability Controls */}
                  <div className="lg:col-span-5 p-4 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Predicted {config.responseCol} (±95% CI)
                        </div>
                        <div className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {analysis.predictedAtSetting.toFixed(3)}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            ± {analysis.predCiHalfWidth.toFixed(3)}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Desirability (D)
                        </div>
                        <div className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {analysis.desirability.toFixed(3)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-500">Goal</span>
                        <select
                          value={config.desirabilityGoal}
                          onChange={(e) =>
                            onChangeConfig({
                              ...config,
                              desirabilityGoal: e.target.value as DoeGoalType,
                            })
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          <option value="maximize">Maximize</option>
                          <option value="minimize">Minimize</option>
                          <option value="target">Hit Target</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-500">LSL / Min</span>
                        <input
                          type="text"
                          value={config.lowerBound}
                          placeholder="Auto"
                          onChange={(e) =>
                            onChangeConfig({ ...config, lowerBound: e.target.value })
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-500">
                          {config.desirabilityGoal === 'target' ? 'Target' : 'USL / Max'}
                        </span>
                        <input
                          type="text"
                          value={
                            config.desirabilityGoal === 'target'
                              ? config.targetValue
                              : config.upperBound
                          }
                          placeholder="Auto"
                          onChange={(e) =>
                            onChangeConfig(
                              config.desirabilityGoal === 'target'
                                ? { ...config, targetValue: e.target.value }
                                : { ...config, upperBound: e.target.value }
                            )
                          }
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </label>
                    </div>

                    <div className="space-y-3">
                      {analysis.factorRanges.map((fr) => {
                        const cur =
                          config.factorSettings[fr.name] !== undefined
                            ? config.factorSettings[fr.name]
                            : fr.mid;
                        return (
                          <div key={fr.name} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                                {fr.name}
                              </span>
                              <span className="font-mono text-blue-700 dark:text-blue-400 tabular-nums">
                                {cur.toFixed(3)}{' '}
                                <span className="text-slate-400 font-normal">
                                  [{fr.min.toFixed(2)}, {fr.max.toFixed(2)}]
                                </span>
                              </span>
                            </div>
                            <input
                              type="range"
                              min={fr.min}
                              max={fr.max}
                              step={(fr.max - fr.min) / 100 || 0.01}
                              value={cur}
                              onChange={(e) =>
                                onChangeConfig({
                                  ...config,
                                  factorSettings: {
                                    ...config.factorSettings,
                                    [fr.name]: Number(e.target.value),
                                  },
                                })
                              }
                              className="w-full accent-blue-700 nist:accent-[#003366] win95:accent-[#000080]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right: Interactive Prediction Slice Plot */}
                  <div className="lg:col-span-7 p-2">
                    <div ref={profilerRef} className="h-[300px] w-full" />
                  </div>
                </div>
              </section>

              {/* 2x2 DOE Effect Diagnostics Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                  <div ref={paretoRef} className="h-[280px] w-full" />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                  <div ref={halfNormRef} className="h-[280px] w-full" />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                  <div ref={mainRef} className="h-[280px] w-full" />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                  <div ref={interRef} className="h-[280px] w-full" />
                </div>
              </div>

              {/* Coded Parameter Estimates Table */}
              <section className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#F7F6F2] win95:bg-[#000080] win95:text-white">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 nist:font-mono nist:text-[#003366] win95:text-white">
                    Coded Model Parameter Estimates (n = {analysis.nRuns} runs)
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 win95:text-slate-200 truncate max-w-lg">
                    {analysis.equationStr}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs tabular-nums">
                    <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 nist:bg-[#E5E2DA] win95:bg-[#DFDFDF]">
                      <tr>
                        <th className="px-4 py-1.5 text-left">Term</th>
                        <th className="px-3 py-1.5 text-right">Estimate (β)</th>
                        <th className="px-3 py-1.5 text-right">Std Effect</th>
                        <th className="px-3 py-1.5 text-right">SE</th>
                        <th className="px-3 py-1.5 text-right">t-Ratio</th>
                        <th className="px-3 py-1.5 text-right">p-Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                      {analysis.terms.map((tr) => (
                        <tr key={tr.term}>
                          <td className="px-4 py-1.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {tr.term}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                            {tr.estimate.toFixed(4)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                            {tr.kind === 'intercept' ? '—' : tr.stdEffect.toFixed(4)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono text-slate-600 dark:text-slate-400">
                            {tr.se !== null ? tr.se.toFixed(4) : '—'}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                            {tr.tStat !== null ? tr.tStat.toFixed(2) : '—'}
                          </td>
                          <td
                            className={`px-3 py-1.5 text-right font-mono ${
                              tr.significant && tr.kind !== 'intercept'
                                ? 'font-bold text-red-700 dark:text-red-400 nist:text-[#990000]'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {tr.pValue !== null ? tr.pValue.toFixed(4) : tr.significant ? 'Active' : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>

        {/* Live FrF2 / rsm R Script Drawer */}
        {showRCode && (
          <div className="flex w-full xl:w-[350px] shrink-0 flex-col border-t xl:border-t-0 xl:border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800 nist:border-slate-500">
              <div>
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                  Live FrF2 + rsm Script
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  DOE &amp; Response Surface Model
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:rounded-none nist:border-slate-500 nist:bg-white win95:rounded-none win95:bg-[#C0C0C0] win95:text-black"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-slate-950 p-4 nist:bg-[#1E242B]">
              <pre className="font-mono text-xs leading-relaxed text-slate-100 whitespace-pre-wrap">
                <code>{rCode}</code>
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
