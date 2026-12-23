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
// 0.7.16: mở kèm công tắc chạy phía sau (cửa sổ quét bị che vẫn tính là hiện). Công tắc chỉ ăn khi trình duyệt chưa mở;
// Cốc Cốc đang mở sẵn mà không có công tắc thì báo để anh biết phải để cửa sổ quét hiện.
pub async fn drl_open_scanner(known: Option<String>) -> Result<String, String> {
  let url = scanner_url(known.as_deref());
  let running = tokio::process::Command::new("ps").args(["-Ao", "command="]).output().await.map(|out| String::from_utf8_lossy(&out.stdout).to_string()).unwrap_or_default();
  for browser in ["CocCoc", "Google Chrome"] {
    let mut args = vec!["-a", browser, url.as_str(), "--args"];
    args.extend(BACKGROUND_FLAGS);
    let status = tokio::process::Command::new("open").args(&args).status().await.map_err(|error| error.to_string())?;
    if status.success() {
      if browser == "CocCoc" && opened_without_flags(&running) { return Ok("Cốc Cốc (đang mở sẵn, chưa bật quét phía sau: anh để cửa sổ quét hiện, hoặc tắt Cốc Cốc rồi mở bằng biểu tượng \"Cốc Cốc (quét ĐRL)\")".into()); }
      return Ok(browser.to_string());
    }
  }
  Err("Không mở được Cốc Cốc hoặc Chrome để quét.".into())
}

pub const BACKGROUND_FLAGS: [&str; 2] = ["--disable-features=MacWebContentsOcclusion", "--disable-backgrounding-occluded-windows"];

// ps: danh sách lệnh đang chạy. Cốc Cốc đang chạy mà lệnh mở không có công tắc → true.
fn opened_without_flags(ps: &str) -> bool {
  ps.lines().any(|line| line.contains("CocCoc.app/Contents/MacOS/CocCoc") && !line.contains("MacWebContentsOcclusion"))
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
  fn detects_coccoc_without_flags() {
    assert!(super::opened_without_flags("/Applications/CocCoc.app/Contents/MacOS/CocCoc\n"));
    assert!(!super::opened_without_flags("/Applications/CocCoc.app/Contents/MacOS/CocCoc --disable-features=MacWebContentsOcclusion\n"));
    assert!(!super::opened_without_flags("/Applications/CocCoc.app/Contents/Frameworks/x/CocCoc Helper.app/Contents/MacOS/CocCoc Helper --type=gpu\n"));
    assert!(!super::opened_without_flags(""));
  }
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
