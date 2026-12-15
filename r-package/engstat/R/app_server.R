app_server <- function(input, output, session, data, data_name = "data") {
  mod_graph_builder_server("builder", data = data, data_name = data_name)
  mod_summary_stats_server("summary", data = data)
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
  output$data_table <- DT::renderDT(data, options = list(pageLength = 25, scrollX = TRUE), selection = "multiple")
}

