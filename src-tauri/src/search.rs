// Tìm trong kho Obsidian: file .md và chữ PDF mà plugin Text Extractor đã đọc. Không phân biệt dấu, hoa thường.
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use unicode_normalization::char::{decompose_canonical, is_combining_mark};
use unicode_normalization::UnicodeNormalization;

const PDF_CACHE: &str = ".obsidian/plugins/text-extractor/cache";
const MIN_QUERY_BYTES: usize = 2;
const MAX_FILES: usize = 40;
const HITS_PER_FILE: usize = 3;
const SNIPPET_CHARS: usize = 70;

#[derive(Serialize, Debug, PartialEq)]
pub struct Hit {
  line: usize,
  page: Option<u32>,
  before: String,
  matched: String,
  after: String,
}

#[derive(Serialize, Debug)]
pub struct FileHits {
  file: String,
  count: usize,
  hits: Vec<Hit>,
}

#[derive(Serialize, Debug)]
pub struct SearchResult {
  files: Vec<FileHits>,
  total_files: usize,
  pdfs_read: usize,
}

#[derive(Deserialize)]
struct CachedPdf {
  path: String,
  text: String,
}

// Trả về chữ đã bỏ dấu và, với mỗi byte của nó, vị trí byte tương ứng trong dòng gốc để tô đúng đoạn khớp.
fn fold(line: &str) -> (String, Vec<usize>) {
  let mut text = String::with_capacity(line.len());
  let mut origin = Vec::with_capacity(line.len());
  for (position, character) in line.char_indices() {
    if character.is_whitespace() {
      if !text.ends_with(' ') {
        text.push(' ');
        origin.push(position);
      }
      continue;
    }
    decompose_canonical(character, |part| {
      if is_combining_mark(part) {
        return;
      }
      for lower in part.to_lowercase() {
        let lower = if lower == 'đ' { 'd' } else { lower };
        text.push(lower);
        origin.resize(origin.len() + lower.len_utf8(), position);
      }
    });
  }
  (text, origin)
}

fn tail(text: &str) -> String {
  let count = text.chars().count();
  if count <= SNIPPET_CHARS {
    return text.to_string();
  }
  format!("…{}", text.chars().skip(count - SNIPPET_CHARS).collect::<String>())
}

fn head(text: &str) -> String {
  if text.chars().count() <= SNIPPET_CHARS {
    return text.to_string();
  }
  format!("{}…", text.chars().take(SNIPPET_CHARS).collect::<String>())
}

fn search_text(text: &str, query: &str, pdf: bool) -> (usize, Vec<Hit>) {
  let mut count = 0;
  let mut hits = Vec::new();
  let mut page = None;
  for (index, line) in text.lines().enumerate() {
    if pdf {
      if let Some(number) = line.strip_prefix("# Page ").and_then(|rest| rest.split('^').next()) {
        page = number.parse().ok();
        continue;
      }
    }
    let (folded, origin) = fold(line);
    let found = folded.matches(query).count();
    if found == 0 {
      continue;
    }
    count += found;
    if hits.len() == HITS_PER_FILE {
      continue;
    }
    let start = folded.find(query).unwrap_or(0);
    let from = origin[start];
    let to = origin.get(start + query.len()).copied().unwrap_or(line.len());
    hits.push(Hit {
      line: index + 1,
      page,
      before: tail(line[..from].trim_start()),
      matched: line[from..to].trim_end().to_string(),
      after: head(line[to..].trim_end()),
    });
  }
  (count, hits)
}

// Không đi theo liên kết và bỏ thư mục ẩn, nên không ra khỏi kho.
fn markdown_files(folder: &Path, found: &mut Vec<PathBuf>) {
  let Ok(entries) = fs::read_dir(folder) else { return };
  for entry in entries.flatten() {
    let Ok(kind) = entry.file_type() else { continue };
    let path = entry.path();
    if entry.file_name().to_string_lossy().starts_with('.') {
      continue;
    }
    if kind.is_dir() {
      markdown_files(&path, found);
    } else if kind.is_file() && path.extension().is_some_and(|extension| extension == "md") {
      found.push(path);
    }
  }
}

fn relative_name(root: &Path, path: &Path) -> String {
  path.strip_prefix(root).unwrap_or(path).to_string_lossy().nfc().collect()
}

fn search_vault(root: &Path, query: &str) -> SearchResult {
  let (query, _) = fold(query.trim());
  let mut notes = Vec::new();
  let mut pdfs = Vec::new();
  let mut pdfs_read = 0;
  if query.len() >= MIN_QUERY_BYTES {
    let mut files = Vec::new();
    markdown_files(root, &mut files);
    for path in files {
      let Ok(text) = fs::read_to_string(&path) else { continue };
      let (count, hits) = search_text(&text, &query, false);
      if count > 0 {
        notes.push(FileHits { file: relative_name(root, &path), count, hits });
      }
    }
    for entry in fs::read_dir(root.join(PDF_CACHE)).into_iter().flatten().flatten() {
      let Some(cached) = fs::read(entry.path()).ok().and_then(|bytes| serde_json::from_slice::<CachedPdf>(&bytes).ok()) else { continue };
      pdfs_read += 1;
      let (count, hits) = search_text(&cached.text, &query, true);
      if count > 0 {
        pdfs.push(FileHits { file: cached.path, count, hits });
      }
    }
  }
  // Ghi chú và thẻ trước, PDF sau; trong mỗi nhóm file khớp nhiều hơn lên trên.
  for group in [&mut notes, &mut pdfs] {
    group.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.file.cmp(&b.file)));
  }
  let mut files = notes;
  files.append(&mut pdfs);
  let total_files = files.len();
  files.truncate(MAX_FILES);
  SearchResult { files, total_files, pdfs_read }
}

#[tauri::command(async)]
pub fn vault_search(vault: String, query: String) -> Result<SearchResult, String> {
  let root = Path::new(&vault);
  if !root.join(".obsidian").is_dir() {
    return Err("Không thấy kho Obsidian ở đường dẫn đã chọn.".into());
  }
  Ok(search_vault(root, &query))
}

#[cfg(test)]
mod tests {
  use super::*;

  fn temp_vault(name: &str) -> PathBuf {
    let path = std::env::temp_dir().join(format!("myhome-search-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&path);
    fs::create_dir_all(path.join(PDF_CACHE)).unwrap();
    path
  }

  fn folded(query: &str) -> String {
    fold(query).0
  }

  #[test]
  fn folding_ignores_accents_case_and_extra_spaces() {
    assert_eq!(folded("Cơ  NHỊ\tđầu"), "co nhi dau");
    assert_eq!(folded("ĐẠI Đường"), "dai duong");
    assert_eq!(folded(&"cơ nhị đầu".nfd().collect::<String>()), "co nhi dau");
  }

  #[test]
  fn hit_highlights_the_original_text() {
    let (count, hits) = search_text("dòng đầu\nGấp bởi **cơ nhị đầu** cánh tay", "co nhi dau", false);
    assert_eq!(count, 1);
    assert_eq!(hits[0].line, 2);
    assert_eq!(hits[0].before, "Gấp bởi **");
    assert_eq!(hits[0].matched, "cơ nhị đầu");
    assert_eq!(hits[0].after, "** cánh tay");
  }

  #[test]
  fn hit_keeps_trailing_marks_of_decomposed_text() {
    let line: String = "cơ nhị đầu cánh tay".nfd().collect();
    let (_, hits) = search_text(&line, "co nhi dau", false);
    assert_eq!(hits[0].matched.nfc().collect::<String>(), "cơ nhị đầu");
  }

  #[test]
  fn long_lines_are_cut_around_the_match_and_hits_are_capped() {
    let line = format!("{} cơ {}", "á".repeat(200), "à".repeat(200));
    let (_, hits) = search_text(&line, "co", false);
    assert_eq!(hits[0].before.chars().count(), SNIPPET_CHARS + 1);
    assert_eq!(hits[0].after.chars().count(), SNIPPET_CHARS + 1);
    let (count, hits) = search_text(&"cơ\n".repeat(10), "co", false);
    assert_eq!((count, hits.len()), (10, HITS_PER_FILE));
  }

  #[test]
  fn pdf_hits_know_their_page() {
    let (_, hits) = search_text("# Page 1^page=1\nmở đầu\n# Page 12^page=12\nCơ nhị đầu\n", "co nhi dau", true);
    assert_eq!(hits[0].page, Some(12));
  }

  #[test]
  fn searches_notes_then_pdfs_and_skips_hidden_folders() {
    let vault = temp_vault("vault");
    fs::create_dir_all(vault.join("Thẻ lật")).unwrap();
    fs::create_dir_all(vault.join(".trash")).unwrap();
    fs::write(vault.join("Thẻ lật/GPCN.md"), "### Cơ nhị đầu\nGấp khuỷu\n").unwrap();
    fs::write(vault.join(".trash/cu.md"), "cơ nhị đầu").unwrap();
    fs::write(vault.join(PDF_CACHE).join("a.json"), r#"{"path":"Sách/a.pdf","text":"cơ nhị đầu cơ nhị đầu"}"#).unwrap();
    fs::write(vault.join(PDF_CACHE).join("hong.json"), "dang ghi do").unwrap();
    let result = search_vault(&vault, "co nhi dau");
    let names: Vec<_> = result.files.iter().map(|item| item.file.as_str()).collect();
    assert_eq!(names, ["Thẻ lật/GPCN.md", "Sách/a.pdf"]);
    assert_eq!(result.pdfs_read, 1);
    assert_eq!(search_vault(&vault, " c ").total_files, 0);
    fs::remove_dir_all(vault).unwrap();
  }
}
