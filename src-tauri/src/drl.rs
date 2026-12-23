// Nút "Cập nhật" sự kiện ĐRL (Admin). Từ 0.6.55 việc quét do tiện ích MyHome trong Cốc Cốc làm, app chỉ đọc file tiện ích xuất ra.
// 0.7.4: bỏ các lệnh cũ (cửa sổ Facebook của app, ghi Google Sheets), không còn chỗ nào gọi.
use serde_json::{json, Value};

// ---- Quét bằng tiện ích MyHome trong Cốc Cốc: tiện ích xuất drl-thuX-HHhMM-DD.MM.YYYY.json vào Tải về ----
const EXTENSION_SCAN_PAGE: &str = "chrome-extension://bpibfbdknfeffjhbbacdplobebgpmfpo/drl.html?auto=1";

fn is_export_name(name: &str) -> bool {
  name.ends_with(".json") && (name.starts_with("drl-") || name.starts_with("myhome-drl-"))
}

// File JSON tiện ích xuất mới nhất trong Tải về: { name, modified (ms), content }; chưa có thì null.
// since (ms): file sửa trước mốc này thì chỉ trả tên + giờ sửa, không đọc nội dung (app gọi mỗi 5 giây lúc chờ quét).
#[tauri::command]
pub async fn drl_latest_export(since: Option<u64>) -> Result<Value, String> {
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
  let ms = modified.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
  if since.is_some_and(|since| ms < since) { return Ok(json!({ "name": name, "modified": ms })); }
  let content = tokio::fs::read_to_string(&path).await.map_err(|error| format!("Không đọc được file {name}: {error}"))?;
  Ok(json!({ "name": name, "modified": ms, "content": content }))
}

// Mở trang quét của tiện ích MyHome trong Cốc Cốc (không có Cốc Cốc thì Chrome), trang tự quét rồi xuất file.
#[tauri::command]
// known: giờ đăng các bài đã lưu của từng CLB (base64url) để tiện ích dừng cuộn khi gặp bài cũ.
pub async fn drl_open_scanner(known: Option<String>) -> Result<String, String> {
  let url = scanner_url(known.as_deref());
  for browser in ["CocCoc", "Google Chrome"] {
    let status = tokio::process::Command::new("open").args(["-a", browser, url.as_str()]).status().await.map_err(|error| error.to_string())?;
    if status.success() { return Ok(browser.to_string()); }
  }
  Err("Không mở được Cốc Cốc hoặc Chrome để quét.".into())
}

// Chỉ nhận chữ, số, - và _ (base64url), tối đa 60 KB; khác thì bỏ (tiện ích quét như cũ).
fn scanner_url(known: Option<&str>) -> String {
  match known {
    Some(value) if !value.is_empty() && value.len() <= 60_000 && value.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') => format!("{EXTENSION_SCAN_PAGE}&known={value}"),
    _ => EXTENSION_SCAN_PAGE.to_string(),
  }
}

#[cfg(test)]
mod tests {
  #[test]
  fn export_names() {
    assert!(super::is_export_name("drl-thu6-14h30-11.12.2026.json"));
    assert!(super::is_export_name("myhome-drl-2026-12-11-1430.json"));
    assert!(!super::is_export_name("drl-thu6.txt"));
    assert!(!super::is_export_name("bao-cao.json"));
  }
  #[test]
  fn scanner_url_only_takes_base64url() {
    assert!(super::scanner_url(Some("eyJ4IjpbMV19")).ends_with("auto=1&known=eyJ4IjpbMV19"));
    assert!(super::scanner_url(Some("a b&c")).ends_with("auto=1"));
    assert!(super::scanner_url(None).ends_with("auto=1"));
  }
}
