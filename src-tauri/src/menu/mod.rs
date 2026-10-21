mod spec;
use std::collections::HashMap;
use tauri::{menu::{CheckMenuItem, MenuItem}, AppHandle, State, Wry};

pub enum Entry { Item(MenuItem<Wry>), Check(CheckMenuItem<Wry>) }
pub struct Registry(pub HashMap<String, Entry>);
#[derive(serde::Deserialize)]
pub struct Patch { id: String, enabled: Option<bool>, checked: Option<bool> }

#[tauri::command]
pub fn set_menu_state(patch: Vec<Patch>, registry: State<'_, Registry>) -> Result<(), String> {
    if patch.len() > 100 { return Err("Menu patch too large".into()); }
    for change in &patch {
        let entry = registry.0.get(&change.id).ok_or("Unknown menu command")?;
        if change.checked.is_some() && !matches!(entry, Entry::Check(_)) {
            return Err("Command is not checkable".into());
        }
    }
    for change in patch {
        let entry = &registry.0[&change.id];
        if let Some(enabled) = change.enabled {
            match entry { Entry::Item(item) => item.set_enabled(enabled), Entry::Check(item) => item.set_enabled(enabled) }
                .map_err(|_| "Could not update menu state")?;
        }
        if let (Entry::Check(item), Some(checked)) = (entry, change.checked) {
            item.set_checked(checked).map_err(|_| "Could not update menu checkmark")?;
        }
    }
    Ok(())
}
pub fn install(app: &AppHandle) -> tauri::Result<()> { spec::install(app) }