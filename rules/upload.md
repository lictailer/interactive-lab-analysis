# Add dataset (upload)

Every template has an "Add dataset" button so that a new scan of the same kind can be added without an agent.

- The file is read in memory only (`LV.io.readFile`: text, size, sha256). Nothing is written back.
- The template's `analysis.js` checks the layout against its `SPEC` (levels, setters, getters, shapes)
  before reading values. A mismatch is refused with: the first reason, what the template expects, and what
  the file has (`LV.zmeter.describe`). No partial dataset is added.
- Values that the file does not record (e.g. a sense resistor) are asked for in the sidebar and shown as an
  assumption in the Method panel and audit section.
- The page runs the same steps as the build (same parameters), on full precision, then stores the dataset
  like a built one (6 significant digits) and marks it "uploaded" in the banner and the dataset list.
- An uploaded dataset stays in that browser tab until "Save page with current settings" writes it into a new copy.
- A dataset id that already exists gets a suffix (`#2`), never replaces the existing one.
- The upload path is part of validation: the same scan through upload and through the Python reference must agree.
