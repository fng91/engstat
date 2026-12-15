export type ModelingType = 'continuous' | 'categorical';

export interface ColumnSummary {
  name: string;
  label: string;
  modelingType: ModelingType;
  nonNullCount: number;
  missingCount: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  sd?: number;
  se?: number;
  ci95Lower?: number;
  ci95Upper?: number;
  q25?: number;
  median?: number;
  q75?: number;
  topCategories?: Array<{ value: string; count: number }>;
}

export type DataRow = Record<string, string | number | null>;

export interface Dataset {
  id: string;
  name: string;
  rObjectName: string;
  sourceLabel: string;
  description: string;
  columns: ColumnSummary[];
  rows: DataRow[];
}

export type DropZoneKey =
  | 'x'
  | 'y'
  | 'z'
  | 'color'
  | 'size'
  | 'shape'
  | 'facetX'
  | 'facetY';

export interface DropZones {
  x: string | null;
  y: string | null;
  z: string | null;
  color: string | null;
  size: string | null;
  shape: string | null;
  facetX: string | null;
  facetY: string | null;
}

export type PlotGeom =
  | 'auto'
  | 'point'
  | 'smooth'
  | 'line'
  | 'bar'
  | 'ci'
  | 'boxplot'
  | 'violin'
  | 'histogram'
  | 'density'
  | 'bin2d'
  | 'contour'
  | 'scatter3d'
  | 'surface';

export type UiTheme = 'light' | 'dark' | 'nist' | 'win95';

export type GgplotTheme =
  | 'theme_minimal'
  | 'theme_bw'
  | 'theme_classic'
  | 'theme_light'
  | 'theme_dark'
  | 'theme_nist';

export type ColorPalette =
  | 'Okabe-Ito'
  | 'Viridis'
  | 'Set1'
  | 'Dark2'
  | 'Tableau10';

export type SmoothMethod = 'lm' | 'loess';

export type ErrorBarMode = 'none' | 'se' | 'ci' | 'sd';
export type ConfidenceLevel = 0.9 | 0.95 | 0.99;

export interface PlotOptions {
  alpha: number;
  pointSize: number;
  smoothMethod: SmoothMethod;
  showCI: boolean;
  errorBarMode: ErrorBarMode;
  confLevel: ConfidenceLevel;
  overlayPointsOnBox: boolean;
  logX: boolean;
  logY: boolean;
  theme: GgplotTheme;
  palette: ColorPalette;
  customTitle: string;
  wrapWithPlotly: boolean;
}

export type ControlChartType =
  | 'xbar'
  | 'R'
  | 'S'
  | 'xbar.one'
  | 'ewma'
  | 'cusum'
  | 'p'
  | 'np'
  | 'c'
  | 'u';

export interface SpcConfig {
  measurementCol: string | null;
  subgroupCol: string | null;
  sizeCol: string | null;
  chartType: ControlChartType;
  phase1End: number;
  nsigmas: number;
  ewmaLambda: number;
  cusumDecisionInterval: number;
  cusumSeShift: number;
  lsl: string;
  target: string;
  usl: string;
  showCapability: boolean;
}

export type McDistType = 'normal' | 'uniform' | 'triangular' | 'lognormal' | 'fixed';

export interface McFactorConfig {
  id: string;
  name: string;
  dist: McDistType;
  param1: number; // mean (normal/lognormal), min (uniform/triangular), value (fixed)
  param2: number; // sd (normal/lognormal), max (uniform/triangular)
  param3: number; // mode (triangular)
}

export interface McSimConfig {
  mode: 'dataset_model' | 'custom_formula';
  responseCol: string | null;
  predictorCols: string[];
  formula: string;
  nTrials: number;
  seed: number;
  includeResidualNoise: boolean;
  factors: McFactorConfig[];
  lsl: string;
  usl: string;
}

export type MsaMode = 'gage_rr' | 'attribute';
export type MsaStudyType = 'crossed' | 'nested';

export interface MsaConfig {
  mode: MsaMode;
  studyType: MsaStudyType;
  partCol: string | null;
  operatorCol: string | null;
  measureCol: string | null;
  ratingCol: string | null;
  referenceCol: string | null;
  lsl: string;
  usl: string;
  studyVarMultiplier: 6 | 5.15;
  poolInteraction: boolean;
  alphaPool: number;
}

export type DistFamily =
  | 'normal'
  | 'lognormal'
  | 'weibull'
  | 'gamma'
  | 'exponential';

export interface DistFitConfig {
  measureCol: string | null;
  selectedDist: DistFamily;
  lsl: string;
  target: string;
  usl: string;
  useBoxCox: boolean;
  boxCoxLambdaOverride: string;
}

export type DoeDesignType = 'full_2k' | 'fractional_2kp' | 'ccd' | 'box_behnken';
export type DoeGoalType = 'maximize' | 'minimize' | 'target';

export interface DoeConfig {
  designType: DoeDesignType;
  nFactors: 2 | 3 | 4;
  fractionP: 1 | 2;
  centerPoints: number;
  responseCol: string | null;
  factorCols: string[];
  includeInteractions: boolean;
  includeQuadratic: boolean;
  desirabilityGoal: DoeGoalType;
  targetValue: string;
  lowerBound: string;
  upperBound: string;
  factorSettings: Record<string, number>;
}

export type RelDistType = 'weibull' | 'lognormal';
export type RelAltModel = 'none' | 'arrhenius' | 'inverse_power';

export interface ReliabilityConfig {
  timeCol: string | null;
  censorCol: string | null;
  groupCol: string | null;
  dist: RelDistType;
  altModel: RelAltModel;
  useStressValue: string;
  confLevel: 0.9 | 0.95 | 0.99;
  censoredCode: string;
}

export interface MultiVariConfig {
  measureCol: string | null;
  level1Col: string | null; // e.g. Lot
  level2Col: string | null; // e.g. Cavity / Wafer
  level3Col: string | null; // e.g. Part
}

export interface RPackageConfig {
  packageName: string;
  title: string;
  version: string;
  description: string;
  authorFirst: string;
  authorLast: string;
  authorEmail: string;
  license: 'MIT' | 'GPL-3' | 'Apache-2.0';
  includeRStudioAddin: boolean;
  includeLinkedBrushing: boolean;
  includeCodeExporter: boolean;
  includeQccSpc: boolean;
  includeMsaGageRr: boolean;
  includeDistCapability: boolean;
  includeDoeRsm: boolean;
  includeReliability: boolean;
  includeMultiVari: boolean;
  includeMonteCarlo: boolean;
  includeTests: boolean;
}

export interface RPackageFile {
  path: string;
  language: 'r' | 'dcf' | 'markdown' | 'text';
  description: string;
  content: string;
}


