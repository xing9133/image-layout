#!/usr/bin/env python3
"""Build offline portable ZIP and a verified unpacked directory from reviewed local files."""
from pathlib import Path
import argparse, hashlib, json, shutil, zipfile

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ["app.html", "wb.html", "matrix.html", "matrix-tiff.js",
           "matrix-fluorescence.js", "matrix-vector.js"]
LICENSES = ["LICENSE", "README.md", "docs/portable-zh.md", "fonts/OFL-Inter.txt",
            "fonts/OFL-NotoSansSC.txt", "fonts/build-fonts.py",
            "fonts/ui-sans.woff2", "fonts/ui-sc.woff2"]
GUIDE = """科研组图便携版 / Scientific figure portable edition

1. Extract the entire ZIP into a local folder. 解压整个压缩包，不要只复制单个 HTML。
2. Double-click app.html in Chrome or Edge. 双击 app.html 进入自由组图。
3. WB and assay matrix are available via the toolbar; click 添加到自由组图 to assemble a mixed figure.
4. WB grouping templates: paste group names/lane counts from Excel; set upper lines and short labels separately; save a label-only JSON for reuse. WB可粘贴Excel组名与泳道数，设置上层横线和下层短标签，保存独立标注模板供下次使用。
5. Save Figure JSON to retain the linked original files. Save WB/matrix project JSON separately for editing individual workspace settings.
6. Export SVG, PNG, TIFF or PDF with the editor and review the preflight report. Review staged groups outside the page before exporting.
Core workflows run locally; optional AI/network features require separate opt-in configuration.
Do not publish or reuse third-party artwork without appropriate permission. See LICENSE and upstream README.
This is a development candidate, not a certified publication-compliance product.
"""

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def build(out):
    out = out.resolve()
    if out == ROOT or out in ROOT.parents:
        raise ValueError("Output directory must not be repository root or its ancestor")
    out.mkdir(parents=True, exist_ok=True)
    stage = out / "scientific-figure-portable"
    if stage.exists():
        raise FileExistsError("Use a clean build directory: " + str(stage))
    stage.mkdir()
    for rel in RUNTIME + LICENSES:
        src, dst = ROOT / rel, stage / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
    (stage / "START-HERE.txt").write_text(GUIDE, encoding="utf-8")
    files = {p.relative_to(stage).as_posix(): {"sha256": sha(p), "bytes": p.stat().st_size}
             for p in sorted(stage.rglob("*")) if p.is_file()}
    (stage / "portable-manifest.json").write_text(json.dumps({"version": 1, "files": files},
        ensure_ascii=False, indent=2), encoding="utf-8")
    archive = out / "scientific-figure-portable.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p in sorted(stage.rglob("*")):
            if p.is_file():
                z.write(p, "scientific-figure-portable/" + p.relative_to(stage).as_posix())
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == len(files) + 1
        unpacked = out / "verified"
        unpacked.mkdir()
        z.extractall(unpacked)
    verified = unpacked / stage.name
    for rel, rec in files.items():
        p = verified / rel
        assert sha(p) == rec["sha256"] and p.stat().st_size == rec["bytes"], rel
    print(json.dumps({"archive": str(archive), "archiveBytes": archive.stat().st_size,
                      "fileCount": len(files)+1, "verified": str(verified)}))
    return verified

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--out", type=Path, default=ROOT / "dist")
    build(p.parse_args().out)
