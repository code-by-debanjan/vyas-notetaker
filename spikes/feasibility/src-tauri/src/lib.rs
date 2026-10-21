use tauri::{menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder}, Emitter};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let test = MenuItemBuilder::with_id("spike.test", "Test dispatch")
                .accelerator("CmdOrCtrl+Shift+K").build(app)?;
            let file = SubmenuBuilder::new(app, "Spikes").item(&test).build()?;
            app.set_menu(MenuBuilder::new(app).item(&file).build()?)?;
            Ok(())
        })
        .on_menu_event(|app, event| { let _ = app.emit("spike://command", event.id().as_ref()); })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
