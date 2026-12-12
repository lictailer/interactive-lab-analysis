# Settings and export

## One settings object

All user choices of a page live in one JSON-serializable object `S` (dataset, cursor, window, channel,
raw/aligned, model terms, colour ranges, per-dataset choices such as the alignment frame). Template
defaults are written once in `app.js`; a build config may override them (`"defaults": {...}`).

## Settings travel with the file

The page has two JSON blocks (`core/state.js`):

```
<script type="application/json" id="lv-data">  page data + every dataset  </script>
<script type="application/json" id="lv-state"> {"settings": {...}, "saved_at": "..."} or null </script>
```

Start-up order: **settings embedded in the file > browser autosave of this page and build > defaults.**
The page says which one it used.

- **Save page with current settings**: writes a NEW html file = this page with both blocks replaced
  (settings + all datasets, including ones added with "Add dataset"). It opens identically on any computer.
  A page cannot overwrite the file it was opened from: Chrome/Edge show a Save-As dialog, other browsers
  download to the Downloads folder.
- **Autosave**: localStorage key `lvt:<page id>:<build id>`, settings only (not uploaded data). It is only
  a convenience on one computer; the file is the record.
- `captureSource()` runs before anything is drawn; inline code must not contain `<!--` (build.py escapes it).

## Export and import

- **Export settings (JSON)** / **Import settings**: `{"kind": "lab-viz-settings", "page", "build", "saved_at", "settings"}`.
  Importing into another page of the same template applies the matching keys and says so.
- **Export this view**: one JSON file `{"kind": "lab-viz-view", settings, method, tables: {name: csv}}` with the
  CSV of every plot on screen, the settings and the Method text. It can be imported back (its settings apply).
- **CSV per section** (button in each section header): the numbers behind that section's plots, full
  precision, NaN as empty cells, Method text as `#` comment lines.
- **PNG per plot**: the Plotly camera button, 2× scale, file name with dataset, channel, raw/aligned, gate value
  and window (`LV.io.plotConfig`).
- Export file names encode what they contain: `<scan>_<channel>_<raw|aligned>_<gate>_px<a-b>_<what>`.

## Size

Pages store the reduced arrays they plot (6 significant digits), not the raw JSON. build.py warns above
100 MB; the page warns when a saved copy is above 100 MB. Put fewer datasets in one page rather than
letting it grow (the old TXT12 explorer reached 109 MB).
