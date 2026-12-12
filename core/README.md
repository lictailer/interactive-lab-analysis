# core: shared page code

Plain browser scripts (no build step, no modules); each attaches to `window.LV` and also works under node
(`require`) for tests. build.py inlines them in this order: plotly, zmeter, fit, align, state, export, method.
Inline code must not contain `<!--` (build.py escapes it).

| file | API | notes |
|---|---|---|
| `zmeter.js` | `LV.zmeter.parse(text, fileName)` → `{name, levels[{name, setters{ch: Float64Array}, setterSpecs, getters{name: nested arrays}, nPoints, manualSetBefore}], comments, log, fileName}`; `getter`, `setter`, `hasGetter`, `describe`, `shape` | port of XZtoolbox_v2 `zmeter._from_json`: JSON null / bare NaN / Infinity → NaN; duplicate setters merged (first, NaN filled from second) |
| `fit.js` | `LV.fit.TERMS` (D, P1, P2, C1, C2, L1, L2 with toolbox names a0, b1, a1, b2, a2, b4, a4); `harmonicTerms(orders)`; `lstsq(X, Y)` (Householder QR) ; `fitTerms(xDeg, y, terms, use)` → `{names, coef, err, cov, N, k, dof, ssr, rms, r2, used, dropped, residuals, model(x), component(name, x)}` or `{error}` | same definitions as `xz.harmonics.fit`: cov = (XᵀX)⁻¹·SSR/dof, rms = √(SSR/dof), R² = 1 − SSR/SST |
| `align.js` | `LV.align.DEFAULTS`, `grid`, `gaussian1d`, `shiftProfile(a, s)`, `findShifts(profiles)`, `fringeRms(r)`, `shiftCurve(r, phiDeg, k0)`, `shiftCube(cube, shift)` | port of TXT12 `linecut_qwp.py`; `grid` reproduces `np.arange` exactly |
| `state.js` | `LV.state.captureSource()`, `start({pageId, buildId, defaults})`, `merge`, `autosave`, `clearAutosave`, `pageHtml(data, settings)`, `savePage(name, data, settings)`, `settingsFile`, `parseSettingsFile`, `readJSONBlock` | settings priority embedded > autosave > defaults; see `rules/settings-and-export.md` |
| `export.js` | `LV.io.download`, `downloadBlob`, `csv(header, rows, comments)`, `viewBundle(o)`, `safeName`, `sha256`, `readFile(file)` → `{name, size, text, sha256}`, `plotConfig(stem)` | CSV: NaN → empty, comments as `#` lines |
| `method.js` | `LV.method.render(el, sections)`, `text(sections)`, `esc` | sections = `[{title, lines: [html]}]` |
| `layout.css` | app grid + report classes | values in `rules/style.md` |
| `vendor/` | Plotly 2.35.2 (MIT, licence file next to it) | |

Tests: `node core/tests/synthetic_fit.js` (synthetic data, maths only). Real-data checks live with each template.
