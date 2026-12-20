# 一键构建 Windows EXE

双击仓库根目录的 `build_exe.bat`，等待窗口显示 `SUCCESS`。首次构建需要联网下载 Rust 依赖，可能耗时较长。完成后在 `dist/ScientificFigure-Windows-x64-时间戳/` 中找到 `ScientificFigure_Portable.exe`，双击即可运行。

构建电脑需安装 Python 3.8+、Rust stable（Windows MSVC x64 工具链）及 Visual Studio C++ Build Tools（含 Windows SDK）。脚本不会自动安装系统工具，不会拉取或覆盖 Git 源码；需要更新时先同步 `desktop-tauri` 分支。后续构建沿用 `src-tauri/Cargo.lock` 中固定的依赖。

每次构建输出新目录，不覆盖已有成品；日志位于 `build-logs`，旧的网页资源暂存到 `build-cache`。重复构建可复用 Cargo 编译缓存。命令行自动化可运行 `build_exe.bat --no-pause`，失败返回非零退出码。

运行 EXE 的电脑不需要 Python、Rust 或旁置网页资源，但需要 Microsoft Edge WebView2 Runtime。此文件是便携程序，不是安装向导，未做数字签名。构建成功仅表示编译完成；功能测试结果应另行检查。分发时请保留许可证与对应源码获取方式：https://github.com/xing9133/image-layout/tree/desktop-tauri 。
