app_server <- function(input, output, session, data, data_name = "data") {
  brush_rows <- shiny::reactiveVal(seq_len(nrow(data)))
  mod_graph_builder_server("builder", data = data, data_name = data_name, brush_rows = brush_rows)

  mod_anova_model_server("model", data = data)
  mod_resampling_server("resampling", data = data)
  mod_clustering_server("cluster", data = data)
  mod_control_charts_server("spc", data = data)
  mod_dist_capability_server("dist", data = data)
  mod_gage_rr_server("msa", data = data)
  mod_doe_rsm_server("doe", data = data)
  mod_reliability_server("rel", data = data)
  mod_variance_comp_server("mv", data = data)
  mod_mc_simulation_server("mc", data = data)
  output$brush_count <- shiny::renderText(sprintf("%d of %d rows selected", length(brush_rows()), nrow(data)))
  output$data_table <- DT::renderDT({
    idx <- brush_rows()
    idx <- idx[!is.na(idx) & idx >= 1 & idx <= nrow(data)]
    if (!length(idx)) idx <- seq_len(nrow(data))
    DT::datatable(data[idx, , drop = FALSE], rownames = FALSE, options = list(pageLength = 25, scrollX = TRUE), selection = "none")
  })
}
