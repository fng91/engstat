#' K-means and hierarchical clustering diagnostics
#' @param data Data frame.
#' @param vars Numeric columns used to form clusters.
#' @param centers Number of k-means clusters.
#' @param method Hierarchical linkage method.
#' @param metric Distance metric passed to `stats::dist()`.
#' @param seed Random seed for reproducible k-means starts.
#' @return A list with scaled data, k-means fit, silhouette summary, and hclust fit.
#' @export
cluster_engineering_data <- function(data, vars, centers = 3L, method = "ward.D2", metric = "euclidean", seed = 42L) {
  if (!all(vars %in% names(data))) stop("Unknown clustering columns.")
  x <- stats::na.omit(data[vars]); if (length(vars) < 2L || nrow(x) <= centers) stop("Need at least two numeric columns and more rows than centers.")
  x <- scale(x); set.seed(seed)
  km <- stats::kmeans(x, centers = centers, nstart = 25)
  d <- stats::dist(x, method = metric)
  hc <- stats::hclust(d, method = method)
  sil <- if (requireNamespace("cluster", quietly = TRUE)) mean(cluster::silhouette(km$cluster, d)[, "sil_width"]) else NA_real_
  k_values <- seq.int(2L, min(10L, nrow(x) - 1L))
  elbow <- data.frame(k = k_values, withinss = vapply(k_values, function(k) stats::kmeans(x, centers = k, nstart = 10)$tot.withinss, numeric(1)))
  list(data = x, kmeans = km, silhouette = sil, hclust = hc,
       pca = stats::prcomp(x, center = FALSE, scale. = FALSE), elbow = elbow)
}

mod_clustering_ui <- function(id, vars) {
  ns <- shiny::NS(id)
  shiny::tagList(shiny::selectizeInput(ns("vars"), "Numeric variables", vars, selected = head(vars, 3), multiple = TRUE),
    shiny::sliderInput(ns("k"), "Clusters (k)", min = 2, max = 10, value = 3),
    shiny::selectInput(ns("method"), "Linkage", c("ward.D2", "complete", "average", "single")),
    shiny::selectInput(ns("metric"), "Distance metric", c("euclidean", "manhattan", "maximum", "canberra")),
    shiny::verbatimTextOutput(ns("summary")), shiny::plotOutput(ns("elbow")), shiny::plotOutput(ns("clusters")), shiny::plotOutput(ns("dendrogram")))
}
mod_clustering_server <- function(id, data) {
  shiny::moduleServer(id, function(input, output, session) {
    fit <- shiny::reactive(cluster_engineering_data(data, input$vars, input$k, input$method, input$metric))
    output$summary <- shiny::renderPrint({ print(fit()$kmeans); cat("Mean silhouette:", fit()$silhouette, "\n") })
    output$elbow <- shiny::renderPlot({ graphics::plot(fit()$elbow$k, fit()$elbow$withinss, type = "b", xlab = "k", ylab = "Within-cluster sum of squares", main = "Elbow diagnostic") })
    output$clusters <- shiny::renderPlot({ z <- fit(); graphics::plot(z$pca$x[, 1], z$pca$x[, 2], col = z$kmeans$cluster, pch = 19, xlab = "PC1", ylab = "PC2", main = "PCA cluster projection") })
    output$dendrogram <- shiny::renderPlot({ graphics::plot(fit()$hclust, main = "Hierarchical clustering dendrogram") })
  })
}

