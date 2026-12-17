---
name: interactive-lab-analysis
description: Build, reuse or extend offline interactive HTML analysis tools for lab data (photocurrent, SHG, transport scans): copy a tested template and insert new scans, build a new tool from the shared core with traceable data selection, live fits, method panel and exports, or promote a finished tool to the template list. Not for decorative presentations or generic websites.
---

# Interactive lab analysis

Templates and shared code for single-file, offline HTML tools that show measured data, run a
defined analysis in the page and say exactly what they did. Repository:
`D:\Github_repo\lab-viz-templates` (git; GitHub `lictailer/interactive-lab-analysis`).
Python: `C:\Users\Taylo\anaconda3\envs\analysisenv\python.exe`.

Related skill: `analyze-campaign` (brief, report, ANALYSIS_LOG summary for every run that builds or
changes a tool). General habits for any interactive analysis tool (data audit, controls, fitting,
delivery, verification), carried over from the earlier version of this skill: `rules/general.md`.

## Templates

| Template | Data shape | Status | Folder |
|---|---|---|---|
| linecut_explorer | ZMeter scan: line positions (AO0/AO1) × polarization angle × one gate axis (n, E, Vtg, Vbg; optional HWP level) | tested on TXT12 0165, 0158, 0101 | `tools/linecut_explorer/` |

Planned (not built yet; do not claim them): map_viewer (2D map × angle × gate, from TXT12 633 nm run 04),
dualgate_map (Vtg–Vbg and n–E maps, from TXT12 run 29), device_geometry (photo registration, contacts,
linecut planner, wiring planner, from TXT12 runs 21/65 and 40). Their source pages are listed in
`templates/SOURCES.md`. The TXT24 SHG explorer and the NLH explorer are deliberately not templates.

## Pick the workflow

**(a) The data matches a template** (same layout, same channels): no new code.
1. Read the template's `adapt.md` and check the scan against its layout list (levels, setters, getters, units).
2. Write a build config JSON in the campaign (e.g. `outputs\deck\NN_<tool>_config.json`) and run
   `build.py CONFIG.json`. The output is a NEW html file in the campaign's `outputs\`.
3. Run the template's checks on one scan (`validate.md`) and copy the numbers into the run report.
4. Tell the user that later scans of the same kind can be added with the page's "Add dataset" button.

**(b) A new tool** (new data shape or analysis):
1. Start from the closest template; reuse `core/` (ZMeter reader, fits, alignment, settings, export, Method panel).
2. Every calculation done in the page gets a Python reference (XZtoolbox_v2 where it exists) and a check
   on real data before the page is used (`rules/validation.md`).
3. Follow every fixed rule below. Show the user the page and the check numbers; say what is not tested.
4. Write it in the campaign first. It becomes a template only through (c).

**(c) Promote a tool to the template list** (only when the user says the tool works well):
1. Move the code into `tools/<name>/` with `template.html`, `app.js`, `analysis.js` (if it reads raw
   files in the page), `build.py`, `adapt.md`, `validate.md`, `tests/`.
2. Remove campaign paths; keep the campaign as the documented test case.
3. Run the tests, record numbers in `validate.md`, add a row to the table above, commit.

## Fixed rules (every tool, every time)

- Data integrity, `rules/data-integrity.md`: raw files are only read (also in the page); nothing filled,
  interpolated or smoothed over to look complete; missing and partial frames are listed.
- Validation, `rules/validation.md`: in-page numbers agree with a Python reference on real data, with the
  agreement recorded; fit quality (R², residuals, s.e.) is always visible; wording "consistent with".
- Method panel, `rules/method-panel.md`: a live panel says what was done to the numbers on screen
  (files + checksum, channels, conversions, alignment, window, model, error formula), and every export carries it.
- Settings and export, `rules/settings-and-export.md`: one settings object; "Save page with current
  settings"; settings JSON export/import; "Export this view"; per-plot CSV and PNG.
- Upload, `rules/upload.md`: every template has "Add dataset" for files of the same layout; mismatches are
  refused with a clear message.
- General habits, `rules/general.md`: audit the data before building controls, keep acquisition topology,
  meaningful controls, live fits validated against the established analysis, offline delivery, verify every path.
- Style, `rules/style.md`: left sidebar with every setting, data on the right, numbered sections,
  dataset banner, caveat box. Use `core/layout.css`.

## Free choices (explore; propose alternatives)

- Which sections and plots a tool has, extra modes, extra exports, interactions (click to set cursor,
  pins, linked cursors), layout inside the style.
- New fit models or analysis options, provided each gets a reference check before it is used.
- Defaults (window size, terms on/off), as long as the defaults are visible and saved with the settings.

Ask the user only when a choice changes the analysis result (a model, a conversion factor, an alignment
method, which data counts as valid). For everything else pick a sensible option, state it, move on.

## Campaign folder rules still apply

Work in the campaign folder the user names; raw data read-only; new files only (no overwriting an
existing page: build.py refuses unless the config says `"overwrite": true` for a page of this run);
log the run with `analyze-campaign`. Nothing leaves the machine unless the user asks.

## Files

- `core/` — shared JS (`zmeter.js`, `fit.js`, `align.js`, `state.js`, `export.js`, `method.js`),
  `layout.css`, `vendor/` (Plotly 2.35.2, MIT). API notes: `core/README.md`. Tests: `core/tests/`.
- `rules/` — the fixed rules above, one file each.
- `references/model-examples.md` — optional model examples (QWP with background, HWP, relaxation).
- `measurements/` — conventions per measurement type: `photocurrent.md` (filled), `shg.md`,
  `transport.md` (stubs: fill when a template for them exists).
- `tools/<template>/` — one folder per template.
- `templates/SOURCES.md` — the campaign pages each template came from.
