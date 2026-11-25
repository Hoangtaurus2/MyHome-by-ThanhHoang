// Lưu bản chuẩn hoá (chặng 2 Soạn bài) thành Google Docs trong thư mục Drive của giảng viên, thư mục con "Docs".
// Quyền Drive xin riêng một lần (trình duyệt ngoài), refresh token cất ở ~/.config/myhome/google-drive.token (quyền 600).
use crate::google_auth::{authorize, client, Client};
use serde_json::{json, Value};
use std::path::PathBuf;
use tauri::AppHandle;

const DRIVE_SCOPE: &str = "https://www.googleapis.com/auth/drive";
const FILES_URL: &str = "https://www.googleapis.com/drive/v3/files";
const UPLOAD_URL: &str = "https://www.googleapis.com/upload/drive/v3/files";
const DOC_MIME: &str = "application/vnd.google-apps.document";
const FOLDER_MIME: &str = "application/vnd.google-apps.folder";

fn token_path() -> Result<PathBuf, String> {
  let home = std::env::var("HOME").map_err(|_| "Không thấy thư mục nhà.".to_string())?;
  Ok(PathBuf::from(home).join(".config/myhome/google-drive.token"))
}

fn save_refresh(token: &str) -> Result<(), String> {
  use std::io::Write;
  use std::os::unix::fs::OpenOptionsExt;
  let path = token_path()?;
  if let Some(dir) = path.parent() {
    std::fs::create_dir_all(dir).map_err(|error| error.to_string())?;
  }
  let mut file = std::fs::OpenOptions::new().write(true).create(true).truncate(true).mode(0o600).open(&path).map_err(|error| error.to_string())?;
  file.write_all(token.as_bytes()).map_err(|error| error.to_string())
}

async fn refresh(client: &Client, refresh_token: &str) -> Option<String> {
  let response = reqwest::Client::new()
    .post(crate::google_auth::TOKEN_URL)
    .form(&[
      ("client_id", client.client_id.as_str()),
      ("client_secret", client.client_secret.as_str()),
      ("refresh_token", refresh_token),
      ("grant_type", "refresh_token"),
    ])
    .send()
    .await
    .ok()?;
  if !response.status().is_success() { return None; }
  response.json::<Value>().await.ok()?["access_token"].as_str().map(str::to_string)
}

// Có refresh token thì đổi lấy access token; chưa có hoặc hết hạn thì mở trình duyệt xin quyền Drive.
async fn access_token(app: &AppHandle) -> Result<String, String> {
  let client = client()?;
  let saved = std::fs::read_to_string(token_path()?).unwrap_or_default();
  if !saved.trim().is_empty() {
    if let Some(token) = refresh(&client, saved.trim()).await { return Ok(token); }
  }
  let token = authorize(app, &client, DRIVE_SCOPE, &[("access_type", "offline"), ("prompt", "consent")]).await?;
  let refresh_token = token["refresh_token"].as_str().ok_or("Google không trả quyền dùng lâu dài cho Drive.")?;
  save_refresh(refresh_token)?;
  token["access_token"].as_str().map(str::to_string).ok_or_else(|| "Google không trả quyền Drive.".to_string())
}

async fn checked(response: reqwest::Response) -> Result<Value, String> {
  let status = response.status();
  let body: Value = response.json().await.unwrap_or_default();
  if status.is_success() { return Ok(body); }
  let message = body["error"]["message"].as_str().unwrap_or("không rõ").to_string();
  Err(format!("Google Drive báo lỗi ({}): {message}", status.as_u16()))
}

fn quoted(value: &str) -> String {
  value.replace('\\', "\\\\").replace('\'', "\\'")
}

async fn find(http: &reqwest::Client, token: &str, query: &str) -> Result<Option<Value>, String> {
  let body = checked(http.get(FILES_URL).bearer_auth(token)
    .query(&[("q", query), ("fields", "files(id,webViewLink)"), ("pageSize", "1"), ("supportsAllDrives", "true"), ("includeItemsFromAllDrives", "true")])
    .send().await.map_err(|error| error.to_string())?).await?;
  Ok(body["files"].as_array().and_then(|files| files.first()).cloned())
}

// Thư mục con "Docs" trong thư mục Drive của giảng viên (chưa có thì tạo).
async fn docs_folder(http: &reqwest::Client, token: &str, parent: &str) -> Result<String, String> {
  let query = format!("'{}' in parents and name = 'Docs' and mimeType = '{FOLDER_MIME}' and trashed = false", quoted(parent));
  if let Some(found) = find(http, token, &query).await? {
    return found["id"].as_str().map(str::to_string).ok_or_else(|| "Drive trả thư mục không có mã.".to_string());
  }
  let created = checked(http.post(FILES_URL).bearer_auth(token).query(&[("supportsAllDrives", "true")])
    .json(&json!({ "name": "Docs", "mimeType": FOLDER_MIME, "parents": [parent] }))
    .send().await.map_err(|error| error.to_string())?).await?;
  created["id"].as_str().map(str::to_string).ok_or_else(|| "Không tạo được thư mục Docs trên Drive.".to_string())
}

fn related(metadata: &Value, markdown: &str) -> (String, Vec<u8>) {
  let boundary = format!("myhome{}", rand::random::<u64>());
  // App gửi HTML (để Docs giữ đúng tiêu đề, danh sách, bảng, chữ Slide nhỏ); bản cũ gửi Markdown.
  let kind = if markdown.trim_start().starts_with('<') { "text/html" } else { "text/markdown" };
  let body = format!("--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{metadata}\r\n--{boundary}\r\nContent-Type: {kind}; charset=UTF-8\r\n\r\n{markdown}\r\n--{boundary}--\r\n");
  (format!("multipart/related; boundary={boundary}"), body.into_bytes())
}

fn valid_key(key: &str) -> bool {
  !key.is_empty() && key.len() <= 64 && key.chars().all(|c| c.is_ascii_alphanumeric())
}

// Tìm Google Docs đã lưu của một bước Soạn bài (theo key). Chưa có thì trả None.
#[tauri::command]
pub async fn drive_find_doc(app: AppHandle, key: String) -> Result<Option<String>, String> {
  if !valid_key(&key) {
    return Err("Mã bài không hợp lệ.".into());
  }
  let token = access_token(&app).await?;
  let http = reqwest::Client::new();
  let query = format!("appProperties has {{ key='myhomeLesson' and value='{key}' }} and trashed = false");
  Ok(find(&http, &token, &query).await?.and_then(|file| file["webViewLink"].as_str().map(str::to_string)))
}

// Tạo hoặc cập nhật Google Docs (nhận diện bằng key riêng của bài, không phụ thuộc tên). Trả link mở Docs.
#[tauri::command]
pub async fn drive_save_doc(app: AppHandle, parent: String, name: String, key: String, markdown: String) -> Result<String, String> {
  if parent.is_empty() || !parent.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
    return Err("Link Drive của giảng viên không hợp lệ.".into());
  }
  if !valid_key(&key) {
    return Err("Mã bài không hợp lệ.".into());
  }
  let token = access_token(&app).await?;
  let http = reqwest::Client::new();
  let query = format!("appProperties has {{ key='myhomeLesson' and value='{key}' }} and trashed = false");
  let fields = [("fields", "id,webViewLink"), ("supportsAllDrives", "true")];
  let result = if let Some(found) = find(&http, &token, &query).await? {
    let id = found["id"].as_str().ok_or("Drive trả file không có mã.")?;
    let (kind, body) = related(&json!({ "name": name }), &markdown);
    checked(http.patch(format!("{UPLOAD_URL}/{id}")).bearer_auth(&token).query(&[("uploadType", "multipart")]).query(&fields)
      .header("Content-Type", kind).body(body).send().await.map_err(|error| error.to_string())?).await?
  } else {
    let folder = docs_folder(&http, &token, &parent).await?;
    let metadata = json!({ "name": name, "mimeType": DOC_MIME, "parents": [folder], "appProperties": { "myhomeLesson": key } });
    let (kind, body) = related(&metadata, &markdown);
    checked(http.post(UPLOAD_URL).bearer_auth(&token).query(&[("uploadType", "multipart")]).query(&fields)
      .header("Content-Type", kind).body(body).send().await.map_err(|error| error.to_string())?).await?
  };
  result["webViewLink"].as_str().map(str::to_string).ok_or_else(|| "Drive không trả link Docs.".to_string())
}
