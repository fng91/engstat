import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import {
  Check,
  Code2,
  Copy,
  Dices,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  Dataset,
  McDistType,
  McFactorConfig,
  McSimConfig,
  UiTheme,
} from '../types/eda';
import { generateMcRCode, runMonteCarloSimulation } from '../utils/mcEngine';
import { ThemeSwitcher } from './ThemeSwitcher';

interface MonteCarloViewProps {
  dataset: Dataset;
  config: McSimConfig;
  onChangeConfig: (next: McSimConfig) => void;
  draggingVariable: string | null;
  uiTheme: UiTheme;
  onChangeTheme: (t: UiTheme) => void;
  onOpenNistHandbook?: () => void;
}

export const MonteCarloView: React.FC<MonteCarloViewProps> = ({
  dataset,
  config,
  onChangeConfig,
  draggingVariable,
  uiTheme,
  onChangeTheme,
  onOpenNistHandbook,
}) => {
  const distPlotRef = useRef<HTMLDivElement>(null);
  const tornadoPlotRef = useRef<HTMLDivElement>(null);
  const [showRCode, setShowRCode] = useState(true);
  const [copied, setCopied] = useState(false);
  const [overResponse, setOverResponse] = useState(false);
  const [overPredictors, setOverPredictors] = useState(false);

  const numericCols = useMemo(
    () => dataset.columns.filter((c) => c.modelingType === 'continuous'),
    [dataset.columns]
  );

  const simResult = useMemo(
    () => runMonteCarloSimulation(dataset, config, uiTheme),
    [dataset, config, uiTheme]
  );

  const rCode = useMemo(
    () => generateMcRCode(dataset, config, simResult.modelFit),
    [dataset, config, simResult.modelFit]
  );

  useEffect(() => {
    const el = distPlotRef.current;
    if (!el || !simResult.valid) return;
    Plotly.react(el, simResult.distFigure.data, simResult.distFigure.layout, {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['sendDataToCloud'],
    });
    const obs = new ResizeObserver(() => Plotly.Plots.resize(el));
    obs.observe(el);
    return () => obs.disconnect();
  }, [simResult]);

  useEffect(() => {
    const el = tornadoPlotRef.current;
    if (!el || !simResult.valid) return;
    Plotly.react(
      el,
      simResult.tornadoFigure.data,
      simResult.tornadoFigure.layout,
      {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['sendDataToCloud'],
      }
    );
    const obs = new ResizeObserver(() => Plotly.Plots.resize(el));
    obs.observe(el);
    return () => obs.disconnect();
  }, [simResult]);

  const addPredictorFactor = (colName: string) => {
    if (colName === config.responseCol) return;
    if (config.predictorCols.includes(colName)) return;
    const col = dataset.columns.find((c) => c.name === colName);
    if (!col || col.modelingType !== 'continuous') return;

    const mean = Number((col.mean ?? 0).toFixed(3));
    const sd = Number(Math.max(0.01, col.sd ?? 1).toFixed(3));
    const newFactor: McFactorConfig = {
      id: `f-${colName}`,
      name: colName,
      dist: 'normal',
      param1: mean,
      param2: sd,
      param3: mean,
    };

    const existing = config.factors.some((f) => f.name === colName);
    onChangeConfig({
      ...config,
      predictorCols: [...config.predictorCols, colName],
      factors: existing ? config.factors : [...config.factors, newFactor],
    });
  };

  const removePredictorFactor = (colName: string) => {
    onChangeConfig({
      ...config,
      predictorCols: config.predictorCols.filter((p) => p !== colName),
    });
  };

  const updateFactor = (id: string, patch: Partial<McFactorConfig>) => {
    onChangeConfig({
      ...config,
      factors: config.factors.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    });
  };

  const addCustomFactor = () => {
    const nextIdx = config.factors.length + 1;
    const name = `x${nextIdx}`;
    onChangeConfig({
      ...config,
      factors: [
        ...config.factors,
        {
          id: `custom-${Date.now()}`,
          name,
          dist: 'normal',
          param1: 10,
          param2: 0.5,
          param3: 10,
        },
      ],
    });
  };

  const removeCustomFactor = (id: string) => {
    onChangeConfig({
      ...config,
      factors: config.factors.filter((f) => f.id !== id),
    });
  };

  const visibleFactors =
    config.mode === 'dataset_model'
      ? config.factors.filter((f) => config.predictorCols.includes(f.name))
      : config.factors;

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
    <div className="flex flex-1 min-w-0 flex-col bg-slate-50 dark:bg-slate-950 nist:bg-[#EFECE6]">
      {/* Top Simulation Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2]">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 nist:rounded-none nist:border nist:border-slate-500 nist:bg-[#EFECE6]">
          <button
            type="button"
            onClick={() => onChangeConfig({ ...config, mode: 'dataset_model' })}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
              config.mode === 'dataset_model'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100 nist:bg-[#003366] nist:text-white nist:shadow-none'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white nist:text-slate-800'
            }`}
          >
            Dataset Model (lm)
          </button>
          <button
            type="button"
            onClick={() => {
              const hasCustomVars = config.factors.some((f) =>
                config.formula.includes(f.name)
              );
              if (!hasCustomVars) {
                onChangeConfig({
                  ...config,
                  mode: 'custom_formula',
                  formula: 'x1 + x2 - x3',
                  lsl: '14.2',
                  usl: '15.8',
                  factors: [
                    {
                      id: 'c-x1',
                      name: 'x1',
                      dist: 'normal',
                      param1: 10,
                      param2: 0.15,
                      param3: 10,
                    },
                    {
                      id: 'c-x2',
                      name: 'x2',
                      dist: 'normal',
                      param1: 8,
                      param2: 0.12,
                      param3: 8,
                    },
                    {
                      id: 'c-x3',
                      name: 'x3',
                      dist: 'uniform',
                      param1: 2.8,
                      param2: 3.2,
                      param3: 3.0,
                    },
                  ],
                });
              } else {
                onChangeConfig({ ...config, mode: 'custom_formula' });
              }
            }}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
              config.mode === 'custom_formula'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100 nist:bg-[#003366] nist:text-white nist:shadow-none'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white nist:text-slate-800'
            }`}
          >
            Custom Formula
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
            <span>Trials</span>
            <select
              aria-label="Monte Carlo trial count"
              value={config.nTrials}
              onChange={(e) =>
                onChangeConfig({ ...config, nTrials: Number(e.target.value) })
              }
              className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
            >
              <option value={1000}>1,000</option>
              <option value={5000}>5,000</option>
              <option value={10000}>10,000</option>
              <option value={25000}>25,000</option>
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
            <span>LSL</span>
            <input
              type="text"
              value={config.lsl}
              onChange={(e) => onChangeConfig({ ...config, lsl: e.target.value })}
              placeholder="—"
              aria-label="Lower specification limit"
              className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
            />
          </label>

          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
            <span>USL</span>
            <input
              type="text"
              value={config.usl}
              onChange={(e) => onChangeConfig({ ...config, usl: e.target.value })}
              placeholder="—"
              aria-label="Upper specification limit"
              className="w-16 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
            />
          </label>

          {config.mode === 'dataset_model' && (
            <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 nist:text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={config.includeResidualNoise}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    includeResidualNoise: e.target.checked,
                  })
                }
                className="rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
              />
              <span>Residual Noise (RMSE)</span>
            </label>
          )}

          <button
            type="button"
            onClick={() =>
              onChangeConfig({
                ...config,
                seed: ((config.seed * 73 + 19) % 99999) + 100,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reseed ({config.seed})
          </button>

          <button
            type="button"
            onClick={() => setShowRCode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors nist:rounded-none ${
              showRCode
                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950 dark:text-blue-200 nist:border-[#003366] nist:bg-[#003366] nist:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:border-slate-500 nist:bg-white nist:text-slate-900'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            MC Script
          </button>

          <ThemeSwitcher
            uiTheme={uiTheme}
            onChangeTheme={onChangeTheme}
            onOpenNistHandbook={onOpenNistHandbook}
          />
        </div>
      </div>

      {/* Model / Formula Drop Zones & Factor Distribution Controls */}
      <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-3 space-y-3 dark:border-slate-800 dark:bg-slate-900/80 nist:border-slate-500 nist:bg-[#EFECE6] win95:border-[#808080] win95:bg-[#C0C0C0]">
        {config.mode === 'dataset_model' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
            {/* Response Y Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setOverResponse(true);
              }}
              onDragLeave={() => setOverResponse(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOverResponse(false);
                const col = e.dataTransfer.getData('text/plain');
                if (col) {
                  onChangeConfig({
                    ...config,
                    responseCol: col,
                    predictorCols: config.predictorCols.filter((p) => p !== col),
                  });
                }
              }}
              className={`lg:col-span-4 flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 transition-colors nist:rounded-none ${
                overResponse
                  ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/60 nist:border-[#003366] nist:bg-blue-50'
                  : draggingVariable
                  ? 'border-blue-400 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/30 nist:border-[#003366] nist:bg-blue-50/40'
                  : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900 nist:border-slate-500 nist:bg-white'
              }`}
            >
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap">
                Response (Y)
              </span>
              {config.responseCol ? (
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs font-semibold text-blue-800 dark:text-blue-300 nist:text-[#003366]">
                    {config.responseCol}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeConfig({ ...config, responseCol: null })
                    }
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <select
                  aria-label="Select response variable"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      onChangeConfig({
                        ...config,
                        responseCol: e.target.value,
                        predictorCols: config.predictorCols.filter(
                          (p) => p !== e.target.value
                        ),
                      });
                    }
                  }}
                  className="bg-transparent text-xs text-slate-500 dark:text-slate-400 focus:outline-none"
                >
                  <option value="">Drop or select Y...</option>
                  {numericCols.map((c) => (
                    <option key={c.name} value={c.name} className="dark:bg-slate-900 dark:text-slate-100">
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Predictors (X) Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setOverPredictors(true);
              }}
              onDragLeave={() => setOverPredictors(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOverPredictors(false);
                const col = e.dataTransfer.getData('text/plain');
                if (col) addPredictorFactor(col);
              }}
              className={`lg:col-span-8 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-1.5 transition-colors nist:rounded-none ${
                overPredictors
                  ? 'border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/60 nist:border-[#003366] nist:bg-blue-50'
                  : draggingVariable
                  ? 'border-blue-400 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/30 nist:border-[#003366] nist:bg-blue-50/40'
                  : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900 nist:border-slate-500 nist:bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap">
                  Factors (X)
                </span>
                {config.predictorCols.map((p) => (
                  <span
                    key={p}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500 nist:bg-[#F7F6F2] nist:text-[#003366]"
                  >
                    {p}
                    <button
                      type="button"
                      onClick={() => removePredictorFactor(p)}
                      aria-label={`Remove factor ${p}`}
                      className="text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>

              <select
                aria-label="Add factor column"
                value=""
                onChange={(e) => {
                  if (e.target.value) addPredictorFactor(e.target.value);
                }}
                className="bg-transparent text-xs text-slate-500 dark:text-slate-400 focus:outline-none"
              >
                <option value="">+ Add factor...</option>
                {numericCols
                  .filter(
                    (c) =>
                      c.name !== config.responseCol &&
                      !config.predictorCols.includes(c.name)
                  )
                  .map((c) => (
                    <option key={c.name} value={c.name} className="dark:bg-slate-900 dark:text-slate-100">
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex flex-1 min-w-[260px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
              <span className="font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap">
                Transfer Formula Y =
              </span>
              <input
                type="text"
                value={config.formula}
                onChange={(e) =>
                  onChangeConfig({ ...config, formula: e.target.value })
                }
                placeholder="e.g. x1 + x2 - x3"
                className="w-full bg-transparent font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={addCustomFactor}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Input Variable
            </button>
          </div>
        )}

        {/* Factor Distribution Rows */}
        {visibleFactors.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
            {visibleFactors.map((factor) => (
              <div
                key={factor.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {config.mode === 'custom_formula' ? (
                    <input
                      type="text"
                      value={factor.name}
                      onChange={(e) =>
                        updateFactor(factor.id, { name: e.target.value.trim() })
                      }
                      aria-label="Factor variable name"
                      className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                    />
                  ) : (
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 nist:text-[#003366] truncate max-w-[110px]">
                      {factor.name}
                    </span>
                  )}

                  <select
                    aria-label={`Distribution for ${factor.name}`}
                    value={factor.dist}
                    onChange={(e) => {
                      const nextDist = e.target.value as McDistType;
                      if (nextDist === 'uniform' || nextDist === 'triangular') {
                        const lo = Number((factor.param1 - 2 * factor.param2).toFixed(3));
                        const hi = Number((factor.param1 + 2 * factor.param2).toFixed(3));
                        updateFactor(factor.id, {
                          dist: nextDist,
                          param1: lo,
                          param2: hi,
                          param3: factor.param1,
                        });
                      } else {
                        updateFactor(factor.id, { dist: nextDist });
                      }
                    }}
                    className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:rounded-none nist:border-slate-500 nist:bg-[#F7F6F2] nist:text-slate-900"
                  >
                    <option value="normal">Normal</option>
                    <option value="uniform">Uniform</option>
                    <option value="triangular">Triangular</option>
                    <option value="lognormal">LogNormal</option>
                    <option value="fixed">Fixed</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5 font-mono tabular-nums">
                  <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700">
                    <span>
                      {factor.dist === 'uniform' || factor.dist === 'triangular'
                        ? 'Min'
                        : factor.dist === 'fixed'
                        ? 'Val'
                        : 'μ'}
                    </span>
                    <input
                      type="number"
                      step="any"
                      value={factor.param1}
                      onChange={(e) =>
                        updateFactor(factor.id, {
                          param1: Number(e.target.value),
                        })
                      }
                      className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                    />
                  </label>

                  {factor.dist !== 'fixed' && (
                    <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700">
                      <span>
                        {factor.dist === 'uniform' || factor.dist === 'triangular'
                          ? 'Max'
                          : 'σ'}
                      </span>
                      <input
                        type="number"
                        step="any"
                        value={factor.param2}
                        onChange={(e) =>
                          updateFactor(factor.id, {
                            param2: Number(e.target.value),
                          })
                        }
                        className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                      />
                    </label>
                  )}

                  {factor.dist === 'triangular' && (
                    <label className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700">
                      <span>Mode</span>
                      <input
                        type="number"
                        step="any"
                        value={factor.param3}
                        onChange={(e) =>
                          updateFactor(factor.id, {
                            param3: Number(e.target.value),
                          })
                        }
                        className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                      />
                    </label>
                  )}

                  {config.mode === 'custom_formula' && (
                    <button
                      type="button"
                      onClick={() => removeCustomFactor(factor.id)}
                      aria-label={`Delete factor ${factor.name}`}
                      className="ml-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Split: Simulation Charts & Metrics vs R Script */}
      <div className="flex flex-1 min-h-0 flex-col xl:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
          {!simResult.valid ? (
            <div className="flex h-80 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
              <Dices className="h-9 w-9 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 nist:text-[#003366]">
                Configure Monte Carlo Inputs
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700">
                {simResult.error}
              </p>
            </div>
          ) : (
            <>
              {/* Fitted Model Equation / Simulation Metrics Strip */}
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
                {simResult.modelFit && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 text-xs dark:border-slate-800 nist:border-slate-300">
                    <div className="font-mono text-slate-800 dark:text-slate-200 nist:text-[#003366] truncate">
                      {simResult.modelFit.response} ={' '}
                      {simResult.modelFit.intercept.toFixed(3)}
                      {simResult.modelFit.predictors.map((p) => {
                        const b = simResult.modelFit!.coefficients[p];
                        return ` ${b >= 0 ? '+' : '-'} ${Math.abs(b).toFixed(3)}·${p}`;
                      })}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 tabular-nums shrink-0">
                      R² = {(simResult.modelFit.rSquared * 100).toFixed(1)}% · RMSE
                      = {simResult.modelFit.rmse.toFixed(3)} · n ={' '}
                      {simResult.modelFit.nObs}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs tabular-nums">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
                      Sim Mean
                    </div>
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {simResult.mean.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
                      Sim SD
                    </div>
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {simResult.sd.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
                      MC SE (Mean)
                    </div>
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      ±{simResult.mcSe.toFixed(4)}
                    </div>
                  </div>
                  <div className="col-span-2 sm:col-span-2">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
                      95% CI (Sim Mean)
                    </div>
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      [{simResult.meanCi95Lower.toFixed(3)}, {simResult.meanCi95Upper.toFixed(3)}]
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
                      5th Pct
                    </div>
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {simResult.p05.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
                      Median / 95th
                    </div>
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {simResult.median.toFixed(3)} / {simResult.p95.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
                      Sim Cpk
                    </div>
                    <div
                      className={`font-mono text-sm font-semibold ${
                        simResult.simulatedCpk === null
                          ? 'text-slate-400'
                          : simResult.simulatedCpk >= 1.33
                          ? 'text-emerald-700 dark:text-emerald-400 nist:text-[#006633]'
                          : simResult.simulatedCpk >= 1.0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400 nist:text-[#990000]'
                      }`}
                    >
                      {simResult.simulatedCpk !== null
                        ? simResult.simulatedCpk.toFixed(3)
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
                      % Out of Spec
                    </div>
                    <div
                      className={`font-mono text-sm font-semibold ${
                        simResult.pctTotalOos === null
                          ? 'text-slate-400'
                          : simResult.pctTotalOos <= 0.27
                          ? 'text-emerald-700 dark:text-emerald-400 nist:text-[#006633]'
                          : 'text-red-700 dark:text-red-400 nist:text-[#990000]'
                      }`}
                    >
                      {simResult.pctTotalOos !== null
                        ? `${simResult.pctTotalOos.toFixed(2)}%`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
                      Defect PPM
                    </div>
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {simResult.ppmOos !== null
                        ? Math.round(simResult.ppmOos).toLocaleString()
                        : '—'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Distribution & Tornado Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div ref={distPlotRef} className="h-[340px] w-full" />
                </div>
                <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div ref={tornadoPlotRef} className="h-[340px] w-full" />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Live Monte Carlo R Code Drawer */}
        {showRCode && (
          <div className="flex w-full xl:w-[360px] shrink-0 flex-col border-t xl:border-t-0 xl:border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2]">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800 nist:border-slate-500">
              <div>
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                  Live Monte Carlo R Script
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700">
                  Reproducible ggplot2 + plotly simulation
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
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
