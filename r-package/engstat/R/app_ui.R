app_ui <- function(data, data_name = "data", title = "engstat: Interactive Graph Builder") {
  num_vars <- names(data)[vapply(data, is.numeric, logical(1))]
  cat_vars <- names(data)[!vapply(data, is.numeric, logical(1))]
  bslib::page_navbar(
    title = title,
    theme = bslib::bs_theme(version = 5, preset = "shiny", primary = "#1D4ED8"),
    header = shiny::tagList(
      shiny::div(class = "engstat-theme-picker", shiny::selectInput("engstat_theme", NULL, choices = c("Light" = "light", "NIST" = "nist", "Win95" = "win95"), selected = "light", width = "150px")),
      shiny::tags$style(shiny::HTML(".engstat-theme-picker{display:flex;justify-content:flex-end;width:100%;padding:.35rem .75rem;min-width:150px;flex:0 0 auto}.engstat-theme-picker .form-group{margin:0}.engstat-theme-picker .form-select{padding:.35rem 2rem .35rem .6rem}.engstat-graph-builder{width:100%;min-width:0}.engstat-graph-builder .rank-list-container{min-height:58px!important;padding:5px!important;border:1px dashed #cbd5e1!important;border-radius:6px;background:#f8fafc}.engstat-graph-builder .rank-list-item{padding:5px 9px!important;margin:2px!important}.engstat-graph-builder .card{margin:12px 0}.engstat-plot-card{padding:8px}.engstat-graph-builder .accordion{margin-top:12px}html.theme-nist body{font-family:Tahoma,MS Sans Serif,Segoe UI,sans-serif;background:#efece6;color:#111}html.theme-nist code,html.theme-nist pre{font-family:Courier New,Lucida Console,monospace}html.theme-nist *{box-shadow:none!important;text-shadow:none!important;border-radius:0!important;border-width:1px!important}html.theme-win95 body{font-family:Tahoma,MS Sans Serif,sans-serif;background:#c0c0c0;color:#000}html.theme-win95 .navbar{background:#000080;color:#fff}html.theme-win95 .btn,html.theme-win95 .nav-link{border:2px outset #fff;border-radius:0}")),
      shiny::tags$script(shiny::HTML("document.addEventListener('change',function(e){if(e.target&&e.target.id==='engstat_theme'){document.documentElement.classList.remove('theme-nist','theme-win95');if(e.target.value!=='light')document.documentElement.classList.add('theme-'+e.target.value)}});"))
    ),
    bslib::nav_panel(
      "Plots",
      bslib::navset_tab(
        bslib::nav_panel("2D / 3D / Contour & CI Plots", mod_graph_builder_ui("builder", data = data)),
        bslib::nav_panel("Summary Stats", mod_summary_stats_ui("summary", num_vars = num_vars, cat_vars = cat_vars))
      )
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
    bslib::nav_panel("Data Table", DT::DTOutput("data_table"))
  )
}
