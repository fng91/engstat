import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import { Check, Code2, Copy, GitFork, X } from 'lucide-react';
import { Dataset, MultiVariConfig, UiTheme } from '../types/eda';
import {
  computeMultiVariAnalysis,
  generateMultiVariRCode,
} from '../utils/varianceCompEngine';

interface MultiVariViewProps {
  dataset: Dataset;
  config: MultiVariConfig;
  onChangeConfig: (next: MultiVariConfig) => void;
  draggingVariable: string | null;
  onLoadPreset: (datasetId: 'wafer_multivari') => void;
  uiTheme: UiTheme;
}

interface MvDropZoneProps {
  label: string;
  hint: string;
  value: string | null;
  columns: string[];
  isDragActive: boolean;
  onAssign: (col: string | null) => void;
}

const MvDropZone: React.FC<MvDropZoneProps> = ({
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
        if (!isOver) setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsOver(false);
        const col = e.dataTransfer.getData('text/plain');
        if (col) onAssign(col);
      }}
      className={`flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-1.5 transition-colors nist:rounded-none win95:rounded-none ${
        isOver
          ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950/60'
          : value
          ? 'border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 nist:border-slate-500 win95:border-[#808080] win95:bg-white'
          : isDragActive
          ? 'border-blue-400 bg-blue-50/40'
          : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60 nist:border-slate-400 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#DFDFDF]'
      }`}
    >
      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono whitespace-nowrap shrink-0">
        {label}
      </span>
      {value ? (
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-mono text-xs font-semibold text-blue-800 dark:text-blue-300 nist:text-[#003366] win95:text-[#000080]">
            {value}
          </span>
          <button
            type="button"
            aria-label={`Remove ${value}`}
            onClick={() => onAssign(null)}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:text-slate-800"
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
          className="min-w-0 flex-1 bg-transparent text-right text-xs text-slate-400 hover:text-slate-700 focus:outline-none cursor-pointer"
        >
          <option value="">{hint}</option>
          {columns.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};

export const MultiVariView: React.FC<MultiVariViewProps> = ({
  dataset,
  config,
  onChangeConfig,
  draggingVariable,
  onLoadPreset,
  uiTheme,
}) => {
  const mvRef = useRef<HTMLDivElement>(null);
  const vcRef = useRef<HTMLDivElement>(null);
  const [showRCode, setShowRCode] = useState(true);
  const [copied, setCopied] = useState(false);

  const columnNames = useMemo(
    () => dataset.columns.map((c) => c.name),
    [dataset.columns]
  );

  const analysis = useMemo(
    () => computeMultiVariAnalysis(dataset, config, uiTheme),
    [dataset, config, uiTheme]
  );

  const rCode = useMemo(
    () => generateMultiVariRCode(dataset, config),
    [dataset, config]
  );

  useEffect(() => {
    if (!analysis.valid) return;
    const targets: Array<
      [HTMLDivElement | null, { data: Plotly.Data[]; layout: Partial<Plotly.Layout> }]
    > = [
      [mvRef.current, analysis.multiVariFigure],
      [vcRef.current, analysis.varCompBarFigure],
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
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 win95:text-black">
          <span className="font-semibold">
            Nested Multi-Vari &amp; Variance Components (REML / ANOVA)
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-500 dark:text-slate-400">
            Isolates hierarchical variance: Level 1 → Level 2 → Level 3 → Within
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dataset.id !== 'wafer_multivari' && (
            <button
              type="button"
              onClick={() => onLoadPreset('wafer_multivari')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:rounded-none nist:border-slate-500 nist:bg-white win95:rounded-none win95:bg-[#C0C0C0] win95:text-black"
            >
              Load VCA::wafer_multivari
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
            lme4 / VCA Script
          </button>
        </div>
      </div>

      {/* Hierarchy Mapping Bar */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80 nist:border-slate-500 nist:bg-[#EFECE6] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <MvDropZone
          label="Response (Y)"
          hint="Drop numeric..."
          value={config.measureCol}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, measureCol: col })}
        />
        <MvDropZone
          label="Level 1 (Lot)"
          hint="Top hierarchy..."
          value={config.level1Col}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, level1Col: col })}
        />
        <MvDropZone
          label="Level 2 (Cavity)"
          hint="Nested inside L1..."
          value={config.level2Col}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, level2Col: col })}
        />
        <MvDropZone
          label="Level 3 (Part)"
          hint="Optional inner..."
          value={config.level3Col}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, level3Col: col })}
        />
      </div>

      {/* Main Content + R Script */}
      <div className="flex flex-1 min-h-0 flex-col xl:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
          {!analysis.valid ? (
            <div className="flex h-72 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
              <GitFork className="h-9 w-9 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 nist:text-[#003366]">
                Configure Nested Grouping Hierarchy
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                {analysis.error}
              </p>
            </div>
          ) : (
            <>
              {/* Continuous Variance Summary Ledger */}
              <section className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#F7F6F2] win95:bg-[#000080] win95:text-white">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366] win95:text-white">
                    Variance Components Decomposition (n = {analysis.nObs} · Mean = {analysis.grandMean.toFixed(3)} · Total SD = {analysis.totalSd.toFixed(4)})
                  </span>
                  <span className="font-mono font-semibold text-red-700 dark:text-red-400 win95:text-yellow-300">
                    Dominant Source: {analysis.dominantSource} ({analysis.dominantPct.toFixed(1)}%)
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs tabular-nums">
                    <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 nist:bg-[#E5E2DA] win95:bg-[#DFDFDF]">
                      <tr>
                        <th className="px-4 py-1.5 text-left">Variance Source</th>
                        <th className="px-2.5 py-1.5 text-right">DF</th>
                        <th className="px-2.5 py-1.5 text-right">MS</th>
                        <th className="px-2.5 py-1.5 text-right">VarComp</th>
                        <th className="px-2.5 py-1.5 text-right">% of Total</th>
                        <th className="px-2.5 py-1.5 text-right">StdDev</th>
                        <th className="px-2.5 py-1.5 text-right">6σ Spread</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                      {analysis.components.map((c) => {
                        const isDom = c.source === analysis.dominantSource;
                        return (
                          <tr key={c.source}>
                            <td
                              className={`px-4 py-1.5 font-mono font-semibold ${
                                isDom
                                  ? 'text-red-700 dark:text-red-400 nist:text-[#990000]'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {c.source}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-600 dark:text-slate-400">
                              {c.df}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {c.ms.toFixed(4)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                              {c.varComp.toFixed(4)}
                            </td>
                            <td
                              className={`px-2.5 py-1.5 text-right font-mono font-bold ${
                                isDom
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {c.pctTotal.toFixed(1)}%
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {c.sd.toFixed(4)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {c.sixSigma.toFixed(3)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Multi-Vari Chart + Variance Component Share Bar */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                  <div ref={mvRef} className="h-[340px] w-full" />
                </div>
                <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                  <div ref={vcRef} className="h-[340px] w-full" />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Live lme4 / VCA Script Drawer */}
        {showRCode && (
          <div className="flex w-full xl:w-[350px] shrink-0 flex-col border-t xl:border-t-0 xl:border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800 nist:border-slate-500">
              <div>
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                  Live VCA + lme4 Script
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  REML Variance Components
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
