# linecut_explorer: how to use and adapt

Explore one or more ZMeter line scans: photocurrent (PC) and reflection (R) along a galvo line × polarization
angle × one gate axis, with the reflection-based alignment and a harmonic fit at a cursor.

## Does the data match? (workflow a)

The scan must have (checked by `analysis.js` → `LV.linecut.extract`, the same check for build and upload):

| level | setters | getters used |
|---|---|---|
| 0 | `compensated_target_nidaq_AO0`, `compensated_target_nidaq_AO1` (line, V) | `sr860_0_Y` (PC), `sr860_1_R` (R); optional `sr860_0_X`, `sr860_0_Theta`, `four9_temperature` |
| 1 | `k10cr1_1_angle` (QWP, deg) | |
| 2 (optional) | `k10cr1_0_angle` (HWP): one dataset per HWP value | |
| last | exactly one gate setter (n, E, Vtg, Vbg or another channel, shown by name) | |

If it matches, nothing is coded: write a config and build.

```
C:\Users\Taylo\anaconda3\envs\analysisenv\python.exe D:\Github_repo\lab-viz-templates\tools\linecut_explorer\build.py <campaign>\outputs\deck\NN_linecut_config.json
```

Config keys: see the docstring of `build.py` and `examples/config_example.json` (paths relative to the config
file's folder). Required per dataset: `raw`, `pc_nA_per_V` (not recorded in the file: ask or take it from
`measurements/photocurrent.md`). Optional: `label`, `hwp` (4-level scans; default all HWP values),
`shift_frame_index` (gate frame for the shift profile; default weakest fringes), `contacts`, `caveat`.
`geometry` (photo + microscope transform + contact settings) is optional; without it section 1 shows the line in µm only.
`defaults` overrides the page's start settings (e.g. `{"hw": 3, "view": "raw"}`).

Then run the checks in `validate.md` on one of the scans and copy the numbers into the run report.

## What the page does
- Sections: 1 line on the device · 2 maps (PC, R) at the selected gate · 3 map with fitted components removed and
  R² vs position · 4 cuts at the cursor (PC and R vs angle, all gate values) · 5 fit at the cursor with residuals and
  table · 6 fit parameters vs gate · 7 alignment (shift vs angle, fringe RMS per frame) · 8 Method (live) · 9 audit.
- Sidebar: dataset, Add dataset (upload), cursor (gate, point, window), signal (PC Y/X, raw/aligned, shift frame),
  colour ranges, fit terms, removal terms, trend terms, settings (save page, export/import settings, export view, reset).
- Alignment: `core/align.js` (port of `pipeline.py` / campaign `linecut_qwp.py`). The build computes the default
  shift in Python; choosing another frame recomputes it in the page (logged, shown in Method).

## Adapting (workflow b, a new variant)
- Other channel names (e.g. another lock-in): change `SPEC` in `analysis.js` and the matching names in
  `pipeline.py`; rerun all checks. Do not add silent fallbacks between channels.
- Another unit conversion: it is a number in the config / upload box, never hard-coded.
- Another model: add terms to `LV.fit.TERMS` (core) with toolbox names, add them to the Python reference test.
- New sections: follow `rules/style.md`; every new number needs a CSV export and a Method entry.
- Planned for phase 2 (hooks: `S.mode` is reserved): Compare mode (overlay fits of several datasets/cursors,
  from TXT12 run 37) and Config sweep (fit window sweep across positions, from runs 39/53).

## Known limits
- Geometry is placed at build time; an uploaded scan is drawn with the build's photo placement (not re-registered).
- Values are stored at 6 significant digits; the alignment runs on full precision before rounding.
- Only the first gate-like level is a gate axis; scans with two gate axes (maps) are refused.
