import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, Search, X } from 'lucide-react';
import { ConfidenceLevel, Dataset, UiTheme } from '../types/eda';
import { computeDescriptiveStats, DescriptiveStats } from '../utils/summaryStats';
import { ThemeSwitcher } from './ThemeSwitcher';

interface DataTableBrushingProps {
  dataset: Dataset;
  selectedIndices: Set<number>;
  onSelectIndices: (next: Set<number>) => void;
  uiTheme: UiTheme;
  onChangeTheme: (t: UiTheme) => void;
  onOpenNistHandbook?: () => void;
}

interface ColumnSummaryRow {
  name: string;
  stats: DescriptiveStats;
}

export const DataTableBrushing: React.FC<DataTableBrushingProps> = ({
  dataset,
  selectedIndices,
  onSelectIndices,
  uiTheme,
  onChangeTheme,
  onOpenNistHandbook,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'summary'>('grid');
  const [confLevel, setConfLevel] = useState<ConfidenceLevel>(0.95);
  const [search, setSearch] = useState('');
  const [brushedOnly, setBrushedOnly] = useState(false);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [copiedSummary, setCopiedSummary] = useState(false);

  const indexedRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    let list = dataset.rows.map((row, idx) => ({ row, idx }));

    if (brushedOnly && selectedIndices.size > 0) {
      list = list.filter(({ idx }) => selectedIndices.has(idx));
    }

    if (query) {
      list = list.filter(({ row }) =>
        Object.values(row).some(
          (val) => val !== null && String(val).toLowerCase().includes(query)
        )
      );
    }

    if (sortCol) {
      list.sort((a, b) => {
        const av = a.row[sortCol];
        const bv = b.row[sortCol];
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        if (typeof av === 'number' && typeof bv === 'number') {
          return sortDir === 'asc' ? av - bv : bv - av;
        }
        return sortDir === 'asc'
          ? String(av).localeCompare(String(bv))
          : String(bv).localeCompare(String(av));
      });
    }

    return list;
  }, [dataset.rows, search, brushedOnly, selectedIndices, sortCol, sortDir]);

  const summaryRows = useMemo<ColumnSummaryRow[]>(() => {
    const activeRows =
      brushedOnly && selectedIndices.size > 0
        ? dataset.rows.filter((_, idx) => selectedIndices.has(idx))
        : dataset.rows;

    const query = search.trim().toLowerCase();

    return dataset.columns
      .filter((col) => col.modelingType === 'continuous')
      .filter((col) => !query || col.name.toLowerCase().includes(query))
      .map((col) => {
        const vals: number[] = [];
        let missing = 0;
        for (const row of activeRows) {
          const raw = row[col.name];
          const n =
            raw !== null && raw !== undefined && raw !== '' ? Number(raw) : NaN;
          if (Number.isFinite(n)) {
            vals.push(n);
          } else {
            missing++;
          }
        }
        const stats = computeDescriptiveStats(vals, confLevel, missing);
        return stats ? { name: col.name, stats } : null;
      })
      .filter((item): item is ColumnSummaryRow => item !== null);
  }, [dataset.columns, dataset.rows, brushedOnly, selectedIndices, confLevel, search]);

  const ciPct = Math.round(confLevel * 100);

  const toggleSort = (colName: string) => {
    if (sortCol === colName) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(colName);
      setSortDir('asc');
    }
  };

  const toggleRowSelection = (idx: number) => {
    const next = new Set(selectedIndices);
    if (next.has(idx)) {
      next.delete(idx);
    } else {
      next.add(idx);
    }
    onSelectIndices(next);
  };

  const handleCopySummaryCsv = async () => {
    const header = [
      'Column',
      'N',
      'Missing',
      'Mean',
      'SD',
      'SE',
      `CI${ciPct}_Lower`,
      `CI${ciPct}_Upper`,
      'Min',
      'Q25',
      'Median',
      'Q75',
      'IQR',
      'Max',
      'CV_Pct',
    ].join(',');
    const lines = summaryRows.map(({ name, stats }) =>
      [
        name,
        stats.n,
        stats.missing,
        stats.mean.toFixed(4),
        stats.sd.toFixed(4),
        stats.se.toFixed(4),
        stats.ciLower.toFixed(4),
        stats.ciUpper.toFixed(4),
        stats.min.toFixed(4),
        stats.q25.toFixed(4),
        stats.median.toFixed(4),
        stats.q75.toFixed(4),
        stats.iqr.toFixed(4),
        stats.max.toFixed(4),
        stats.cvPct !== null ? stats.cvPct.toFixed(2) : '',
      ].join(',')
    );
    try {
      await navigator.clipboard.writeText([header, ...lines].join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="flex flex-1 min-w-0 flex-col bg-slate-50 dark:bg-slate-950 nist:bg-[#EFECE6] win95:bg-[#C0C0C0]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800 nist:rounded-none nist:border nist:border-slate-500 nist:bg-[#EFECE6]">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100 nist:bg-[#003366] nist:text-white nist:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white nist:text-slate-800'
              }`}
            >
              Data Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
                viewMode === 'summary'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100 nist:bg-[#003366] nist:text-white nist:shadow-none'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white nist:text-slate-800'
              }`}
            >
              Summary Stats (SE &amp; CI)
            </button>
          </div>

          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                viewMode === 'grid' ? 'Search rows...' : 'Filter columns...'
              }
              aria-label={viewMode === 'grid' ? 'Search rows' : 'Filter columns'}
              className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500 nist:bg-white"
            />
          </div>

          <span className="text-xs text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-800 tabular-nums">
            {viewMode === 'grid'
              ? `Showing ${indexedRows.length} of ${dataset.rows.length} rows`
              : `${summaryRows.length} numeric columns · ${
                  brushedOnly && selectedIndices.size > 0
                    ? `${selectedIndices.size} brushed rows`
                    : `${dataset.rows.length} rows`
                }`}
            {viewMode === 'grid' &&
              selectedIndices.size > 0 &&
              ` · ${selectedIndices.size} brushed`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'summary' && (
            <>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 nist:text-slate-900">
                <span>Conf Level</span>
                <select
                  aria-label="Confidence level for summary intervals"
                  value={confLevel}
                  onChange={(e) =>
                    setConfLevel(Number(e.target.value) as ConfidenceLevel)
                  }
                  className="rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
                >
                  <option value={0.9}>90% CI</option>
                  <option value={0.95}>95% CI</option>
                  <option value={0.99}>99% CI</option>
                </select>
              </label>

              <button
                type="button"
                onClick={handleCopySummaryCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
              >
                {copiedSummary ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied CSV
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy CSV
                  </>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            disabled={selectedIndices.size === 0}
            onClick={() => setBrushedOnly((v) => !v)}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 nist:rounded-none ${
              brushedOnly && selectedIndices.size > 0
                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-300 nist:border-[#003366] nist:bg-[#003366] nist:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:border-slate-500 nist:bg-white nist:text-slate-900'
            }`}
          >
            Brushed Rows Only
          </button>

          {selectedIndices.size > 0 && (
            <button
              type="button"
              onClick={() => {
                onSelectIndices(new Set());
                setBrushedOnly(false);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 nist:rounded-none nist:border-slate-500 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" />
              Clear Brushing
            </button>
          )}

          <ThemeSwitcher
            uiTheme={uiTheme}
            onChangeTheme={onChangeTheme}
            onOpenNistHandbook={onOpenNistHandbook}
          />
        </div>
      </div>

      {/* Column Summary Strip */}
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 overflow-x-auto dark:border-slate-800 dark:bg-slate-950 nist:border-slate-400 nist:bg-[#EFECE6] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <div className="flex items-stretch gap-3 min-w-max">
          {dataset.columns.map((col) => (
            <div
              key={col.name}
              className="w-52 rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900 nist:rounded-none nist:border-slate-500"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 nist:text-[#003366]">
                  {col.name}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                  {col.modelingType === 'continuous' ? 'Num' : 'Cat'}
                </span>
              </div>
              <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700 tabular-nums space-y-0.5">
                {col.modelingType === 'continuous' ? (
                  <>
                    <div className="flex justify-between font-mono">
                      <span>
                        μ {col.mean?.toFixed(2)} ± {col.se?.toFixed(2)}
                      </span>
                      <span>σ {col.sd?.toFixed(2)}</span>
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-400 dark:text-slate-500 nist:text-slate-600">
                      95% CI [{col.ci95Lower?.toFixed(2)}, {col.ci95Upper?.toFixed(2)}]
                    </div>
                  </>
                ) : (
                  <div className="truncate">
                    {col.uniqueCount} levels · top:{' '}
                    {col.topCategories?.[0]?.value ?? '—'}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Main Content: Either Summary Stats Table or High-Density Data Grid */}
      {viewMode === 'summary' ? (
        <div className="flex-1 overflow-auto bg-white dark:bg-slate-900">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 dark:bg-slate-950 dark:border-slate-800 nist:bg-[#E5E2DA] nist:border-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  Variable
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  N
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  Miss
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  Mean
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  SD
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  SE
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  {ciPct}% CI Lower
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  {ciPct}% CI Upper
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  Min
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  Q25
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  Median
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  Q75
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  IQR
                </th>
                <th className="px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  Max
                </th>
                <th className="px-4 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366] whitespace-nowrap">
                  CV%
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300 font-mono tabular-nums">
              {summaryRows.map(({ name, stats }) => (
                <tr
                  key={name}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/60 nist:hover:bg-[#F4F3EE]"
                >
                  <td className="px-4 py-2.5 text-left font-semibold text-slate-900 dark:text-slate-100 nist:text-[#003366] whitespace-nowrap">
                    {name}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                    {stats.n}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-500 dark:text-slate-400">
                    {stats.missing}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                    {stats.mean.toFixed(3)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                    {stats.sd.toFixed(3)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-blue-700 dark:text-blue-400 nist:text-[#003366]">
                    {stats.se.toFixed(4)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                    {stats.ciLower.toFixed(3)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700 dark:text-slate-300">
                    {stats.ciUpper.toFixed(3)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">
                    {stats.min.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">
                    {stats.q25.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-800 dark:text-slate-200">
                    {stats.median.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">
                    {stats.q75.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">
                    {stats.iqr.toFixed(2)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-400">
                    {stats.max.toFixed(2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-600 dark:text-slate-400">
                    {stats.cvPct !== null ? `${stats.cvPct.toFixed(1)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {summaryRows.length === 0 && (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No continuous numeric columns match the current filter.
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-auto bg-white dark:bg-slate-900">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 dark:bg-slate-950 dark:border-slate-800 nist:bg-[#E5E2DA] nist:border-slate-500">
              <tr>
                <th className="w-14 px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-500 border-r border-slate-100 dark:text-slate-400 dark:border-slate-800 nist:text-slate-800 nist:border-slate-400">
                  Row
                </th>
                {dataset.columns.map((col) => {
                  const isSorted = sortCol === col.name;
                  return (
                    <th
                      key={col.name}
                      onClick={() => toggleSort(col.name)}
                      className={`px-3 py-2.5 font-mono text-[11px] font-semibold text-slate-700 cursor-pointer select-none hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 nist:text-[#003366] nist:hover:bg-[#DAD6CC] transition-colors whitespace-nowrap ${
                        col.modelingType === 'continuous'
                          ? 'text-right'
                          : 'text-left'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {col.name}
                        {isSorted &&
                          (sortDir === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-blue-700 dark:text-blue-400 nist:text-[#003366]" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-blue-700 dark:text-blue-400 nist:text-[#003366]" />
                          ))}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 nist:divide-slate-300">
              {indexedRows.map(({ row, idx }) => {
                const isBrushed = selectedIndices.has(idx);
                return (
                  <tr
                    key={idx}
                    onClick={() => toggleRowSelection(idx)}
                    className={`cursor-pointer transition-colors ${
                      isBrushed
                        ? 'bg-blue-50/80 hover:bg-blue-100/70 dark:bg-blue-950/60 dark:hover:bg-blue-900/50 nist:bg-amber-100/70'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 nist:hover:bg-[#F4F3EE]'
                    }`}
                  >
                    <td className="px-3 py-2 text-right font-mono text-[11px] text-slate-400 tabular-nums border-r border-slate-100 dark:text-slate-500 dark:border-slate-800 nist:text-slate-600 nist:border-slate-300">
                      {idx + 1}
                    </td>
                    {dataset.columns.map((col) => {
                      const val = row[col.name];
                      const isNum = col.modelingType === 'continuous';
                      return (
                        <td
                          key={col.name}
                          className={`px-3 py-2 whitespace-nowrap ${
                            isNum
                              ? 'text-right font-mono tabular-nums text-slate-800 dark:text-slate-200'
                              : 'text-left text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {val === null || val === undefined ? (
                            <span className="text-slate-300 dark:text-slate-600">NA</span>
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>

          {indexedRows.length === 0 && (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching rows found. Clear filters or reset brushing selection.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
