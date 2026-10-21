use super::files::{grant_read, validate_path, Files};
use std::{path::Path, sync::Mutex};
use tauri::{AppHandle, Emitter, Manager, State};
#[derive(Default)]
pub struct Pending(Mutex<Vec<String>>);
pub fn queue(app: &AppHandle, paths: Vec<String>, cwd: &str) {
    let files = app.state::<Files>(); let pending = app.state::<Pending>();
    let Ok(mut queue) = pending.0.lock() else { return; };
    for path in paths.into_iter().take(50) {
        let input = Path::new(&path);
        let path = if input.is_absolute() { input.to_path_buf() } else { Path::new(cwd).join(input) };
        let Ok(path) = dunce::canonicalize(path) else { continue; };
        if !path.is_file() || validate_path(&path.to_string_lossy()).is_err() { continue; }
        let Ok(path) = grant_read(&files, &path.to_string_lossy()) else { continue; };
        if queue.len() < 50 && !queue.contains(&path) { queue.push(path); }
    }
    let _ = app.emit("app://open-files", ());
}
#[tauri::command]
pub fn take_pending_files(pending: State<'_, Pending>) -> Result<Vec<String>, String> {
    let mut queue = pending.0.lock().map_err(|_| "The file-open queue is unavailable.")?;
    Ok(std::mem::take(&mut *queue))
}