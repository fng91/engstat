import { RPackageConfig } from '../types/eda';

export const DEFAULT_R_PACKAGE_CONFIG: RPackageConfig = {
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
};

