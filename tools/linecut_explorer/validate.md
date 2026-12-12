# linecut_explorer: validation

Run these after any change to `core/`, `analysis.js`, `app.js` or `pipeline.py`, and once per new campaign use
(on one scan of that campaign). Outputs go to `_test_out/` (git-ignored). Raw files are only read.

## Commands

```
set PY=C:\Users\Taylo\anaconda3\envs\analysisenv\python.exe
node core\tests\synthetic_fit.js
%PY% tools\linecut_explorer\tests\py_reference.py RAW.json PC_NA_PER_V _test_out\ref.json [--hwp 45] [--campaign-shift-csv CSV] [--campaign-nc NC]
node tools\linecut_explorer\tests\js_check.js RAW.json PC_NA_PER_V _test_out\ref.json [HWP]
node tools\linecut_explorer\tests\refusal_check.js OTHER_LAYOUT.json [...]
%PY% tools\linecut_explorer\build.py CONFIG.json
```
Browser checks (page served from `_test_out` over http://127.0.0.1, any static server; Chrome/Edge):
load without console errors; compare `LVAPP.ctx().f` with the Python fit; `LVAPP.upload([File])` for a second
scan and a wrong file; `LVAPP.savePageHtml()` → open the copy → settings, datasets and fit identical.

## Results: 2026-12-12, template 0.1.0, XZtoolbox_v2 0.1.0 (git 1db9fad), node 24.13.1, Chromium (Claude browser pane)

Data: TXT12 CO2 campaign raw files (read only): 0165 (n dep, 41 × 46 × 41, 1e5 nA/V), 0158 (same layout),
0101 HWP 45° (4-level scan). Campaign references: run 61 (`61_0165_n+1.0000_shifts.csv`, `61_0165_aligned_all_n.nc`,
run-61 fit), run 55 (`55_0158_n+0.4500_shifts.csv`, `55_0158_aligned_all_n.nc`).

| check | 0165 | 0158 | 0101 HWP 45 |
|---|---|---|---|
| gate values, φ, PC Y, PC X, R cubes (JS reader vs xz.zmeter + pipeline.load) | identical (max diff 0) | identical | identical |
| fringe RMS per frame | ≤ 1.3e-15 rel | ≤ 1.8e-15 | ≤ 1.1e-15 |
| automatic shift frame | n = +1.0000 (index 40) both | n = +0.4500 (29) both | index 1 both |
| shift per angle, least squares / applied (points) | ≤ 2.2e-16 / 8.9e-16 | ≤ 2.2e-16 / 1.1e-15 | 0 / 4.4e-16 |
| aligned PC Y cube | ≤ 1.8e-15 nA | ≤ 1.8e-15 | ≤ 4.4e-15 |
| applied shift vs campaign shift CSV | ≤ 8.9e-16 (run 61) | ≤ 1.1e-15 (run 55) | — |
| aligned PC Y vs campaign .nc | ≤ 2.9e-12 rel (run 61) | ≤ 4.7e-11 rel (run 55) | — |
| 40 fits (raw + aligned; 5 cursor cases; toolbox orders (0,2,4), (0,1,2,4), (0,2); numpy D+C1+L1+L2) | max \|Δcoef\|/s.e. 4.4e-14; s.e., R², rms ≤ 2e-15 rel | 3.0e-14 | 1.2e-13 |

In the built page (data stored at 6 significant digits):
- 0165 raw, n = +1.000, points 23–27, D + C1 + C2 + L1 + L2, 360° left out (= run 61 fit, xz orders (0, 2, 4)):
  D = −0.4426836 ± 0.0195484, C1 = −0.0718047 ± 0.0276456, C2 = +0.0507984 ± 0.0276456 nA (N = 45).
  Run 61 report: D = −0.442684 ± 0.0195, C1 = −0.0718047 ± 0.0276, C2 = +0.0507983 ± 0.0276.
- 0158 uploaded in the page, aligned, n = +1.000, points 23–27, same model, vs Python on full-precision data:
  D −0.69462056 vs −0.69462059, L2 0.1667651 vs 0.1667650; s.e. agree to 5e-8 rel, R² 0.4647264 vs 0.4647261
  (difference = the 6-significant-digit storage).
- Shift recomputed in the page from another frame (0165, n = −0.40, index 12) vs `pipeline.shift_curve(S, 12)`:
  max diff 2.0e-15 points.
- Upload: 0158 added (41 of 41 frames, sha256 f4d9d66a3341…); 0021 (2-level gate map) and 0052 (no galvo line)
  refused with the reason and the file's layout; nothing added.
- Save page with current settings → copy opened in a frame: settings identical (JSON equal), both datasets present
  (0165 build, 0158 upload), fit identical, start-up source "embedded". Copy 9.12 MB (page 7.14 MB).
- Settings export → import and view-bundle import (tested through `LV.state.settingsFile` / `parseSettingsFile`, not the file dialog): settings identical.
- No console errors.
- Synthetic self-test (`core/tests/synthetic_fit.js`, synthetic data, labelled): exact curve recovered (1e-16),
  NaN dropped, N ≤ k refused, profile shifts recovered, bare NaN in JSON read as missing.

## Not tested
- Firefox/Safari; the Save-As dialog itself (tested `savePageHtml()`, the string it writes) and the download fallback.
- Click-to-cursor on maps and PNG export buttons (Plotly built-ins), by hand only on screen.
- Photo placement against the campaign's contact tool beyond reuse of its transform json (same numbers as run 60).
- Files above ~50 MB in the upload path.
- The 6-significant-digit storage could in principle move a page-side shift recomputation by one grid step
  (0.05 points); not seen in the cases above.
