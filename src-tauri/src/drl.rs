// Nút "Cập nhật" sự kiện ĐRL (Admin): mở fanpage trong cửa sổ Facebook riêng của app (cookie lưu trong app,
// đăng nhập 1 lần), chạy script đọc bài, nhận kết quả khi script chuyển tới RESULT_PREFIX (chặn lại, không mở).
// Trang Facebook không được cấp quyền gọi lệnh Tauri; chỉ trao đổi qua địa chỉ kết quả này.
// Ghi sheet: Google Sheets API với quyền Drive đã có của app (drive.rs).
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tokio::sync::oneshot;

const WINDOW: &str = "drl-facebook";
const RESULT_PREFIX: &str = "https://myhome-drl.invalid/r";
const SHEET_ID: &str = "1jpHWTIi8f7V2LgUwqBVpzywAAzr3jLhv1JBEONyFeS8";
const SHEET_RANGE: &str = "Dữ liệu script!A:J";
static WAITER: Mutex<Option<oneshot::Sender<String>>> = Mutex::new(None);

fn facebook_url(raw: &str) -> Result<url::Url, String> {
  let url = url::Url::parse(raw).map_err(|_| "Link Facebook không hợp lệ.".to_string())?;
  let host = url.host_str().unwrap_or_default();
  if url.scheme() == "https" && (host == "facebook.com" || host.ends_with(".facebook.com")) { Ok(url) } else { Err("Chỉ mở link Facebook.".into()) }
}

fn result_of(url: &url::Url) -> Option<String> {
  if !url.as_str().starts_with(RESULT_PREFIX) { return None; }
  Some(url.query_pairs().find(|(key, _)| key == "d").map(|(_, value)| value.into_owned()).unwrap_or_default())
}

fn window(app: &AppHandle) -> Result<tauri::WebviewWindow, String> {
  if let Some(window) = app.get_webview_window(WINDOW) { return Ok(window); }
  let start = facebook_url("https://www.facebook.com/")?;
  WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::External(start))
    .title("MyHome · Facebook (quét sự kiện ĐRL)")
    .inner_size(960.0, 780.0)
    .on_navigation(|url| {
      if let Some(data) = result_of(url) {
        if let Some(sender) = WAITER.lock().ok().and_then(|mut slot| slot.take()) { let _ = sender.send(data); }
        return false;
      }
      true
    })
    .build()
    .map_err(|error| format!("Không mở được cửa sổ Facebook: {error}"))
}

#[tauri::command]
pub async fn drl_scan_page(app: AppHandle, url: String, script: String) -> Result<String, String> {
  let target = facebook_url(&url)?;
  let window = window(&app)?;
  let (sender, receiver) = oneshot::channel();
  *WAITER.lock().map_err(|_| "Lỗi khoá.".to_string())? = Some(sender);
  window.navigate(target.clone()).map_err(|error| error.to_string())?;
  // Chờ trang mới thay trang cũ (tối đa 15 giây), rồi đợi thêm cho dữ liệu bài nạp xong.
  let path = target.path().trim_end_matches('/').to_lowercase();
  for _ in 0..30 {
    tokio::time::sleep(Duration::from_millis(500)).await;
    if let Ok(now) = window.url() { if now.path().trim_end_matches('/').to_lowercase() == path { break; } }
  }
  tokio::time::sleep(Duration::from_millis(2500)).await;
  window.eval(&script).map_err(|error| error.to_string())?;
  match tokio::time::timeout(Duration::from_secs(120), receiver).await {
    Ok(Ok(data)) => Ok(data),
    _ => Err("Trang Facebook không trả kết quả.".into()),
  }
}

#[tauri::command]
pub async fn drl_append_rows(app: AppHandle, rows: Vec<Vec<String>>) -> Result<usize, String> {
  if rows.is_empty() { return Ok(0); }
  if rows.len() > 200 || rows.iter().any(|row| row.len() != 10) { return Err("Dữ liệu ghi sheet không đúng 10 cột.".into()); }
  let token = crate::drive::access_token(&app).await?;
  let mut url = url::Url::parse("https://sheets.googleapis.com/v4/spreadsheets/").map_err(|error| error.to_string())?;
  url.path_segments_mut().map_err(|_| "Sai địa chỉ.".to_string())?.pop_if_empty().push(SHEET_ID).push("values").push(&format!("{SHEET_RANGE}:append"));
  url.query_pairs_mut().append_pair("valueInputOption", "USER_ENTERED").append_pair("insertDataOption", "INSERT_ROWS");
  let response = reqwest::Client::new().post(url).bearer_auth(token).json(&json!({ "values": rows })).send().await.map_err(|error| error.to_string())?;
  let status = response.status();
  let body: Value = response.json().await.unwrap_or(Value::Null);
  if !status.is_success() {
    return Err(format!("Google Sheets báo lỗi: {}", body["error"]["message"].as_str().unwrap_or(status.as_str())));
  }
  Ok(rows.len())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn only_facebook() {
    assert!(facebook_url("https://www.facebook.com/HIUTALK").is_ok());
    assert!(facebook_url("https://facebook.com/reel/123").is_ok());
    assert!(facebook_url("http://www.facebook.com/x").is_err());
    assert!(facebook_url("https://evilfacebook.com/x").is_err());
  }

  #[test]
  fn reads_result() {
    let url = url::Url::parse("https://myhome-drl.invalid/r?d=%7B%22n%22%3A1%7D").unwrap();
    assert_eq!(result_of(&url).as_deref(), Some("{\"n\":1}"));
    assert_eq!(result_of(&url::Url::parse("https://www.facebook.com/").unwrap()), None);
  }
}
