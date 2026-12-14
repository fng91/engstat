import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import { Check, Code2, Copy, HeartPulse, X } from 'lucide-react';
import {
  Dataset,
  RelAltModel,
  RelDistType,
  ReliabilityConfig,
  UiTheme,
} from '../types/eda';
import {
  computeReliabilityAnalysis,
  generateReliabilityRCode,
} from '../utils/reliabilityEngine';

interface ReliabilityViewProps {
  dataset: Dataset;
  config: ReliabilityConfig;
  onChangeConfig: (next: ReliabilityConfig) => void;
  draggingVariable: string | null;
  onLoadPreset: (datasetId: 'capacitor_alt') => void;
  uiTheme: UiTheme;
}

interface RelDropZoneProps {
  label: string;
  hint: string;
  value: string | null;
  columns: string[];
  isDragActive: boolean;
  onAssign: (col: string | null) => void;
}

const RelDropZone: React.FC<RelDropZoneProps> = ({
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

export const ReliabilityView: React.FC<ReliabilityViewProps> = ({
  dataset,
  config,
  onChangeConfig,
  draggingVariable,
  onLoadPreset,
  uiTheme,
}) => {
  const probRef = useRef<HTMLDivElement>(null);
  const survRef = useRef<HTMLDivElement>(null);
  const hazRef = useRef<HTMLDivElement>(null);
  const altRef = useRef<HTMLDivElement>(null);

  const [showRCode, setShowRCode] = useState(true);
  const [copied, setCopied] = useState(false);

  const columnNames = useMemo(
    () => dataset.columns.map((c) => c.name),
    [dataset.columns]
  );

  const analysis = useMemo(
    () => computeReliabilityAnalysis(dataset, config, uiTheme),
    [dataset, config, uiTheme]
  );

  const rCode = useMemo(
    () => generateReliabilityRCode(dataset, config),
    [dataset, config]
  );

  useEffect(() => {
    if (!analysis.valid) return;
    const targets: Array<
      [HTMLDivElement | null, { data: Plotly.Data[]; layout: Partial<Plotly.Layout> } | null]
    > = [
      [probRef.current, analysis.probFigure],
      [survRef.current, analysis.survivalFigure],
      [hazRef.current, analysis.hazardFigure],
      [altRef.current, analysis.altFigure],
    ];
    const observers: ResizeObserver[] = [];
    targets.forEach(([el, fig]) => {
      if (!el || !fig) return;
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
      {/* Reliability Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800 nist:rounded-none nist:bg-[#E5E2DA] win95:rounded-none win95:bg-[#DFDFDF]">
            {(['weibull', 'lognormal'] as RelDistType[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeConfig({ ...config, dist: d })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none win95:rounded-none ${
                  config.dist === d
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white nist:bg-[#003366] nist:text-white win95:bg-[#000080] win95:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 nist:text-slate-800 win95:text-black'
                }`}
              >
                {d === 'weibull' ? 'Weibull MLE' : 'LogNormal MLE'}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs">
            <span className="text-slate-600 dark:text-slate-300">ALT Model:</span>
            <select
              aria-label="Accelerated Life Testing model"
              value={config.altModel}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  altModel: e.target.value as RelAltModel,
                })
              }
              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="none">None (Life Groups)</option>
              <option value="arrhenius">Arrhenius (Temp °C)</option>
              <option value="inverse_power">Inverse Power Law (V / Load)</option>
            </select>
          </label>

          {config.altModel !== 'none' && (
            <label className="inline-flex items-center gap-1.5 text-xs">
              <span className="text-slate-600 dark:text-slate-300">Use Stress:</span>
              <input
                type="text"
                value={config.useStressValue}
                placeholder={config.altModel === 'arrhenius' ? '55' : '5'}
                onChange={(e) =>
                  onChangeConfig({ ...config, useStressValue: e.target.value })
                }
                className="w-16 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dataset.id !== 'capacitor_alt' && (
            <button
              type="button"
              onClick={() => onLoadPreset('capacitor_alt')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:rounded-none nist:border-slate-500 nist:bg-white win95:rounded-none win95:bg-[#C0C0C0] win95:text-black"
            >
              Load survival::capacitor_alt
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
            survival Script
          </button>
        </div>
      </div>

      {/* Drop Zones Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80 nist:border-slate-500 nist:bg-[#EFECE6] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <RelDropZone
          label="Time / Cycles"
          hint="Drop time..."
          value={config.timeCol}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, timeCol: col })}
        />
        <RelDropZone
          label="Censor Status"
          hint="Failed / Censored..."
          value={config.censorCol}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, censorCol: col })}
        />
        <RelDropZone
          label="Group / Stress"
          hint="Optional stress..."
          value={config.groupCol}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, groupCol: col })}
        />
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Censor Code
          </span>
          <input
            type="text"
            value={config.censoredCode}
            onChange={(e) =>
              onChangeConfig({ ...config, censoredCode: e.target.value })
            }
            placeholder="Censored / 0"
            className="w-24 bg-transparent text-right font-mono text-xs focus:outline-none"
          />
        </div>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Confidence
          </span>
          <select
            aria-label="Reliability confidence level"
            value={config.confLevel}
            onChange={(e) =>
              onChangeConfig({
                ...config,
                confLevel: Number(e.target.value) as 0.9 | 0.95 | 0.99,
              })
            }
            className="bg-transparent font-mono text-xs focus:outline-none"
          >
            <option value={0.9}>90%</option>
            <option value={0.95}>95%</option>
            <option value={0.99}>99%</option>
          </select>
        </div>
      </div>

      {/* Main Content + R Script */}
      <div className="flex flex-1 min-h-0 flex-col xl:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
          {!analysis.valid ? (
            <div className="flex h-72 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
              <HeartPulse className="h-9 w-9 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 nist:text-[#003366]">
                Configure Life Data Variables
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                {analysis.error}
              </p>
            </div>
          ) : (
            <>
              {/* Life Estimates & ALT Summary Table */}
              <section className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#F7F6F2] win95:bg-[#000080] win95:text-white">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366] win95:text-white">
                    {config.dist === 'weibull' ? 'Weibull' : 'LogNormal'} Right-Censored MLE Summary · {analysis.totalUnits} units ({analysis.totalFailed} failed, {analysis.totalCensored} right-censored)
                  </span>
                  {analysis.alt && (
                    <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 win95:text-[#90EE90]">
                      Use Stress ({analysis.alt.useStress}): B10 = {analysis.alt.extrapolatedB10.toFixed(1)} · η = {analysis.alt.extrapolatedEta.toFixed(1)}
                      {analysis.alt.activationEnergyEv !== null &&
                        ` · Ea = ${analysis.alt.activationEnergyEv.toFixed(3)} eV`}
                      {analysis.alt.powerExponentN !== null &&
                        ` · n = ${analysis.alt.powerExponentN.toFixed(2)}`}
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs tabular-nums">
                    <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 nist:bg-[#E5E2DA] win95:bg-[#DFDFDF]">
                      <tr>
                        <th className="px-4 py-1.5 text-left">Group / Stress</th>
                        <th className="px-2.5 py-1.5 text-right">Fail / N</th>
                        <th className="px-2.5 py-1.5 text-right">{analysis.groups[0]?.param1Label}</th>
                        <th className="px-2.5 py-1.5 text-right">{analysis.groups[0]?.param2Label}</th>
                        <th className="px-2.5 py-1.5 text-right">B10 ({Math.round(config.confLevel * 100)}% CI)</th>
                        <th className="px-2.5 py-1.5 text-right">B50 Median ({Math.round(config.confLevel * 100)}% CI)</th>
                        <th className="px-2.5 py-1.5 text-right">B90</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                      {analysis.groups.map((g) => (
                        <tr key={g.group}>
                          <td className="px-4 py-1.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {g.group}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono text-slate-600 dark:text-slate-400">
                            {g.nFailed} / {g.nTotal}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-blue-700 dark:text-blue-400">
                            {g.param1.toFixed(3)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                            {g.param2.toFixed(2)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                            <strong>{g.b10.toFixed(1)}</strong>{' '}
                            <span className="text-slate-400">
                              [{g.b10Low.toFixed(1)}, {g.b10High.toFixed(1)}]
                            </span>
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                            <strong>{g.b50.toFixed(1)}</strong>{' '}
                            <span className="text-slate-400">
                              [{g.b50Low.toFixed(1)}, {g.b50High.toFixed(1)}]
                            </span>
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                            {g.b90.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Charts Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                  <div ref={probRef} className="h-[300px] w-full" />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                  <div ref={survRef} className="h-[300px] w-full" />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                  <div ref={hazRef} className="h-[280px] w-full" />
                </div>
                {analysis.altFigure && (
                  <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080]">
                    <div ref={altRef} className="h-[280px] w-full" />
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Live R Script Drawer */}
        {showRCode && (
          <div className="flex w-full xl:w-[350px] shrink-0 flex-col border-t xl:border-t-0 xl:border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800 nist:border-slate-500">
              <div>
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                  Live survival::survreg Script
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Censored Weibull / LogNormal &amp; ALT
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
