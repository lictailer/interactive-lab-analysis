# Data integrity

The data stay exactly as measured. A tool may show, select, convert and analyse them; it may not change them.

- Raw files (ZMeter `NNNN_*.json`, `autosave.json`, Andor `.sif`/`.asc`, `.dat`) are opened read-only by
  build scripts. In the page, an uploaded file is read into memory only; the page never writes it back.
- Every output (page, CSV, JSON, figure) is a new file. A build never overwrites an existing page unless the
  config says so for a page that belongs to the current run.
- Nothing is filled in, interpolated across gaps, extrapolated or smoothed to make data look complete.
  Missing points stay empty (NaN / null), and the page lists them: gate values not measured, partial frames
  left out, points dropped from a fit and why.
- Only complete frames go into an analysis that needs complete frames; partial ones are listed, not repaired.
- Unit conversions that are not recorded in the file (e.g. the PC sense resistor) are entered explicitly
  (build config or upload box), shown in the Method panel and listed as an assumption in the audit section.
- Stored values in a page are rounded to 6 significant digits (relative change ≤ 5e-7); say so in the Method
  panel. Analysis steps that the reference runs on full precision (alignment) run on full precision in the
  page too, before rounding.
- Alignment and other resampling are labelled as such: "aligned" data are a shifted copy of the raw data
  with NaN where the shift leaves the measured range; the raw data stay available with one switch.
- Synthetic data are allowed only in unit tests of the maths, labelled synthetic in the code, and never saved
  next to real outputs or shown in a page as data.
- Do not copy raw data into the repository. Test outputs go to `_test_out/` (git-ignored).
