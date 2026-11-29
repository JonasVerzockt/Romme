//! Linux app shell around the web app (apps/web).
//!
//! Native parts:
//! - which package format this installation uses (AppImage, .deb, .rpm),
//! - installing an update (AppImage only; signed, checked by the Tauri updater),
//! - saving a file through the system's save dialog.

use std::time::Duration;

use tauri::utils::config::BundleType;
use tauri::{AppHandle, Url};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_updater::UpdaterExt;

/// Updates are only accepted from the project's GitHub releases.
const RELEASE_PREFIX: &str = "https://github.com/JonasVerzockt/Romme/releases/download/";

/// "appimage", "deb", "rpm" or "other" – written into the program by the Tauri bundler.
#[tauri::command]
fn install_kind() -> &'static str {
    match tauri::utils::platform::bundle_type() {
        Some(BundleType::AppImage) => "appimage",
        Some(BundleType::Deb) => "deb",
        Some(BundleType::Rpm) => "rpm",
        _ => "other",
    }
}

/// Downloads, verifies and installs the update described by `manifest_url`
/// (a release's romme-update.json), then restarts the app.
/// Returns false if the manifest offers nothing newer.
#[tauri::command]
async fn install_update(app: AppHandle, manifest_url: String) -> Result<bool, String> {
    if !manifest_url.starts_with(RELEASE_PREFIX) {
        return Err("unexpected update address".into());
    }
    let url: Url = manifest_url.parse().map_err(|e| format!("{e}"))?;
    let updater = app
        .updater_builder()
        .endpoints(vec![url])
        .map_err(|e| e.to_string())?
        // Covers the check and the ~80 MB download; afterwards the app reports a failure instead of waiting forever.
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| e.to_string())?;
    let Some(update) = updater.check().await.map_err(|e| e.to_string())? else {
        return Ok(false);
    };
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())?;
    app.restart();
}

/// Asks where to save and writes the file. Returns false if cancelled.
#[tauri::command]
async fn save_json_file(app: AppHandle, file_name: String, contents: String) -> Result<bool, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_file_name(&file_name)
            .add_filter("JSON", &["json"])
            .blocking_save_file()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(target) = picked else {
        return Ok(false);
    };
    let path = target.into_path().map_err(|e| e.to_string())?;
    std::fs::write(path, contents).map_err(|e| e.to_string())?;
    Ok(true)
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![install_kind, install_update, save_json_file])
        .run(tauri::generate_context!())
        .expect("error while running the app");
}
