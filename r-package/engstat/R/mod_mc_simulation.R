#' Monte Carlo Simulation Shiny Module
#' @keywords internal
mod_mc_simulation_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "Monte Carlo Profiler",
      shiny::selectInput(ns("response"), "Response (Y)", choices = vars),
      shiny::selectizeInput(ns("predictors"), "Input Factors (X)", choices = vars, multiple = TRUE),
      shiny::numericInput(ns("n_trials"), "Trials", value = 5000, min = 500, max = 50000, step = 500),
      shiny::checkboxInput(ns("noise"), "Include Residual Noise (RMSE)", value = TRUE),
      shiny::numericInput(ns("lsl"), "LSL", value = NA),
      shiny::numericInput(ns("usl"), "USL", value = NA)
    ),
    bslib::card(
      bslib::card_header("Simulated Output Distribution (ggplot2 + plotly)"),
      plotly::plotlyOutput(ns("mc_hist"), height = "340px")
    ),
    bslib::card(
      bslib::card_header("Sensitivity: Variance Contribution (%)"),
      plotly::plotlyOutput(ns("mc_tornado"), height = "260px")
    )
  )
}

mod_mc_simulation_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    mc_res <- shiny::reactive({
      shiny::req(input$response, length(input$predictors) >= 1L)
      run_mc_simulation(
        data = data,
        response = input$response,
        predictors = setdiff(input$predictors, input$response),
        n_trials = input$n_trials %||% 5000L,
        include_noise = isTRUE(input$noise),
        lsl = if (!is.na(input$lsl)) input$lsl else NA_real_,
        usl = if (!is.na(input$usl)) input$usl else NA_real_
      )
    })

    output$mc_hist <- plotly::renderPlotly({
      res <- mc_res()
      p <- ggplot2::ggplot(data.frame(y = res$sim_y), ggplot2::aes(x = y)) +
        ggplot2::geom_histogram(bins = 45, fill = "#1D4ED8", color = "white", alpha = 0.85) +
        ggplot2::theme_minimal()
      plotly::ggplotly(p)
    })

    output$mc_tornado <- plotly::renderPlotly({
      res <- mc_res()
      p <- ggplot2::ggplot(res$sensitivity, ggplot2::aes(x = stats::reorder(factor, variance_pct), y = variance_pct)) +
        ggplot2::geom_col(fill = "#1D4ED8") +
        ggplot2::coord_flip() +
        ggplot2::labs(x = NULL, y = "Variance Share (%)") +
        ggplot2::theme_minimal()
      plotly::ggplotly(p)
    })
  })
}

