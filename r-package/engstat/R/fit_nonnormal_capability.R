#' Distribution Fitting & Non-Normal Process Capability (ISO 22514 + Box-Cox)
#'
#' Fits Normal, LogNormal, Weibull, Gamma, and Exponential distributions via
#' `fitdistrplus::fitdist()`, ranks them by AIC / BIC / Anderson-Darling A^2,
#' and computes quantile-based `Pp` / `Ppk` plus optional Box-Cox capability.
#'
#' @param data A `data.frame`.
#' @param measure Numeric measurement column name.
#' @param dist Selected distribution: `"normal"`, `"lognormal"`, `"weibull"`,
#'   `"gamma"`, or `"exponential"`.
#' @param lsl,usl,target Optional specification limits and nominal target.
#' @param use_boxcox Logical; estimate optimal Box-Cox lambda via `MASS::boxcox()`.
#'
#' @return A list containing `gof_table`, `fitted_model`, `capability`, and `boxcox`.
#' @export
fit_nonnormal_capability <- function(
  data,
  measure,
  dist = "weibull",
  lsl = NA_real_,
  usl = NA_real_,
  target = NA_real_,
  use_boxcox = TRUE
) {
  stopifnot(is.data.frame(data), measure %in% names(data))
  x <- data[[measure]]
  x <- x[is.finite(x)]
  if (length(x) < 5L) rlang::abort("Need at least 5 finite observations.")

  candidates <- c(normal = "norm", lognormal = "lnorm", weibull = "weibull", gamma = "gamma", exponential = "exp")
  fits <- lapply(names(candidates), function(nm) {
    r_name <- candidates[[nm]]
    if (r_name != "norm" && any(x <= 0)) return(NULL)
    tryCatch(fitdistrplus::fitdist(x, r_name), error = function(e) NULL)
  })
  names(fits) <- names(candidates)
  valid_fits <- Filter(Negate(is.null), fits)

  gof_rows <- lapply(names(valid_fits), function(nm) {
    f <- valid_fits[[nm]]
    g <- fitdistrplus::gofstat(f)
    data.frame(
      Distribution = nm,
      AIC = f$aic,
      BIC = f$bic,
      AD = if (!is.null(g$ad)) as.numeric(g$ad) else NA_real_,
      stringsAsFactors = FALSE
    )
  })
  gof_table <- do.call(rbind, gof_rows)
  gof_table <- gof_table[order(gof_table$AD, gof_table$AIC), , drop = FALSE]

  active_fit <- if (dist %in% names(valid_fits)) valid_fits[[dist]] else valid_fits[[1]]
  qfn <- match.fun(paste0("q", active_fit$distname))
  pfn <- match.fun(paste0("p", active_fit$distname))
  est <- as.list(active_fit$estimate)
  q00135 <- do.call(qfn, c(list(p = 0.00135), est))
  q50 <- do.call(qfn, c(list(p = 0.50), est))
  q99865 <- do.call(qfn, c(list(p = 0.99865), est))

  pp <- if (!is.na(lsl) && !is.na(usl)) (usl - lsl) / (q99865 - q00135) else NA_real_
  ppl <- if (!is.na(lsl)) (q50 - lsl) / (q50 - q00135) else NA_real_
  ppu <- if (!is.na(usl)) (usl - q50) / (q99865 - q50) else NA_real_
  ppk <- if (!is.na(ppl) || !is.na(ppu)) min(c(ppl, ppu), na.rm = TRUE) else NA_real_

  p_low <- if (!is.na(lsl)) do.call(pfn, c(list(q = lsl), est)) else 0
  p_high <- if (!is.na(usl)) 1 - do.call(pfn, c(list(q = usl), est)) else 0

  bc_res <- NULL
  if (isTRUE(use_boxcox) && all(x > 0)) {
    bc <- MASS::boxcox(x ~ 1, plotit = FALSE)
    lam <- bc$x[which.max(bc$y)]
    tx <- if (abs(lam) < 1e-4) log(x) else (x^lam - 1) / lam
    t_lsl <- if (!is.na(lsl) && lsl > 0) (if (abs(lam) < 1e-4) log(lsl) else (lsl^lam - 1) / lam) else NA_real_
    t_usl <- if (!is.na(usl) && usl > 0) (if (abs(lam) < 1e-4) log(usl) else (usl^lam - 1) / lam) else NA_real_
    bc_res <- list(lambda = lam, mean = mean(tx), sd = stats::sd(tx), lsl = t_lsl, usl = t_usl)
  }

  list(
    gof_table = gof_table,
    fitted_model = active_fit,
    capability = list(pp = pp, ppl = ppl, ppu = ppu, ppk = ppk, expected_ppm = (p_low + p_high) * 1e6),
    boxcox = bc_res
  )
}

