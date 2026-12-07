use super::{Entry, Registry};
use std::collections::HashMap;
use tauri::{menu::{CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder, SubmenuBuilder}, AppHandle, Manager};

fn shortcut(id: &str) -> Option<String> {
    let source: serde_json::Value = serde_json::from_str(include_str!("../../../shared/shortcuts.json")).expect("valid shortcut definitions");
    let platform = if cfg!(target_os = "macos") { "mac" } else { "win" };
    source[id][platform].as_str().map(String::from)
}

fn display_shortcut(shortcut: &str, mac: bool) -> String {
    if !mac {
        return shortcut.to_string();
    }
    shortcut
        .replace("Cmd+", "⌘")
        .replace("Alt+", "⌥")
        .replace("Shift+", "⇧")
        .replace("Ctrl+", "⌃")
}

pub fn install(app: &AppHandle) -> tauri::Result<()> {
    let mut entries = HashMap::new();
    let mut item = |id: &str, label: &str, enabled: bool| -> tauri::Result<_> {
        // On Windows the webview handles menu shortcuts (see src/editor/keymap.ts); the label still shows them.
        let local = cfg!(windows) || id.starts_with("edit.") || ["tab.next", "tab.previous"].contains(&id);
        let text = if local {
            shortcut(id).map(|key| format!("{label}\t{}", display_shortcut(&key, cfg!(target_os = "macos")))).unwrap_or_else(|| label.to_string())
        } else { label.to_string() };
        let mut builder = MenuItemBuilder::with_id(id, text).enabled(enabled);
        if let Some(key) = shortcut(id) {
            if !local { builder = builder.accelerator(key); }
        }
        let result = builder.build(app)?;
        entries.insert(id.to_string(), Entry::Item(result.clone()));
        Ok(result)
    };
    let new = item("file.new", "New", true)?;
    let open = item("file.open", "Open...", true)?;
    let save_as = item("file.saveAs", "Save As...", true)?;
    let close = item("file.close", "Close", true)?;
    let new_tab = item("tab.new", "New Tab", true)?;
    let next_tab = item("tab.next", "Next Tab", false)?;
    let previous_tab = item("tab.previous", "Previous Tab", false)?;
    #[cfg(not(target_os = "macos"))]
    let quit = item("app.quit", "Exit", true)?;
    let save = item("file.save", "Save", false)?;
    let undo = item("edit.undo", "Undo", false)?;
    let redo = item("edit.redo", "Redo", false)?;
    let cut = item("edit.cut", "Cut", false)?;
    let copy = item("edit.copy", "Copy", false)?;
    let paste = item("edit.paste", "Paste", false)?;
    let edit = SubmenuBuilder::new(app, "Edit").item(&undo).item(&redo).separator().item(&cut).item(&copy).item(&paste).build()?;
    for (id, label) in [("edit.delete", "Delete"), ("edit.selectAll", "Select All"), ("edit.beginEnd", "Begin/End Select")] { edit.append(&item(id, label, false)?)?; }
    edit.append(&item("edit.column", "Begin/End Select in Column Mode", false)?)?;
    let insert = SubmenuBuilder::new(app, "Insert").item(&item("edit.insertShort", "Date/Time (short)", false)?).item(&item("edit.insertLong", "Date/Time (long)", false)?).build()?;
    let copy_path = SubmenuBuilder::new(app, "Copy to Clipboard").build()?;
    for (id, label) in [("edit.copyPath", "Full Path"), ("edit.copyName", "File Name"), ("edit.copyDirectory", "Directory Path")] { copy_path.append(&item(id, label, false)?)?; }
    edit.append(&insert)?; edit.append(&copy_path)?;
    let file = SubmenuBuilder::new(app, "File").item(&new).item(&new_tab).item(&open).separator().item(&save).item(&save_as).separator().item(&close).item(&next_tab).item(&previous_tab).build()?;
    for (id, label) in [
        ("file.reveal", "Open Containing Folder"), ("file.openDefault", "Open in Default Viewer"),
        ("file.reload", "Reload from Disk"), ("file.saveCopy", "Save a Copy As..."), ("file.saveAll", "Save All"),
        ("file.rename", "Rename..."), ("file.trash", if cfg!(target_os = "macos") { "Move to Trash" } else { "Move to Recycle Bin" }), ("file.close.all", "Close All"),
        ("file.print", "Print..."), ("file.printNow", "Print Now"),
        ("file.loadSession", "Load Session..."), ("file.saveSession", "Save Session..."),
    ] { file.append(&item(id, label, false)?)?; }
    let close_multiple = SubmenuBuilder::new(app, "Close Multiple").build()?;
    for (id, label) in [("file.close.others", "Others"), ("file.close.left", "To Left"), ("file.close.right", "To Right"), ("file.close.unmodified", "Unmodified")] {
        close_multiple.append(&item(id, label, false)?)?;
    }
    file.append(&close_multiple)?;
    #[cfg(not(target_os = "macos"))]
    file.append(&item("app.about", "About Vyas", true)?)?;
    #[cfg(not(target_os = "macos"))]
    file.append(&tauri::menu::PredefinedMenuItem::separator(app)?)?;
    #[cfg(not(target_os = "macos"))]
    file.append(&quit)?;
    let wrap = CheckMenuItemBuilder::with_id("format.wordWrap", "Word Wrap").checked(false).build(app)?;
    let format = SubmenuBuilder::new(app, "Format").item(&wrap).build()?;
    let tools = SubmenuBuilder::new(app, "Tools").item(&item("tools.compare", "Compare Files...", true)?).build()?;
    #[cfg(not(target_os = "macos"))]
    let preferences = SubmenuBuilder::new(app, "Preferences").item(&item("app.preferences", "Theme...", true)?).item(&item("preferences.shortcuts", "Keyboard Shortcuts...", true)?).build()?;
    let search = SubmenuBuilder::new(app, "Search").build()?;
    for (id, label) in [("search.incremental", "Incremental Search"), ("search.next", "Find Next"), ("search.previous", "Find Previous")] { search.append(&item(id, label, false)?)?; }
    for (id, label) in [("search.find", "Find..."), ("search.replace", "Replace..."), ("search.selectNext", "Select and Find Next"), ("search.selectPrevious", "Select and Find Previous"), ("search.volatileNext", "Find Volatile Next"), ("search.volatilePrevious", "Find Volatile Previous")] { search.append(&item(id, label, false)?)?; }
    for (id, label) in [("format.increaseFont", "Increase Font"), ("format.decreaseFont", "Decrease Font"), ("format.resetFont", "Reset Font")] { format.append(&item(id, label, true)?)?; }
    let encoding_menu = SubmenuBuilder::new(app, "Encoding").build()?;
    let mut encoding_entries = Vec::new();
    let definitions: Vec<serde_json::Value> = serde_json::from_str(include_str!("../../../shared/encodings.json")).expect("valid encoding definitions");
    for mode in ["set", "convert"] {
        let group = SubmenuBuilder::new(app, if mode == "set" { "Set as" } else { "Convert to" }).build()?;
        for family in ["Common", "Windows", "ISO", "Other", "East Asian"] {
            let family_menu = SubmenuBuilder::new(app, family).build()?;
            for definition in definitions.iter().filter(|definition| definition["family"] == family) {
                let id = format!("encoding.{mode}.{}", definition["id"].as_str().unwrap());
                let label = definition["label"].as_str().unwrap();
                if mode == "set" {
                    let check = CheckMenuItemBuilder::with_id(&id, label).enabled(false).build(app)?;
                    family_menu.append(&check)?; encoding_entries.push((id, Entry::Check(check)));
                } else { family_menu.append(&item(&id, label, false)?)?; }
            }
            group.append(&family_menu)?;
        }
        encoding_menu.append(&group)?;
    }
    #[cfg(target_os = "macos")]
    let menu = {
        use tauri::menu::PredefinedMenuItem;
        let preferences = item("app.preferences", "Preferences...", true)?;
        let quit = item("app.quit", "Quit Vyas Notetaker", true)?;
        let application = SubmenuBuilder::new(app, "Vyas Notetaker")
            .item(&PredefinedMenuItem::about(app, Some("About Vyas Notetaker"), Some(tauri::menu::AboutMetadata {
                name: Some(app.config().product_name.clone().unwrap_or_else(|| app.package_info().name.clone())), version: Some(app.package_info().version.to_string()),
                copyright: app.config().bundle.copyright.clone(), icon: app.default_window_icon().cloned(), ..Default::default()
            }))?)
            .item(&preferences).separator()
            .item(&PredefinedMenuItem::services(app, None)?).separator()
            .item(&PredefinedMenuItem::hide(app, None)?)
            .item(&PredefinedMenuItem::hide_others(app, None)?)
            .item(&PredefinedMenuItem::show_all(app, None)?).separator().item(&quit).build()?;
        let window = SubmenuBuilder::new(app, "Window")
            .item(&PredefinedMenuItem::minimize(app, None)?)
            .item(&PredefinedMenuItem::maximize(app, None)?).build()?;
        MenuBuilder::new(app).item(&application).item(&file).item(&edit).item(&search).item(&format).item(&encoding_menu).item(&tools).item(&window).build()?
    };
    #[cfg(not(target_os = "macos"))]
    let menu = MenuBuilder::new(app).item(&file).item(&edit).item(&search).item(&format).item(&encoding_menu).item(&tools).item(&preferences).build()?;
    entries.extend(encoding_entries);
    entries.insert("format.wordWrap".into(), Entry::Check(wrap));
    app.manage(Registry(entries));
    app.set_menu(menu)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::display_shortcut;

    #[test]
    fn mac_shortcuts_use_native_modifier_symbols() {
        assert_eq!(display_shortcut("Cmd+Shift+]", true), "⌘⇧]");
        assert_eq!(display_shortcut("Alt+Shift+B", true), "⌥⇧B");
    }

    #[test]
    fn non_mac_shortcuts_keep_textual_modifiers() {
        assert_eq!(display_shortcut("Ctrl+Shift+Tab", false), "Ctrl+Shift+Tab");
    }
}
