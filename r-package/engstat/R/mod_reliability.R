#' Reliability & Life Data Analysis Shiny Module
#' @keywords internal
mod_reliability_ui <- function(id, vars, num_vars) {
  ns <- shiny::NS(id)
  bslib::layout_sidebar(
    sidebar = bslib::sidebar(
      width = 280,
      title = "Weibull & ALT Life Data",
      shiny::selectInput(ns("time"), "Time / Cycles", choices = num_vars),
      shiny::selectInput(ns("censor"), "Censor / Status", choices = vars),
      shiny::selectInput(ns("group"), "Stress / Group (Optional)", choices = c("None" = "", vars)),
      shiny::selectInput(ns("dist"), "Distribution", choices = c("Weibull" = "weibull", "LogNormal" = "lognormal"))
    ),
    bslib::card(
      bslib::card_header("survreg Life Model & B10/B50 Quantiles"),
      shiny::verbatimTextOutput(ns("rel_summary"))
    )
  )
}

mod_reliability_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    output$rel_summary <- shiny::renderPrint({
      shiny::req(input$time, input$censor)
      res <- build_reliability_weibull(data, time = input$time, event = input$censor, group = input$group, dist = input$dist %||% "weibull")
      summary(res$fit)
    })
  })
}

