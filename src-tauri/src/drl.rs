// Nút "Cập nhật" sự kiện ĐRL (Admin, app Mac): sổ ĐRL trên máy + mở tiện ích MyHome trong Cốc Cốc để quét.
use serde_json::{json, Value};

// ---- Sổ ĐRL trên máy (anh chốt 2026-12-25): ~/MyHome/Điểm rèn luyện/ ----
//   DiemRenLuyen.json : danh sách CLB + mọi bài đã quét (drl-book.js đọc / ghi).
//   Lần quét/         : từng file tiện ích quét ra, tên "16h20 25.12.2026.json".
// Tiện ích chỉ lưu được vào Tải về (drl-thuX-HHhMM-DD.MM.YYYY.json): app chuyển file sang Lần quét.
const EXTENSION_SCAN_PAGE: &str = "chrome-extension://bpibfbdknfeffjhbbacdplobebgpmfpo/drl.html?auto=1";
const BOOK_FILE: &str = "DiemRenLuyen.json";
const SCANS_DIR: &str = "Lần quét";

fn home() -> Result<std::path::PathBuf, String> {
  std::env::var("HOME").map(std::path::PathBuf::from).map_err(|_| "Không tìm thấy thư mục người dùng.".to_string())
}
// local = bản Local (emulator) dùng thư mục riêng, để thử không làm sổ thật tưởng bài đã nhập.
fn book_dir(local: Option<bool>) -> Result<std::path::PathBuf, String> {
  Ok(home()?.join("MyHome").join(if local == Some(true) { "Điểm rèn luyện (Local)" } else { "Điểm rèn luyện" }))
}

fn is_export_name(name: &str) -> bool {
  name.ends_with(".json") && (name.starts_with("drl-") || name.starts_with("myhome-drl-"))
}

// "drl-thu6-14h30-11.12.2026.json" → "14h30 11.12.2026.json"; tên khác giữ nguyên.
fn scan_name(name: &str) -> String {
  let stem = name.trim_end_matches(".json");
  let parts: Vec<&str> = stem.split('-').collect();
  if parts.len() == 4 && parts[0] == "drl" && parts[2].contains('h') && parts[3].matches('.').count() == 2 { return format!("{} {}.json", parts[2], parts[3]); }
  name.to_string()
}

// Tên file / thư mục chỉ được là một tên, không có đường dẫn.
fn plain_name(name: &str) -> bool { !name.is_empty() && !name.contains('/') && !name.contains('\\') && !name.starts_with('.') }

fn modified_ms(meta: &std::fs::Metadata) -> u64 {
  meta.modified().ok().and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0)
}

// Tạo thư mục (có rồi thì thôi), đọc sổ: { dir, book: nội dung hoặc null }.
#[tauri::command]
pub async fn drl_book_read(local: Option<bool>) -> Result<Value, String> {
  let dir = book_dir(local)?;
  tokio::fs::create_dir_all(dir.join(SCANS_DIR)).await.map_err(|error| format!("Không tạo được thư mục {}: {error}", dir.display()))?;
  let book = match tokio::fs::read_to_string(dir.join(BOOK_FILE)).await { Ok(text) => Value::String(text), Err(_) => Value::Null };
  Ok(json!({ "dir": dir.to_string_lossy(), "book": book }))
}

// Ghi sổ: ghi ra file tạm rồi đổi tên (đang ghi mà tắt máy cũng không hỏng sổ cũ); bản trước giữ ở DiemRenLuyen.truoc.json.
#[tauri::command]
pub async fn drl_book_write(content: String, local: Option<bool>) -> Result<(), String> {
  serde_json::from_str::<Value>(&content).map_err(|_| "Sổ ĐRL không phải JSON hợp lệ, không ghi.".to_string())?;
  let dir = book_dir(local)?;
  tokio::fs::create_dir_all(&dir).await.map_err(|error| error.to_string())?;
  let file = dir.join(BOOK_FILE);
  let temp = dir.join(".DiemRenLuyen.dang-ghi.json");
  tokio::fs::write(&temp, content).await.map_err(|error| format!("Không ghi được sổ ĐRL: {error}"))?;
  if tokio::fs::metadata(&file).await.is_ok() { let _ = tokio::fs::copy(&file, dir.join("DiemRenLuyen.truoc.json")).await; }
  tokio::fs::rename(&temp, &file).await.map_err(|error| format!("Không ghi được sổ ĐRL: {error}"))
}

// Chuyển mọi file quét của tiện ích trong Tải về sang Lần quét (bản Local: chép). Trả [{ from, name, modified }] các file vừa chuyển.
#[tauri::command]
pub async fn drl_collect_downloads(local: Option<bool>) -> Result<Value, String> {
  let downloads = home()?.join("Downloads");
  let target = book_dir(local)?.join(SCANS_DIR);
  tokio::fs::create_dir_all(&target).await.map_err(|error| error.to_string())?;
  let mut moved = vec![];
  let mut entries = tokio::fs::read_dir(&downloads).await.map_err(|error| format!("Không đọc được thư mục Tải về: {error}"))?;
  while let Ok(Some(entry)) = entries.next_entry().await {
    let from = entry.file_name().to_string_lossy().to_string();
    if !is_export_name(&from) { continue; }
    let Ok(meta) = entry.metadata().await else { continue };
    if !meta.is_file() || meta.len() > 50_000_000 { continue; }
    let modified = modified_ms(&meta);
    let base = scan_name(&from);
    // Bản Local chỉ CHÉP (file thật để lại Tải về cho bản chính thức nhập); file đã chép rồi thì bỏ qua.
    if local == Some(true) {
      if tokio::fs::metadata(target.join(&base)).await.is_ok() { continue; }
      tokio::fs::copy(entry.path(), target.join(&base)).await.map_err(|error| format!("Không chép được {from}: {error}"))?;
      moved.push(json!({ "from": from, "name": base, "modified": modified }));
      continue;
    }
    let mut name = base.clone();
    let mut n = 2;
    while tokio::fs::metadata(target.join(&name)).await.is_ok() { name = format!("{} ({n}).json", base.trim_end_matches(".json")); n += 1; }
    if tokio::fs::rename(entry.path(), target.join(&name)).await.is_err() {
      // Khác ổ đĩa: chép rồi xoá bản trong Tải về.
      tokio::fs::copy(entry.path(), target.join(&name)).await.map_err(|error| format!("Không chuyển được {from}: {error}"))?;
      let _ = tokio::fs::remove_file(entry.path()).await;
    }
    moved.push(json!({ "from": from, "name": name, "modified": modified }));
  }
  Ok(Value::Array(moved))
}

// Các file trong Lần quét: [{ name, modified }].
#[tauri::command]
pub async fn drl_scan_files(local: Option<bool>) -> Result<Value, String> {
  let dir = book_dir(local)?.join(SCANS_DIR);
  let mut out = vec![];
  let Ok(mut entries) = tokio::fs::read_dir(&dir).await else { return Ok(Value::Array(out)) };
  while let Ok(Some(entry)) = entries.next_entry().await {
    let name = entry.file_name().to_string_lossy().to_string();
    if !name.ends_with(".json") || name.starts_with('.') { continue; }
    let Ok(meta) = entry.metadata().await else { continue };
    out.push(json!({ "name": name, "modified": modified_ms(&meta) }));
  }
  Ok(Value::Array(out))
}

#[tauri::command]
pub async fn drl_scan_read(name: String, local: Option<bool>) -> Result<String, String> {
  if !plain_name(&name) { return Err("Tên file quét không hợp lệ.".into()); }
  tokio::fs::read_to_string(book_dir(local)?.join(SCANS_DIR).join(&name)).await.map_err(|error| format!("Không đọc được file {name}: {error}"))
}

// Mở trang quét của tiện ích MyHome trong Cốc Cốc (không có Cốc Cốc thì Chrome), trang tự quét rồi xuất file.
#[tauri::command]
// job: danh sách CLB + giờ đăng các bài đã có của từng CLB (base64url JSON, drl-book.js scanJob).
// 0.7.16: mở kèm công tắc chạy phía sau (cửa sổ quét bị che vẫn tính là hiện). Công tắc chỉ ăn khi trình duyệt chưa mở;
// Cốc Cốc đang mở sẵn mà không có công tắc thì báo để anh biết phải để cửa sổ quét hiện.
pub async fn drl_open_scanner(job: Option<String>) -> Result<String, String> {
  let url = scanner_url(job.as_deref());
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

// Chỉ nhận chữ, số, - và _ (base64url), tối đa 60 KB; khác thì bỏ (trang quét báo phải mở từ app).
fn scanner_url(job: Option<&str>) -> String {
  match job {
    Some(value) if !value.is_empty() && value.len() <= 60_000 && value.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_') => format!("{EXTENSION_SCAN_PAGE}&job={value}"),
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
  fn scan_names() {
    assert_eq!(super::scan_name("drl-thu6-14h30-11.12.2026.json"), "14h30 11.12.2026.json");
    assert_eq!(super::scan_name("drl-cn-00h05-13.12.2026.json"), "00h05 13.12.2026.json");
    assert_eq!(super::scan_name("myhome-drl-2026-12-11-1430.json"), "myhome-drl-2026-12-11-1430.json");
    assert!(super::plain_name("14h30 11.12.2026.json"));
    assert!(!super::plain_name("../x.json")); assert!(!super::plain_name(".an.json")); assert!(!super::plain_name(""));
  }
  #[test]
  fn scanner_url_only_takes_base64url() {
    assert!(super::scanner_url(Some("eyJ4IjpbMV19")).ends_with("auto=1&job=eyJ4IjpbMV19"));
    assert!(super::scanner_url(Some("a b&c")).ends_with("auto=1"));
    assert!(super::scanner_url(None).ends_with("auto=1"));
  }
}
