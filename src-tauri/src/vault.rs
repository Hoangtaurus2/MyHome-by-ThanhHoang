// Đọc/ghi ghi chú trong kho Obsidian: web chỉ đụng được file .md nằm đúng trong thư mục kho.
use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Component, Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

const DEFAULT_VAULT: &str =
  "Library/CloudStorage/GoogleDrive-your-admin@gmail.com/Drive của tôi/Data myhome";

fn is_vault(path: &Path) -> bool {
  path.join(".obsidian").is_dir()
}

pub(crate) fn vault_file(vault: &str, file: &str) -> Result<PathBuf, String> {
  let root = Path::new(vault);
  if !is_vault(root) {
    return Err("Không thấy kho Obsidian ở đường dẫn đã chọn.".into());
  }
  let relative = Path::new(file);
  let inside = relative.components().all(|part| matches!(part, Component::Normal(_)));
  if !inside || file.is_empty() {
    return Err(format!("Đường dẫn ghi chú không hợp lệ: {file}"));
  }
  // Một thư mục con có thể là liên kết trỏ ra ngoài kho nên phải so đường dẫn thật.
  let target = root.join(relative);
  let nearest = target.ancestors().find(|path| path.symlink_metadata().is_ok()).unwrap_or(root);
  let real_root = root.canonicalize().map_err(|error| error.to_string())?;
  let real_nearest = nearest.canonicalize().map_err(|error| error.to_string())?;
  if !real_nearest.starts_with(real_root) {
    return Err(format!("Ghi chú nằm ngoài kho: {file}"));
  }
  Ok(target)
}

fn note_path(vault: &str, file: &str) -> Result<PathBuf, String> {
  if Path::new(file).extension().is_none_or(|extension| extension != "md") {
    return Err(format!("Đường dẫn ghi chú không hợp lệ: {file}"));
  }
  vault_file(vault, file)
}

fn create_parent(target: &Path) -> Result<(), String> {
  match target.parent() {
    Some(parent) => fs::create_dir_all(parent).map_err(|error| error.to_string()),
    None => Ok(()),
  }
}

fn encode(value: &str) -> String {
  value
    .bytes()
    .map(|byte| match byte {
      b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (byte as char).to_string(),
      _ => format!("%{byte:02X}"),
    })
    .collect()
}

fn obsidian_url(vault: &str, file: &str, page: Option<u32>) -> Result<String, String> {
  let name = Path::new(vault)
    .file_name()
    .and_then(|name| name.to_str())
    .ok_or("Đường dẫn kho không hợp lệ.")?;
  let target = page.map_or(file.to_string(), |page| format!("{file}#page={page}"));
  Ok(format!("obsidian://open?vault={}&file={}", encode(name), encode(&target)))
}

#[tauri::command]
pub fn vault_default_path() -> Result<String, String> {
  let home = std::env::var("HOME").map_err(|error| error.to_string())?;
  Ok(Path::new(&home).join(DEFAULT_VAULT).to_string_lossy().into_owned())
}

#[tauri::command(async)]
pub fn vault_check(path: String) -> bool {
  is_vault(Path::new(&path))
}

#[tauri::command(async)]
pub fn vault_read(vault: String, file: String) -> Result<Option<String>, String> {
  match fs::read_to_string(note_path(&vault, &file)?) {
    Ok(content) => Ok(Some(content)),
    Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
    Err(error) => Err(error.to_string()),
  }
}

// 0.6.96: giờ sửa lần cuối của một ghi chú (mili giây từ 1970), không có file thì None. Để anh chọn giữ bản soạn nào khi trùng.
#[tauri::command(async)]
pub fn vault_modified(vault: String, file: String) -> Result<Option<u64>, String> {
  match fs::metadata(note_path(&vault, &file)?) {
    Ok(meta) => Ok(meta.modified().ok().and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok()).map(|age| age.as_millis() as u64)),
    Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
    Err(error) => Err(error.to_string()),
  }
}

// Không ghi đè: file đã có thì giữ nguyên và trả về false.
#[tauri::command(async)]
pub fn vault_create(vault: String, file: String, content: String) -> Result<bool, String> {
  let target = note_path(&vault, &file)?;
  create_parent(&target)?;
  match OpenOptions::new().write(true).create_new(true).open(&target) {
    Ok(mut note) => note.write_all(content.as_bytes()).map(|_| true).map_err(|error| error.to_string()),
    Err(error) if error.kind() == ErrorKind::AlreadyExists => Ok(false),
    Err(error) => Err(error.to_string()),
  }
}

// Chỉ ghi khi nội dung đổi để Drive không phải đồng bộ lại; trả về true nếu có ghi.
#[tauri::command(async)]
pub fn vault_write(vault: String, file: String, content: String) -> Result<bool, String> {
  let target = note_path(&vault, &file)?;
  if fs::read_to_string(&target).is_ok_and(|current| current == content) {
    return Ok(false);
  }
  create_parent(&target)?;
  fs::write(&target, content).map(|_| true).map_err(|error| error.to_string())
}

// Xoá thư mục trống (chỉ chứa .DS_Store cũng tính là trống) rồi lần lên thư mục cha, dừng ở thư mục còn file hoặc gốc kho.
// Không bao giờ xoá file có nội dung: remove_dir chỉ chạy được khi thư mục đã trống. Trả về số thư mục đã xoá.
#[tauri::command(async)]
pub fn vault_prune(vault: String, dir: String) -> Result<u32, String> {
  let root = Path::new(&vault).to_path_buf();
  let mut current = vault_file(&vault, &dir)?;
  let mut removed = 0;
  while current != root && current.starts_with(&root) && current.is_dir() {
    let names: Vec<_> = fs::read_dir(&current).map_err(|error| error.to_string())?.filter_map(Result::ok).map(|entry| entry.file_name()).collect();
    if names.iter().any(|name| name != ".DS_Store") {
      break;
    }
    let _ = fs::remove_file(current.join(".DS_Store"));
    if fs::remove_dir(&current).is_err() {
      break;
    }
    removed += 1;
    match current.parent() {
      Some(parent) => current = parent.to_path_buf(),
      None => break,
    }
  }
  Ok(removed)
}

// Xoá một ghi chú .md trong kho (nút "Xoá toàn bộ nội dung bài học", 0.6.90). Kho nằm trên Google Drive nên file xoá vào Thùng rác Drive.
// Chỉ xoá file .md nằm trong kho, không xoá thư mục; trả về true nếu có xoá.
#[tauri::command(async)]
pub fn vault_remove(vault: String, file: String) -> Result<bool, String> {
  let target = note_path(&vault, &file)?;
  if !target.is_file() {
    return Ok(false);
  }
  fs::remove_file(&target).map(|_| true).map_err(|error| error.to_string())
}

// Đổi tên ghi chú trong kho (Soạn bài đổi tên file các bước). Chỉ đổi khi file cũ có và tên mới chưa có; trả về true nếu có đổi.
#[tauri::command(async)]
pub fn vault_rename(vault: String, from: String, to: String) -> Result<bool, String> {
  let source = note_path(&vault, &from)?;
  let target = note_path(&vault, &to)?;
  if !source.is_file() || target.exists() {
    return Ok(false);
  }
  create_parent(&target)?;
  fs::rename(&source, &target).map(|_| true).map_err(|error| error.to_string())
}

#[tauri::command(async)]
pub fn vault_open(app: AppHandle, vault: String, file: String, page: Option<u32>) -> Result<(), String> {
  vault_file(&vault, &file)?;
  app.opener().open_url(obsidian_url(&vault, &file, page)?, None::<&str>).map_err(|error| error.to_string())
}

// Link ngoài (Drive, Docs…) bấm trong app: WKWebView bỏ qua target="_blank" nên mở bằng trình duyệt mặc định.
#[tauri::command]
pub fn open_link(app: AppHandle, url: String) -> Result<(), String> {
  if !is_web_link(&url) {
    return Err("Chỉ mở được link http/https.".into());
  }
  app.opener().open_url(url, None::<&str>).map_err(|error| error.to_string())
}

fn is_web_link(url: &str) -> bool {
  url::Url::parse(url).is_ok_and(|parsed| matches!(parsed.scheme(), "http" | "https"))
}

#[cfg(test)]
mod tests {
  use super::*;

  fn temp_vault(name: &str) -> PathBuf {
    let path = std::env::temp_dir().join(format!("myhome-vault-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&path);
    fs::create_dir_all(path.join(".obsidian")).unwrap();
    path
  }

  #[test]
  fn remove_deletes_only_notes_inside_vault() {
    let root = temp_vault("remove");
    let vault = root.to_string_lossy().to_string();
    fs::create_dir_all(root.join(".soan-bai/Bài")).unwrap();
    fs::write(root.join(".soan-bai/Bài/1. Nội dung.md"), "x").unwrap();
    fs::write(root.join("giu.txt"), "x").unwrap();
    assert!(vault_remove(vault.clone(), ".soan-bai/Bài/1. Nội dung.md".into()).unwrap());
    assert!(!root.join(".soan-bai/Bài/1. Nội dung.md").exists());
    assert!(!vault_remove(vault.clone(), ".soan-bai/Bài/1. Nội dung.md".into()).unwrap()); // không còn thì thôi
    assert!(vault_remove(vault.clone(), "giu.txt".into()).is_err()); // chỉ file .md
    assert!(vault_remove(vault.clone(), "../ngoai.md".into()).is_err()); // không ra ngoài kho
    assert!(vault_remove(vault.clone(), ".soan-bai/Bài".into()).is_err()); // không xoá thư mục
    assert!(root.join("giu.txt").exists());
    let _ = fs::remove_dir_all(&root);
  }

  #[test]
  fn only_web_links_open() {
    assert!(is_web_link("https://drive.google.com/file/d/1/view"));
    assert!(!is_web_link("file:///etc/passwd"));
    assert!(!is_web_link("obsidian://open?vault=x"));
  }

  #[test]
  fn refuses_paths_outside_the_vault() {
    let vault = temp_vault("paths");
    let root = vault.to_str().unwrap();
    assert!(note_path(root, "HK4/Buổi 1/Ghi chú.md").is_ok());
    assert!(note_path(root, "../ngoai.md").is_err());
    assert!(note_path(root, "a/../../ngoai.md").is_err());
    assert!(note_path(root, "/tmp/ngoai.md").is_err());
    assert!(note_path(root, "anh.png").is_err());
    assert!(note_path(root, "").is_err());
    assert!(vault_file(root, "Sách/a.pdf").is_ok());
    assert!(vault_file(root, "../a.pdf").is_err());
    assert!(vault_file(root, "").is_err());
    assert!(note_path(vault.parent().unwrap().to_str().unwrap(), "x.md").is_err());
    fs::remove_dir_all(vault).unwrap();
  }

  #[test]
  fn refuses_a_link_that_leaves_the_vault() {
    let vault = temp_vault("link");
    let outside = temp_vault("link-outside");
    std::os::unix::fs::symlink(&outside, vault.join("thoat")).unwrap();
    assert!(note_path(vault.to_str().unwrap(), "thoat/x.md").is_err());
    fs::remove_dir_all(vault).unwrap();
    fs::remove_dir_all(outside).unwrap();
  }

  #[test]
  fn create_keeps_an_existing_note_and_write_skips_same_content() {
    let vault = temp_vault("write");
    let root = || vault.to_str().unwrap().to_string();
    let file = || "HK4/Buổi 1/Ghi chú.md".to_string();
    assert_eq!(vault_create(root(), file(), "một".into()), Ok(true));
    assert_eq!(vault_create(root(), file(), "hai".into()), Ok(false));
    assert_eq!(vault_read(root(), file()), Ok(Some("một".to_string())));
    assert_eq!(vault_write(root(), file(), "một".into()), Ok(false));
    assert_eq!(vault_write(root(), file(), "ba".into()), Ok(true));
    assert_eq!(vault_read(root(), file()), Ok(Some("ba".to_string())));
    assert_eq!(vault_read(root(), "khong-co.md".to_string()), Ok(None));
    fs::remove_dir_all(vault).unwrap();
  }

  #[test]
  fn url_encodes_spaces_as_percent() {
    assert_eq!(
      obsidian_url("/Users/x/drive-data", "Thẻ lật/a b.md", None).unwrap(),
      "obsidian://open?vault=drive-data&file=Th%E1%BA%BB%20l%E1%BA%ADt%2Fa%20b.md"
    );
    assert_eq!(
      obsidian_url("/Users/x/drive-data", "a.pdf", Some(12)).unwrap(),
      "obsidian://open?vault=drive-data&file=a.pdf%23page%3D12"
    );
  }
}
