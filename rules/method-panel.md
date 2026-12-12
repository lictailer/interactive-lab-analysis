# Method panel

The user has the right to know how the numbers on the screen were made. Every page has a section
"Method: what was done to these numbers (live)", built with `core/method.js`, that updates with every change.

It lists, for the dataset and settings on screen:

- **Page**: template name and version, build id and time, build script path, XZtoolbox_v2 version used at build,
  where the start-up settings came from (embedded / autosave / defaults, with time).
- **Source**: file name, size, sha256, scan name, last "Scan finished" log line, whether the dataset was built
  or uploaded in the page, extra levels used (e.g. which HWP value).
- **Numbers read**: every getter used, its conversion factor and unit, whether that factor is recorded in the
  file or assumed (and by whom: build config or upload box), the gate axis and values fixed during the sweep,
  complete / missing / partial frames, storage precision.
- **Each processing step** in order, with every parameter: alignment (method, frame, grid, passes, smoothing,
  shift range, who computed it: build or page), averaging window, background removal, normalization.
- **Model**: the formula with the terms in use, angles used and left out (and why), solver, error formula,
  definitions of rms and R², mapping to toolbox names.
- **Display choices that affect reading**: colour ranges (auto percentile or by hand).

Rules:
- The same text is written at the top of every CSV (lines starting with `#`) and into the view bundle, so an
  exported number always carries its method.
- No step is done silently. If the page recomputes something (e.g. a shift profile from another frame), the
  log and the Method panel say so.
- An audit section next to it lists caveats: assumptions, missing data, unreliable channels, and the reminder
  that a fit is not a mechanism.
