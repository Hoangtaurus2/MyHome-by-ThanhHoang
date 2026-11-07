// Mở file Google Drive ngay trên máy: Google Drive cho máy tính gắn mã file Drive vào thuộc tính
// mở rộng "com.google.drivefs.item-id#S" của từng file trong ~/Library/CloudStorage/GoogleDrive-*.
// Lấy mã từ link đã gán → tìm file cùng mã → mở bằng app mặc định (Preview…). Không thấy thì mở link web.
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const ITEM_ID_ATTR: &str = "com.google.drivefs.item-id#S";

static FOUND: Mutex<Option<HashMap<String, PathBuf>>> = Mutex::new(None);

// Mã file trong link Drive/Docs/Slides: /d/<mã>/ hoặc ?id=<mã>. Thư mục (/folders/) thì không phải file.
pub(crate) fn drive_file_id(link: &str) -> Option<String> {
  let parsed = url::Url::parse(link).ok()?;
  let host = parsed.host_str()?;
  if !(host == "drive.google.com" || host == "docs.google.com") {
    return None;
  }
  let parts: Vec<&str> = parsed.path_segments()?.collect();
  let id = parts
    .iter()
    .position(|part| *part == "d")
    .and_then(|index| parts.get(index + 1).map(|id| id.to_string()))
    .or_else(|| parsed.query_pairs().find(|(key, _)| key == "id").map(|(_, id)| id.into_owned()))?;
  let valid = id.len() >= 10 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
  valid.then_some(id)
}

fn drive_roots() -> Vec<PathBuf> {
  let Some(home) = std::env::var_os("HOME") else { return vec![] };
  let cloud = PathBuf::from(home).join("Library/CloudStorage");
  let Ok(entries) = std::fs::read_dir(cloud) else { return vec![] };
  entries
    .flatten()
    .map(|entry| entry.path())
    .filter(|path| path.file_name().and_then(|name| name.to_str()).is_some_and(|name| name.starts_with("GoogleDrive-")))
    .collect()
}

#[cfg(target_os = "macos")]
fn item_id(path: &Path) -> Option<String> {
  use std::ffi::CString;
  use std::os::unix::ffi::OsStrExt;
  unsafe extern "C" {
    fn getxattr(path: *const i8, name: *const i8, value: *mut u8, size: usize, position: u32, options: i32) -> isize;
  }
  const XATTR_NOFOLLOW: i32 = 0x0001;
  let path = CString::new(path.as_os_str().as_bytes()).ok()?;
  let name = CString::new(ITEM_ID_ATTR).ok()?;
  let mut buffer = [0u8; 128];
  let size = unsafe { getxattr(path.as_ptr(), name.as_ptr(), buffer.as_mut_ptr(), buffer.len(), 0, XATTR_NOFOLLOW) };
  (size > 0).then(|| String::from_utf8_lossy(&buffer[..size as usize]).trim_end_matches('\0').to_string())
}

#[cfg(not(target_os = "macos"))]
fn item_id(_path: &Path) -> Option<String> {
  None
}

// Duyệt thư mục Drive, ghi nhớ mọi mã gặp được để lần sau mở ngay; dừng khi thấy mã cần tìm.
fn scan(root: &Path, wanted: &str, found: &mut HashMap<String, PathBuf>) -> Option<PathBuf> {
  let mut stack = vec![root.to_path_buf()];
  while let Some(folder) = stack.pop() {
    let Ok(entries) = std::fs::read_dir(&folder) else { continue };
    for entry in entries.flatten() {
      let path = entry.path();
      let hidden = path.file_name().and_then(|name| name.to_str()).is_some_and(|name| name.starts_with('.'));
      let Ok(kind) = entry.file_type() else { continue };
      if hidden || kind.is_symlink() {
        continue;
      }
      if kind.is_dir() {
        stack.push(path);
      } else if let Some(id) = item_id(&path) {
        let hit = id == wanted;
        found.insert(id, path.clone());
        if hit {
          return Some(path);
        }
      }
    }
  }
  None
}

pub(crate) fn find_local(id: &str, roots: &[PathBuf]) -> Option<PathBuf> {
  let mut guard = FOUND.lock().ok()?;
  let found = guard.get_or_insert_with(HashMap::new);
  if let Some(path) = found.get(id) {
    if path.exists() && item_id(path).as_deref() == Some(id) {
      return Some(path.clone());
    }
    found.remove(id);
  }
  roots.iter().find_map(|root| scan(root, id, found))
}

// Trả "local" nếu mở file trên máy, "web" nếu phải mở link.
#[tauri::command]
pub async fn open_drive_file(app: AppHandle, url: String) -> Result<String, String> {
  if !url::Url::parse(&url).is_ok_and(|parsed| matches!(parsed.scheme(), "http" | "https")) {
    return Err("Chỉ mở được link http/https.".into());
  }
  let local = match drive_file_id(&url) {
    Some(id) => tokio::task::spawn_blocking(move || find_local(&id, &drive_roots())).await.ok().flatten(),
    None => None,
  };
  if let Some(path) = local {
    if app.opener().open_path(path.to_string_lossy(), None::<&str>).is_ok() {
      return Ok("local".into());
    }
  }
  app.opener().open_url(url, None::<&str>).map_err(|error| error.to_string())?;
  Ok("web".into())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn reads_drive_ids() {
    assert_eq!(drive_file_id("https://drive.google.com/file/d/thay-bang-ma-drive-sach-9-xxxxxxxx/view?usp=drive_link").as_deref(), Some("thay-bang-ma-drive-sach-9-xxxxxxxx"));
    assert_eq!(drive_file_id("https://docs.google.com/presentation/d/1abcDEF_ghi-JKL/edit").as_deref(), Some("1abcDEF_ghi-JKL"));
    assert_eq!(drive_file_id("https://drive.google.com/open?id=1abcDEF_ghi-JKL").as_deref(), Some("1abcDEF_ghi-JKL"));
    assert_eq!(drive_file_id("https://drive.google.com/drive/folders/1abcDEF_ghi-JKL"), None);
    assert_eq!(drive_file_id("https://photos.app.goo.gl/abc"), None);
  }
}
