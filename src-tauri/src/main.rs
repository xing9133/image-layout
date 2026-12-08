#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{webview::NewWindowResponse, WebviewWindowBuilder};

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            // No native filesystem, shell, HTTP, or arbitrary IPC commands.
            WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_navigation(|url| {
                    url.scheme() == "https" && url.host_str() == Some("tauri.localhost")
                        && url.port().is_none()
                })
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Scientific Figure failed to start; check Microsoft Edge WebView2 Runtime.");
}
