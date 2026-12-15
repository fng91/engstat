#' Hierarchical Multi-Vari & REML Variance Components (VCA + lme4)
#'
#' Estimates nested variance component percentages using `lme4::lmer()` REML
#' or `VCA::anovaVCA()` across hierarchical manufacturing factors (e.g., Lot / Cavity / Part).
#'
#' @param data A `data.frame`.
#' @param measure Numeric response column name.
#' @param levels Character vector of hierarchical grouping columns (outer to inner).
#'
#' @return A list with `vca_fit` and `variance_table`.
#' @export
build_variance_components <- function(data, measure, levels) {
  stopifnot(is.data.frame(data), measure %in% names(data), length(levels) >= 1L)
  nested_terms <- vapply(seq_along(levels), function(i) paste(levels[1:i], collapse = ":"), character(1))
  fml <- stats::as.formula(paste(measure, "~", paste(nested_terms, collapse = " / ")))
  fit <- VCA::anovaVCA(fml, Data = data)
  list(vca_fit = fit, variance_table = as.data.frame(fit$aov.tab))
}

