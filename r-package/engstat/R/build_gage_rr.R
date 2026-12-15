#' Measurement System Analysis (Variable Gage R&R & Attribute Agreement)
#'
#' Runs Crossed or Nested ANOVA Gage R&R via `SixSigma::ss.rr()` or Attribute
#' Agreement analysis (Fleiss' and Cohen's Kappa via `irr`) for pass/fail inspection.
#'
#' @param data A `data.frame`.
#' @param part Part / unit identifier column name.
#' @param operator Operator / appraiser column name.
#' @param measure Numeric measurement column (for variable Gage R&R).
#' @param rating Categorical inspection rating column (for attribute agreement).
#' @param reference Optional reference standard column (for attribute agreement).
#' @param mode Either `"gage_rr"` or `"attribute"`.
#' @param study_type Either `"crossed"` or `"nested"`.
#' @param lsl,usl Optional specification limits for `%Tolerance`.
#' @param sigma Study variation multiplier (`6` or `5.15`).
#' @param alpha_pool Interaction pooling p-value threshold (default `0.25`).
#'
#' @return A list containing variance components, ANOVA / kappa metrics, and summary tables.
#' @export
build_gage_rr <- function(
  data,
  part,
  operator,
  measure = NULL,
  rating = NULL,
  reference = NULL,
  mode = "gage_rr",
  study_type = "crossed",
  lsl = NA_real_,
  usl = NA_real_,
  sigma = 6,
  alpha_pool = 0.25
) {
  stopifnot(is.data.frame(data), part %in% names(data), operator %in% names(data))

  if (identical(mode, "attribute")) {
    stopifnot(!is.null(rating), rating %in% names(data))
    df <- data[, c(part, operator, rating, intersect(reference, names(data))), drop = FALSE]
    df <- stats::na.omit(df)
    wide <- stats::reshape(
      transform(df, .trial = stats::ave(seq_len(nrow(df)), df[[part]], df[[operator]], FUN = seq_along)),
      idvar = c(part, ".trial"),
      timevar = operator,
      direction = "wide"
    )
    rater_cols <- setdiff(names(wide), c(part, ".trial", reference))
    fleiss <- irr::kappam.fleiss(wide[, rater_cols, drop = FALSE])
    vs_ref <- if (!is.null(reference) && reference %in% names(df)) {
      vapply(unique(df[[operator]]), function(op) {
        sub_df <- df[df[[operator]] == op, , drop = FALSE]
        mean(as.character(sub_df[[rating]]) == as.character(sub_df[[reference]])) * 100
      }, numeric(1))
    } else {
      NULL
    }
    return(list(mode = "attribute", fleiss_kappa = fleiss, vs_reference_pct = vs_ref))
  }

  stopifnot(!is.null(measure), measure %in% names(data))
  df <- data
  df[[part]] <- as.factor(df[[part]])
  df[[operator]] <- as.factor(df[[operator]])

  args <- list(
    var = as.name(measure),
    part = as.name(part),
    appr = as.name(operator),
    data = df,
    sigma = sigma,
    alphaLim = alpha_pool,
    method = study_type,
    print_plot = FALSE
  )
  if (!is.na(lsl)) args$lsl <- lsl
  if (!is.na(usl)) args$usl <- usl

  rr_res <- do.call(SixSigma::ss.rr, args)
  list(mode = "gage_rr", study_type = study_type, ss_rr = rr_res)
}

