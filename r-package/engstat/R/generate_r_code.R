#' Generate Reproducible ggplot2 + plotly R Code
#'
#' @param data_name Name of the dataset object in R.
#' @param x,y,z,color,size,shape,facet_x,facet_y Assigned variable names.
#' @param geom Selected geometry.
#' @param as_plotly Logical; wrap output with `plotly::ggplotly()`.
#' @param alpha Point and interval transparency.
#' @param smooth_method Smoother method (`"lm"` or `"loess"`).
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
      "library(plotly)\n\nplot_ly(%s, x = ~%s, y = ~%s, z = ~%s, type = \"scatter3d\", mode = \"markers\")",
      data_name, if (!is.null(x)) x else "x", if (!is.null(y)) y else "y", z_out
    ))
  }
  if (identical(geom, "surface")) {
    x_out <- if (!is.null(x)) x else "x"
    y_out <- if (!is.null(y)) y else "y"
    return(sprintf(
      "library(plotly)\n\nkd <- MASS::kde2d(%s$%s, %s$%s, n = 30)\nplot_ly(x = kd$x, y = kd$y, z = t(kd$z), type = \"surface\")",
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
      sprintf("  geom_point(alpha = %s, size = %s) + geom_smooth(method = \"%s\", se = %s) +", alpha, point_size, smooth_method, show_ci)
    } else if (identical(geom, "point")) {
      sprintf("  geom_point(alpha = %s, size = %s) +", alpha, point_size)
    } else if (identical(geom, "ci")) {
      sprintf("  stat_summary(fun.data = ggplot2::mean_cl_normal, fun.args = list(conf.int = %s), geom = \"pointrange\") +", conf_level)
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
    if (nzchar(plot_title)) sprintf("  labs(title = %s) +", encodeString(plot_title, quote = "\"")),
    if (theme_name == "theme_nist") c(
      "  theme_bw() +",
      "  theme(plot.title = element_text(hjust = 0.5, face = \"bold\", color = \"#003366\"), panel.border = element_rect(color = \"#1E293B\", linewidth = 0.8))"
    ) else sprintf("  %s()", theme_name)
  )

  palette_values <- switch(
    palette,
    `Tableau10` = c("#4E79A7", "#F28E2B", "#E15759", "#76B7B2", "#59A14F", "#EDC948", "#B07AA1", "#FF9DA7", "#9C755F", "#BAB0AC"),
    Set1 = c("#E41A1C", "#377EB8", "#4DAF4A", "#984EA3", "#FF7F00", "#FFFF33", "#A65628", "#F781BF", "#999999"),
    Dark2 = c("#1B9E77", "#D95F02", "#7570B3", "#E7298A", "#66A61E", "#E6AB02", "#A6761D", "#666666"),
    `Okabe-Ito` = c("#0072B2", "#E69F00", "#009E73", "#D55E00", "#CC79A7", "#56B4E9", "#F0E442", "#000000"),
    NULL
  )
  if (!is.null(color) && identical(palette, "Viridis")) {
    code <- c(code, sprintf("if (is.numeric(%s[[%s]])) p <- p + scale_%s_viridis_c() else p <- p + scale_%s_viridis_d()", data_name, encodeString(color, quote = "'"), color_aesthetic, color_aesthetic))
  } else if (!is.null(color) && palette %in% c("Set1", "Dark2")) {
    code <- c(code, sprintf("if (is.numeric(%s[[%s]])) p <- p + scale_%s_viridis_c() else p <- p + scale_%s_brewer(palette = \"%s\")", data_name, encodeString(color, quote = "'"), color_aesthetic, color_aesthetic, palette))
  } else if (!is.null(color) && !is.null(palette_values)) {
    values <- paste(sprintf("'%s'", palette_values), collapse = ", ")
    code <- c(code, sprintf("if (is.numeric(%s[[%s]])) p <- p + scale_%s_viridis_c() else p <- p + scale_%s_manual(values = c(%s))", data_name, encodeString(color, quote = "'"), color_aesthetic, color_aesthetic, values))
  }
  if (isTRUE(log_x) && !is.null(x)) code <- c(code, "p <- p + scale_x_log10()")
  if (isTRUE(log_y) && !is.null(y)) code <- c(code, "p <- p + scale_y_log10()")
  code <- c(code, "", if (as_plotly) "plotly::ggplotly(p, source = \"engstat_plot\") |> plotly::layout(dragmode = \"lasso\")" else "p")

  paste(code, collapse = "
")
}
