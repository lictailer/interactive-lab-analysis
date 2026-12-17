# interactive-lab-analysis (local folder: lab-viz-templates)

A Claude Code skill (`SKILL.md`) plus tested templates for single-file, offline, interactive HTML analysis pages
for lab measurements (ZMeter scans). Every page reads its data without changing it, runs a stated analysis in the
browser, shows how each number was made (live Method panel), saves its settings inside the file, and can add new
scans of the same layout with an upload button.

- `SKILL.md`: the Claude Code skill `interactive-lab-analysis`: when and how to use the templates (copy, build new, promote). Start here.
- `references/`: optional model examples.
- `rules/`: fixed rules (data integrity, validation, method panel, settings/export, upload, style).
- `core/`: shared JS + CSS + vendored Plotly.
- `tools/linecut_explorer/`: first template (line × angle × gate photocurrent scans), with `build.py`,
  `adapt.md`, `validate.md`, tests.
- `measurements/`: conventions per measurement type.
- `templates/SOURCES.md`: which campaign pages each template came from.

Build a page (Windows, analysisenv):
```
C:\Users\Taylo\anaconda3\envs\analysisenv\python.exe tools\linecut_explorer\build.py path\to\config.json
```
Needs numpy, scipy, Pillow and XZtoolbox_v2; the pages need only a browser (Chrome or Edge recommended).
Raw data and built pages are not stored in this repository; `_test_out/` is ignored.
