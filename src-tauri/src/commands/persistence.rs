use crate::error::AppError;
use std::{fs, io::{Read, Write}};
use tauri::{AppHandle, Manager};

#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings { pub word_wrap: bool, pub font_size: u16, pub theme: String, pub draft_caching: bool, pub english_autocorrect: bool, pub syntax_highlighting: bool }
impl Default for Settings {
    fn default() -> Self { Self { word_wrap: false, font_size: 14, theme: "light".into(), draft_caching: true, english_autocorrect: true, syntax_highlighting: true } }
}
impl Settings {
    fn validate(&self) -> Result<(), AppError> {
        if ![8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72].contains(&self.font_size)
            || !["system", "light", "dark"].contains(&self.theme.as_str()) {
            return Err(AppError::new("settings", "The saved preferences contain unsupported values."));
        }
        Ok(())
    }
}
#[tauri::command]
pub async fn load_settings(app: AppHandle) -> Result<Settings, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = app.path().app_config_dir().map_err(|_| AppError::new("settings", "The preferences directory is unavailable."))?.join("settings.json");
        if !path.exists() { return Ok(Settings::default()); }
        let file = fs::File::open(path)?;
        if file.metadata()?.len() > 65536 { return Err(AppError::new("settings", "The preferences file is too large.")); }
        let mut bytes = Vec::new(); file.take(65537).read_to_end(&mut bytes)?;
        let settings: Settings = serde_json::from_slice(&bytes).map_err(|_| AppError::new("settings", "The preferences file is invalid."))?;
        settings.validate()?; Ok(settings)
    }).await.map_err(|_| AppError::new("settings", "Preferences could not be loaded."))?
}
#[tauri::command]
pub async fn save_settings(app: AppHandle, settings: Settings) -> Result<(), AppError> {
    settings.validate()?;
    tauri::async_runtime::spawn_blocking(move || {
        let directory = app.path().app_config_dir().map_err(|_| AppError::new("settings", "The preferences directory is unavailable."))?;
        fs::create_dir_all(&directory)?;
        let bytes = serde_json::to_vec(&settings).map_err(|_| AppError::new("settings", "Preferences could not be serialized."))?;
        let mut temporary = tempfile::NamedTempFile::new_in(&directory)?;
        temporary.write_all(&bytes)?; temporary.as_file().sync_all()?;
        temporary.persist(directory.join("settings.json")).map_err(|error| AppError::from(error.error))?;
        Ok(())
    }).await.map_err(|_| AppError::new("settings", "Preferences could not be saved."))?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn settings_defaults_and_bounds_are_validated() {
        assert!(Settings::default().validate().is_ok());
        assert!(Settings { font_size: 999, ..Settings::default() }.validate().is_err());
        assert!(Settings { theme: "remote".into(), ..Settings::default() }.validate().is_err());
    }
    #[test]
    fn missing_theme_defaults_to_light_and_explicit_choices_survive() {
        assert_eq!(Settings::default().theme, "light");
        let legacy: Settings = serde_json::from_str(r#"{"wordWrap":true,"fontSize":18,"draftCaching":false}"#).unwrap();
        assert_eq!(legacy.theme, "light");
        assert!(legacy.word_wrap);
        assert_eq!(legacy.font_size, 18);
        assert!(!legacy.draft_caching);
        for theme in ["light", "dark", "system"] {
            let settings: Settings = serde_json::from_value(serde_json::json!({ "theme": theme })).unwrap();
            settings.validate().unwrap();
            let restored: Settings = serde_json::from_slice(&serde_json::to_vec(&settings).unwrap()).unwrap();
            assert_eq!(restored.theme, theme);
        }
        assert!(serde_json::from_str::<Settings>(r#"{"theme":null}"#).is_err());
    }
    #[test]
    fn autocorrect_defaults_on_and_an_explicit_disabled_choice_round_trips() {
        assert!(Settings::default().english_autocorrect);
        let legacy: Settings = serde_json::from_str(r#"{"wordWrap":true,"fontSize":18,"theme":"dark","draftCaching":false}"#).unwrap();
        assert!(legacy.english_autocorrect);
        assert!(legacy.word_wrap);
        assert_eq!(legacy.theme, "dark");
        for enabled in [false, true] {
            let settings: Settings = serde_json::from_value(serde_json::json!({ "englishAutocorrect": enabled })).unwrap();
            settings.validate().unwrap();
            let serialized = serde_json::to_value(&settings).unwrap();
            assert_eq!(serialized["englishAutocorrect"], enabled);
            assert_eq!(serde_json::from_value::<Settings>(serialized).unwrap().english_autocorrect, enabled);
        }
        assert!(serde_json::from_str::<Settings>(r#"{"englishAutocorrect":null}"#).is_err());
        assert!(serde_json::from_str::<Settings>(r#"{"englishAutocorrect":"false"}"#).is_err());
    }
    #[test]
    fn syntax_highlighting_defaults_on_and_explicit_choices_round_trip() {
        let legacy: Settings = serde_json::from_str(r#"{"theme":"dark","fontSize":18}"#).unwrap();
        assert!(legacy.syntax_highlighting);
        assert_eq!(legacy.theme, "dark");
        assert_eq!(legacy.font_size, 18);
        for enabled in [false, true] {
            let settings: Settings = serde_json::from_value(serde_json::json!({ "syntaxHighlighting": enabled })).unwrap();
            settings.validate().unwrap();
            let serialized = serde_json::to_value(&settings).unwrap();
            assert_eq!(serialized["syntaxHighlighting"], enabled);
            assert_eq!(serde_json::from_value::<Settings>(serialized).unwrap().syntax_highlighting, enabled);
        }
        assert!(serde_json::from_str::<Settings>(r#"{"syntaxHighlighting":null}"#).is_err());
        assert!(serde_json::from_str::<Settings>(r#"{"syntaxHighlighting":"false"}"#).is_err());
    }
}