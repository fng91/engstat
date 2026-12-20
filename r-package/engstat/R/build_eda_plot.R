#' Build a ggplot2 or 3D plotly Object from Drag-and-Drop Aesthetics
#'
#' Pure, testable plotting engine that maps drag-and-drop variable assignments
#' into a layered `ggplot2` object (using tidy evaluation `.data[[var]]`) or
#' an interactive 3D `plotly` figure (`"scatter3d"`, `"surface"`).
#'
#' @param data A `data.frame`.
#' @param x,y,z,color,size,shape,facet_x,facet_y Character variable names or `NULL`.
#' @param geom One of `"auto"`, `"point"`, `"smooth"`, `"line"`, `"bar"`,
#'   `"ci"`, `"boxplot"`, `"violin"`, `"histogram"`, `"density"`, `"bin2d"`,
#'   `"contour"`, `"scatter3d"`, `"surface"`.
#' @param alpha Numeric transparency in [0, 1].
#' @param smooth_method Smoother method: `"loess"` or `"lm"`.
#' @param show_ci Logical; show confidence band on `geom_smooth()`.
#' @param conf_level Confidence level in (0, 1) for CI plots (default `0.95`).
#' @param theme_name ggplot2 theme function name, e.g. `"theme_minimal"`.
#' @param point_size Point size for observations.
#' @param log_x,log_y Apply base-10 logarithmic axis scales.
#' @param overlay_points Add jittered observations to boxplots and violins.
#' @param plot_title Optional plot title.
#' @param palette Discrete palette name.
#' @param error_bar_mode Summary interval for CI plots: `"ci"`, `"se"`, `"sd"`, or `"none"`.
#'
#' @return A `ggplot` object or `plotly` htmlwidget (for 3D geometries).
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
    `Tableau10` = c("#4E79A7", "#F28E2B", "#E15759", "#76B7B2", "#59A14F", "#EDC948", "#B07AA1", "#FF9DA7", "#9C755F", "#BAB0AC"),
    Set1 = c("#E41A1C", "#377EB8", "#4DAF4A", "#984EA3", "#FF7F00", "#FFFF33", "#A65628", "#F781BF", "#999999"),
    Dark2 = c("#1B9E77", "#D95F02", "#7570B3", "#E7298A", "#66A61E", "#E6AB02", "#A6761D", "#666666"),
    `Okabe-Ito` = c("#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#F0E442", "#000000"),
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
