# Stage 1 — core reliability

Development branch: `stage1-core-reliability`. Based on the existing svguest GPL-3.0-or-later code; original notices and LICENSE are retained.

## Implemented
- WB: crop within source bounds; layout fits the specified maximum height and available width without distortion. Clip paths retain editable image objects. Different crop aspect ratios can produce different displayed widths; a uniform width must not be achieved by stretching.
- WB: downloadable versioned `.wb.json` includes unchanged original image bytes, crop coordinates, conditions, group labels and layout settings. TIFF decoding is display-only; original TIFF bytes are retained. Only the first TIFF page is rendered under the existing decoder.
- Main editor: downloadable `.figure.json` contains editable SVG plus original files tracked on direct bitmap import. Existing SVG/PDF images and copied images without tracked IDs may lack a tracked original. WB imported through the embedded workspace now sends the original File with its SVG source ID; standalone SVG imports still require separate source archives. The preflight warns about untracked images. Save the project before refreshing; the in-memory original registry does not persist by itself.
- Main editor: TIFF export at 300, 600 or 1200 dpi. Baseline RGB, 8 bits per channel, uncompressed, white/page-color compositing; not a replacement for original 16-bit microscopy data. Maximum 60 megapixels and 16384 px per side to limit memory. A higher export DPI does not improve source detail.
- Preflight: use mm per SVG user unit consistently; normalize transforms to the root, including nested SVG viewport transforms. Unknown image resolution and non-embedded references warn. Correct broken Chinese status strings.
- WB import replacement now uses the returned imported group and removes the previous group only after the new import succeeds.

## Verification
Run `node tests/stage1.test.cjs` for syntax, TIFF encoding and WB layout checks. Browser smoke tests: start a local static server on port 8765, install Playwright and Chromium, and run `node tests/stage1.browser.cjs`. The GitHub Actions workflow runs both.

At development time, syntax checks on both committed HTML files, independent RGB TIFF byte/DPI tests (300/600/1200) and WB aspect-ratio calculations passed. The initial GitHub Actions static regression passed; Chromium installation failed because ubuntu-latest resolved to Ubuntu 26.04, unsupported by Playwright 1.51.1. The runner is now pinned to ubuntu-24.04; updated browser regression has not yet been confirmed. No publication-compliance certification is claimed.

## Remaining limitations
- Manual original-file relinking, per-panel immutable audit records, whole-paper duplicate screening, and source-data export are not yet implemented. SHA-256 checksums are saved and checked on project load where Web Crypto is available; legacy projects may lack a checksum.
- No TIFF compression, multi-page TIFF or 16-bit final Figure export; original 16-bit files are preserved in supported project workflows.
- The SCI check uses an estimated effective raster resolution and generic thresholds. Per-journal standards, visual clipping, fonts, scale-bar calibration and actual publication output require verification.
- WB lane centers default to uniform positions, with optional strictly increasing percentages for manual calibration. Discontinuous lane annotation is not implemented.
- Main Figure project saves only the active figure, not all open tabs, and does not preserve full undo history. WB originals are linked when imported via the embedded workspace; standalone WB project retains the original editing settings.
- The TBtools plugin binary has not been rebuilt or tested.

## Fixed crop workflow
1. Draw a rectangle on the first membrane in Free mode, then click 以当前选框为模板; or enter fixed pixel width/height and click 应用固定尺寸到全部.
2. The template is applied to every imported image, initially centered on its prior crop. Inspect each crop; click to reposition, drag inside the box to move, or focus the canvas and use arrow keys (Shift = 10 px).
3. The box is translated but not resized in fixed mode. The crop is clamped to source boundaries. A template larger than an existing image is rejected atomically; a newly imported image smaller than the template is not imported. All fixed panels share the same physical display-height setting and aspect ratio.
4. The WB project persists the locked template, individual crop coordinates and original images. Unlock to permit individual free crops.
5. Identical pixel rectangles do not prove identical physical sample magnification or equivalent lane geometry. Use comparable acquisition settings and manually verify lanes, background and crop positions. The tool never fills or removes bands.

## Stage 1 closeout additions
- Duplicate a source into another independent crop, reorder panels, lock X or Y in fixed mode, and explicitly sync positions across same-size sources. All crops remain inspectable; no band content is altered.
- Mark declared existing splice boundaries with an editable overlay and mandatory provenance note. This is annotation, not a splice operation; the user must disclose actual discontinuities in the legend and comply with the journal's rules.
- TIFF rendering uses bounded scanline strips, with optional lossless PackBits compression. The 60 MP cap remains; compression may expand noisy color images. Final TIFF remains 8-bit RGB.
- Prior baseline 31f79d5 passed both cloud runs (47993660443 and 47993654637). New closeout code requires its own regression. Stage 2 is developed separately, without merging unverified code into main.
