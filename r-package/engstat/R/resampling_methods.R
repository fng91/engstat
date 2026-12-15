#' Bootstrap intervals and two-sample permutation tests
#' @param x Numeric sample.
#' @param statistic Function accepting a numeric vector.
#' @param R Number of resamples.
#' @param conf Confidence level for the intervals.
#' @param seed Optional random seed.
#' @return Bootstrap estimates and percentile / BCa confidence intervals.
#' @export
bootstrap_ci <- function(x, statistic = mean, R = 2000L, conf = 0.95, seed = NULL) {
  x <- stats::na.omit(as.numeric(x)); if (length(x) < 2L) stop("At least two observations are required.")
  if (!is.null(seed)) set.seed(seed)
  estimate <- statistic(x)
  draws <- replicate(R, statistic(sample(x, length(x), replace = TRUE)))
  alpha <- (1 - conf) / 2
  z0 <- stats::qnorm(mean(draws < estimate))
  jack <- vapply(seq_along(x), function(i) statistic(x[-i]), numeric(1))
  jm <- mean(jack); accel <- sum((jm - jack)^3) / (6 * sum((jm - jack)^2)^(3/2))
  z <- stats::qnorm(c(alpha, 1 - alpha))
  adj <- stats::pnorm(z0 + (z0 + z) / (1 - accel * (z0 + z)))
  list(estimate = estimate, percentile = stats::quantile(draws, c(alpha, 1 - alpha)),
       bca = stats::quantile(draws, pmin(1, pmax(0, adj))), draws = draws)
}

#' Permutation test for difference in two means
#' @param x,y Numeric samples.
#' @param R Number of random permutations.
#' @param alternative Alternative hypothesis.
#' @param seed Optional random seed.
#' @return Observed difference, p-value, and null distribution.
#' @export
permutation_test <- function(x, y, R = 5000L, alternative = c("two.sided", "less", "greater"), seed = NULL) {
  alternative <- match.arg(alternative); x <- stats::na.omit(x); y <- stats::na.omit(y)
  if (!length(x) || !length(y)) stop("Both groups need observations.")
  if (!is.null(seed)) set.seed(seed)
  observed <- mean(x) - mean(y); pooled <- c(x, y); n <- length(x)
  null <- replicate(R, { z <- sample(pooled); mean(z[seq_len(n)]) - mean(z[-seq_len(n)]) })
  extreme <- switch(alternative, two.sided = abs(null) >= abs(observed), less = null <= observed, greater = null >= observed)
  list(statistic = observed, p.value = (sum(extreme) + 1) / (R + 1), null = null)
}

mod_resampling_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  shiny::tagList(shiny::selectInput(ns("variable"), "Variable", vars),
    shiny::selectInput(ns("variable2"), "Second sample variable", vars),
    shiny::selectInput(ns("statistic"), "Statistic", c("Mean" = "mean", "Median" = "median")),
    shiny::numericInput(ns("R"), "Bootstrap replicates", 2000, min = 100),
    shiny::numericInput(ns("seed"), "Seed", 42), shiny::verbatimTextOutput(ns("result")), shiny::plotOutput(ns("distribution")),
    shiny::verbatimTextOutput(ns("perm_result")), shiny::plotOutput(ns("perm_distribution")))
}
mod_resampling_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    result <- shiny::reactive(bootstrap_ci(data[[input$variable]], match.fun(input$statistic), input$R, seed = input$seed))
    perm <- shiny::reactive(permutation_test(data[[input$variable]], data[[input$variable2]], R = input$R, seed = input$seed))
    output$result <- shiny::renderPrint({ print(result()[c("estimate", "percentile", "bca")]) })
    output$distribution <- shiny::renderPlot({ graphics::hist(result()$draws, main = "Bootstrap distribution", xlab = input$statistic) })
    output$perm_result <- shiny::renderPrint({ c(difference = perm()$statistic, p_value = perm()$p.value) })
    output$perm_distribution <- shiny::renderPlot({ graphics::hist(perm()$null, main = "Permutation null distribution", xlab = "Difference in means"); graphics::abline(v = perm()$statistic, col = "red", lwd = 2) })
  })
}

