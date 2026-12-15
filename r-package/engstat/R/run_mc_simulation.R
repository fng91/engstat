#' Run Monte Carlo Simulation on a Fitted Model or Formula
#'
#' Fits an OLS linear model `lm(response ~ predictors)` on `data`, samples
#' input factors from specified distributions, propagates residual noise, and
#' computes simulated capability & out-of-spec metrics.
#'
#' @param data A `data.frame`.
#' @param response Response variable name.
#' @param predictors Character vector of numeric predictor column names.
#' @param factor_specs Named list of distribution specs, e.g.
#'   `list(wt = list(dist = "normal", p1 = 3.2, p2 = 0.8))`.
#' @param n_trials Number of Monte Carlo draws (default `5000`).
#' @param include_noise Logical; add residual `rnorm(n_trials, 0, sigma)`.
#' @param lsl,usl Optional specification limits.
#' @param seed Integer RNG seed.
#'
#' @return A list containing `sim_y`, `summary`, `sensitivity`, and `model`.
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

