use crate::error::AppError;
use encoding_rs::{Encoding, UTF_16BE, UTF_16LE, UTF_8};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, fs, io::{Read, Write}, path::{Component, Path, PathBuf}, sync::Mutex, time::SystemTime};
use tauri::{ipc::{InvokeBody, Request, Response}, AppHandle, State};
use tauri_plugin_dialog::DialogExt;

const MAX_FILE: u64 = 100 * 1024 * 1024;
#[derive(Clone, Debug, PartialEq)]
struct Stamp { size: u64, modified: Option<SystemTime> }
#[derive(Clone)]
struct Grant { stamp: Option<Stamp>, had_errors: bool }
#[derive(Default)]
pub struct Files(Mutex<HashMap<PathBuf, Grant>>);
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Metadata { pub path: String, pub encoding: String, pub bom: bool, pub eol: String, pub had_errors: bool }

fn invalid(message: &str) -> AppError { AppError::new("invalid", message) }
fn lock(files: &Files) -> Result<std::sync::MutexGuard<'_, HashMap<PathBuf, Grant>>, AppError> {
    files.0.lock().map_err(|_| invalid("File state is unavailable. Restart the application."))
}
pub fn validate_path(path: &str) -> Result<PathBuf, AppError> {
    let path = Path::new(path);
    if !path.is_absolute() || path.as_os_str().is_empty() || path.components().any(|part| matches!(part, Component::ParentDir | Component::CurDir)) {
        return Err(invalid("Choose an absolute file path without relative components."));
    }
    let raw = path.to_string_lossy();
    if raw.chars().any(|character| character == '\0' || character.is_control()) { return Err(invalid("The file path contains invalid characters.")); }
    #[cfg(windows)]
    {
        let normalized = raw.replace('/', "\\");
        if normalized.starts_with("\\\\.\\") || normalized.starts_with("\\\\?\\") {
            return Err(invalid("Device paths are not supported."));
        }
        for part in path.components().filter_map(|part| if let Component::Normal(name) = part { Some(name.to_string_lossy()) } else { None }) {
            let base = part.split('.').next().unwrap_or("").to_ascii_uppercase();
            if part.ends_with(['.', ' ']) || part.contains(':') || ["CON", "PRN", "AUX", "NUL"].contains(&base.as_str())
                || (base.len() == 4 && (base.starts_with("COM") || base.starts_with("LPT")) && matches!(base.as_bytes()[3], b'1'..=b'9')) {
                return Err(invalid("Reserved file names are not supported."));
            }
        }
    }
    Ok(path.to_path_buf())
}
fn resolve(path: &Path) -> Result<PathBuf, AppError> {
    if path.exists() || fs::symlink_metadata(path).is_ok() { Ok(dunce::canonicalize(path)?) }
    else {
        let parent = dunce::canonicalize(path.parent().ok_or_else(|| invalid("Invalid file directory."))?)?;
        Ok(parent.join(path.file_name().ok_or_else(|| invalid("Invalid file name."))?))
    }
}
fn stamp(path: &Path) -> Result<Option<Stamp>, AppError> {
    match fs::metadata(path) {
        Ok(metadata) if metadata.is_file() => Ok(Some(Stamp { size: metadata.len(), modified: metadata.modified().ok() })),
        Ok(_) => Err(invalid("Choose a regular file, not a directory.")),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.into()),
    }
}
pub fn decode(bytes: &[u8]) -> (String, String, bool, bool) {
    let (encoding, skip) = if bytes.starts_with(&[0xef, 0xbb, 0xbf]) { (UTF_8, 3) }
        else if bytes.starts_with(&[0xff, 0xfe]) { (UTF_16LE, 2) }
        else if bytes.starts_with(&[0xfe, 0xff]) { (UTF_16BE, 2) }
        else if std::str::from_utf8(bytes).is_ok() { (UTF_8, 0) }
        else {
            let mut detector = chardetng::EncodingDetector::new();
            detector.feed(bytes, true);
            (detector.guess(None, true), 0)
        };
    let (text, errors) = encoding.decode_without_bom_handling(&bytes[skip..]);
    (text.into_owned(), encoding.name().to_ascii_lowercase(), skip > 0, errors)
}
fn eol(text: &str) -> &str {
    match text.as_bytes().iter().position(|byte| *byte == b'\r' || *byte == b'\n') {
        Some(position) if text.as_bytes()[position] == b'\r' => if text.as_bytes().get(position + 1) == Some(&b'\n') { "CRLF" } else { "CR" },
        _ => "LF",
    }
}
pub fn encode(text: &str, encoding: &str, bom: bool, ending: &str) -> Result<Vec<u8>, AppError> {
    let separator = match ending { "LF" => "\n", "CRLF" => "\r\n", "CR" => "\r", _ => return Err(invalid("Unknown line ending.")) };
    let text = text.replace("\r\n", "\n").replace('\r', "\n").replace('\n', separator);
    let encoding = Encoding::for_label(encoding.as_bytes()).ok_or_else(|| invalid("Unknown encoding."))?;
    let mut bytes = Vec::new();
    if encoding == UTF_16LE || encoding == UTF_16BE {
        if bom { bytes.extend_from_slice(if encoding == UTF_16LE { &[0xff, 0xfe] } else { &[0xfe, 0xff] }); }
        for unit in text.encode_utf16() {
            let pair = if encoding == UTF_16LE { unit.to_le_bytes() } else { unit.to_be_bytes() };
            bytes.extend_from_slice(&pair);
        }
    } else {
        if bom && encoding == UTF_8 { bytes.extend_from_slice(&[0xef, 0xbb, 0xbf]); }
        let (encoded, _, errors) = encoding.encode(&text);
        if errors { return Err(AppError::new("encoding", "Some characters cannot be represented in this encoding. Save using UTF-8 instead.")); }
        bytes.extend_from_slice(&encoded);
    }
    Ok(bytes)
}
fn write_atomic(path: &Path, bytes: &[u8], expected: &Option<Stamp>) -> Result<(), AppError> {
    if stamp(path)? != *expected { return Err(AppError::new("changed", "The file changed on disk. Save As to another file, or reopen it before saving.")); }
    if let Ok(metadata) = fs::metadata(path) {
        if metadata.permissions().readonly() { return Err(AppError::new("permission", "The file is read-only. Save As to another location.")); }
    }
    let mut temporary = tempfile::NamedTempFile::new_in(path.parent().ok_or_else(|| invalid("Invalid save directory."))?)?;
    temporary.write_all(bytes)?;
    if let Ok(metadata) = fs::metadata(path) { temporary.as_file().set_permissions(metadata.permissions())?; }
    temporary.as_file().sync_all()?;
    if stamp(path)? != *expected { return Err(AppError::new("changed", "The file changed while saving. The save was cancelled.")); }
    temporary.persist(path).map_err(|error| AppError::from(error.error))?;
    #[cfg(unix)]
    fs::File::open(path.parent().unwrap())?.sync_all()?;
    Ok(())
}
pub fn packet(metadata: &Metadata, text: &str) -> Result<Vec<u8>, AppError> {
    let header = serde_json::to_vec(metadata).map_err(|_| invalid("Invalid file metadata."))?;
    let mut result = Vec::with_capacity(4 + header.len() + text.len());
    result.extend_from_slice(&(header.len() as u32).to_le_bytes());
    result.extend_from_slice(&header); result.extend_from_slice(text.as_bytes());
    Ok(result)
}

#[tauri::command]
pub async fn choose_file_path(app: AppHandle, files: State<'_, Files>, save: bool, suggested: Option<String>) -> Result<Option<String>, AppError> {
    let selected = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = app.dialog().file().add_filter("All types", &["*"]);
        if let Some(name) = suggested { dialog = dialog.set_file_name(name); }
        if save { dialog.blocking_save_file() } else { dialog.blocking_pick_file() }
    }).await.map_err(|_| invalid("The file dialog could not be opened."))?;
    let Some(selected) = selected else { return Ok(None) };
    let path = selected.into_path().map_err(|_| invalid("Only local files are supported."))?;
    let path = resolve(&validate_path(&path.to_string_lossy())?)?;
    let existing_errors = lock(&files)?.get(&path).is_some_and(|grant| grant.had_errors);
    lock(&files)?.insert(path.clone(), Grant { stamp: stamp(&path)?, had_errors: existing_errors });
    Ok(Some(path.to_string_lossy().into_owned()))
}
#[tauri::command]
pub async fn read_file(path: String, files: State<'_, Files>) -> Result<Response, AppError> {
    let path = resolve(&validate_path(&path)?)?;
    if !lock(&files)?.contains_key(&path) { return Err(invalid("Choose this file in the native Open dialog first.")); }
    let read_path = path.clone();
    let (metadata, text, version) = tauri::async_runtime::spawn_blocking(move || {
        let mut file = fs::File::open(&read_path)?;
        let before = stamp(&read_path)?;
        if before.as_ref().is_none_or(|value| value.size > MAX_FILE) { return Err(invalid("Files larger than 100 MiB cannot be opened.")); }
        let mut bytes = Vec::new();
        Read::by_ref(&mut file).take(MAX_FILE + 1).read_to_end(&mut bytes)?;
        if bytes.len() as u64 > MAX_FILE { return Err(invalid("The file exceeds the size limit.")); }
        if before != stamp(&read_path)? { return Err(AppError::new("changed", "The file changed while it was being read. Open it again.")); }
        let (text, encoding, bom, had_errors) = decode(&bytes);
        if text.bytes().filter(|byte| *byte == 0).count() > text.len() / 20 { return Err(invalid("This appears to be a binary file and was not opened.")); }
        let metadata = Metadata { path: read_path.to_string_lossy().into_owned(), eol: eol(&text).into(), encoding, bom, had_errors };
        Ok::<_, AppError>((metadata, text.replace("\r\n", "\n").replace('\r', "\n"), before))
    }).await.map_err(|_| invalid("The file could not be read."))??;
    lock(&files)?.insert(path, Grant { stamp: version, had_errors: metadata.had_errors });
    Ok(Response::new(packet(&metadata, &text)?))
}
#[tauri::command]
pub async fn write_file(request: Request<'_>, files: State<'_, Files>) -> Result<(), AppError> {
    let InvokeBody::Raw(body) = request.body() else { return Err(invalid("Expected a binary save request.")); };
    if body.len() > MAX_FILE as usize * 4 + 65536 || body.len() < 4 { return Err(invalid("Invalid save size.")); }
    let size = u32::from_le_bytes(body[..4].try_into().unwrap()) as usize;
    if size > 65536 || size + 4 > body.len() { return Err(invalid("Invalid save header.")); }
    let metadata: Metadata = serde_json::from_slice(&body[4..4 + size]).map_err(|_| invalid("Invalid save metadata."))?;
    let text = std::str::from_utf8(&body[4 + size..]).map_err(|_| invalid("Invalid document text."))?.to_owned();
    let path = resolve(&validate_path(&metadata.path)?)?;
    let grant = lock(&files)?.get(&path).cloned().ok_or_else(|| invalid("Choose a save location in the native dialog first."))?;
    if grant.had_errors { return Err(AppError::new("decode", "This file had decoding errors. Save As to a different file to preserve the original bytes.")); }
    let destination = path.clone();
    let version = tauri::async_runtime::spawn_blocking(move || {
        let bytes = encode(&text, &metadata.encoding, metadata.bom, &metadata.eol)?;
        write_atomic(&destination, &bytes, &grant.stamp)?;
        stamp(&destination)
    }).await.map_err(|_| invalid("The save could not be completed."))??;
    lock(&files)?.insert(path, Grant { stamp: version, had_errors: false });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn encoding_and_eol_round_trip() {
        for encoding in ["utf-8", "utf-16le", "utf-16be"] {
            for ending in ["LF", "CRLF", "CR"] {
                let bytes = encode("Hello\nবাংলা 😀\n", encoding, true, ending).unwrap();
                let (text, detected, bom, errors) = decode(&bytes);
                assert_eq!(detected, encoding); assert!(bom); assert!(!errors);
                assert_eq!(eol(&text), ending);
                assert_eq!(text.replace("\r\n", "\n").replace('\r', "\n"), "Hello\nবাংলা 😀\n");
            }
        }
    }
    #[test]
    fn corrupt_decode_and_lossy_encode_are_detected() {
        assert!(decode(&[0xff, 0xfe, 0x00]).3);
        assert!(encode("😀", "windows-1252", false, "LF").is_err());
    }
    #[test]
    fn invalid_paths_are_rejected() {
        for path in ["", "notes.txt", "../notes.txt", "C:\\folder\\..\\notes.txt", "C:\\NUL", "\\\\.\\NUL"] {
            assert!(validate_path(path).is_err(), "{path}");
        }
    }
    #[test]
    fn atomic_save_detects_conflicts_and_cleans_temps() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("notes.txt");
        assert!(validate_path(&resolve(&path).unwrap().to_string_lossy()).is_ok());
        write_atomic(&path, b"original", &None).unwrap();
        let original = stamp(&path).unwrap();
        fs::write(&path, b"external-change").unwrap();
        assert!(write_atomic(&path, b"overwrite", &original).is_err());
        assert_eq!(fs::read(&path).unwrap(), b"external-change");
        write_atomic(&path, b"saved", &stamp(&path).unwrap()).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"saved");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}