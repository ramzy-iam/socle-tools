// Release builds on Windows open no console window next to the app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod locales;
mod logs;
mod settings;
mod startup_failure;
mod storage;

fn main() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            if let Err(error) = logs::start(app).and_then(|()| storage::start(app)) {
                startup_failure::report(&error);
                // Returning the error would make Tauri panic; the user has already been told.
                std::process::exit(1);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            logs::open_logs_folder,
            settings::get_settings,
            settings::set_settings
        ])
        .run(tauri::generate_context!())
}
