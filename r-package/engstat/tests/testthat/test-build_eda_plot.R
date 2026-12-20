test_that("build_eda_plot returns a ggplot object for continuous x and y", {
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
  expect_match(code, "ggplot\\(mtcars")
  smooth_code <- generate_r_code("mtcars", x = "wt", y = "mpg", geom = "smooth", smooth_method = "lm", show_ci = FALSE, plot_title = "Fuel economy")
  expect_match(smooth_code, "geom_smooth")
  expect_match(smooth_code, "method = \"lm\"")
  expect_match(smooth_code, "Fuel economy")
})

test_that("compute_summary_stats computes SE and Student's t confidence intervals", {
  res <- compute_summary_stats(mtcars, var = "mpg", group_vars = "cyl", conf_level = 0.95)
  expect_true(all(c("SE", "CI_Lower", "CI_Upper", "Median", "IQR") %in% names(res)))
  expect_equal(nrow(res), 3L)
  expect_true(all(res$CI_Lower < res$Mean & res$CI_Upper > res$Mean))
})

test_that("build_qcc_analysis builds xbar qcc and processCapability objects", {
  skip_if_not_installed("qcc")
  data(pistonrings, package = "qcc")
  res <- build_qcc_analysis(
    pistonrings,
    measure = "diameter",
    subgroup = "sample",
    chart_type = "xbar",
    phase1_end = 25,
    spec_limits = c(73.95, 74.05)
  )
  expect_s3_class(res$qcc_obj, "qcc")
  expect_s3_class(res$capability_obj, "processCapability")
})

test_that("fit_nonnormal_capability ranks distributions and computes ISO quantile Ppk", {
  skip_if_not_installed("fitdistrplus")
  set.seed(42)
  df <- data.frame(flatness = rweibull(80, shape = 1.8, scale = 4.2))
  res <- fit_nonnormal_capability(df, measure = "flatness", dist = "weibull", usl = 12)
  expect_true(nrow(res$gof_table) >= 4L)
  expect_true(is.finite(res$capability$ppk))
})

test_that("build_gage_rr runs SixSigma::ss.rr on crossed gage data", {
  skip_if_not_installed("SixSigma")
  data(ss.data.rr, package = "SixSigma")
  res <- build_gage_rr(ss.data.rr, part = "prototype", operator = "operator", measure = "thickness")
  expect_equal(res$mode, "gage_rr")
})

test_that("build_doe_rsm fits second-order RSM model", {
  skip_if_not_installed("rsm")
  res <- build_doe_rsm(mtcars, response = "mpg", factors = c("wt", "hp"), quadratic = TRUE)
  expect_true(is.finite(res$r_squared))
})

test_that("build_reliability_weibull fits censored Weibull survreg model", {
  skip_if_not_installed("survival")
  df <- data.frame(time = c(120, 180, 240, 310, 400, 450), status = c(1, 1, 0, 1, 1, 0))
  res <- build_reliability_weibull(df, time = "time", event = "status", dist = "weibull")
  expect_s3_class(res$fit, "survreg")
})
