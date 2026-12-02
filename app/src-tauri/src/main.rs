// Release builds on Windows open no console window next to the app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod settings;
mod storage;

fn main() -> tauri::Result<()> {
    tauri::Builder::default()
        // `{:#}` keeps the whole chain ("cannot open the database: ..."); Tauri shows only the
        // outer message of an error it is given.
        .setup(|app| storage::start(app).map_err(|error| format!("{error:#}").into()))
        .invoke_handler(tauri::generate_handler![
            settings::get_settings,
            settings::set_settings
        ])
        .run(tauri::generate_context!())
}
