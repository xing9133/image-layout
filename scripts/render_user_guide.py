#!/usr/bin/env python3
"""Render the checked-in Chinese Markdown guide for the offline app help dialog."""
from pathlib import Path
import markdown
from markdown.extensions.toc import TocExtension, slugify_unicode

root = Path(__file__).resolve().parents[1]
source = root / "docs/user-guide-zh.md"
target = root / "docs/user-guide-zh.html"
body = markdown.markdown(source.read_text(encoding="utf-8"), extensions=["tables", TocExtension(slugify=slugify_unicode)])
target.write_text("""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>科研组图工作站：中文图解使用手册</title>
<style>
:root{color-scheme:light}*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0 auto;padding:24px clamp(16px,4vw,48px) 64px;max-width:1080px;font:16px/1.72 system-ui,"Microsoft YaHei",sans-serif;color:#243247;background:white}
h1,h2{line-height:1.35;color:#173d68}h1{font-size:30px;margin:0 0 22px}h2{font-size:23px;margin:42px 0 16px;padding-bottom:7px;border-bottom:1px solid #dce6f0}
p,li{max-width:88ch}img{display:block;max-width:100%;height:auto;margin:16px 0 20px;border-radius:10px}
a{color:#225dba}a:hover{text-decoration:none}table{border-collapse:collapse;width:100%;margin:16px 0 22px;font-size:14px}th,td{padding:10px 12px;text-align:left;border:1px solid #d7e1eb;vertical-align:top}th{background:#eef4fa}blockquote{margin:16px 0;padding:1px 17px;border-left:4px solid #3383d1;background:#eef6ff}code{background:#f0f4f8;padding:2px 4px;border-radius:3px}ol,ul{padding-left:1.7em}li{margin:5px 0}@media(max-width:650px){body{font-size:15px}h1{font-size:24px}h2{font-size:20px}table{display:block;overflow-x:auto}}
</style></head><body>""" + body + "</body></html>\n", encoding="utf-8")
print(target)
