# Validation

A page is only used for analysis after its numbers have been checked against an independent reference on real data.

## What must be checked before use

1. **Reading**: the page's (or build's) extraction of the raw file equals the Python reader
   (`XZtoolbox_v2.zmeter.load` + the template's `pipeline.py`) value for value.
2. **Every calculation done in the page** (fits, alignment, derived quantities) has a Python reference,
   preferably an XZtoolbox_v2 function (e.g. `xz.harmonics.fit`), otherwise numpy/scipy written in the test,
   and the two agree on real data. Typical tolerance: rounding level (≤ 1e-9 relative, or coefficient
   differences ≤ 1e-6 of their standard error). Larger differences are explained, not hidden.
3. **Earlier campaign results**, when they exist, are reproduced (e.g. a saved shift CSV or aligned .nc).
4. **Upload path**: a second scan of the same layout goes through "Add dataset" and gives the same numbers as
   the Python reference; a file of another layout is refused.
5. **Settings round trip**: "Save page with current settings" gives a page that opens with the same settings
   and the same numbers; settings JSON export → import gives the same settings.

Record the numbers (largest differences, files used, toolbox version) in the template's `validate.md`
and in the run report. Say what was not tested (e.g. browsers other than Chrome/Edge, the Save-As dialog).

## In the page

- Fit quality is always visible next to a fit: R², rms, number of points and terms, residual plot, ±1 s.e.
  for every coefficient, and the error formula.
- Fits that cannot be made (too few points, singular design) are reported as such, never drawn as zero.
- Derived quantities without propagated errors are labelled ("no error bar: derived").

## Wording

A fitted term describes the curve; it is not a mechanism. Write "consistent with", not "shows", unless the
user has accepted the conclusion. Put this in the audit section of every page.

## When a reference is missing

Adding an XZtoolbox_v2 function or module needs the user's OK (CLAUDE.md). Until then, write the reference
in the test file itself, say so in `validate.md`, and keep it as simple as possible.
