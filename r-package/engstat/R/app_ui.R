app_ui <- function(data, data_name = "data", title = "engstat: Interactive Graph Builder") {
  num_vars <- names(data)[vapply(data, is.numeric, logical(1))]
  cat_vars <- names(data)[!vapply(data, is.numeric, logical(1))]
  bslib::page_navbar(
    title = title,
    theme = bslib::bs_theme(version = 5, preset = "shiny", primary = "#1D4ED8"),
    header = shiny::tagList(),
    bslib::nav_panel(
      "Plots",
      mod_graph_builder_ui("builder", data = data, data_name = data_name)
    ),
    bslib::nav_panel("SPC", bslib::navset_tab(bslib::nav_panel("Control Charts", mod_control_charts_ui("spc", vars = names(data))),
      bslib::nav_panel("Dist. Capability", mod_dist_capability_ui("dist", vars = num_vars)),
      bslib::nav_panel("MSA / Gage R&R", mod_gage_rr_ui("msa", vars = names(data))))),
    bslib::nav_panel("DOE & Modeling", bslib::navset_tab(bslib::nav_panel("DOE & RSM", mod_doe_rsm_ui("doe", num_vars = num_vars)),
      bslib::nav_panel("ANOVA & Linear Regression", mod_anova_model_ui("model", vars = names(data), num_vars = num_vars)),
      bslib::nav_panel("Multi-Vari & VCA", mod_variance_comp_ui("mv", vars = names(data), num_vars = num_vars)))),
    bslib::nav_panel("Reliability", mod_reliability_ui("rel", vars = names(data), num_vars = num_vars)),
    bslib::nav_panel("Simulation", bslib::navset_tab(bslib::nav_panel("MC Simulation", mod_mc_simulation_ui("mc", vars = names(data))),
      bslib::nav_panel("Bootstrap & Permutation Resampling", mod_resampling_ui("resampling", vars = num_vars)))),
    bslib::nav_panel("Multivariate / Clustering", mod_clustering_ui("cluster", vars = num_vars)),
    bslib::nav_panel("Data Table",
      bslib::card(
        bslib::card_header(shiny::div(shiny::strong("Brushed Data Table"), shiny::span("Selected rows from the Plots tab"))),
        shiny::textOutput("brush_count"),
        DT::DTOutput("data_table")
      )
    )
  )
}
