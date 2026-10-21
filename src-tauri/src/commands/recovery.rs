use super::files::{grant_missing, grant_read, known_path, resolve_encoding, validate_path, Files};
use crate::error::AppError;
use std::{fs, io::{Read, Write}, path::{Path, PathBuf}, sync::Mutex, collections::HashSet, time::{Duration, SystemTime}};
use tauri::{ipc::{InvokeBody, Request, Response}, AppHandle, Manager, State};
const MAX_DRAFT: usize = 20 * 1024 * 1024;
const MAX_TOTAL: usize = 100 * 1024 * 1024;
#[derive(Default)]
pub struct Recovery(Mutex<HashSet<String>>);
#[derive(Clone, serde::Serialize, serde::Deserialize)]
pub struct Format { encoding: String, bom: bool, eol: String }
#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Tab {
    pub id: String, pub path: Option<String>, pub name: String, pub encoding: String, pub bom: bool, pub eol: String,
    pub is_dirty: bool, pub anchor: usize, pub head: usize, pub top: f64, pub left: f64,
    pub has_draft: bool, #[serde(default, skip_serializing)] pub draft_length: Option<usize>,
    #[serde(default)] pub missing: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub saved_format: Option<Format>,
}
#[derive(serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace { pub version: u8, pub tabs: Vec<Tab>, pub active_id: Option<String>, #[serde(default = "default_true")] pub draft_caching: bool }
fn default_true() -> bool { true }
fn valid_id(id: &str) -> bool { !id.is_empty() && id.len() <= 64 && id.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'-') }
fn invalid(message: &str) -> AppError { AppError::new("recovery", message) }
fn validate(workspace: &Workspace) -> Result<(), AppError> {
    if workspace.version != 1 || workspace.tabs.len() > 50 { return Err(invalid("Unsupported recovery version or tab count.")); }
    let mut ids = HashSet::new(); let mut total = 0usize;
    for tab in &workspace.tabs {
        if !valid_id(&tab.id) || !ids.insert(&tab.id) || tab.name.len() > 4096 || !tab.top.is_finite() || !tab.left.is_finite() || tab.top < 0.0 || tab.left < 0.0 || !["LF", "CRLF", "CR"].contains(&tab.eol.as_str()) { return Err(invalid("Invalid recovery metadata.")); }
        if let Some(path) = &tab.path { validate_path(path)?; }
        resolve_encoding(&tab.encoding)?;
        if let Some(format) = &tab.saved_format {
            resolve_encoding(&format.encoding)?;
            if !["LF", "CRLF", "CR"].contains(&format.eol.as_str()) { return Err(invalid("Invalid saved format.")); }
        }
        let size = tab.draft_length.unwrap_or(0); if size > MAX_DRAFT { return Err(invalid("A draft exceeds 20 MiB.")); }
        total = total.checked_add(size).ok_or_else(|| invalid("Draft sizes overflow."))?;
    }
    if total > MAX_TOTAL || workspace.active_id.as_ref().is_some_and(|id| !ids.contains(id)) { return Err(invalid("Invalid active tab or more than 100 MiB of drafts.")); }
    Ok(())
}
fn atomic(path: &Path, bytes: &[u8]) -> Result<(), AppError> {
    let mut temporary = tempfile::NamedTempFile::new_in(path.parent().ok_or_else(|| invalid("Invalid recovery directory."))?)?;
    temporary.write_all(bytes)?; temporary.as_file().sync_all()?;
    temporary.persist(path).map_err(|error| AppError::from(error.error))?;
    Ok(())
}
fn directory(app: &AppHandle) -> Result<PathBuf, AppError> {
    app.path().app_config_dir().map_err(|_| invalid("The recovery directory is unavailable."))
}
fn persist(directory: &Path, mut workspace: Workspace, drafts: &[u8]) -> Result<(), AppError> {
    validate(&workspace)?;
    fs::create_dir_all(directory.join("drafts"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(directory, fs::Permissions::from_mode(0o700))?;
        fs::set_permissions(directory.join("drafts"), fs::Permissions::from_mode(0o700))?;
    }
    let expected: usize = workspace.tabs.iter().map(|tab| tab.draft_length.unwrap_or(0)).sum();
    if expected != drafts.len() { return Err(invalid("Draft payload does not match metadata.")); }
    let mut offset = 0;
    for tab in &mut workspace.tabs {
        let size = tab.draft_length.unwrap_or(0);
        if workspace.draft_caching && tab.is_dirty {
            if tab.draft_length.is_some() {
                let bytes = &drafts[offset..offset + size];
                std::str::from_utf8(bytes).map_err(|_| invalid("Draft text is not valid UTF-8."))?;
                atomic(&directory.join("drafts").join(format!("{}.txt", tab.id)), bytes)?;
                tab.has_draft = true;
            }
        } else { tab.has_draft = false; }
        offset += size;
    }
    let mut retained_size = 0u64;
    for tab in workspace.tabs.iter().filter(|tab| tab.has_draft) {
        let size = fs::metadata(directory.join("drafts").join(format!("{}.txt", tab.id)))?.len();
        if size > MAX_DRAFT as u64 { return Err(invalid("A retained draft exceeds 20 MiB.")); }
        retained_size += size;
    }
    if retained_size > MAX_TOTAL as u64 { return Err(invalid("Retained drafts exceed 100 MiB.")); }
    let bytes = serde_json::to_vec(&workspace).map_err(|_| invalid("Recovery metadata could not be encoded."))?;
    atomic(&directory.join("session.json"), &bytes)?;
    let retained: HashSet<String> = workspace.tabs.iter().filter(|tab| tab.has_draft).map(|tab| format!("{}.txt", tab.id)).collect();
    for entry in fs::read_dir(directory.join("drafts"))? {
        let entry = entry?;
        if entry.file_type()?.is_file() && !retained.contains(&entry.file_name().to_string_lossy().into_owned()) {
            fs::remove_file(entry.path())?;
        }
    }
    Ok(())
}
#[tauri::command]
pub async fn persist_workspace(app: AppHandle, files: State<'_, Files>, request: Request<'_>) -> Result<(), AppError> {
    let InvokeBody::Raw(body) = request.body() else { return Err(invalid("Expected binary recovery data.")); };
    if body.len() < 4 || body.len() > MAX_TOTAL + 1024 * 1024 + 4 { return Err(invalid("Recovery payload is too large.")); }
    let size = u32::from_le_bytes(body[..4].try_into().unwrap()) as usize;
    if size > 1024 * 1024 || size + 4 > body.len() { return Err(invalid("Invalid recovery header.")); }
    let workspace: Workspace = serde_json::from_slice(&body[4..4 + size]).map_err(|_| invalid("Invalid recovery metadata."))?;
    validate(&workspace)?;
    for tab in &workspace.tabs { if let Some(path) = &tab.path { if !known_path(&files, path)? { return Err(invalid("Recovery cannot persist a file that has not been authorized.")); } } }
    let bytes = body[4 + size..].to_vec(); let directory = directory(&app)?;
    tauri::async_runtime::spawn_blocking(move || persist(&directory, workspace, &bytes)).await.map_err(|_| invalid("Recovery snapshot could not be written."))?
}
#[tauri::command]
pub async fn load_workspace(app: AppHandle, files: State<'_, Files>, recovery: State<'_, Recovery>) -> Result<Option<Workspace>, AppError> {
    let directory = directory(&app)?;
    let loaded = tauri::async_runtime::spawn_blocking(move || {
        let path = directory.join("session.json"); if !path.exists() { return Ok(None); }
        let file = fs::File::open(path)?;
        if file.metadata()?.len() > 1024 * 1024 { return Err(invalid("Recovery metadata is too large.")); }
        let mut bytes = Vec::new(); file.take(1024 * 1024 + 1).read_to_end(&mut bytes)?;
        let workspace: Workspace = serde_json::from_slice(&bytes).map_err(|_| invalid("Recovery metadata is invalid."))?;
        validate(&workspace)?;
        if let Ok(entries) = fs::read_dir(directory.join("drafts")) {
            let retained: HashSet<String> = workspace.tabs.iter().filter(|tab| tab.has_draft).map(|tab| format!("{}.txt", tab.id)).collect();
            for entry in entries.flatten() {
                if entry.file_type()?.is_file() && !retained.contains(&entry.file_name().to_string_lossy().into_owned())
                    && entry.metadata()?.modified().ok().and_then(|time| SystemTime::now().duration_since(time).ok()).is_some_and(|age| age > Duration::from_secs(30 * 86400)) {
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
        Ok(Some(workspace))
    }).await.map_err(|_| invalid("Recovery metadata could not be loaded."))??;
    let Some(mut workspace) = loaded else { return Ok(None) };
    let mut ids = recovery.0.lock().map_err(|_| invalid("Recovery state is unavailable."))?;
    for tab in &mut workspace.tabs {
        ids.insert(tab.id.clone());
        if let Some(path) = &tab.path {
            tab.missing = !Path::new(path).is_file();
            if !tab.missing { tab.path = Some(grant_read(&files, path)?); } else { grant_missing(&files, path)?; }
        }
    }
    Ok(Some(workspace))
}
#[tauri::command]
pub async fn read_draft(app: AppHandle, recovery: State<'_, Recovery>, id: String) -> Result<Response, AppError> {
    if !valid_id(&id) || !recovery.0.lock().map_err(|_| invalid("Recovery state is unavailable."))?.contains(&id) { return Err(invalid("Unknown recovery document.")); }
    let path = directory(&app)?.join("drafts").join(format!("{id}.txt"));
    tauri::async_runtime::spawn_blocking(move || {
        let file = fs::File::open(path)?;
        if file.metadata()?.len() > MAX_DRAFT as u64 { return Err(invalid("The draft exceeds 20 MiB.")); }
        let mut bytes = Vec::new(); file.take(MAX_DRAFT as u64 + 1).read_to_end(&mut bytes)?;
        if bytes.len() > MAX_DRAFT { return Err(invalid("The draft exceeds its size limit.")); }
        std::str::from_utf8(&bytes).map_err(|_| invalid("The recovered draft is invalid UTF-8."))?;
        Ok(Response::new(bytes))
    }).await.map_err(|_| invalid("The recovered draft could not be read."))?
}
#[cfg(test)]
mod tests {
    use super::*;
    fn workspace() -> Workspace {
        Workspace { version: 1, active_id: Some("doc-1".into()), draft_caching: true, tabs: vec![Tab {
            id: "doc-1".into(), path: None, name: "Untitled-1".into(), encoding: "utf-8".into(), bom: false, eol: "LF".into(), is_dirty: true,
            anchor: 1, head: 2, top: 0.0, left: 0.0, has_draft: true, draft_length: Some(5), missing: false, saved_format: None,
        }] }
    }
    #[test]
    fn drafts_commit_before_metadata_and_discard_cleans_up() {
        let directory = tempfile::tempdir().unwrap();
        persist(directory.path(), workspace(), b"draft").unwrap();
        assert_eq!(fs::read(directory.path().join("drafts/doc-1.txt")).unwrap(), b"draft");
        let saved = fs::read_to_string(directory.path().join("session.json")).unwrap(); assert!(!saved.contains("draftLength")); assert!(!saved.contains("draft\""));
        let mut clean = workspace(); clean.tabs[0].is_dirty = false; clean.tabs[0].draft_length = None;
        persist(directory.path(), clean, b"").unwrap();
        assert!(!directory.path().join("drafts/doc-1.txt").exists());
    }
    #[test]
    fn recovery_rejects_traversal_and_bad_payload_without_overwriting_metadata() {
        let directory = tempfile::tempdir().unwrap(); persist(directory.path(), workspace(), b"draft").unwrap();
        let before = fs::read(directory.path().join("session.json")).unwrap();
        let mut bad = workspace(); bad.tabs[0].id = "../outside".into(); assert!(persist(directory.path(), bad, b"draft").is_err());
        assert!(persist(directory.path(), workspace(), b"shorter").is_err());
        assert_eq!(fs::read(directory.path().join("session.json")).unwrap(), before);
    }
}