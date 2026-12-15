test_that("ANOVA, resampling and clustering engines return reproducible results", {
  fit <- build_anova_model(iris, "Sepal.Length", "Species", "anova")
  expect_s3_class(fit$model, "aov")
  expect_true(is.list(fit$posthoc))
  boot <- bootstrap_ci(mtcars$mpg, mean, R = 250, seed = 10)
  expect_true(all(c("percentile", "bca", "draws") %in% names(boot)))
  perm <- permutation_test(mtcars$mpg[1:16], mtcars$mpg[17:32], R = 250, seed = 10)
  expect_true(perm$p.value >= 0 && perm$p.value <= 1)
  cl <- cluster_engineering_data(iris, c("Sepal.Length", "Petal.Length"), centers = 3, seed = 10)
  expect_s3_class(cl$hclust, "hclust")
  expect_equal(length(cl$kmeans$cluster), nrow(iris))
})

test_that("RStudio data frame picker lists only data frames from the chosen environment", {
  env <- new.env(parent = globalenv())
  env$measurements <- data.frame(value = 1:4)
  env$not_a_frame <- 1:4
  list_frames <- getFromNamespace("list_data_frame_names", "engstat")
  expect_equal(list_frames(env), "measurements")
})

