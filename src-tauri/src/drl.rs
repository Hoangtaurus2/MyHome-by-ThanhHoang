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
  // Script tự xong trong ~30 giây; quá 60 giây coi như trang không trả lời (đừng chờ lâu).
  match tokio::time::timeout(Duration::from_secs(60), receiver).await {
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

// Quét kiểu mới: ghi tiếp vào trang tính `tab` (vd trang của 1 CLB, tên = STT). Chưa có trang thì tạo, ghi hàng tiêu đề `header`.
fn sheet_range(tab: &str, cells: &str) -> String { format!("'{}'!{cells}", tab.replace('\'', "''")) }

#[tauri::command]
pub async fn drl_write_tab(app: AppHandle, tab: String, header: Vec<String>, rows: Vec<Vec<String>>) -> Result<usize, String> {
  let tab = tab.trim().to_string();
  if tab.is_empty() || tab.chars().count() > 60 || header.is_empty() || header.len() > 20 || rows.len() > 500 || rows.iter().any(|row| row.len() != header.len()) {
    return Err("Dữ liệu ghi sheet không hợp lệ.".into());
  }
  let token = crate::drive::access_token(&app).await?;
  let client = reqwest::Client::new();
  let base = format!("https://sheets.googleapis.com/v4/spreadsheets/{SHEET_ID}");
  let check = |status: reqwest::StatusCode, body: &Value| if status.is_success() { Ok(()) } else { Err(format!("Google Sheets báo lỗi: {}", body["error"]["message"].as_str().unwrap_or(status.as_str()))) };
  let response = client.get(&base).query(&[("fields", "sheets.properties.title")]).bearer_auth(&token).send().await.map_err(|error| error.to_string())?;
  let status = response.status(); let body: Value = response.json().await.unwrap_or(Value::Null); check(status, &body)?;
  let exists = body["sheets"].as_array().map(|sheets| sheets.iter().any(|sheet| sheet["properties"]["title"].as_str() == Some(tab.as_str()))).unwrap_or(false);
  if !exists {
    let response = client.post(format!("{base}:batchUpdate")).bearer_auth(&token).json(&json!({ "requests": [{ "addSheet": { "properties": { "title": tab, "gridProperties": { "frozenRowCount": 1 } } } }] })).send().await.map_err(|error| error.to_string())?;
    let status = response.status(); let body: Value = response.json().await.unwrap_or(Value::Null); check(status, &body)?;
    let mut url = url::Url::parse(&format!("{base}/values/")).map_err(|error| error.to_string())?;
    url.path_segments_mut().map_err(|_| "Sai địa chỉ.".to_string())?.pop_if_empty().push(&sheet_range(&tab, "A1"));
    url.query_pairs_mut().append_pair("valueInputOption", "RAW");
    let response = client.put(url).bearer_auth(&token).json(&json!({ "values": [header] })).send().await.map_err(|error| error.to_string())?;
    let status = response.status(); let body: Value = response.json().await.unwrap_or(Value::Null); check(status, &body)?;
  }
  if rows.is_empty() { return Ok(0); }
  let mut url = url::Url::parse(&format!("{base}/values/")).map_err(|error| error.to_string())?;
  url.path_segments_mut().map_err(|_| "Sai địa chỉ.".to_string())?.pop_if_empty().push(&format!("{}:append", sheet_range(&tab, "A:A")));
  // RAW: giữ nguyên chữ (giờ đăng "10/12/2026 12:01:09", số điểm "-5") không để Google tự đổi kiểu.
  url.query_pairs_mut().append_pair("valueInputOption", "RAW").append_pair("insertDataOption", "INSERT_ROWS");
  let response = client.post(url).bearer_auth(&token).json(&json!({ "values": rows })).send().await.map_err(|error| error.to_string())?;
  let status = response.status(); let body: Value = response.json().await.unwrap_or(Value::Null); check(status, &body)?;
  Ok(rows.len())
}

// Chỉnh sự kiện (bánh răng Admin): ghi thẳng vào các dòng có "Link bài" trùng `links` (bài gốc + bài chia sẻ cùng nhóm).
// fields: tên cột tiêu đề → giá trị; cột chưa có (vd "Cách tính") thì thêm ở cuối hàng tiêu đề.
const DATA_SHEET: &str = "Sự kiện ĐRL";

fn column_letter(index: usize) -> String {
  let mut n = index + 1;
  let mut out = String::new();
  while n > 0 { let rem = (n - 1) % 26; out.insert(0, (b'A' + rem as u8) as char); n = (n - 1) / 26; }
  out
}

fn plan_updates(rows: &[Vec<String>], links: &[String], fields: &[(String, String)]) -> Result<(Vec<(String, String)>, usize), String> {
  let header = rows.first().ok_or("Sheet chưa có hàng tiêu đề.")?;
  let find = |name: &str| header.iter().position(|cell| cell.trim().to_lowercase() == name.trim().to_lowercase());
  let link_col = find("Link bài").ok_or("Sheet không có cột \"Link bài\".")?;
  let mut updates = Vec::new();
  let mut next = header.len();
  let mut columns = Vec::new();
  for (name, value) in fields {
    let col = match find(name) { Some(col) => col, None => { updates.push((sheet_range(DATA_SHEET, &format!("{}1", column_letter(next))), name.clone())); next += 1; next - 1 } };
    columns.push((col, value.clone()));
  }
  let wanted: Vec<&str> = links.iter().map(|link| link.trim()).filter(|link| !link.is_empty()).collect();
  let mut matched = 0;
  for (index, row) in rows.iter().enumerate().skip(1) {
    let link = row.get(link_col).map(|cell| cell.trim()).unwrap_or_default();
    if link.is_empty() || !wanted.contains(&link) { continue; }
    matched += 1;
    for (col, value) in &columns { updates.push((sheet_range(DATA_SHEET, &format!("{}{}", column_letter(*col), index + 1)), value.clone())); }
  }
  if matched == 0 { return Err("Không tìm thấy dòng của sự kiện này trong sheet (theo Link bài).".into()); }
  Ok((updates, matched))
}

#[tauri::command]
pub async fn drl_update_row(app: AppHandle, links: Vec<String>, fields: Vec<(String, String)>) -> Result<usize, String> {
  if links.is_empty() || links.len() > 20 || fields.is_empty() || fields.len() > 12 { return Err("Dữ liệu chỉnh sự kiện không hợp lệ.".into()); }
  let token = crate::drive::access_token(&app).await?;
  let client = reqwest::Client::new();
  let mut url = url::Url::parse("https://sheets.googleapis.com/v4/spreadsheets/").map_err(|error| error.to_string())?;
  url.path_segments_mut().map_err(|_| "Sai địa chỉ.".to_string())?.pop_if_empty().push(SHEET_ID).push("values").push(&sheet_range(DATA_SHEET, "A1:Z"));
  let response = client.get(url).bearer_auth(&token).send().await.map_err(|error| error.to_string())?;
  let status = response.status();
  let body: Value = response.json().await.unwrap_or(Value::Null);
  if !status.is_success() { return Err(format!("Google Sheets báo lỗi: {}", body["error"]["message"].as_str().unwrap_or(status.as_str()))); }
  let rows: Vec<Vec<String>> = body["values"].as_array().map(|rows| rows.iter().map(|row| row.as_array().map(|cells| cells.iter().map(|cell| cell.as_str().unwrap_or_default().to_string()).collect()).unwrap_or_default()).collect()).unwrap_or_default();
  let (updates, matched) = plan_updates(&rows, &links, &fields)?;
  let url = format!("https://sheets.googleapis.com/v4/spreadsheets/{SHEET_ID}/values:batchUpdate");
  let data: Vec<Value> = updates.iter().map(|(range, value)| json!({ "range": range, "values": [[value]] })).collect();
  let response = client.post(url).bearer_auth(&token).json(&json!({ "valueInputOption": "USER_ENTERED", "data": data })).send().await.map_err(|error| error.to_string())?;
  let status = response.status();
  let body: Value = response.json().await.unwrap_or(Value::Null);
  if !status.is_success() { return Err(format!("Google Sheets báo lỗi: {}", body["error"]["message"].as_str().unwrap_or(status.as_str()))); }
  Ok(matched)
}

// ---- Quét bằng tiện ích MyHome trong Cốc Cốc: tiện ích xuất drl-thuX-HHhMM-DD.MM.YYYY.json vào Tải về ----
const EXTENSION_SCAN_PAGE: &str = "chrome-extension://bpibfbdknfeffjhbbacdplobebgpmfpo/drl.html?auto=1";

fn is_export_name(name: &str) -> bool {
  name.ends_with(".json") && (name.starts_with("drl-") || name.starts_with("myhome-drl-"))
}

// File JSON tiện ích xuất mới nhất trong Tải về: { name, modified (ms), content }; chưa có thì null.
#[tauri::command]
pub async fn drl_latest_export() -> Result<Value, String> {
  let home = std::env::var("HOME").map_err(|_| "Không tìm thấy thư mục người dùng.".to_string())?;
  let dir = std::path::Path::new(&home).join("Downloads");
  let mut best: Option<(std::time::SystemTime, std::path::PathBuf, String)> = None;
  let mut entries = tokio::fs::read_dir(&dir).await.map_err(|error| format!("Không đọc được thư mục Tải về: {error}"))?;
  while let Ok(Some(entry)) = entries.next_entry().await {
    let name = entry.file_name().to_string_lossy().to_string();
    if !is_export_name(&name) { continue; }
    let Ok(meta) = entry.metadata().await else { continue };
    let Ok(modified) = meta.modified() else { continue };
    if meta.len() > 20_000_000 { continue; }
    if best.as_ref().map_or(true, |(time, _, _)| modified > *time) { best = Some((modified, entry.path(), name)); }
  }
  let Some((modified, path, name)) = best else { return Ok(Value::Null) };
  let content = tokio::fs::read_to_string(&path).await.map_err(|error| format!("Không đọc được file {name}: {error}"))?;
  let ms = modified.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
  Ok(json!({ "name": name, "modified": ms, "content": content }))
}

// Mở trang quét của tiện ích MyHome trong Cốc Cốc (không có Cốc Cốc thì Chrome), trang tự quét rồi xuất file.
#[tauri::command]
pub async fn drl_open_scanner() -> Result<String, String> {
  for browser in ["CocCoc", "Google Chrome"] {
    let status = tokio::process::Command::new("open").args(["-a", browser, EXTENSION_SCAN_PAGE]).status().await.map_err(|error| error.to_string())?;
    if status.success() { return Ok(browser.to_string()); }
  }
  Err("Không mở được Cốc Cốc hoặc Chrome để quét.".into())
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
  fn quoted_tab_range() {
    assert_eq!(sheet_range("12", "A1"), "'12'!A1");
    assert_eq!(sheet_range("CLB's", "A:A"), "'CLB''s'!A:A");
  }

  #[test]
  fn plans_row_updates() {
    let rows = vec![
      vec!["Ngày quét".into(), "CLB".into(), "Link bài".into(), "Số điểm".into()],
      vec!["".into(), "A".into(), "https://x/1".into(), "-5".into()],
      vec!["".into(), "B".into(), "https://x/2".into(), "3".into()],
      vec!["".into(), "C".into(), " https://x/1 ".into(), "-5".into()],
    ];
    let (updates, matched) = plan_updates(&rows, &["https://x/1".into()], &[("Số điểm".into(), "-3".into()), ("Cách tính".into(), "Trừ nếu không tham gia".into())]).unwrap();
    assert_eq!(matched, 2);
    assert!(updates.contains(&("'Sự kiện ĐRL'!E1".into(), "Cách tính".into())));
    assert!(updates.contains(&("'Sự kiện ĐRL'!D2".into(), "-3".into())));
    assert!(updates.contains(&("'Sự kiện ĐRL'!E4".into(), "Trừ nếu không tham gia".into())));
    assert!(!updates.iter().any(|(range, _)| range.ends_with("D3")));
    assert!(plan_updates(&rows, &["https://x/9".into()], &[("Số điểm".into(), "1".into())]).is_err());
    assert_eq!(column_letter(0), "A"); assert_eq!(column_letter(10), "K"); assert_eq!(column_letter(26), "AA");
  }

  #[test]
  fn reads_result() {
    let url = url::Url::parse("https://myhome-drl.invalid/r?d=%7B%22n%22%3A1%7D").unwrap();
    assert_eq!(result_of(&url).as_deref(), Some("{\"n\":1}"));
    assert_eq!(result_of(&url::Url::parse("https://www.facebook.com/").unwrap()), None);
  }

  #[test]
  fn export_names() {
    assert!(super::is_export_name("drl-thu6-14h30-11.12.2026.json"));
    assert!(super::is_export_name("myhome-drl-2026-12-11-1430.json"));
    assert!(!super::is_export_name("drl-thu6.txt"));
    assert!(!super::is_export_name("bao-cao.json"));
  }
}
