// Soạn bài: tải file Slide đã gán về máy và nhờ Claude Code (đã đăng nhập trên Mac) xử lý từng chặng.
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::process::Stdio;
use std::time::Duration;
use tokio::io::AsyncWriteExt;
use tokio::process::Command;

const CLAUDE_TIMEOUT: Duration = Duration::from_secs(20 * 60);

fn cache_dir() -> Result<PathBuf, String> {
  let home = std::env::var("HOME").map_err(|error| error.to_string())?;
  let dir = PathBuf::from(home).join("Library/Caches/myhome/soan-bai");
  std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
  Ok(dir)
}

// Chỉ tải từ Google Drive/Docs; trang HTML trả về nghĩa là file chưa chia sẻ hoặc Drive đòi xác nhận.
fn allowed(url: &url::Url) -> bool {
  url.scheme() == "https" && matches!(url.host_str(), Some("drive.google.com" | "docs.google.com"))
}

// Drive hay trả "application/octet-stream" nên xem thêm mấy byte đầu của file.
fn extension(content_type: &str, head: &[u8]) -> Option<&'static str> {
  match content_type.split(';').next().unwrap_or("").trim() {
    "application/pdf" => Some("pdf"),
    "application/vnd.openxmlformats-officedocument.presentationml.presentation" => Some("pptx"),
    "application/vnd.ms-powerpoint" => Some("ppt"),
    "text/html" => None,
    _ if head.starts_with(b"%PDF") => Some("pdf"),
    _ if head.starts_with(b"PK\x03\x04") => Some("pptx"),
    _ if head.starts_with(&[0xD0, 0xCF, 0x11, 0xE0]) => Some("ppt"),
    _ => None,
  }
}

#[tauri::command]
pub async fn lesson_fetch_slide(url: String) -> Result<String, String> {
  let parsed = url::Url::parse(&url).map_err(|_| "Link tải slide không hợp lệ.".to_string())?;
  if !allowed(&parsed) {
    return Err("Chỉ tải được slide từ Google Drive.".into());
  }
  let response = reqwest::Client::new().get(parsed).send().await.map_err(|error| error.to_string())?;
  if !response.status().is_success() {
    return Err(format!("Drive trả lỗi {} khi tải slide.", response.status().as_u16()));
  }
  let kind = response.headers().get(reqwest::header::CONTENT_TYPE).and_then(|value| value.to_str().ok()).unwrap_or("").to_string();
  let bytes = response.bytes().await.map_err(|error| error.to_string())?;
  let ext = extension(&kind, &bytes).ok_or("Không tải được file slide: hãy chia sẻ file ở chế độ \"Bất kỳ ai có đường liên kết\".")?;
  let name = format!("{:x}", Sha256::digest(url.as_bytes()));
  let target = cache_dir()?.join(format!("{}.{ext}", &name[..16]));
  tokio::fs::write(&target, &bytes).await.map_err(|error| error.to_string())?;
  Ok(target.to_string_lossy().into_owned())
}

const DATALAB_URL: &str = "https://www.datalab.to/api/v1/convert";
// Cloudflare của DataLab chặn yêu cầu không có User-Agent trình duyệt (lỗi 403 1010).
const BROWSER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36";
const DATALAB_TIMEOUT: Duration = Duration::from_secs(15 * 60);

// Các key anh nhập trong menu tài khoản, mỗi dòng một key, cất ở ~/.config/myhome/datalab.key (quyền 600);
// không trả nguyên key về web, không lưu vào code. Key 1 hết lượt/bị từ chối thì tự chuyển sang key 2, 3…
fn datalab_key_path() -> Result<PathBuf, String> {
  let home = std::env::var("HOME").map_err(|error| error.to_string())?;
  Ok(PathBuf::from(home).join(".config/myhome/datalab.key"))
}

fn datalab_keys() -> Vec<String> {
  let Ok(path) = datalab_key_path() else { return Vec::new() };
  std::fs::read_to_string(path).unwrap_or_default().lines().map(str::trim).filter(|line| !line.is_empty()).map(str::to_string).collect()
}

fn write_datalab_keys(keys: &[String]) -> Result<(), String> {
  use std::io::Write;
  use std::os::unix::fs::OpenOptionsExt;
  let path = datalab_key_path()?;
  if let Some(dir) = path.parent() {
    std::fs::create_dir_all(dir).map_err(|error| error.to_string())?;
  }
  let mut file = std::fs::OpenOptions::new().write(true).create(true).truncate(true).mode(0o600).open(&path).map_err(|error| error.to_string())?;
  file.write_all(keys.join("\n").as_bytes()).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn lesson_datalab_key_saved() -> bool {
  !datalab_keys().is_empty()
}

// Chỉ trả 4 kí tự cuối của từng key để anh nhận ra key nào.
#[tauri::command]
pub fn lesson_datalab_keys() -> Vec<String> {
  datalab_keys().iter().map(|key| { let tail: String = key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect(); format!("…{tail}") }).collect()
}

// Thêm key vào cuối danh sách (trùng thì bỏ qua).
#[tauri::command]
pub fn lesson_save_datalab_key(key: String) -> Result<(), String> {
  let key = key.trim().to_string();
  if key.is_empty() || key.chars().any(char::is_whitespace) {
    return Err("Key DataLab không hợp lệ.".into());
  }
  let mut keys = datalab_keys();
  if !keys.contains(&key) { keys.push(key); }
  write_datalab_keys(&keys)
}

#[tauri::command]
pub fn lesson_remove_datalab_key(index: usize) -> Result<(), String> {
  let mut keys = datalab_keys();
  if index >= keys.len() { return Err("Không tìm thấy key này.".into()); }
  keys.remove(index);
  write_datalab_keys(&keys)
}

#[tauri::command]
pub fn lesson_move_datalab_key(index: usize, up: bool) -> Result<(), String> {
  let mut keys = datalab_keys();
  let target = if up { index.checked_sub(1) } else { Some(index + 1) };
  match target { Some(target) if index < keys.len() && target < keys.len() => keys.swap(index, target), _ => return Ok(()) }
  write_datalab_keys(&keys)
}

// Mỗi lần thử key phải dựng lại form (form chỉ gửi được một lần).
fn form_for(bytes: &[u8], name: &str, mime: &str) -> Result<reqwest::multipart::Form, String> {
  Ok(reqwest::multipart::Form::new()
    .text("output_format", "markdown")
    // Theo cấu hình anh chọn trên DataLab (2026-11-04): hợp nhất nội dung giữa các trang, tắt chú thích hình,
    // tắt trích xuất hình; không giữ đầu/chân trang, không trích liên kết.
    // Có phân trang (2026-11-07): mỗi trang mở đầu bằng "{N}-----", app đổi thành "[Slide N]" để chặng 2 ghi nguồn slide.
    .text("mode", "balanced")
    .text("merge_cross_page", "true")
    .text("disable_image_captions", "true")
    // DataLab vẫn có lúc chèn mô tả hình (B1 Neuron 2026-11-07): bọc chú thích vào <!-- --> để app cắt bỏ (lesson-builder.js).
    .text("fence_synthetic_captions", "true")
    .text("disable_image_extraction", "true")
    .text("paginate", "true")
    // Không dùng bản cũ trong bộ nhớ đệm (có thể làm từ cấu hình còn chú thích hình); DataLab vẫn tính tiền mỗi lần gửi.
    .text("skip_cache", "true")
    .part("file", reqwest::multipart::Part::bytes(bytes.to_vec()).file_name(name.to_string()).mime_str(mime).map_err(|error| error.to_string())?))
}

// Đọc slide bằng DataLab (chỉ lấy chữ, không mô tả hình), chỉ nhận file đã tải vào thư mục Soạn bài.
#[tauri::command]
pub async fn lesson_datalab(file: String) -> Result<String, String> {
  let path = PathBuf::from(&file);
  let dir = cache_dir()?;
  if path.parent() != Some(dir.as_path()) {
    return Err("File slide không nằm trong thư mục Soạn bài.".into());
  }
  let name = path.file_name().and_then(|name| name.to_str()).unwrap_or("slide").to_string();
  let bytes = tokio::fs::read(&path).await.map_err(|error| error.to_string())?;
  // DataLab xét loại file theo MIME của phần đính kèm; để trống thì báo 400 "Invalid file type".
  let mime = mime_for(path.extension().and_then(|ext| ext.to_str()).unwrap_or("")).ok_or("Chỉ đọc được file PDF hoặc PowerPoint.")?;
  let keys = datalab_keys();
  if keys.is_empty() {
    return Err("Chưa có key DataLab. Anh thêm key ở menu Tài khoản › Key DataLab.".into());
  }
  let client = reqwest::Client::builder().user_agent(BROWSER_AGENT).build().map_err(|error| error.to_string())?;
  // Thử lần lượt từng key: key hết lượt/hết tiền/không hợp lệ (401, 402, 403, 429) thì chuyển key kế tiếp.
  let mut submit = serde_json::Value::Null;
  let mut used = None;
  let mut errors = Vec::new();
  for (index, candidate) in keys.iter().enumerate() {
    let form = form_for(&bytes, &name, mime)?;
    let response = client.post(DATALAB_URL).header("X-Api-Key", candidate).multipart(form).send().await.map_err(|error| error.to_string())?;
    let status = response.status();
    let body: serde_json::Value = response.json().await.unwrap_or_default();
    if status.is_success() { submit = body; used = Some(candidate.clone()); break; }
    let detail = body["detail"].as_str().unwrap_or("").to_string();
    errors.push(format!("key {} ({}): {detail}", index + 1, status.as_u16()));
    if !matches!(status.as_u16(), 401 | 402 | 403 | 429) { break; }
  }
  let key = used.ok_or_else(|| format!("DataLab từ chối mọi key: {}", errors.join("; ")))?;
  let check = submit["request_check_url"].as_str().ok_or("DataLab không trả link theo dõi.")?.to_string();
  let started = std::time::Instant::now();
  loop {
    tokio::time::sleep(Duration::from_secs(3)).await;
    if started.elapsed() > DATALAB_TIMEOUT {
      return Err("DataLab chạy quá 15 phút nên em dừng lại.".into());
    }
    let data: serde_json::Value = client.get(&check).header("X-Api-Key", &key).send().await
      .map_err(|error| error.to_string())?.json().await.map_err(|error| error.to_string())?;
    if data["success"] == serde_json::Value::Bool(false) {
      return Err(format!("DataLab báo lỗi: {}", data["error"].as_str().unwrap_or("không rõ")));
    }
    if data["status"] == "complete" {
      if let Some(text) = data["markdown"].as_str().filter(|text| !text.trim().is_empty()) {
        return Ok(text.to_string());
      }
      // Kết quả lớn có thể không trả kèm mà để ở result_url (tải không cần key).
      let url = data["result_url"].as_str().ok_or("DataLab trả về bản trống.")?;
      let result: serde_json::Value = client.get(url).send().await.map_err(|error| error.to_string())?.json().await.map_err(|error| error.to_string())?;
      return result["markdown"].as_str().filter(|text| !text.trim().is_empty()).map(str::to_string).ok_or("DataLab trả về bản trống.".into());
    }
  }
}

fn mime_for(ext: &str) -> Option<&'static str> {
  match ext {
    "pdf" => Some("application/pdf"),
    "pptx" => Some("application/vnd.openxmlformats-officedocument.presentationml.presentation"),
    "ppt" => Some("application/vnd.ms-powerpoint"),
    _ => None,
  }
}

fn claude_binary() -> Result<PathBuf, String> {
  let home = std::env::var("HOME").unwrap_or_default();
  [format!("{home}/.local/bin/claude"), "/opt/homebrew/bin/claude".into(), "/usr/local/bin/claude".into()]
    .into_iter()
    .map(PathBuf::from)
    .find(|path| path.exists())
    .ok_or("Không thấy Claude Code trên máy (lệnh claude).".into())
}

// Lời nhắc ngắn thay cho lời nhắc mặc định rất dài của Claude Code.
const CLAUDE_SYSTEM: &str = "Bạn biên tập tài liệu học tập tiếng Việt cho sinh viên. Làm đúng yêu cầu, chỉ trả về nội dung được yêu cầu, không giải thích thêm.";

// Mọi nội dung đã nằm trong lời nhắc (đi qua stdin) nên chạy gọn: không công cụ, không MCP, không cài đặt/plugin,
// không lưu phiên. Bỏ phần nạp sẵn này giảm từ khoảng 44 nghìn xuống dưới 1 nghìn token mỗi lần gọi.
const CLAUDE_ARGS: [&str; 12] = [
  "-p", "--output-format", "text", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--system-prompt", CLAUDE_SYSTEM, "--disable-slash-commands",
];

const CLAUDE_MODELS: [&str; 3] = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"];

#[tauri::command]
pub async fn lesson_claude(prompt: String, model: Option<String>) -> Result<String, String> {
  let dir = cache_dir()?;
  // Chỉ nhận model trong danh sách; không gửi thì dùng Sonnet 5.5.
  let model = model.unwrap_or_else(|| CLAUDE_MODELS[1].into());
  if !CLAUDE_MODELS.contains(&model.as_str()) {
    return Err(format!("Model không hợp lệ: {model}"));
  }
  let mut child = Command::new(claude_binary()?)
    .args(CLAUDE_ARGS)
    .args(["--model", model.as_str()])
    .current_dir(&dir)
    .stdin(Stdio::piped())
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .kill_on_drop(true)
    .spawn()
    .map_err(|error| format!("Không chạy được Claude: {error}"))?;
  let mut stdin = child.stdin.take().ok_or("Không gửi được lời nhắc cho Claude.")?;
  stdin.write_all(prompt.as_bytes()).await.map_err(|error| error.to_string())?;
  drop(stdin);
  let output = tokio::time::timeout(CLAUDE_TIMEOUT, child.wait_with_output())
    .await
    .map_err(|_| "Claude chạy quá 20 phút nên em dừng lại.".to_string())?
    .map_err(|error| error.to_string())?;
  let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
  if !output.status.success() || text.is_empty() {
    let detail = String::from_utf8_lossy(&output.stderr).trim().chars().take(300).collect::<String>();
    return Err(format!("Claude báo lỗi: {}", if detail.is_empty() { text } else { detail }));
  }
  Ok(text)
}

// Phòng tập (Admin, app Mac): Claude soạn câu hỏi từ chữ và/hoặc ảnh. Ảnh gửi kèm dạng base64 nên dùng
// --input-format stream-json (đầu ra cũng phải là stream-json, lấy dòng "result").
fn practice_message(prompt: &str, images: &[String]) -> Result<String, String> {
  let mut content = Vec::new();
  for image in images {
    let (head, data) = image.split_once(',').ok_or("Ảnh không hợp lệ.")?;
    let media = head.strip_prefix("data:").and_then(|rest| rest.strip_suffix(";base64")).ok_or("Ảnh không hợp lệ.")?;
    if !matches!(media, "image/jpeg" | "image/png" | "image/webp" | "image/gif") {
      return Err(format!("Claude không đọc được loại ảnh {media}."));
    }
    content.push(serde_json::json!({ "type": "image", "source": { "type": "base64", "media_type": media, "data": data } }));
  }
  content.push(serde_json::json!({ "type": "text", "text": prompt }));
  Ok(serde_json::json!({ "type": "user", "message": { "role": "user", "content": content } }).to_string())
}

fn practice_result(stdout: &str) -> Result<String, String> {
  let result = stdout
    .lines()
    .filter_map(|line| serde_json::from_str::<serde_json::Value>(line).ok())
    .find(|value| value["type"] == "result")
    .ok_or("Claude không trả kết quả.")?;
  let text = result["result"].as_str().unwrap_or("").trim().to_string();
  if result["is_error"] == serde_json::Value::Bool(true) || text.is_empty() {
    return Err(format!("Claude báo lỗi: {}", if text.is_empty() { "không rõ" } else { &text }));
  }
  Ok(text)
}

#[tauri::command]
pub async fn practice_claude(prompt: String, images: Vec<String>, model: Option<String>) -> Result<String, String> {
  let dir = cache_dir()?;
  let model = model.unwrap_or_else(|| CLAUDE_MODELS[1].into());
  if !CLAUDE_MODELS.contains(&model.as_str()) {
    return Err(format!("Model không hợp lệ: {model}"));
  }
  let message = practice_message(&prompt, &images)?;
  let mut child = Command::new(claude_binary()?)
    .args(["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"])
    .args(&CLAUDE_ARGS[3..]) // bỏ "-p --output-format text" của Soạn bài, giữ phần chạy gọn
    .args(["--model", model.as_str()])
    .current_dir(&dir)
    .stdin(Stdio::piped())
    .stdout(Stdio::piped())
    .stderr(Stdio::piped())
    .kill_on_drop(true)
    .spawn()
    .map_err(|error| format!("Không chạy được Claude: {error}"))?;
  let mut stdin = child.stdin.take().ok_or("Không gửi được lời nhắc cho Claude.")?;
  stdin.write_all(message.as_bytes()).await.map_err(|error| error.to_string())?;
  stdin.write_all(b"\n").await.map_err(|error| error.to_string())?;
  drop(stdin);
  let output = tokio::time::timeout(CLAUDE_TIMEOUT, child.wait_with_output())
    .await
    .map_err(|_| "Claude chạy quá 20 phút nên em dừng lại.".to_string())?
    .map_err(|error| error.to_string())?;
  practice_result(&String::from_utf8_lossy(&output.stdout)).map_err(|error| {
    let detail = String::from_utf8_lossy(&output.stderr).trim().chars().take(300).collect::<String>();
    if detail.is_empty() { error } else { format!("{error} {detail}") }
  })
}

// HEIC, RAW, PDF (trang đầu)… trình duyệt không đọc được: nhờ sips của macOS đổi sang JPEG.
const PRACTICE_IMAGE_TYPES: [&str; 14] = ["heic", "heif", "pdf", "dng", "cr2", "cr3", "nef", "arw", "raf", "orf", "rw2", "tif", "tiff", "bmp"];

#[tauri::command]
pub async fn practice_image(ext: String, data: String) -> Result<String, String> {
  use base64::Engine;
  let ext = ext.to_lowercase();
  if !PRACTICE_IMAGE_TYPES.contains(&ext.as_str()) {
    return Err(format!("Chưa đọc được file .{ext}."));
  }
  let bytes = base64::engine::general_purpose::STANDARD.decode(data).map_err(|error| error.to_string())?;
  let dir = cache_dir()?;
  let input = dir.join(format!("phong-tap-anh.{ext}"));
  let output = dir.join("phong-tap-anh.jpg");
  std::fs::write(&input, bytes).map_err(|error| error.to_string())?;
  let _ = std::fs::remove_file(&output);
  // PDF mặc định chỉ ra 72 dpi (nhòe): -Z 2400 cho sips vẽ trang ở độ phân giải cao. Ảnh khác giữ nguyên cỡ (không phóng to).
  let mut sips = Command::new("/usr/bin/sips");
  sips.args(["-s", "format", "jpeg", "-s", "formatOptions", "92"]);
  if ext == "pdf" {
    sips.args(["-Z", "2400"]);
  }
  let done = sips
    .arg(&input)
    .arg("--out")
    .arg(&output)
    .output()
    .await
    .map_err(|error| error.to_string())?;
  let _ = std::fs::remove_file(&input);
  if !done.status.success() || !output.exists() {
    return Err("Máy không đổi được file này sang ảnh.".into());
  }
  let jpeg = std::fs::read(&output).map_err(|error| error.to_string())?;
  let _ = std::fs::remove_file(&output);
  Ok(base64::engine::general_purpose::STANDARD.encode(jpeg))
}

#[cfg(test)]
mod tests {
  #[test]
  fn practice_stream() {
    let message = practice_message("Hỏi", &["data:image/jpeg;base64,AAAA".into()]).unwrap();
    let value: serde_json::Value = serde_json::from_str(&message).unwrap();
    assert_eq!(value["message"]["content"][0]["source"]["media_type"], "image/jpeg");
    assert_eq!(value["message"]["content"][1]["text"], "Hỏi");
    assert!(practice_message("Hỏi", &["data:image/svg+xml;base64,AAAA".into()]).is_err());
    assert_eq!(practice_result("{\"type\":\"system\"}\n{\"type\":\"result\",\"result\":\" ok \",\"is_error\":false}").unwrap(), "ok");
    assert!(practice_result("{\"type\":\"result\",\"result\":\"x\",\"is_error\":true}").is_err());
  }

  use super::*;

  #[test]
  fn only_google_hosts() {
    assert!(allowed(&url::Url::parse("https://drive.google.com/uc?id=1").unwrap()));
    assert!(allowed(&url::Url::parse("https://docs.google.com/presentation/d/1/export/pdf").unwrap()));
    assert!(!allowed(&url::Url::parse("http://drive.google.com/uc?id=1").unwrap()));
    assert!(!allowed(&url::Url::parse("https://example.com/a.pdf").unwrap()));
  }

  #[test]
  fn upload_types() {
    assert_eq!(mime_for("pdf"), Some("application/pdf"));
    assert_eq!(mime_for("pptx"), Some("application/vnd.openxmlformats-officedocument.presentationml.presentation"));
    assert_eq!(mime_for("bin"), None);
  }

  #[test]
  fn slide_types() {
    assert_eq!(extension("application/pdf", b""), Some("pdf"));
    assert_eq!(extension("application/vnd.openxmlformats-officedocument.presentationml.presentation", b""), Some("pptx"));
    assert_eq!(extension("application/octet-stream", b"%PDF-1.7"), Some("pdf"));
    assert_eq!(extension("application/octet-stream", b"PK\x03\x04rest"), Some("pptx"));
    assert_eq!(extension("text/html; charset=utf-8", b"%PDF"), None);
    assert_eq!(extension("application/octet-stream", b"<html>"), None);
  }
}
