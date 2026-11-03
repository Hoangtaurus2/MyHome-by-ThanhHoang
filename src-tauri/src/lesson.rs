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

fn extension(content_type: &str) -> Option<&'static str> {
  match content_type.split(';').next().unwrap_or("").trim() {
    "application/pdf" => Some("pdf"),
    "application/vnd.openxmlformats-officedocument.presentationml.presentation" => Some("pptx"),
    "application/vnd.ms-powerpoint" => Some("ppt"),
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
  let ext = extension(&kind).ok_or("Không tải được file slide: hãy chia sẻ file ở chế độ \"Bất kỳ ai có đường liên kết\".")?;
  let bytes = response.bytes().await.map_err(|error| error.to_string())?;
  let name = format!("{:x}", Sha256::digest(url.as_bytes()));
  let target = cache_dir()?.join(format!("{}.{ext}", &name[..16]));
  tokio::fs::write(&target, &bytes).await.map_err(|error| error.to_string())?;
  Ok(target.to_string_lossy().into_owned())
}

fn claude_binary() -> Result<PathBuf, String> {
  let home = std::env::var("HOME").unwrap_or_default();
  [format!("{home}/.local/bin/claude"), "/opt/homebrew/bin/claude".into(), "/usr/local/bin/claude".into()]
    .into_iter()
    .map(PathBuf::from)
    .find(|path| path.exists())
    .ok_or("Không thấy Claude Code trên máy (lệnh claude).".into())
}

// Lời nhắc đi qua stdin; Claude chỉ được đọc file trong thư mục tải slide.
#[tauri::command]
pub async fn lesson_claude(prompt: String) -> Result<String, String> {
  let dir = cache_dir()?;
  let mut child = Command::new(claude_binary()?)
    .args(["-p", "--output-format", "text", "--allowedTools", "Read", "--add-dir"])
    .arg(&dir)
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

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn only_google_hosts() {
    assert!(allowed(&url::Url::parse("https://drive.google.com/uc?id=1").unwrap()));
    assert!(allowed(&url::Url::parse("https://docs.google.com/presentation/d/1/export/pdf").unwrap()));
    assert!(!allowed(&url::Url::parse("http://drive.google.com/uc?id=1").unwrap()));
    assert!(!allowed(&url::Url::parse("https://example.com/a.pdf").unwrap()));
  }

  #[test]
  fn slide_types() {
    assert_eq!(extension("application/pdf"), Some("pdf"));
    assert_eq!(extension("application/vnd.openxmlformats-officedocument.presentationml.presentation"), Some("pptx"));
    assert_eq!(extension("text/html; charset=utf-8"), None);
  }
}
