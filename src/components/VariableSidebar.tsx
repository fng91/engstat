import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  GripVertical,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import {
  ColumnSummary,
  Dataset,
  DropZoneKey,
  DropZones,
  ModelingType,
} from '../types/eda';

interface VariableSidebarProps {
  datasets: Dataset[];
  activeDataset: Dataset;
  onSelectDataset: (id: string) => void;
  onUploadCsv: (file: File) => void;
  uploadError: string | null;
  zones: DropZones;
  onAssignZone: (zone: DropZoneKey, colName: string) => void;
  onToggleModelingType: (colName: string) => void;
  onDragStartVariable: (colName: string) => void;
  onDragEndVariable: () => void;
}

const ZONE_OPTIONS: Array<{ key: DropZoneKey; label: string }> = [
  { key: 'x', label: 'X Axis' },
  { key: 'y', label: 'Y Axis' },
  { key: 'z', label: 'Z Axis (3D / Contour)' },
  { key: 'color', label: 'Color' },
  { key: 'size', label: 'Size' },
  { key: 'shape', label: 'Shape' },
  { key: 'facetX', label: 'Group X' },
  { key: 'facetY', label: 'Group Y' },
];

function ModelingTypeGlyph({
  type,
  onClick,
}: {
  type: ModelingType;
  onClick: (e: React.MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={
        type === 'continuous'
          ? 'Continuous numeric (click to switch to Categorical)'
          : 'Categorical factor (click to switch to Continuous)'
      }
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/80 nist:rounded-none nist:hover:bg-[#E5E2DA] focus-visible:outline-2 focus-visible:outline-blue-600 transition-colors"
    >
      {type === 'continuous' ? (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400 nist:text-[#003366]" fill="currentColor" aria-hidden="true">
          <path d="M2 13L13 3v10H2z" opacity="0.22" />
          <path d="M1.5 13.5a.5.5 0 0 1-.34-.87l11.5-10.5a.5.5 0 0 1 .84.37v10.5a.5.5 0 0 1-.5.5h-11.5zm1.78-1h9.22V4.06L3.28 12.5z" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-rose-700 dark:text-rose-400 nist:text-[#990000]" fill="currentColor" aria-hidden="true">
          <rect x="2" y="8" width="3" height="6" rx="0.5" />
          <rect x="6.5" y="4" width="3" height="10" rx="0.5" />
          <rect x="11" y="6" width="3" height="8" rx="0.5" />
        </svg>
      )}
    </button>
  );
}

export const VariableSidebar: React.FC<VariableSidebarProps> = ({
  datasets,
  activeDataset,
  onSelectDataset,
  onUploadCsv,
  uploadError,
  zones,
  onAssignZone,
  onToggleModelingType,
  onDragStartVariable,
  onDragEndVariable,
}) => {
  const [search, setSearch] = useState('');
  const [inspectedColName, setInspectedColName] = useState<string | null>(
    activeDataset.columns[0]?.name ?? null
  );
  const [openMenuFor, setOpenMenuFor] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredColumns = activeDataset.columns.filter((c) =>
    c.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const inspectedCol: ColumnSummary | undefined =
    activeDataset.columns.find((c) => c.name === inspectedColName) ??
    activeDataset.columns[0];

  const getAssignedZoneLabels = (colName: string): string[] => {
    const labels: string[] = [];
    if (zones.x === colName) labels.push('X');
    if (zones.y === colName) labels.push('Y');
    if (zones.z === colName) labels.push('Z');
    if (zones.color === colName) labels.push('Color');
    if (zones.size === colName) labels.push('Size');
    if (zones.shape === colName) labels.push('Shape');
    if (zones.facetX === colName) labels.push('Grp X');
    if (zones.facetY === colName) labels.push('Grp Y');
    return labels;
  };

  return (
    <aside className="flex w-full lg:w-[272px] shrink-0 flex-col border-b lg:border-b-0 lg:border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
      {/* Dataset Switcher & CSV Upload */}
      <div className="border-b border-slate-200 dark:border-slate-800 nist:border-slate-400 win95:border-[#808080] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="dataset-select"
            className="text-xs font-semibold text-slate-700 dark:text-slate-200 nist:font-mono nist:text-[#003366]"
          >
            Active Dataset
          </label>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900 nist:hover:bg-[#E5E2DA] transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadCsv(file);
              e.target.value = '';
            }}
          />
        </div>

        <div className="relative">
          <select
            id="dataset-select"
            value={activeDataset.id}
            onChange={(e) => onSelectDataset(e.target.value)}
            className="w-full appearance-none rounded-md border border-slate-200 bg-white py-2 pl-3 pr-8 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500 nist:bg-white nist:font-mono nist:text-slate-900"
          >
            {datasets.map((ds) => (
              <option key={ds.id} value={ds.id}>
                {ds.name} ({ds.rows.length} rows)
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700 tabular-nums">
          {activeDataset.rows.length} rows · {activeDataset.columns.length} columns ·{' '}
          {activeDataset.sourceLabel}
        </p>

        {uploadError && (
          <p className="text-xs text-red-600 dark:text-red-400 font-medium">{uploadError}</p>
        )}
      </div>

      {/* Variable Search */}
      <div className="border-b border-slate-200 dark:border-slate-800 nist:border-slate-400 px-4 py-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter columns..."
            aria-label="Filter columns"
            className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900"
          />
        </div>
      </div>

      {/* Draggable Columns List */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        <div className="px-2 pb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 nist:font-mono nist:text-slate-700">
          <span>Columns (drag to plot zones)</span>
          <span className="tabular-nums">{filteredColumns.length}</span>
        </div>

        <ul className="space-y-0.5">
          {filteredColumns.map((col) => {
            const assigned = getAssignedZoneLabels(col.name);
            const isInspected = inspectedCol?.name === col.name;

            return (
              <li key={col.name} className="relative">
                <div
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', col.name);
                    e.dataTransfer.effectAllowed = 'copyMove';
                    onDragStartVariable(col.name);
                  }}
                  onDragEnd={() => onDragEndVariable()}
                  onClick={() => setInspectedColName(col.name)}
                  className={`group flex items-center gap-1.5 rounded-md px-2 py-1.5 cursor-grab active:cursor-grabbing transition-colors nist:rounded-none ${
                    isInspected
                      ? 'bg-blue-50/70 text-slate-900 dark:bg-blue-950/60 dark:text-slate-100 nist:bg-[#E5E2DA] nist:border nist:border-slate-500'
                      : 'hover:bg-slate-100/80 text-slate-700 dark:text-slate-300 dark:hover:bg-slate-800/70 nist:text-slate-900 nist:hover:bg-[#ECEAE3]'
                  }`}
                >
                  <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-slate-500 dark:text-slate-600 dark:group-hover:text-slate-400" />
                  <ModelingTypeGlyph
                    type={col.modelingType}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleModelingType(col.name);
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                      {col.name}
                    </div>
                    <div className="truncate text-[11px] text-slate-500 dark:text-slate-400 nist:text-slate-700 tabular-nums">
                      {col.modelingType === 'continuous'
                        ? `${col.min?.toFixed(1)} – ${col.max?.toFixed(1)}`
                        : `${col.uniqueCount} levels`}
                      {assigned.length > 0 && (
                        <span className="text-blue-700 dark:text-blue-400 nist:text-[#003366] font-medium">
                          {' '}
                          · {assigned.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={`Assign ${col.name} to a plot zone`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenuFor(openMenuFor === col.name ? null : col.name);
                    }}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200/80 hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-slate-100 nist:rounded-none nist:text-slate-600 nist:hover:bg-white transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {openMenuFor === col.name && (
                  <div className="absolute right-2 top-9 z-30 w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-600">
                    <div className="px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Assign {col.name} to
                    </div>
                    {ZONE_OPTIONS.map((z) => (
                      <button
                        key={z.key}
                        type="button"
                        onClick={() => {
                          onAssignZone(z.key, col.name);
                          setOpenMenuFor(null);
                        }}
                        className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-800 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300 nist:rounded-none nist:hover:bg-[#E5E2DA]"
                      >
                        <span>{z.label}</span>
                        {zones[z.key] === col.name && (
                          <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 nist:text-[#003366]">
                            Active
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Column Quick Summary Inspector */}
      {inspectedCol && (
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-400 nist:bg-[#ECEAE3]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 nist:text-[#003366]">
              {inspectedCol.name}
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 nist:text-slate-700 shrink-0">
              {inspectedCol.modelingType === 'continuous'
                ? 'Continuous'
                : 'Categorical'}
            </span>
          </div>

          {inspectedCol.modelingType === 'continuous' ? (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400 nist:text-slate-700">Mean</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  {inspectedCol.mean?.toFixed(2)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400 nist:text-slate-700">SD</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  {inspectedCol.sd?.toFixed(2)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400 nist:text-slate-700">SE</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  {inspectedCol.se?.toFixed(3)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400 nist:text-slate-700">Median</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  {inspectedCol.median?.toFixed(2)}
                </dd>
              </div>
              <div className="col-span-2 flex justify-between border-t border-slate-200/70 pt-1 dark:border-slate-800 nist:border-slate-300">
                <dt className="text-slate-500 dark:text-slate-400 nist:text-slate-700">95% CI</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  [{inspectedCol.ci95Lower?.toFixed(2)}, {inspectedCol.ci95Upper?.toFixed(2)}]
                </dd>
              </div>
              <div className="col-span-2 flex justify-between">
                <dt className="text-slate-500 dark:text-slate-400 nist:text-slate-700">Range (N={inspectedCol.nonNullCount})</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  {inspectedCol.min?.toFixed(1)} – {inspectedCol.max?.toFixed(1)}
                </dd>
              </div>
            </dl>
          ) : (
            <ul className="space-y-1 text-xs tabular-nums">
              {inspectedCol.topCategories?.slice(0, 4).map((cat) => (
                <li
                  key={cat.value}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="truncate text-slate-700 dark:text-slate-300">{cat.value}</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">{cat.count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
};
