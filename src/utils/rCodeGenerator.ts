import JSZip from 'jszip';
import {
  Dataset,
  DropZones,
  PlotGeom,
  PlotOptions,
  RPackageConfig,
  RPackageFile,
} from '../types/eda';
import { resolveEffectiveGeom } from './plotlyBuilder';

export function generateLiveRCode(
  dataset: Dataset,
  zones: DropZones,
  geom: PlotGeom,
  options: PlotOptions
): string {
  const colMap = new Map(dataset.columns.map((c) => [c.name, c]));
  const effectiveGeom = resolveEffectiveGeom(geom, zones, colMap);

  const xColObj = zones.x ? colMap.get(zones.x) : undefined;
  const yColObj = zones.y ? colMap.get(zones.y) : undefined;
  const colorColObj = zones.color ? colMap.get(zones.color) : undefined;
  const zVar =
    zones.z ??
    (colorColObj?.modelingType === 'continuous' &&
    (effectiveGeom === 'contour' ||
      effectiveGeom === 'scatter3d' ||
      effectiveGeom === 'surface')
      ? zones.color
      : null);

  const titleStr = options.customTitle.trim()
    ? options.customTitle.trim()
    : `Exploratory Analysis: ${dataset.rObjectName}`;

  if (effectiveGeom === 'scatter3d') {
    const xExpr = zones.x ? `~${zones.x}` : '~NULL';
    const yExpr = zones.y ? `~${zones.y}` : '~NULL';
    const zExpr = zVar ? `~${zVar}` : '~NULL';
    const plotlyArgs = [
      `  ${dataset.rObjectName}`,
      `  x = ${xExpr}`,
      `  y = ${yExpr}`,
      `  z = ${zExpr}`,
      `  type = "scatter3d"`,
      `  mode = "markers"`,
      ...(zones.color && zones.color !== zVar ? [`  color = ~${zones.color}`] : []),
      ...(zones.size ? [`  size = ~${zones.size}`] : []),
      ...(zones.shape ? [`  symbol = ~${zones.shape}`] : []),
      `  marker = list(opacity = ${options.alpha}, size = ${Math.max(4, options.pointSize - 2)})`,
    ];
    return [
      'library(plotly)',
      '',
      'plot_ly(',
      plotlyArgs.join(',\n'),
      ') |>',
      '  layout(',
      `    title = "${titleStr}",`,
      '    scene = list(',
      `      xaxis = list(title = "${zones.x ?? 'X'}"),`,
      `      yaxis = list(title = "${zones.y ?? 'Y'}"),`,
      `      zaxis = list(title = "${zVar ?? 'Z'}")`,
      '    )',
      '  )',
    ].join('\n');
  }

  if (effectiveGeom === 'surface') {
    const xVar = zones.x ?? 'x';
    const yVar = zones.y ?? 'y';
    if (zVar && zones.x && zones.y) {
      const surfaceLines = [
        'library(plotly)',
        '',
        `# Fit 2nd-order Response Surface Model (RSM)`,
        `rsm_fit <- lm(${zVar} ~ ${xVar} + ${yVar} + I(${xVar}^2) + I(${yVar}^2) + ${xVar}:${yVar}, data = ${dataset.rObjectName})`,
        `x_seq <- seq(min(${dataset.rObjectName}$${xVar}, na.rm = TRUE), max(${dataset.rObjectName}$${xVar}, na.rm = TRUE), length.out = 30)`,
        `y_seq <- seq(min(${dataset.rObjectName}$${yVar}, na.rm = TRUE), max(${dataset.rObjectName}$${yVar}, na.rm = TRUE), length.out = 30)`,
        `grid_df <- expand.grid(${xVar} = x_seq, ${yVar} = y_seq)`,
        `z_mat <- matrix(predict(rsm_fit, newdata = grid_df), nrow = length(x_seq), ncol = length(y_seq))`,
        '',
        'p3d <- plot_ly(',
        '  x = x_seq,',
        '  y = y_seq,',
        '  z = t(z_mat),',
        '  type = "surface",',
        `  opacity = ${Math.max(0.55, options.alpha).toFixed(2)},`,
        '  contours = list(z = list(show = TRUE, usecolormap = TRUE, project = list(z = TRUE)))',
        ') |>',
        '  layout(',
        `    title = "${titleStr}",`,
        '    scene = list(',
        `      xaxis = list(title = "${xVar}"),`,
        `      yaxis = list(title = "${yVar}"),`,
        `      zaxis = list(title = "${zVar}")`,
        '    )',
        '  )',
      ];
      if (options.overlayPointsOnBox) {
        surfaceLines.push('');
        surfaceLines.push(
          `p3d <- p3d |> add_markers(data = ${dataset.rObjectName}, x = ~${xVar}, y = ~${yVar}, z = ~${zVar}, marker = list(size = 4))`
        );
      }
      surfaceLines.push('p3d');
      return surfaceLines.join('\n');
    }

    return [
      'library(plotly)',
      'library(MASS)',
      '',
      `kd <- MASS::kde2d(${dataset.rObjectName}$${xVar}, ${dataset.rObjectName}$${yVar}, n = 30)`,
      '',
      'plot_ly(x = kd$x, y = kd$y, z = t(kd$z), type = "surface") |>',
      '  layout(',
      `    title = "${titleStr}",`,
      '    scene = list(',
      `      xaxis = list(title = "${xVar}"),`,
      `      yaxis = list(title = "${yVar}"),`,
      '      zaxis = list(title = "Density")',
      '    )',
      '  )',
    ].join('\n');
  }

  if (effectiveGeom === 'contour' && zones.x && zones.y) {
    const xVar = zones.x;
    const yVar = zones.y;
    const contourLines: string[] = [
      'library(ggplot2)',
      ...(options.wrapWithPlotly ? ['library(plotly)'] : []),
      '',
    ];

    if (zVar) {
      contourLines.push(
        `rsm_fit <- lm(${zVar} ~ ${xVar} + ${yVar} + I(${xVar}^2) + I(${yVar}^2) + ${xVar}:${yVar}, data = ${dataset.rObjectName})`,
        `x_seq <- seq(min(${dataset.rObjectName}$${xVar}, na.rm = TRUE), max(${dataset.rObjectName}$${xVar}, na.rm = TRUE), length.out = 35)`,
        `y_seq <- seq(min(${dataset.rObjectName}$${yVar}, na.rm = TRUE), max(${dataset.rObjectName}$${yVar}, na.rm = TRUE), length.out = 35)`,
        `grid_df <- expand.grid(${xVar} = x_seq, ${yVar} = y_seq)`,
        `grid_df$${zVar} <- predict(rsm_fit, newdata = grid_df)`,
        '',
        `p <- ggplot(grid_df, aes(x = ${xVar}, y = ${yVar}, z = ${zVar})) +`,
        '  geom_contour_filled(bins = 12) +'
      );
      if (options.overlayPointsOnBox) {
        contourLines.push(
          `  geom_point(data = ${dataset.rObjectName}, aes(x = ${xVar}, y = ${yVar}, z = NULL${
            zones.color && zones.color !== zVar ? `, color = ${zones.color}` : ''
          }), alpha = ${options.alpha}, size = ${(options.pointSize / 3).toFixed(1)}) +`
        );
      }
      contourLines.push('  scale_fill_viridis_d() +');
    } else {
      contourLines.push(
        `p <- ggplot(${dataset.rObjectName}, aes(x = ${xVar}, y = ${yVar})) +`,
        '  geom_density_2d_filled(bins = 12) +'
      );
      if (options.overlayPointsOnBox) {
        contourLines.push(
          `  geom_point(${zones.color ? `aes(color = ${zones.color}), ` : ''}alpha = ${options.alpha}, size = ${(options.pointSize / 3).toFixed(1)}) +`
        );
      }
    }

    contourLines.push(`  labs(title = "${titleStr}") +`);
    contourLines.push(
      options.theme === 'theme_nist'
        ? '  theme_bw(base_size = 12)'
        : `  ${options.theme}(base_size = 12)`
    );
    if (options.wrapWithPlotly) {
      contourLines.push('', 'ggplotly(p, source = "engstat_plot")');
    } else {
      contourLines.push('', 'p');
    }
    return contourLines.join('\n');
  }

  const aesParts: string[] = [];
  if (zones.x) {
    aesParts.push(`x = ${zones.x}`);
  } else if (zones.y && effectiveGeom === 'ci') {
    aesParts.push(`x = "${zones.y}"`);
  }
  if (zones.y && effectiveGeom !== 'histogram' && effectiveGeom !== 'density') {
    aesParts.push(`y = ${zones.y}`);
  } else if (!zones.x && zones.y) {
    aesParts.push(`x = ${zones.y}`);
  }
  if (zones.color) {
    if (effectiveGeom === 'bar' || effectiveGeom === 'boxplot' || effectiveGeom === 'violin' || effectiveGeom === 'histogram' || effectiveGeom === 'density') {
      aesParts.push(`fill = ${zones.color}`);
    } else {
      aesParts.push(`color = ${zones.color}`);
    }
  }
  if (zones.size && (effectiveGeom === 'point' || effectiveGeom === 'smooth')) {
    aesParts.push(`size = ${zones.size}`);
  }
  if (zones.shape && effectiveGeom === 'point') {
    aesParts.push(`shape = ${zones.shape}`);
  }

  const lines: string[] = [
    'library(ggplot2)',
    ...(options.wrapWithPlotly ? ['library(plotly)'] : []),
    '',
    `p <- ggplot(${dataset.rObjectName}, aes(${aesParts.join(', ')})) +`,
  ];

  // Geom layer
  const hasCatNumPair =
    Boolean(xColObj && yColObj) &&
    ((xColObj?.modelingType === 'categorical' && yColObj?.modelingType === 'continuous') ||
      (xColObj?.modelingType === 'continuous' && yColObj?.modelingType === 'categorical'));

  const emitSummaryLayer = (geomType: 'errorbar' | 'pointrange') => {
    const posArg = geomType === 'errorbar' ? ', width = 0.2, position = position_dodge(0.9)' : ', color = "black", size = 0.5';
    if (options.errorBarMode === 'se') {
      return `  stat_summary(fun.data = ggplot2::mean_se, geom = "${geomType}"${posArg}) +`;
    }
    if (options.errorBarMode === 'sd') {
      return `  stat_summary(fun.data = ggplot2::mean_sdl, fun.args = list(mult = 1), geom = "${geomType}"${posArg}) +`;
    }
    if (options.errorBarMode === 'ci') {
      return `  stat_summary(fun.data = ggplot2::mean_cl_normal, fun.args = list(conf.int = ${options.confLevel}), geom = "${geomType}"${posArg}) +`;
    }
    return null;
  };

  if (effectiveGeom === 'point') {
    const args = [`alpha = ${options.alpha}`];
    if (!zones.size) args.push(`size = ${(options.pointSize / 3).toFixed(1)}`);
    lines.push(`  geom_point(${args.join(', ')}) +`);
    if (hasCatNumPair && options.errorBarMode !== 'none') {
      const layer = emitSummaryLayer('pointrange');
      if (layer) lines.push(layer);
    }
  } else if (effectiveGeom === 'smooth') {
    const args = [`alpha = ${options.alpha}`];
    if (!zones.size) args.push(`size = ${(options.pointSize / 3).toFixed(1)}`);
    lines.push(`  geom_point(${args.join(', ')}) +`);
    lines.push(
      `  geom_smooth(method = "${options.smoothMethod}", se = ${options.showCI ? 'TRUE' : 'FALSE'}${
        options.showCI && options.confLevel !== 0.95 ? `, level = ${options.confLevel}` : ''
      }) +`
    );
  } else if (effectiveGeom === 'line') {
    lines.push(`  geom_line(linewidth = 0.8, alpha = ${options.alpha}) +`);
    lines.push(`  geom_point(size = ${(options.pointSize / 3.5).toFixed(1)}) +`);
  } else if (effectiveGeom === 'bar') {
    if (zones.x && zones.y) {
      lines.push(
        `  stat_summary(fun = mean, geom = "bar", position = "dodge", alpha = ${options.alpha}) +`
      );
      if (options.errorBarMode !== 'none') {
        const layer = emitSummaryLayer('errorbar');
        if (layer) lines.push(layer);
      }
    } else {
      lines.push(`  geom_bar(position = "dodge", alpha = ${options.alpha}) +`);
    }
  } else if (effectiveGeom === 'boxplot') {
    lines.push(`  geom_boxplot(alpha = ${Math.min(0.85, options.alpha)}) +`);
    if (options.overlayPointsOnBox) {
      lines.push(`  geom_jitter(width = 0.18, alpha = 0.45, size = 1.5) +`);
    }
    if (hasCatNumPair && options.errorBarMode !== 'none') {
      const layer = emitSummaryLayer('pointrange');
      if (layer) lines.push(layer);
    }
  } else if (effectiveGeom === 'violin') {
    lines.push(`  geom_violin(trim = FALSE, alpha = ${Math.min(0.8, options.alpha)}) +`);
    if (options.overlayPointsOnBox) {
      lines.push(`  geom_jitter(width = 0.15, alpha = 0.4, size = 1.4) +`);
    }
    if (hasCatNumPair && options.errorBarMode !== 'none') {
      const layer = emitSummaryLayer('pointrange');
      if (layer) lines.push(layer);
    }
  } else if (effectiveGeom === 'ci') {
    const bothCont =
      xColObj?.modelingType === 'continuous' && yColObj?.modelingType === 'continuous';
    if (options.overlayPointsOnBox) {
      lines.push(`  geom_jitter(width = 0.15, alpha = 0.25, size = 1.4) +`);
    }
    if (bothCont) {
      lines.push(
        `  stat_summary_bin(fun.data = ggplot2::mean_cl_normal, fun.args = list(conf.int = ${options.confLevel}), bins = 6, geom = "pointrange", linewidth = 0.7) +`
      );
    } else {
      lines.push(
        `  stat_summary(fun.data = ggplot2::mean_cl_normal, fun.args = list(conf.int = ${options.confLevel}), geom = "errorbar", width = 0.22, position = position_dodge(0.4)) +`
      );
      lines.push(
        `  stat_summary(fun = mean, geom = "point", size = 2.6, position = position_dodge(0.4)) +`
      );
    }
  } else if (effectiveGeom === 'histogram') {
    lines.push(`  geom_histogram(bins = 25, position = "identity", alpha = ${options.alpha}) +`);
  } else if (effectiveGeom === 'density') {
    lines.push(`  geom_density(alpha = ${Math.min(0.45, options.alpha)}) +`);
  } else if (effectiveGeom === 'bin2d') {
    lines.push(`  geom_bin2d(bins = 20) +`);
  }

  // Faceting
  if (zones.facetX && zones.facetY) {
    lines.push(`  facet_grid(${zones.facetY} ~ ${zones.facetX}) +`);
  } else if (zones.facetX) {
    lines.push(`  facet_wrap(~ ${zones.facetX}) +`);
  } else if (zones.facetY) {
    lines.push(`  facet_grid(${zones.facetY} ~ .) +`);
  }

  // Scales
  if (options.logX) lines.push(`  scale_x_log10() +`);
  if (options.logY) lines.push(`  scale_y_log10() +`);

  if (zones.color) {
    const isFill =
      effectiveGeom === 'bar' ||
      effectiveGeom === 'boxplot' ||
      effectiveGeom === 'violin' ||
      effectiveGeom === 'histogram' ||
      effectiveGeom === 'density';
    const fnPrefix = isFill ? 'scale_fill' : 'scale_color';
    if (options.palette === 'Viridis') {
      const col = colMap.get(zones.color);
      lines.push(
        `  ${fnPrefix}_viridis_${col?.modelingType === 'continuous' ? 'c' : 'd'}() +`
      );
    } else if (options.palette === 'Set1' || options.palette === 'Dark2') {
      lines.push(`  ${fnPrefix}_brewer(palette = "${options.palette}") +`);
    }
  }

  // Labels & Theme
  const titleArg = options.customTitle.trim()
    ? `title = "${options.customTitle.trim()}"`
    : `title = "Exploratory Analysis: ${dataset.rObjectName}"`;
  lines.push(`  labs(${titleArg}) +`);
  if (options.theme === 'theme_nist') {
    lines.push(`  theme_bw(base_size = 12) +`);
    lines.push(
      `  theme(\n    plot.title = element_text(hjust = 0.5, face = "bold", color = "#003366"),\n    panel.border = element_rect(color = "#1E293B", linewidth = 0.9),\n    axis.ticks.length = unit(-0.18, "cm"),\n    panel.grid.minor = element_line(linetype = "dotted", color = "#CBD5E1")\n  )`
    );
  } else {
    lines.push(`  ${options.theme}(base_size = 12)`);
  }

  if (options.wrapWithPlotly) {
    lines.push('');
    lines.push('ggplotly(p, source = "engstat_plot") |>');
    lines.push('  layout(dragmode = "lasso")');
  } else {
    lines.push('');
    lines.push('p');
  }

  return lines.join('\n');
}

export function generateRPackageFiles(config: RPackageConfig): RPackageFile[] {
  const pkg = config.packageName.replace(/[^a-zA-Z0-9.]/g, '') || 'engstat';

  const imports = [
    'shiny (>= 1.8.0)',
    'bslib (>= 0.6.0)',
    'ggplot2 (>= 3.5.0)',
    'plotly (>= 4.10.0)',
    'sortable (>= 0.5.0)',
    'rlang (>= 1.1.0)',
    'jsonlite',
    'DT (>= 0.31)',
    'MASS',
    'boot (>= 1.3-28)',
    'car (>= 3.1-0)',
    ...(config.includeQccSpc ? ['qcc (>= 3.0.0)'] : []),
    ...(config.includeMsaGageRr ? ['SixSigma (>= 0.10.0)', 'irr'] : []),
    ...(config.includeDistCapability ? ['fitdistrplus (>= 1.1.0)', 'goftest'] : []),
    ...(config.includeDoeRsm ? ['FrF2 (>= 2.3)', 'rsm (>= 2.10)'] : []),
    ...(config.includeReliability ? ['survival (>= 3.5-0)'] : []),
    ...(config.includeMultiVari ? ['VCA (>= 1.4)', 'lme4 (>= 1.1)'] : []),
  ];

  const descriptionContent = `Package: ${pkg}
Title: ${config.title}
Version: ${config.version}
Authors@R: 
    person(given = "${config.authorFirst}",
           family = "${config.authorLast}",
           role = c("aut", "cre"),
           email = "${config.authorEmail}")
Description: ${config.description}
License: ${config.license === 'MIT' ? 'MIT + file LICENSE' : config.license}
Encoding: UTF-8
Roxygen: list(markdown = TRUE)
RoxygenNote: 7.3.2
Imports: 
    ${imports.join(',\n    ')}
${config.includeQccSpc ? 'Remotes:\n    luca-scr/qcc\n' : ''}Suggests: 
    palmerpenguins,
    cluster${config.includeTests ? ',\n    testthat (>= 3.0.0)' : ''}
${config.includeTests ? 'Config/testthat/edition: 3\n' : ''}`;

  const namespaceContent = `# Generated by roxygen2: do not edit by hand

${config.includeDoeRsm ? 'export(build_doe_rsm)\n' : ''}export(build_eda_plot)
${config.includeMsaGageRr ? 'export(build_gage_rr)\n' : ''}${config.includeQccSpc ? 'export(build_qcc_analysis)\n' : ''}${config.includeReliability ? 'export(build_reliability_weibull)\n' : ''}${config.includeMultiVari ? 'export(build_variance_components)\n' : ''}export(compute_summary_stats)
${config.includeDistCapability ? 'export(fit_nonnormal_capability)\n' : ''}export(generate_r_code)
export(launch_eda)
export(launch_eda_addin)
export(build_anova_model)
export(bootstrap_ci)
export(permutation_test)
export(cluster_engineering_data)
${config.includeMonteCarlo ? 'export(run_mc_simulation)\n' : ''}importFrom(ggplot2,aes)
importFrom(ggplot2,ggplot)
importFrom(plotly,ggplotly)
importFrom(plotly,plot_ly)
importFrom(plotly,renderPlotly)
${config.includeQccSpc ? 'importFrom(qcc,cusum)\nimportFrom(qcc,ewma)\nimportFrom(qcc,processCapability)\nimportFrom(qcc,qcc)\nimportFrom(qcc,qccGroups)\n' : ''}importFrom(jsonlite,toJSON)
importFrom(rlang,.data)
importFrom(rlang,%||%)
importFrom(stats,qt)
importFrom(stats,sd)
`;

  const launchEdaR = `#' Launch the Interactive Drag-and-Drop EDA Studio
#'
#' Opens a JMP-inspired drag-and-drop exploratory data analysis application
#' powered by \`ggplot2\`, \`plotly\`, and \`sortable\`.
#'
#' @param data A \`data.frame\` or \`tibble\` to explore. Defaults to \`mtcars\`.
#' @param title Optional window title for the application.
#' @param data_name Optional name to use in generated R code. Defaults to the supplied expression.
#'
#' @return Launches a Shiny application (called for side effects).
#' @export
#'
#' @examples
#' if (interactive()) {
#'   launch_eda(mtcars)
#'   launch_eda(iris)
#' }
launch_eda <- function(data = datasets::mtcars, title = "${pkg}: Interactive Graph Builder", data_name = NULL) {
  if (!is.data.frame(data)) {
    rlang::abort("\`data\` must be a data.frame or tibble.")
  }

  if (is.null(data_name)) data_name <- deparse(substitute(data))
  ui <- app_ui(data = data, data_name = data_name, title = title)
  server <- function(input, output, session) {
    app_server(input, output, session, data = data, data_name = data_name)
  }

  shiny::shinyApp(ui = ui, server = server)
}

#' Find data frames in an environment
#' @param envir Environment to inspect.
#' @return Character vector of names bound to data frames.
list_data_frame_names <- function(envir = .GlobalEnv) {
  object_names <- ls(envir = envir, all.names = TRUE)
  object_names[vapply(object_names, function(name) {
    value <- tryCatch(get(name, envir = envir, inherits = FALSE), error = function(e) NULL)
    is.data.frame(value)
  }, logical(1))]
}

#' RStudio Addin Entry Point
#' @keywords internal
#' @export
launch_eda_addin <- function() {
  env_dfs <- list_data_frame_names(.GlobalEnv)
  if (!length(env_dfs)) {
    stop("No data frames are available in .GlobalEnv. Create or import a data frame, then launch engstat again.", call. = FALSE)
  }

  selected_name <- shiny::runGadget(
    shiny::fluidPage(
      shiny::titlePanel("Choose a data frame for engstat"),
      shiny::selectInput("data_name", "Data frame in the R environment", choices = env_dfs, selected = env_dfs[[1]]),
      shiny::helpText("The selected object will be passed to the engineering statistics workbench."),
      shiny::actionButton("launch", "Launch Workbench", class = "btn-primary"),
      shiny::actionButton("cancel", "Cancel")
    ),
    function(input, output, session) {
      shiny::observeEvent(input$launch, shiny::stopApp(input$data_name))
      shiny::observeEvent(input$cancel, shiny::stopApp(NULL))
    },
    viewer = shiny::paneViewer()
  )

  if (is.null(selected_name) || !nzchar(selected_name)) return(invisible(NULL))
  selected_data <- get(selected_name, envir = .GlobalEnv, inherits = FALSE)
  if (!is.data.frame(selected_data)) {
    stop(sprintf("'%s' is no longer a data frame in .GlobalEnv.", selected_name), call. = FALSE)
  }
  shiny::runApp(launch_eda(selected_data, title = paste0("${pkg}: ", selected_name), data_name = deparse(as.name(selected_name))))
}
`;

  const buildEdaPlotR = `#' Build a ggplot2 or 3D plotly Object from Drag-and-Drop Aesthetics
#'
#' Pure, testable plotting engine that maps drag-and-drop variable assignments
#' into a layered \`ggplot2\` object (using tidy evaluation \`.data[[var]]\`) or
#' an interactive 3D \`plotly\` figure (\`"scatter3d"\`, \`"surface"\`).
#'
#' @param data A \`data.frame\`.
#' @param x,y,z,color,size,shape,facet_x,facet_y Character variable names or \`NULL\`.
#' @param geom One of \`"auto"\`, \`"point"\`, \`"smooth"\`, \`"line"\`, \`"bar"\`,
#'   \`"ci"\`, \`"boxplot"\`, \`"violin"\`, \`"histogram"\`, \`"density"\`, \`"bin2d"\`,
#'   \`"contour"\`, \`"scatter3d"\`, \`"surface"\`.
#' @param alpha Numeric transparency in [0, 1].
#' @param smooth_method Smoother method: \`"loess"\` or \`"lm"\`.
#' @param show_ci Logical; show confidence band on \`geom_smooth()\`.
#' @param conf_level Confidence level in (0, 1) for CI plots (default \`0.95\`).
#' @param theme_name ggplot2 theme function name, e.g. \`"theme_minimal"\`.
#' @param point_size Point size for observations.
#' @param log_x,log_y Apply base-10 logarithmic axis scales.
#' @param overlay_points Add jittered observations to boxplots and violins.
#' @param plot_title Optional plot title.
#' @param palette Discrete palette name.
#' @param error_bar_mode Summary interval for CI plots: \`"ci"\`, \`"se"\`, \`"sd"\`, or \`"none"\`.
#'
#' @return A \`ggplot\` object or \`plotly\` htmlwidget (for 3D geometries).
#' @export
build_eda_plot <- function(
  data,
  x = NULL,
  y = NULL,
  z = NULL,
  color = NULL,
  size = NULL,
  shape = NULL,
  facet_x = NULL,
  facet_y = NULL,
  geom = "auto",
  alpha = 0.85,
  smooth_method = "loess",
  show_ci = TRUE,
  conf_level = 0.95,
  theme_name = "theme_minimal",
  point_size = 2.7,
  log_x = FALSE,
  log_y = FALSE,
  overlay_points = FALSE,
  plot_title = "",
  palette = "Okabe-Ito",
  error_bar_mode = "ci"
) {
  stopifnot(is.data.frame(data))
  if (is.null(x) && is.null(y)) {
    return(
      ggplot2::ggplot() +
        ggplot2::annotate("text", x = 0.5, y = 0.5, label = "Drag variables into X or Y drop zones") +
        ggplot2::theme_void()
    )
  }

  effective_geom <- resolve_geom(data, x = x, y = y, geom = geom)
  z_var <- if (!is.null(z)) z else if (!is.null(color) && is.numeric(data[[color]]) && effective_geom %in% c("contour", "scatter3d", "surface")) color else NULL

  if (effective_geom == "scatter3d") {
    if (is.null(x) || is.null(y) || is.null(z_var)) {
      rlang::abort("3D scatter requires x, y, and z numeric variables.")
    }
    return(
      plotly::plot_ly(
        data = data,
        x = stats::as.formula(paste0("~", x)),
        y = stats::as.formula(paste0("~", y)),
        z = stats::as.formula(paste0("~", z_var)),
        color = if (!is.null(color) && color != z_var) stats::as.formula(paste0("~", color)) else NULL,
        type = "scatter3d",
        mode = "markers",
        marker = list(opacity = alpha, size = 5)
      ) |>
        plotly::layout(scene = list(xaxis = list(title = x), yaxis = list(title = y), zaxis = list(title = z_var)))
    )
  }

  if (effective_geom == "surface") {
    if (is.null(x) || is.null(y)) rlang::abort("3D surface requires x and y numeric variables.")
    x_seq <- seq(min(data[[x]], na.rm = TRUE), max(data[[x]], na.rm = TRUE), length.out = 30)
    y_seq <- seq(min(data[[y]], na.rm = TRUE), max(data[[y]], na.rm = TRUE), length.out = 30)
    if (!is.null(z_var) && is.numeric(data[[z_var]])) {
      fml <- stats::as.formula(sprintf("%s ~ %s + %s + I(%s^2) + I(%s^2) + %s:%s", z_var, x, y, x, y, x, y))
      fit <- stats::lm(fml, data = data)
      grid <- stats::setNames(expand.grid(x_seq, y_seq), c(x, y))
      z_mat <- matrix(stats::predict(fit, newdata = grid), nrow = length(x_seq), ncol = length(y_seq))
      z_title <- z_var
    } else {
      kd <- MASS::kde2d(data[[x]], data[[y]], n = 30)
      x_seq <- kd$x
      y_seq <- kd$y
      z_mat <- kd$z
      z_title <- "Density"
    }
    return(
      plotly::plot_ly(x = x_seq, y = y_seq, z = t(z_mat), type = "surface", opacity = max(0.55, alpha)) |>
        plotly::layout(scene = list(xaxis = list(title = x), yaxis = list(title = y), zaxis = list(title = z_title)))
    )
  }

  if (effective_geom == "contour") {
    if (is.null(x) || is.null(y)) rlang::abort("Contour plot requires x and y numeric variables.")
    if (!is.null(z_var) && is.numeric(data[[z_var]])) {
      x_seq <- seq(min(data[[x]], na.rm = TRUE), max(data[[x]], na.rm = TRUE), length.out = 35)
      y_seq <- seq(min(data[[y]], na.rm = TRUE), max(data[[y]], na.rm = TRUE), length.out = 35)
      fml <- stats::as.formula(sprintf("%s ~ %s + %s + I(%s^2) + I(%s^2) + %s:%s", z_var, x, y, x, y, x, y))
      fit <- stats::lm(fml, data = data)
      grid <- stats::setNames(expand.grid(x_seq, y_seq), c(x, y))
      grid[[z_var]] <- stats::predict(fit, newdata = grid)
      p_c <- ggplot2::ggplot(grid, ggplot2::aes(x = .data[[x]], y = .data[[y]], z = .data[[z_var]])) +
        ggplot2::geom_contour_filled(bins = 12) +
        ggplot2::scale_fill_viridis_d()
    } else {
      p_c <- ggplot2::ggplot(data, ggplot2::aes(x = .data[[x]], y = .data[[y]])) +
        ggplot2::geom_density_2d_filled(bins = 12)
    }
    theme_fn <- switch(
      theme_name,
      theme_bw = ggplot2::theme_bw,
      theme_classic = ggplot2::theme_classic,
      theme_light = ggplot2::theme_light,
      theme_dark = ggplot2::theme_dark,
      ggplot2::theme_minimal
    )
    if (identical(theme_name, "theme_nist")) {
      return(p_c + ggplot2::theme_bw(base_size = 12) + ggplot2::theme(
        plot.title = ggplot2::element_text(hjust = 0.5, face = "bold", color = "#003366"),
        panel.border = ggplot2::element_rect(color = "#1E293B", linewidth = 0.8),
        panel.grid.minor = ggplot2::element_line(linetype = "dotted", color = "#CBD5E1")
      ))
    }
    return(p_c + theme_fn(base_size = 12))
  }

  mapping_args <- list()
  if (!is.null(x)) mapping_args$x <- rlang::expr(.data[[!!x]])
  if (!is.null(y) && !(effective_geom %in% c("histogram", "density"))) {
    mapping_args$y <- rlang::expr(.data[[!!y]])
  } else if (is.null(x) && !is.null(y)) {
    mapping_args$x <- rlang::expr(.data[[!!y]])
  }

  if (!is.null(color)) {
    if (effective_geom %in% c("bar", "boxplot", "violin", "histogram", "density")) {
      mapping_args$fill <- rlang::expr(.data[[!!color]])
    } else {
      mapping_args$colour <- rlang::expr(.data[[!!color]])
    }
  }
  if (!is.null(size) && effective_geom %in% c("point", "smooth")) {
    mapping_args$size <- rlang::expr(.data[[!!size]])
  }
  if (!is.null(shape) && effective_geom == "point") {
    mapping_args$shape <- rlang::expr(.data[[!!shape]])
  }
  if (".engstat_row" %in% names(data)) mapping_args$key <- rlang::expr(.data[[".engstat_row"]])

  p <- ggplot2::ggplot(data, do.call(ggplot2::aes, mapping_args))

  p <- switch(
    effective_geom,
    point = p + ggplot2::geom_point(alpha = alpha, size = point_size),
    smooth = p +
      ggplot2::geom_point(alpha = alpha, size = point_size) +
      ggplot2::geom_smooth(method = smooth_method, se = show_ci),
    line = p + ggplot2::geom_line(alpha = alpha, linewidth = 0.8) + ggplot2::geom_point(size = 2),
    bar = if (!is.null(x) && !is.null(y)) {
      p + ggplot2::stat_summary(fun = mean, geom = "bar", position = "dodge", alpha = alpha)
    } else {
      p + ggplot2::geom_bar(position = "dodge", alpha = alpha)
    },
    ci = (if (error_bar_mode == "none") p + ggplot2::stat_summary(fun = mean, geom = "point", size = point_size) else p +
      ggplot2::stat_summary(
        fun.data = switch(error_bar_mode, se = ggplot2::mean_se, sd = ggplot2::mean_sdl, ggplot2::mean_cl_normal),
        fun.args = if (error_bar_mode == "ci") list(conf.int = conf_level) else if (error_bar_mode == "sd") list(mult = 1) else list(),
        geom = "pointrange", linewidth = 0.7
      )),
    boxplot = p + ggplot2::geom_boxplot(alpha = min(0.85, alpha)) + (if (overlay_points) ggplot2::geom_jitter(width = 0.15, alpha = alpha, size = max(1, point_size * 0.45)) else ggplot2::geom_blank()),
    violin = p + ggplot2::geom_violin(trim = FALSE, alpha = min(0.8, alpha)) + (if (overlay_points) ggplot2::geom_jitter(width = 0.12, alpha = alpha, size = max(1, point_size * 0.45)) else ggplot2::geom_blank()),
    histogram = p + ggplot2::geom_histogram(bins = 25, position = "identity", alpha = alpha),
    density = p + ggplot2::geom_density(alpha = min(0.45, alpha)),
    bin2d = p + ggplot2::geom_bin2d(bins = 20),
    p + ggplot2::geom_point(alpha = alpha, size = point_size)
  )

  if (!is.null(facet_x) && !is.null(facet_y)) {
    p <- p + ggplot2::facet_grid(stats::reformulate(facet_x, facet_y))
  } else if (!is.null(facet_x)) {
    p <- p + ggplot2::facet_wrap(stats::reformulate(facet_x))
  } else if (!is.null(facet_y)) {
    p <- p + ggplot2::facet_grid(stats::reformulate(".", facet_y))
  }

  palette_values <- switch(
    palette,
    \`Tableau10\` = c("#4E79A7", "#F28E2B", "#E15759", "#76B7B2", "#59A14F", "#EDC948", "#B07AA1", "#FF9DA7", "#9C755F", "#BAB0AC"),
    Set1 = c("#E41A1C", "#377EB8", "#4DAF4A", "#984EA3", "#FF7F00", "#FFFF33", "#A65628", "#F781BF", "#999999"),
    Dark2 = c("#1B9E77", "#D95F02", "#7570B3", "#E7298A", "#66A61E", "#E6AB02", "#A6761D", "#666666"),
    \`Okabe-Ito\` = c("#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#F0E442", "#000000"),
    NULL
  )
  if (!is.null(color) && is.numeric(data[[color]])) {
    p <- p + ggplot2::scale_colour_viridis_c(option = "D") + ggplot2::scale_fill_viridis_c(option = "D")
  } else if (!is.null(color) && !is.null(palette_values)) {
    p <- p + ggplot2::scale_colour_manual(values = palette_values) + ggplot2::scale_fill_manual(values = palette_values)
  } else if (!is.null(color) && identical(palette, "Viridis")) {
    p <- p + ggplot2::scale_colour_viridis_d(option = "D") + ggplot2::scale_fill_viridis_d(option = "D")
  }
  if (isTRUE(log_x) && !is.null(x) && is.numeric(data[[x]])) p <- p + ggplot2::scale_x_log10()
  if (isTRUE(log_y) && !is.null(y) && is.numeric(data[[y]])) p <- p + ggplot2::scale_y_log10()
  if (nzchar(plot_title)) p <- p + ggplot2::labs(title = plot_title)

  theme_fn <- switch(
    theme_name,
    theme_bw = ggplot2::theme_bw,
    theme_classic = ggplot2::theme_classic,
    theme_light = ggplot2::theme_light,
    theme_dark = ggplot2::theme_dark,
    ggplot2::theme_minimal
  )

  p <- p + theme_fn(base_size = 12)
  if (identical(theme_name, "theme_nist")) {
    p <- p + ggplot2::theme_bw(base_size = 12) + ggplot2::theme(
      plot.title = ggplot2::element_text(hjust = 0.5, face = "bold", color = "#003366"),
      panel.border = ggplot2::element_rect(color = "#1E293B", linewidth = 0.8),
      panel.grid.minor = ggplot2::element_line(linetype = "dotted", color = "#CBD5E1"),
      text = ggplot2::element_text(family = "sans", color = "#172033")
    )
  }
  p
}

resolve_geom <- function(data, x = NULL, y = NULL, geom = "auto") {
  if (!identical(geom, "auto")) return(geom)
  x_num <- !is.null(x) && is.numeric(data[[x]])
  y_num <- !is.null(y) && is.numeric(data[[y]])

  if (!is.null(x) && !is.null(y)) {
    if (x_num && y_num) return("point")
    if (!x_num && y_num) return("boxplot")
    if (x_num && !y_num) return("boxplot")
    return("bar")
  }
  if (!is.null(x)) return(if (x_num) "histogram" else "bar")
  if (!is.null(y)) return(if (y_num) "boxplot" else "bar")
  "point"
}
`;

  const generateRCodeR = `#' Generate Reproducible ggplot2 + plotly R Code
#'
#' @param data_name Name of the dataset object in R.
#' @param x,y,z,color,size,shape,facet_x,facet_y Assigned variable names.
#' @param geom Selected geometry.
#' @param as_plotly Logical; wrap output with \`plotly::ggplotly()\`.
#' @param alpha Point and interval transparency.
#' @param smooth_method Smoother method (\`"lm"\` or \`"loess"\`).
#' @param show_ci Show the smoother confidence band.
#' @param conf_level Confidence level for CI plots.
#' @param theme_name ggplot2 theme function name.
#' @param plot_title Optional plot title.
#' @param point_size Point size used for observations.
#' @param log_x,log_y Apply base-10 logarithmic axes.
#' @param palette Color palette name.
#'
#' @return A character string containing formatted R code.
#' @export
generate_r_code <- function(
  data_name = "data",
  x = NULL,
  y = NULL,
  z = NULL,
  color = NULL,
  size = NULL,
  shape = NULL,
  facet_x = NULL,
  facet_y = NULL,
  geom = "point",
  as_plotly = TRUE,
  alpha = 0.85,
  smooth_method = "loess",
  show_ci = TRUE,
  conf_level = 0.95,
  theme_name = "theme_minimal",
  plot_title = "",
  point_size = 2.7,
  log_x = FALSE,
  log_y = FALSE,
  palette = "Okabe-Ito"
) {
  if (identical(geom, "scatter3d")) {
    z_out <- if (!is.null(z)) z else if (!is.null(color)) color else "z"
    return(sprintf(
      "library(plotly)\\n\\nplot_ly(%s, x = ~%s, y = ~%s, z = ~%s, type = \\"scatter3d\\", mode = \\"markers\\")",
      data_name, if (!is.null(x)) x else "x", if (!is.null(y)) y else "y", z_out
    ))
  }
  if (identical(geom, "surface")) {
    x_out <- if (!is.null(x)) x else "x"
    y_out <- if (!is.null(y)) y else "y"
    return(sprintf(
      "library(plotly)\\n\\nkd <- MASS::kde2d(%s$%s, %s$%s, n = 30)\\nplot_ly(x = kd$x, y = kd$y, z = t(kd$z), type = \\"surface\\")",
      data_name, x_out, data_name, y_out
    ))
  }

  color_aesthetic <- if (geom %in% c("bar", "boxplot", "violin", "histogram", "density")) "fill" else "color"
  aes_parts <- c(
    if (!is.null(x)) sprintf("x = %s", x),
    if (!is.null(y) && !(geom %in% c("histogram", "density"))) sprintf("y = %s", y),
    if (!is.null(color)) sprintf("%s = %s", color_aesthetic, color),
    if (!is.null(size)) sprintf("size = %s", size),
    if (!is.null(shape)) sprintf("shape = %s", shape)
  )

  code <- c(
    "library(ggplot2)",
    if (as_plotly) "library(plotly)",
    "",
    sprintf("p <- ggplot(%s, aes(%s)) +", data_name, paste(aes_parts, collapse = ", ")),
    if (identical(geom, "smooth")) {
      sprintf("  geom_point(alpha = %s, size = %s) + geom_smooth(method = \\\"%s\\\", se = %s) +", alpha, point_size, smooth_method, show_ci)
    } else if (identical(geom, "point")) {
      sprintf("  geom_point(alpha = %s, size = %s) +", alpha, point_size)
    } else if (identical(geom, "ci")) {
      sprintf("  stat_summary(fun.data = ggplot2::mean_cl_normal, fun.args = list(conf.int = %s), geom = \\\"pointrange\\\") +", conf_level)
    } else if (identical(geom, "contour")) {
      "  geom_density_2d_filled(bins = 12) +"
    } else if (identical(geom, "histogram")) {
      sprintf("  geom_histogram(bins = 25, alpha = %s) +", alpha)
    } else if (identical(geom, "violin")) {
      sprintf("  geom_violin(trim = FALSE, alpha = %s) +", alpha)
    } else if (identical(geom, "boxplot")) {
      sprintf("  geom_boxplot(alpha = %s) +", alpha)
    } else {
      sprintf("  geom_%s(alpha = %s) +", geom, alpha)
    },
    if (!is.null(facet_x) && !is.null(facet_y)) sprintf("  facet_grid(%s ~ %s) +", facet_y, facet_x)
    else if (!is.null(facet_x)) sprintf("  facet_wrap(~ %s) +", facet_x)
    else if (!is.null(facet_y)) sprintf("  facet_grid(%s ~ .) +", facet_y),
    if (nzchar(plot_title)) sprintf("  labs(title = %s) +", encodeString(plot_title, quote = "\\\"")),
    if (theme_name == "theme_nist") c(
      "  theme_bw() +",
      "  theme(plot.title = element_text(hjust = 0.5, face = \\\"bold\\\", color = \\\"#003366\\\"), panel.border = element_rect(color = \\\"#1E293B\\\", linewidth = 0.8))"
    ) else sprintf("  %s()", theme_name)
  )

  palette_values <- switch(
    palette,
    \`Tableau10\` = c("#4E79A7", "#F28E2B", "#E15759", "#76B7B2", "#59A14F", "#EDC948", "#B07AA1", "#FF9DA7", "#9C755F", "#BAB0AC"),
    Set1 = c("#E41A1C", "#377EB8", "#4DAF4A", "#984EA3", "#FF7F00", "#FFFF33", "#A65628", "#F781BF", "#999999"),
    Dark2 = c("#1B9E77", "#D95F02", "#7570B3", "#E7298A", "#66A61E", "#E6AB02", "#A6761D", "#666666"),
    \`Okabe-Ito\` = c("#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#F0E442", "#000000"),
    NULL
  )
  if (!is.null(color) && identical(palette, "Viridis")) {
    code <- c(code, sprintf("if (is.numeric(%s[[%s]])) p <- p + scale_%s_viridis_c() else p <- p + scale_%s_viridis_d()", data_name, encodeString(color, quote = "'"), color_aesthetic, color_aesthetic))
  } else if (!is.null(color) && palette %in% c("Set1", "Dark2")) {
    code <- c(code, sprintf("if (is.numeric(%s[[%s]])) p <- p + scale_%s_viridis_c() else p <- p + scale_%s_brewer(palette = \\\"%s\\\")", data_name, encodeString(color, quote = "'"), color_aesthetic, color_aesthetic, palette))
  } else if (!is.null(color) && !is.null(palette_values)) {
    values <- paste(sprintf("'%s'", palette_values), collapse = ", ")
    code <- c(code, sprintf("if (is.numeric(%s[[%s]])) p <- p + scale_%s_viridis_c() else p <- p + scale_%s_manual(values = c(%s))", data_name, encodeString(color, quote = "'"), color_aesthetic, color_aesthetic, values))
  }
  if (isTRUE(log_x) && !is.null(x)) code <- c(code, "p <- p + scale_x_log10()")
  if (isTRUE(log_y) && !is.null(y)) code <- c(code, "p <- p + scale_y_log10()")
  code <- c(code, "", if (as_plotly) "plotly::ggplotly(p, source = \\\"engstat_plot\\\") |> plotly::layout(dragmode = \\\"lasso\\\")" else "p")

  paste(code, collapse = "\n")
}
`;

  const graphBuilderCss = `.engstat-plots-workbench{width:100%;min-width:0;color:#172033}.engstat-geom-toolbar{overflow-x:auto;border-bottom:1px solid #dbe3ef;padding:.45rem .65rem;background:#fff}.engstat-geom-toolbar .shiny-options-group{display:flex;gap:.15rem;white-space:nowrap}.engstat-geom-toolbar label{display:inline-flex;align-items:center;gap:.3rem;padding:.4rem .55rem;margin:0;border-radius:5px;color:#475569;font-size:11px;cursor:pointer}.engstat-geom-toolbar input{position:absolute;opacity:0}.engstat-geom-toolbar label:has(input:checked){background:#1d4ed8;color:#fff}.engstat-action-toolbar{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap;padding:.5rem .65rem;border-bottom:1px solid #dbe3ef;background:#fff}.engstat-action-toolbar .form-group{margin:0 0 0 auto}.engstat-options-panel{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:.5rem;padding:.65rem;background:#f8fafc;border-bottom:1px solid #dbe3ef}.engstat-options-panel .form-group{margin:0}.engstat-analysis-layout{display:flex;min-width:0}.engstat-chart-column{display:flex;flex:1;flex-direction:column;gap:.5rem;min-width:0;padding:.55rem}.engstat-chart-row{display:grid;grid-template-columns:44px minmax(260px,1fr) 188px;gap:.5rem;min-height:420px}.engstat-zone{display:flex;align-items:center;justify-content:space-between;gap:.45rem;min-height:42px;padding:.35rem .55rem;border:1px dashed #cbd5e1;border-radius:5px;background:#f8fafc}.engstat-zone-label{font-size:10px;font-weight:600;color:#64748b;white-space:nowrap}.engstat-zone-hint{margin-left:auto;color:#94a3b8;font-size:10px}.engstat-zone-chip{display:inline-flex;align-items:center;gap:.3rem;margin-left:auto;padding:.2rem .4rem;border:1px solid #c7d2fe;border-radius:4px;background:white;color:#1d4ed8;font:600 10px 'Courier New',monospace}.engstat-zone-clear{border:0;background:transparent;color:#64748b;font-size:15px;cursor:pointer}.engstat-zone-vertical{min-height:100%;padding:.25rem;flex-direction:column;justify-content:center}.engstat-zone-vertical .engstat-zone-label,.engstat-zone-vertical .engstat-zone-chip{writing-mode:vertical-rl;transform:rotate(180deg)}.engstat-zone-vertical .engstat-zone-chip{margin:auto}.engstat-chart-card{min-width:0;overflow:hidden;padding:.25rem;border:1px solid #dbe3ef;border-radius:6px;background:#fff}.engstat-chart-meta{display:flex;justify-content:space-between;padding:.3rem .45rem;border-bottom:1px solid #edf2f7;color:#64748b;font-size:10px}.engstat-aesthetic-column{display:flex;flex-direction:column;gap:.4rem}.engstat-aesthetic-column .engstat-zone{min-height:42px}.engstat-quick-views{margin-top:auto;padding:.4rem!important;font-size:10px}.engstat-quick-views .card-header{padding:.3rem;font-size:10px}.engstat-quick-views .form-group{margin:0}.engstat-summary-panel,.engstat-brushed-panel{margin-top:.35rem;border:1px solid #dbe3ef;border-radius:5px;background:#fff;overflow:hidden}.engstat-summary-heading,.engstat-code-header{display:flex;align-items:center;justify-content:space-between;gap:.45rem;padding:.45rem .6rem;border-bottom:1px solid #e2e8f0;background:#f8fafc;font-size:10px}.engstat-summary-heading>span{margin-right:auto;color:#64748b}.engstat-summary-panel .dataTables_wrapper,.engstat-brushed-panel .dataTables_wrapper{padding:.2rem .45rem}.engstat-code-panel{display:flex;flex:0 0 330px;flex-direction:column;min-width:255px;border-left:1px solid #dbe3ef;background:white}.engstat-code-header small{display:block;color:#64748b}.engstat-code-panel>.form-group{margin:.3rem .6rem;font-size:10px}.engstat-code-panel pre{flex:1;min-height:390px;margin:0;padding:.7rem;overflow:auto;background:#050a18;color:#e2e8f0;font:10px/1.5 'Courier New',monospace;white-space:pre-wrap}.engstat-active-dataset{display:grid;gap:.15rem;margin:-.25rem 0 .6rem;padding:.55rem;background:#f8fafc;border:1px solid #e2e8f0;font-size:10px}.engstat-active-dataset span{overflow:hidden;text-overflow:ellipsis;font-family:Courier New,monospace;color:#1d4ed8}.engstat-active-dataset small{color:#64748b}.engstat-sidebar-heading{display:flex;justify-content:space-between;align-items:center;margin:.2rem 0 .55rem}.engstat-sidebar-heading span{font-size:10px;color:#64748b}.engstat-variable{display:grid;grid-template-columns:12px 14px minmax(0,1fr) auto;align-items:center;gap:.35rem;padding:.4rem .25rem;border-bottom:1px solid #f1f5f9;cursor:grab;font-size:10px}.engstat-variable:hover,.engstat-variable.is-inspected{background:#f1f5f9}.engstat-grip{color:#94a3b8}.engstat-type-glyph.continuous{color:#1d4ed8}.engstat-type-glyph.categorical{color:#be123c}.engstat-variable-label{overflow:hidden;text-overflow:ellipsis;font-weight:600}.engstat-variable-detail,.engstat-zone-badges{grid-column:3;color:#64748b;font-size:9px}.engstat-variable-assign{grid-column:4;grid-row:1/3;width:28px;padding:2px;border:1px solid #e2e8f0;background:#fff;color:#475569;font-size:10px}.engstat-variable-inspector{position:sticky;bottom:0;display:grid;gap:.2rem;margin:0 -.7rem -.7rem;padding:.65rem;background:#f8fafc;border-top:1px solid #dbe3ef;font-size:10px}.engstat-variable-inspector span,.engstat-variable-inspector small{color:#64748b}html.theme-nist body{font-family:Tahoma,MS Sans Serif,Segoe UI,sans-serif;background:#efece6;color:#111}html.theme-nist code,html.theme-nist pre{font-family:'Courier New','Lucida Console',monospace}html.theme-nist *{box-shadow:none!important;text-shadow:none!important;border-radius:0!important}html.theme-nist .engstat-chart-card,html.theme-nist .engstat-summary-panel{border:1px solid #555}html.theme-win95 body{font-family:Tahoma,MS Sans Serif,sans-serif;background:#c0c0c0;color:#000}html.theme-win95 .navbar{background:#000080;color:#fff}html.theme-win95 .btn,html.theme-win95 .nav-link{border:2px outset #fff;border-radius:0}html.theme-win95 .engstat-chart-card,html.theme-win95 .engstat-summary-panel{border:1px solid #555;border-radius:0}@media(max-width:1050px){.engstat-analysis-layout{flex-direction:column}.engstat-code-panel{flex:auto;border-left:0;border-top:1px solid #dbe3ef}.engstat-chart-row{grid-template-columns:40px minmax(220px,1fr)}.engstat-aesthetic-column{grid-column:2;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}`;
  const graphBuilderJs = `document.addEventListener('dragstart',function(e){var v=e.target.closest('[data-engstat-var]');if(v){e.dataTransfer.setData('text/plain',v.dataset.engstatVar);e.dataTransfer.effectAllowed='copy'}});document.addEventListener('dragover',function(e){if(e.target.closest('[data-engstat-zone]'))e.preventDefault()});document.addEventListener('drop',function(e){var z=e.target.closest('[data-engstat-zone]');if(!z)return;e.preventDefault();var v=e.dataTransfer.getData('text/plain');if(v)Shiny.setInputValue(z.dataset.engstatInput,{zone:z.dataset.engstatZone,variable:v},{priority:'event'})});Shiny.addCustomMessageHandler('engstat-theme',function(t){document.documentElement.classList.remove('theme-nist','theme-win95');if(t!=='light')document.documentElement.classList.add('theme-'+t)});Shiny.addCustomMessageHandler('engstat-copy',function(s){navigator.clipboard.writeText(s).catch(function(){})});`;

  const modGraphBuilderR = `#' Interactive Graph Builder Shiny Module
#' @keywords internal
mod_graph_builder_ui <- function(id, data, data_name = "data") {
  ns <- shiny::NS(id)
  vars <- names(data)
  numeric_vars <- vars[vapply(vars, function(x) is.numeric(data[[x]]), logical(1))]
  distinct_numeric <- numeric_vars[vapply(numeric_vars, function(x) length(unique(stats::na.omit(data[[x]]))) > 5, logical(1))]
  categorical_vars <- vars[vapply(vars, function(x) is.factor(data[[x]]) || is.character(data[[x]]) || is.logical(data[[x]]) || (is.numeric(data[[x]]) && length(unique(stats::na.omit(data[[x]]))) <= 5), logical(1))]
  initial_y <- if ("body_mass_g" %in% numeric_vars) "body_mass_g" else if (length(distinct_numeric)) distinct_numeric[[1]] else if (length(numeric_vars)) numeric_vars[[1]] else NULL
  initial_x <- if ("flipper_length_mm" %in% numeric_vars) "flipper_length_mm" else if (length(distinct_numeric) > 1) distinct_numeric[[2]] else NULL
  initial_color <- if ("species" %in% categorical_vars) "species" else if (length(categorical_vars)) categorical_vars[[1]] else NULL
  geom_choices <- c("Auto" = "auto", "Points" = "point", "Smooth" = "smooth", "Line" = "line", "Bar" = "bar", "CI Plot" = "ci", "Box" = "boxplot", "Violin" = "violin", "Hist" = "histogram", "Density" = "density", "2D Bin" = "bin2d", "Contour" = "contour", "3D Scatter" = "scatter3d", "3D Surface" = "surface")
  zone_box <- function(key, label, vertical = FALSE) {
    cls <- if (vertical) "engstat-zone engstat-zone-vertical" else "engstat-zone"
    shiny::tags$div(id = ns(paste0("zone_", key)), class = cls, \`data-engstat-zone\` = key, \`data-engstat-input\` = ns("drop_event"),
      shiny::tags$span(class = "engstat-zone-label", label), shiny::uiOutput(ns(paste0("zone_value_", key)), inline = TRUE))
  }

  bslib::layout_sidebar(
    sidebar = bslib::sidebar(width = 270, open = "always", class = "engstat-variable-sidebar",
      shiny::tags$style(shiny::HTML(${JSON.stringify(graphBuilderCss)})),
      shiny::tags$script(shiny::HTML(${JSON.stringify(graphBuilderJs)})),
      shiny::div(class = "engstat-active-dataset", shiny::strong("Active Dataset"), shiny::span(data_name), shiny::small(sprintf("%d rows · %d columns", nrow(data), length(vars)))),
      shiny::div(class = "engstat-sidebar-heading", shiny::strong("Variables"), shiny::span(paste(length(vars), "columns"))),
      shiny::textInput(ns("filter_columns"), NULL, placeholder = "⌕  Filter columns..."),
      shiny::uiOutput(ns("variable_list")),
      shiny::uiOutput(ns("variable_inspector"))
    ),
    shiny::div(class = "engstat-plots-workbench",
      shiny::div(class = "engstat-geom-toolbar", shiny::radioButtons(ns("geom"), NULL, choices = geom_choices, selected = if (!is.null(initial_x) && !is.null(initial_y)) "smooth" else "auto", inline = TRUE)),
      shiny::div(class = "engstat-action-toolbar",
        shiny::actionButton(ns("swap_xy"), "⇄  Swap X/Y", class = "btn btn-light btn-sm"),
        shiny::actionButton(ns("toggle_options"), "☷  Options", class = "btn btn-light btn-sm"),
        shiny::actionButton(ns("toggle_summary"), "▦  Summary Stats", class = "btn btn-outline-primary btn-sm"),
        ${config.includeCodeExporter ? `shiny::actionButton(ns("toggle_code"), "</>  R Script", class = "btn btn-outline-primary btn-sm"),` : ''}
        shiny::actionButton(ns("reset_zones"), "↶  Reset", class = "btn btn-light btn-sm"),
        shiny::selectInput(ns("ui_theme"), NULL, choices = c("Light" = "light", "NIST" = "nist", "Windows 95" = "win95"), selected = "light", width = "135px")
      ),
      shiny::uiOutput(ns("options_panel")),
      shiny::div(class = "engstat-analysis-layout",
        shiny::div(class = "engstat-chart-column",
          zone_box("facetX", "Group X"),
          shiny::div(class = "engstat-chart-row",
            zone_box("y", "Y", vertical = TRUE),
            bslib::card(class = "engstat-chart-card",
              shiny::div(class = "engstat-chart-meta", shiny::uiOutput(ns("plot_meta")), shiny::span("Lasso or box-select points to brush table")),
              plotly::plotlyOutput(ns("eda_plot"), height = "560px")
            ),
            shiny::div(class = "engstat-aesthetic-column",
              zone_box("z", "Z Axis"), zone_box("color", "Color"), zone_box("size", "Size"), zone_box("shape", "Shape"), zone_box("facetY", "Group Y"),
              bslib::card(class = "engstat-quick-views", bslib::card_header("Quick Views"),
                shiny::checkboxInput(ns("overlay_points"), "Overlay jitter points", TRUE),
                shiny::textInput(ns("custom_title"), NULL, placeholder = "Custom plot title...")
              )
            )
          ),
          zone_box("x", "X Axis"),
          shiny::uiOutput(ns("summary_panel"))
        ),
        ${config.includeCodeExporter ? `shiny::uiOutput(ns("code_panel"))` : ''}
      )
    )
  )
}

mod_graph_builder_server <- function(id, data, data_name = "data", brush_rows = NULL) {
  shiny::moduleServer(id, function(input, output, session) {
    numeric_vars <- names(data)[vapply(data, is.numeric, logical(1))]
    distinct_numeric <- numeric_vars[vapply(numeric_vars, function(x) length(unique(stats::na.omit(data[[x]]))) > 5, logical(1))]
    categorical_vars <- names(data)[vapply(data, function(x) is.factor(x) || is.character(x) || is.logical(x) || (is.numeric(x) && length(unique(stats::na.omit(x))) <= 5), logical(1))]
    rv <- shiny::reactiveValues(
      zones = list(x = if ("flipper_length_mm" %in% numeric_vars) "flipper_length_mm" else if (length(distinct_numeric) > 1) distinct_numeric[[2]] else NULL,
        y = if ("body_mass_g" %in% numeric_vars) "body_mass_g" else if (length(distinct_numeric)) distinct_numeric[[1]] else if (length(numeric_vars)) numeric_vars[[1]] else NULL,
        z = NULL, color = if ("species" %in% categorical_vars) "species" else if (length(categorical_vars)) categorical_vars[[1]] else NULL,
        size = NULL, shape = NULL, facetX = NULL, facetY = NULL),
      selected_rows = seq_len(nrow(data)), inspect = if (length(names(data))) names(data)[[1]] else NULL,
      options_open = FALSE, summary_open = TRUE, code_open = TRUE
    )
    pick <- function(key) rv$zones[[key]]
    publish_brush <- function() if (is.function(brush_rows)) brush_rows(rv$selected_rows)
    current_title <- function() {
      title <- trimws(input$custom_title %||% "")
      if (nzchar(title)) return(title)
      if (is.null(pick("x")) || is.null(pick("y"))) return("")
      prefix <- if (identical(input$geom, "smooth")) "Trend & Smoother" else "Exploratory Analysis"
      suffix <- if (!is.null(pick("color"))) paste("by", pick("color")) else ""
      paste(prefix, paste(pick("y"), "vs", pick("x")), suffix)
    }

    output$variable_list <- shiny::renderUI({
      query <- tolower(trimws(input$filter_columns %||% ""))
      cols <- names(data)
      if (nzchar(query)) cols <- cols[grepl(query, tolower(cols), fixed = TRUE)]
      shiny::tagList(lapply(cols, function(col) {
        vals <- data[[col]]
        typ <- if (is.numeric(vals) && length(unique(stats::na.omit(vals))) > 5) "Continuous" else "Categorical"
        range_text <- if (is.numeric(vals) && any(is.finite(vals))) sprintf("%.1f – %.1f", min(vals, na.rm = TRUE), max(vals, na.rm = TRUE)) else paste(length(unique(stats::na.omit(vals))), "levels")
        shiny::tags$div(class = paste("engstat-variable", if (identical(rv$inspect, col)) "is-inspected" else ""), draggable = "true", \`data-engstat-var\` = col,
          onclick = sprintf("Shiny.setInputValue('%s', %s, {priority:'event'})", session$ns("inspect_variable"), jsonlite::toJSON(col, auto_unbox = TRUE)),
          shiny::tags$span(class = "engstat-grip", "⠿"),
          shiny::tags$span(class = if (typ == "Continuous") "engstat-type-glyph continuous" else "engstat-type-glyph categorical", if (typ == "Continuous") "◢" else "▥"),
          shiny::tags$span(class = "engstat-variable-label", col),
          shiny::tags$span(class = "engstat-variable-detail", range_text),
          shiny::tags$span(class = "engstat-zone-badges", paste(names(rv$zones)[vapply(rv$zones, identical, logical(1), y = col)], collapse = " · ")),
          shiny::tags$select(class = "engstat-variable-assign", title = paste("Assign", col),
            onchange = sprintf("if(this.value)Shiny.setInputValue('%s',{zone:this.value,variable:%s},{priority:'event'});this.value='';", session$ns("drop_event"), jsonlite::toJSON(col, auto_unbox = TRUE)),
            shiny::tags$option(value = "", "+"), shiny::tags$option(value = "x", "X"), shiny::tags$option(value = "y", "Y"),
            shiny::tags$option(value = "color", "C"), shiny::tags$option(value = "size", "S"), shiny::tags$option(value = "shape", "Sh"),
            shiny::tags$option(value = "facetX", "FX"), shiny::tags$option(value = "facetY", "FY"), shiny::tags$option(value = "z", "Z")
          )
        )
      }))
    })
    shiny::observeEvent(input$inspect_variable, { rv$inspect <- input$inspect_variable })
    output$variable_inspector <- shiny::renderUI({
      col <- rv$inspect
      if (is.null(col) || !col %in% names(data)) return(NULL)
      vals <- data[[col]]
      shiny::div(class = "engstat-variable-inspector",
        shiny::strong(col), shiny::span(if (is.numeric(vals)) "Continuous" else "Categorical"),
        shiny::tags$small(paste("Non-missing", sum(!is.na(vals)))),
        if (is.numeric(vals) && any(is.finite(vals))) shiny::tags$small(sprintf("Range  %.3f to %.3f", min(vals, na.rm = TRUE), max(vals, na.rm = TRUE)))
      )
    })

    for (zone in c("x", "y", "z", "color", "size", "shape", "facetX", "facetY")) local({
      current_zone <- zone
      output[[paste0("zone_value_", current_zone)]] <- shiny::renderUI({
        value <- rv$zones[[current_zone]]
        if (is.null(value)) return(shiny::tags$span(class = "engstat-zone-hint", "Drop variable here..."))
        shiny::tags$span(class = "engstat-zone-chip", value,
          shiny::tags$button(type = "button", class = "engstat-zone-clear", \`aria-label\` = paste("Clear", current_zone),
            onclick = sprintf("Shiny.setInputValue('%s',{zone:'%s',variable:null},{priority:'event'});", session$ns("drop_event"), current_zone), "×")
        )
      })
    })
    shiny::observeEvent(input$drop_event, {
      event <- input$drop_event
      if (!is.null(event$zone) && event$zone %in% names(rv$zones)) {
        next_zones <- rv$zones
        next_zones[event$zone] <- list(if (is.null(event$variable) || !nzchar(event$variable)) NULL else event$variable)
        rv$zones <- next_zones
      }
    }, ignoreInit = TRUE)
    shiny::observeEvent(input$reset_zones, {
      next_zones <- rv$zones
      for (zone in names(next_zones)) next_zones[zone] <- list(NULL)
      rv$zones <- next_zones
      rv$selected_rows <- seq_len(nrow(data))
      publish_brush()
    })
    shiny::observeEvent(input$swap_xy, {
      next_zones <- rv$zones
      next_zones["x"] <- list(rv$zones$y)
      next_zones["y"] <- list(rv$zones$x)
      rv$zones <- next_zones
    })
    shiny::observeEvent(input$toggle_options, { rv$options_open <- !rv$options_open })
    shiny::observeEvent(input$toggle_summary, { rv$summary_open <- !rv$summary_open })
    shiny::observeEvent(input$toggle_code, { rv$code_open <- !rv$code_open })
    shiny::observeEvent(input$ui_theme, {
      session$sendCustomMessage("engstat-theme", input$ui_theme)
    }, ignoreInit = TRUE)

    output$options_panel <- shiny::renderUI({
      if (!rv$options_open) return(NULL)
      shiny::div(class = "engstat-options-panel",
        shiny::sliderInput(session$ns("alpha"), "Alpha", min = 0.15, max = 1, value = 0.85, step = 0.05),
        shiny::sliderInput(session$ns("point_size"), "Point Size", min = 4, max = 16, value = 8, step = 1),
        shiny::selectInput(session$ns("plot_theme"), "ggplot2 Theme", choices = c("Minimal" = "theme_minimal", "Black and White" = "theme_bw", "Classic" = "theme_classic", "Light" = "theme_light", "Dark" = "theme_dark", "NIST Engineering" = "theme_nist"), selected = "theme_minimal"),
        shiny::selectInput(session$ns("palette"), "Palette", choices = c("Okabe-Ito" = "Okabe-Ito", "Tableau 10" = "Tableau10", "Brewer Set1" = "Set1", "Brewer Dark2" = "Dark2", "Viridis" = "Viridis"), selected = "Okabe-Ito"),
        shiny::selectInput(session$ns("smooth_method"), "Smoother", choices = c("Linear (lm)" = "lm", "LOESS" = "loess"), selected = "lm"),
        shiny::selectInput(session$ns("conf_level"), "Confidence", choices = c("90%" = 0.90, "95%" = 0.95, "99%" = 0.99), selected = 0.95),
        shiny::checkboxInput(session$ns("show_ci"), "Show confidence band", TRUE),
        shiny::checkboxInput(session$ns("log_x"), "Log X", FALSE),
        shiny::checkboxInput(session$ns("log_y"), "Log Y", FALSE)
      )
    })

    selected_data <- shiny::reactive({
      idx <- rv$selected_rows
      idx <- idx[!is.na(idx) & idx >= 1 & idx <= nrow(data)]
      if (length(idx)) data[idx, , drop = FALSE] else data
    })
    output$eda_plot <- plotly::renderPlotly({
      plot_data <- data
      plot_data$.engstat_row <- seq_len(nrow(data))
      plot_theme <- input$plot_theme %||% "theme_minimal"
      if (identical(input$ui_theme, "nist") || identical(input$ui_theme, "win95")) plot_theme <- "theme_nist"
      p <- build_eda_plot(plot_data, x = pick("x"), y = pick("y"), z = pick("z"), color = pick("color"), size = pick("size"), shape = pick("shape"), facet_x = pick("facetX"), facet_y = pick("facetY"), geom = input$geom %||% "auto", alpha = input$alpha %||% 0.85, point_size = (input$point_size %||% 8) / 3, smooth_method = input$smooth_method %||% "lm", show_ci = input$show_ci %||% TRUE, theme_name = plot_theme, log_x = input$log_x %||% FALSE, log_y = input$log_y %||% FALSE, overlay_points = input$overlay_points %||% TRUE, plot_title = current_title(), palette = input$palette %||% "Okabe-Ito", conf_level = as.numeric(input$conf_level %||% 0.95))
      if (inherits(p, "plotly")) return(p)
      plotly::ggplotly(p, source = "engstat_plot", tooltip = c("x", "y", "colour")) |>
        plotly::layout(dragmode = "lasso", autosize = TRUE) |>
        plotly::config(displaylogo = FALSE, responsive = TRUE, modeBarButtonsToRemove = c("sendDataToCloud", "autoScale2d"))
    })
    shiny::observeEvent(plotly::event_data("plotly_selected", source = "engstat_plot"), {
      sel <- plotly::event_data("plotly_selected", source = "engstat_plot")
      if (is.null(sel) || !nrow(sel)) rv$selected_rows <- seq_len(nrow(data))
      else if ("key" %in% names(sel)) rv$selected_rows <- unique(as.integer(sel$key))
      else if ("pointNumber" %in% names(sel)) rv$selected_rows <- unique(as.integer(sel$pointNumber) + 1L)
      publish_brush()
    }, ignoreInit = TRUE)
    shiny::observeEvent(plotly::event_data("plotly_deselect", source = "engstat_plot"), { rv$selected_rows <- seq_len(nrow(data)); publish_brush() }, ignoreInit = TRUE)

    output$plot_meta <- shiny::renderUI({
      n_traces <- if (!is.null(pick("color"))) length(unique(stats::na.omit(data[[pick("color")]]))) else 1L
      shiny::span(sprintf("%s rows · %s traces · %s", length(rv$selected_rows), n_traces, input$geom %||% "auto"))
    })
    output$summary_panel <- shiny::renderUI({
      if (!rv$summary_open) return(NULL)
      shiny::div(class = "engstat-summary-panel",
        shiny::div(class = "engstat-summary-heading", shiny::strong(paste("Summary Statistics:", pick("y") %||% "Select a numeric Y variable")),
          shiny::span(if (!is.null(pick("color"))) paste("· by", pick("color")) else "· Overall"),
          shiny::downloadButton(session$ns("download_summary"), "Download CSV", class = "btn btn-light btn-sm")),
        DT::DTOutput(session$ns("summary_tbl"))
      )
    })
    output$summary_tbl <- DT::renderDT({
      shiny::req(pick("y"), pick("y") %in% names(data), is.numeric(data[[pick("y")]]))
      group_var <- pick("color") %||% if (!is.null(pick("x")) && !is.numeric(data[[pick("x")]])) pick("x") else NULL
      df <- compute_summary_stats(selected_data(), var = pick("y"), group_vars = group_var, conf_level = as.numeric(input$conf_level %||% 0.95))
      DT::datatable(df, rownames = FALSE, options = list(dom = "t", pageLength = 20, scrollX = TRUE), class = "compact stripe") |>
        DT::formatRound(columns = setdiff(names(df), c("Group", "N", "Missing")), digits = 3)
    })
    output$download_summary <- shiny::downloadHandler(
      filename = function() paste0("engstat-summary-", Sys.Date(), ".csv"),
      content = function(file) utils::write.csv(shiny::isolate({
        group_var <- pick("color")
        compute_summary_stats(selected_data(), var = pick("y"), group_vars = group_var, conf_level = as.numeric(input$conf_level %||% 0.95))
      }), file, row.names = FALSE)
    )

    ${config.includeCodeExporter ? `output$code_panel <- shiny::renderUI({
      if (!rv$code_open) return(NULL)
      shiny::div(class = "engstat-code-panel",
        shiny::div(class = "engstat-code-header", shiny::div(shiny::strong("Live ggplot2 + plotly Script"), shiny::tags$small("Updates as you drag variables")),
          shiny::tagList(shiny::actionButton(session$ns("copy_code"), "Copy", class = "btn btn-light btn-sm"), shiny::downloadButton(session$ns("download_code"), "Download R", class = "btn btn-light btn-sm"))),
        shiny::checkboxInput(session$ns("wrap_plotly"), "Wrap with plotly::ggplotly()", TRUE),
        shiny::verbatimTextOutput(session$ns("r_code"))
      )
    })
    live_code <- shiny::reactive({
      plot_theme <- input$plot_theme %||% "theme_minimal"
      if (identical(input$ui_theme, "nist") || identical(input$ui_theme, "win95")) plot_theme <- "theme_nist"
      generate_r_code(data_name = data_name, x = pick("x"), y = pick("y"), z = pick("z"), color = pick("color"), size = pick("size"), shape = pick("shape"), facet_x = pick("facetX"), facet_y = pick("facetY"), geom = resolve_geom(data, pick("x"), pick("y"), input$geom %||% "auto"), as_plotly = input$wrap_plotly %||% TRUE, alpha = input$alpha %||% 0.85, smooth_method = input$smooth_method %||% "lm", show_ci = input$show_ci %||% TRUE, conf_level = as.numeric(input$conf_level %||% 0.95), theme_name = plot_theme, plot_title = current_title(), point_size = (input$point_size %||% 8) / 3, log_x = input$log_x %||% FALSE, log_y = input$log_y %||% FALSE, palette = input$palette %||% "Okabe-Ito")
    })
    output$r_code <- shiny::renderText(live_code())
    shiny::observeEvent(input$copy_code, session$sendCustomMessage("engstat-copy", live_code()))
    output$download_code <- shiny::downloadHandler(filename = function() "engstat-plot.R", content = function(file) writeLines(shiny::isolate({
      plot_theme <- input$plot_theme %||% "theme_minimal"
      if (identical(input$ui_theme, "nist") || identical(input$ui_theme, "win95")) plot_theme <- "theme_nist"
      generate_r_code(data_name = data_name, x = pick("x"), y = pick("y"), z = pick("z"), color = pick("color"), size = pick("size"), shape = pick("shape"), facet_x = pick("facetX"), facet_y = pick("facetY"), geom = resolve_geom(data, pick("x"), pick("y"), input$geom %||% "auto"), as_plotly = input$wrap_plotly %||% TRUE, alpha = input$alpha %||% 0.85, smooth_method = input$smooth_method %||% "lm", show_ci = input$show_ci %||% TRUE, conf_level = as.numeric(input$conf_level %||% 0.95), theme_name = plot_theme, plot_title = current_title(), point_size = (input$point_size %||% 8) / 3, log_x = input$log_x %||% FALSE, log_y = input$log_y %||% FALSE, palette = input$palette %||% "Okabe-Ito")
    }), file))` : ''}
  })
}
`;

  const buildQccAnalysisR = `#' Run Quality Control Chart & Process Capability Analysis (luca-scr/qcc)
#'
#' Groups data with \`qcc::qccGroups()\`, builds Shewhart (\`qcc()\`), \`ewma()\`,
#' or \`cusum()\` control charts with optional Phase I / Phase II splitting,
#' and computes \`processCapability()\` indices when specification limits are provided.
#'
#' @param data A \`data.frame\`.
#' @param measure Numeric measurement column name.
#' @param subgroup Optional subgroup / sample indicator column name.
#' @param size_col Optional sample size column name (for \`p\`, \`np\`, \`u\` charts).
#' @param chart_type One of \`"xbar"\`, \`"R"\`, \`"S"\`, \`"xbar.one"\`,
#'   \`"ewma"\`, \`"cusum"\`, \`"p"\`, \`"np"\`, \`"c"\`, \`"u"\`.
#' @param phase1_end Integer cutoff index for Phase I baseline calibration.
#' @param nsigmas Control limit multiplier (default \`3\`).
#' @param lambda EWMA smoothing parameter in (0, 1] (default \`0.2\`).
#' @param decision_interval CUSUM decision interval H (default \`5\`).
#' @param se_shift CUSUM shift in standard errors (default \`1\`).
#' @param spec_limits Optional numeric vector \`c(LSL, USL)\` for \`processCapability()\`.
#' @param target Optional process target value.
#'
#' @return A list with \`qcc_obj\` and \`capability_obj\` (or \`NULL\`).
#' @export
build_qcc_analysis <- function(
  data,
  measure,
  subgroup = NULL,
  size_col = NULL,
  chart_type = "xbar",
  phase1_end = NULL,
  nsigmas = 3,
  lambda = 0.2,
  decision_interval = 5,
  se_shift = 1,
  spec_limits = NULL,
  target = NULL
) {
  stopifnot(is.data.frame(data), measure %in% names(data))
  is_attr <- chart_type %in% c("p", "np", "c", "u")

  if (is_attr) {
    vals <- data[[measure]]
    sizes <- if (!is.null(size_col) && size_col %in% names(data)) data[[size_col]] else rep(50, length(vals))
    n_tot <- length(vals)
    p1 <- if (!is.null(phase1_end) && phase1_end > 1 && phase1_end < n_tot) seq_len(phase1_end) else seq_len(n_tot)
    p2 <- if (length(p1) < n_tot) seq(max(p1) + 1L, n_tot) else NULL

    q_obj <- if (!is.null(p2)) {
      qcc::qcc(
        vals[p1],
        type = chart_type,
        sizes = if (chart_type %in% c("p", "np", "u")) sizes[p1] else NULL,
        newdata = vals[p2],
        newsizes = if (chart_type %in% c("p", "np", "u")) sizes[p2] else NULL,
        nsigmas = nsigmas,
        plot = FALSE
      )
    } else {
      qcc::qcc(
        vals,
        type = chart_type,
        sizes = if (chart_type %in% c("p", "np", "u")) sizes else NULL,
        nsigmas = nsigmas,
        plot = FALSE
      )
    }
    return(list(qcc_obj = q_obj, capability_obj = NULL))
  }

  grp <- if (!is.null(subgroup) && subgroup %in% names(data)) {
    qcc::qccGroups(data = data, x = !!rlang::sym(measure), sample = !!rlang::sym(subgroup))
  } else {
    matrix(data[[measure]], ncol = 1)
  }

  n_grp <- nrow(grp)
  has_p2 <- !is.null(phase1_end) && phase1_end > 1 && phase1_end < n_grp
  p1_mat <- if (has_p2) grp[seq_len(phase1_end), , drop = FALSE] else grp
  p2_mat <- if (has_p2) grp[seq(phase1_end + 1L, n_grp), , drop = FALSE] else NULL

  q_obj <- switch(
    chart_type,
    ewma = qcc::ewma(p1_mat, lambda = lambda, nsigmas = nsigmas, newdata = p2_mat, plot = FALSE),
    cusum = qcc::cusum(p1_mat, decision.interval = decision_interval, se.shift = se_shift, newdata = p2_mat, plot = FALSE),
    qcc::qcc(p1_mat, type = chart_type, nsigmas = nsigmas, newdata = p2_mat, plot = FALSE)
  )

  cap_obj <- NULL
  if (!is.null(spec_limits) && length(spec_limits) == 2 && any(!is.na(spec_limits))) {
    cap_obj <- qcc::processCapability(
      q_obj,
      spec.limits = spec_limits,
      target = target,
      plot = FALSE
    )
  }

  list(qcc_obj = q_obj, capability_obj = cap_obj)
}
`;

  const modControlChartsR = `#' Control Charts & Capability Shiny Module (luca-scr/qcc + plotly)
#' @keywords internal
mod_control_charts_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  bucket_opts <- sortable::sortable_options(
    group = list(name = ns("spc_vars"), pull = "clone", put = TRUE)
  )

  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "SQC Variables (qcc)",
      sortable::rank_list(
        text = "Columns",
        labels = vars,
        input_id = ns("var_palette"),
        options = sortable::sortable_options(
          group = list(name = ns("spc_vars"), pull = "clone", put = FALSE),
          sort = FALSE
        )
      ),
      sortable::rank_list(text = "Measurement (Y)", labels = NULL, input_id = ns("zone_measure"), options = bucket_opts),
      sortable::rank_list(text = "Subgroup / Sample", labels = NULL, input_id = ns("zone_subgroup"), options = bucket_opts),
      sortable::rank_list(text = "Sample Size (p/np/u)", labels = NULL, input_id = ns("zone_size"), options = bucket_opts),
      shiny::selectInput(
        ns("chart_type"),
        "Chart Type",
        choices = c(
          "X-bar" = "xbar", "R (Range)" = "R", "S (Std Dev)" = "S",
          "Individuals (xbar.one)" = "xbar.one", "EWMA" = "ewma", "CUSUM" = "cusum",
          "p (Proportion)" = "p", "np (Count)" = "np", "c (Defects)" = "c", "u (Per Unit)" = "u"
        )
      ),
      shiny::numericInput(ns("phase1_end"), "Phase I End Subgroup", value = 25, min = 2),
      shiny::numericInput(ns("nsigmas"), "Control Limit Sigmas", value = 3, min = 1, max = 5, step = 0.5),
      shiny::numericInput(ns("lsl"), "LSL (Lower Spec Limit)", value = NA),
      shiny::numericInput(ns("usl"), "USL (Upper Spec Limit)", value = NA)
    ),
    bslib::card(
      bslib::card_header("Interactive qcc Control Chart (ggplot2 + plotly)"),
      plotly::plotlyOutput(ns("qcc_plot"), height = "380px")
    ),
    bslib::card(
      bslib::card_header("Process Capability Analysis (qcc::processCapability)"),
      plotly::plotlyOutput(ns("cap_plot"), height = "320px")
    )
  )
}

mod_control_charts_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    pick_last <- function(vec) if (length(vec) > 0) vec[[length(vec)]] else NULL

    spc_res <- shiny::reactive({
      m <- pick_last(input$zone_measure)
      shiny::req(m)
      lsl <- if (!is.na(input$lsl)) input$lsl else NA_real_
      usl <- if (!is.na(input$usl)) input$usl else NA_real_
      specs <- if (!is.na(lsl) || !is.na(usl)) c(lsl, usl) else NULL

      build_qcc_analysis(
        data = data,
        measure = m,
        subgroup = pick_last(input$zone_subgroup),
        size_col = pick_last(input$zone_size),
        chart_type = input$chart_type %||% "xbar",
        phase1_end = input$phase1_end,
        nsigmas = input$nsigmas %||% 3,
        spec_limits = specs
      )
    })

    output$qcc_plot <- plotly::renderPlotly({
      res <- spc_res()
      plotly::ggplotly(plot(res$qcc_obj))
    })

    output$cap_plot <- plotly::renderPlotly({
      res <- spc_res()
      shiny::req(res$capability_obj)
      plotly::ggplotly(plot(res$capability_obj))
    })
  })
}
`;

  const runMcSimulationR = `#' Run Monte Carlo Simulation on a Fitted Model or Formula
#'
#' Fits an OLS linear model \`lm(response ~ predictors)\` on \`data\`, samples
#' input factors from specified distributions, propagates residual noise, and
#' computes simulated capability & out-of-spec metrics.
#'
#' @param data A \`data.frame\`.
#' @param response Response variable name.
#' @param predictors Character vector of numeric predictor column names.
#' @param factor_specs Named list of distribution specs, e.g.
#'   \`list(wt = list(dist = "normal", p1 = 3.2, p2 = 0.8))\`.
#' @param n_trials Number of Monte Carlo draws (default \`5000\`).
#' @param include_noise Logical; add residual \`rnorm(n_trials, 0, sigma)\`.
#' @param lsl,usl Optional specification limits.
#' @param seed Integer RNG seed.
#'
#' @return A list containing \`sim_y\`, \`summary\`, \`sensitivity\`, and \`model\`.
#' @export
run_mc_simulation <- function(
  data,
  response,
  predictors,
  factor_specs = NULL,
  n_trials = 5000L,
  include_noise = TRUE,
  lsl = NA_real_,
  usl = NA_real_,
  seed = 1234L
) {
  stopifnot(is.data.frame(data), response %in% names(data), length(predictors) >= 1L)
  set.seed(seed)

  fml <- stats::reformulate(predictors, response = response)
  fit <- stats::lm(fml, data = data)

  sim_inputs <- lapply(predictors, function(p) {
    spec <- factor_specs[[p]]
    vals <- data[[p]]
    vals <- vals[is.finite(vals)]
    dist <- if (!is.null(spec$dist)) spec$dist else "normal"
    p1 <- if (!is.null(spec$p1)) spec$p1 else mean(vals)
    p2 <- if (!is.null(spec$p2)) spec$p2 else stats::sd(vals)

    switch(
      dist,
      uniform = stats::runif(n_trials, min = p1, max = p2),
      lognormal = stats::rlnorm(n_trials, meanlog = p1, sdlog = p2),
      fixed = rep(p1, n_trials),
      stats::rnorm(n_trials, mean = p1, sd = p2)
    )
  })
  names(sim_inputs) <- predictors
  sim_df <- as.data.frame(sim_inputs)

  sim_y <- as.numeric(stats::predict(fit, newdata = sim_df))
  if (isTRUE(include_noise)) {
    sim_y <- sim_y + stats::rnorm(n_trials, mean = 0, sd = summary(fit)$sigma)
  }

  corrs <- vapply(predictors, function(p) {
    if (stats::sd(sim_df[[p]]) == 0) 0 else stats::cor(sim_df[[p]], sim_y)
  }, numeric(1))
  r2_share <- if (sum(corrs^2) > 0) (corrs^2 / sum(corrs^2)) * 100 else rep(0, length(corrs))

  oos_low <- if (!is.na(lsl)) mean(sim_y < lsl) else 0
  oos_high <- if (!is.na(usl)) mean(sim_y > usl) else 0
  sim_sd <- stats::sd(sim_y)
  sim_mean <- mean(sim_y)
  cpk <- if (sim_sd > 0 && (!is.na(lsl) || !is.na(usl))) {
    min(c(
      if (!is.na(lsl)) (sim_mean - lsl) / (3 * sim_sd),
      if (!is.na(usl)) (usl - sim_mean) / (3 * sim_sd)
    ), na.rm = TRUE)
  } else {
    NA_real_
  }

  list(
    sim_y = sim_y,
    model = fit,
    summary = list(
      mean = sim_mean,
      sd = sim_sd,
      p05 = stats::quantile(sim_y, 0.05),
      median = stats::median(sim_y),
      p95 = stats::quantile(sim_y, 0.95),
      oos_pct = (oos_low + oos_high) * 100,
      cpk = cpk
    ),
    sensitivity = data.frame(factor = predictors, variance_pct = r2_share)
  )
}
`;

  const modMcSimulationR = `#' Monte Carlo Simulation Shiny Module
#' @keywords internal
mod_mc_simulation_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "Monte Carlo Profiler",
      shiny::selectInput(ns("response"), "Response (Y)", choices = vars),
      shiny::selectizeInput(ns("predictors"), "Input Factors (X)", choices = vars, multiple = TRUE),
      shiny::numericInput(ns("n_trials"), "Trials", value = 5000, min = 500, max = 50000, step = 500),
      shiny::checkboxInput(ns("noise"), "Include Residual Noise (RMSE)", value = TRUE),
      shiny::numericInput(ns("lsl"), "LSL", value = NA),
      shiny::numericInput(ns("usl"), "USL", value = NA)
    ),
    bslib::card(
      bslib::card_header("Simulated Output Distribution (ggplot2 + plotly)"),
      plotly::plotlyOutput(ns("mc_hist"), height = "340px")
    ),
    bslib::card(
      bslib::card_header("Sensitivity: Variance Contribution (%)"),
      plotly::plotlyOutput(ns("mc_tornado"), height = "260px")
    )
  )
}

mod_mc_simulation_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    mc_res <- shiny::reactive({
      shiny::req(input$response, length(input$predictors) >= 1L)
      run_mc_simulation(
        data = data,
        response = input$response,
        predictors = setdiff(input$predictors, input$response),
        n_trials = input$n_trials %||% 5000L,
        include_noise = isTRUE(input$noise),
        lsl = if (!is.na(input$lsl)) input$lsl else NA_real_,
        usl = if (!is.na(input$usl)) input$usl else NA_real_
      )
    })

    output$mc_hist <- plotly::renderPlotly({
      res <- mc_res()
      p <- ggplot2::ggplot(data.frame(y = res$sim_y), ggplot2::aes(x = y)) +
        ggplot2::geom_histogram(bins = 45, fill = "#1D4ED8", color = "white", alpha = 0.85) +
        ggplot2::theme_minimal()
      plotly::ggplotly(p)
    })

    output$mc_tornado <- plotly::renderPlotly({
      res <- mc_res()
      p <- ggplot2::ggplot(res$sensitivity, ggplot2::aes(x = stats::reorder(factor, variance_pct), y = variance_pct)) +
        ggplot2::geom_col(fill = "#1D4ED8") +
        ggplot2::coord_flip() +
        ggplot2::labs(x = NULL, y = "Variance Share (%)") +
        ggplot2::theme_minimal()
      plotly::ggplotly(p)
    })
  })
}
`;

  const computeSummaryStatsR = `#' Compute Summary Statistics with Standard Error and Student's t Confidence Intervals
#'
#' Calculates N, Missing, Mean, SD, SE (\`sd / sqrt(n)\`), two-sided Student's t
#' confidence interval bounds (\`mean +/- t_crit * SE\`), and five-number quantiles
#' overall or stratified by grouping columns.
#'
#' @param data A \`data.frame\`.
#' @param var Numeric column name to summarize.
#' @param group_vars Optional character vector of categorical grouping columns.
#' @param conf_level Confidence level in (0, 1), default \`0.95\`.
#'
#' @return A \`data.frame\` with summary metrics per group.
#' @export
compute_summary_stats <- function(data, var, group_vars = NULL, conf_level = 0.95) {
  stopifnot(is.data.frame(data), var %in% names(data))
  alpha <- 1 - conf_level

  summarize_vec <- function(x) {
    n_miss <- sum(is.na(x))
    xv <- x[is.finite(x)]
    n <- length(xv)
    if (n == 0L) {
      return(data.frame(
        N = 0L, Missing = n_miss, Mean = NA_real_, SD = NA_real_, SE = NA_real_,
        CI_Lower = NA_real_, CI_Upper = NA_real_, Min = NA_real_,
        Q25 = NA_real_, Median = NA_real_, Q75 = NA_real_, IQR = NA_real_, Max = NA_real_
      ))
    }
    m <- mean(xv)
    s <- if (n > 1L) stats::sd(xv) else 0
    se <- s / sqrt(n)
    t_crit <- if (n > 1L) stats::qt(1 - alpha / 2, df = n - 1L) else 0
    qs <- stats::quantile(xv, probs = c(0, 0.25, 0.5, 0.75, 1), names = FALSE)
    data.frame(
      N = n,
      Missing = n_miss,
      Mean = m,
      SD = s,
      SE = se,
      CI_Lower = m - t_crit * se,
      CI_Upper = m + t_crit * se,
      Min = qs[1],
      Q25 = qs[2],
      Median = qs[3],
      Q75 = qs[4],
      IQR = qs[4] - qs[2],
      Max = qs[5],
      stringsAsFactors = FALSE
    )
  }

  valid_groups <- intersect(group_vars %||% character(0), names(data))
  if (length(valid_groups) == 0L) {
    out <- summarize_vec(data[[var]])
    out$Group <- "Overall"
    return(out[, c("Group", setdiff(names(out), "Group"))])
  }

  split_key <- interaction(data[valid_groups], drop = TRUE, sep = " | ")
  parts <- split(data[[var]], split_key)
  rows <- lapply(names(parts), function(nm) {
    df_row <- summarize_vec(parts[[nm]])
    df_row$Group <- nm
    df_row
  })
  res <- do.call(rbind, rows)
  rownames(res) <- NULL
  res[, c("Group", setdiff(names(res), "Group"))]
}
`;

  const modSummaryStatsR = `#' Descriptive Summary Statistics (SE & Confidence Intervals) Shiny Module
#' @keywords internal
mod_summary_stats_ui <- function(id, num_vars, cat_vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 270,
      title = "Summary Statistics",
      shiny::selectInput(ns("var"), "Response Variable (Numeric)", choices = num_vars),
      shiny::selectizeInput(ns("groups"), "Group By (Categorical)", choices = cat_vars, multiple = TRUE),
      shiny::selectInput(
        ns("conf_level"),
        "Confidence Level (Student's t)",
        choices = c("90% CI" = 0.90, "95% CI" = 0.95, "99% CI" = 0.99),
        selected = 0.95
      )
    ),
    bslib::card(
      bslib::card_header("Descriptive Summary Table (Mean, SD, SE & Confidence Interval)"),
      DT::DTOutput(ns("summary_tbl"))
    )
  )
}

mod_summary_stats_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$summary_tbl <- DT::renderDT({
      shiny::req(input$var)
      df <- compute_summary_stats(
        data = data,
        var = input$var,
        group_vars = input$groups,
        conf_level = as.numeric(input$conf_level %||% 0.95)
      )
      num_cols <- setdiff(names(df), c("Group", "N", "Missing"))
      dt <- DT::datatable(df, rownames = FALSE, options = list(pageLength = 15, scrollX = TRUE))
      DT::formatRound(dt, columns = num_cols, digits = 3)
    })
  })
}
`;

  const buildGageRrR = `#' Measurement System Analysis (Variable Gage R&R & Attribute Agreement)
#'
#' Runs Crossed or Nested ANOVA Gage R&R via \`SixSigma::ss.rr()\` or Attribute
#' Agreement analysis (Fleiss' and Cohen's Kappa via \`irr\`) for pass/fail inspection.
#'
#' @param data A \`data.frame\`.
#' @param part Part / unit identifier column name.
#' @param operator Operator / appraiser column name.
#' @param measure Numeric measurement column (for variable Gage R&R).
#' @param rating Categorical inspection rating column (for attribute agreement).
#' @param reference Optional reference standard column (for attribute agreement).
#' @param mode Either \`"gage_rr"\` or \`"attribute"\`.
#' @param study_type Either \`"crossed"\` or \`"nested"\`.
#' @param lsl,usl Optional specification limits for \`%Tolerance\`.
#' @param sigma Study variation multiplier (\`6\` or \`5.15\`).
#' @param alpha_pool Interaction pooling p-value threshold (default \`0.25\`).
#'
#' @return A list containing variance components, ANOVA / kappa metrics, and summary tables.
#' @export
build_gage_rr <- function(
  data,
  part,
  operator,
  measure = NULL,
  rating = NULL,
  reference = NULL,
  mode = "gage_rr",
  study_type = "crossed",
  lsl = NA_real_,
  usl = NA_real_,
  sigma = 6,
  alpha_pool = 0.25
) {
  stopifnot(is.data.frame(data), part %in% names(data), operator %in% names(data))

  if (identical(mode, "attribute")) {
    stopifnot(!is.null(rating), rating %in% names(data))
    df <- data[, c(part, operator, rating, intersect(reference, names(data))), drop = FALSE]
    df <- stats::na.omit(df)
    wide <- stats::reshape(
      transform(df, .trial = stats::ave(seq_len(nrow(df)), df[[part]], df[[operator]], FUN = seq_along)),
      idvar = c(part, ".trial"),
      timevar = operator,
      direction = "wide"
    )
    rater_cols <- setdiff(names(wide), c(part, ".trial", reference))
    fleiss <- irr::kappam.fleiss(wide[, rater_cols, drop = FALSE])
    vs_ref <- if (!is.null(reference) && reference %in% names(df)) {
      vapply(unique(df[[operator]]), function(op) {
        sub_df <- df[df[[operator]] == op, , drop = FALSE]
        mean(as.character(sub_df[[rating]]) == as.character(sub_df[[reference]])) * 100
      }, numeric(1))
    } else {
      NULL
    }
    return(list(mode = "attribute", fleiss_kappa = fleiss, vs_reference_pct = vs_ref))
  }

  stopifnot(!is.null(measure), measure %in% names(data))
  df <- data
  df[[part]] <- as.factor(df[[part]])
  df[[operator]] <- as.factor(df[[operator]])

  args <- list(
    var = as.name(measure),
    part = as.name(part),
    appr = as.name(operator),
    data = df,
    sigma = sigma,
    alphaLim = alpha_pool,
    method = study_type,
    print_plot = FALSE
  )
  if (!is.na(lsl)) args$lsl <- lsl
  if (!is.na(usl)) args$usl <- usl

  rr_res <- do.call(SixSigma::ss.rr, args)
  list(mode = "gage_rr", study_type = study_type, ss_rr = rr_res)
}
`;

  const modGageRrR = `#' MSA (Gage R&R & Attribute Agreement) Shiny Module
#' @keywords internal
mod_gage_rr_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "MSA / Gage R&R",
      shiny::radioButtons(ns("mode"), "Study Mode", choices = c("Variable Gage R&R" = "gage_rr", "Attribute Agreement" = "attribute")),
      shiny::selectInput(ns("part"), "Part / Unit", choices = vars),
      shiny::selectInput(ns("operator"), "Operator / Appraiser", choices = vars),
      shiny::selectInput(ns("measure"), "Measurement (Numeric)", choices = vars),
      shiny::selectInput(ns("study_type"), "Model", choices = c("Crossed" = "crossed", "Nested (Op[Part])" = "nested")),
      shiny::numericInput(ns("lsl"), "LSL", value = NA),
      shiny::numericInput(ns("usl"), "USL", value = NA)
    ),
    bslib::card(
      bslib::card_header("Gage R&R Summary & Variance Components"),
      shiny::verbatimTextOutput(ns("rr_summary"))
    )
  )
}

mod_gage_rr_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$rr_summary <- shiny::renderPrint({
      shiny::req(input$part, input$operator)
      build_gage_rr(
        data = data,
        part = input$part,
        operator = input$operator,
        measure = input$measure,
        rating = input$measure,
        mode = input$mode %||% "gage_rr",
        study_type = input$study_type %||% "crossed",
        lsl = if (!is.na(input$lsl)) input$lsl else NA_real_,
        usl = if (!is.na(input$usl)) input$usl else NA_real_
      )
    })
  })
}
`;

  const fitNonnormalCapabilityR = `#' Distribution Fitting & Non-Normal Process Capability (ISO 22514 + Box-Cox)
#'
#' Fits Normal, LogNormal, Weibull, Gamma, and Exponential distributions via
#' \`fitdistrplus::fitdist()\`, ranks them by AIC / BIC / Anderson-Darling A^2,
#' and computes quantile-based \`Pp\` / \`Ppk\` plus optional Box-Cox capability.
#'
#' @param data A \`data.frame\`.
#' @param measure Numeric measurement column name.
#' @param dist Selected distribution: \`"normal"\`, \`"lognormal"\`, \`"weibull"\`,
#'   \`"gamma"\`, or \`"exponential"\`.
#' @param lsl,usl,target Optional specification limits and nominal target.
#' @param use_boxcox Logical; estimate optimal Box-Cox lambda via \`MASS::boxcox()\`.
#'
#' @return A list containing \`gof_table\`, \`fitted_model\`, \`capability\`, and \`boxcox\`.
#' @export
fit_nonnormal_capability <- function(
  data,
  measure,
  dist = "weibull",
  lsl = NA_real_,
  usl = NA_real_,
  target = NA_real_,
  use_boxcox = TRUE
) {
  stopifnot(is.data.frame(data), measure %in% names(data))
  x <- data[[measure]]
  x <- x[is.finite(x)]
  if (length(x) < 5L) rlang::abort("Need at least 5 finite observations.")

  candidates <- c(normal = "norm", lognormal = "lnorm", weibull = "weibull", gamma = "gamma", exponential = "exp")
  fits <- lapply(names(candidates), function(nm) {
    r_name <- candidates[[nm]]
    if (r_name != "norm" && any(x <= 0)) return(NULL)
    tryCatch(fitdistrplus::fitdist(x, r_name), error = function(e) NULL)
  })
  names(fits) <- names(candidates)
  valid_fits <- Filter(Negate(is.null), fits)

  gof_rows <- lapply(names(valid_fits), function(nm) {
    f <- valid_fits[[nm]]
    g <- fitdistrplus::gofstat(f)
    data.frame(
      Distribution = nm,
      AIC = f$aic,
      BIC = f$bic,
      AD = if (!is.null(g$ad)) as.numeric(g$ad) else NA_real_,
      stringsAsFactors = FALSE
    )
  })
  gof_table <- do.call(rbind, gof_rows)
  gof_table <- gof_table[order(gof_table$AD, gof_table$AIC), , drop = FALSE]

  active_fit <- if (dist %in% names(valid_fits)) valid_fits[[dist]] else valid_fits[[1]]
  qfn <- match.fun(paste0("q", active_fit$distname))
  pfn <- match.fun(paste0("p", active_fit$distname))
  est <- as.list(active_fit$estimate)
  q00135 <- do.call(qfn, c(list(p = 0.00135), est))
  q50 <- do.call(qfn, c(list(p = 0.50), est))
  q99865 <- do.call(qfn, c(list(p = 0.99865), est))

  pp <- if (!is.na(lsl) && !is.na(usl)) (usl - lsl) / (q99865 - q00135) else NA_real_
  ppl <- if (!is.na(lsl)) (q50 - lsl) / (q50 - q00135) else NA_real_
  ppu <- if (!is.na(usl)) (usl - q50) / (q99865 - q50) else NA_real_
  ppk <- if (!is.na(ppl) || !is.na(ppu)) min(c(ppl, ppu), na.rm = TRUE) else NA_real_

  p_low <- if (!is.na(lsl)) do.call(pfn, c(list(q = lsl), est)) else 0
  p_high <- if (!is.na(usl)) 1 - do.call(pfn, c(list(q = usl), est)) else 0

  bc_res <- NULL
  if (isTRUE(use_boxcox) && all(x > 0)) {
    bc <- MASS::boxcox(x ~ 1, plotit = FALSE)
    lam <- bc$x[which.max(bc$y)]
    tx <- if (abs(lam) < 1e-4) log(x) else (x^lam - 1) / lam
    t_lsl <- if (!is.na(lsl) && lsl > 0) (if (abs(lam) < 1e-4) log(lsl) else (lsl^lam - 1) / lam) else NA_real_
    t_usl <- if (!is.na(usl) && usl > 0) (if (abs(lam) < 1e-4) log(usl) else (usl^lam - 1) / lam) else NA_real_
    bc_res <- list(lambda = lam, mean = mean(tx), sd = stats::sd(tx), lsl = t_lsl, usl = t_usl)
  }

  list(
    gof_table = gof_table,
    fitted_model = active_fit,
    capability = list(pp = pp, ppl = ppl, ppu = ppu, ppk = ppk, expected_ppm = (p_low + p_high) * 1e6),
    boxcox = bc_res
  )
}
`;

  const modDistCapabilityR = `#' Distribution Fitting & Non-Normal Capability Shiny Module
#' @keywords internal
mod_dist_capability_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "Distribution & Capability",
      shiny::selectInput(ns("measure"), "Measurement (Numeric)", choices = vars),
      shiny::selectInput(
        ns("dist"),
        "Fitted Distribution",
        choices = c("Normal" = "normal", "LogNormal" = "lognormal", "Weibull" = "weibull", "Gamma" = "gamma", "Exponential" = "exponential"),
        selected = "weibull"
      ),
      shiny::numericInput(ns("lsl"), "LSL", value = NA),
      shiny::numericInput(ns("usl"), "USL", value = NA),
      shiny::checkboxInput(ns("boxcox"), "Compute Box-Cox Transformation", value = TRUE)
    ),
    bslib::card(
      bslib::card_header("Goodness-of-Fit Comparison (AIC, BIC, Anderson-Darling A^2)"),
      DT::DTOutput(ns("gof_tbl"))
    ),
    bslib::card(
      bslib::card_header("Fitted Density & ISO 22514 Quantile Capability"),
      plotly::plotlyOutput(ns("dist_plot"), height = "340px")
    )
  )
}

mod_dist_capability_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    fit_res <- shiny::reactive({
      shiny::req(input$measure)
      fit_nonnormal_capability(
        data = data,
        measure = input$measure,
        dist = input$dist %||% "weibull",
        lsl = if (!is.na(input$lsl)) input$lsl else NA_real_,
        usl = if (!is.na(input$usl)) input$usl else NA_real_,
        use_boxcox = isTRUE(input$boxcox)
      )
    })

    output$gof_tbl <- DT::renderDT({
      res <- fit_res()
      DT::datatable(res$gof_table, rownames = FALSE, options = list(dom = "t")) |>
        DT::formatRound(columns = c("AIC", "BIC", "AD"), digits = 3)
    })

    output$dist_plot <- plotly::renderPlotly({
      res <- fit_res()
      x <- data[[input$measure]]
      x <- x[is.finite(x)]
      p <- ggplot2::ggplot(data.frame(x = x), ggplot2::aes(x = x)) +
        ggplot2::geom_histogram(ggplot2::aes(y = ggplot2::after_stat(density)), bins = 25, fill = "#CBD5E1", color = "white") +
        ggplot2::stat_function(
          fun = match.fun(paste0("d", res$fitted_model$distname)),
          args = as.list(res$fitted_model$estimate),
          color = "#1D4ED8",
          linewidth = 1
        ) +
        ggplot2::theme_minimal()
      plotly::ggplotly(p)
    })
  })
}
`;

  const buildDoeRsmR = `#' DOE & Response Surface Model Builder (FrF2 + rsm)
#'
#' Fits first-order, two-factor interaction, or second-order RSM models using
#' \`rsm::rsm()\`, ranks standardized effects, and supports \`FrF2::FrF2()\` design generation.
#'
#' @param data A \`data.frame\`.
#' @param response Response variable name.
#' @param factors Character vector of factor column names (2 to 4 factors).
#' @param quadratic Logical; include second-order SO() terms via \`rsm::rsm()\`.
#'
#' @return A list with \`model\`, \`anova_table\`, and \`coefficients\`.
#' @export
build_doe_rsm <- function(data, response, factors, quadratic = TRUE) {
  stopifnot(is.data.frame(data), response %in% names(data), length(factors) >= 2L)
  rhs <- if (isTRUE(quadratic)) {
    paste0("SO(", paste(factors, collapse = ", "), ")")
  } else {
    paste0("FO(", paste(factors, collapse = ", "), ") + TWI(", paste(factors, collapse = ", "), ")")
  }
  fml <- stats::as.formula(paste(response, "~", rhs))
  fit <- rsm::rsm(fml, data = data)
  sm <- summary(fit)
  list(
    model = fit,
    coefficients = as.data.frame(sm$coefficients),
    r_squared = sm$r.squared,
    adj_r_squared = sm$adj.r.squared
  )
}
`;

  const modDoeRsmR = `#' DOE & Response Surface Shiny Module
#' @keywords internal
mod_doe_rsm_ui <- function(id, num_vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "DOE & RSM Profiler",
      shiny::selectInput(ns("resp"), "Response Y", choices = num_vars),
      shiny::selectizeInput(ns("factors"), "Factors (2-4)", choices = num_vars, multiple = TRUE, selected = head(num_vars, 3)),
      shiny::checkboxInput(ns("quad"), "Include Quadratic (SO) Terms", value = TRUE)
    ),
    bslib::card(
      bslib::card_header("RSM Model Summary (rsm::rsm)"),
      shiny::verbatimTextOutput(ns("doe_summary"))
    )
  )
}

mod_doe_rsm_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$doe_summary <- shiny::renderPrint({
      shiny::req(input$resp, length(input$factors) >= 2L)
      res <- build_doe_rsm(data, response = input$resp, factors = input$factors, quadratic = isTRUE(input$quad))
      summary(res$model)
    })
  })
}
`;

  const buildReliabilityR = `#' Weibull & LogNormal Censored Reliability Analysis (survival)
#'
#' Fits right-censored parametric survival models using \`survival::survreg()\`,
#' extracting shape, scale, and B10 / B50 / B90 life quantiles with confidence intervals.
#'
#' @param data A \`data.frame\`.
#' @param time Numeric failure or censoring time column.
#' @param event Numeric or logical event indicator (1 = failed, 0 = right-censored).
#' @param group Optional stress/group column name.
#' @param dist Parametric distribution: \`"weibull"\` or \`"lognormal"\`.
#'
#' @return A list containing \`fit\`, \`quantiles\`, and \`kaplan_meier\`.
#' @export
build_reliability_weibull <- function(data, time, event, group = NULL, dist = "weibull") {
  stopifnot(is.data.frame(data), time %in% names(data), event %in% names(data))
  ev <- if (is.numeric(data[[event]])) data[[event]] else ifelse(tolower(as.character(data[[event]])) %in% c("censored", "0", "false", "suspended"), 0, 1)
  rhs <- if (!is.null(group) && nzchar(group) && group %in% names(data)) group else "1"
  fml <- stats::as.formula(paste0("survival::Surv(", time, ", ev) ~ ", rhs))
  fit <- survival::survreg(fml, data = data, dist = dist)
  km <- survival::survfit(stats::as.formula(paste0("survival::Surv(", time, ", ev) ~ 1")), data = data)
  qs <- stats::predict(fit, newdata = data[1, , drop = FALSE], type = "quantile", p = c(0.10, 0.50, 0.90), se.fit = TRUE)
  list(fit = fit, quantiles = qs, kaplan_meier = km)
}
`;

  const modReliabilityR = `#' Reliability & Life Data Analysis Shiny Module
#' @keywords internal
mod_reliability_ui <- function(id, vars, num_vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "Weibull & ALT Life Data",
      shiny::selectInput(ns("time"), "Time / Cycles", choices = num_vars),
      shiny::selectInput(ns("censor"), "Censor / Status", choices = vars),
      shiny::selectInput(ns("group"), "Stress / Group (Optional)", choices = c("None" = "", vars)),
      shiny::selectInput(ns("dist"), "Distribution", choices = c("Weibull" = "weibull", "LogNormal" = "lognormal"))
    ),
    bslib::card(
      bslib::card_header("survreg Life Model & B10/B50 Quantiles"),
      shiny::verbatimTextOutput(ns("rel_summary"))
    )
  )
}

mod_reliability_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$rel_summary <- shiny::renderPrint({
      shiny::req(input$time, input$censor)
      res <- build_reliability_weibull(data, time = input$time, event = input$censor, group = input$group, dist = input$dist %||% "weibull")
      summary(res$fit)
    })
  })
}
`;

  const buildVarianceCompR = `#' Hierarchical Multi-Vari & REML Variance Components (VCA + lme4)
#'
#' Estimates nested variance component percentages using \`lme4::lmer()\` REML
#' or \`VCA::anovaVCA()\` across hierarchical manufacturing factors (e.g., Lot / Cavity / Part).
#'
#' @param data A \`data.frame\`.
#' @param measure Numeric response column name.
#' @param levels Character vector of hierarchical grouping columns (outer to inner).
#'
#' @return A list with \`vca_fit\` and \`variance_table\`.
#' @export
build_variance_components <- function(data, measure, levels) {
  stopifnot(is.data.frame(data), measure %in% names(data), length(levels) >= 1L)
  nested_terms <- vapply(seq_along(levels), function(i) paste(levels[1:i], collapse = ":"), character(1))
  fml <- stats::as.formula(paste(measure, "~", paste(nested_terms, collapse = " / ")))
  fit <- VCA::anovaVCA(fml, Data = data)
  list(vca_fit = fit, variance_table = as.data.frame(fit$aov.tab))
}
`;

  const modVarianceCompR = `#' Multi-Vari & Variance Components Shiny Module
#' @keywords internal
mod_variance_comp_ui <- function(id, vars, num_vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "Multi-Vari Hierarchy",
      shiny::selectInput(ns("measure"), "Response Y", choices = num_vars),
      shiny::selectizeInput(ns("levels"), "Hierarchy Levels (Outer -> Inner)", choices = vars, multiple = TRUE, selected = head(vars[vars != num_vars[1]], 3))
    ),
    bslib::card(
      bslib::card_header("Nested Variance Components (VCA::anovaVCA)"),
      shiny::verbatimTextOutput(ns("mv_summary"))
    )
  )
}

mod_variance_comp_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$mv_summary <- shiny::renderPrint({
      shiny::req(input$measure, length(input$levels) >= 1L)
      res <- build_variance_components(data, measure = input$measure, levels = input$levels)
      res$vca_fit
    })
  })
}
`;

  const buildAnovaModelR = `#' Fit one-way or multi-way ANOVA or an OLS linear model
#' @param data A data frame.
#' @param response Response column name.
#' @param predictors Predictor or factor column names.
#' @param type Either "anova" or "lm".
#' @return A list containing the fitted model and optional Tukey post-hoc results.
#' @export
build_anova_model <- function(data, response, predictors, type = c("anova", "lm")) {
  type <- match.arg(type)
  predictors <- unique(as.character(predictors))
  vars <- c(response, predictors)
  if (!all(vars %in% names(data))) stop("Unknown response or predictor column.")
  if (!length(predictors)) stop("Select at least one predictor.")
  form <- if (type == "anova") stats::as.formula(paste(response, "~", paste(predictors, collapse = " * "))) else stats::reformulate(predictors, response = response)
  model <- if (type == "anova") stats::aov(form, data = data) else stats::lm(form, data = data)
  posthoc <- if (type == "anova" && length(predictors) == 1L) stats::TukeyHSD(model) else NULL
  list(model = model, anova = stats::anova(model), posthoc = posthoc,
       interaction_plot = if (type == "anova" && length(predictors) > 1L) form else NULL,
       vif = if (type == "lm" && length(predictors) > 1L) {
         vapply(predictors, function(v) {
           others <- setdiff(predictors, v)
           fit <- stats::lm(stats::reformulate(others, response = v), data = data)
           1 / max(1 - summary(fit)$r.squared, .Machine$double.eps)
         }, numeric(1))
       } else NULL,
       diagnostics = if (type == "lm") stats::residuals(model) else NULL)
}

mod_anova_model_ui <- function(id, vars, num_vars) {
  ns <- shiny::NS(id)
  shiny::tagList(shiny::selectInput(ns("response"), "Response (Y)", num_vars),
    shiny::selectizeInput(ns("predictors"), "Predictors / factors (X)", vars, multiple = TRUE),
    shiny::radioButtons(ns("type"), "Model", c("ANOVA" = "anova", "OLS regression" = "lm"), inline = TRUE),
    shiny::verbatimTextOutput(ns("summary")), shiny::plotOutput(ns("diagnostics"), height = 440))
}
mod_anova_model_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    fit <- shiny::reactive(build_anova_model(data, input$response, input$predictors, input$type))
    output$summary <- shiny::renderPrint({ print(summary(fit()$model)); if (!is.null(fit()$posthoc)) print(fit()$posthoc); if (!is.null(fit()$vif)) print(fit()$vif) })
    output$diagnostics <- shiny::renderPlot({ if (input$type == "lm") { old <- graphics::par(mfrow = c(2, 2)); on.exit(graphics::par(old)); plot(fit()$model) } else if (length(input$predictors) > 1) { graphics::interaction.plot(data[[input$predictors[1]]], data[[input$predictors[2]]], data[[input$response]]) } })
  })
}
`;

  const resamplingR = `#' Bootstrap intervals and two-sample permutation tests
#' @param x Numeric sample.
#' @param statistic Function accepting a numeric vector.
#' @param R Number of resamples.
#' @param conf Confidence level for the intervals.
#' @param seed Optional random seed.
#' @return Bootstrap estimates and percentile / BCa confidence intervals.
#' @export
bootstrap_ci <- function(x, statistic = mean, R = 2000L, conf = 0.95, seed = NULL) {
  x <- stats::na.omit(as.numeric(x)); if (length(x) < 2L) stop("At least two observations are required.")
  if (!is.null(seed)) set.seed(seed)
  estimate <- statistic(x)
  draws <- replicate(R, statistic(sample(x, length(x), replace = TRUE)))
  alpha <- (1 - conf) / 2
  z0 <- stats::qnorm(mean(draws < estimate))
  jack <- vapply(seq_along(x), function(i) statistic(x[-i]), numeric(1))
  jm <- mean(jack); accel <- sum((jm - jack)^3) / (6 * sum((jm - jack)^2)^(3/2))
  z <- stats::qnorm(c(alpha, 1 - alpha))
  adj <- stats::pnorm(z0 + (z0 + z) / (1 - accel * (z0 + z)))
  list(estimate = estimate, percentile = stats::quantile(draws, c(alpha, 1 - alpha)),
       bca = stats::quantile(draws, pmin(1, pmax(0, adj))), draws = draws)
}

#' Permutation test for difference in two means
#' @param x,y Numeric samples.
#' @param R Number of random permutations.
#' @param alternative Alternative hypothesis.
#' @param seed Optional random seed.
#' @return Observed difference, p-value, and null distribution.
#' @export
permutation_test <- function(x, y, R = 5000L, alternative = c("two.sided", "less", "greater"), seed = NULL) {
  alternative <- match.arg(alternative); x <- stats::na.omit(x); y <- stats::na.omit(y)
  if (!length(x) || !length(y)) stop("Both groups need observations.")
  if (!is.null(seed)) set.seed(seed)
  observed <- mean(x) - mean(y); pooled <- c(x, y); n <- length(x)
  null <- replicate(R, { z <- sample(pooled); mean(z[seq_len(n)]) - mean(z[-seq_len(n)]) })
  extreme <- switch(alternative, two.sided = abs(null) >= abs(observed), less = null <= observed, greater = null >= observed)
  list(statistic = observed, p.value = (sum(extreme) + 1) / (R + 1), null = null)
}

mod_resampling_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  shiny::tagList(shiny::selectInput(ns("variable"), "Variable", vars),
    shiny::selectInput(ns("variable2"), "Second sample variable", vars),
    shiny::selectInput(ns("statistic"), "Statistic", c("Mean" = "mean", "Median" = "median")),
    shiny::numericInput(ns("R"), "Bootstrap replicates", 2000, min = 100),
    shiny::numericInput(ns("seed"), "Seed", 42), shiny::verbatimTextOutput(ns("result")), shiny::plotOutput(ns("distribution")),
    shiny::verbatimTextOutput(ns("perm_result")), shiny::plotOutput(ns("perm_distribution")))
}
mod_resampling_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    result <- shiny::reactive(bootstrap_ci(data[[input$variable]], match.fun(input$statistic), input$R, seed = input$seed))
    perm <- shiny::reactive(permutation_test(data[[input$variable]], data[[input$variable2]], R = input$R, seed = input$seed))
    output$result <- shiny::renderPrint({ print(result()[c("estimate", "percentile", "bca")]) })
    output$distribution <- shiny::renderPlot({ graphics::hist(result()$draws, main = "Bootstrap distribution", xlab = input$statistic) })
    output$perm_result <- shiny::renderPrint({ c(difference = perm()$statistic, p_value = perm()$p.value) })
    output$perm_distribution <- shiny::renderPlot({ graphics::hist(perm()$null, main = "Permutation null distribution", xlab = "Difference in means"); graphics::abline(v = perm()$statistic, col = "red", lwd = 2) })
  })
}
`;

  const clusteringR = `#' K-means and hierarchical clustering diagnostics
#' @param data Data frame.
#' @param vars Numeric columns used to form clusters.
#' @param centers Number of k-means clusters.
#' @param method Hierarchical linkage method.
#' @param metric Distance metric passed to \`stats::dist()\`.
#' @param seed Random seed for reproducible k-means starts.
#' @return A list with scaled data, k-means fit, silhouette summary, and hclust fit.
#' @export
cluster_engineering_data <- function(data, vars, centers = 3L, method = "ward.D2", metric = "euclidean", seed = 42L) {
  if (!all(vars %in% names(data))) stop("Unknown clustering columns.")
  x <- stats::na.omit(data[vars]); if (length(vars) < 2L || nrow(x) <= centers) stop("Need at least two numeric columns and more rows than centers.")
  x <- scale(x); set.seed(seed)
  km <- stats::kmeans(x, centers = centers, nstart = 25)
  d <- stats::dist(x, method = metric)
  hc <- stats::hclust(d, method = method)
  sil <- if (requireNamespace("cluster", quietly = TRUE)) mean(cluster::silhouette(km$cluster, d)[, "sil_width"]) else NA_real_
  k_values <- seq.int(2L, min(10L, nrow(x) - 1L))
  elbow <- data.frame(k = k_values, withinss = vapply(k_values, function(k) stats::kmeans(x, centers = k, nstart = 10)$tot.withinss, numeric(1)))
  list(data = x, kmeans = km, silhouette = sil, hclust = hc,
       pca = stats::prcomp(x, center = FALSE, scale. = FALSE), elbow = elbow)
}

mod_clustering_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  shiny::tagList(shiny::selectizeInput(ns("vars"), "Numeric variables", vars, selected = head(vars, 3), multiple = TRUE),
    shiny::sliderInput(ns("k"), "Clusters (k)", min = 2, max = 10, value = 3),
    shiny::selectInput(ns("method"), "Linkage", c("ward.D2", "complete", "average", "single")),
    shiny::selectInput(ns("metric"), "Distance metric", c("euclidean", "manhattan", "maximum", "canberra")),
    shiny::verbatimTextOutput(ns("summary")), shiny::plotOutput(ns("elbow")), shiny::plotOutput(ns("clusters")), shiny::plotOutput(ns("dendrogram")))
}
mod_clustering_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    fit <- shiny::reactive(cluster_engineering_data(data, input$vars, input$k, input$method, input$metric))
    output$summary <- shiny::renderPrint({ print(fit()$kmeans); cat("Mean silhouette:", fit()$silhouette, "\\n") })
    output$elbow <- shiny::renderPlot({ graphics::plot(fit()$elbow$k, fit()$elbow$withinss, type = "b", xlab = "k", ylab = "Within-cluster sum of squares", main = "Elbow diagnostic") })
    output$clusters <- shiny::renderPlot({ z <- fit(); graphics::plot(z$pca$x[, 1], z$pca$x[, 2], col = z$kmeans$cluster, pch = 19, xlab = "PC1", ylab = "PC2", main = "PCA cluster projection") })
    output$dendrogram <- shiny::renderPlot({ graphics::plot(fit()$hclust, main = "Hierarchical clustering dendrogram") })
  })
}
`;

  const spcNavPanels = [
    config.includeQccSpc ? `bslib::nav_panel("Control Charts", mod_control_charts_ui("spc", vars = names(data)))` : null,
    config.includeDistCapability ? `bslib::nav_panel("Dist. Capability", mod_dist_capability_ui("dist", vars = num_vars))` : null,
    config.includeMsaGageRr ? `bslib::nav_panel("MSA / Gage R&R", mod_gage_rr_ui("msa", vars = names(data)))` : null,
  ].filter((panel): panel is string => panel !== null).join(',\n      ');
  const doeNavPanels = [
    config.includeDoeRsm ? `bslib::nav_panel("DOE & RSM", mod_doe_rsm_ui("doe", num_vars = num_vars))` : null,
    `bslib::nav_panel("ANOVA & Linear Regression", mod_anova_model_ui("model", vars = names(data), num_vars = num_vars))`,
    config.includeMultiVari ? `bslib::nav_panel("Multi-Vari & VCA", mod_variance_comp_ui("mv", vars = names(data), num_vars = num_vars))` : null,
  ].filter((panel): panel is string => panel !== null).join(',\n      ');
  const simulationNavPanels = [
    config.includeMonteCarlo ? `bslib::nav_panel("MC Simulation", mod_mc_simulation_ui("mc", vars = names(data)))` : null,
    `bslib::nav_panel("Bootstrap & Permutation Resampling", mod_resampling_ui("resampling", vars = num_vars))`,
  ].filter((panel): panel is string => panel !== null).join(',\n      ');
  const spcNavPanel = spcNavPanels
    ? `bslib::nav_panel("SPC", bslib::navset_tab(${spcNavPanels})),`
    : '';
  const themeHeaderR = `header = shiny::tagList(),`;

  const appUiR = `app_ui <- function(data, data_name = "data", title = "${pkg}: Interactive Graph Builder") {
  num_vars <- names(data)[vapply(data, is.numeric, logical(1))]
  cat_vars <- names(data)[!vapply(data, is.numeric, logical(1))]
  bslib::page_navbar(
    title = title,
    theme = bslib::bs_theme(version = 5, preset = "shiny", primary = "#1D4ED8"),
    ${themeHeaderR}
    bslib::nav_panel(
      "Plots",
      mod_graph_builder_ui("builder", data = data, data_name = data_name)
    ),
    ${spcNavPanel}
    bslib::nav_panel("DOE & Modeling", bslib::navset_tab(${doeNavPanels})),
    ${config.includeReliability ? `bslib::nav_panel("Reliability", mod_reliability_ui("rel", vars = names(data), num_vars = num_vars)),` : ''}
    bslib::nav_panel("Simulation", bslib::navset_tab(${simulationNavPanels})),
    bslib::nav_panel("Multivariate / Clustering", mod_clustering_ui("cluster", vars = num_vars)),
    bslib::nav_panel("Data Table",
      bslib::card(
        bslib::card_header(shiny::div(shiny::strong("Brushed Data Table"), shiny::span("Selected rows from the Plots tab"))),
        shiny::textOutput("brush_count"),
        DT::DTOutput("data_table")
      )
    )
  )
}
`;

  const appServerR = `app_server <- function(input, output, session, data, data_name = "data") {
  brush_rows <- shiny::reactiveVal(seq_len(nrow(data)))
  mod_graph_builder_server("builder", data = data, data_name = data_name, brush_rows = brush_rows)
${
    `\n  mod_anova_model_server("model", data = data)\n  mod_resampling_server("resampling", data = data)\n  mod_clustering_server("cluster", data = data)`
  }${
    config.includeQccSpc
      ? `\n  mod_control_charts_server("spc", data = data)`
      : ''
  }${
    config.includeDistCapability
      ? `\n  mod_dist_capability_server("dist", data = data)`
      : ''
  }${
    config.includeMsaGageRr
      ? `\n  mod_gage_rr_server("msa", data = data)`
      : ''
  }${
    config.includeDoeRsm
      ? `\n  mod_doe_rsm_server("doe", data = data)`
      : ''
  }${
    config.includeReliability
      ? `\n  mod_reliability_server("rel", data = data)`
      : ''
  }${
    config.includeMultiVari
      ? `\n  mod_variance_comp_server("mv", data = data)`
      : ''
  }${
    config.includeMonteCarlo
      ? `\n  mod_mc_simulation_server("mc", data = data)`
      : ''
  }
  output$brush_count <- shiny::renderText(sprintf("%d of %d rows selected", length(brush_rows()), nrow(data)))
  output$data_table <- DT::renderDT({
    idx <- brush_rows()
    idx <- idx[!is.na(idx) & idx >= 1 & idx <= nrow(data)]
    if (!length(idx)) idx <- seq_len(nrow(data))
    DT::datatable(data[idx, , drop = FALSE], rownames = FALSE, options = list(pageLength = 25, scrollX = TRUE), selection = "none")
  })
}
`;

  const addinDcf = `Name: Launch ${pkg} Workbench
Description: Select an R environment data frame and open the engineering statistics workbench
Binding: launch_eda_addin
Interactive: true
`;

  const testthatR = `library(testthat)
library(${pkg})

test_check("${pkg}")
`;

  const testBuildPlotR = `test_that("build_eda_plot returns a ggplot object for continuous x and y", {
  p <- build_eda_plot(mtcars, x = "wt", y = "mpg", color = "cyl", geom = "point")
  expect_s3_class(p, "ggplot")
})

test_that("build_eda_plot applies Graph Builder controls", {
  p <- build_eda_plot(mtcars, x = "wt", y = "mpg", color = "cyl", geom = "smooth", point_size = 2.7, plot_title = "Fuel economy", palette = "Tableau10", theme_name = "theme_nist")
  expect_s3_class(p, "ggplot")
  expect_true(any(vapply(p$layers, function(layer) inherits(layer$geom, "GeomSmooth"), logical(1))))
  expect_equal(p$labels$title, "Fuel economy")
})

test_that("auto geom selects histogram for single numeric variable", {
  p <- build_eda_plot(iris, x = "Sepal.Length", geom = "auto")
  expect_s3_class(p, "ggplot")
})

test_that("build_eda_plot supports RSM contour and 3D plotly surfaces", {
  p_contour <- build_eda_plot(mtcars, x = "wt", y = "hp", z = "mpg", geom = "contour")
  expect_s3_class(p_contour, "ggplot")
  p_3d <- build_eda_plot(mtcars, x = "wt", y = "hp", z = "mpg", geom = "scatter3d")
  expect_s3_class(p_3d, "plotly")
})

test_that("generate_r_code emits ggplotly call when requested", {
  code <- generate_r_code("mtcars", x = "wt", y = "mpg", as_plotly = TRUE)
  expect_match(code, "ggplotly")
  expect_match(code, "ggplot\\\\(mtcars")
  smooth_code <- generate_r_code("mtcars", x = "wt", y = "mpg", geom = "smooth", smooth_method = "lm", show_ci = FALSE, plot_title = "Fuel economy")
  expect_match(smooth_code, "geom_smooth")
  expect_match(smooth_code, "method = \\\"lm\\\"")
  expect_match(smooth_code, "Fuel economy")
})

test_that("compute_summary_stats computes SE and Student's t confidence intervals", {
  res <- compute_summary_stats(mtcars, var = "mpg", group_vars = "cyl", conf_level = 0.95)
  expect_true(all(c("SE", "CI_Lower", "CI_Upper", "Median", "IQR") %in% names(res)))
  expect_equal(nrow(res), 3L)
  expect_true(all(res$CI_Lower < res$Mean & res$CI_Upper > res$Mean))
})${
    config.includeQccSpc
      ? `\n\ntest_that("build_qcc_analysis builds xbar qcc and processCapability objects", {\n  skip_if_not_installed("qcc")\n  data(pistonrings, package = "qcc")\n  res <- build_qcc_analysis(\n    pistonrings,\n    measure = "diameter",\n    subgroup = "sample",\n    chart_type = "xbar",\n    phase1_end = 25,\n    spec_limits = c(73.95, 74.05)\n  )\n  expect_s3_class(res$qcc_obj, "qcc")\n  expect_s3_class(res$capability_obj, "processCapability")\n})`
      : ''
  }${
    config.includeDistCapability
      ? `\n\ntest_that("fit_nonnormal_capability ranks distributions and computes ISO quantile Ppk", {\n  skip_if_not_installed("fitdistrplus")\n  set.seed(42)\n  df <- data.frame(flatness = rweibull(80, shape = 1.8, scale = 4.2))\n  res <- fit_nonnormal_capability(df, measure = "flatness", dist = "weibull", usl = 12)\n  expect_true(nrow(res$gof_table) >= 4L)\n  expect_true(is.finite(res$capability$ppk))\n})`
      : ''
  }${
    config.includeMsaGageRr
      ? `\n\ntest_that("build_gage_rr runs SixSigma::ss.rr on crossed gage data", {\n  skip_if_not_installed("SixSigma")\n  data(ss.data.rr, package = "SixSigma")\n  res <- build_gage_rr(ss.data.rr, part = "prototype", operator = "operator", measure = "thickness")\n  expect_equal(res$mode, "gage_rr")\n})`
      : ''
  }${
    config.includeDoeRsm
      ? `\n\ntest_that("build_doe_rsm fits second-order RSM model", {\n  skip_if_not_installed("rsm")\n  res <- build_doe_rsm(mtcars, response = "mpg", factors = c("wt", "hp"), quadratic = TRUE)\n  expect_true(is.finite(res$r_squared))\n})`
      : ''
  }${
    config.includeReliability
      ? `\n\ntest_that("build_reliability_weibull fits censored Weibull survreg model", {\n  skip_if_not_installed("survival")\n  df <- data.frame(time = c(120, 180, 240, 310, 400, 450), status = c(1, 1, 0, 1, 1, 0))\n  res <- build_reliability_weibull(df, time = "time", event = "status", dist = "weibull")\n  expect_s3_class(res$fit, "survreg")\n})`
      : ''
  }
`;

  const testNewModulesR = `test_that("ANOVA, resampling and clustering engines return reproducible results", {
  fit <- build_anova_model(iris, "Sepal.Length", "Species", "anova")
  expect_s3_class(fit$model, "aov")
  expect_true(is.list(fit$posthoc))
  boot <- bootstrap_ci(mtcars$mpg, mean, R = 250, seed = 10)
  expect_true(all(c("percentile", "bca", "draws") %in% names(boot)))
  perm <- permutation_test(mtcars$mpg[1:16], mtcars$mpg[17:32], R = 250, seed = 10)
  expect_true(perm$p.value >= 0 && perm$p.value <= 1)
  cl <- cluster_engineering_data(iris, c("Sepal.Length", "Petal.Length"), centers = 3, seed = 10)
  expect_s3_class(cl$hclust, "hclust")
  expect_equal(length(cl$kmeans$cluster), nrow(iris))
})

test_that("RStudio data frame picker lists only data frames from the chosen environment", {
  env <- new.env(parent = globalenv())
  env$measurements <- data.frame(value = 1:4)
  env$not_a_frame <- 1:4
  list_frames <- getFromNamespace("list_data_frame_names", "${pkg}")
  expect_equal(list_frames(env), "measurements")
})
`;

  const readmeMd = `# ${pkg}

${config.description}

## Installation

\`\`\`r
# Install CRAN dependencies
install.packages(c("shiny", "bslib", "ggplot2", "plotly", "sortable", "rlang", "DT", "MASS", "boot", "car", "cluster", "remotes"${
    config.includeMsaGageRr ? ', "SixSigma", "irr"' : ''
  }${config.includeDistCapability ? ', "fitdistrplus", "goftest"' : ''}${
    config.includeDoeRsm ? ', "FrF2", "rsm"' : ''
  }${config.includeReliability ? ', "survival"' : ''}${
    config.includeMultiVari ? ', "VCA", "lme4"' : ''
  }))
${
  config.includeQccSpc
    ? `\n# Install latest qcc from GitHub (luca-scr/qcc v3+)\nremotes::install_github("luca-scr/qcc")\n`
    : ''
}
# Install ${pkg} locally from this folder
devtools::install_local(".")
\`\`\`

## Quick Start

\`\`\`r
library(${pkg})

# Explore any data.frame with JMP-style drag-and-drop
launch_eda(mtcars)
launch_eda(palmerpenguins::penguins)${
    config.includeQccSpc
      ? `\n\n# Launch with qcc::pistonrings for control charts & capability\ndata(pistonrings, package = "qcc")\nlaunch_eda(pistonrings)`
      : ''
  }
\`\`\`

## Features

- **Drag-and-Drop Aesthetics**: Drop columns into \`X\`, \`Y\`, \`Z\`, \`Color\`, \`Size\`, \`Shape\`, \`Group X\`, and \`Group Y\` zones powered by \`sortable\`.
- **3D & Contour Response Surfaces**: Build interactive \`scatter3d\` point clouds, quadratic RSM or 2D KDE \`surface\` meshes, and filled \`contour\` plots directly from Graph Builder.
- **Summary Statistics (SE & Confidence Intervals)**: Exact Student's \`t\` confidence intervals (\`90%\`, \`95%\`, \`99%\`), Standard Error (\`SE = SD / sqrt(n)\`), and grouped descriptive tables via \`compute_summary_stats()\`.
- **Automatic Geometry Inference**: Automatically chooses scatter, boxplot, bar, or histogram based on column types—or override with 13 \`ggplot2\` & \`plotly\` geoms.
- **Interactive Plotly Engine**: Built on \`plotly::ggplotly()\` with hover tooltips, zoom/pan, and lasso selection.${
    config.includeQccSpc
      ? '\n- **Control Charts & Process Capability (`luca-scr/qcc`)**: Interactive Shewhart (`xbar`, `R`, `S`, `xbar.one`, `p`, `np`, `c`, `u`), `ewma()`, and `cusum()` charts with Phase I/II splits and `processCapability()` indices (`Cp`, `Cpk`, `Cpm`).'
      : ''
  }${
    config.includeMsaGageRr
      ? '\n- **Measurement System Analysis (`SixSigma` & `irr`)**: Crossed and Nested ANOVA Gage R&R (`%Contribution`, `%StudyVar`, `%Tolerance`, `ndc`) and Attribute Agreement Kappa analysis.'
      : ''
  }${
    config.includeDistCapability
      ? '\n- **Distribution Fitting & Non-Normal Capability (`fitdistrplus` & `MASS`)**: Compare Normal, LogNormal, Weibull, Gamma, and Exponential fits (`AIC`, `BIC`, Anderson-Darling `A^2`) alongside ISO 22514 quantile `Pp`/`Ppk` and Box-Cox transformations.'
      : ''
  }${
    config.includeDoeRsm
      ? '\n- **DOE & Response Surface Profiler (`FrF2` & `rsm`)**: Generate $2^k$, $2^{k-p}$ fractional factorials, CCD, and Box-Behnken designs with alias/resolution inspection, Pareto/Half-Normal effects, and Desirability optimization.'
      : ''
  }${
    config.includeReliability
      ? '\n- **Reliability & Accelerated Life Testing (`survival`)**: Censored Weibull & LogNormal MLE (`survreg`), $B_{10}/B_{50}$ life confidence bounds, hazard rates, and Arrhenius/IPL extrapolation.'
      : ''
  }${
    config.includeMultiVari
      ? '\n- **Multi-Vari & Variance Components (`VCA` & `lme4`)**: Hierarchical Multi-Vari diagnostics and nested REML variance component percentages.'
      : ''
  }${
    config.includeLinkedBrushing
      ? '\n- **Linked Brushing**: Selecting points in the Plotly canvas filters the linked `DT` data table.'
      : ''
  }${
    config.includeCodeExporter
      ? '\n- **Reproducible R Script**: Automatically generates clean `ggplot2` + `plotly` code you can copy into Quarto or R Markdown.'
      : ''
  }${
    config.includeRStudioAddin
      ? '\n- **RStudio Addin**: Choose any data frame currently in `.GlobalEnv` from the Addins menu, then launch the workbench in the RStudio viewer.'
      : ''
  }
`;

  const files: RPackageFile[] = [
    ...(config.license === 'MIT'
      ? [{
          path: 'LICENSE',
          language: 'text' as const,
          description: 'MIT license copyright holder and year',
          content: `YEAR: 2026\nCOPYRIGHT HOLDER: ${config.authorFirst} ${config.authorLast}\n`,
        }]
      : []),
    {
      path: 'DESCRIPTION',
      language: 'dcf',
      description: 'CRAN package metadata, author info, and Imports dependencies',
      content: descriptionContent,
    },
    {
      path: 'NAMESPACE',
      language: 'text',
      description: 'Exported functions and imported symbols',
      content: namespaceContent,
    },
    {
      path: 'R/launch_eda.R',
      language: 'r',
      description: 'Public launch_eda(data) entry point and RStudio Addin launcher',
      content: launchEdaR,
    },
    {
      path: 'R/build_eda_plot.R',
      language: 'r',
      description: 'Pure tidy-evaluation ggplot2 builder with auto-geom inference & faceting',
      content: buildEdaPlotR,
    },
    {
      path: 'R/mod_graph_builder.R',
      language: 'r',
      description: 'Shiny module wiring sortable drag-and-drop zones to ggplotly',
      content: modGraphBuilderR,
    },
    {
      path: 'R/generate_r_code.R',
      language: 'r',
      description: 'Reproducible ggplot2 + plotly R script generator',
      content: generateRCodeR,
    },
    {
      path: 'R/compute_summary_stats.R',
      language: 'r',
      description: 'Grouped descriptive stats with SE and Student-t confidence intervals',
      content: computeSummaryStatsR,
    },
    {
      path: 'R/mod_summary_stats.R',
      language: 'r',
      description: 'Shiny module for interactive summary statistics table',
      content: modSummaryStatsR,
    },
    {
      path: 'R/app_ui.R',
      language: 'r',
      description: 'bslib navbar application shell',
      content: appUiR,
    },
    {
      path: 'R/app_server.R',
      language: 'r',
      description: 'Top-level Shiny server orchestrator',
      content: appServerR,
    },
    { path: 'R/build_anova_model.R', language: 'r', description: 'Base stats ANOVA, Tukey, OLS, VIF and residual diagnostics', content: buildAnovaModelR },
    { path: 'R/mod_anova_model.R', language: 'r', description: 'Shiny module for ANOVA and linear regression', content: buildAnovaModelR },
    { path: 'R/resampling_methods.R', language: 'r', description: 'Base R bootstrap percentile/BCa intervals and permutation tests', content: resamplingR },
    { path: 'R/mod_resampling.R', language: 'r', description: 'Shiny module for bootstrap confidence intervals and null histograms', content: resamplingR },
    { path: 'R/clustering.R', language: 'r', description: 'K-means and hierarchical clustering engines and diagnostics', content: clusteringR },
    { path: 'R/mod_clustering.R', language: 'r', description: 'Shiny module for k-means and hierarchical clustering', content: clusteringR },
    ...(config.includeQccSpc
      ? [
          {
            path: 'R/build_qcc_analysis.R',
            language: 'r' as const,
            description: 'luca-scr/qcc control chart & processCapability() wrapper',
            content: buildQccAnalysisR,
          },
          {
            path: 'R/mod_control_charts.R',
            language: 'r' as const,
            description: 'Shiny module for drag-and-drop qcc charts & capability plots',
            content: modControlChartsR,
          },
        ]
      : []),
    ...(config.includeDistCapability
      ? [
          {
            path: 'R/fit_nonnormal_capability.R',
            language: 'r' as const,
            description: 'fitdistrplus distribution fitting, ISO 22514 quantile Ppk & Box-Cox',
            content: fitNonnormalCapabilityR,
          },
          {
            path: 'R/mod_dist_capability.R',
            language: 'r' as const,
            description: 'Shiny module for distribution GOF comparison & non-normal capability',
            content: modDistCapabilityR,
          },
        ]
      : []),
    ...(config.includeMsaGageRr
      ? [
          {
            path: 'R/build_gage_rr.R',
            language: 'r' as const,
            description: 'SixSigma::ss.rr() Crossed/Nested Gage R&R & irr Attribute Kappa engine',
            content: buildGageRrR,
          },
          {
            path: 'R/mod_gage_rr.R',
            language: 'r' as const,
            description: 'Shiny module for Measurement System Analysis (MSA)',
            content: modGageRrR,
          },
        ]
      : []),
    ...(config.includeDoeRsm
      ? [
          {
            path: 'R/build_doe_rsm.R',
            language: 'r' as const,
            description: 'FrF2 & rsm DOE / Response Surface fitting engine',
            content: buildDoeRsmR,
          },
          {
            path: 'R/mod_doe_rsm.R',
            language: 'r' as const,
            description: 'Shiny module for DOE & Response Surface modeling',
            content: modDoeRsmR,
          },
        ]
      : []),
    ...(config.includeReliability
      ? [
          {
            path: 'R/build_reliability.R',
            language: 'r' as const,
            description: 'survival::survreg Weibull & LogNormal censored life engine',
            content: buildReliabilityR,
          },
          {
            path: 'R/mod_reliability.R',
            language: 'r' as const,
            description: 'Shiny module for Reliability & ALT analysis',
            content: modReliabilityR,
          },
        ]
      : []),
    ...(config.includeMultiVari
      ? [
          {
            path: 'R/build_variance_comp.R',
            language: 'r' as const,
            description: 'VCA::anovaVCA nested variance decomposition engine',
            content: buildVarianceCompR,
          },
          {
            path: 'R/mod_variance_comp.R',
            language: 'r' as const,
            description: 'Shiny module for Multi-Vari & Variance Components',
            content: modVarianceCompR,
          },
        ]
      : []),
    ...(config.includeMonteCarlo
      ? [
          {
            path: 'R/run_mc_simulation.R',
            language: 'r' as const,
            description: 'Monte Carlo profiler & sensitivity variance engine',
            content: runMcSimulationR,
          },
          {
            path: 'R/mod_mc_simulation.R',
            language: 'r' as const,
            description: 'Shiny module for Monte Carlo distribution & tornado plots',
            content: modMcSimulationR,
          },
        ]
      : []),
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Package documentation and installation guide',
      content: readmeMd,
    },
  ];

  if (config.includeRStudioAddin) {
    files.push({
      path: 'inst/rstudio/addins.dcf',
      language: 'dcf',
      description: 'Registers the package in RStudio Addins menu',
      content: addinDcf,
    });
  }

  if (config.includeTests) {
    files.push(
      {
        path: 'tests/testthat.R',
        language: 'r',
        description: 'testthat runner',
        content: testthatR,
      },
      {
        path: 'tests/testthat/test-build_eda_plot.R',
        language: 'r',
        description: 'Unit tests for plotting engine and code generator',
        content: testBuildPlotR,
      },
      { path: 'tests/testthat/test-new-methods.R', language: 'r', description: 'Tests ANOVA, resampling and clustering engines', content: testNewModulesR }
    );
  }

  return files;
}

export async function downloadRPackageZip(config: RPackageConfig): Promise<void> {
  const pkg = config.packageName.replace(/[^a-zA-Z0-9.]/g, '') || 'engstat';
  const files = generateRPackageFiles(config);
  const zip = new JSZip();
  const root = zip.folder(pkg);
  if (!root) return;

  for (const file of files) {
    root.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${pkg}_${config.version}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
