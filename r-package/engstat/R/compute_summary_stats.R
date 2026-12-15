#' Compute Summary Statistics with Standard Error and Student's t Confidence Intervals
#'
#' Calculates N, Missing, Mean, SD, SE (`sd / sqrt(n)`), two-sided Student's t
#' confidence interval bounds (`mean +/- t_crit * SE`), and five-number quantiles
#' overall or stratified by grouping columns.
#'
#' @param data A `data.frame`.
#' @param var Numeric column name to summarize.
#' @param group_vars Optional character vector of categorical grouping columns.
#' @param conf_level Confidence level in (0, 1), default `0.95`.
#'
#' @return A `data.frame` with summary metrics per group.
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

