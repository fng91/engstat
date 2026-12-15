#' MSA (Gage R&R & Attribute Agreement) Shiny Module
#' @keywords internal
mod_gage_rr_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "MSA / Gage R&R",
      shiny::radioButtons(ns("mode"), "Study Mode", choices = c("Variable Gage R&R" = "gage_rr", "Attribute Agreement" = "attribute")),
      shiny::selectInput(ns("part"), "Part / Unit", choices = vars),
      shiny::selectInput(ns("operator"), "Operator / Appraiser", choices = vars),
      shiny::selectInput(ns("measure"), "Measurement (Numeric)", choices = vars),
      shiny::selectInput(ns("study_type"), "Model", choices = c("Crossed" = "crossed", "Nested (Op[Part])" = "nested")),
      shiny::numericInput(ns("lsl"), "LSL", value = NA),
      shiny::numericInput(ns("usl"), "USL", value = NA)
    ),
    bslib::card(
      bslib::card_header("Gage R&R Summary & Variance Components"),
      shiny::verbatimTextOutput(ns("rr_summary"))
    )
  )
}

mod_gage_rr_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$rr_summary <- shiny::renderPrint({
      shiny::req(input$part, input$operator)
      build_gage_rr(
        data = data,
        part = input$part,
        operator = input$operator,
        measure = input$measure,
        rating = input$measure,
        mode = input$mode %||% "gage_rr",
        study_type = input$study_type %||% "crossed",
        lsl = if (!is.na(input$lsl)) input$lsl else NA_real_,
        usl = if (!is.na(input$usl)) input$usl else NA_real_
      )
    })
  })
}

