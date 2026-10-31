fn main() {
  println!("cargo:rerun-if-changed=google-oauth-client.json");
  if !std::path::Path::new("google-oauth-client.json").exists() {
    panic!("Thiếu src-tauri/google-oauth-client.json: hãy đặt file JSON của OAuth client \"MyHome Mac\" vào đó.");
  }
  tauri_build::build()
}
