#' Fit one-way or multi-way ANOVA or an OLS linear model
#' @param data A data frame.
#' @param response Response column name.
#' @param predictors Predictor or factor column names.
#' @param type Either "anova" or "lm".
#' @return A list containing the fitted model and optional Tukey post-hoc results.
#' @export
build_anova_model <- function(data, response, predictors, type = c("anova", "lm")) {
  type <- match.arg(type)
  predictors <- unique(as.character(predictors))
  vars <- c(response, predictors)
  if (!all(vars %in% names(data))) stop("Unknown response or predictor column.")
  if (!length(predictors)) stop("Select at least one predictor.")
  form <- if (type == "anova") stats::as.formula(paste(response, "~", paste(predictors, collapse = " * "))) else stats::reformulate(predictors, response = response)
  model <- if (type == "anova") stats::aov(form, data = data) else stats::lm(form, data = data)
  posthoc <- if (type == "anova" && length(predictors) == 1L) stats::TukeyHSD(model) else NULL
  list(model = model, anova = stats::anova(model), posthoc = posthoc,
       interaction_plot = if (type == "anova" && length(predictors) > 1L) form else NULL,
       vif = if (type == "lm" && length(predictors) > 1L) {
         vapply(predictors, function(v) {
           others <- setdiff(predictors, v)
           fit <- stats::lm(stats::reformulate(others, response = v), data = data)
           1 / max(1 - summary(fit)$r.squared, .Machine$double.eps)
         }, numeric(1))
       } else NULL,
       diagnostics = if (type == "lm") stats::residuals(model) else NULL)
}

mod_anova_model_ui <- function(id, vars, num_vars) {
  ns <- shiny::NS(id)
  shiny::tagList(shiny::selectInput(ns("response"), "Response (Y)", num_vars),
    shiny::selectizeInput(ns("predictors"), "Predictors / factors (X)", vars, multiple = TRUE),
    shiny::radioButtons(ns("type"), "Model", c("ANOVA" = "anova", "OLS regression" = "lm"), inline = TRUE),
    shiny::verbatimTextOutput(ns("summary")), shiny::plotOutput(ns("diagnostics"), height = 440))
}
mod_anova_model_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    fit <- shiny::reactive(build_anova_model(data, input$response, input$predictors, input$type))
    output$summary <- shiny::renderPrint({ print(summary(fit()$model)); if (!is.null(fit()$posthoc)) print(fit()$posthoc); if (!is.null(fit()$vif)) print(fit()$vif) })
    output$diagnostics <- shiny::renderPlot({ if (input$type == "lm") { old <- graphics::par(mfrow = c(2, 2)); on.exit(graphics::par(old)); plot(fit()$model) } else if (length(input$predictors) > 1) { graphics::interaction.plot(data[[input$predictors[1]]], data[[input$predictors[2]]], data[[input$response]]) } })
  })
}

