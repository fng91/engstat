import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  FolderOpen,
} from 'lucide-react';
import { RPackageConfig, UiTheme } from '../types/eda';
import {
  downloadRPackageZip,
  generateRPackageFiles,
} from '../utils/rCodeGenerator';
import { ThemeSwitcher } from './ThemeSwitcher';

interface PackageBuilderViewProps {
  config: RPackageConfig;
  onChangeConfig: (next: RPackageConfig) => void;
  uiTheme: UiTheme;
  onChangeTheme: (t: UiTheme) => void;
  onOpenNistHandbook?: () => void;
}

export const PackageBuilderView: React.FC<PackageBuilderViewProps> = ({
  config,
  onChangeConfig,
  uiTheme,
  onChangeTheme,
  onOpenNistHandbook,
}) => {
  const files = useMemo(() => generateRPackageFiles(config), [config]);
  const [selectedPath, setSelectedPath] = useState<string>(
    files[2]?.path ?? files[0].path
  );
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const activeFile =
    files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await downloadRPackageZip(config);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="flex flex-1 min-w-0 flex-col lg:flex-row bg-slate-50 dark:bg-slate-950 nist:bg-[#EFECE6] win95:bg-[#C0C0C0]">
      {/* Left: Package Metadata & Module Architecture Config */}
      <aside className="w-full lg:w-[320px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white p-5 overflow-y-auto space-y-5 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:border-[#808080] win95:bg-[#C0C0C0]">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366]">
            R Package Scaffold
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700">
            Configure your CRAN-style R package wrapping ggplot2, plotly, and
            sortable drag-and-drop modules.
          </p>
        </div>

        <div className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300 nist:text-slate-900">
              Package Name
            </span>
            <input
              type="text"
              value={config.packageName}
              onChange={(e) =>
                onChangeConfig({ ...config, packageName: e.target.value })
              }
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300 nist:text-slate-900">
              Title (Title Case)
            </span>
            <input
              type="text"
              value={config.title}
              onChange={(e) =>
                onChangeConfig({ ...config, title: e.target.value })
              }
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300 nist:text-slate-900">
                Version
              </span>
              <input
                type="text"
                value={config.version}
                onChange={(e) =>
                  onChangeConfig({ ...config, version: e.target.value })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300 nist:text-slate-900">
                License
              </span>
              <select
                value={config.license}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    license: e.target.value as RPackageConfig['license'],
                  })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
              >
                <option value="MIT">MIT</option>
                <option value="GPL-3">GPL-3</option>
                <option value="Apache-2.0">Apache-2.0</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300 nist:text-slate-900">
                First Name
              </span>
              <input
                type="text"
                value={config.authorFirst}
                onChange={(e) =>
                  onChangeConfig({ ...config, authorFirst: e.target.value })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300 nist:text-slate-900">
                Last Name
              </span>
              <input
                type="text"
                value={config.authorLast}
                onChange={(e) =>
                  onChangeConfig({ ...config, authorLast: e.target.value })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300 nist:text-slate-900">
              Author Email
            </span>
            <input
              type="email"
              value={config.authorEmail}
              onChange={(e) =>
                onChangeConfig({ ...config, authorEmail: e.target.value })
              }
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-300 nist:text-slate-900">
              Description
            </span>
            <textarea
              rows={3}
              value={config.description}
              onChange={(e) =>
                onChangeConfig({ ...config, description: e.target.value })
              }
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-500"
            />
          </label>
        </div>

        <div className="border-t border-slate-200 pt-4 space-y-2.5 text-xs dark:border-slate-800 nist:border-slate-400">
          <div className="font-semibold text-slate-800 dark:text-slate-200 nist:font-mono nist:text-[#003366]">
            Included Package Modules
          </div>

          {[
            'ANOVA & Linear Regression (stats::aov / stats::lm, Tukey HSD, VIF)',
            'Bootstrap & Permutation Resampling (percentile / BCa intervals)',
            'K-means & Hierarchical Clustering (silhouette and dendrogram diagnostics)',
          ].map((label) => (
            <label key={label} className="flex items-start gap-2.5 text-xs">
              <input type="checkbox" checked readOnly className="mt-0.5 accent-blue-700" />
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900">{label}</span>
            </label>
          ))}

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeQccSpc}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeQccSpc: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                Control Charts &amp; Capability (luca-scr/qcc)
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                Adds Remotes: luca-scr/qcc, Shewhart/EWMA/CUSUM, &amp; processCapability()
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeMsaGageRr}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeMsaGageRr: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                Measurement System Analysis (SixSigma + irr)
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                Crossed/Nested Gage R&amp;R (%StudyVar, ndc) &amp; Attribute Kappa
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeDistCapability}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeDistCapability: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                Dist. Fitting &amp; Non-Normal Capability
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                fitdistrplus GOF (A&sup2;/AIC), ISO 22514 Quantile Pp/Ppk, &amp; Box-Cox
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeDoeRsm}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeDoeRsm: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                DOE &amp; Response Surface Profiler (FrF2 + rsm)
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                2^(k-p) fractional alias resolution, CCD/BBD, &amp; desirability optimizer
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeReliability}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeReliability: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                Weibull &amp; ALT Reliability (survival)
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                Right-censored survreg MLE, B10/B50 life CI, &amp; Arrhenius ALT
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeMultiVari}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeMultiVari: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                Multi-Vari &amp; Variance Components (VCA + lme4)
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                Nested REML variance shares &amp; hierarchical Multi-Vari plot
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeMonteCarlo}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeMonteCarlo: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                Monte Carlo Simulation Profiler
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                Adds lm() factor sampling, sensitivity tornado, &amp; Cpk/PPM
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeLinkedBrushing}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeLinkedBrushing: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                Linked Brushing (DT + plotly_selected)
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                Lasso selections filter the linked data table
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeCodeExporter}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeCodeExporter: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                Live R Script Window
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                Emits copyable ggplot2 + plotly code
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeRStudioAddin}
              onChange={(e) =>
                onChangeConfig({
                  ...config,
                  includeRStudioAddin: e.target.checked,
                })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                RStudio Addin (select an environment data frame)
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                Choose any data frame in .GlobalEnv, then launch the Shiny workbench in the RStudio viewer
              </span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeTests}
              onChange={(e) =>
                onChangeConfig({ ...config, includeTests: e.target.checked })
              }
              className="mt-0.5 rounded border-slate-300 accent-blue-700 nist:accent-[#003366]"
            />
            <span>
              <span className="font-medium text-slate-800 dark:text-slate-200 nist:text-slate-900 block">
                testthat Unit Tests
              </span>
              <span className="text-slate-500 dark:text-slate-400 nist:text-slate-700">
                Automated tests for build_eda_plot() &amp; qcc
              </span>
            </span>
          </label>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={isDownloading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors dark:bg-blue-600 dark:hover:bg-blue-500 nist:rounded-none nist:bg-[#003366] nist:hover:bg-[#002244]"
        >
          <Download className="h-4 w-4" />
          {isDownloading
            ? 'Bundling Package...'
            : `Download ${config.packageName || 'engstat'}_${config.version}.zip`}
        </button>
      </aside>

      {/* Center + Right: Package File Tree & Source Inspector */}
      <div className="flex flex-1 min-w-0 flex-col md:flex-row">
        {/* File Tree */}
        <div className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/80 p-3 overflow-y-auto dark:border-slate-800 dark:bg-slate-900/70 nist:border-slate-500 nist:bg-[#EFECE6] win95:border-[#808080] win95:bg-[#C0C0C0]">
          <div className="flex items-center gap-2 px-2 pb-2 text-xs font-semibold text-slate-700 dark:text-slate-200 nist:text-[#003366]">
            <FolderOpen className="h-4 w-4 text-blue-700 dark:text-blue-400 nist:text-[#003366]" />
            <span className="font-mono">
              {config.packageName || 'engstat'}/
            </span>
          </div>

          <ul className="space-y-0.5">
            {files.map((file) => {
              const isSelected = file.path === activeFile.path;
              return (
                <li key={file.path}>
                  <button
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors nist:rounded-none win95:rounded-none ${
                      isSelected
                        ? 'bg-white text-blue-800 font-semibold border border-slate-200 dark:bg-slate-800 dark:text-blue-300 dark:border-slate-700 nist:bg-white nist:text-[#003366] nist:border-[#003366] win95:bg-[#000080] win95:text-white'
                        : 'text-slate-700 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 nist:text-slate-800 nist:hover:bg-slate-200/70 win95:bg-[#DFDFDF] win95:text-black'
                    }`}
                  >
                    {file.language === 'r' ? (
                      <FileCode2 className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400 nist:text-[#003366]" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500 nist:text-slate-600" />
                    )}
                    <span className="truncate font-mono">{file.path}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Source Viewer + Install Guide */}
        <div className="flex flex-1 min-w-0 flex-col bg-white dark:bg-slate-900 nist:bg-[#F7F6F2] win95:bg-[#C0C0C0]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-3 dark:border-slate-800 nist:border-slate-500 win95:border-[#808080]">
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 nist:text-[#003366] truncate">
                {activeFile.path}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 nist:text-slate-700 truncate">
                {activeFile.description}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyFile}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 nist:rounded-none nist:border-slate-500 nist:bg-white nist:text-slate-900 win95:rounded-none win95:bg-[#C0C0C0] win95:text-black"
              >
                {copiedPath === activeFile.path ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy File
                  </>
                )}
              </button>
              <ThemeSwitcher
                uiTheme={uiTheme}
                onChangeTheme={onChangeTheme}
                onOpenNistHandbook={onOpenNistHandbook}
              />
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-slate-950 p-5 nist:bg-[#1E242B]">
            <pre className="font-mono text-xs leading-relaxed text-slate-100 whitespace-pre">
              <code>{activeFile.content}</code>
            </pre>
          </div>

          <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#EFECE6] win95:border-[#808080] win95:bg-[#C0C0C0]">
            <div className="text-slate-600 dark:text-slate-300 nist:text-slate-800">
              Install locally in RStudio:{' '}
              <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-slate-900 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:bg-white nist:border nist:border-slate-400">
                devtools::install_local(&quot;{config.packageName || 'engstat'}&quot;)
              </code>
            </div>
            <div className="text-slate-600 dark:text-slate-300 nist:text-slate-800">
              Run:{' '}
              <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-slate-900 dark:bg-slate-800 dark:text-slate-100 nist:rounded-none nist:bg-white nist:border nist:border-slate-400">
                {config.packageName || 'engstat'}::launch_eda(mtcars)
              </code>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
