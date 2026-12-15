import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { ControlChartsView } from './components/ControlChartsView';
import { AnalysisModulesView } from './components/AnalysisModulesView';
import { DataTableBrushing } from './components/DataTableBrushing';
import { DistCapabilityView } from './components/DistCapabilityView';
import { DoeView } from './components/DoeView';
import { GraphBuilderCanvas } from './components/GraphBuilderCanvas';
import { MonteCarloView } from './components/MonteCarloView';
import { MsaView } from './components/MsaView';
import { MultiVariView } from './components/MultiVariView';
import { NistReferenceDrawer } from './components/NistReferenceDrawer';
import { PackageBuilderView } from './components/PackageBuilderView';
import { ReliabilityView } from './components/ReliabilityView';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { VariableSidebar } from './components/VariableSidebar';
import {
  BUILTIN_DATASETS,
  computeColumnSummaries,
  parseCsvToDataset,
} from './data/datasets';
import {
  Dataset,
  DistFitConfig,
  DoeConfig,
  DropZoneKey,
  DropZones,
  McFactorConfig,
  McSimConfig,
  ModelingType,
  MsaConfig,
  MultiVariConfig,
  PlotGeom,
  PlotOptions,
  ReliabilityConfig,
  RPackageConfig,
  SpcConfig,
  UiTheme,
} from './types/eda';
import { downloadRPackageZip } from './utils/rCodeGenerator';

type WorkspaceTab = 'builder' | 'spc' | 'mc' | 'analysis' | 'table' | 'package';
type QualitySubTab = 'qcc' | 'dist' | 'msa' | 'doe' | 'rel' | 'mv';
type AnalysisTab = 'anova' | 'resampling' | 'clustering';

const DEFAULT_ZONES_BY_DATASET: Record<string, DropZones> = {
  penguins: {
    x: 'flipper_length_mm',
    y: 'body_mass_g',
    z: null,
    color: 'species',
    size: null,
    shape: 'sex',
    facetX: null,
    facetY: null,
  },
  mtcars: {
    x: 'wt',
    y: 'mpg',
    z: null,
    color: 'cyl',
    size: 'hp',
    shape: null,
    facetX: 'transmission',
    facetY: null,
  },
  iris: {
    x: 'Petal_Length',
    y: 'Petal_Width',
    z: null,
    color: 'Species',
    size: 'Sepal_Length',
    shape: null,
    facetX: null,
    facetY: null,
  },
  diamonds: {
    x: 'carat',
    y: 'price',
    z: null,
    color: 'cut',
    size: null,
    shape: null,
    facetX: null,
    facetY: null,
  },
  pistonrings: {
    x: 'sample',
    y: 'diameter',
    z: null,
    color: 'trial',
    size: null,
    shape: null,
    facetX: null,
    facetY: null,
  },
  orangejuice: {
    x: 'sample',
    y: 'D',
    z: null,
    color: 'trial',
    size: null,
    shape: null,
    facetX: null,
    facetY: null,
  },
  gage_rr_shaft: {
    x: 'part',
    y: 'diameter_mm',
    z: null,
    color: 'operator',
    size: null,
    shape: null,
    facetX: null,
    facetY: null,
  },
  attr_inspection: {
    x: 'appraiser',
    y: 'rating',
    z: null,
    color: 'reference',
    size: null,
    shape: null,
    facetX: null,
    facetY: null,
  },
  wafer_flatness: {
    x: 'flatness_um',
    y: 'cycle_time_s',
    z: null,
    color: 'tool',
    size: null,
    shape: null,
    facetX: null,
    facetY: null,
  },
  doe_ccd_yield: {
    x: 'temp_c',
    y: 'pressure_bar',
    z: 'yield_pct',
    color: 'point_type',
    size: null,
    shape: null,
    facetX: null,
    facetY: null,
  },
  doe_fractional: {
    x: 'speed_rpm',
    y: 'surface_ra_um',
    z: null,
    color: 'feed_mm',
    size: null,
    shape: null,
    facetX: null,
    facetY: null,
  },
  capacitor_alt: {
    x: 'temp_c',
    y: 'hours',
    z: null,
    color: 'status',
    size: null,
    shape: null,
    facetX: null,
    facetY: null,
  },
  wafer_multivari: {
    x: 'cavity',
    y: 'thickness_nm',
    z: null,
    color: 'lot',
    size: null,
    shape: null,
    facetX: 'lot',
    facetY: null,
  },
};

const DEFAULT_SPC_BY_DATASET: Record<string, SpcConfig> = {
  pistonrings: {
    measurementCol: 'diameter',
    subgroupCol: 'sample',
    sizeCol: null,
    chartType: 'xbar',
    phase1End: 25,
    nsigmas: 3,
    ewmaLambda: 0.2,
    cusumDecisionInterval: 5,
    cusumSeShift: 1,
    lsl: '73.95',
    target: '74.00',
    usl: '74.05',
    showCapability: true,
  },
  orangejuice: {
    measurementCol: 'D',
    subgroupCol: 'sample',
    sizeCol: 'size',
    chartType: 'p',
    phase1End: 30,
    nsigmas: 3,
    ewmaLambda: 0.2,
    cusumDecisionInterval: 5,
    cusumSeShift: 1,
    lsl: '',
    target: '',
    usl: '',
    showCapability: false,
  },
  penguins: {
    measurementCol: 'bill_length_mm',
    subgroupCol: 'species',
    sizeCol: null,
    chartType: 'xbar',
    phase1End: 3,
    nsigmas: 3,
    ewmaLambda: 0.2,
    cusumDecisionInterval: 5,
    cusumSeShift: 1,
    lsl: '32',
    target: '44',
    usl: '56',
    showCapability: true,
  },
};

const EMPTY_ZONES: DropZones = {
  x: null,
  y: null,
  z: null,
  color: null,
  size: null,
  shape: null,
  facetX: null,
  facetY: null,
};

export default function App() {
  const [datasets, setDatasets] = useState<Dataset[]>(BUILTIN_DATASETS);
  const [activeDatasetId, setActiveDatasetId] = useState<string>('penguins');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('builder');
  const [qualitySubTab, setQualitySubTab] = useState<QualitySubTab>('qcc');
  const [analysisTab, setAnalysisTab] = useState<AnalysisTab>('anova');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uiTheme, setUiTheme] = useState<UiTheme>('light');
  const [nistDrawerOpen, setNistDrawerOpen] = useState(false);
  const [nistTopic, setNistTopic] = useState<string>('eda');

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', uiTheme === 'dark');
    root.classList.toggle('nist', uiTheme === 'nist');
    root.classList.toggle('win95', uiTheme === 'win95');
    root.classList.toggle('win98', uiTheme === 'win98');
  }, [uiTheme]);

  const handleOpenNistHandbook = useCallback((topic?: string) => {
    if (topic) setNistTopic(topic);
    setNistDrawerOpen(true);
  }, []);

  const [zones, setZones] = useState<DropZones>(
    DEFAULT_ZONES_BY_DATASET.penguins
  );
  const [geom, setGeom] = useState<PlotGeom>('smooth');
  const [options, setOptions] = useState<PlotOptions>({
    alpha: 0.85,
    pointSize: 8,
    smoothMethod: 'lm',
    showCI: true,
    errorBarMode: 'ci',
    confLevel: 0.95,
    overlayPointsOnBox: true,
    logX: false,
    logY: false,
    theme: 'theme_minimal',
    palette: 'Okabe-Ito',
    customTitle: '',
    wrapWithPlotly: true,
  });

  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(
    new Set()
  );
  const [draggingVariable, setDraggingVariable] = useState<string | null>(null);

  const [spcConfig, setSpcConfig] = useState<SpcConfig>(
    DEFAULT_SPC_BY_DATASET.penguins
  );

  const buildMsaDefaultsForDataset = useCallback((ds: Dataset): MsaConfig => {
    if (ds.id === 'gage_rr_shaft') {
      return {
        mode: 'gage_rr',
        studyType: 'crossed',
        partCol: 'part',
        operatorCol: 'operator',
        measureCol: 'diameter_mm',
        ratingCol: null,
        referenceCol: null,
        lsl: '24.85',
        usl: '25.15',
        studyVarMultiplier: 6,
        poolInteraction: true,
        alphaPool: 0.25,
      };
    }
    if (ds.id === 'attr_inspection') {
      return {
        mode: 'attribute',
        studyType: 'crossed',
        partCol: 'part',
        operatorCol: 'appraiser',
        measureCol: null,
        ratingCol: 'rating',
        referenceCol: 'reference',
        lsl: '',
        usl: '',
        studyVarMultiplier: 6,
        poolInteraction: true,
        alphaPool: 0.25,
      };
    }
    const numCols = ds.columns.filter((c) => c.modelingType === 'continuous');
    const catCols = ds.columns.filter((c) => c.modelingType === 'categorical');
    const firstNum = numCols[0];
    return {
      mode: firstNum ? 'gage_rr' : 'attribute',
      studyType: 'crossed',
      partCol: catCols[0]?.name ?? null,
      operatorCol: catCols[1]?.name ?? null,
      measureCol: firstNum?.name ?? null,
      ratingCol: catCols[2]?.name ?? null,
      referenceCol: catCols[3]?.name ?? null,
      lsl:
        firstNum?.mean !== undefined && firstNum?.sd !== undefined
          ? (firstNum.mean - 3 * firstNum.sd).toFixed(2)
          : '',
      usl:
        firstNum?.mean !== undefined && firstNum?.sd !== undefined
          ? (firstNum.mean + 3 * firstNum.sd).toFixed(2)
          : '',
      studyVarMultiplier: 6,
      poolInteraction: true,
      alphaPool: 0.25,
    };
  }, []);

  const [msaConfig, setMsaConfig] = useState<MsaConfig>(() =>
    buildMsaDefaultsForDataset(
      BUILTIN_DATASETS.find((d) => d.id === 'gage_rr_shaft') ?? BUILTIN_DATASETS[0]
    )
  );

  const buildDistDefaultsForDataset = useCallback((ds: Dataset): DistFitConfig => {
    if (ds.id === 'wafer_flatness') {
      return {
        measureCol: 'flatness_um',
        selectedDist: 'weibull',
        lsl: '',
        target: '',
        usl: '12',
        useBoxCox: true,
        boxCoxLambdaOverride: '',
      };
    }
    if (ds.id === 'pistonrings') {
      return {
        measureCol: 'diameter',
        selectedDist: 'normal',
        lsl: '73.95',
        target: '74.00',
        usl: '74.05',
        useBoxCox: false,
        boxCoxLambdaOverride: '',
      };
    }
    const firstNum = ds.columns.find((c) => c.modelingType === 'continuous');
    return {
      measureCol: firstNum?.name ?? null,
      selectedDist: 'weibull',
      lsl:
        firstNum?.mean !== undefined && firstNum?.sd !== undefined && firstNum.min !== undefined && firstNum.min > 0
          ? Math.max(0, firstNum.mean - 2.5 * firstNum.sd).toFixed(2)
          : '',
      target: firstNum?.median !== undefined ? firstNum.median.toFixed(2) : '',
      usl:
        firstNum?.mean !== undefined && firstNum?.sd !== undefined
          ? (firstNum.mean + 3 * firstNum.sd).toFixed(2)
          : '',
      useBoxCox: true,
      boxCoxLambdaOverride: '',
    };
  }, []);

  const [distConfig, setDistConfig] = useState<DistFitConfig>(() =>
    buildDistDefaultsForDataset(
      BUILTIN_DATASETS.find((d) => d.id === 'wafer_flatness') ?? BUILTIN_DATASETS[0]
    )
  );

  const buildDoeDefaultsForDataset = useCallback((ds: Dataset): DoeConfig => {
    if (ds.id === 'doe_ccd_yield') {
      return {
        designType: 'ccd',
        nFactors: 3,
        fractionP: 1,
        centerPoints: 6,
        responseCol: 'yield_pct',
        factorCols: ['temp_c', 'pressure_bar', 'time_min'],
        includeInteractions: true,
        includeQuadratic: true,
        desirabilityGoal: 'maximize',
        targetValue: '92',
        lowerBound: '84',
        upperBound: '95',
        factorSettings: { temp_c: 170, pressure_bar: 4.0, time_min: 40 },
      };
    }
    if (ds.id === 'doe_fractional') {
      return {
        designType: 'fractional_2kp',
        nFactors: 4,
        fractionP: 1,
        centerPoints: 2,
        responseCol: 'surface_ra_um',
        factorCols: ['speed_rpm', 'feed_mm', 'coolant_lpm', 'depth_mm'],
        includeInteractions: true,
        includeQuadratic: false,
        desirabilityGoal: 'minimize',
        targetValue: '1.5',
        lowerBound: '1.0',
        upperBound: '3.2',
        factorSettings: {
          speed_rpm: 1200,
          feed_mm: 0.18,
          coolant_lpm: 8,
          depth_mm: 0.8,
        },
      };
    }
    const numCols = ds.columns.filter((c) => c.modelingType === 'continuous');
    const resp = numCols[numCols.length - 1] ?? numCols[0];
    const factors = numCols
      .filter((c) => c.name !== resp?.name)
      .slice(0, 3);
    const settings: Record<string, number> = {};
    factors.forEach((f) => {
      settings[f.name] = Number((f.mean ?? 0).toFixed(2));
    });
    return {
      designType: 'full_2k',
      nFactors: (Math.min(4, Math.max(2, factors.length)) as 2 | 3 | 4) || 3,
      fractionP: 1,
      centerPoints: 3,
      responseCol: resp?.name ?? null,
      factorCols: factors.map((f) => f.name),
      includeInteractions: true,
      includeQuadratic: false,
      desirabilityGoal: 'maximize',
      targetValue: resp?.mean !== undefined ? resp.mean.toFixed(2) : '',
      lowerBound: resp?.min !== undefined ? resp.min.toFixed(2) : '',
      upperBound: resp?.max !== undefined ? resp.max.toFixed(2) : '',
      factorSettings: settings,
    };
  }, []);

  const [doeConfig, setDoeConfig] = useState<DoeConfig>(() =>
    buildDoeDefaultsForDataset(
      BUILTIN_DATASETS.find((d) => d.id === 'doe_ccd_yield') ?? BUILTIN_DATASETS[0]
    )
  );

  const buildRelDefaultsForDataset = useCallback(
    (ds: Dataset): ReliabilityConfig => {
      if (ds.id === 'capacitor_alt') {
        return {
          timeCol: 'hours',
          censorCol: 'status',
          groupCol: 'temp_c',
          dist: 'weibull',
          altModel: 'arrhenius',
          useStressValue: '55',
          confLevel: 0.95,
          censoredCode: 'Censored',
        };
      }
      const numCols = ds.columns.filter((c) => c.modelingType === 'continuous');
      const catCols = ds.columns.filter((c) => c.modelingType === 'categorical');
      const statusCandidate = catCols.find((c) =>
        /status|censor|event|fail/i.test(c.name)
      );
      const groupCandidate = catCols.find(
        (c) => c.name !== statusCandidate?.name
      );
      return {
        timeCol: numCols[0]?.name ?? null,
        censorCol: statusCandidate?.name ?? null,
        groupCol: groupCandidate?.name ?? null,
        dist: 'weibull',
        altModel: 'none',
        useStressValue: '25',
        confLevel: 0.95,
        censoredCode: 'Censored',
      };
    },
    []
  );

  const [relConfig, setRelConfig] = useState<ReliabilityConfig>(() =>
    buildRelDefaultsForDataset(
      BUILTIN_DATASETS.find((d) => d.id === 'capacitor_alt') ?? BUILTIN_DATASETS[0]
    )
  );

  const buildMvDefaultsForDataset = useCallback(
    (ds: Dataset): MultiVariConfig => {
      if (ds.id === 'wafer_multivari') {
        return {
          measureCol: 'thickness_nm',
          level1Col: 'lot',
          level2Col: 'cavity',
          level3Col: 'part',
        };
      }
      const numCols = ds.columns.filter((c) => c.modelingType === 'continuous');
      const catCols = ds.columns.filter((c) => c.modelingType === 'categorical');
      return {
        measureCol: numCols[0]?.name ?? null,
        level1Col: catCols[0]?.name ?? null,
        level2Col: catCols[1]?.name ?? null,
        level3Col: catCols[2]?.name ?? null,
      };
    },
    []
  );

  const [mvConfig, setMvConfig] = useState<MultiVariConfig>(() =>
    buildMvDefaultsForDataset(
      BUILTIN_DATASETS.find((d) => d.id === 'wafer_multivari') ?? BUILTIN_DATASETS[0]
    )
  );

  const buildMcDefaultsForDataset = useCallback((ds: Dataset): McSimConfig => {
    const numCols = ds.columns.filter((c) => c.modelingType === 'continuous');
    if (ds.id === 'penguins') {
      const bill = ds.columns.find((c) => c.name === 'bill_length_mm');
      const flipper = ds.columns.find((c) => c.name === 'flipper_length_mm');
      const depth = ds.columns.find((c) => c.name === 'bill_depth_mm');
      const factors: McFactorConfig[] = [flipper, bill, depth]
        .filter((c): c is NonNullable<typeof c> => Boolean(c))
        .map((c) => ({
          id: `f-${c.name}`,
          name: c.name,
          dist: 'normal',
          param1: Number((c.mean ?? 0).toFixed(2)),
          param2: Number(Math.max(0.1, c.sd ?? 1).toFixed(2)),
          param3: Number((c.mean ?? 0).toFixed(2)),
        }));
      return {
        mode: 'dataset_model',
        responseCol: 'body_mass_g',
        predictorCols: factors.map((f) => f.name),
        formula: 'x1 + x2 - x3',
        nTrials: 5000,
        seed: 1234,
        includeResidualNoise: true,
        factors,
        lsl: '2800',
        usl: '5800',
      };
    }

    const response = numCols[0];
    const predictors = numCols.slice(1, 4);
    const factors: McFactorConfig[] = predictors.map((c) => ({
      id: `f-${c.name}`,
      name: c.name,
      dist: 'normal',
      param1: Number((c.mean ?? 0).toFixed(3)),
      param2: Number(Math.max(0.01, c.sd ?? 1).toFixed(3)),
      param3: Number((c.mean ?? 0).toFixed(3)),
    }));

    return {
      mode: predictors.length > 0 ? 'dataset_model' : 'custom_formula',
      responseCol: response?.name ?? null,
      predictorCols: predictors.map((c) => c.name),
      formula: 'x1 + x2 - x3',
      nTrials: 5000,
      seed: 1234,
      includeResidualNoise: true,
      factors,
      lsl:
        response?.mean !== undefined && response?.sd !== undefined
          ? (response.mean - 2.5 * response.sd).toFixed(2)
          : '',
      usl:
        response?.mean !== undefined && response?.sd !== undefined
          ? (response.mean + 2.5 * response.sd).toFixed(2)
          : '',
    };
  }, []);

  const [mcConfig, setMcConfig] = useState<McSimConfig>(() =>
    buildMcDefaultsForDataset(BUILTIN_DATASETS[0])
  );

  const [packageConfig, setPackageConfig] = useState<RPackageConfig>({
    packageName: 'engstat',
    title: 'Interactive Drag-and-Drop Exploratory Data Analysis & SQC',
    version: '0.1.0',
    description:
      'Provides an interactive engineering statistics workbench with Graph Builder, SPC and capability, DOE/RSM, ANOVA and OLS regression, bootstrap and permutation resampling, clustering diagnostics, reliability, and variance components Shiny modules.',
    authorFirst: 'Data',
    authorLast: 'Scientist',
    authorEmail: 'maintainer@example.com',
    license: 'MIT',
    includeRStudioAddin: true,
    includeLinkedBrushing: true,
    includeCodeExporter: true,
    includeQccSpc: true,
    includeMsaGageRr: true,
    includeDistCapability: true,
    includeDoeRsm: true,
    includeReliability: true,
    includeMultiVari: true,
    includeMonteCarlo: true,
    includeTests: true,
  });

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === activeDatasetId) ?? datasets[0],
    [datasets, activeDatasetId]
  );

  const applySpcDefaultsForDataset = useCallback((ds: Dataset) => {
    const presetSpc = DEFAULT_SPC_BY_DATASET[ds.id];
    if (presetSpc) {
      setSpcConfig(presetSpc);
      return;
    }
    const numCols = ds.columns.filter((c) => c.modelingType === 'continuous');
    const catCols = ds.columns.filter((c) => c.modelingType === 'categorical');
    const firstNum = numCols[0];
    setSpcConfig({
      measurementCol: firstNum?.name ?? null,
      subgroupCol: catCols[0]?.name ?? null,
      sizeCol: null,
      chartType: catCols.length > 0 ? 'xbar' : 'xbar.one',
      phase1End: Math.max(2, Math.floor(ds.rows.length * 0.6)),
      nsigmas: 3,
      ewmaLambda: 0.2,
      cusumDecisionInterval: 5,
      cusumSeShift: 1,
      lsl:
        firstNum?.mean !== undefined && firstNum?.sd !== undefined
          ? (firstNum.mean - 3 * firstNum.sd).toFixed(2)
          : '',
      target: firstNum?.mean !== undefined ? firstNum.mean.toFixed(2) : '',
      usl:
        firstNum?.mean !== undefined && firstNum?.sd !== undefined
          ? (firstNum.mean + 3 * firstNum.sd).toFixed(2)
          : '',
      showCapability: true,
    });
  }, []);

  const handleSelectDataset = useCallback(
    (id: string) => {
      setActiveDatasetId(id);
      setSelectedIndices(new Set());
      setUploadError(null);
      const preset = DEFAULT_ZONES_BY_DATASET[id];
      const target = datasets.find((d) => d.id === id);
      if (target) {
        applySpcDefaultsForDataset(target);
        setMsaConfig(buildMsaDefaultsForDataset(target));
        setDistConfig(buildDistDefaultsForDataset(target));
        setDoeConfig(buildDoeDefaultsForDataset(target));
        setRelConfig(buildRelDefaultsForDataset(target));
        setMvConfig(buildMvDefaultsForDataset(target));
        setMcConfig(buildMcDefaultsForDataset(target));
      }

      if (preset) {
        setZones(preset);
        setGeom(
          id === 'penguins' || id === 'mtcars'
            ? 'smooth'
            : id === 'pistonrings'
            ? 'line'
            : id === 'doe_ccd_yield'
            ? 'contour'
            : 'auto'
        );
      } else if (target) {
        const numCols = target.columns.filter(
          (c) => c.modelingType === 'continuous'
        );
        const catCols = target.columns.filter(
          (c) => c.modelingType === 'categorical'
        );
        setZones({
          x: numCols[0]?.name ?? target.columns[0]?.name ?? null,
          y: numCols[1]?.name ?? target.columns[1]?.name ?? null,
          z: null,
          color: catCols[0]?.name ?? null,
          size: null,
          shape: null,
          facetX: null,
          facetY: null,
        });
        setGeom('auto');
      }
    },
    [
      datasets,
      applySpcDefaultsForDataset,
      buildMsaDefaultsForDataset,
      buildDistDefaultsForDataset,
      buildDoeDefaultsForDataset,
      buildRelDefaultsForDataset,
      buildMvDefaultsForDataset,
      buildMcDefaultsForDataset,
    ]
  );

  const handleUploadCsv = useCallback(async (file: File) => {
    setUploadError(null);
    try {
      const text = await file.text();
      const parsed = parseCsvToDataset(file.name, text);
      setDatasets((prev) => [parsed, ...prev]);
      setActiveDatasetId(parsed.id);
      setSelectedIndices(new Set());
      applySpcDefaultsForDataset(parsed);
      setMsaConfig(buildMsaDefaultsForDataset(parsed));
      setDistConfig(buildDistDefaultsForDataset(parsed));
      setDoeConfig(buildDoeDefaultsForDataset(parsed));
      setRelConfig(buildRelDefaultsForDataset(parsed));
      setMvConfig(buildMvDefaultsForDataset(parsed));
      setMcConfig(buildMcDefaultsForDataset(parsed));

      const numCols = parsed.columns.filter(
        (c) => c.modelingType === 'continuous'
      );
      const catCols = parsed.columns.filter(
        (c) => c.modelingType === 'categorical'
      );
      setZones({
        x: numCols[0]?.name ?? parsed.columns[0]?.name ?? null,
        y: numCols[1]?.name ?? parsed.columns[1]?.name ?? null,
        z: null,
        color: catCols[0]?.name ?? null,
        size: null,
        shape: null,
        facetX: null,
        facetY: null,
      });
      setGeom('auto');
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to parse CSV file.'
      );
    }
  }, [
    applySpcDefaultsForDataset,
    buildMsaDefaultsForDataset,
    buildDistDefaultsForDataset,
    buildDoeDefaultsForDataset,
    buildRelDefaultsForDataset,
    buildMvDefaultsForDataset,
    buildMcDefaultsForDataset,
  ]);

  const handleAssignZone = useCallback(
    (zone: DropZoneKey, colName: string | null) => {
      setZones((prev) => ({ ...prev, [zone]: colName }));
    },
    []
  );

  const handleSwapXY = useCallback(() => {
    setZones((prev) => ({ ...prev, x: prev.y, y: prev.x }));
  }, []);

  const handleResetZones = useCallback(() => {
    setZones(EMPTY_ZONES);
    setSelectedIndices(new Set());
  }, []);

  const handleToggleModelingType = useCallback(
    (colName: string) => {
      setDatasets((prev) =>
        prev.map((ds) => {
          if (ds.id !== activeDataset.id) return ds;
          const overrides: Record<string, ModelingType> = {};
          ds.columns.forEach((c) => {
            overrides[c.name] =
              c.name === colName
                ? c.modelingType === 'continuous'
                  ? 'categorical'
                  : 'continuous'
                : c.modelingType;
          });
          return {
            ...ds,
            columns: computeColumnSummaries(ds.rows, overrides),
          };
        })
      );
    },
    [activeDataset.id]
  );

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 nist:bg-[#EFECE6] win95:bg-[#C0C0C0]">
      {/* Top Bar Contract: 3 clean zones (Brand, Nav Links, 1 Primary CTA) */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-6 border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900 nist:border-slate-500 nist:bg-[#F7F6F2] win95:h-11 win95:border-[#808080] win95:bg-[#000080] win95:px-3">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('builder');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 nist:font-mono nist:text-[#003366] win95:text-sm win95:text-white whitespace-nowrap shrink-0"
        >
          engstat
        </a>

        <nav
          aria-label="Workspace Views"
          className="flex max-w-[58vw] items-center gap-3 overflow-x-auto text-sm font-medium nist:font-mono nist:text-xs win95:gap-2 win95:text-xs"
        >
          <button
            type="button"
            onClick={() => setActiveTab('builder')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 win95:border-b-0 win95:px-2.5 win95:py-1 ${
              activeTab === 'builder'
                ? 'border-blue-700 text-slate-900 dark:border-blue-400 dark:text-white nist:border-[#003366] nist:text-[#003366] win95:bg-[#C0C0C0] win95:text-black win95:font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 nist:text-slate-700 nist:hover:text-[#003366] win95:bg-[#DFDFDF] win95:text-black'
            }`}
          >
            Graph Builder
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('spc');
              setQualitySubTab('qcc');
              if (activeDatasetId === 'penguins') {
                handleSelectDataset('pistonrings');
              }
            }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 win95:border-b-0 win95:px-2.5 win95:py-1 ${
              activeTab === 'spc'
                ? 'border-blue-700 text-slate-900 dark:border-blue-400 dark:text-white nist:border-[#003366] nist:text-[#003366] win95:bg-[#C0C0C0] win95:text-black win95:font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 nist:text-slate-700 nist:hover:text-[#003366] win95:bg-[#DFDFDF] win95:text-black'
            }`}
          >
            SPC &amp; Capability
          </button>
          <button type="button" onClick={() => { setActiveTab('spc'); setQualitySubTab('doe'); }} className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 win95:border-b-0 win95:px-2.5 win95:py-1 ${activeTab === 'spc' && qualitySubTab === 'doe' || activeTab === 'analysis' && analysisTab === 'anova' ? 'border-blue-700 text-slate-900 nist:border-[#003366] win95:bg-[#C0C0C0] win95:text-black win95:font-bold' : 'border-transparent text-slate-500 hover:text-slate-900 win95:bg-[#DFDFDF] win95:text-black'}`}>DOE &amp; Modeling</button>
          <button type="button" onClick={() => { setActiveTab('spc'); setQualitySubTab('rel'); if (activeDatasetId !== 'capacitor_alt') handleSelectDataset('capacitor_alt'); }} className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 win95:border-b-0 win95:px-2.5 win95:py-1 ${activeTab === 'spc' && qualitySubTab === 'rel' ? 'border-blue-700 text-slate-900 nist:border-[#003366] win95:bg-[#C0C0C0] win95:text-black win95:font-bold' : 'border-transparent text-slate-500 hover:text-slate-900 win95:bg-[#DFDFDF] win95:text-black'}`}>Reliability</button>
          <button
            type="button"
            onClick={() => { setAnalysisTab('resampling'); setActiveTab('analysis'); }}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 win95:border-b-0 win95:px-2.5 win95:py-1 ${
              activeTab === 'mc' || activeTab === 'analysis' && analysisTab === 'resampling'
                ? 'border-blue-700 text-slate-900 dark:border-blue-400 dark:text-white nist:border-[#003366] nist:text-[#003366] win95:bg-[#C0C0C0] win95:text-black win95:font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 nist:text-slate-700 nist:hover:text-[#003366] win95:bg-[#DFDFDF] win95:text-black'
            }`}
          >
            Simulation &amp; Resampling
          </button>
          <button type="button" onClick={() => { setActiveTab('spc'); setQualitySubTab('mv'); if (activeDatasetId !== 'wafer_multivari') handleSelectDataset('wafer_multivari'); }} className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${activeTab === 'spc' && qualitySubTab === 'mv' || activeTab === 'analysis' && analysisTab === 'clustering' ? 'border-blue-700 text-slate-900' : 'border-transparent text-slate-500'}`}>Multivariate / Clustering</button>
          <button
            type="button"
            onClick={() => setActiveTab('table')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 win95:border-b-0 win95:px-2.5 win95:py-1 ${
              activeTab === 'table'
                ? 'border-blue-700 text-slate-900 dark:border-blue-400 dark:text-white nist:border-[#003366] nist:text-[#003366] win95:bg-[#C0C0C0] win95:text-black win95:font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 nist:text-slate-700 nist:hover:text-[#003366] win95:bg-[#DFDFDF] win95:text-black'
            }`}
          >
            Data Table
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('package')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 win95:border-b-0 win95:px-2.5 win95:py-1 ${
              activeTab === 'package'
                ? 'border-blue-700 text-slate-900 dark:border-blue-400 dark:text-white nist:border-[#003366] nist:text-[#003366] win95:bg-[#C0C0C0] win95:text-black win95:font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 nist:text-slate-700 nist:hover:text-[#003366] win95:bg-[#DFDFDF] win95:text-black'
            }`}
          >
            R Package Builder
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => downloadRPackageZip(packageConfig)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500 nist:rounded-none nist:bg-[#003366] nist:hover:bg-[#002244] win95:rounded-none win95:bg-[#C0C0C0] win95:text-black win95:py-1 win95:px-3"
          >
            <Download className="h-3.5 w-3.5" />
            Download R Package
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex flex-1 min-h-0 flex-col lg:flex-row overflow-hidden">
        {activeTab !== 'package' && (
          <VariableSidebar
            datasets={datasets}
            activeDataset={activeDataset}
            onSelectDataset={handleSelectDataset}
            onUploadCsv={handleUploadCsv}
            uploadError={uploadError}
            zones={
              activeTab === 'spc'
                ? qualitySubTab === 'qcc'
                  ? {
                      x: spcConfig.subgroupCol,
                      y: spcConfig.measurementCol,
                      z: null,
                      color: null,
                      size: spcConfig.sizeCol,
                      shape: null,
                      facetX: null,
                      facetY: null,
                    }
                  : qualitySubTab === 'dist'
                  ? {
                      x: null,
                      y: distConfig.measureCol,
                      z: null,
                      color: null,
                      size: null,
                      shape: null,
                      facetX: null,
                      facetY: null,
                    }
                  : qualitySubTab === 'msa'
                  ? {
                      x: msaConfig.partCol,
                      y:
                        msaConfig.mode === 'attribute'
                          ? msaConfig.ratingCol
                          : msaConfig.measureCol,
                      z: null,
                      color: msaConfig.operatorCol,
                      size: null,
                      shape: msaConfig.referenceCol,
                      facetX: null,
                      facetY: null,
                    }
                  : qualitySubTab === 'doe'
                  ? {
                      x: doeConfig.factorCols[0] ?? null,
                      y: doeConfig.responseCol,
                      z: null,
                      color: doeConfig.factorCols[1] ?? null,
                      size: doeConfig.factorCols[2] ?? null,
                      shape: doeConfig.factorCols[3] ?? null,
                      facetX: null,
                      facetY: null,
                    }
                  : qualitySubTab === 'rel'
                  ? {
                      x: null,
                      y: relConfig.timeCol,
                      z: null,
                      color: relConfig.groupCol,
                      size: null,
                      shape: relConfig.censorCol,
                      facetX: null,
                      facetY: null,
                    }
                  : {
                      x: mvConfig.level1Col,
                      y: mvConfig.measureCol,
                      z: null,
                      color: mvConfig.level2Col,
                      size: null,
                      shape: null,
                      facetX: mvConfig.level3Col,
                      facetY: null,
                    }
                : activeTab === 'mc'
                ? {
                    x: mcConfig.predictorCols[0] ?? null,
                    y: mcConfig.responseCol,
                    z: null,
                    color: mcConfig.predictorCols[1] ?? null,
                    size: mcConfig.predictorCols[2] ?? null,
                    shape: null,
                    facetX: null,
                    facetY: null,
                  }
                : zones
            }
            onAssignZone={(zone, col) => {
              if (activeTab === 'spc') {
                if (qualitySubTab === 'qcc') {
                  if (zone === 'y') setSpcConfig((p) => ({ ...p, measurementCol: col }));
                  if (zone === 'x') setSpcConfig((p) => ({ ...p, subgroupCol: col }));
                  if (zone === 'size') setSpcConfig((p) => ({ ...p, sizeCol: col }));
                } else if (qualitySubTab === 'dist') {
                  if (zone === 'y' || zone === 'x') {
                    setDistConfig((p) => ({ ...p, measureCol: col }));
                  }
                } else if (qualitySubTab === 'msa') {
                  if (zone === 'x') setMsaConfig((p) => ({ ...p, partCol: col }));
                  if (zone === 'color') setMsaConfig((p) => ({ ...p, operatorCol: col }));
                  if (zone === 'y') {
                    setMsaConfig((p) =>
                      p.mode === 'attribute'
                        ? { ...p, ratingCol: col }
                        : { ...p, measureCol: col }
                    );
                  }
                  if (zone === 'shape') setMsaConfig((p) => ({ ...p, referenceCol: col }));
                } else if (qualitySubTab === 'doe') {
                  if (zone === 'y') {
                    setDoeConfig((p) => ({
                      ...p,
                      responseCol: col,
                      factorCols: p.factorCols.filter((f) => f !== col),
                    }));
                  } else if (col) {
                    setDoeConfig((p) => {
                      if (p.responseCol === col || p.factorCols.includes(col)) return p;
                      const nextFactors = [...p.factorCols, col].slice(0, 4);
                      const colObj = activeDataset.columns.find((c) => c.name === col);
                      return {
                        ...p,
                        factorCols: nextFactors,
                        factorSettings: {
                          ...p.factorSettings,
                          [col]: Number((colObj?.mean ?? 0).toFixed(2)),
                        },
                      };
                    });
                  }
                } else if (qualitySubTab === 'rel') {
                  if (zone === 'y') setRelConfig((p) => ({ ...p, timeCol: col }));
                  if (zone === 'shape') setRelConfig((p) => ({ ...p, censorCol: col }));
                  if (zone === 'color' || zone === 'x') setRelConfig((p) => ({ ...p, groupCol: col }));
                } else {
                  if (zone === 'y') setMvConfig((p) => ({ ...p, measureCol: col }));
                  if (zone === 'x') setMvConfig((p) => ({ ...p, level1Col: col }));
                  if (zone === 'color') setMvConfig((p) => ({ ...p, level2Col: col }));
                  if (zone === 'facetX') setMvConfig((p) => ({ ...p, level3Col: col }));
                }
              } else if (activeTab === 'mc') {
                if (zone === 'y') {
                  setMcConfig((p) => ({
                    ...p,
                    responseCol: col,
                    predictorCols: p.predictorCols.filter((x) => x !== col),
                  }));
                } else if (col) {
                  const colObj = activeDataset.columns.find((c) => c.name === col);
                  if (colObj?.modelingType === 'continuous') {
                    setMcConfig((p) => {
                      if (p.responseCol === col || p.predictorCols.includes(col)) return p;
                      const mean = Number((colObj.mean ?? 0).toFixed(3));
                      const sd = Number(Math.max(0.01, colObj.sd ?? 1).toFixed(3));
                      const hasFactor = p.factors.some((f) => f.name === col);
                      return {
                        ...p,
                        predictorCols: [...p.predictorCols, col],
                        factors: hasFactor
                          ? p.factors
                          : [
                              ...p.factors,
                              {
                                id: `f-${col}`,
                                name: col,
                                dist: 'normal',
                                param1: mean,
                                param2: sd,
                                param3: mean,
                              },
                            ],
                      };
                    });
                  }
                }
              } else {
                handleAssignZone(zone, col);
              }
            }}
            onToggleModelingType={handleToggleModelingType}
            onDragStartVariable={(col) => setDraggingVariable(col)}
            onDragEndVariable={() => setDraggingVariable(null)}
          />
        )}

        {activeTab === 'builder' && (
          <GraphBuilderCanvas
            dataset={activeDataset}
            zones={zones}
            onAssignZone={handleAssignZone}
            onSwapXY={handleSwapXY}
            onResetZones={handleResetZones}
            geom={geom}
            onChangeGeom={setGeom}
            options={options}
            onChangeOptions={setOptions}
            selectedIndices={selectedIndices}
            onSelectIndices={setSelectedIndices}
            draggingVariable={draggingVariable}
            uiTheme={uiTheme}
            onChangeTheme={setUiTheme}
            onOpenNistHandbook={() => handleOpenNistHandbook('eda')}
          />
        )}

        {activeTab === 'spc' && (
          <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
            {/* Quality & Engineering Studio Sub-Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-100/80 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/90 nist:border-slate-500 nist:bg-[#E4E0D8] win95:border-[#808080] win95:bg-[#C0C0C0]">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <button type="button" onClick={() => { setAnalysisTab('anova'); setActiveTab('analysis'); }} className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-white/60">ANOVA &amp; Linear Regression</button>
                <button type="button" onClick={() => { setAnalysisTab('resampling'); setActiveTab('analysis'); }} className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-white/60">Bootstrap &amp; Permutation</button>
                <button type="button" onClick={() => { setAnalysisTab('clustering'); setActiveTab('analysis'); }} className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-white/60">Clustering</button>
                <button
                  type="button"
                  onClick={() => {
                    setQualitySubTab('qcc');
                    if (
                      activeDatasetId !== 'pistonrings' &&
                      activeDatasetId !== 'orangejuice'
                    ) {
                      handleSelectDataset('pistonrings');
                    }
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 nist:rounded-none win95:rounded-none ${
                    qualitySubTab === 'qcc'
                      ? 'bg-white text-blue-800 border border-slate-200 dark:bg-slate-800 dark:text-blue-300 dark:border-slate-700 nist:bg-[#003366] nist:text-white nist:border-[#003366] win95:bg-[#000080] win95:text-white'
                      : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100 nist:text-slate-800 win95:bg-[#C0C0C0] win95:text-black'
                  }`}
                >
                  Control Charts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQualitySubTab('dist');
                    if (
                      activeDatasetId === 'penguins' ||
                      activeDatasetId === 'gage_rr_shaft' ||
                      activeDatasetId === 'attr_inspection' ||
                      activeDatasetId === 'orangejuice' ||
                      activeDatasetId === 'capacitor_alt' ||
                      activeDatasetId === 'wafer_multivari'
                    ) {
                      handleSelectDataset('wafer_flatness');
                    }
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 nist:rounded-none win95:rounded-none ${
                    qualitySubTab === 'dist'
                      ? 'bg-white text-blue-800 border border-slate-200 dark:bg-slate-800 dark:text-blue-300 dark:border-slate-700 nist:bg-[#003366] nist:text-white nist:border-[#003366] win95:bg-[#000080] win95:text-white'
                      : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100 nist:text-slate-800 win95:bg-[#C0C0C0] win95:text-black'
                  }`}
                >
                  Dist. Capability
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQualitySubTab('msa');
                    if (
                      activeDatasetId !== 'gage_rr_shaft' &&
                      activeDatasetId !== 'attr_inspection'
                    ) {
                      handleSelectDataset('gage_rr_shaft');
                    }
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 nist:rounded-none win95:rounded-none ${
                    qualitySubTab === 'msa'
                      ? 'bg-white text-blue-800 border border-slate-200 dark:bg-slate-800 dark:text-blue-300 dark:border-slate-700 nist:bg-[#003366] nist:text-white nist:border-[#003366] win95:bg-[#000080] win95:text-white'
                      : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100 nist:text-slate-800 win95:bg-[#C0C0C0] win95:text-black'
                  }`}
                >
                  MSA (Gage R&amp;R)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQualitySubTab('doe');
                    if (
                      activeDatasetId !== 'doe_ccd_yield' &&
                      activeDatasetId !== 'doe_fractional' &&
                      !activeDatasetId.startsWith('doe_gen_')
                    ) {
                      handleSelectDataset('doe_ccd_yield');
                    }
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 nist:rounded-none win95:rounded-none ${
                    qualitySubTab === 'doe'
                      ? 'bg-white text-blue-800 border border-slate-200 dark:bg-slate-800 dark:text-blue-300 dark:border-slate-700 nist:bg-[#003366] nist:text-white nist:border-[#003366] win95:bg-[#000080] win95:text-white'
                      : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100 nist:text-slate-800 win95:bg-[#C0C0C0] win95:text-black'
                  }`}
                >
                  DOE &amp; RSM
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQualitySubTab('rel');
                    if (activeDatasetId !== 'capacitor_alt') {
                      handleSelectDataset('capacitor_alt');
                    }
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 nist:rounded-none win95:rounded-none ${
                    qualitySubTab === 'rel'
                      ? 'bg-white text-blue-800 border border-slate-200 dark:bg-slate-800 dark:text-blue-300 dark:border-slate-700 nist:bg-[#003366] nist:text-white nist:border-[#003366] win95:bg-[#000080] win95:text-white'
                      : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100 nist:text-slate-800 win95:bg-[#C0C0C0] win95:text-black'
                  }`}
                >
                  Reliability
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQualitySubTab('mv');
                    if (activeDatasetId !== 'wafer_multivari') {
                      handleSelectDataset('wafer_multivari');
                    }
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 nist:rounded-none win95:rounded-none ${
                    qualitySubTab === 'mv'
                      ? 'bg-white text-blue-800 border border-slate-200 dark:bg-slate-800 dark:text-blue-300 dark:border-slate-700 nist:bg-[#003366] nist:text-white nist:border-[#003366] win95:bg-[#000080] win95:text-white'
                      : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100 nist:text-slate-800 win95:bg-[#C0C0C0] win95:text-black'
                  }`}
                >
                  Multi-Vari &amp; VCA
                </button>
              </div>

              <ThemeSwitcher
                uiTheme={uiTheme}
                onChangeTheme={setUiTheme}
                onOpenNistHandbook={() =>
                  handleOpenNistHandbook(
                    qualitySubTab === 'qcc'
                      ? 'spc'
                      : qualitySubTab === 'rel'
                      ? 'reliability'
                      : qualitySubTab === 'mv'
                      ? 'vca'
                      : qualitySubTab
                  )
                }
              />
            </div>

            {qualitySubTab === 'qcc' && (
              <ControlChartsView
                dataset={activeDataset}
                config={spcConfig}
                onChangeConfig={setSpcConfig}
                draggingVariable={draggingVariable}
                onLoadSpcPreset={(id) => handleSelectDataset(id)}
                uiTheme={uiTheme}
                onChangeTheme={setUiTheme}
                hideThemeSwitcher
              />
            )}

            {qualitySubTab === 'dist' && (
              <DistCapabilityView
                dataset={activeDataset}
                config={distConfig}
                onChangeConfig={setDistConfig}
                draggingVariable={draggingVariable}
                onLoadPreset={(id) => handleSelectDataset(id)}
                uiTheme={uiTheme}
              />
            )}

            {qualitySubTab === 'msa' && (
              <MsaView
                dataset={activeDataset}
                config={msaConfig}
                onChangeConfig={setMsaConfig}
                draggingVariable={draggingVariable}
                onLoadMsaPreset={(id) => handleSelectDataset(id)}
                uiTheme={uiTheme}
              />
            )}

            {qualitySubTab === 'doe' && (
              <DoeView
                dataset={activeDataset}
                config={doeConfig}
                onChangeConfig={setDoeConfig}
                draggingVariable={draggingVariable}
                onLoadDoePreset={(id) => handleSelectDataset(id)}
                onLoadGeneratedDataset={(generatedDs, nextDoeCfg) => {
                  setDatasets((prev) => [
                    generatedDs,
                    ...prev.filter((d) => d.id !== generatedDs.id),
                  ]);
                  setActiveDatasetId(generatedDs.id);
                  setDoeConfig(nextDoeCfg);
                }}
                onSendToMonteCarlo={(mcFromDoe) => {
                  setMcConfig(mcFromDoe);
                  setActiveTab('mc');
                }}
                uiTheme={uiTheme}
              />
            )}

            {qualitySubTab === 'rel' && (
              <ReliabilityView
                dataset={activeDataset}
                config={relConfig}
                onChangeConfig={setRelConfig}
                draggingVariable={draggingVariable}
                onLoadPreset={(id) => handleSelectDataset(id)}
                uiTheme={uiTheme}
              />
            )}

            {qualitySubTab === 'mv' && (
              <MultiVariView
                dataset={activeDataset}
                config={mvConfig}
                onChangeConfig={setMvConfig}
                draggingVariable={draggingVariable}
                onLoadPreset={(id) => handleSelectDataset(id)}
                uiTheme={uiTheme}
              />
            )}
          </div>
        )}

        {activeTab === 'mc' && (
          <MonteCarloView
            dataset={activeDataset}
            config={mcConfig}
            onChangeConfig={setMcConfig}
            draggingVariable={draggingVariable}
            uiTheme={uiTheme}
            onChangeTheme={setUiTheme}
            onOpenNistHandbook={() => handleOpenNistHandbook('spc')}
          />
        )}

        {activeTab === 'analysis' && <AnalysisModulesView key={`${analysisTab}-${activeDataset.id}`} dataset={activeDataset} initialTab={analysisTab} onShowMonteCarlo={() => setActiveTab('mc')} draggingVariable={draggingVariable} />}

        {activeTab === 'table' && (
          <DataTableBrushing
            dataset={activeDataset}
            selectedIndices={selectedIndices}
            onSelectIndices={setSelectedIndices}
            uiTheme={uiTheme}
            onChangeTheme={setUiTheme}
            onOpenNistHandbook={() => handleOpenNistHandbook('eda')}
          />
        )}

        {activeTab === 'package' && (
          <PackageBuilderView
            config={packageConfig}
            onChangeConfig={setPackageConfig}
            uiTheme={uiTheme}
            onChangeTheme={setUiTheme}
            onOpenNistHandbook={() => handleOpenNistHandbook('eda')}
          />
        )}
      </main>

      <NistReferenceDrawer
        open={nistDrawerOpen}
        initialTopic={nistTopic}
        onClose={() => setNistDrawerOpen(false)}
      />
    </div>
  );
}
