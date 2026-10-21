use crate::error::AppError;
use similar::{Algorithm, DiffTag, TextDiff};
use std::time::Duration;
use tauri::ipc::{InvokeBody, Request};

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Hunk { tag: &'static str, old_start: usize, old_len: usize, new_start: usize, new_len: usize }
#[derive(serde::Serialize)]
pub struct Diff { hunks: Vec<Hunk>, additions: usize, deletions: usize, modifications: usize }
fn diff(left: &str, right: &str) -> Result<Diff, AppError> {
    if left.len() > 10 * 1024 * 1024 || right.len() > 10 * 1024 * 1024 { return Err(AppError::new("compare", "Compare supports at most 10 MiB per file.")); }
    let comparison = TextDiff::configure().algorithm(Algorithm::Myers).timeout(Duration::from_secs(2)).diff_lines(left, right);
    let mut result = Diff { hunks: Vec::new(), additions: 0, deletions: 0, modifications: 0 };
    for operation in comparison.ops() {
        let tag = match operation.tag() { DiffTag::Equal => continue, DiffTag::Delete => "removed", DiffTag::Insert => "added", DiffTag::Replace => "modified" };
        let old = operation.old_range(); let new = operation.new_range();
        let modified = if tag == "modified" { old.len().min(new.len()) } else { 0 };
        result.modifications += modified; result.deletions += old.len() - modified; result.additions += new.len() - modified;
        result.hunks.push(Hunk { tag, old_start: old.start, old_len: old.len(), new_start: new.start, new_len: new.len() });
        if result.hunks.len() > 10000 { return Err(AppError::new("compare", "Too many changes to display. Compare smaller sections.")); }
    }
    Ok(result)
}
#[tauri::command]
pub async fn compare_texts(request: Request<'_>) -> Result<Diff, AppError> {
    let InvokeBody::Raw(body) = request.body() else { return Err(AppError::new("compare", "Expected binary compare input.")); };
    if body.len() < 4 || body.len() > 20 * 1024 * 1024 + 4 { return Err(AppError::new("compare", "Compare inputs exceed the size limit.")); }
    let size = u32::from_le_bytes(body[..4].try_into().unwrap()) as usize;
    if size > body.len() - 4 { return Err(AppError::new("compare", "Invalid compare input.")); }
    let left = std::str::from_utf8(&body[4..4 + size]).map_err(|_| AppError::new("compare", "Invalid left text."))?.to_owned();
    let right = std::str::from_utf8(&body[4 + size..]).map_err(|_| AppError::new("compare", "Invalid right text."))?.to_owned();
    tauri::async_runtime::spawn_blocking(move || diff(&left, &right)).await.map_err(|_| AppError::new("compare", "Comparison failed."))?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn diff_counts_and_hunks_are_correct() {
        let result = diff("same\nold\n", "same\nnew\nextra\n").unwrap();
        assert_eq!(result.modifications, 1); assert_eq!(result.additions, 1); assert_eq!(result.deletions, 0);
        assert_eq!(result.hunks[0].tag, "modified");
        assert!(diff("same", "same").unwrap().hunks.is_empty());
        assert_eq!(diff("gone\n", "").unwrap().deletions, 1);
    }
    #[test]
    fn large_near_identical_diff_is_bounded() {
        let left = "line of plain text\n".repeat(280000);
        let right = format!("{left}extra\n");
        let start = std::time::Instant::now();
        assert_eq!(diff(&left, &right).unwrap().additions, 1);
        assert!(start.elapsed() < Duration::from_secs(5));
    }
}