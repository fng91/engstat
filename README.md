# engstat

`engstat` contains the interactive engineering statistics workbench and its
generated R package. The workbench can be run locally with Node.js; its R
package can be installed directly from this GitHub repository.

## Install the R package from GitHub

In RStudio, run:

```r
install.packages("remotes")
remotes::install_github(
  "fng91/engstat",
  subdir = "r-package/engstat",
  dependencies = TRUE
)
```

After installation, use **Addins > Launch engstat Workbench** to choose a data
frame from the current R environment. You can also launch the data-frame picker
from the R console:

```r
engstat::launch_eda_addin()
```

To launch the workbench with a specific data frame directly:

```r
engstat::launch_eda(mtcars)
```

## Regenerate the checked-in R package

The committed package under `r-package/engstat` is generated from the same
templates used by the R Package Builder UI. After changing those templates,
run:

```sh
npm run generate:r-package
```

