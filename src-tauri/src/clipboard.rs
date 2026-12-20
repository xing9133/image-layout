use std::ffi::c_void;

#[link(name = "user32")]
extern "system" {
    fn OpenClipboard(owner: *mut c_void) -> i32;
    fn CloseClipboard() -> i32;
    fn IsClipboardFormatAvailable(format: u32) -> i32;
    fn GetClipboardData(format: u32) -> *mut c_void;
}
#[link(name = "gdi32")]
extern "system" {
    fn GetEnhMetaFileBits(handle: *mut c_void, size: u32, bytes: *mut u8) -> u32;
}

// Read only on an explicit paste request. Never modify or take ownership of clipboard handles.
#[tauri::command]
pub fn read_clipboard_emf(window: tauri::WebviewWindow) -> Result<Option<Vec<u8>>, String> {
    let url = window.url().map_err(|e| e.to_string())?;
    if window.label() != "main" || url.scheme() != "https" || url.host_str() != Some("tauri.localhost") {
        return Err("Clipboard access is limited to the local main window".into());
    }
    unsafe {
        if OpenClipboard(std::ptr::null_mut()) == 0 {
            return Err("剪贴板正在被其他程序使用，请稍后重试".into());
        }
        struct Close;
        impl Drop for Close { fn drop(&mut self) { unsafe { CloseClipboard(); } } }
        let _close = Close;
        if IsClipboardFormatAvailable(14) == 0 { return Ok(None); }
        let handle = GetClipboardData(14);
        if handle.is_null() { return Err("无法读取剪贴板 EMF".into()); }
        let size = GetEnhMetaFileBits(handle, 0, std::ptr::null_mut());
        if size < 88 || size > 16 * 1024 * 1024 { return Err("EMF 大小无效或超过 16 MB".into()); }
        let mut bytes = vec![0; size as usize];
        if GetEnhMetaFileBits(handle, size, bytes.as_mut_ptr()) != size {
            return Err("读取 EMF 未完成，请重新复制".into());
        }
        Ok(Some(bytes))
    }
}
