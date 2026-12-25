// Khởi động app Mac: mở cửa sổ, đăng ký các lệnh Rust mà web gọi được.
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
      drive::drive_trash_doc,
      drl::drl_book_read,
      drl::drl_book_write,
      drl::drl_collect_downloads,
      drl::drl_scan_files,
      drl::drl_scan_read,
      drl::drl_open_scanner,
      drl::drl_preflight,
      drl::drl_close_scanner,
      drl::drl_fix,
      lesson::lesson_claude,
      lesson::practice_claude,
      lesson::practice_image,
      lesson::lesson_import_file,
      lesson::lesson_paste_text,
      vault::vault_default_path,
      vault::vault_check,
      vault::vault_read,
      vault::vault_create,
      vault::vault_write,
      vault::vault_rename,
      vault::vault_prune,
      vault::vault_remove,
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
