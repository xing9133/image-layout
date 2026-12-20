#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::{webview::NewWindowResponse, WebviewWindowBuilder};
mod clipboard;

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![clipboard::read_clipboard_emf])
        .setup(|app| {
            // Only a read-only, on-demand EMF clipboard command; no shell or filesystem commands.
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
