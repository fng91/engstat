#' JMP-Style Drag-and-Drop Graph Builder Shiny Module
#' @keywords internal
mod_graph_builder_ui <- function(id, data) {
  ns <- shiny::NS(id)
  vars <- names(data)
  numeric_vars <- vars[vapply(vars, function(x) is.numeric(data[[x]]) && length(unique(stats::na.omit(data[[x]]))) > 5, logical(1))]
  factor_vars <- vars[vapply(vars, function(x) is.factor(data[[x]]) || is.character(data[[x]]) || is.logical(data[[x]]) || (is.numeric(data[[x]]) && length(unique(stats::na.omit(data[[x]]))) <= 5), logical(1))]
  initial_y <- if (length(numeric_vars)) numeric_vars[[1]] else NULL
  initial_x <- if (length(numeric_vars) > 1) numeric_vars[[2]] else NULL
  initial_color <- if (length(factor_vars)) factor_vars[[1]] else NULL
  bucket_opts <- sortable::sortable_options(
    group = list(name = ns("eda_vars"), pull = "clone", put = TRUE)
  )

  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 245,
      title = "Variables",
      shiny::helpText("Drag a column into a plot zone. The first numeric columns are selected to start."),
      sortable::rank_list(
        text = "Dataset Columns",
        labels = vars,
        input_id = ns("var_palette"),
        options = sortable::sortable_options(
          group = list(name = ns("eda_vars"), pull = "clone", put = FALSE),
          sort = FALSE
        )
      ),
      shiny::selectInput(
        ns("geom"),
        "Geometry",
        choices = c(
          "Auto" = "auto",
          "Scatter (point)" = "point",
          "Smoother (lm/loess)" = "smooth",
          "Line" = "line",
          "Bar" = "bar",
          "Confidence Intervals" = "ci",
          "Boxplot" = "boxplot",
          "Violin" = "violin",
          "Histogram" = "histogram",
          "Density" = "density",
          "Contour (RSM / KDE)" = "contour",
          "3D Scatter" = "scatter3d",
          "3D Surface" = "surface"
        ),
        selected = if (!is.null(initial_x) && !is.null(initial_y)) "smooth" else "auto"
      ),
        shiny::sliderInput(ns("alpha"), "Opacity", min = 0.1, max = 1, value = 0.85, step = 0.05)
    ),
    shiny::div(class = "engstat-graph-builder",
      bslib::layout_columns(
        col_widths = c(6, 6),
        sortable::rank_list(text = "X Axis", labels = initial_x, input_id = ns("zone_x"), options = bucket_opts),
        sortable::rank_list(text = "Y Axis", labels = initial_y, input_id = ns("zone_y"), options = bucket_opts)
      ),
      bslib::layout_columns(
        col_widths = c(6, 6),
        sortable::rank_list(text = "Color / Group", labels = initial_color, input_id = ns("zone_color"), options = bucket_opts),
        sortable::rank_list(text = "Facet", labels = NULL, input_id = ns("zone_facet_x"), options = bucket_opts)
      ),
      bslib::card(class = "engstat-plot-card",
        plotly::plotlyOutput(ns("eda_plot"), height = "min(68vh, 680px)")
      ),
      bslib::accordion(
        bslib::accordion_panel("Advanced plot aesthetics",
          bslib::layout_columns(col_widths = c(3, 3, 3, 3),
            sortable::rank_list(text = "Z Axis (3D / Contour)", labels = NULL, input_id = ns("zone_z"), options = bucket_opts),
            sortable::rank_list(text = "Size", labels = NULL, input_id = ns("zone_size"), options = bucket_opts),
            sortable::rank_list(text = "Shape", labels = NULL, input_id = ns("zone_shape"), options = bucket_opts),
            sortable::rank_list(text = "Facet Rows", labels = NULL, input_id = ns("zone_facet_y"), options = bucket_opts)
          )
        )
      )
    ),
    bslib::card(
      bslib::card_header("Live Reproducible R Script"),
      shiny::verbatimTextOutput(ns("r_code"))
    ),
    bslib::card(
      bslib::card_header("Linked Data Table (Brushed Selection)"),
      DT::DTOutput(ns("brushed_table"))
    )
  )
}

mod_graph_builder_server <- function(id, data, data_name = "data") {
  shiny::moduleServer(id, function(input, output, session) {
    pick_last <- function(vec) if (length(vec) > 0) vec[[length(vec)]] else NULL

    output$eda_plot <- plotly::renderPlotly({
      p <- build_eda_plot(
        data = data,
        x = pick_last(input$zone_x),
        y = pick_last(input$zone_y),
        z = pick_last(input$zone_z),
        color = pick_last(input$zone_color),
        size = pick_last(input$zone_size),
        shape = pick_last(input$zone_shape),
        facet_x = pick_last(input$zone_facet_x),
        facet_y = pick_last(input$zone_facet_y),
        geom = input$geom %||% "auto",
        alpha = input$alpha %||% 0.85
      )

      if (inherits(p, "plotly")) {
        p
      } else {
        plotly::ggplotly(p, source = "engstat_plot") |>
          plotly::layout(dragmode = "lasso")
      }
    })

    output$r_code <- shiny::renderText({
      generate_r_code(
        data_name = data_name,
        x = pick_last(input$zone_x),
        y = pick_last(input$zone_y),
        z = pick_last(input$zone_z),
        color = pick_last(input$zone_color),
        size = pick_last(input$zone_size),
        shape = pick_last(input$zone_shape),
        facet_x = pick_last(input$zone_facet_x),
        facet_y = pick_last(input$zone_facet_y),
        geom = resolve_geom(data, pick_last(input$zone_x), pick_last(input$zone_y), input$geom %||% "auto")
      )
    })

    output$brushed_table <- DT::renderDT({
      sel <- plotly::event_data("plotly_selected", source = "engstat_plot")
      df_out <- if (!is.null(sel) && nrow(sel) > 0 && "pointNumber" %in% names(sel)) {
        data[unique(sel$pointNumber + 1L), , drop = FALSE]
      } else {
        data
      }
      DT::datatable(df_out, options = list(pageLength = 8, scrollX = TRUE))
    })
  })
}
