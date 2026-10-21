#[derive(Debug, serde::Serialize)]
pub struct AppError { pub code: &'static str, pub message: String }
impl AppError {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self { Self { code, message: message.into() } }
}
impl From<std::io::Error> for AppError {
    fn from(error: std::io::Error) -> Self {
        use std::io::ErrorKind;
        let (code, message) = match error.kind() {
            ErrorKind::NotFound => ("missing", "The file could not be found. It may have been moved or deleted."),
            ErrorKind::PermissionDenied => ("permission", "Permission was denied. Check that the file and folder are writable."),
            _ => ("io", "The file operation failed. The original file has not been intentionally replaced."),
        };
        Self::new(code, message)
    }
}