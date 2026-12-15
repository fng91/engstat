#' Launch the Interactive Drag-and-Drop EDA Studio
#'
#' Opens a JMP-inspired drag-and-drop exploratory data analysis application
#' powered by `ggplot2`, `plotly`, and `sortable`.
#'
#' @param data A `data.frame` or `tibble` to explore. Defaults to `mtcars`.
#' @param title Optional window title for the application.
#' @param data_name Optional name to use in generated R code. Defaults to the supplied expression.
#'
#' @return Launches a Shiny application (called for side effects).
#' @export
#'
#' @examples
#' if (interactive()) {
#'   launch_eda(mtcars)
#'   launch_eda(iris)
#' }
launch_eda <- function(data = datasets::mtcars, title = "engstat: Interactive Graph Builder", data_name = NULL) {
  if (!is.data.frame(data)) {
    rlang::abort("`data` must be a data.frame or tibble.")
  }

  if (is.null(data_name)) data_name <- deparse(substitute(data))
  ui <- app_ui(data = data, data_name = data_name, title = title)
  server <- function(input, output, session) {
    app_server(input, output, session, data = data, data_name = data_name)
  }

  shiny::shinyApp(ui = ui, server = server)
}

#' Find data frames in an environment
#' @param envir Environment to inspect.
#' @return Character vector of names bound to data frames.
list_data_frame_names <- function(envir = .GlobalEnv) {
  object_names <- ls(envir = envir, all.names = TRUE)
  object_names[vapply(object_names, function(name) {
    value <- tryCatch(get(name, envir = envir, inherits = FALSE), error = function(e) NULL)
    is.data.frame(value)
  }, logical(1))]
}

#' RStudio Addin Entry Point
#' @keywords internal
#' @export
launch_eda_addin <- function() {
  env_dfs <- list_data_frame_names(.GlobalEnv)
  if (!length(env_dfs)) {
    stop("No data frames are available in .GlobalEnv. Create or import a data frame, then launch engstat again.", call. = FALSE)
  }

  selected_name <- shiny::runGadget(
    shiny::fluidPage(
      shiny::titlePanel("Choose a data frame for engstat"),
      shiny::selectInput("data_name", "Data frame in the R environment", choices = env_dfs, selected = env_dfs[[1]]),
      shiny::helpText("The selected object will be passed to the engineering statistics workbench."),
      shiny::actionButton("launch", "Launch Workbench", class = "btn-primary"),
      shiny::actionButton("cancel", "Cancel")
    ),
    function(input, output, session) {
      shiny::observeEvent(input$launch, shiny::stopApp(input$data_name))
      shiny::observeEvent(input$cancel, shiny::stopApp(NULL))
    },
    viewer = shiny::paneViewer()
  )

  if (is.null(selected_name) || !nzchar(selected_name)) return(invisible(NULL))
  selected_data <- get(selected_name, envir = .GlobalEnv, inherits = FALSE)
  if (!is.data.frame(selected_data)) {
    stop(sprintf("'%s' is no longer a data frame in .GlobalEnv.", selected_name), call. = FALSE)
  }
  shiny::runApp(launch_eda(selected_data, title = paste0("engstat: ", selected_name), data_name = deparse(as.name(selected_name))))
}

