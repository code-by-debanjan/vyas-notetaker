use super::files::{grant_missing, grant_read, resolve_encoding, validate_path, Files};
use crate::error::AppError;
use std::{fs, io::{Read, Write}};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

#[derive(Clone, serde::Serialize, serde::Deserialize)]
pub struct Tab { pub path: String, pub encoding: String, #[serde(default)] pub bom: bool, #[serde(default, skip_serializing_if = "is_false")] pub missing: bool }
fn is_false(value: &bool) -> bool { !value }
#[derive(serde::Serialize, serde::Deserialize)]
pub struct Session { pub version: u8, pub tabs: Vec<Tab> }
pub fn validate(session: &Session) -> Result<(), AppError> {
    if session.version != 1 || session.tabs.len() > 50 { return Err(AppError::new("session", "Unsupported session version or more than 50 files.")); }
    for tab in &session.tabs { validate_path(&tab.path)?; resolve_encoding(&tab.encoding)?; }
    Ok(())
}
pub fn parse(bytes: &[u8]) -> Result<Session, AppError> {
    if bytes.len() > 1024 * 1024 { return Err(AppError::new("session", "Session files must be smaller than 1 MiB.")); }
    let session: Session = serde_json::from_slice(bytes).map_err(|_| AppError::new("session", "The session file has an invalid format."))?;
    validate(&session)?; Ok(session)
}
#[tauri::command]
pub async fn save_session(app: AppHandle, session: Session) -> Result<bool, AppError> {
    validate(&session)?;
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = app.dialog().file().add_filter("Vyas session", &["vyassession", "json"]).set_file_name("workspace.vyassession").blocking_save_file() else { return Ok(false); };
        let path = path.into_path().map_err(|_| AppError::new("session", "Choose a local session path."))?;
        validate_path(&path.to_string_lossy())?;
        let path = if path.exists() { dunce::canonicalize(path)? } else { path };
        if path.exists() && fs::metadata(&path)?.permissions().readonly() { return Err(AppError::new("session", "The session file is read-only.")); }
        let bytes = serde_json::to_vec_pretty(&session).map_err(|_| AppError::new("session", "The session could not be serialized."))?;
        let mut temporary = tempfile::NamedTempFile::new_in(path.parent().ok_or_else(|| AppError::new("session", "Invalid session directory."))?)?;
        temporary.write_all(&bytes)?; temporary.as_file().sync_all()?;
        temporary.persist(&path).map_err(|error| AppError::from(error.error))?;
        Ok(true)
    }).await.map_err(|_| AppError::new("session", "The session could not be saved."))?
}
#[tauri::command]
pub async fn load_session(app: AppHandle, files: State<'_, Files>) -> Result<Option<Session>, AppError> {
    let session = tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = app.dialog().file().add_filter("Vyas session", &["vyassession", "json"]).blocking_pick_file() else { return Ok(None); };
        let path = path.into_path().map_err(|_| AppError::new("session", "Choose a local session file."))?;
        let file = fs::File::open(path)?;
        if file.metadata()?.len() > 1024 * 1024 { return Err(AppError::new("session", "The session file exceeds 1 MiB.")); }
        let mut bytes = Vec::new(); file.take(1024 * 1024 + 1).read_to_end(&mut bytes)?;
        Ok(Some(parse(&bytes)?))
    }).await.map_err(|_| AppError::new("session", "The session could not be loaded."))??;
    let Some(mut session) = session else { return Ok(None) };
    for tab in &mut session.tabs {
        tab.missing = !std::path::Path::new(&tab.path).is_file();
        if !tab.missing { tab.path = grant_read(&files, &tab.path)?; } else { grant_missing(&files, &tab.path)?; }
    }
    Ok(Some(session))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn session_schema_is_versioned_bounded_and_all_or_nothing() {
        assert!(parse(br#"{"version":1,"tabs":[]}"#).is_ok());
        assert!(parse(br#"{"version":2,"tabs":[]}"#).is_err());
        assert!(parse(br#"{"version":1,"tabs":[{"path":"relative","encoding":"utf-8"}]}"#).is_err());
        assert!(parse(&vec![b' '; 1024 * 1024 + 1]).is_err());
        let tab = Tab { path: std::env::temp_dir().join("note.txt").to_string_lossy().into_owned(), encoding: "utf-8".into(), bom: false, missing: false };
        assert!(validate(&Session { version: 1, tabs: vec![tab; 51] }).is_err());
    }
}