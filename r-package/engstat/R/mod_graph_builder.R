#' Interactive Graph Builder Shiny Module
#' @keywords internal
mod_graph_builder_ui <- function(id, data, data_name = "data") {
  ns <- shiny::NS(id)
  vars <- names(data)
  numeric_vars <- vars[vapply(vars, function(x) is.numeric(data[[x]]), logical(1))]
  distinct_numeric <- numeric_vars[vapply(numeric_vars, function(x) length(unique(stats::na.omit(data[[x]]))) > 5, logical(1))]
  categorical_vars <- vars[vapply(vars, function(x) is.factor(data[[x]]) || is.character(data[[x]]) || is.logical(data[[x]]) || (is.numeric(data[[x]]) && length(unique(stats::na.omit(data[[x]]))) <= 5), logical(1))]
  initial_y <- if ("body_mass_g" %in% numeric_vars) "body_mass_g" else if (length(distinct_numeric)) distinct_numeric[[1]] else if (length(numeric_vars)) numeric_vars[[1]] else NULL
  initial_x <- if ("flipper_length_mm" %in% numeric_vars) "flipper_length_mm" else if (length(distinct_numeric) > 1) distinct_numeric[[2]] else NULL
  initial_color <- if ("species" %in% categorical_vars) "species" else if (length(categorical_vars)) categorical_vars[[1]] else NULL
  geom_choices <- c("Auto" = "auto", "Points" = "point", "Smooth" = "smooth", "Line" = "line", "Bar" = "bar", "CI Plot" = "ci", "Box" = "boxplot", "Violin" = "violin", "Hist" = "histogram", "Density" = "density", "2D Bin" = "bin2d", "Contour" = "contour", "3D Scatter" = "scatter3d", "3D Surface" = "surface")
  zone_box <- function(key, label, vertical = FALSE) {
    cls <- if (vertical) "engstat-zone engstat-zone-vertical" else "engstat-zone"
    shiny::tags$div(id = ns(paste0("zone_", key)), class = cls, `data-engstat-zone` = key, `data-engstat-input` = ns("drop_event"),
      shiny::tags$span(class = "engstat-zone-label", label), shiny::uiOutput(ns(paste0("zone_value_", key)), inline = TRUE))
  }

  bslib::layout_sidebar(
    sidebar = bslib::sidebar(width = 270, open = "always", class = "engstat-variable-sidebar",
      shiny::tags$style(shiny::HTML(".engstat-plots-workbench{width:100%;min-width:0;color:#172033}.engstat-geom-toolbar{overflow-x:auto;border-bottom:1px solid #dbe3ef;padding:.45rem .65rem;background:#fff}.engstat-geom-toolbar .shiny-options-group{display:flex;gap:.15rem;white-space:nowrap}.engstat-geom-toolbar label{display:inline-flex;align-items:center;gap:.3rem;padding:.4rem .55rem;margin:0;border-radius:5px;color:#475569;font-size:11px;cursor:pointer}.engstat-geom-toolbar input{position:absolute;opacity:0}.engstat-geom-toolbar label:has(input:checked){background:#1d4ed8;color:#fff}.engstat-action-toolbar{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap;padding:.5rem .65rem;border-bottom:1px solid #dbe3ef;background:#fff}.engstat-action-toolbar .form-group{margin:0 0 0 auto}.engstat-options-panel{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:.5rem;padding:.65rem;background:#f8fafc;border-bottom:1px solid #dbe3ef}.engstat-options-panel .form-group{margin:0}.engstat-analysis-layout{display:flex;min-width:0}.engstat-chart-column{display:flex;flex:1;flex-direction:column;gap:.5rem;min-width:0;padding:.55rem}.engstat-chart-row{display:grid;grid-template-columns:44px minmax(260px,1fr) 188px;gap:.5rem;min-height:420px}.engstat-zone{display:flex;align-items:center;justify-content:space-between;gap:.45rem;min-height:42px;padding:.35rem .55rem;border:1px dashed #cbd5e1;border-radius:5px;background:#f8fafc}.engstat-zone-label{font-size:10px;font-weight:600;color:#64748b;white-space:nowrap}.engstat-zone-hint{margin-left:auto;color:#94a3b8;font-size:10px}.engstat-zone-chip{display:inline-flex;align-items:center;gap:.3rem;margin-left:auto;padding:.2rem .4rem;border:1px solid #c7d2fe;border-radius:4px;background:white;color:#1d4ed8;font:600 10px 'Courier New',monospace}.engstat-zone-clear{border:0;background:transparent;color:#64748b;font-size:15px;cursor:pointer}.engstat-zone-vertical{min-height:100%;padding:.25rem;flex-direction:column;justify-content:center}.engstat-zone-vertical .engstat-zone-label,.engstat-zone-vertical .engstat-zone-chip{writing-mode:vertical-rl;transform:rotate(180deg)}.engstat-zone-vertical .engstat-zone-chip{margin:auto}.engstat-chart-card{min-width:0;overflow:hidden;padding:.25rem;border:1px solid #dbe3ef;border-radius:6px;background:#fff}.engstat-chart-meta{display:flex;justify-content:space-between;padding:.3rem .45rem;border-bottom:1px solid #edf2f7;color:#64748b;font-size:10px}.engstat-aesthetic-column{display:flex;flex-direction:column;gap:.4rem}.engstat-aesthetic-column .engstat-zone{min-height:42px}.engstat-quick-views{margin-top:auto;padding:.4rem!important;font-size:10px}.engstat-quick-views .card-header{padding:.3rem;font-size:10px}.engstat-quick-views .form-group{margin:0}.engstat-summary-panel,.engstat-brushed-panel{margin-top:.35rem;border:1px solid #dbe3ef;border-radius:5px;background:#fff;overflow:hidden}.engstat-summary-heading,.engstat-code-header{display:flex;align-items:center;justify-content:space-between;gap:.45rem;padding:.45rem .6rem;border-bottom:1px solid #e2e8f0;background:#f8fafc;font-size:10px}.engstat-summary-heading>span{margin-right:auto;color:#64748b}.engstat-summary-panel .dataTables_wrapper,.engstat-brushed-panel .dataTables_wrapper{padding:.2rem .45rem}.engstat-code-panel{display:flex;flex:0 0 330px;flex-direction:column;min-width:255px;border-left:1px solid #dbe3ef;background:white}.engstat-code-header small{display:block;color:#64748b}.engstat-code-panel>.form-group{margin:.3rem .6rem;font-size:10px}.engstat-code-panel pre{flex:1;min-height:390px;margin:0;padding:.7rem;overflow:auto;background:#050a18;color:#e2e8f0;font:10px/1.5 'Courier New',monospace;white-space:pre-wrap}.engstat-active-dataset{display:grid;gap:.15rem;margin:-.25rem 0 .6rem;padding:.55rem;background:#f8fafc;border:1px solid #e2e8f0;font-size:10px}.engstat-active-dataset span{overflow:hidden;text-overflow:ellipsis;font-family:Courier New,monospace;color:#1d4ed8}.engstat-active-dataset small{color:#64748b}.engstat-sidebar-heading{display:flex;justify-content:space-between;align-items:center;margin:.2rem 0 .55rem}.engstat-sidebar-heading span{font-size:10px;color:#64748b}.engstat-variable{display:grid;grid-template-columns:12px 14px minmax(0,1fr) auto;align-items:center;gap:.35rem;padding:.4rem .25rem;border-bottom:1px solid #f1f5f9;cursor:grab;font-size:10px}.engstat-variable:hover,.engstat-variable.is-inspected{background:#f1f5f9}.engstat-grip{color:#94a3b8}.engstat-type-glyph.continuous{color:#1d4ed8}.engstat-type-glyph.categorical{color:#be123c}.engstat-variable-label{overflow:hidden;text-overflow:ellipsis;font-weight:600}.engstat-variable-detail,.engstat-zone-badges{grid-column:3;color:#64748b;font-size:9px}.engstat-variable-assign{grid-column:4;grid-row:1/3;width:28px;padding:2px;border:1px solid #e2e8f0;background:#fff;color:#475569;font-size:10px}.engstat-variable-inspector{position:sticky;bottom:0;display:grid;gap:.2rem;margin:0 -.7rem -.7rem;padding:.65rem;background:#f8fafc;border-top:1px solid #dbe3ef;font-size:10px}.engstat-variable-inspector span,.engstat-variable-inspector small{color:#64748b}html.theme-nist body{font-family:Tahoma,MS Sans Serif,Segoe UI,sans-serif;background:#efece6;color:#111}html.theme-nist code,html.theme-nist pre{font-family:'Courier New','Lucida Console',monospace}html.theme-nist *{box-shadow:none!important;text-shadow:none!important;border-radius:0!important}html.theme-nist .engstat-chart-card,html.theme-nist .engstat-summary-panel{border:1px solid #555}html.theme-win95 body{font-family:Tahoma,MS Sans Serif,sans-serif;background:#c0c0c0;color:#000}html.theme-win95 .navbar{background:#000080;color:#fff}html.theme-win95 .btn,html.theme-win95 .nav-link{border:2px outset #fff;border-radius:0}html.theme-win95 .engstat-chart-card,html.theme-win95 .engstat-summary-panel{border:1px solid #555;border-radius:0}@media(max-width:1050px){.engstat-analysis-layout{flex-direction:column}.engstat-code-panel{flex:auto;border-left:0;border-top:1px solid #dbe3ef}.engstat-chart-row{grid-template-columns:40px minmax(220px,1fr)}.engstat-aesthetic-column{grid-column:2;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}")),
      shiny::tags$script(shiny::HTML("document.addEventListener('dragstart',function(e){var v=e.target.closest('[data-engstat-var]');if(v){e.dataTransfer.setData('text/plain',v.dataset.engstatVar);e.dataTransfer.effectAllowed='copy'}});document.addEventListener('dragover',function(e){if(e.target.closest('[data-engstat-zone]'))e.preventDefault()});document.addEventListener('drop',function(e){var z=e.target.closest('[data-engstat-zone]');if(!z)return;e.preventDefault();var v=e.dataTransfer.getData('text/plain');if(v)Shiny.setInputValue(z.dataset.engstatInput,{zone:z.dataset.engstatZone,variable:v},{priority:'event'})});Shiny.addCustomMessageHandler('engstat-theme',function(t){document.documentElement.classList.remove('theme-nist','theme-win95');if(t!=='light')document.documentElement.classList.add('theme-'+t)});Shiny.addCustomMessageHandler('engstat-copy',function(s){navigator.clipboard.writeText(s).catch(function(){})});")),
      shiny::div(class = "engstat-active-dataset", shiny::strong("Active Dataset"), shiny::span(data_name), shiny::small(sprintf("%d rows · %d columns", nrow(data), length(vars)))),
      shiny::div(class = "engstat-sidebar-heading", shiny::strong("Variables"), shiny::span(paste(length(vars), "columns"))),
      shiny::textInput(ns("filter_columns"), NULL, placeholder = "⌕  Filter columns..."),
      shiny::uiOutput(ns("variable_list")),
      shiny::uiOutput(ns("variable_inspector"))
    ),
    shiny::div(class = "engstat-plots-workbench",
      shiny::div(class = "engstat-geom-toolbar", shiny::radioButtons(ns("geom"), NULL, choices = geom_choices, selected = if (!is.null(initial_x) && !is.null(initial_y)) "smooth" else "auto", inline = TRUE)),
      shiny::div(class = "engstat-action-toolbar",
        shiny::actionButton(ns("swap_xy"), "⇄  Swap X/Y", class = "btn btn-light btn-sm"),
        shiny::actionButton(ns("toggle_options"), "☷  Options", class = "btn btn-light btn-sm"),
        shiny::actionButton(ns("toggle_summary"), "▦  Summary Stats", class = "btn btn-outline-primary btn-sm"),
        shiny::actionButton(ns("toggle_code"), "</>  R Script", class = "btn btn-outline-primary btn-sm"),
        shiny::actionButton(ns("reset_zones"), "↶  Reset", class = "btn btn-light btn-sm"),
        shiny::selectInput(ns("ui_theme"), NULL, choices = c("Light" = "light", "NIST" = "nist", "Windows 95" = "win95"), selected = "light", width = "135px")
      ),
      shiny::uiOutput(ns("options_panel")),
      shiny::div(class = "engstat-analysis-layout",
        shiny::div(class = "engstat-chart-column",
          zone_box("facetX", "Group X"),
          shiny::div(class = "engstat-chart-row",
            zone_box("y", "Y", vertical = TRUE),
            bslib::card(class = "engstat-chart-card",
              shiny::div(class = "engstat-chart-meta", shiny::uiOutput(ns("plot_meta")), shiny::span("Lasso or box-select points to brush table")),
              plotly::plotlyOutput(ns("eda_plot"), height = "560px")
            ),
            shiny::div(class = "engstat-aesthetic-column",
              zone_box("z", "Z Axis"), zone_box("color", "Color"), zone_box("size", "Size"), zone_box("shape", "Shape"), zone_box("facetY", "Group Y"),
              bslib::card(class = "engstat-quick-views", bslib::card_header("Quick Views"),
                shiny::checkboxInput(ns("overlay_points"), "Overlay jitter points", TRUE),
                shiny::textInput(ns("custom_title"), NULL, placeholder = "Custom plot title...")
              )
            )
          ),
          zone_box("x", "X Axis"),
          shiny::uiOutput(ns("summary_panel"))
        ),
        shiny::uiOutput(ns("code_panel"))
      )
    )
  )
}

mod_graph_builder_server <- function(id, data, data_name = "data", brush_rows = NULL) {
  shiny::moduleServer(id, function(input, output, session) {
    numeric_vars <- names(data)[vapply(data, is.numeric, logical(1))]
    distinct_numeric <- numeric_vars[vapply(numeric_vars, function(x) length(unique(stats::na.omit(data[[x]]))) > 5, logical(1))]
    categorical_vars <- names(data)[vapply(data, function(x) is.factor(x) || is.character(x) || is.logical(x) || (is.numeric(x) && length(unique(stats::na.omit(x))) <= 5), logical(1))]
    rv <- shiny::reactiveValues(
      zones = list(x = if ("flipper_length_mm" %in% numeric_vars) "flipper_length_mm" else if (length(distinct_numeric) > 1) distinct_numeric[[2]] else NULL,
        y = if ("body_mass_g" %in% numeric_vars) "body_mass_g" else if (length(distinct_numeric)) distinct_numeric[[1]] else if (length(numeric_vars)) numeric_vars[[1]] else NULL,
        z = NULL, color = if ("species" %in% categorical_vars) "species" else if (length(categorical_vars)) categorical_vars[[1]] else NULL,
        size = NULL, shape = NULL, facetX = NULL, facetY = NULL),
      selected_rows = seq_len(nrow(data)), inspect = if (length(names(data))) names(data)[[1]] else NULL,
      options_open = FALSE, summary_open = TRUE, code_open = TRUE
    )
    pick <- function(key) rv$zones[[key]]
    publish_brush <- function() if (is.function(brush_rows)) brush_rows(rv$selected_rows)
    current_title <- function() {
      title <- trimws(input$custom_title %||% "")
      if (nzchar(title)) return(title)
      if (is.null(pick("x")) || is.null(pick("y"))) return("")
      prefix <- if (identical(input$geom, "smooth")) "Trend & Smoother" else "Exploratory Analysis"
      suffix <- if (!is.null(pick("color"))) paste("by", pick("color")) else ""
      paste(prefix, paste(pick("y"), "vs", pick("x")), suffix)
    }

    output$variable_list <- shiny::renderUI({
      query <- tolower(trimws(input$filter_columns %||% ""))
      cols <- names(data)
      if (nzchar(query)) cols <- cols[grepl(query, tolower(cols), fixed = TRUE)]
      shiny::tagList(lapply(cols, function(col) {
        vals <- data[[col]]
        typ <- if (is.numeric(vals) && length(unique(stats::na.omit(vals))) > 5) "Continuous" else "Categorical"
        range_text <- if (is.numeric(vals) && any(is.finite(vals))) sprintf("%.1f – %.1f", min(vals, na.rm = TRUE), max(vals, na.rm = TRUE)) else paste(length(unique(stats::na.omit(vals))), "levels")
        shiny::tags$div(class = paste("engstat-variable", if (identical(rv$inspect, col)) "is-inspected" else ""), draggable = "true", `data-engstat-var` = col,
          onclick = sprintf("Shiny.setInputValue('%s', %s, {priority:'event'})", session$ns("inspect_variable"), jsonlite::toJSON(col, auto_unbox = TRUE)),
          shiny::tags$span(class = "engstat-grip", "⠿"),
          shiny::tags$span(class = if (typ == "Continuous") "engstat-type-glyph continuous" else "engstat-type-glyph categorical", if (typ == "Continuous") "◢" else "▥"),
          shiny::tags$span(class = "engstat-variable-label", col),
          shiny::tags$span(class = "engstat-variable-detail", range_text),
          shiny::tags$span(class = "engstat-zone-badges", paste(names(rv$zones)[vapply(rv$zones, identical, logical(1), y = col)], collapse = " · ")),
          shiny::tags$select(class = "engstat-variable-assign", title = paste("Assign", col),
            onchange = sprintf("if(this.value)Shiny.setInputValue('%s',{zone:this.value,variable:%s},{priority:'event'});this.value='';", session$ns("drop_event"), jsonlite::toJSON(col, auto_unbox = TRUE)),
            shiny::tags$option(value = "", "+"), shiny::tags$option(value = "x", "X"), shiny::tags$option(value = "y", "Y"),
            shiny::tags$option(value = "color", "C"), shiny::tags$option(value = "size", "S"), shiny::tags$option(value = "shape", "Sh"),
            shiny::tags$option(value = "facetX", "FX"), shiny::tags$option(value = "facetY", "FY"), shiny::tags$option(value = "z", "Z")
          )
        )
      }))
    })
    shiny::observeEvent(input$inspect_variable, { rv$inspect <- input$inspect_variable })
    output$variable_inspector <- shiny::renderUI({
      col <- rv$inspect
      if (is.null(col) || !col %in% names(data)) return(NULL)
      vals <- data[[col]]
      shiny::div(class = "engstat-variable-inspector",
        shiny::strong(col), shiny::span(if (is.numeric(vals)) "Continuous" else "Categorical"),
        shiny::tags$small(paste("Non-missing", sum(!is.na(vals)))),
        if (is.numeric(vals) && any(is.finite(vals))) shiny::tags$small(sprintf("Range  %.3f to %.3f", min(vals, na.rm = TRUE), max(vals, na.rm = TRUE)))
      )
    })

    for (zone in c("x", "y", "z", "color", "size", "shape", "facetX", "facetY")) local({
      current_zone <- zone
      output[[paste0("zone_value_", current_zone)]] <- shiny::renderUI({
        value <- rv$zones[[current_zone]]
        if (is.null(value)) return(shiny::tags$span(class = "engstat-zone-hint", "Drop variable here..."))
        shiny::tags$span(class = "engstat-zone-chip", value,
          shiny::tags$button(type = "button", class = "engstat-zone-clear", `aria-label` = paste("Clear", current_zone),
            onclick = sprintf("Shiny.setInputValue('%s',{zone:'%s',variable:null},{priority:'event'});", session$ns("drop_event"), current_zone), "×")
        )
      })
    })
    shiny::observeEvent(input$drop_event, {
      event <- input$drop_event
      if (!is.null(event$zone) && event$zone %in% names(rv$zones)) {
        next_zones <- rv$zones
        next_zones[event$zone] <- list(if (is.null(event$variable) || !nzchar(event$variable)) NULL else event$variable)
        rv$zones <- next_zones
      }
    }, ignoreInit = TRUE)
    shiny::observeEvent(input$reset_zones, {
      next_zones <- rv$zones
      for (zone in names(next_zones)) next_zones[zone] <- list(NULL)
      rv$zones <- next_zones
      rv$selected_rows <- seq_len(nrow(data))
      publish_brush()
    })
    shiny::observeEvent(input$swap_xy, {
      next_zones <- rv$zones
      next_zones["x"] <- list(rv$zones$y)
      next_zones["y"] <- list(rv$zones$x)
      rv$zones <- next_zones
    })
    shiny::observeEvent(input$toggle_options, { rv$options_open <- !rv$options_open })
    shiny::observeEvent(input$toggle_summary, { rv$summary_open <- !rv$summary_open })
    shiny::observeEvent(input$toggle_code, { rv$code_open <- !rv$code_open })
    shiny::observeEvent(input$ui_theme, {
      session$sendCustomMessage("engstat-theme", input$ui_theme)
    }, ignoreInit = TRUE)

    output$options_panel <- shiny::renderUI({
      if (!rv$options_open) return(NULL)
      shiny::div(class = "engstat-options-panel",
        shiny::sliderInput(session$ns("alpha"), "Alpha", min = 0.15, max = 1, value = 0.85, step = 0.05),
        shiny::sliderInput(session$ns("point_size"), "Point Size", min = 4, max = 16, value = 8, step = 1),
        shiny::selectInput(session$ns("plot_theme"), "ggplot2 Theme", choices = c("Minimal" = "theme_minimal", "Black and White" = "theme_bw", "Classic" = "theme_classic", "Light" = "theme_light", "Dark" = "theme_dark", "NIST Engineering" = "theme_nist"), selected = "theme_minimal"),
        shiny::selectInput(session$ns("palette"), "Palette", choices = c("Okabe-Ito" = "Okabe-Ito", "Tableau 10" = "Tableau10", "Brewer Set1" = "Set1", "Brewer Dark2" = "Dark2", "Viridis" = "Viridis"), selected = "Okabe-Ito"),
        shiny::selectInput(session$ns("smooth_method"), "Smoother", choices = c("Linear (lm)" = "lm", "LOESS" = "loess"), selected = "lm"),
        shiny::selectInput(session$ns("conf_level"), "Confidence", choices = c("90%" = 0.90, "95%" = 0.95, "99%" = 0.99), selected = 0.95),
        shiny::checkboxInput(session$ns("show_ci"), "Show confidence band", TRUE),
        shiny::checkboxInput(session$ns("log_x"), "Log X", FALSE),
        shiny::checkboxInput(session$ns("log_y"), "Log Y", FALSE)
      )
    })

    selected_data <- shiny::reactive({
      idx <- rv$selected_rows
      idx <- idx[!is.na(idx) & idx >= 1 & idx <= nrow(data)]
      if (length(idx)) data[idx, , drop = FALSE] else data
    })
    output$eda_plot <- plotly::renderPlotly({
      plot_data <- data
      plot_data$.engstat_row <- seq_len(nrow(data))
      plot_theme <- input$plot_theme %||% "theme_minimal"
      if (identical(input$ui_theme, "nist") || identical(input$ui_theme, "win95")) plot_theme <- "theme_nist"
      p <- build_eda_plot(plot_data, x = pick("x"), y = pick("y"), z = pick("z"), color = pick("color"), size = pick("size"), shape = pick("shape"), facet_x = pick("facetX"), facet_y = pick("facetY"), geom = input$geom %||% "auto", alpha = input$alpha %||% 0.85, point_size = (input$point_size %||% 8) / 3, smooth_method = input$smooth_method %||% "lm", show_ci = input$show_ci %||% TRUE, theme_name = plot_theme, log_x = input$log_x %||% FALSE, log_y = input$log_y %||% FALSE, overlay_points = input$overlay_points %||% TRUE, plot_title = current_title(), palette = input$palette %||% "Okabe-Ito", conf_level = as.numeric(input$conf_level %||% 0.95))
      if (inherits(p, "plotly")) return(p)
      plotly::ggplotly(p, source = "engstat_plot", tooltip = c("x", "y", "colour")) |>
        plotly::layout(dragmode = "lasso", autosize = TRUE) |>
        plotly::config(displaylogo = FALSE, responsive = TRUE, modeBarButtonsToRemove = c("sendDataToCloud", "autoScale2d"))
    })
    shiny::observeEvent(plotly::event_data("plotly_selected", source = "engstat_plot"), {
      sel <- plotly::event_data("plotly_selected", source = "engstat_plot")
      if (is.null(sel) || !nrow(sel)) rv$selected_rows <- seq_len(nrow(data))
      else if ("key" %in% names(sel)) rv$selected_rows <- unique(as.integer(sel$key))
      else if ("pointNumber" %in% names(sel)) rv$selected_rows <- unique(as.integer(sel$pointNumber) + 1L)
      publish_brush()
    }, ignoreInit = TRUE)
    shiny::observeEvent(plotly::event_data("plotly_deselect", source = "engstat_plot"), { rv$selected_rows <- seq_len(nrow(data)); publish_brush() }, ignoreInit = TRUE)

    output$plot_meta <- shiny::renderUI({
      n_traces <- if (!is.null(pick("color"))) length(unique(stats::na.omit(data[[pick("color")]]))) else 1L
      shiny::span(sprintf("%s rows · %s traces · %s", length(rv$selected_rows), n_traces, input$geom %||% "auto"))
    })
    output$summary_panel <- shiny::renderUI({
      if (!rv$summary_open) return(NULL)
      shiny::div(class = "engstat-summary-panel",
        shiny::div(class = "engstat-summary-heading", shiny::strong(paste("Summary Statistics:", pick("y") %||% "Select a numeric Y variable")),
          shiny::span(if (!is.null(pick("color"))) paste("· by", pick("color")) else "· Overall"),
          shiny::downloadButton(session$ns("download_summary"), "Download CSV", class = "btn btn-light btn-sm")),
        DT::DTOutput(session$ns("summary_tbl"))
      )
    })
    output$summary_tbl <- DT::renderDT({
      shiny::req(pick("y"), pick("y") %in% names(data), is.numeric(data[[pick("y")]]))
      group_var <- pick("color") %||% if (!is.null(pick("x")) && !is.numeric(data[[pick("x")]])) pick("x") else NULL
      df <- compute_summary_stats(selected_data(), var = pick("y"), group_vars = group_var, conf_level = as.numeric(input$conf_level %||% 0.95))
      DT::datatable(df, rownames = FALSE, options = list(dom = "t", pageLength = 20, scrollX = TRUE), class = "compact stripe") |>
        DT::formatRound(columns = setdiff(names(df), c("Group", "N", "Missing")), digits = 3)
    })
    output$download_summary <- shiny::downloadHandler(
      filename = function() paste0("engstat-summary-", Sys.Date(), ".csv"),
      content = function(file) utils::write.csv(shiny::isolate({
        group_var <- pick("color")
        compute_summary_stats(selected_data(), var = pick("y"), group_vars = group_var, conf_level = as.numeric(input$conf_level %||% 0.95))
      }), file, row.names = FALSE)
    )

    output$code_panel <- shiny::renderUI({
      if (!rv$code_open) return(NULL)
      shiny::div(class = "engstat-code-panel",
        shiny::div(class = "engstat-code-header", shiny::div(shiny::strong("Live ggplot2 + plotly Script"), shiny::tags$small("Updates as you drag variables")),
          shiny::tagList(shiny::actionButton(session$ns("copy_code"), "Copy", class = "btn btn-light btn-sm"), shiny::downloadButton(session$ns("download_code"), "Download R", class = "btn btn-light btn-sm"))),
        shiny::checkboxInput(session$ns("wrap_plotly"), "Wrap with plotly::ggplotly()", TRUE),
        shiny::verbatimTextOutput(session$ns("r_code"))
      )
    })
    live_code <- shiny::reactive({
      plot_theme <- input$plot_theme %||% "theme_minimal"
      if (identical(input$ui_theme, "nist") || identical(input$ui_theme, "win95")) plot_theme <- "theme_nist"
      generate_r_code(data_name = data_name, x = pick("x"), y = pick("y"), z = pick("z"), color = pick("color"), size = pick("size"), shape = pick("shape"), facet_x = pick("facetX"), facet_y = pick("facetY"), geom = resolve_geom(data, pick("x"), pick("y"), input$geom %||% "auto"), as_plotly = input$wrap_plotly %||% TRUE, alpha = input$alpha %||% 0.85, smooth_method = input$smooth_method %||% "lm", show_ci = input$show_ci %||% TRUE, conf_level = as.numeric(input$conf_level %||% 0.95), theme_name = plot_theme, plot_title = current_title(), point_size = (input$point_size %||% 8) / 3, log_x = input$log_x %||% FALSE, log_y = input$log_y %||% FALSE, palette = input$palette %||% "Okabe-Ito")
    })
    output$r_code <- shiny::renderText(live_code())
    shiny::observeEvent(input$copy_code, session$sendCustomMessage("engstat-copy", live_code()))
    output$download_code <- shiny::downloadHandler(filename = function() "engstat-plot.R", content = function(file) writeLines(shiny::isolate({
      plot_theme <- input$plot_theme %||% "theme_minimal"
      if (identical(input$ui_theme, "nist") || identical(input$ui_theme, "win95")) plot_theme <- "theme_nist"
      generate_r_code(data_name = data_name, x = pick("x"), y = pick("y"), z = pick("z"), color = pick("color"), size = pick("size"), shape = pick("shape"), facet_x = pick("facetX"), facet_y = pick("facetY"), geom = resolve_geom(data, pick("x"), pick("y"), input$geom %||% "auto"), as_plotly = input$wrap_plotly %||% TRUE, alpha = input$alpha %||% 0.85, smooth_method = input$smooth_method %||% "lm", show_ci = input$show_ci %||% TRUE, conf_level = as.numeric(input$conf_level %||% 0.95), theme_name = plot_theme, plot_title = current_title(), point_size = (input$point_size %||% 8) / 3, log_x = input$log_x %||% FALSE, log_y = input$log_y %||% FALSE, palette = input$palette %||% "Okabe-Ito")
    }), file))
  })
}
