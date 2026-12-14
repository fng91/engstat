import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Box,
  BoxSelect,
  Check,
  Code2,
  Copy,
  GitCommitHorizontal,
  Grid2x2,
  Layers,
  LineChart,
  RotateCcw,
  ScatterChart,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  ColorPalette,
  ConfidenceLevel,
  Dataset,
  DropZoneKey,
  DropZones,
  ErrorBarMode,
  GgplotTheme,
  PlotGeom,
  PlotOptions,
  SmoothMethod,
  UiTheme,
} from '../types/eda';
import { buildPlotlyFigure } from '../utils/plotlyBuilder';
import { generateLiveRCode } from '../utils/rCodeGenerator';
import { computeGroupedSummaryStats } from '../utils/summaryStats';
import { ThemeSwitcher } from './ThemeSwitcher';

interface GraphBuilderCanvasProps {
  dataset: Dataset;
  zones: DropZones;
  onAssignZone: (zone: DropZoneKey, colName: string | null) => void;
  onSwapXY: () => void;
  onResetZones: () => void;
  geom: PlotGeom;
  onChangeGeom: (g: PlotGeom) => void;
  options: PlotOptions;
  onChangeOptions: (next: PlotOptions) => void;
  selectedIndices: Set<number>;
  onSelectIndices: (indices: Set<number>) => void;
  draggingVariable: string | null;
  uiTheme: UiTheme;
  onChangeTheme: (t: UiTheme) => void;
  onOpenNistHandbook?: () => void;
}

const GEOM_BUTTONS: Array<{
  id: PlotGeom;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'auto', label: 'Auto', icon: Sparkles },
  { id: 'point', label: 'Points', icon: ScatterChart },
  { id: 'smooth', label: 'Smooth', icon: TrendingUp },
  { id: 'line', label: 'Line', icon: LineChart },
  { id: 'bar', label: 'Bar', icon: BarChart3 },
  { id: 'ci', label: 'CI Plot', icon: GitCommitHorizontal },
  { id: 'boxplot', label: 'Box', icon: BoxSelect },
  { id: 'violin', label: 'Violin', icon: Activity },
  { id: 'histogram', label: 'Hist', icon: BarChart3 },
  { id: 'density', label: 'Density', icon: Activity },
  { id: 'bin2d', label: '2D Bin', icon: Grid2x2 },
  { id: 'contour', label: 'Contour', icon: Target },
  { id: 'scatter3d', label: '3D Scatter', icon: Box },
  { id: 'surface', label: '3D Surface', icon: Layers },
];

interface DropZoneBoxProps {
  zoneKey: DropZoneKey;
  label: string;
  hint: string;
  value: string | null;
  columns: string[];
  isDragActive: boolean;
  onAssign: (colName: string | null) => void;
  orientation?: 'horizontal' | 'vertical';
}

const DropZoneBox: React.FC<DropZoneBoxProps> = ({
  zoneKey,
  label,
  hint,
  value,
  columns,
  isDragActive,
  onAssign,
  orientation = 'horizontal',
}) => {
  const [isOver, setIsOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isOver) setIsOver(true);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsOver(false);
    const colName = e.dataTransfer.getData('text/plain');
    if (colName) {
      onAssign(colName);
    }
  };

  if (orientation === 'vertical') {
    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={() => setIsOver(false)}
        onDrop={handleDrop}
        data-zone={zoneKey}
        className={`flex w-14 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed transition-colors p-1.5 nist:rounded-none ${
          isOver
            ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950/60 dark:text-blue-200 nist:border-[#003366] nist:bg-blue-50 nist:text-[#003366]'
            : value
            ? 'border-slate-300 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 nist:border-slate-500 nist:bg-white nist:text-slate-900'
            : isDragActive
            ? 'border-blue-400 bg-blue-50/40 text-blue-700 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-300 nist:border-[#003366] nist:bg-blue-50/50 nist:text-[#003366]'
            : 'border-slate-200 bg-slate-50/60 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 nist:border-slate-400 nist:bg-[#F7F6F2] nist:text-slate-700'
        }`}
      >
        {value ? (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => onAssign(null)}
              title={`Clear ${label}`}
              className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-3 w-3" />
            </button>
            <span
              className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 nist:text-[#003366] whitespace-nowrap"
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              {value}
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <span
              className="text-xs font-medium whitespace-nowrap"
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              {label} · {hint}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={() => setIsOver(false)}
      onDrop={handleDrop}
      data-zone={zoneKey}
      className={`flex items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2 transition-colors nist:rounded-none ${
        isOver
          ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950/60 dark:text-blue-200 nist:border-[#003366] nist:bg-blue-50 nist:text-[#003366]'
          : value
          ? 'border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 nist:border-slate-500 nist:bg-white nist:text-slate-900'
          : isDragActive
          ? 'border-blue-400 bg-blue-50/40 text-blue-700 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-300 nist:border-[#003366] nist:bg-blue-50/50 nist:text-[#003366]'
          : 'border-slate-200 bg-slate-50/60 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400 nist:border-slate-400 nist:bg-[#F7F6F2] nist:text-slate-700'
      }`}
    >
      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700 whitespace-nowrap shrink-0">
        {label}
      </span>

      {value ? (
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', value);
              e.dataTransfer.effectAllowed = 'copyMove';
            }}
            className="truncate font-mono text-xs font-semibold text-blue-800 dark:text-blue-300 nist:text-[#003366] cursor-grab"
          >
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
          aria-label={`Assign ${label}`}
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

export const GraphBuilderCanvas: React.FC<GraphBuilderCanvasProps> = ({
  dataset,
  zones,
  onAssignZone,
  onSwapXY,
  onResetZones,
  geom,
  onChangeGeom,
  options,
  onChangeOptions,
  selectedIndices,
  onSelectIndices,
  draggingVariable,
  uiTheme,
  onChangeTheme,
  onOpenNistHandbook,
}) => {
  const plotRef = useRef<HTMLDivElement>(null);
  const [showOptions, setShowOptions] = useState(false);
  const [showSummaryStats, setShowSummaryStats] = useState(true);
  const [showRCode, setShowRCode] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copiedStats, setCopiedStats] = useState(false);

  const columnNames = useMemo(
    () => dataset.columns.map((c) => c.name),
    [dataset.columns]
  );

  const builtFigure = useMemo(
    () => buildPlotlyFigure(dataset, zones, geom, options, selectedIndices, uiTheme),
    [dataset, zones, geom, options, selectedIndices, uiTheme]
  );

  const groupedSummary = useMemo(
    () =>
      computeGroupedSummaryStats(
        dataset,
        zones,
        selectedIndices,
        options.confLevel
      ),
    [dataset, zones, selectedIndices, options.confLevel]
  );

  const liveRCode = useMemo(
    () => generateLiveRCode(dataset, zones, geom, options),
    [dataset, zones, geom, options]
  );

  useEffect(() => {
    const el = plotRef.current;
    if (!el) return;

    Plotly.react(el, builtFigure.data, builtFigure.layout, {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ['sendDataToCloud', 'autoScale2d'],
    });

    const handleSelected = (eventData: Plotly.PlotSelectionEvent) => {
      if (!eventData || !eventData.points) return;
      const next = new Set<number>();
      eventData.points.forEach((pt) => {
        const rawIdx = (pt as unknown as { customdata?: number }).customdata;
        if (typeof rawIdx === 'number') {
          next.add(rawIdx);
        } else if (typeof pt.pointIndex === 'number') {
          next.add(pt.pointIndex);
        }
      });
      if (next.size > 0) {
        onSelectIndices(next);
      }
    };

    const handleDeselect = () => {
      onSelectIndices(new Set());
    };

    const plotlyEl = el as unknown as {
      on: (ev: string, fn: (d: Plotly.PlotSelectionEvent) => void) => void;
      removeAllListeners?: (ev: string) => void;
    };

    plotlyEl.removeAllListeners?.('plotly_selected');
    plotlyEl.removeAllListeners?.('plotly_deselect');
    plotlyEl.on('plotly_selected', handleSelected);
    plotlyEl.on('plotly_deselect', handleDeselect);

    const observer = new ResizeObserver(() => {
      Plotly.Plots.resize(el);
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
    };
  }, [builtFigure, onSelectIndices]);

  const handleSelectGeom = (nextGeom: PlotGeom) => {
    onChangeGeom(nextGeom);
    if ((nextGeom === 'scatter3d' || nextGeom === 'surface') && !zones.z) {
      const colorCol = zones.color
        ? dataset.columns.find((c) => c.name === zones.color)
        : undefined;
      if (colorCol?.modelingType === 'continuous') {
        onAssignZone('z', colorCol.name);
        return;
      }
      const fallbackZ = dataset.columns.find(
        (c) =>
          c.modelingType === 'continuous' &&
          c.name !== zones.x &&
          c.name !== zones.y
      );
      if (fallbackZ) {
        onAssignZone('z', fallbackZ.name);
      }
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(liveRCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleCopySummaryStats = async () => {
    if (!groupedSummary.targetColumn) return;
    const ciPct = Math.round(options.confLevel * 100);
    const header = [
      'Group',
      'N',
      'Mean',
      'SD',
      'SE',
      `CI${ciPct}_Lower`,
      `CI${ciPct}_Upper`,
      'Median',
      'IQR',
      'Min',
      'Max',
    ].join(',');
    const rowsToExport =
      groupedSummary.groups.length > 0
        ? groupedSummary.groups.map((g) => ({
            label: [g.xLevel, g.colorLevel, g.facetLabel]
              .filter(Boolean)
              .join(' | '),
            stats: g.stats,
          }))
        : groupedSummary.overall
        ? [{ label: 'Overall', stats: groupedSummary.overall }]
        : [];
    const lines = rowsToExport.map(({ label, stats }) =>
      [
        `"${label.replace(/"/g, '""')}"`,
        stats.n,
        stats.mean.toFixed(4),
        stats.sd.toFixed(4),
        stats.se.toFixed(4),
        stats.ciLower.toFixed(4),
        stats.ciUpper.toFixed(4),
        stats.median.toFixed(4),
        stats.iqr.toFixed(4),
        stats.min.toFixed(4),
        stats.max.toFixed(4),
      ].join(',')
    );
    try {
      await navigator.clipboard.writeText([header, ...lines].join('\n'));
      setCopiedStats(true);
      setTimeout(() => setCopiedStats(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="flex flex-1 min-w-0 flex-col bg-slate-50 dark:bg-slate-950 nist:bg-[#EFECE6] win95:bg-[#C0C0C0]">
      {/* JMP Plot Element Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <div className="flex items-center gap-1 overflow-x-auto">
          {GEOM_BUTTONS.map((btn) => {
            const Icon = btn.icon;
            const isSelected = geom === btn.id;
            const isAutoResolved =
              geom === 'auto' && btn.id === builtFigure.effectiveGeom;

            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleSelectGeom(btn.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
                  isSelected
                    ? 'bg-blue-700 text-white dark:bg-blue-600 nist:bg-[#003366] nist:text-white'
                    : isAutoResolved
                    ? 'bg-blue-50 text-blue-800 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800 nist:bg-white nist:text-[#003366] nist:border-[#003366]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white nist:text-slate-800 nist:hover:bg-slate-200/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSwapXY}
            title="Swap X and Y variables"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Swap X/Y
          </button>

          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors nist:rounded-none ${
              showOptions
                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950 dark:text-blue-200 nist:border-[#003366] nist:bg-[#003366] nist:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:border-slate-500 nist:bg-white nist:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Options
          </button>

          <button
            type="button"
            onClick={() => setShowSummaryStats((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors nist:rounded-none ${
              showSummaryStats
                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950 dark:text-blue-200 nist:border-[#003366] nist:bg-[#003366] nist:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:border-slate-500 nist:bg-white nist:text-slate-900'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Summary Stats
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
            R Script
          </button>

          <button
            type="button"
            onClick={onResetZones}
            title="Clear all drop zones"
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          <ThemeSwitcher
            uiTheme={uiTheme}
            onChangeTheme={onChangeTheme}
            onOpenNistHandbook={onOpenNistHandbook}
          />
        </div>
      </div>

      {/* Collapsible Plot Styling Bar */}
      {showOptions && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/80 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-600 dark:text-slate-300 nist:text-slate-800">
              Alpha ({options.alpha.toFixed(2)})
            </span>
            <input
              type="range"
              min="0.15"
              max="1"
              step="0.05"
              value={options.alpha}
              onChange={(e) =>
                onChangeOptions({ ...options, alpha: Number(e.target.value) })
              }
              className="accent-blue-700 nist:accent-[#003366]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-600 dark:text-slate-300 nist:text-slate-800">
              Point Size ({options.pointSize}px)
            </span>
            <input
              type="range"
              min="4"
              max="16"
              step="1"
              value={options.pointSize}
              onChange={(e) =>
                onChangeOptions({ ...options, pointSize: Number(e.target.value) })
              }
              className="accent-blue-700 nist:accent-[#003366]"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-600 dark:text-slate-300 nist:text-slate-800">
              ggplot2 Theme
            </span>
            <select
              value={options.theme}
              onChange={(e) =>
                onChangeOptions({
                  ...options,
                  theme: e.target.value as GgplotTheme,
                })
              }
              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              <option value="theme_minimal">theme_minimal()</option>
              <option value="theme_bw">theme_bw()</option>
              <option value="theme_classic">theme_classic()</option>
              <option value="theme_light">theme_light()</option>
              <option value="theme_dark">theme_dark()</option>
              <option value="theme_nist">NIST Engineering</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-600 dark:text-slate-300 nist:text-slate-800">
              Palette
            </span>
            <select
              value={options.palette}
              onChange={(e) =>
                onChangeOptions({
                  ...options,
                  palette: e.target.value as ColorPalette,
                })
              }
              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              <option value="Okabe-Ito">Okabe-Ito</option>
              <option value="Tableau10">Tableau 10</option>
              <option value="Set1">Brewer Set1</option>
              <option value="Dark2">Brewer Dark2</option>
              <option value="Viridis">Viridis</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-600 dark:text-slate-300 nist:text-slate-800">
              Smoother
            </span>
            <select
              value={options.smoothMethod}
              onChange={(e) =>
                onChangeOptions({
                  ...options,
                  smoothMethod: e.target.value as SmoothMethod,
                })
              }
              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              <option value="loess">LOESS</option>
              <option value="lm">Linear (lm)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-600 dark:text-slate-300 nist:text-slate-800">
              Error Bars
            </span>
            <select
              aria-label="Error bar interval mode"
              value={options.errorBarMode}
              onChange={(e) =>
                onChangeOptions({
                  ...options,
                  errorBarMode: e.target.value as ErrorBarMode,
                })
              }
              className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              <option value="ci">Confidence Interval</option>
              <option value="se">Mean ± 1 SE</option>
              <option value="sd">Mean ± 1 SD</option>
              <option value="none">None</option>
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-600 dark:text-slate-300 nist:text-slate-800">
              Conf Level
            </span>
            <select
              aria-label="Confidence interval level"
              value={options.confLevel}
              onChange={(e) =>
                onChangeOptions({
                  ...options,
                  confLevel: Number(e.target.value) as ConfidenceLevel,
                })
              }
              className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
            >
              <option value={0.9}>90%</option>
              <option value={0.95}>95%</option>
              <option value={0.99}>99%</option>
            </select>
          </label>

          <div className="flex flex-col justify-end gap-1.5">
            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 nist:text-slate-900 cursor-pointer">
              <input
                type="checkbox"
                checked={options.showCI}
                onChange={(e) =>
                  onChangeOptions({ ...options, showCI: e.target.checked })
                }
                className="rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
              />
              <span>{Math.round(options.confLevel * 100)}% CI Band</span>
            </label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 nist:text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.logX}
                  onChange={(e) =>
                    onChangeOptions({ ...options, logX: e.target.checked })
                  }
                  className="rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
                />
                <span>Log X</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 nist:text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.logY}
                  onChange={(e) =>
                    onChangeOptions({ ...options, logY: e.target.checked })
                  }
                  className="rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
                />
                <span>Log Y</span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Main Split: JMP Drop Zone Canvas + Live R Script */}
      <div className="flex flex-1 min-h-0 flex-col xl:flex-row overflow-hidden">
        {/* JMP Graph Builder Matrix */}
        <div className="flex flex-1 min-w-0 flex-col p-4 gap-2.5 overflow-y-auto">
          {/* Top Row: Group X Drop Zone */}
          <div className="flex items-center gap-2.5 pl-16 pr-0 xl:pr-52">
            <div className="flex-1">
              <DropZoneBox
                zoneKey="facetX"
                label="Group X"
                hint="Drop facet columns..."
                value={zones.facetX}
                columns={columnNames}
                isDragActive={Boolean(draggingVariable)}
                onAssign={(col) => onAssignZone('facetX', col)}
              />
            </div>
          </div>

          {/* Middle Row: Y Zone + Plotly Viewport + Aesthetic Zones */}
          <div className="flex flex-1 min-h-[420px] gap-2.5">
            <DropZoneBox
              zoneKey="y"
              label="Y"
              hint="Drop Y variable"
              value={zones.y}
              columns={columnNames}
              isDragActive={Boolean(draggingVariable)}
              onAssign={(col) => onAssignZone('y', col)}
              orientation="vertical"
            />

            {/* Plotly Interactive Viewport */}
            <div className="relative flex-1 min-w-0 rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 nist:border-slate-400 nist:bg-[#F7F6F2] nist:font-mono nist:text-slate-800">
                <span className="tabular-nums">{builtFigure.summaryNote}</span>
                <div className="flex items-center gap-3">
                  {selectedIndices.size > 0 && (
                    <span className="flex items-center gap-2 text-blue-700 dark:text-blue-400 nist:text-[#003366] font-medium tabular-nums">
                      {selectedIndices.size} brushed
                      <button
                        type="button"
                        onClick={() => onSelectIndices(new Set())}
                        className="underline hover:text-blue-900 dark:hover:text-blue-200"
                      >
                        Clear
                      </button>
                    </span>
                  )}
                  <span className="hidden sm:inline text-slate-400 dark:text-slate-500 nist:text-slate-600">
                    {builtFigure.effectiveGeom === 'scatter3d' ||
                    builtFigure.effectiveGeom === 'surface'
                      ? 'Drag to orbit · Scroll to zoom 3D'
                      : 'Lasso or box-select points to brush table'}
                  </span>
                </div>
              </div>

              <div className="relative flex-1 min-h-[360px]">
                {!zones.x && !zones.y ? (
                  <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                    <ScatterChart className="h-9 w-9 text-slate-300 dark:text-slate-600 nist:text-slate-400 mb-3" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 nist:text-[#003366]">
                      Drag variables from the left panel into X or Y
                    </p>
                    <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700">
                      Assigning columns automatically selects the best ggplot2
                      geometry and renders an interactive Plotly chart.
                    </p>
                  </div>
                ) : (
                  <div ref={plotRef} className="h-full w-full" />
                )}
              </div>
            </div>

            {/* Right Drop Zones: Z Axis, Color, Size, Shape, Group Y */}
            <div className="hidden sm:flex w-48 shrink-0 flex-col gap-2">
              <DropZoneBox
                zoneKey="z"
                label="Z Axis"
                hint="Drop 3D / Contour Z..."
                value={zones.z}
                columns={columnNames}
                isDragActive={Boolean(draggingVariable)}
                onAssign={(col) => onAssignZone('z', col)}
              />
              <DropZoneBox
                zoneKey="color"
                label="Color"
                hint="Drop color..."
                value={zones.color}
                columns={columnNames}
                isDragActive={Boolean(draggingVariable)}
                onAssign={(col) => onAssignZone('color', col)}
              />
              <DropZoneBox
                zoneKey="size"
                label="Size"
                hint="Drop size..."
                value={zones.size}
                columns={columnNames}
                isDragActive={Boolean(draggingVariable)}
                onAssign={(col) => onAssignZone('size', col)}
              />
              <DropZoneBox
                zoneKey="shape"
                label="Shape"
                hint="Drop shape..."
                value={zones.shape}
                columns={columnNames}
                isDragActive={Boolean(draggingVariable)}
                onAssign={(col) => onAssignZone('shape', col)}
              />
              <DropZoneBox
                zoneKey="facetY"
                label="Group Y"
                hint="Drop facet rows..."
                value={zones.facetY}
                columns={columnNames}
                isDragActive={Boolean(draggingVariable)}
                onAssign={(col) => onAssignZone('facetY', col)}
              />

              <div className="mt-auto rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-2 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500 nist:bg-[#F7F6F2]">
                <div className="font-semibold text-slate-700 dark:text-slate-200 nist:font-mono nist:text-[#003366]">
                  Quick Views
                </div>
                <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300 nist:text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.overlayPointsOnBox}
                    onChange={(e) =>
                      onChangeOptions({
                        ...options,
                        overlayPointsOnBox: e.target.checked,
                      })
                    }
                    className="rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
                  />
                  <span>
                    {builtFigure.effectiveGeom === 'contour' ||
                    builtFigure.effectiveGeom === 'surface' ||
                    builtFigure.effectiveGeom === 'ci'
                      ? 'Overlay data points'
                      : 'Overlay jitter points'}
                  </span>
                </label>
                <input
                  type="text"
                  value={options.customTitle}
                  onChange={(e) =>
                    onChangeOptions({ ...options, customTitle: e.target.value })
                  }
                  placeholder="Custom plot title..."
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                />
              </div>
            </div>
          </div>

          {/* Bottom Row: X Drop Zone */}
          <div className="flex items-center gap-2.5 pl-16 pr-0 sm:pr-52">
            <div className="flex-1">
              <DropZoneBox
                zoneKey="x"
                label="X Axis"
                hint="Drop X variable..."
                value={zones.x}
                columns={columnNames}
                isDragActive={Boolean(draggingVariable)}
                onAssign={(col) => onAssignZone('x', col)}
              />
            </div>
          </div>

          {/* Grouped Summary Statistics (SE & Student's t Confidence Intervals) */}
          {showSummaryStats && groupedSummary.targetColumn && (
            <div className="rounded-lg border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#F7F6F2]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                    Summary Statistics: {groupedSummary.targetColumn}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                    · by {groupedSummary.groupByLabel}
                    {groupedSummary.isBrushedSubset &&
                      ` · Brushed (${selectedIndices.size} rows)`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 nist:text-slate-800">
                    <span>Bars</span>
                    <select
                      aria-label="Plot error bar mode"
                      value={options.errorBarMode}
                      onChange={(e) =>
                        onChangeOptions({
                          ...options,
                          errorBarMode: e.target.value as ErrorBarMode,
                        })
                      }
                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                    >
                      <option value="ci">CI</option>
                      <option value="se">± 1 SE</option>
                      <option value="sd">± 1 SD</option>
                      <option value="none">None</option>
                    </select>
                  </label>

                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 nist:text-slate-800">
                    <span>CI</span>
                    <select
                      aria-label="Summary confidence level"
                      value={options.confLevel}
                      onChange={(e) =>
                        onChangeOptions({
                          ...options,
                          confLevel: Number(e.target.value) as ConfidenceLevel,
                        })
                      }
                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                    >
                      <option value={0.9}>90%</option>
                      <option value={0.95}>95%</option>
                      <option value={0.99}>99%</option>
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={handleCopySummaryStats}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:rounded-none nist:border-slate-500"
                  >
                    {copiedStats ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy CSV
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="max-h-44 overflow-auto">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 dark:bg-slate-950 dark:border-slate-800 nist:bg-[#E5E2DA] nist:border-slate-500">
                    <tr>
                      <th className="px-3 py-1.5 text-left font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:text-[#003366]">
                        Group
                      </th>
                      <th className="px-2.5 py-1.5 text-right font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:text-[#003366]">
                        N
                      </th>
                      <th className="px-2.5 py-1.5 text-right font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:text-[#003366]">
                        Mean
                      </th>
                      <th className="px-2.5 py-1.5 text-right font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:text-[#003366]">
                        SD
                      </th>
                      <th className="px-2.5 py-1.5 text-right font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:text-[#003366]">
                        SE
                      </th>
                      <th className="px-2.5 py-1.5 text-right font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:text-[#003366]">
                        {Math.round(options.confLevel * 100)}% CI
                      </th>
                      <th className="px-2.5 py-1.5 text-right font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:text-[#003366]">
                        Median
                      </th>
                      <th className="px-2.5 py-1.5 text-right font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:text-[#003366]">
                        IQR
                      </th>
                      <th className="px-3 py-1.5 text-right font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 nist:text-[#003366]">
                        Min – Max
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums dark:divide-slate-800 nist:divide-slate-300">
                    {(groupedSummary.groups.length > 0
                      ? groupedSummary.groups.map((g) => ({
                          key: g.groupKey,
                          label: [
                            g.xLevel !== 'All' ? g.xLevel : null,
                            g.colorLevel,
                            g.facetLabel,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'All',
                          stats: g.stats,
                          isOverall: false,
                        }))
                      : groupedSummary.overall
                      ? [
                          {
                            key: 'overall-only',
                            label: 'Overall',
                            stats: groupedSummary.overall,
                            isOverall: true,
                          },
                        ]
                      : []
                    )
                      .concat(
                        groupedSummary.groups.length > 1 && groupedSummary.overall
                          ? [
                              {
                                key: 'overall-footer',
                                label: 'Overall',
                                stats: groupedSummary.overall,
                                isOverall: true,
                              },
                            ]
                          : []
                      )
                      .map((row) => (
                        <tr
                          key={row.key}
                          className={
                            row.isOverall
                              ? 'bg-slate-50/80 font-semibold dark:bg-slate-950/60 nist:bg-[#EFECE6]'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 nist:hover:bg-[#F4F3EE]'
                          }
                        >
                          <td className="px-3 py-1.5 text-left text-slate-800 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                            {row.label}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-slate-700 dark:text-slate-300">
                            {row.stats.n}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                            {row.stats.mean.toFixed(3)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-slate-700 dark:text-slate-300">
                            {row.stats.sd.toFixed(3)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-blue-700 dark:text-blue-400 nist:text-[#003366]">
                            {row.stats.se.toFixed(4)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            [{row.stats.ciLower.toFixed(2)}, {row.stats.ciUpper.toFixed(2)}]
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-slate-700 dark:text-slate-300">
                            {row.stats.median.toFixed(2)}
                          </td>
                          <td className="px-2.5 py-1.5 text-right text-slate-600 dark:text-slate-400">
                            {row.stats.iqr.toFixed(2)}
                          </td>
                          <td className="px-3 py-1.5 text-right text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {row.stats.min.toFixed(1)} – {row.stats.max.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Live ggplot2 + plotly R Code Panel */}
        {showRCode && (
          <div className="flex w-full xl:w-[360px] shrink-0 flex-col border-t xl:border-t-0 xl:border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2]">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800 nist:border-slate-500">
              <div>
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
                  Live ggplot2 + plotly Script
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700">
                  Updates as you drag variables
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

            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50 nist:border-slate-400 nist:bg-[#EFECE6]">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 nist:text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={options.wrapWithPlotly}
                  onChange={(e) =>
                    onChangeOptions({
                      ...options,
                      wrapWithPlotly: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
                />
                <span>Wrap with plotly::ggplotly()</span>
              </label>
              <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 nist:text-slate-700">
                R 4.x
              </span>
            </div>

            <div className="flex-1 overflow-auto bg-slate-950 p-4 nist:bg-[#1E242B]">
              <pre className="font-mono text-xs leading-relaxed text-slate-100 whitespace-pre-wrap">
                <code>{liveRCode}</code>
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
