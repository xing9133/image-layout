#!/usr/bin/env python3
"""Embed the same reviewed source files as the HTML release, plus a generated icon."""
from pathlib import Path
import hashlib, json, shutil, struct, zlib
from build_portable import ROOT, RUNTIME, LICENSES

def make_icon(path):
    # Original geometric figure-grid icon, not a copied third-party logo.
    n = 64
    pixels = bytearray()
    for y in range(n):
        pixels.append(0)
        for x in range(n):
            color = (0, 0, 0, 0)
            if 4 <= x < 60 and 4 <= y < 60:
                color = (45, 81, 117, 255)
            for xx, yy in [(12, 12), (34, 12), (12, 34), (34, 34)]:
                if xx <= x < xx+18 and yy <= y < yy+18:
                    color = (225, 238, 249, 255)
            pixels.extend(color)
    def chunk(name, data):
        return struct.pack(">I", len(data)) + name + data + struct.pack(">I", zlib.crc32(name+data)&0xffffffff)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", n,n,8,6,0,0,0)) + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND",b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack("<HHHBBBBHHII",0,1,1,n,n,0,0,1,32,len(png),22)+png)

def main():
    out = ROOT / "desktop-dist"
    if out.exists():
        raise FileExistsError("Remove generated desktop-dist before rebuilding")
    out.mkdir()
    entries = {}
    for rel in RUNTIME + LICENSES:
        src, dst = ROOT / rel, out / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
        entries[rel] = hashlib.sha256(src.read_bytes()).hexdigest()
        assert entries[rel] == hashlib.sha256(dst.read_bytes()).hexdigest()
    # Tauri may use index.html for default asset routing; keep app.html as window URL.
    shutil.copyfile(out / "app.html", out / "index.html")
    (out / "desktop-source-manifest.json").write_text(json.dumps(entries, indent=2), encoding="utf-8")
    make_icon(ROOT / "src-tauri" / "icons" / "icon.ico")
    print("Embedded source files verified:", len(entries))

if __name__ == "__main__":
    main()
