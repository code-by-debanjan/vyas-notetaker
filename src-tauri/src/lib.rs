mod menu;
mod commands;
mod error;
mod close;
use tauri::{Emitter, Manager};
#[tauri::command]
fn print_webview(app: tauri::AppHandle) -> Result<(), String> {
    app.get_webview_window("main").ok_or("The document window is unavailable.")?
        .print().map_err(|_| "The print dialog could not be opened.".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(commands::files::Files::default())
        .manage(close::CloseState::default())
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            menu::install(app.handle())?;
            tauri::WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_navigation(|url| {
                    (url.scheme() == "tauri" && url.host_str() == Some("localhost"))
                        || (url.scheme() == "http" && url.host_str() == Some("tauri.localhost") && url.port().is_none())
                        || (cfg!(debug_assertions) && url.scheme() == "http" && url.host_str() == Some("localhost") && url.port() == Some(1420))
                })
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .build()?;
            Ok(())
        })
        .on_menu_event(|app, event| { let _ = app.emit("menu://command", event.id().as_ref()); })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.state::<close::CloseState>().requires_confirmation() {
                    api.prevent_close();
                    let _ = window.emit("app://close-requested", ());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![menu::set_menu_state, commands::files::choose_file_path, commands::files::read_file, commands::files::write_file, commands::files::file_action, commands::files::check_encoding, commands::persistence::load_settings, commands::persistence::save_settings, commands::compare::compare_texts, commands::session::load_session, commands::session::save_session, close::complete_close, print_webview])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { api, .. } = event {
                if app.state::<close::CloseState>().requires_confirmation() {
                    api.prevent_exit();
                    let _ = app.emit("app://close-requested", ());
                }
            }
        });
}
