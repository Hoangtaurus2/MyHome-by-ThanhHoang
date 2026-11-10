// Nút hỏi AI ở Phòng học: điều khiển Google Chrome bằng AppleScript.
// Lần đầu mở một cửa sổ Chrome riêng; các lần sau mở tab mới trong đúng cửa sổ đó (nhớ id cửa sổ).
// paste = true: chờ trang tải xong rồi dán nội dung (⌘V) và bấm Enter. Cần quyền Trợ năng cho MyHome.
use std::sync::Mutex;
use tokio::process::Command;

static AI_WINDOW: Mutex<i64> = Mutex::new(0);

const SCRIPT: &str = r#"
on run argv
  set theUrl to item 1 of argv
  set winId to (item 2 of argv) as integer
  set doPaste to (item 3 of argv) is "1"
  set theText to item 4 of argv
  if doPaste then set the clipboard to theText
  set wasRunning to application "Google Chrome" is running
  tell application "Google Chrome"
    if not wasRunning then
      activate
      repeat 20 times
        if (count of windows) > 0 then exit repeat
        delay 0.25
      end repeat
    end if
    set targetWindow to missing value
    if winId is not 0 then
      repeat with w in windows
        if (id of w) is winId then
          set targetWindow to w
          exit repeat
        end if
      end repeat
    end if
    if targetWindow is not missing value then
      tell targetWindow to make new tab with properties {URL:theUrl}
    else if (not wasRunning) and (count of windows) > 0 then
      set targetWindow to window 1
      tell targetWindow to make new tab with properties {URL:theUrl}
    else
      set targetWindow to make new window
      set URL of active tab of targetWindow to theUrl
    end if
    set index of targetWindow to 1
    set winId to id of targetWindow
    activate
    set theTab to active tab of targetWindow
    if doPaste then
      repeat 60 times
        if not (loading of theTab) then exit repeat
        delay 0.25
      end repeat
    end if
  end tell
  if doPaste then
    delay 1.5
    tell application "System Events"
      tell process "Google Chrome" to set frontmost to true
      keystroke "v" using command down
      delay 0.4
      key code 36
    end tell
  end if
  return winId
end run
"#;

// ---- Đi qua tiện ích Chrome "MyHome" (nếu đã cài): tiện ích ghép prompt anh lưu, mở tab và gửi ----
const EXTENSION_ID: &str = "bpibfbdknfeffjhbbacdplobebgpmfpo";

const OPEN_SCRIPT: &str = r#"
on run argv
  tell application "Google Chrome"
    if (count of windows) is 0 then
      set w to make new window
      set URL of active tab of w to (item 1 of argv)
    else
      tell window 1 to make new tab with properties {URL:(item 1 of argv)}
    end if
  end tell
end run
"#;

// Tiện ích đã cài trong Chrome? (mã tiện ích có trong Preferences của một hồ sơ Chrome.)
fn extension_installed() -> bool {
  let Some(home) = std::env::var_os("HOME") else { return false };
  let root = std::path::Path::new(&home).join("Library/Application Support/Google/Chrome");
  let Ok(entries) = std::fs::read_dir(&root) else { return false };
  entries.flatten().any(|entry| {
    ["Secure Preferences", "Preferences"].iter().any(|name| {
      std::fs::read_to_string(entry.path().join(name)).is_ok_and(|text| text.contains(EXTENSION_ID))
    })
  })
}

fn percent_encode(text: &str) -> String {
  text.bytes().map(|byte| match byte {
    b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (byte as char).to_string(),
    _ => format!("%{byte:02X}"),
  }).collect()
}

#[tauri::command]
pub async fn ai_ask_extension(payload: String) -> Result<(), String> {
  if !extension_installed() {
    return Err("no-extension".into());
  }
  let url = format!("chrome-extension://{EXTENSION_ID}/ask.html#{}", percent_encode(&payload));
  let output = Command::new("/usr/bin/osascript")
    .arg("-e")
    .arg(OPEN_SCRIPT)
    .arg(&url)
    .output()
    .await
    .map_err(|error| format!("không chạy được AppleScript: {error}"))?;
  if !output.status.success() {
    return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
  }
  Ok(())
}

fn is_web_link(url: &str) -> bool {
  url::Url::parse(url).is_ok_and(|parsed| parsed.scheme() == "https")
}

#[tauri::command]
pub async fn ai_ask(url: String, text: String, paste: bool) -> Result<(), String> {
  if !is_web_link(&url) {
    return Err("Chỉ mở được link https.".into());
  }
  let window = *AI_WINDOW.lock().map_err(|error| error.to_string())?;
  let output = Command::new("/usr/bin/osascript")
    .arg("-e")
    .arg(SCRIPT)
    .arg(&url)
    .arg(window.to_string())
    .arg(if paste { "1" } else { "0" })
    .arg(&text)
    .output()
    .await
    .map_err(|error| format!("không chạy được AppleScript: {error}"))?;
  if !output.status.success() {
    let message = String::from_utf8_lossy(&output.stderr);
    if message.contains("1002") || message.contains("not allowed to send keystrokes") || message.contains("không được phép") {
      return Err("chưa cấp quyền Trợ năng cho MyHome (Cài đặt hệ thống › Quyền riêng tư & Bảo mật › Trợ năng)".into());
    }
    if message.contains("-1743") {
      return Err("chưa cho MyHome điều khiển Google Chrome (Cài đặt hệ thống › Quyền riêng tư & Bảo mật › Tự động hoá)".into());
    }
    return Err(message.trim().to_string());
  }
  if let Ok(id) = String::from_utf8_lossy(&output.stdout).trim().parse::<i64>() {
    if let Ok(mut saved) = AI_WINDOW.lock() {
      *saved = id;
    }
  }
  Ok(())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn encodes_payload_for_hash() {
    assert_eq!(percent_encode("Câu hỏi: A→B"), "C%C3%A2u%20h%E1%BB%8Fi%3A%20A%E2%86%92B");
  }

  #[test]
  fn only_https_links() {
    assert!(is_web_link("https://chatgpt.com/?q=abc"));
    assert!(!is_web_link("http://chatgpt.com/"));
    assert!(!is_web_link("file:///etc/passwd"));
  }
}
