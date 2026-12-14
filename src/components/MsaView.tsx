import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Gauge,
  X,
} from 'lucide-react';
import { Dataset, MsaConfig, UiTheme } from '../types/eda';
import {
  computeAttributeAgreement,
  computeGageRrAnalysis,
  generateMsaRCode,
} from '../utils/msaEngine';

interface MsaViewProps {
  dataset: Dataset;
  config: MsaConfig;
  onChangeConfig: (next: MsaConfig) => void;
  draggingVariable: string | null;
  onLoadMsaPreset: (datasetId: 'gage_rr_shaft' | 'attr_inspection') => void;
  uiTheme: UiTheme;
}

interface MsaDropZoneProps {
  label: string;
  hint: string;
  value: string | null;
  columns: string[];
  isDragActive: boolean;
  onAssign: (col: string | null) => void;
}

const MsaDropZone: React.FC<MsaDropZoneProps> = ({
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
            <option
              key={c}
              value={c}
              className="text-slate-900 dark:bg-slate-900 dark:text-slate-100"
            >
              {c}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};

export const MsaView: React.FC<MsaViewProps> = ({
  dataset,
  config,
  onChangeConfig,
  draggingVariable,
  onLoadMsaPreset,
  uiTheme,
}) => {
  const compRef = useRef<HTMLDivElement>(null);
  const interRef = useRef<HTMLDivElement>(null);
  const xbarRef = useRef<HTMLDivElement>(null);
  const rRef = useRef<HTMLDivElement>(null);
  const attrChartRef = useRef<HTMLDivElement>(null);

  const [showRCode, setShowRCode] = useState(true);
  const [copied, setCopied] = useState(false);

  const columnNames = useMemo(
    () => dataset.columns.map((c) => c.name),
    [dataset.columns]
  );

  const gageResult = useMemo(
    () =>
      config.mode === 'gage_rr'
        ? computeGageRrAnalysis(dataset, config, uiTheme)
        : null,
    [dataset, config, uiTheme]
  );

  const attrResult = useMemo(
    () =>
      config.mode === 'attribute'
        ? computeAttributeAgreement(dataset, config, uiTheme)
        : null,
    [dataset, config, uiTheme]
  );

  const rCode = useMemo(
    () => generateMsaRCode(dataset, config),
    [dataset, config]
  );

  useEffect(() => {
    if (!gageResult?.valid) return;
    const pairs: Array<[HTMLDivElement | null, { data: Plotly.Data[]; layout: Partial<Plotly.Layout> }]> = [
      [compRef.current, gageResult.componentsFigure],
      [interRef.current, gageResult.interactionFigure],
      [xbarRef.current, gageResult.xbarByOpFigure],
      [rRef.current, gageResult.rByOpFigure],
    ];
    const observers: ResizeObserver[] = [];

    pairs.forEach(([el, fig]) => {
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
  }, [gageResult]);

  useEffect(() => {
    const el = attrChartRef.current;
    if (!el || !attrResult?.valid) return;
    Plotly.react(
      el,
      attrResult.agreementFigure.data,
      attrResult.agreementFigure.layout,
      {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['sendDataToCloud'],
      }
    );
    const obs = new ResizeObserver(() => Plotly.Plots.resize(el));
    obs.observe(el);
    return () => obs.disconnect();
  }, [attrResult]);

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
      {/* MSA Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <div className="flex items-center gap-2 overflow-x-auto">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800 nist:rounded-none nist:bg-[#E5E2DA]">
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, mode: 'gage_rr' })}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
                config.mode === 'gage_rr'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white nist:bg-[#003366] nist:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white nist:text-slate-800'
              }`}
            >
              Variable Gage R&amp;R (ANOVA)
            </button>
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, mode: 'attribute' })}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
                config.mode === 'attribute'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white nist:bg-[#003366] nist:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white nist:text-slate-800'
              }`}
            >
              Attribute Agreement (Kappa)
            </button>
          </div>

          {config.mode === 'gage_rr' && (
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800 nist:rounded-none nist:bg-[#E5E2DA]">
              <button
                type="button"
                onClick={() => onChangeConfig({ ...config, studyType: 'crossed' })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
                  config.studyType === 'crossed'
                    ? 'bg-blue-700 text-white dark:bg-blue-600 nist:bg-[#003366]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Crossed
              </button>
              <button
                type="button"
                onClick={() => onChangeConfig({ ...config, studyType: 'nested' })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
                  config.studyType === 'nested'
                    ? 'bg-blue-700 text-white dark:bg-blue-600 nist:bg-[#003366]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Nested
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {config.mode === 'gage_rr' && dataset.id !== 'gage_rr_shaft' && (
            <button
              type="button"
              onClick={() => onLoadMsaPreset('gage_rr_shaft')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              Load SixSigma::gage_rr_shaft
            </button>
          )}
          {config.mode === 'attribute' && dataset.id !== 'attr_inspection' && (
            <button
              type="button"
              onClick={() => onLoadMsaPreset('attr_inspection')}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              Load attr_inspection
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
            MSA Script
          </button>
        </div>
      </div>

      {/* Variable Mapping Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80 nist:border-slate-500 nist:bg-[#EFECE6]">
        <MsaDropZone
          label="Part ID"
          hint="Drop Part..."
          value={config.partCol}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, partCol: col })}
        />

        <MsaDropZone
          label={config.mode === 'attribute' ? 'Appraiser' : 'Operator'}
          hint="Drop Operator..."
          value={config.operatorCol}
          columns={columnNames}
          isDragActive={Boolean(draggingVariable)}
          onAssign={(col) => onChangeConfig({ ...config, operatorCol: col })}
        />

        {config.mode === 'gage_rr' ? (
          <>
            <MsaDropZone
              label="Measure (Y)"
              hint="Drop Response..."
              value={config.measureCol}
              columns={columnNames}
              isDragActive={Boolean(draggingVariable)}
              onAssign={(col) => onChangeConfig({ ...config, measureCol: col })}
            />

            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap">
                LSL / USL
              </span>
              <input
                type="text"
                value={config.lsl}
                onChange={(e) => onChangeConfig({ ...config, lsl: e.target.value })}
                placeholder="LSL"
                aria-label="Gage R&R LSL"
                className="w-1/2 rounded border border-slate-100 bg-slate-50 px-1.5 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-400"
              />
              <input
                type="text"
                value={config.usl}
                onChange={(e) => onChangeConfig({ ...config, usl: e.target.value })}
                placeholder="USL"
                aria-label="Gage R&R USL"
                className="w-1/2 rounded border border-slate-100 bg-slate-50 px-1.5 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-400"
              />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap">
                Study Var
              </span>
              <select
                aria-label="Study variation sigma multiplier"
                value={config.studyVarMultiplier}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    studyVarMultiplier: Number(e.target.value) as 6 | 5.15,
                  })
                }
                className="bg-transparent text-right font-mono text-xs text-slate-900 dark:text-slate-100 dark:bg-slate-900 focus:outline-none"
              >
                <option value={6}>6.0 σ (99.73%)</option>
                <option value={5.15}>5.15 σ (99%)</option>
              </select>
            </div>

            <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white cursor-pointer">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:font-mono nist:text-slate-800 whitespace-nowrap">
                Pool α &gt; 0.25
              </span>
              <input
                type="checkbox"
                checked={config.poolInteraction}
                onChange={(e) =>
                  onChangeConfig({ ...config, poolInteraction: e.target.checked })
                }
                className="rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
              />
            </label>
          </>
        ) : (
          <>
            <MsaDropZone
              label="Rating"
              hint="Pass/Fail col..."
              value={config.ratingCol}
              columns={columnNames}
              isDragActive={Boolean(draggingVariable)}
              onAssign={(col) => onChangeConfig({ ...config, ratingCol: col })}
            />
            <MsaDropZone
              label="Reference"
              hint="Known standard..."
              value={config.referenceCol}
              columns={columnNames}
              isDragActive={Boolean(draggingVariable)}
              onAssign={(col) => onChangeConfig({ ...config, referenceCol: col })}
            />
          </>
        )}
      </div>

      {/* Main Content + Live R Drawer */}
      <div className="flex flex-1 min-h-0 flex-col xl:flex-row overflow-hidden">
        <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-4">
          {config.mode === 'gage_rr' && gageResult && !gageResult.valid && (
            <div className="flex h-72 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
              <Gauge className="h-9 w-9 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 nist:text-[#003366]">
                Configure Gage R&amp;R Study Variables
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700">
                {gageResult.error}
              </p>
            </div>
          )}

          {config.mode === 'gage_rr' && gageResult?.valid && (
            <>
              {/* Continuous Engineering Qualification Ledger + AIAG Threshold Ruler (replaces square KPI tiles) */}
              <section className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080] win95:bg-[#DFDFDF]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#000080] win95:text-white">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366] win95:text-white">
                    <span>AIAG / SixSigma Gage R&amp;R Qualification Summary</span>
                    <span className="font-normal text-slate-400 win95:text-slate-200" aria-hidden="true">·</span>
                    <span className="font-mono font-normal text-slate-600 dark:text-slate-300 win95:text-slate-100 tabular-nums">
                      {gageResult.nParts} parts × {gageResult.nOperators} operators · {gageResult.replicatesAvg.toFixed(1)} reps (n = {gageResult.nObs})
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 font-semibold">
                    {gageResult.status === 'Acceptable' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 win95:text-[#90EE90]" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 win95:text-yellow-300" />
                    )}
                    <span
                      className={
                        gageResult.status === 'Acceptable'
                          ? 'text-emerald-700 dark:text-emerald-400 nist:text-[#006633] win95:text-[#90EE90]'
                          : gageResult.status === 'Marginal'
                          ? 'text-amber-700 dark:text-amber-400 win95:text-yellow-300'
                          : 'text-red-700 dark:text-red-400 nist:text-[#990000] win95:text-red-300'
                      }
                    >
                      {gageResult.status} Measurement System
                    </span>
                  </div>
                </div>

                {/* Tabular Strip */}
                <div className="grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800 nist:divide-slate-400 win95:divide-[#808080] win95:bg-white">
                  <div className="px-4 py-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono">
                      Total GRR (%StudyVar)
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                        gageResult.status === 'Acceptable'
                          ? 'text-emerald-700 dark:text-emerald-400 nist:text-[#006633]'
                          : gageResult.status === 'Marginal'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400 nist:text-[#990000]'
                      }`}
                    >
                      {gageResult.grrPctStudyVar.toFixed(2)}%
                    </div>
                  </div>

                  <div className="px-4 py-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono">
                      %Tolerance (P/T Ratio)
                    </div>
                    <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {gageResult.grrPctTolerance !== null
                        ? `${gageResult.grrPctTolerance.toFixed(2)}%`
                        : '—'}
                    </div>
                  </div>

                  <div className="px-4 py-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono">
                      %Contribution (Var)
                    </div>
                    <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {gageResult.grrPctContribution.toFixed(2)}%
                    </div>
                  </div>

                  <div className="px-4 py-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono">
                      Distinct Categories (ndc)
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                        gageResult.ndc >= 5
                          ? 'text-emerald-700 dark:text-emerald-400 nist:text-[#006633]'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {gageResult.ndc} <span className="text-xs font-normal text-slate-500">(target ≥ 5)</span>
                    </div>
                  </div>

                  <div className="px-4 py-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono">
                      Tolerance / Interaction
                    </div>
                    <div className="mt-1 font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {gageResult.tolerance !== null
                        ? `Tol = ${gageResult.tolerance.toFixed(4)}`
                        : 'No spec limits'}
                      {gageResult.interactionPooled ? ' · Pooled' : ' · Full model'}
                    </div>
                  </div>
                </div>

                {/* Horizontal AIAG Qualification Scale Bar */}
                <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/40 nist:border-slate-400 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#DFDFDF]">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                    <span>0% · Acceptable (&lt;10%)</span>
                    <span>10% – 30% Marginal</span>
                    <span>&gt;30% Unacceptable (100% scale)</span>
                  </div>
                  <div className="relative h-2.5 w-full overflow-hidden border border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800 win95:border-[#808080]">
                    <div className="absolute inset-y-0 left-0 w-[10%] bg-emerald-500/35" />
                    <div className="absolute inset-y-0 left-[10%] w-[20%] bg-amber-500/30" />
                    <div className="absolute inset-y-0 left-[30%] right-0 bg-red-500/20" />
                    <div
                      title={`%StudyVar: ${gageResult.grrPctStudyVar.toFixed(2)}%`}
                      style={{
                        left: `${Math.min(99, Math.max(0.5, gageResult.grrPctStudyVar))}%`,
                      }}
                      className="absolute inset-y-0 w-1 -translate-x-1/2 bg-slate-900 dark:bg-white nist:bg-[#003366] win95:bg-[#000080]"
                    />
                    {gageResult.grrPctTolerance !== null && (
                      <div
                        title={`%Tolerance: ${gageResult.grrPctTolerance.toFixed(2)}%`}
                        style={{
                          left: `${Math.min(99, Math.max(0.5, gageResult.grrPctTolerance))}%`,
                        }}
                        className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-blue-700 dark:bg-blue-400"
                      />
                    )}
                  </div>
                </div>
              </section>

              {/* 2x2 Diagnostic Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div ref={compRef} className="h-[280px] w-full" />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div ref={interRef} className="h-[280px] w-full" />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div ref={xbarRef} className="h-[280px] w-full" />
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div ref={rRef} className="h-[280px] w-full" />
                </div>
              </div>

              {/* Variance Components & ANOVA Tables */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100 nist:border-slate-400 nist:bg-[#F7F6F2] nist:font-mono nist:text-[#003366]">
                    Gage R&amp;R Variance Components
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs tabular-nums">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 nist:bg-[#E5E2DA]">
                        <tr>
                          <th className="px-3 py-1.5 text-left">Source</th>
                          <th className="px-2.5 py-1.5 text-right">VarComp</th>
                          <th className="px-2.5 py-1.5 text-right">%Contrib</th>
                          <th className="px-2.5 py-1.5 text-right">StdDev</th>
                          <th className="px-2.5 py-1.5 text-right">%StudyVar</th>
                          <th className="px-2.5 py-1.5 text-right">%Tol</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                        {gageResult.varCompRows.map((r) => (
                          <tr
                            key={r.source}
                            className={
                              r.source.startsWith('Total')
                                ? 'bg-slate-50/70 font-semibold dark:bg-slate-950/40'
                                : ''
                            }
                          >
                            <td className="px-3 py-1.5 whitespace-pre text-slate-800 dark:text-slate-200">
                              {r.source}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {r.varComp.toExponential(3)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                              {r.pctContribution.toFixed(2)}%
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {r.stdDev.toFixed(4)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {r.pctStudyVar.toFixed(2)}%
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {r.pctTolerance !== null
                                ? `${r.pctTolerance.toFixed(2)}%`
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100 nist:border-slate-400 nist:bg-[#F7F6F2] nist:font-mono nist:text-[#003366]">
                    Two-Way ANOVA Table ({config.studyType === 'nested' ? 'Nested' : 'Crossed'})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs tabular-nums">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 nist:bg-[#E5E2DA]">
                        <tr>
                          <th className="px-3 py-1.5 text-left">Source</th>
                          <th className="px-2.5 py-1.5 text-right">DF</th>
                          <th className="px-2.5 py-1.5 text-right">SS</th>
                          <th className="px-2.5 py-1.5 text-right">MS</th>
                          <th className="px-2.5 py-1.5 text-right">F</th>
                          <th className="px-2.5 py-1.5 text-right">P-val</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                        {gageResult.anovaRows.map((r) => (
                          <tr key={r.source}>
                            <td className="px-3 py-1.5 font-medium text-slate-800 dark:text-slate-200">
                              {r.source}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {r.df}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {r.ss.toFixed(5)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {r.ms.toFixed(5)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                              {r.fValue !== null ? r.fValue.toFixed(2) : '—'}
                            </td>
                            <td
                              className={`px-2.5 py-1.5 text-right font-mono ${
                                r.pValue !== null && r.pValue < 0.05
                                  ? 'font-semibold text-blue-700 dark:text-blue-400 nist:text-[#003366]'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {r.pValue !== null ? r.pValue.toFixed(4) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          {config.mode === 'attribute' && attrResult && !attrResult.valid && (
            <div className="flex h-72 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
              <Gauge className="h-9 w-9 text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 nist:text-[#003366]">
                Configure Attribute Agreement Columns
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700">
                {attrResult.error}
              </p>
            </div>
          )}

          {config.mode === 'attribute' && attrResult?.valid && (
            <>
              <section className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 win95:rounded-none win95:border-[#808080] win95:bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#000080] win95:text-white">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366] win95:text-white">
                    Attribute Agreement &amp; Kappa Summary · {attrResult.nParts} parts × {attrResult.nAppraisers} appraisers
                  </span>
                  <span className="font-mono text-slate-600 dark:text-slate-300 win95:text-slate-100">
                    AIAG Target κ ≥ 0.75
                  </span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800 nist:divide-slate-400 win95:divide-[#808080]">
                  <div className="px-4 py-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono">
                      Between-Appraisers Agree
                    </div>
                    <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {attrResult.betweenAppraisersPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="px-4 py-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono">
                      Between-Appraisers Fleiss κ
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                        attrResult.betweenFleissKappa >= 0.75
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {attrResult.betweenFleissKappa.toFixed(3)}
                    </div>
                  </div>
                  <div className="px-4 py-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono">
                      All Agree vs Standard
                    </div>
                    <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {attrResult.allVsStandardPct !== null
                        ? `${attrResult.allVsStandardPct.toFixed(1)}%`
                        : '—'}
                    </div>
                  </div>
                  <div className="px-4 py-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 nist:font-mono">
                      Pooled vs Standard κ
                    </div>
                    <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {attrResult.allVsStandardKappa !== null
                        ? attrResult.allVsStandardKappa.toFixed(3)
                        : '—'}
                    </div>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div ref={attrChartRef} className="h-[300px] w-full" />
                </div>

                <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
                  <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100 nist:border-slate-400 nist:bg-[#F7F6F2] nist:font-mono nist:text-[#003366]">
                    Appraiser Repeatability &amp; Accuracy Breakdown
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs tabular-nums">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-mono text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 nist:bg-[#E5E2DA]">
                        <tr>
                          <th className="px-3 py-1.5 text-left">Appraiser</th>
                          <th className="px-2.5 py-1.5 text-right">Within %</th>
                          <th className="px-2.5 py-1.5 text-right">Within κ</th>
                          <th className="px-2.5 py-1.5 text-right">vs Std %</th>
                          <th className="px-2.5 py-1.5 text-right">95% CI</th>
                          <th className="px-2.5 py-1.5 text-right">vs Std κ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
                        {attrResult.appraisers.map((a) => (
                          <tr key={a.appraiser}>
                            <td className="px-3 py-1.5 font-medium text-slate-800 dark:text-slate-200">
                              {a.appraiser}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-800 dark:text-slate-200">
                              {a.withinAgreePct.toFixed(1)}%
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {a.withinKappa.toFixed(3)}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {a.vsStandardPct !== null
                                ? `${a.vsStandardPct.toFixed(1)}%`
                                : '—'}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono text-slate-600 dark:text-slate-400">
                              {a.vsStandardCiLow !== null && a.vsStandardCiHigh !== null
                                ? `[${a.vsStandardCiLow.toFixed(1)}%, ${a.vsStandardCiHigh.toFixed(1)}%]`
                                : '—'}
                            </td>
                            <td className="px-2.5 py-1.5 text-right font-mono font-semibold text-blue-700 dark:text-blue-400 nist:text-[#003366]">
                              {a.vsStandardKappa !== null
                                ? a.vsStandardKappa.toFixed(3)
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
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
                  Live {config.mode === 'gage_rr' ? 'SixSigma::ss.rr' : 'irr Kappa'} Script
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700">
                  Reproducible R workflow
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
