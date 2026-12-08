# Stage 1 — core reliability

Development branch: `stage1-core-reliability`. Based on the existing svguest GPL-3.0-or-later code; original notices and LICENSE are retained.

## Implemented
- WB: crop within source bounds; layout fits the specified maximum height and available width without distortion. Clip paths retain editable image objects. Different crop aspect ratios can produce different displayed widths; a uniform width must not be achieved by stretching.
- WB: downloadable versioned `.wb.json` includes unchanged original image bytes, crop coordinates, conditions, group labels and layout settings. TIFF decoding is display-only; original TIFF bytes are retained. Only the first TIFF page is rendered under the existing decoder.
- Main editor: downloadable `.figure.json` contains editable SVG plus original files tracked on direct bitmap import. Existing SVG/PDF images, copied images without tracked IDs and WB imports may lack a tracked original; keep their source files/WB projects separately. The preflight warns about untracked images. Save the project before refreshing; the in-memory original registry does not persist by itself.
- Main editor: TIFF export at 300, 600 or 1200 dpi. Baseline RGB, 8 bits per channel, uncompressed, white/page-color compositing; not a replacement for original 16-bit microscopy data. Maximum 60 megapixels and 16384 px per side to limit memory. A higher export DPI does not improve source detail.
- Preflight: use mm per SVG user unit consistently; normalize transforms to the root, including nested SVG viewport transforms. Unknown image resolution and non-embedded references warn. Correct broken Chinese status strings.
- WB import replacement now uses the returned imported group and removes the previous group only after the new import succeeds.

## Verification
Run `node tests/stage1.test.cjs` for syntax, TIFF encoding and WB layout checks. Browser smoke tests: start a local static server on port 8765, install Playwright and Chromium, and run `node tests/stage1.browser.cjs`. The GitHub Actions workflow runs both.

At development time, syntax checks on both committed HTML files, independent RGB TIFF byte/DPI tests (300/600/1200) and WB aspect-ratio calculations passed. Full browser regression has not yet been confirmed. No publication-compliance certification is claimed.

## Remaining limitations
- Manual original-file relinking and per-panel immutable audit records, SHA-256 source verification, whole-paper duplicate screening, and source-data export are not yet implemented.
- No TIFF compression, multi-page TIFF or 16-bit final Figure export; original 16-bit files are preserved in supported project workflows.
- The SCI check uses an estimated effective raster resolution and generic thresholds. Per-journal standards, visual clipping, fonts, scale-bar calibration and actual publication output require verification.
- WB lane centers are still uniformly estimated; manual nonuniform lane alignment and discontinuous lane annotation are not implemented.
- Main Figure project saves only the active figure, not all open tabs, and does not preserve full undo history. Imported WB originals are stored separately in WB projects.
- The TBtools plugin binary has not been rebuilt or tested.
