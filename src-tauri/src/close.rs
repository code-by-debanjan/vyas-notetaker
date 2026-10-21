use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
pub struct CloseState(AtomicBool);
impl CloseState {
    pub fn requires_confirmation(&self) -> bool { !self.0.load(Ordering::SeqCst) }
}
#[tauri::command]
pub fn complete_close(app: AppHandle, state: State<'_, CloseState>, quit: bool) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("The main window is unavailable.")?;
    if cfg!(target_os = "macos") && !quit {
        return window.hide().map_err(|_| "The window could not be hidden.".into());
    }
    state.0.store(true, Ordering::SeqCst);
    if window.close().is_err() {
        state.0.store(false, Ordering::SeqCst);
        return Err("The window could not be closed.".into());
    }
    app.exit(0);
    Ok(())
}