#' Distribution Fitting & Non-Normal Capability Shiny Module
#' @keywords internal
mod_dist_capability_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "Distribution & Capability",
      shiny::selectInput(ns("measure"), "Measurement (Numeric)", choices = vars),
      shiny::selectInput(
        ns("dist"),
        "Fitted Distribution",
        choices = c("Normal" = "normal", "LogNormal" = "lognormal", "Weibull" = "weibull", "Gamma" = "gamma", "Exponential" = "exponential"),
        selected = "weibull"
      ),
      shiny::numericInput(ns("lsl"), "LSL", value = NA),
      shiny::numericInput(ns("usl"), "USL", value = NA),
      shiny::checkboxInput(ns("boxcox"), "Compute Box-Cox Transformation", value = TRUE)
    ),
    bslib::card(
      bslib::card_header("Goodness-of-Fit Comparison (AIC, BIC, Anderson-Darling A^2)"),
      DT::DTOutput(ns("gof_tbl"))
    ),
    bslib::card(
      bslib::card_header("Fitted Density & ISO 22514 Quantile Capability"),
      plotly::plotlyOutput(ns("dist_plot"), height = "340px")
    )
  )
}

mod_dist_capability_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    fit_res <- shiny::reactive({
      shiny::req(input$measure)
      fit_nonnormal_capability(
        data = data,
        measure = input$measure,
        dist = input$dist %||% "weibull",
        lsl = if (!is.na(input$lsl)) input$lsl else NA_real_,
        usl = if (!is.na(input$usl)) input$usl else NA_real_,
        use_boxcox = isTRUE(input$boxcox)
      )
    })

    output$gof_tbl <- DT::renderDT({
      res <- fit_res()
      DT::datatable(res$gof_table, rownames = FALSE, options = list(dom = "t")) |>
        DT::formatRound(columns = c("AIC", "BIC", "AD"), digits = 3)
    })

    output$dist_plot <- plotly::renderPlotly({
      res <- fit_res()
      x <- data[[input$measure]]
      x <- x[is.finite(x)]
      p <- ggplot2::ggplot(data.frame(x = x), ggplot2::aes(x = x)) +
        ggplot2::geom_histogram(ggplot2::aes(y = ggplot2::after_stat(density)), bins = 25, fill = "#CBD5E1", color = "white") +
        ggplot2::stat_function(
          fun = match.fun(paste0("d", res$fitted_model$distname)),
          args = as.list(res$fitted_model$estimate),
          color = "#1D4ED8",
          linewidth = 1
        ) +
        ggplot2::theme_minimal()
      plotly::ggplotly(p)
    })
  })
}

