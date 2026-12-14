import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  X,
} from 'lucide-react';
import { ControlChartType, Dataset, SpcConfig, UiTheme } from '../types/eda';
import { computeQccAnalysis, generateQccRCode } from '../utils/qccEngine';
import { ThemeSwitcher } from './ThemeSwitcher';

interface ControlChartsViewProps {
  dataset: Dataset;
  config: SpcConfig;
  onChangeConfig: (next: SpcConfig) => void;
  draggingVariable: string | null;
  onLoadSpcPreset: (datasetId: 'pistonrings' | 'orangejuice') => void;
  uiTheme: UiTheme;
  onChangeTheme: (t: UiTheme) => void;
  hideThemeSwitcher?: boolean;
}

const CHART_TYPES: Array<{
  id: ControlChartType;
  label: string;
  group: 'continuous' | 'attribute';
}> = [
  { id: 'xbar', label: 'X-bar', group: 'continuous' },
  { id: 'R', label: 'R', group: 'continuous' },
  { id: 'S', label: 'S', group: 'continuous' },
  { id: 'xbar.one', label: 'I (xbar.one)', group: 'continuous' },
  { id: 'ewma', label: 'EWMA', group: 'continuous' },
  { id: 'cusum', label: 'CUSUM', group: 'continuous' },
  { id: 'p', label: 'p', group: 'attribute' },
  { id: 'np', label: 'np', group: 'attribute' },
  { id: 'c', label: 'c', group: 'attribute' },
  { id: 'u', label: 'u', group: 'attribute' },
];

interface SpcDropZoneProps {
  label: string;
  hint: string;
  value: string | null;
  columns: string[];
  isDragActive: boolean;
  onAssign: (col: string | null) => void;
}

const SpcDropZone: React.FC<SpcDropZoneProps> = ({
  label,
  hint,
  value,
  columns,
  isDragActive,
  onAssign,
}) => {
  const [isOver, setIsOver] = useState(false);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (!isOver) setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsOver(false);
        const colName = e.dataTransfer.getData('text/plain');
        if (colName) onAssign(colName);
      }}
      className={`flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-1.5 transition-colors nist:rounded-none ${
        isOver
          ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950/60 dark:text-blue-200 nist:border-[#003366] nist:bg-blue-50 nist:text-[#003366]'
          : value
          ? 'border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 nist:border-slate-500 nist:bg-white nist:text-slate-900'
          : isDragActive
          ? 'border-blue-400 bg-blue-50/40 text-blue-700 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-300 nist:border-[#003366] nist:bg-blue-50/50 nist:text-[#003366]'
          : 'border-slate-200 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 nist:border-slate-400 nist:bg-[#F7F6F2] nist:text-slate-700'
      }`}
    >
      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap shrink-0">
        {label}
      </span>

      {value ? (
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-mono text-xs font-semibold text-blue-800 dark:text-blue-300 nist:text-[#003366]">
            {value}
          </span>
          <button
            type="button"
            onClick={() => onAssign(null)}
            aria-label={`Remove ${value} from ${label}`}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <select
          aria-label={`Select ${label}`}
          value=""
          onChange={(e) => {
            if (e.target.value) onAssign(e.target.value);
          }}
          className="min-w-0 flex-1 bg-transparent text-right text-xs text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 nist:text-slate-600 focus:outline-none cursor-pointer"
        >
          <option value="">{hint}</option>
          {columns.map((c) => (
            <option key={c} value={c} className="text-slate-900 dark:bg-slate-900 dark:text-slate-100">
              {c}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};

export const ControlChartsView: React.FC<ControlChartsViewProps> = ({
  dataset,
  config,
  onChangeConfig,
  draggingVariable,
  onLoadSpcPreset,
  uiTheme,
  onChangeTheme,
  hideThemeSwitcher = false,
}) => {
  const controlPlotRef = useRef<HTMLDivElement>(null);
  const capPlotRef = useRef<HTMLDivElement>(null);
  const [showRCode, setShowRCode] = useState(true);
  const [copied, setCopied] = useState(false);

  const columnNames = useMemo(
    () => dataset.columns.map((c) => c.name),
    [dataset.columns]
  );

  const analysis = useMemo(
    () => computeQccAnalysis(dataset, config, uiTheme),
    [dataset, config, uiTheme]
  );

  const rCode = useMemo(
    () => generateQccRCode(dataset, config),
    [dataset, config]
  );

  const isAttributeChart =
    config.chartType === 'p' ||
    config.chartType === 'np' ||
    config.chartType === 'c' ||
    config.chartType === 'u';

  useEffect(() => {
    const el = controlPlotRef.current;
    if (!el || !analysis.valid) return;

    Plotly.react(el, analysis.controlFigure.data, analysis.controlFigure.layout, {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['sendDataToCloud'],
    });

    const observer = new ResizeObserver(() => Plotly.Plots.resize(el));
    observer.observe(el);
    return () => observer.disconnect();
  }, [analysis]);

  useEffect(() => {
    const el = capPlotRef.current;
    if (!el || !analysis.capabilityFigure) return;

    Plotly.react(
      el,
      analysis.capabilityFigure.data,
      analysis.capabilityFigure.layout,
      {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['sendDataToCloud'],
      }
    );

    const observer = new ResizeObserver(() => Plotly.Plots.resize(el));
    observer.observe(el);
    return () => observer.disconnect();
  }, [analysis.capabilityFigure]);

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
      {/* Top qcc Chart Type Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <div className="flex items-center gap-1 overflow-x-auto">
          {CHART_TYPES.map((ct) => {
            const active = config.chartType === ct.id;
            return (
              <button
                key={ct.id}
                type="button"
                onClick={() => onChangeConfig({ ...config, chartType: ct.id })}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
                  active
                    ? 'bg-blue-700 text-white dark:bg-blue-600 nist:bg-[#003366] nist:text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white nist:text-slate-800 nist:hover:bg-slate-200/70'
                }`}
              >
                {ct.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dataset.id !== 'pistonrings' && (
            <button
              type="button"
              onClick={() => onLoadSpcPreset('pistonrings')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              Load qcc::pistonrings
            </button>
          )}
          {dataset.id !== 'orangejuice' && (
            <button
              type="button"
              onClick={() => onLoadSpcPreset('orangejuice')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              Load qcc::orangejuice
            </button>
          )}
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
            qcc Script
          </button>
          {!hideThemeSwitcher && (
            <ThemeSwitcher uiTheme={uiTheme} onChangeTheme={onChangeTheme} />
          )}
        </div>
      </div>

      {/* Drop Zones & Specification Limits Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80 nist:border-slate-500 nist:bg-[#EFECE6]">
        <SpcDropZone
          label="Measure (Y)"
          hint="Drop numeric..."
          value={config.measurementCol}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, measurementCol: col })}
        />

        <SpcDropZone
          label="Subgroup"
          hint="Optional sample..."
          value={config.subgroupCol}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, subgroupCol: col })}
        />

        {isAttributeChart ? (
          <SpcDropZone
            label="Size (n)"
            hint="Sample size..."
            value={config.sizeCol}
            columns={columnNames}
            isDragActive={Boolean(draggingVariable)}
            onAssign={(col) => onChangeConfig({ ...config, sizeCol: col })}
          />
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap">
              Phase I End
            </span>
            <input
              type="number"
              min={2}
              max={Math.max(2, analysis.totalGroups || 200)}
              value={config.phase1End}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  phase1End: Math.max(0, Number(e.target.value)),
                })
              }
              aria-label="Phase I subgroup cutoff"
              className="w-full bg-transparent text-right font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none tabular-nums"
            />
          </div>
        )}

        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap">
            Limits (σ)
          </span>
          <select
            aria-label="Sigma multiplier"
            value={config.nsigmas}
            onChange={(e) =>
              onChangeConfig({ ...config, nsigmas: Number(e.target.value) })
            }
            className="w-full bg-transparent text-right font-mono text-xs text-slate-900 dark:text-slate-100 dark:bg-slate-900 focus:outline-none"
          >
            <option value={3}>3.0 σ</option>
            <option value={2.7}>2.7 σ</option>
            <option value={2.5}>2.5 σ</option>
            <option value={2}>2.0 σ</option>
          </select>
        </div>

        {!isAttributeChart && (
          <>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap">
                LSL / USL
              </span>
              <input
                type="text"
                value={config.lsl}
                onChange={(e) =>
                  onChangeConfig({ ...config, lsl: e.target.value })
                }
                placeholder="LSL"
                aria-label="Lower specification limit"
                className="w-1/2 rounded border border-slate-100 bg-slate-50 px-1.5 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950 nist:rounded-none nist:border-slate-400"
              />
              <input
                type="text"
                value={config.usl}
                onChange={(e) =>
                  onChangeConfig({ ...config, usl: e.target.value })
                }
                placeholder="USL"
                aria-label="Upper specification limit"
                className="w-1/2 rounded border border-slate-100 bg-slate-50 px-1.5 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-950 nist:rounded-none nist:border-slate-400"
              />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap">
                Target
              </span>
              <input
                type="text"
                value={config.target}
                onChange={(e) =>
                  onChangeConfig({ ...config, target: e.target.value })
                }
                placeholder="Midpoint"
                aria-label="Process target"
                className="w-full bg-transparent text-right font-mono text-xs text-slate-900 placeholder:text-slate-400 dark:text-slate-100 focus:outline-none"
              />
            </div>
          </>
        )}
      </div>

      {/* Extra parameter strip for EWMA / CUSUM */}
      {(config.chartType === 'ewma' || config.chartType === 'cusum') && (
        <div className="flex flex-wrap items-center gap-6 border-b border-slate-200 bg-white px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2]">
          {config.chartType === 'ewma' && (
            <label className="flex items-center gap-3">
              <span className="font-medium text-slate-700 dark:text-slate-200 nist:text-slate-900">
                EWMA Smoothing λ ({config.ewmaLambda.toFixed(2)})
              </span>
              <input
                type="range"
                min="0.05"
                max="0.8"
                step="0.05"
                value={config.ewmaLambda}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    ewmaLambda: Number(e.target.value),
                  })
                }
                className="accent-blue-700 nist:accent-[#003366]"
              />
            </label>
          )}
          {config.chartType === 'cusum' && (
            <>
              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-700 dark:text-slate-200 nist:text-slate-900">
                  Decision Interval (H)
                </span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  step={0.5}
                  value={config.cusumDecisionInterval}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      cusumDecisionInterval: Number(e.target.value),
                    })
                  }
                  className="w-16 rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="font-medium text-slate-700 dark:text-slate-200 nist:text-slate-900">
                  Shift Size (se.shift)
                </span>
                <input
                  type="number"
                  min={0.5}
                  max={3}
                  step={0.25}
                  value={config.cusumSeShift}
                  onChange={(e) =>
                    onChangeConfig({
                      ...config,
                      cusumSeShift: Number(e.target.value),
                    })
                  }
                  className="w-16 rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                />
              </label>
            </>
          )}
        </div>
      )}

      {/* Main Content Split: Control Chart + Capability Analysis vs R Script */}
      <div className="flex flex-1 min-h-0 flex-col xl:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
          {!analysis.valid ? (
            <div className="flex h-80 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
              <Activity className="h-9 w-9 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 nist:text-[#003366]">
                Configure Control Chart Variables
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700">
                {analysis.error}
              </p>
            </div>
          ) : (
            <>
              {/* Control Chart Card */}
              <div className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-2 text-xs dark:border-slate-800 nist:border-slate-400 nist:bg-[#F7F6F2]">
                  <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300 nist:font-mono nist:text-slate-800 tabular-nums">
                    <span>
                      CL ={' '}
                      <strong className="font-mono text-slate-900 dark:text-slate-100 nist:text-[#003366]">
                        {analysis.center.toFixed(4)}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Subgroups: {analysis.totalGroups} (Phase I:{' '}
                      {analysis.phase1Count})
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Avg n = {analysis.avgSubgroupSize.toFixed(1)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 font-medium tabular-nums">
                    {analysis.beyondLimitsIndices.length > 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400 nist:text-[#990000]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {analysis.beyondLimitsIndices.length} beyond limits
                        {analysis.violatingRunsIndices.length > 0 &&
                          ` · ${analysis.violatingRunsIndices.length} run violations`}
                      </span>
                    ) : analysis.violatingRunsIndices.length > 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {analysis.violatingRunsIndices.length} run violations
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 nist:text-[#006633]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        In Statistical Control
                      </span>
                    )}
                  </div>
                </div>

                <div ref={controlPlotRef} className="h-[340px] w-full" />
              </div>

              {/* Process Capability Analysis Section */}
              {!isAttributeChart && (
                <div className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800 nist:border-slate-400 nist:bg-[#F7F6F2]">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                        Process Capability Analysis (qcc::processCapability)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700">
                        Evaluates Phase I calibration data against LSL and USL
                      </p>
                    </div>
                    {analysis.capability && (
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300 nist:font-mono nist:text-slate-800 tabular-nums">
                        n = {analysis.capability.nObs} · Within σ ={' '}
                        {analysis.capability.sdWithin.toFixed(4)} · Overall σ ={' '}
                        {analysis.capability.sdOverall.toFixed(4)}
                      </span>
                    )}
                  </div>

                  {analysis.capability && analysis.capabilityFigure ? (
                    <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 dark:divide-slate-800 nist:divide-slate-400">
                      <div className="lg:col-span-7 p-2">
                        <div ref={capPlotRef} className="h-[300px] w-full" />
                      </div>

                      <div className="lg:col-span-5 p-4 flex flex-col justify-between gap-4">
                        <div>
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-[#003366] mb-2">
                            Capability Indices
                          </div>
                          <table className="w-full text-xs tabular-nums">
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                              <tr>
                                <td className="py-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
                                  Cp (Potential)
                                </td>
                                <td className="py-1.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                                  {analysis.capability.cp?.toFixed(3) ?? '—'}
                                </td>
                              </tr>
                              <tr>
                                <td className="py-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
                                  Cpk (Actual Within)
                                </td>
                                <td
                                  className={`py-1.5 text-right font-mono font-semibold ${
                                    (analysis.capability.cpk ?? 0) >= 1.33
                                      ? 'text-emerald-700 dark:text-emerald-400 nist:text-[#006633]'
                                      : (analysis.capability.cpk ?? 0) >= 1.0
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-red-700 dark:text-red-400 nist:text-[#990000]'
                                  }`}
                                >
                                  {analysis.capability.cpk?.toFixed(3) ?? '—'}
                                </td>
                              </tr>
                              <tr>
                                <td className="py-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
                                  Cpl / Cpu
                                </td>
                                <td className="py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                                  {analysis.capability.cpl?.toFixed(3) ?? '—'} /{' '}
                                  {analysis.capability.cpu?.toFixed(3) ?? '—'}
                                </td>
                              </tr>
                              <tr>
                                <td className="py-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
                                  Cpm (Taguchi)
                                </td>
                                <td className="py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                                  {analysis.capability.cpm?.toFixed(3) ?? '—'}
                                </td>
                              </tr>
                              <tr>
                                <td className="py-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
                                  Pp / Ppk (Overall)
                                </td>
                                <td className="py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                                  {analysis.capability.pp?.toFixed(3) ?? '—'} /{' '}
                                  {analysis.capability.ppk?.toFixed(3) ?? '—'}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        <div>
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-[#003366] mb-2">
                            Expected vs Observed Nonconformance
                          </div>
                          <table className="w-full text-xs tabular-nums">
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                              <tr>
                                <td className="py-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
                                  Exp % &lt; LSL / Obs %
                                </td>
                                <td className="py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                                  {analysis.capability.expBelowLslPct?.toFixed(2) ?? '—'}% /{' '}
                                  {analysis.capability.obsBelowLslPct?.toFixed(2) ?? '—'}%
                                </td>
                              </tr>
                              <tr>
                                <td className="py-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
                                  Exp % &gt; USL / Obs %
                                </td>
                                <td className="py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                                  {analysis.capability.expAboveUslPct?.toFixed(2) ?? '—'}% /{' '}
                                  {analysis.capability.obsAboveUslPct?.toFixed(2) ?? '—'}%
                                </td>
                              </tr>
                              <tr>
                                <td className="py-1.5 text-slate-600 dark:text-slate-300 nist:text-slate-800">
                                  Expected Defect Rate
                                </td>
                                <td className="py-1.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                                  {analysis.capability.expectedPpm !== null
                                    ? `${Math.round(analysis.capability.expectedPpm).toLocaleString()} PPM`
                                    : '—'}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700">
                      Enter Lower (LSL) and/or Upper (USL) specification limits
                      above to compute Cp, Cpk, Cpm, and PPM capability metrics.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Live luca-scr/qcc R Code Drawer */}
        {showRCode && (
          <div className="flex w-full xl:w-[360px] shrink-0 flex-col border-t xl:border-t-0 xl:border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2]">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800 nist:border-slate-500">
              <div>
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                  Live qcc + plotly Script
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700">
                  GitHub luca-scr/qcc (v3+)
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
