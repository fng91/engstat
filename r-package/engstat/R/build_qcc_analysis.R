#' Run Quality Control Chart & Process Capability Analysis (luca-scr/qcc)
#'
#' Groups data with `qcc::qccGroups()`, builds Shewhart (`qcc()`), `ewma()`,
#' or `cusum()` control charts with optional Phase I / Phase II splitting,
#' and computes `processCapability()` indices when specification limits are provided.
#'
#' @param data A `data.frame`.
#' @param measure Numeric measurement column name.
#' @param subgroup Optional subgroup / sample indicator column name.
#' @param size_col Optional sample size column name (for `p`, `np`, `u` charts).
#' @param chart_type One of `"xbar"`, `"R"`, `"S"`, `"xbar.one"`,
#'   `"ewma"`, `"cusum"`, `"p"`, `"np"`, `"c"`, `"u"`.
#' @param phase1_end Integer cutoff index for Phase I baseline calibration.
#' @param nsigmas Control limit multiplier (default `3`).
#' @param lambda EWMA smoothing parameter in (0, 1] (default `0.2`).
#' @param decision_interval CUSUM decision interval H (default `5`).
#' @param se_shift CUSUM shift in standard errors (default `1`).
#' @param spec_limits Optional numeric vector `c(LSL, USL)` for `processCapability()`.
#' @param target Optional process target value.
#'
#' @return A list with `qcc_obj` and `capability_obj` (or `NULL`).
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

