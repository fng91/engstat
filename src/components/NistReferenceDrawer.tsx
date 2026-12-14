import React, { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';

interface NistReferenceDrawerProps {
  open: boolean;
  initialTopic?: string;
  onClose: () => void;
}

interface HandbookEntry {
  id: string;
  chapter: string;
  section: string;
  title: string;
  engstatModule: string;
  summary: string;
  formulas: string[];
  rulesOfThumb: string[];
  url: string;
}

const HANDBOOK_ENTRIES: HandbookEntry[] = [
  {
    id: 'eda',
    chapter: 'Chapter 1',
    section: '1.3.3 – 1.3.5',
    title: 'Exploratory Data Analysis & Confidence Intervals',
    engstatModule: 'Graph Builder & Summary Stats',
    summary:
      'Graphical and quantitative diagnostics to verify location, spread, skewness, and outliers before parametric modeling.',
    formulas: [
      'SE = s / sqrt(n)',
      'CI = xbar +/- t_(1 - alpha/2, n - 1) * SE',
      'Skewness check: compare mean vs median & IQR',
    ],
    rulesOfThumb: [
      'Use 4-plot diagnostics (run order, lag, histogram, normal probability) to verify IID assumptions.',
      'Boxplots + jitter reveal multimodal batches hidden by pooled means.',
    ],
    url: 'https://www.itl.nist.gov/div898/handbook/eda/eda.htm',
  },
  {
    id: 'msa',
    chapter: 'Chapter 2',
    section: '2.2 – 2.4',
    title: 'Measurement Process Characterization & Gage R&R',
    engstatModule: 'MSA (Gage R&R & Attribute Kappa)',
    summary:
      'Decomposes total measurement variance into Repeatability (within-operator), Reproducibility (operator & Part x Operator), and Part-to-Part variation.',
    formulas: [
      'sigma_GRR = sqrt(sigma_repeat^2 + sigma_reprod^2)',
      '%StudyVar = 100 * (k * sigma_GRR) / (k * sigma_total)',
      'ndc = floor(1.41 * sigma_part / sigma_GRR)',
    ],
    rulesOfThumb: [
      'AIAG criteria: %StudyVar < 10% Acceptable, 10–30% Marginal, > 30% Unacceptable.',
      'Number of Distinct Categories ndc >= 5 required to resolve process variation cleanly.',
      'Pool Part x Operator interaction into Error when ANOVA p-value > 0.25.',
    ],
    url: 'https://www.itl.nist.gov/div898/handbook/mpc/mpc.htm',
  },
  {
    id: 'dist',
    chapter: 'Chapter 1 & 6',
    section: '1.3.5.14 / 6.1.6',
    title: 'Goodness-of-Fit & Non-Normal Process Capability',
    engstatModule: 'Dist. Fitting & Non-Normal Capability',
    summary:
      'Evaluates candidate distributions via Anderson-Darling A^2 and information criteria, then computes ISO 22514 quantile capability or Box-Cox transformed Cpk.',
    formulas: [
      'Pp = (USL - LSL) / (Q_0.99865 - Q_0.00135)',
      'Ppk = min((Q_0.50 - LSL)/(Q_0.50 - Q_0.00135), (USL - Q_0.50)/(Q_0.99865 - Q_0.50))',
      'Box-Cox: y(lambda) = (x^lambda - 1) / lambda  (log(x) if lambda = 0)',
    ],
    rulesOfThumb: [
      'Never compute normal Cpk on skewed cycle time, flatness, or leakage data.',
      'Lower Anderson-Darling A^2 and AIC indicate better tail agreement near spec limits.',
    ],
    url: 'https://www.itl.nist.gov/div898/handbook/eda/section3/eda35e.htm',
  },
  {
    id: 'doe',
    chapter: 'Chapter 5',
    section: '5.3.3 – 5.5.9',
    title: 'Process Improvement: Factorial, Fractional & RSM Designs',
    engstatModule: 'DOE & Response Surface Profiler',
    summary:
      'Screens active main effects and interactions with 2^(k-p) fractional factorials, then models curvature using Central Composite (CCD) or Box-Behnken designs and Derringer-Suich desirability.',
    formulas: [
      'Effect_j = mean(y | x_j = +1) - mean(y | x_j = -1)',
      'RSM: y = b0 + sum(bi*xi) + sum(bii*xi^2) + sum(bij*xi*xj)',
      'Composite Desirability D = (d1 * d2 * ... * dm)^(1/m)',
    ],
    rulesOfThumb: [
      'Resolution III aliases main effects with 2FI; Resolution IV keeps main effects clear of 2FI; Resolution V keeps both main effects and 2FI clear.',
      'Use axial alpha = (2^k)^(1/4) for rotatable Central Composite designs.',
    ],
    url: 'https://www.itl.nist.gov/div898/handbook/pri/pri.htm',
  },
  {
    id: 'spc',
    chapter: 'Chapter 6',
    section: '6.3.2 – 6.4',
    title: 'Process Monitoring: Shewhart, EWMA, CUSUM & Capability',
    engstatModule: 'Control Charts (qcc) & MC Simulation',
    summary:
      'Monitors subgroup location and dispersion in Phase I calibration and Phase II ongoing control, plus propagation of factor tolerances.',
    formulas: [
      'X-bar limits: X-double-bar +/- A2 * R-bar (or +/- 3 * sigma_within / sqrt(n))',
      'EWMA: z_t = lambda * x_t + (1 - lambda) * z_(t-1)',
      'Cpk = min((USL - mu)/(3*sigma_within), (mu - LSL)/(3*sigma_within))',
    ],
    rulesOfThumb: [
      'Verify control stability before interpreting Cp or Cpk.',
      'Use EWMA (lambda = 0.2) or CUSUM (se.shift = 1.0, H = 5) to catch small sustained shifts (< 1.5 sigma).',
    ],
    url: 'https://www.itl.nist.gov/div898/handbook/pmc/pmc.htm',
  },
  {
    id: 'reliability',
    chapter: 'Chapter 8',
    section: '8.1 – 8.4',
    title: 'Assessing Product Reliability: Weibull & Accelerated Life',
    engstatModule: 'Reliability & Life Data Analysis',
    summary:
      'Models time-to-failure with right-censored MLE, estimates B10/B50 percentiles with Fisher confidence bounds, and extrapolates stress-life via Arrhenius or Inverse-Power laws.',
    formulas: [
      'Weibull R(t) = exp(-(t / eta)^beta),  h(t) = (beta / eta) * (t / eta)^(beta - 1)',
      'Arrhenius: eta(T) = A * exp(Ea / (k_B * T_K))  [k_B = 8.6173e-5 eV/K]',
      'Inverse Power Law: eta(V) = C * V^(-n)',
    ],
    rulesOfThumb: [
      'beta < 1: infant mortality; beta = 1: random/constant hazard; beta > 1: wear-out failure mode.',
      'Always retain right-censored units in likelihood to avoid downward bias on B10 life.',
    ],
    url: 'https://www.itl.nist.gov/div898/handbook/apr/apr.htm',
  },
  {
    id: 'vca',
    chapter: 'Chapter 2 & 7',
    section: '2.3.5 / 7.4',
    title: 'Nested Variance Components & Multi-Vari Analysis',
    engstatModule: 'Variance Components & Multi-Vari Charts',
    summary:
      'Partitions total process variation across hierarchical manufacturing levels (e.g., Lot -> Cavity/Wafer -> Part -> Within-Part) via nested ANOVA / REML.',
    formulas: [
      'sigma_total^2 = sigma_Lot^2 + sigma_Cavity(Lot)^2 + sigma_Within^2',
      'MS_Lot = sigma_e^2 + n*sigma_Cavity^2 + b*n*sigma_Lot^2',
      '%VarComp_i = 100 * sigma_i^2 / sigma_total^2',
    ],
    rulesOfThumb: [
      'Target corrective action on whichever hierarchy level accounts for > 50% of total variance.',
      'Negative ANOVA variance estimates are truncated to zero (REML / VCA convention).',
    ],
    url: 'https://www.itl.nist.gov/div898/handbook/mpc/section3/mpc35.htm',
  },
];

export const NistReferenceDrawer: React.FC<NistReferenceDrawerProps> = ({
  open,
  initialTopic,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(initialTopic ?? 'eda');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HANDBOOK_ENTRIES;
    return HANDBOOK_ENTRIES.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.chapter.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.engstatModule.toLowerCase().includes(q) ||
        e.formulas.some((f) => f.toLowerCase().includes(q))
    );
  }, [query]);

  const active =
    filtered.find((e) => e.id === selectedId) ??
    HANDBOOK_ENTRIES.find((e) => e.id === initialTopic) ??
    filtered[0] ??
    HANDBOOK_ENTRIES[0];

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="NIST Engineering Statistics Handbook Reference"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
    >
      <div className="win95-window flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900 nist:rounded-none nist:border-slate-600 nist:bg-[#F7F6F2] win95:rounded-none win95:border-2 win95:border-[#808080] win95:bg-[#C0C0C0]">
        {/* Header / Titlebar */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-950 nist:border-slate-500 nist:bg-[#003366] nist:text-white win95:border-b win95:border-[#808080] win95:bg-[#000080] win95:text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400 nist:text-white win95:text-white" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-white win95:text-white">
                NIST/SEMATECH e-Handbook of Statistical Methods — Quick Reference
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close NIST Handbook Reference"
            className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 nist:rounded-none nist:border-white/40 nist:bg-[#002244] nist:text-white win95:rounded-none win95:bg-[#C0C0C0] win95:text-black"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row">
          {/* Left Chapter Index */}
          <div className="w-full md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/70 p-3 flex flex-col gap-2 overflow-y-auto dark:border-slate-800 dark:bg-slate-950/60 nist:border-slate-500 nist:bg-[#EFECE6] win95:border-[#808080] win95:bg-[#C0C0C0]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chapter, formula, topic..."
                className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 nist:rounded-none nist:border-slate-500 win95:rounded-none"
              />
            </div>

            <div className="space-y-1">
              {filtered.map((entry) => {
                const isSel = entry.id === active.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedId(entry.id)}
                    className={`w-full rounded-md border px-3 py-2 text-left transition-colors nist:rounded-none win95:rounded-none ${
                      isSel
                        ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200 nist:border-[#003366] nist:bg-[#003366] nist:text-white win95:border-[#000080] win95:bg-[#000080] win95:text-white'
                        : 'border-transparent hover:bg-slate-200/60 text-slate-800 dark:text-slate-200 dark:hover:bg-slate-800 nist:text-slate-900 nist:hover:bg-white win95:bg-[#DFDFDF] win95:text-black'
                    }`}
                  >
                    <div className="text-[11px] font-mono opacity-80">
                      {entry.chapter} · §{entry.section}
                    </div>
                    <div className="text-xs font-semibold leading-snug mt-0.5">
                      {entry.title}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Detailed Section Card */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white dark:bg-slate-900 nist:bg-white win95:bg-white win95:text-black">
            <div className="border-b border-slate-200 pb-3 dark:border-slate-800 nist:border-slate-400">
              <div className="text-xs font-mono text-blue-700 dark:text-blue-400 nist:text-[#003366] win95:text-[#000080]">
                {active.chapter} · Section {active.section} · engstat Module: {active.engstatModule}
              </div>
              <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366] win95:text-black">
                {active.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300 nist:text-slate-800 win95:text-black">
                {active.summary}
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 nist:font-mono nist:text-[#003366] mb-2">
                Canonical Equations &amp; Estimators
              </h4>
              <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 nist:rounded-none nist:border-slate-400 nist:bg-[#F7F6F2] win95:rounded-none win95:border-[#808080] win95:bg-[#EFEFEF]">
                {active.formulas.map((f) => (
                  <div key={f}>{f}</div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200 nist:font-mono nist:text-[#003366] mb-2">
                Engineering Guidelines &amp; Decision Criteria
              </h4>
              <ul className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 nist:text-slate-800 list-disc pl-5">
                {active.rulesOfThumb.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>

            <div className="border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>Source: NIST/SEMATECH Engineering Statistics Handbook</span>
              <span className="font-mono text-slate-700 dark:text-slate-300 select-all">
                {active.url}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
