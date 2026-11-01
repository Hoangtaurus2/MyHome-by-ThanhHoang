fn main() {
  println!("cargo:rerun-if-changed=google-oauth-client.json");
  if !std::path::Path::new("google-oauth-client.json").exists() {
    panic!("Thiếu src-tauri/google-oauth-client.json: hãy đặt file JSON của OAuth client \"MyHome Mac\" vào đó.");
  }
  println!("cargo:rerun-if-changed=appcheck-debug-token.txt");
  let token = std::fs::read_to_string("appcheck-debug-token.txt")
    .expect("Thiếu src-tauri/appcheck-debug-token.txt: hãy đặt mã gỡ lỗi App Check vào đó.");
  let token = token.trim();
  let is_uuid = token.len() == 36
    && token.char_indices().all(|(index, letter)| match index {
      8 | 13 | 18 | 23 => letter == '-',
      _ => letter.is_ascii_hexdigit(),
    });
  if !is_uuid {
    panic!("src-tauri/appcheck-debug-token.txt phải chỉ chứa đúng một mã gỡ lỗi App Check (36 ký tự).");
  }
  tauri_build::build()
}
