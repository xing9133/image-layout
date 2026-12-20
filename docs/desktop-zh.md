# Windows 桌面封装开发候选版

本分支复用已经通过验收的 HTML v1.0.0 核心代码，采用 Tauri 2 + 系统 Microsoft Edge WebView2，生成独立 Windows x64 EXE。该 EXE 不需要旁置 HTML、JS 或字体文件；运行时仍需要系统 WebView2。用户数据由系统 WebView2/应用配置目录维护，因此不是完全无痕模式。

## 当前设计
- 独立可缩放窗口、自有几何图标、嵌入全部核心静态资源。
- 不启用 Tauri shell、文件系统或网络插件。新增一个按需读取 Windows 剪贴板 EMF 的本地命令，用于 Prism 矢量粘贴；只读、不轮询、不写入剪贴板。文件仍由用户明确选择，输出通过已有下载机制。
- 保持 HTML5 拖放，启用 HTTPS 本地协议；外部导航、新窗口和页面外部联网功能禁用。可选 AI/外部链接请使用 HTML 版。旧核心依赖内联脚本/样式，暂保留兼容性 CSP（含 unsafe-inline/unsafe-eval），后续需要独立安全审计，不能称为完备安全隔离。
- Windows CI 编译 release EXE，再复制到空的中文路径目录，仅通过系统 WebView2 运行；用测试进程专属 CDP 端口检查实际界面、WB/矩阵传输及工程原件字节。正式启动不设置调试端口。CI 下载位置由 CDP 控制，不代表原生保存对话框体验已验收。
- 尚未测试实体电脑、真实科研样本、原生文件保存提示、拖放及全部导出格式。不将浏览器验收结果替代桌面验收。

## 本地构建（开发者）
Windows x64 + MSVC C++ Build Tools + Rust stable + Python：
```powershell
python scripts/prepare_desktop.py
cargo build --release --manifest-path src-tauri/Cargo.toml
```
输出：src-tauri/target/release/scientific-figure.exe。生成目录 desktop-dist、src-tauri/icons 与 target 不应手动维护。首次构建生成 Cargo.lock；发布前应归档和固定依赖锁。源码遵循原项目 GPL v3；桌面版正式发行前还需核对依赖许可及签名状态。

## 普通用户
当前仅候选版，待构建和实际 WebView2 验收通过后提供。未安装 WebView2 的系统需从微软官方安装运行时。未经代码签名的 EXE 可能触发 SmartScreen；不建议关闭系统防护。HTML 版作为备用。

## 构建及诊断记录
- 2fef5d8 修复 tauri-build 版本冲突（2.13.0 runtime 对应 2.8.0 build）。
- Windows run 48079585156 成功生成 release x64 EXE，7,257,600 bytes；实际 CDP 连接超时，未进入功能验收，未上传发行候选。
- WebView2 Runtime 150+ 管理员进程环境变量调试端口限制与该现象吻合，参考 https://github.com/tauri-apps/wry/issues/1782 。尚待实测确认。CI 使用 gsudo 将测试链降为普通用户 Medium integrity，不改变正式二进制安全配置，不要求终端用户安装 gsudo。
- 新增启动失败进程日志、WebView2 进程诊断及独立诊断 artifact，保留测试失败状态，不绕过功能验收。仅测试通过后上传 EXE 候选。数字签名、实体机器和真实样本验收仍未完成。
