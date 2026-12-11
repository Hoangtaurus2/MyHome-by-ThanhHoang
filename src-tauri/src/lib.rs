mod ai;
mod drive;
mod drl;
mod google_auth;
mod lesson;
mod local_drive;
mod search;
mod vault;

const APP_CHECK_DEBUG_TOKEN: &str = include_str!("../appcheck-debug-token.txt");

// reCAPTCHA của App Check không chạy ở tauri://localhost: đặt mã gỡ lỗi trước khi code web chạy.
fn app_check_debug_token<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
  tauri::plugin::Builder::new("app-check-debug-token")
    .js_init_script(format!(
      "self.FIREBASE_APPCHECK_DEBUG_TOKEN = {:?};",
      APP_CHECK_DEBUG_TOKEN.trim()
    ))
    .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(app_check_debug_token())
    .plugin(tauri_plugin_opener::init())
    .invoke_handler(tauri::generate_handler![
      google_auth::google_sign_in,
      drive::drive_save_doc,
      drive::drive_find_doc,
      drl::drl_scan_page,
      drl::drl_append_rows,
      drl::drl_write_tab,
      drl::drl_update_row,
      drl::drl_latest_export,
      drl::drl_open_scanner,
      lesson::lesson_fetch_slide,
      lesson::lesson_claude,
      lesson::practice_claude,
      lesson::practice_image,
      lesson::lesson_datalab,
      lesson::lesson_datalab_key_saved,
      lesson::lesson_save_datalab_key,
      lesson::lesson_datalab_keys,
      lesson::lesson_remove_datalab_key,
      lesson::lesson_move_datalab_key,
      vault::vault_default_path,
      vault::vault_check,
      vault::vault_read,
      vault::vault_create,
      vault::vault_write,
      vault::vault_rename,
      vault::vault_open,
      vault::open_link,
      local_drive::open_drive_file,
      ai::ai_ask,
      ai::ai_ask_extension,
      search::vault_search,
      search::vault_context
    ])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
