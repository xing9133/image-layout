#!/usr/bin/env python3
"""Build offline portable ZIP and a verified unpacked directory from reviewed local files."""
from pathlib import Path
import argparse, hashlib, json, shutil, zipfile

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ["app.html", "wb.html", "matrix.html", "matrix-tiff.js",
           "matrix-fluorescence.js", "matrix-vector.js", "wb-rotation.js", "emf-vector.js"]
LICENSES = ["LICENSE", "README.md", "docs/portable-zh.md", "docs/user-guide-zh.md",
            "docs/user-guide-zh.html", "docs/wb-rotation-zh.md", "docs/prism-paste-zh.md",
            "docs/images/guide-workflow.svg", "docs/images/guide-emf-selection.svg",
            "docs/images/guide-grid-order.svg", "docs/images/guide-save-export.svg", "fonts/OFL-Inter.txt",
            "fonts/OFL-NotoSansSC.txt", "fonts/build-fonts.py",
            "fonts/ui-sans.woff2", "fonts/ui-sc.woff2"]
LAUNCHER = "启动科研组图工作站.html"
LAUNCH_HTML = """<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0;url=system/app.html">
<title>科研组图工作站</title>
<style>body{font:16px system-ui,sans-serif;background:#f3f6fa;color:#25415e;margin:12vh auto;max-width:540px;padding:24px}main{background:white;padding:28px;border:1px solid #dbe4ef;border-radius:12px}a{color:#245b92}</style>
</head><body><main><h1>科研组图工作站</h1><p>正在进入本地工作台。</p><p>如未自动进入，请<a href="system/app.html">点击启动软件</a>。</p><p>请完整解压压缩包，保留 system 文件夹。</p></main></body></html>
"""
GUIDE = """科研组图便携版 / Scientific figure portable edition

1. Extract the entire ZIP into a local folder. 解压整个压缩包，不要只复制单个 HTML。
2. 双击根目录唯一的 HTML「启动科研组图工作站.html」，使用 Chrome 或 Edge。请勿删除或移动 system 文件夹。Double-click the launcher; keep system intact.
   图解教程：打开软件的“帮助 → 中文图解手册”，或打开 system/docs/user-guide-zh.html。
3. WB and assay matrix are available via the toolbar; click 添加到自由组图 to assemble a mixed figure.
4. WB grouping templates: paste group names/lane counts from Excel; set upper lines and short labels separately; save a label-only JSON for reuse. WB可粘贴Excel组名与泳道数，设置上层横线和下层短标签，保存独立标注模板供下次使用。
5. Save Figure JSON to retain the linked original files. Save WB/matrix project JSON separately for editing individual workspace settings.
6. Export SVG, PNG, TIFF or PDF with the editor and review the preflight report. Review staged groups outside the page before exporting.
Core workflows run locally; optional AI/network features require separate opt-in configuration.
Do not publish or reuse third-party artwork without appropriate permission. See system/LICENSE and system/README.md.
This software is not a certified publication-compliance product.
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
        src, dst = ROOT / rel, stage / 'system' / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
    (stage / LAUNCHER).write_text(LAUNCH_HTML, encoding="utf-8")
    (stage / "使用说明.txt").write_text(GUIDE, encoding="utf-8-sig")
    assert {p.name for p in stage.iterdir()} == {LAUNCHER, "使用说明.txt", "system"}
    files = {p.relative_to(stage).as_posix(): {"sha256": sha(p), "bytes": p.stat().st_size}
             for p in sorted(stage.rglob("*")) if p.is_file()}
    (stage / "system" / "portable-manifest.json").write_text(json.dumps({"version": 2, "launcher": LAUNCHER, "files": files},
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
    assert {p.name for p in verified.iterdir()} == {LAUNCHER, "使用说明.txt", "system"}
    assert (verified / "system" / "app.html").is_file()
    print(json.dumps({"archive": str(archive), "archiveBytes": archive.stat().st_size,
                      "fileCount": len(files)+1, "verified": str(verified)}))
    return verified

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--out", type=Path, default=ROOT / "dist")
    build(p.parse_args().out)
