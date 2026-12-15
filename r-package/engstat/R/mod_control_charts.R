#' Control Charts & Capability Shiny Module (luca-scr/qcc + plotly)
#' @keywords internal
mod_control_charts_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  bucket_opts <- sortable::sortable_options(
    group = list(name = ns("spc_vars"), pull = "clone", put = TRUE)
  )

  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "SQC Variables (qcc)",
      sortable::rank_list(
        text = "Columns",
        labels = vars,
        input_id = ns("var_palette"),
        options = sortable::sortable_options(
          group = list(name = ns("spc_vars"), pull = "clone", put = FALSE),
          sort = FALSE
        )
      ),
      sortable::rank_list(text = "Measurement (Y)", labels = NULL, input_id = ns("zone_measure"), options = bucket_opts),
      sortable::rank_list(text = "Subgroup / Sample", labels = NULL, input_id = ns("zone_subgroup"), options = bucket_opts),
      sortable::rank_list(text = "Sample Size (p/np/u)", labels = NULL, input_id = ns("zone_size"), options = bucket_opts),
      shiny::selectInput(
        ns("chart_type"),
        "Chart Type",
        choices = c(
          "X-bar" = "xbar", "R (Range)" = "R", "S (Std Dev)" = "S",
          "Individuals (xbar.one)" = "xbar.one", "EWMA" = "ewma", "CUSUM" = "cusum",
          "p (Proportion)" = "p", "np (Count)" = "np", "c (Defects)" = "c", "u (Per Unit)" = "u"
        )
      ),
      shiny::numericInput(ns("phase1_end"), "Phase I End Subgroup", value = 25, min = 2),
      shiny::numericInput(ns("nsigmas"), "Control Limit Sigmas", value = 3, min = 1, max = 5, step = 0.5),
      shiny::numericInput(ns("lsl"), "LSL (Lower Spec Limit)", value = NA),
      shiny::numericInput(ns("usl"), "USL (Upper Spec Limit)", value = NA)
    ),
    bslib::card(
      bslib::card_header("Interactive qcc Control Chart (ggplot2 + plotly)"),
      plotly::plotlyOutput(ns("qcc_plot"), height = "380px")
    ),
    bslib::card(
      bslib::card_header("Process Capability Analysis (qcc::processCapability)"),
      plotly::plotlyOutput(ns("cap_plot"), height = "320px")
    )
  )
}

mod_control_charts_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    pick_last <- function(vec) if (length(vec) > 0) vec[[length(vec)]] else NULL

    spc_res <- shiny::reactive({
      m <- pick_last(input$zone_measure)
      shiny::req(m)
      lsl <- if (!is.na(input$lsl)) input$lsl else NA_real_
      usl <- if (!is.na(input$usl)) input$usl else NA_real_
      specs <- if (!is.na(lsl) || !is.na(usl)) c(lsl, usl) else NULL

      build_qcc_analysis(
        data = data,
        measure = m,
        subgroup = pick_last(input$zone_subgroup),
        size_col = pick_last(input$zone_size),
        chart_type = input$chart_type %||% "xbar",
        phase1_end = input$phase1_end,
        nsigmas = input$nsigmas %||% 3,
        spec_limits = specs
      )
    })

    output$qcc_plot <- plotly::renderPlotly({
      res <- spc_res()
      plotly::ggplotly(plot(res$qcc_obj))
    })

    output$cap_plot <- plotly::renderPlotly({
      res <- spc_res()
      shiny::req(res$capability_obj)
      plotly::ggplotly(plot(res$capability_obj))
    })
  })
}

