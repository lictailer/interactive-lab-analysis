# Page style

One style for every tool, chosen by the user (2026-12-12): the app layout of the TXT12 html-folder tools
(contact/linecut tool, map viewer, wiring planner) with the report details of the TXT12 deck pages
(explorer 16, fit compare 37, angle explorer 39, n–E map 29). Use `core/layout.css`; change it only for a
reason and keep the values below.

## Layout
- Full-height grid: left sidebar `#side` 320 px (300–330), white, scrolls on its own, holds **every**
  setting in boxed groups (`fieldset` + `legend`); main area `#main` on the right, scrolls on its own, holds
  only data, results and text. Below 1000 px wide the two stack.
- Main area: sticky dataset banner at the top, then numbered sections `h2` "1 · …", "2 · …" (16 px, thin
  underline, a CSV button at the right end of the heading), plots in two-column grids (`.grid2`, one column
  below 1000 px), fit plot + table side by side (`.fitbox`).
- Last sections: Method (live), then Data audit and caveats.

## Colours and type
- Page background `#f6f6f4`, panels `#fff`, text `#1d1d1f`, muted `#666`, lines `#d8d8d4`, accent `#0a66c2`
  (buttons switched on). Status: ok `#15803d`, warn `#b45309`, bad `#b91c1c`.
- Font: system UI (Segoe UI on Windows) 13 px in the app, headings 15–16 px, banner 20 px bold.
  Numbers and readouts: Consolas / monospace 12 px.
- Dataset banner: background `#f4f7fb`, 8 px left edge `#1f77b4`, pill tags (`.tag`; `.tag.on` green
  `#d6f0df`/`#14532d` for "aligned", `.tag.warn` for "uploaded").
- Caveat box: `#fff7e0` with a 3 px `#d9a400` left edge.
- Tables: 12.5 px, header `#f3f3f3`, numbers right-aligned.
- Buttons: light grey `#f0f0ee`, 1 px border, 4 px corners.

## Plots (Plotly 2.35.2, vendored)
- Signed maps (photocurrent): Plotly `RdBu` as is (red = positive, blue = negative, same as matplotlib
  `RdBu_r` in the campaign notebooks), symmetric range ±P99 of |value| over the dataset; magnitude maps
  (reflection, counts): `Viridis`, P1–P99.
  Colour range editable in the sidebar with a "1–99 %" reset button.
- Families of curves coloured by the gate value with viridis; the selected one thick black.
- Parameter colours: D `#7f7f7f`, P1 `#8c564b`, P2 `#e377c2`, C1 `#d62728`, C2 `#ff7f0e`, L1 `#1f77b4`,
  L2 `#2ca02c`, |L4| `#9467bd`; one marker shape per parameter; error bars ±1 s.e.
- Every axis has a label with unit; every trace has hover text with value and unit; cursor and window drawn
  as solid and dashed lines on maps; the selected gate value as a line on trend plots.
- Clicking a map sets the cursor. White plot background, 13 px titles that say what is shown (channel,
  raw/aligned, gate value, window).

## Text
- A short collapsible "How to use this page" at the top of the main area.
- Notes under section headings say what is averaged or fitted. No decorative cards, animations or
  marketing text. Plain words; units always.
