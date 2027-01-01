// Mở file Google Drive ngay trên máy: Google Drive cho máy tính gắn mã file Drive vào thuộc tính
// mở rộng "com.google.drivefs.item-id#S" của từng file trong ~/Library/CloudStorage/GoogleDrive-*.
// Lấy mã từ link đã gán → hỏi Google Drive file nằm ở thư mục nào → tới thẳng đó, mở bằng app mặc định (Preview…).
// Không lục cả thư mục Drive (lục cả Drive làm máy chạy 100% nhiều giờ). Không thấy thì mở link web.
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

// Chỗ đã tìm được (mã Drive → đường dẫn trên máy), cất ở ~/.config/myhome/drive-local-paths.json để mở lại app vẫn nhớ.
fn cache_path() -> Option<PathBuf> {
  std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config/myhome/drive-local-paths.json"))
}

fn load_cache() -> HashMap<String, PathBuf> {
  cache_path()
    .and_then(|path| std::fs::read_to_string(path).ok())
    .and_then(|text| serde_json::from_str::<HashMap<String, PathBuf>>(&text).ok())
    .unwrap_or_default()
}

fn remember(id: &str, path: Option<&Path>) {
  let Ok(mut guard) = FOUND.lock() else { return };
  let found = guard.get_or_insert_with(load_cache);
  match path {
    Some(path) => { found.insert(id.to_string(), path.to_path_buf()); }
    None => { found.remove(id); }
  }
  if let (Some(file), Ok(text)) = (cache_path(), serde_json::to_string(found)) {
    if let Some(dir) = file.parent() { let _ = std::fs::create_dir_all(dir); }
    let _ = std::fs::write(file, text);
  }
}

fn cached(id: &str) -> Option<PathBuf> {
  let path = FOUND.lock().ok()?.get_or_insert_with(load_cache).get(id).cloned()?;
  if path.exists() && item_id(&path).as_deref() == Some(id) {
    return Some(path);
  }
  remember(id, None);
  None
}

// Đi thẳng tới thư mục chứa file (theo vị trí Drive báo), không lục cả Drive.
// Thử mọi thư mục gốc trong GoogleDrive-* ("Drive của tôi", bộ nhớ dùng chung…). Tên trùng thì Drive trên máy thêm " (1)":
// khi đó chỉ xem các file trong đúng một thư mục đó.
pub(crate) fn locate(id: &str, names: &[String], roots: &[PathBuf]) -> Option<PathBuf> {
  let (file, folders) = names.split_last()?;
  for root in roots {
    let Ok(tops) = std::fs::read_dir(root) else { continue };
    for top in tops.flatten() {
      let mut folder = top.path();
      if !folder.is_dir() || folder.file_name().and_then(|name| name.to_str()).is_some_and(|name| name.starts_with('.')) {
        continue;
      }
      folders.iter().for_each(|name| folder.push(name));
      if !folder.is_dir() {
        continue;
      }
      let direct = folder.join(file);
      if item_id(&direct).as_deref() == Some(id) {
        return Some(direct);
      }
      let Ok(entries) = std::fs::read_dir(&folder) else { continue };
      if let Some(path) = entries.flatten().map(|entry| entry.path()).find(|path| path.is_file() && item_id(path).as_deref() == Some(id)) {
        return Some(path);
      }
    }
  }
  None
}

async fn find_local(id: String) -> Option<PathBuf> {
  let check = id.clone();
  if let Some(path) = tokio::task::spawn_blocking(move || cached(&check)).await.ok().flatten() {
    return Some(path);
  }
  let names = tokio::time::timeout(std::time::Duration::from_secs(6), crate::drive::drive_location(&id)).await.ok().flatten()?;
  let path = tokio::task::spawn_blocking(move || locate(&id, &names, &drive_roots()).inspect(|path| remember(&id, Some(path)))).await.ok().flatten()?;
  Some(path)
}

// Trả "local" nếu mở file trên máy, "web" nếu phải mở link.
#[tauri::command]
pub async fn open_drive_file(app: AppHandle, url: String) -> Result<String, String> {
  if !url::Url::parse(&url).is_ok_and(|parsed| matches!(parsed.scheme(), "http" | "https")) {
    return Err("Chỉ mở được link http/https.".into());
  }
  let local = match drive_file_id(&url) {
    Some(id) => find_local(id).await,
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
    assert_eq!(drive_file_id("https://drive.google.com/file/d/thay-bang-ma-drive-sach-17-xxxxxxxx/view?usp=drive_link").as_deref(), Some("thay-bang-ma-drive-sach-17-xxxxxxxx"));
    assert_eq!(drive_file_id("https://docs.google.com/presentation/d/1abcDEF_ghi-JKL/edit").as_deref(), Some("1abcDEF_ghi-JKL"));
    assert_eq!(drive_file_id("https://drive.google.com/open?id=1abcDEF_ghi-JKL").as_deref(), Some("1abcDEF_ghi-JKL"));
    assert_eq!(drive_file_id("https://drive.google.com/drive/folders/1abcDEF_ghi-JKL"), None);
    assert_eq!(drive_file_id("https://photos.app.goo.gl/abc"), None);
  }
}
