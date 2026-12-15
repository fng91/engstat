#' Weibull & LogNormal Censored Reliability Analysis (survival)
#'
#' Fits right-censored parametric survival models using `survival::survreg()`,
#' extracting shape, scale, and B10 / B50 / B90 life quantiles with confidence intervals.
#'
#' @param data A `data.frame`.
#' @param time Numeric failure or censoring time column.
#' @param event Numeric or logical event indicator (1 = failed, 0 = right-censored).
#' @param group Optional stress/group column name.
#' @param dist Parametric distribution: `"weibull"` or `"lognormal"`.
#'
#' @return A list containing `fit`, `quantiles`, and `kaplan_meier`.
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

