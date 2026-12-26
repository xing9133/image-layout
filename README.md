# 科研组图工作站 / Scientific Figure Portable

本仓库是 svguest 的修改版，免费开源（GPL v3），不是上游官方发行。请使用本仓库的发行包，而非上游单文件版本，以获得 WB、实验矩阵及综合组图功能。

- [正式发行页面](https://github.com/xing9133/image-layout/releases)：发布成功后可下载版本化 ZIP。
- [中文使用说明](docs/portable-zh.md)：完整解压，双击「启动科研组图工作站.html」，保留 system 文件夹。
- [中文图解使用手册](docs/user-guide-zh.md)：从导入、EMF 整图选择、网格顺序到工程保存与导出。
- [v1.0.0 发行说明](docs/release-v1.0.0.md)：验收范围与限制。
- 源码、许可证及原项目署名保留于本仓库。以下为上游原始说明，上游网址和插件不代表本修改版。

---

<h1 align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="logo-dark.svg"><img src="logo.svg" alt="svguest" height="40"></picture>
</h1>

> I once paid for Adobe, then fell for open-source Inkscape, but at heart I've always loved lightweight tools, ideally ones that run right in the browser; now that AI is here, we can hand-craft the manual parts of our workflows exactly the way we want.

A tiny SVG editor for scientific figures, in one HTML file. Touch up figures from ggplot2, Inkscape or Adobe Illustrator in your browser or in TBtools. As a single file it may also open in the built-in viewers of VS Code or RStudio (untested). Nothing is uploaded.

**Live: https://www.svguest.online**

[TBtools-II](https://github.com/CJ-Chen/TBtools-II) users can use `svguest.plugin` directly. Inside TBtools, SVG Chat can use TBtools' model for free, without an API key, or your own paid ChatGPT plan (Sign in with ChatGPT).

## The name

“Another roof, another proof.” Paul Erdős (1913–1996) travelled with a suitcase, staying with fellow mathematicians and working on proofs together. svguest borrows that spirit, and its logo: a small guest with a briefcase that moves in for a while, as a tab in your browser or a plugin in TBtools, and works on your figures with you.

[Watch the story (0:30)](https://www.svguest.online/story.mp4)

## Using others' graphics

Do not use or trace figures from BioRender, Figdraw, icon sites, papers or textbooks and publish them as your own; when you use others' graphics, follow their license, credit the source, and obtain permission where required.

## Acknowledgements

<p align="left">Thanks to <a href="https://github.com/CJ-Chen/TBtools-II">TBtools-II</a> and its author, Chengjie Chen (<a href="https://github.com/CJ-Chen">@CJ-Chen</a>), for hosting svguest as a plugin and for opening TBtools' model to SVG Chat, and to <a href="https://bioanno.com/index">BioAnno</a> for its support.</p>

## Similar software

You may also like these open-source vector editors:

- [VectorCraft](https://github.com/storytold/vectorcraft) — an open-source vector illustration app by the ArtCraft team, for desktop and the web.
- [Vector Studio](https://ves.puter.com/) — a browser-based vector editor from the [Everything project](https://github.com/HeyPuter/everything/tree/main/src/vector-studio).
