#' Multi-Vari & Variance Components Shiny Module
#' @keywords internal
mod_variance_comp_ui <- function(id, vars, num_vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "Multi-Vari Hierarchy",
      shiny::selectInput(ns("measure"), "Response Y", choices = num_vars),
      shiny::selectizeInput(ns("levels"), "Hierarchy Levels (Outer -> Inner)", choices = vars, multiple = TRUE, selected = head(vars[vars != num_vars[1]], 3))
    ),
    bslib::card(
      bslib::card_header("Nested Variance Components (VCA::anovaVCA)"),
      shiny::verbatimTextOutput(ns("mv_summary"))
    )
  )
}

mod_variance_comp_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$mv_summary <- shiny::renderPrint({
      shiny::req(input$measure, length(input$levels) >= 1L)
      res <- build_variance_components(data, measure = input$measure, levels = input$levels)
      res$vca_fit
    })
  })
}

