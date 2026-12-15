#' DOE & Response Surface Shiny Module
#' @keywords internal
mod_doe_rsm_ui <- function(id, num_vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "DOE & RSM Profiler",
      shiny::selectInput(ns("resp"), "Response Y", choices = num_vars),
      shiny::selectizeInput(ns("factors"), "Factors (2-4)", choices = num_vars, multiple = TRUE, selected = head(num_vars, 3)),
      shiny::checkboxInput(ns("quad"), "Include Quadratic (SO) Terms", value = TRUE)
    ),
    bslib::card(
      bslib::card_header("RSM Model Summary (rsm::rsm)"),
      shiny::verbatimTextOutput(ns("doe_summary"))
    )
  )
}

mod_doe_rsm_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$doe_summary <- shiny::renderPrint({
      shiny::req(input$resp, length(input$factors) >= 2L)
      res <- build_doe_rsm(data, response = input$resp, factors = input$factors, quadratic = isTRUE(input$quad))
      summary(res$model)
    })
  })
}

