# engstat

Provides an interactive engineering statistics workbench with Graph Builder, SPC and capability, DOE/RSM, ANOVA and OLS regression, bootstrap and permutation resampling, clustering diagnostics, reliability, and variance components Shiny modules.

## Installation

```r
# Install CRAN dependencies
install.packages(c("shiny", "bslib", "ggplot2", "plotly", "sortable", "rlang", "DT", "MASS", "boot", "car", "cluster", "remotes", "SixSigma", "irr", "fitdistrplus", "goftest", "FrF2", "rsm", "survival", "VCA", "lme4"))

# Install latest qcc from GitHub (luca-scr/qcc v3+)
remotes::install_github("luca-scr/qcc")

# Install engstat locally from this folder
devtools::install_local(".")
```

## Quick Start

```r
library(engstat)

# Explore any data.frame with JMP-style drag-and-drop
launch_eda(mtcars)
launch_eda(palmerpenguins::penguins)

# Launch with qcc::pistonrings for control charts & capability
data(pistonrings, package = "qcc")
launch_eda(pistonrings)
```

## Features

- **Drag-and-Drop Aesthetics**: Drop columns into `X`, `Y`, `Z`, `Color`, `Size`, `Shape`, `Group X`, and `Group Y` zones powered by `sortable`.
- **3D & Contour Response Surfaces**: Build interactive `scatter3d` point clouds, quadratic RSM or 2D KDE `surface` meshes, and filled `contour` plots directly from Graph Builder.
- **Summary Statistics (SE & Confidence Intervals)**: Exact Student's `t` confidence intervals (`90%`, `95%`, `99%`), Standard Error (`SE = SD / sqrt(n)`), and grouped descriptive tables via `compute_summary_stats()`.
- **Automatic Geometry Inference**: Automatically chooses scatter, boxplot, bar, or histogram based on column types—or override with 13 `ggplot2` & `plotly` geoms.
- **Interactive Plotly Engine**: Built on `plotly::ggplotly()` with hover tooltips, zoom/pan, and lasso selection.
- **Control Charts & Process Capability (`luca-scr/qcc`)**: Interactive Shewhart (`xbar`, `R`, `S`, `xbar.one`, `p`, `np`, `c`, `u`), `ewma()`, and `cusum()` charts with Phase I/II splits and `processCapability()` indices (`Cp`, `Cpk`, `Cpm`).
- **Measurement System Analysis (`SixSigma` & `irr`)**: Crossed and Nested ANOVA Gage R&R (`%Contribution`, `%StudyVar`, `%Tolerance`, `ndc`) and Attribute Agreement Kappa analysis.
- **Distribution Fitting & Non-Normal Capability (`fitdistrplus` & `MASS`)**: Compare Normal, LogNormal, Weibull, Gamma, and Exponential fits (`AIC`, `BIC`, Anderson-Darling `A^2`) alongside ISO 22514 quantile `Pp`/`Ppk` and Box-Cox transformations.
- **DOE & Response Surface Profiler (`FrF2` & `rsm`)**: Generate $2^k$, $2^{k-p}$ fractional factorials, CCD, and Box-Behnken designs with alias/resolution inspection, Pareto/Half-Normal effects, and Desirability optimization.
- **Reliability & Accelerated Life Testing (`survival`)**: Censored Weibull & LogNormal MLE (`survreg`), $B_{10}/B_{50}$ life confidence bounds, hazard rates, and Arrhenius/IPL extrapolation.
- **Multi-Vari & Variance Components (`VCA` & `lme4`)**: Hierarchical Multi-Vari diagnostics and nested REML variance component percentages.
- **Linked Brushing**: Selecting points in the Plotly canvas filters the linked `DT` data table.
- **Reproducible R Script**: Automatically generates clean `ggplot2` + `plotly` code you can copy into Quarto or R Markdown.
- **RStudio Addin**: Choose any data frame currently in `.GlobalEnv` from the Addins menu, then launch the workbench in the RStudio viewer.

