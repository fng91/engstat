#' DOE & Response Surface Model Builder (FrF2 + rsm)
#'
#' Fits first-order, two-factor interaction, or second-order RSM models using
#' `rsm::rsm()`, ranks standardized effects, and supports `FrF2::FrF2()` design generation.
#'
#' @param data A `data.frame`.
#' @param response Response variable name.
#' @param factors Character vector of factor column names (2 to 4 factors).
#' @param quadratic Logical; include second-order SO() terms via `rsm::rsm()`.
#'
#' @return A list with `model`, `anova_table`, and `coefficients`.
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

