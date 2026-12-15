#' Descriptive Summary Statistics (SE & Confidence Intervals) Shiny Module
#' @keywords internal
mod_summary_stats_ui <- function(id, num_vars, cat_vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 270,
      title = "Summary Statistics",
      shiny::selectInput(ns("var"), "Response Variable (Numeric)", choices = num_vars),
      shiny::selectizeInput(ns("groups"), "Group By (Categorical)", choices = cat_vars, multiple = TRUE),
      shiny::selectInput(
        ns("conf_level"),
        "Confidence Level (Student's t)",
        choices = c("90% CI" = 0.90, "95% CI" = 0.95, "99% CI" = 0.99),
        selected = 0.95
      )
    ),
    bslib::card(
      bslib::card_header("Descriptive Summary Table (Mean, SD, SE & Confidence Interval)"),
      DT::DTOutput(ns("summary_tbl"))
    )
  )
}

mod_summary_stats_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$summary_tbl <- DT::renderDT({
      shiny::req(input$var)
      df <- compute_summary_stats(
        data = data,
        var = input$var,
        group_vars = input$groups,
        conf_level = as.numeric(input$conf_level %||% 0.95)
      )
      num_cols <- setdiff(names(df), c("Group", "N", "Missing"))
      dt <- DT::datatable(df, rownames = FALSE, options = list(pageLength = 15, scrollX = TRUE))
      DT::formatRound(dt, columns = num_cols, digits = 3)
    })
  })
}

