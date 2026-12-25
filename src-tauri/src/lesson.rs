// Soạn bài: nhận nội dung anh nhập/dán và nhờ Claude Code (đã đăng nhập trên Mac) xử lý từng chặng.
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

// Nút Nhập ở bước Nội dung: hộp chọn file của macOS mở sẵn thư mục Tải về, chỉ nhận file chữ (md, txt).
// Anh bấm Huỷ thì trả chuỗi rỗng.
#[tauri::command]
pub async fn lesson_import_file() -> Result<String, String> {
  let script = r#"POSIX path of (choose file with prompt "Chọn file nội dung (md, txt)" of type {"md", "markdown", "txt", "public.plain-text"} default location (path to downloads folder))"#;
  let output = Command::new("/usr/bin/osascript").args(["-e", script]).output().await.map_err(|error| error.to_string())?;
  if !output.status.success() {
    return Ok(String::new()); // -128: anh bấm Huỷ
  }
  let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
  let bytes = tokio::fs::read(&path).await.map_err(|error| error.to_string())?;
  String::from_utf8(bytes).map_err(|_| "File không phải văn bản UTF-8 (md, txt).".to_string())
}

// Nút Dán ở bước Nội dung: đọc chữ đang có trong clipboard của Mac.
#[tauri::command]
pub async fn lesson_paste_text() -> Result<String, String> {
  let output = Command::new("/usr/bin/pbpaste").env("LANG", "en_US.UTF-8").output().await.map_err(|error| error.to_string())?;
  Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

pub(crate) fn claude_binary() -> Result<PathBuf, String> {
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

const CLAUDE_MODELS: [&str; 3] = ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"];

#[tauri::command]
pub async fn lesson_claude(prompt: String, model: Option<String>) -> Result<String, String> {
  let dir = cache_dir()?;
  // Chỉ nhận model trong danh sách; không gửi thì dùng Sonnet 5.6.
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
}
