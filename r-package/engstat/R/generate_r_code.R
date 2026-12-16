#' Generate Reproducible ggplot2 + plotly R Code
#'
#' @param data_name Name of the dataset object in R.
#' @param x,y,z,color,size,shape,facet_x,facet_y Assigned variable names.
#' @param geom Selected geometry.
#' @param as_plotly Logical; wrap output with `plotly::ggplotly()`.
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
  as_plotly = TRUE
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

  aes_parts <- c(
    if (!is.null(x)) sprintf("x = %s", x),
    if (!is.null(y) && !(geom %in% c("histogram", "density"))) sprintf("y = %s", y),
    if (!is.null(color)) sprintf("color = %s", color),
    if (!is.null(size)) sprintf("size = %s", size),
    if (!is.null(shape)) sprintf("shape = %s", shape)
  )

  code <- c(
    "library(ggplot2)",
    if (as_plotly) "library(plotly)",
    "",
    sprintf("p <- ggplot(%s, aes(%s)) +", data_name, paste(aes_parts, collapse = ", ")),
    if (identical(geom, "ci")) {
      "  stat_summary(fun.data = ggplot2::mean_cl_normal, geom = \"pointrange\") +"
    } else if (identical(geom, "contour")) {
      "  geom_density_2d_filled(bins = 12) +"
    } else {
      sprintf("  geom_%s() +", geom)
    },
    if (!is.null(facet_x) && !is.null(facet_y)) sprintf("  facet_grid(%s ~ %s) +", facet_y, facet_x)
    else if (!is.null(facet_x)) sprintf("  facet_wrap(~ %s) +", facet_x)
    else if (!is.null(facet_y)) sprintf("  facet_grid(%s ~ .) +", facet_y),
    "  theme_minimal()",
    "",
    if (as_plotly) "ggplotly(p)" else "p"
  )

  paste(code, collapse = "
")
}

