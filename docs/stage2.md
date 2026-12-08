# Stage 2: assay matrix workspace (development)

## Current scope
- Open File → 实验专项矩阵 / Assay matrix in the main editor, or open matrix.html directly.
- Templates for IF, H&E/IHC, flow raster/native SVG images, Transwell, scratch and custom matrices. The matrix is a shared layout engine, not six separate analysis engines.
- Specify row and column labels. Assign imported files manually, fill by explicit row-major order, or run conservative filename matching. Matching accepts exactly one row and one column label, never overwrites populated cells, and refuses ambiguity and collisions. Transpose preserves assignments and ROI/calibration metadata.
- Preview the actual composition; choose physical width, gaps, cell aspect ratio, label font size and panel letter. Contain is the default; center crop is explicit. Images are never stretched.
- PNG, JPEG, WebP, BMP and supported TIFF are imported locally; the TIFF decoder is derived from existing GPL-3.0-or-later code. 16-bit TIFF uses a fixed full-range 0–65535 display mapping rather than independently normalizing specimens. First page only; not a full OME-TIFF reader.
- Optional per-cell non-destructive ROI and pixel calibration. Copy ROI within a row or column only after explicit confirmation of co-registered fields with equal pixel dimensions. No image registration, interpolation to fake agreement, or manipulation of underlying biological signals.
- Scale bars use declared real µm/px, with per-cell overrides; absent or invalid calibration blocks export. Flow plots cannot receive microscopy scale bars.
- Editable SVG output, embedded import into main canvas, source IDs and original files retained in matrix and main Figure projects. Matrix projects include SHA-256 when Web Crypto is available. Same imported object assigned twice without an explicit linked crop is flagged; no perceptual or whole-paper duplicate screening yet.
- Strict export rejects empty cells, invalid calibration or duplicate assignment of the same asset. It does not certify sample identity, journal compliance or image authenticity.

## Tests and status
Stage 1 merged to main as 18087b7 following successful cloud regression. Stage 2 initial matrix implementation passed full Stage 1 and Stage 2 browser regression in run 47994902801; filename matching and ROI/calibration enhancements have separate regression coverage. Check the Actions status for the latest commit before merging.

## Remaining Stage 2 work
- Stage 2.10 implemented shared per-column linear RGB LUT/range mapping and additive Merge for explicitly co-registered single-channel TIFF/8-bit grayscale PNG. Rejects unequal sizes, ROI/calibration and mixed bit depth within each column; does not overwrite independent Merge images. Matrix and Figure project source IDs include derived images plus original parent files. Automated pixel/provenance/round-trip tests added. Full Stage 1/2 browser CI passed at 2d09509 (run 48005932775) after accepting opaque grayscale RGBA PNG. Later Stage 2.11 changes require fresh CI.
- Stage 2.11 implements linked crop details, editable overview boxes, optional connectors between adjacent cells, and per-cell scale-bar lengths. Independent high-power images require explicit region confirmation and their own calibration; no automatic registration. Unlinked duplicate assignments and stale inset links block export. Full Stage 1/2 CI passed at c17b844 (run 48006791782); subsequent Stage 2.12 changes require new CI.
- Stage 2.12 initial implementation: local native SVG plot import for flow/custom layouts, preserving supported shapes and text, local clip paths with namespaced IDs, and original file bytes in matrix/Figure projects. Unsupported tags, styles, external references, scripts, and embedded raster images are rejected rather than silently rasterized. Complex SVG variants and real FlowJo files need validation. PDF import remains in the main editor; direct matrix PDF import and batch axis styling are pending. Browser regression added; latest CI not yet verified.
- Fine-grained text overflow/figure quality checks, real microscope/FlowJo datasets, independent TIFF reader checks, and performance stress tests. No EXE or TBtools binary build in this stage.

## Distribution direction (proposal; not packaged yet)
- Keep the browser-based implementation as the shared core; prioritize a local offline HTML distribution. The current matrix and WB workspaces use companion files, so distributing app.html alone is insufficient. A self-contained build or ZIP with all local dependencies needs offline browser verification.
- Consider an optional lightweight Windows desktop wrapper using the system WebView2 runtime only after browser acceptance. Avoid two independent processing implementations. No EXE is produced by Stage 2.
- Release gates: test offline opening, source project round-trip, full-resolution raster output, editable vector export and large figures. Preserve upstream GPL-3.0-or-later notices and applicable third-party licenses; provide corresponding source when required.
