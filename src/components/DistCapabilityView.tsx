import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import { Activity, Check, Code2, Copy, X } from 'lucide-react';
import { Dataset, DistFamily, DistFitConfig, UiTheme } from '../types/eda';
import {
  computeDistCapabilityAnalysis,
  generateDistFitRCode,
} from '../utils/distFitEngine';

interface DistCapabilityViewProps {
  dataset: Dataset;
  config: DistFitConfig;
  onChangeConfig: (next: DistFitConfig) => void;
  draggingVariable: string | null;
  onLoadPreset: (datasetId: 'wafer_flatness') => void;
  uiTheme: UiTheme;
}

export const DistCapabilityView: React.FC<DistCapabilityViewProps> = ({
  dataset,
  config,
  onChangeConfig,
  draggingVariable,
  onLoadPreset,
  uiTheme,
}) => {
  const densityRef = useRef<HTMLDivElement>(null);
  const qqRef = useRef<HTMLDivElement>(null);
  const [isOverDrop, setIsOverDrop] = useState(false);
  const [showRCode, setShowRCode] = useState(true);
  const [copied, setCopied] = useState(false);

  const numericColumns = useMemo(
    () =>
      dataset.columns
        .filter((c) => c.modelingType === 'continuous')
        .map((c) => c.name),
    [dataset.columns]
  );

  const analysis = useMemo(
    () => computeDistCapabilityAnalysis(dataset, config, uiTheme),
    [dataset, config, uiTheme]
  );

  const rCode = useMemo(
    () => generateDistFitRCode(dataset, config),
    [dataset, config]
  );

  useEffect(() => {
    if (!analysis.valid) return;
    const observers: ResizeObserver[] = [];
    const targets: Array<[HTMLDivElement | null, { data: Plotly.Data[]; layout: Partial<Plotly.Layout> }]> = [
      [densityRef.current, analysis.densityFigure],
      [qqRef.current, analysis.qqFigure],
    ];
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
      {/* Controls & Spec Limits Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80 nist:border-slate-500 nist:bg-[#EFECE6] win95:border-[#808080] win95:bg-[#C0C0C0]">
        {/* Drop Zone for Response */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!isOverDrop) setIsOverDrop(true);
          }}
          onDragLeave={() => setIsOverDrop(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsOverDrop(false);
            const colName = e.dataTransfer.getData('text/plain');
            if (colName) onChangeConfig({ ...config, measureCol: colName });
          }}
          className={`flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-1.5 transition-colors nist:rounded-none ${
            isOverDrop
              ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950/60 nist:border-[#003366]'
              : config.measureCol
              ? 'border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 nist:border-slate-500 nist:bg-white'
              : draggingVariable
              ? 'border-blue-400 bg-blue-50/40'
              : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 nist:border-slate-400'
          }`}
        >
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono whitespace-nowrap">
            Measure (Y)
          </span>
          {config.measureCol ? (
            <div className="flex min-w-0 items-center gap-1">
              <span className="truncate font-mono text-xs font-semibold text-blue-800 dark:text-blue-300 nist:text-[#003366]">
                {config.measureCol}
              </span>
              <button
                type="button"
                onClick={() => onChangeConfig({ ...config, measureCol: null })}
                aria-label="Clear measurement column"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:text-slate-700"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <select
              aria-label="Select measurement column"
              value=""
              onChange={(e) =>
                e.target.value &&
                onChangeConfig({ ...config, measureCol: e.target.value })
              }
              className="min-w-0 flex-1 bg-transparent text-right text-xs text-slate-500 focus:outline-none"
            >
              <option value="">Select numeric...</option>
              {numericColumns.map((c) => (
                <option key={c} value={c} className="text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Distribution Selector */}
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono whitespace-nowrap">
            Model
          </span>
          <select
            aria-label="Select fitted distribution"
            value={config.selectedDist}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                selectedDist: e.target.value as DistFamily,
              })
            }
            className="bg-transparent text-right font-mono text-xs text-slate-900 dark:text-slate-100 dark:bg-slate-900 focus:outline-none"
          >
            <option value="weibull">Weibull</option>
            <option value="lognormal">LogNormal</option>
            <option value="gamma">Gamma</option>
            <option value="normal">Normal</option>
            <option value="exponential">Exponential</option>
          </select>
        </div>

        {/* LSL / USL */}
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono whitespace-nowrap">
            LSL / USL
          </span>
          <input
            type="text"
            value={config.lsl}
            onChange={(e) => onChangeConfig({ ...config, lsl: e.target.value })}
            placeholder="LSL"
            aria-label="Non-normal LSL"
            className="w-1/2 rounded border border-slate-100 bg-slate-50 px-1.5 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-400"
          />
          <input
            type="text"
            value={config.usl}
            onChange={(e) => onChangeConfig({ ...config, usl: e.target.value })}
            placeholder="USL"
            aria-label="Non-normal USL"
            className="w-1/2 rounded border border-slate-100 bg-slate-50 px-1.5 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-400"
          />
        </div>

        {/* Box-Cox Toggle */}
        <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 cursor-pointer">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:font-mono whitespace-nowrap">
            Box-Cox λ
          </span>
          <div className="flex items-center gap-2">
            {config.useBoxCox && (
              <input
                type="text"
                value={config.boxCoxLambdaOverride}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    boxCoxLambdaOverride: e.target.value,
                  })
                }
                placeholder={
                  analysis.boxCox ? analysis.boxCox.optimalLambda.toFixed(2) : 'Auto'
                }
                aria-label="Box-Cox lambda override"
                className="w-12 rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-right font-mono text-[11px] text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none"
              />
            )}
            <input
              type="checkbox"
              checked={config.useBoxCox}
              onChange={(e) =>
                onChangeConfig({ ...config, useBoxCox: e.target.checked })
              }
              className="rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
          </div>
        </label>

        {/* Preset Button */}
        {dataset.id !== 'wafer_flatness' ? (
          <button
            type="button"
            onClick={() => onLoadPreset('wafer_flatness')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:rounded-none nist:border-slate-500"
          >
            Load wafer_flatness
          </button>
        ) : (
          <div className="flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-mono text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 nist:rounded-none nist:border-slate-400 tabular-nums">
            Skewness: {analysis.valid ? analysis.skewness.toFixed(2) : '—'}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowRCode((v) => !v)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors nist:rounded-none ${
            showRCode
              ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950 dark:text-blue-200 nist:border-[#003366] nist:bg-[#003366] nist:text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:border-slate-500'
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          fitdistrplus Script
        </button>
      </div>

      {/* Main Content + R Script */}
      <div className="flex flex-1 min-h-0 flex-col xl:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
          {!analysis.valid ? (
            <div className="flex h-72 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
              <Activity className="h-9 w-9 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 nist:text-[#003366]">
                Select a Numeric Variable for Distribution Fitting
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700">
                {analysis.error}
              </p>
            </div>
          ) : (
            <>
              {/* Goodness-of-Fit Comparison Table */}
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#F7F6F2]">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                    Goodness-of-Fit Ranking (Click row to inspect)
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    n = {analysis.n} · Mean = {analysis.mean.toFixed(3)} · SD ={' '}
                    {analysis.sd.toFixed(3)} · Skew = {analysis.skewness.toFixed(2)}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs tabular-nums">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 nist:bg-[#E5E2DA]">
                      <tr>
                        <th className="px-3 py-1.5 text-left">Distribution</th>
                        <th className="px-2.5 py-1.5 text-left">MLE Parameters</th>
                        <th className="px-2.5 py-1.5 text-right">AD (A²)</th>
                        <th className="px-2.5 py-1.5 text-right">AD p-val</th>
                        <th className="px-2.5 py-1.5 text-right">AIC</th>
                        <th className="px-2.5 py-1.5 text-right">BIC</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                      {analysis.fits.map((f, idx) => {
                        const isSelected = analysis.selectedFit?.family === f.family;
                        return (
                          <tr
                            key={f.family}
                            onClick={() =>
                              f.valid &&
                              onChangeConfig({ ...config, selectedDist: f.family })
                            }
                            className={`transition-colors ${
                              f.valid ? 'cursor-pointer' : 'opacity-50'
                            } ${
                              isSelected
                                ? 'bg-blue-50/80 dark:bg-blue-950/50 nist:bg-[#E5E2DA]'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <td className="px-3 py-1.5 font-semibold text-slate-900 dark:text-slate-100">
                              {f.label}
                              {idx === 0 && f.valid && (
                                <span className="ml-2 font-mono text-[10px] text-emerald-700 dark:text-emerald-400 nist:text-[#006633]">
                                  Best AIC
                                </span>
                              )}
                            </td>
                            <td className="px-2.5 py-1.5 font-mono text-slate-700 dark:text-slate-300">
                              {f.paramSummary}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                              {f.valid ? f.adStat.toFixed(3) : '—'}
                            </td>
                            <td
                              className={`px-2.5 py-1.5 text-right font-mono ${
                                f.adPValue !== null && f.adPValue >= 0.05
                                  ? 'font-semibold text-emerald-700 dark:text-emerald-400 nist:text-[#006633]'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {f.valid && f.adPValue !== null
                                ? f.adPValue < 0.001
                                  ? '< 0.001'
                                  : f.adPValue.toFixed(3)
                                : '—'}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {f.valid ? f.aic.toFixed(1) : '—'}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {f.valid ? f.bic.toFixed(1) : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Density + Q-Q Plot */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div ref={densityRef} className="h-[310px] w-full" />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div ref={qqRef} className="h-[310px] w-full" />
                </div>
              </div>

              {/* Non-Normal Capability Comparison Card */}
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#F7F6F2]">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                    Non-Normal Capability Comparison (ISO 22514 Quantile vs Normal &amp; Box-Cox)
                  </span>
                  {config.useBoxCox && analysis.boxCox && (
                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                      Optimal λ = {analysis.boxCox.optimalLambda.toFixed(2)} · Applied λ ={' '}
                      {analysis.boxCox.appliedLambda.toFixed(2)} · Trans AD ={' '}
                      {analysis.boxCox.transformedAdStat.toFixed(3)}
                    </span>
                  )}
                </div>

                {analysis.selectedCapability ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs tabular-nums">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 nist:bg-[#E5E2DA]">
                        <tr>
                          <th className="px-4 py-1.5 text-left">Method</th>
                          <th className="px-3 py-1.5 text-right">Pp</th>
                          <th className="px-3 py-1.5 text-right">Ppk</th>
                          <th className="px-3 py-1.5 text-right">Ppl / Ppu</th>
                          <th className="px-3 py-1.5 text-right">Exp &lt; LSL</th>
                          <th className="px-3 py-1.5 text-right">Exp &gt; USL</th>
                          <th className="px-4 py-1.5 text-right">Expected PPM</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                        <tr className="bg-blue-50/50 dark:bg-blue-950/30 font-semibold">
                          <td className="px-4 py-2 text-slate-900 dark:text-slate-100">
                            {analysis.selectedFit?.label} (ISO 22514 Quantile)
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {analysis.selectedCapability.pp?.toFixed(3) ?? '—'}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono ${
                              (analysis.selectedCapability.ppk ?? 0) >= 1.33
                                ? 'text-emerald-700 dark:text-emerald-400 nist:text-[#006633]'
                                : (analysis.selectedCapability.ppk ?? 0) >= 1.0
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-700 dark:text-red-400 nist:text-[#990000]'
                            }`}
                          >
                            {analysis.selectedCapability.ppk?.toFixed(3) ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-700 dark:text-slate-300">
                            {analysis.selectedCapability.ppl?.toFixed(3) ?? '—'} /{' '}
                            {analysis.selectedCapability.ppu?.toFixed(3) ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {analysis.selectedCapability.expBelowLslPct !== null
                              ? `${analysis.selectedCapability.expBelowLslPct.toFixed(2)}%`
                              : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            {analysis.selectedCapability.expAboveUslPct !== null
                              ? `${analysis.selectedCapability.expAboveUslPct.toFixed(2)}%`
                              : '—'}
                          </td>
                          <td className="px-4 py-2 text-right font-mono">
                            {analysis.selectedCapability.expTotalPpm !== null
                              ? Math.round(analysis.selectedCapability.expTotalPpm).toLocaleString()
                              : '—'}
                          </td>
                        </tr>

                        {analysis.normalCapability && (
                          <tr>
                            <td className="px-4 py-2 text-slate-700 dark:text-slate-300">
                              Normal Assumption (Standard Baseline)
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-700 dark:text-slate-300">
                              {analysis.normalCapability.pp?.toFixed(3) ?? '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-800 dark:text-slate-200">
                              {analysis.normalCapability.ppk?.toFixed(3) ?? '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-600 dark:text-slate-400">
                              {analysis.normalCapability.ppl?.toFixed(3) ?? '—'} /{' '}
                              {analysis.normalCapability.ppu?.toFixed(3) ?? '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-600 dark:text-slate-400">
                              {analysis.normalCapability.expBelowLslPct !== null
                                ? `${analysis.normalCapability.expBelowLslPct.toFixed(2)}%`
                                : '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-600 dark:text-slate-400">
                              {analysis.normalCapability.expAboveUslPct !== null
                                ? `${analysis.normalCapability.expAboveUslPct.toFixed(2)}%`
                                : '—'}
                            </td>
                            <td className="px-4 py-2 text-right font-mono text-slate-700 dark:text-slate-300">
                              {analysis.normalCapability.expTotalPpm !== null
                                ? Math.round(analysis.normalCapability.expTotalPpm).toLocaleString()
                                : '—'}
                            </td>
                          </tr>
                        )}

                        {config.useBoxCox && analysis.boxCox && (
                          <tr>
                            <td className="px-4 py-2 text-slate-700 dark:text-slate-300">
                              Box-Cox Transformed (λ = {analysis.boxCox.appliedLambda.toFixed(2)})
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-700 dark:text-slate-300">
                              {analysis.boxCox.transformedPp?.toFixed(3) ?? '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {analysis.boxCox.transformedPpk?.toFixed(3) ?? '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-500">
                              AD = {analysis.boxCox.transformedAdStat.toFixed(3)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-slate-500">—</td>
                            <td className="px-3 py-2 text-right font-mono text-slate-500">—</td>
                            <td className="px-4 py-2 text-right font-mono text-slate-700 dark:text-slate-300">
                              {analysis.boxCox.transformedPpm !== null
                                ? Math.round(analysis.boxCox.transformedPpm).toLocaleString()
                                : '—'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Enter Lower (LSL) and/or Upper (USL) specification limits above to compute
                    non-normal quantile Pp / Ppk and Box-Cox capability.
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Live R Script Drawer */}
        {showRCode && (
          <div className="flex w-full xl:w-[360px] shrink-0 flex-col border-t xl:border-t-0 xl:border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2]">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800 nist:border-slate-500">
              <div>
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                  Live fitdistrplus + MASS Script
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700">
                  Distribution fitting &amp; capability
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
