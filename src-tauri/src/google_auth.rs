// Đăng nhập Google qua trình duyệt ngoài (OAuth loopback + PKCE), trả id_token cho web.
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::timeout;
use url::Url;

const CLIENT_JSON: &str = include_str!("../google-oauth-client.json");
const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
pub(crate) const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(180);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_REQUEST_BYTES: usize = 8192;

#[derive(Deserialize)]
struct ClientFile {
  installed: Client,
}

#[derive(Deserialize)]
pub(crate) struct Client {
  pub(crate) client_id: String,
  pub(crate) client_secret: String,
}

#[derive(Deserialize)]
struct TokenResponse {
  id_token: Option<String>,
}

fn random_token() -> String {
  URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>())
}

fn code_challenge(verifier: &str) -> String {
  URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

fn page(message: &str) -> String {
  format!("<!doctype html><html lang=\"vi\"><meta charset=\"utf-8\"><title>My Home</title><body style=\"font-family:-apple-system,sans-serif;text-align:center;padding:64px\"><h2>{message}</h2></body></html>")
}

async fn respond(stream: &mut TcpStream, status: &str, message: &str) {
  let body = page(message);
  let response = format!(
    "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
    body.len()
  );
  let _ = stream.write_all(response.as_bytes()).await;
  let _ = stream.shutdown().await;
}

// Đọc tham số trên đường dẫn của request; trình duyệt có thể mở sẵn kết nối rỗng nên không chờ lâu.
async fn read_query(stream: &mut TcpStream) -> HashMap<String, String> {
  let mut request = Vec::new();
  let mut chunk = [0u8; 1024];
  while !request.windows(4).any(|end| end == b"\r\n\r\n") && request.len() < MAX_REQUEST_BYTES {
    match timeout(REQUEST_TIMEOUT, stream.read(&mut chunk)).await {
      Ok(Ok(count)) if count > 0 => request.extend_from_slice(&chunk[..count]),
      _ => break,
    }
  }
  let request = String::from_utf8_lossy(&request);
  request
    .split_whitespace()
    .nth(1)
    .and_then(|target| Url::parse(&format!("http://127.0.0.1{target}")).ok())
    .map(|url| url.query_pairs().into_owned().collect())
    .unwrap_or_default()
}

async fn wait_for_code(listener: &TcpListener, state: &str) -> Result<String, String> {
  loop {
    let (mut stream, _) = listener
      .accept()
      .await
      .map_err(|_| "Không nhận được phản hồi từ Google.".to_string())?;
    let query = read_query(&mut stream).await;
    if query.get("state").map(String::as_str) != Some(state) {
      respond(&mut stream, "400 Bad Request", "Yêu cầu không hợp lệ.").await;
      continue;
    }
    return match query.get("code") {
      Some(code) => {
        respond(&mut stream, "200 OK", "Đăng nhập xong — anh quay lại app My Home nhé").await;
        Ok(code.clone())
      }
      None => {
        respond(&mut stream, "200 OK", "Chưa đăng nhập — anh quay lại app My Home nhé").await;
        Err("Đăng nhập Google đã bị huỷ.".to_string())
      }
    };
  }
}

async fn exchange_code(
  client: &Client,
  code: &str,
  verifier: &str,
  redirect_uri: &str,
) -> Result<String, String> {
  let response = reqwest::Client::new()
    .post(TOKEN_URL)
    .form(&[
      ("client_id", client.client_id.as_str()),
      ("client_secret", client.client_secret.as_str()),
      ("code", code),
      ("code_verifier", verifier),
      ("grant_type", "authorization_code"),
      ("redirect_uri", redirect_uri),
    ])
    .send()
    .await
    .map_err(|_| "Không kết nối được tới Google.".to_string())?;
  if !response.status().is_success() {
    return Err("Google từ chối đăng nhập, anh thử lại nhé.".to_string());
  }
  response
    .json::<TokenResponse>()
    .await
    .ok()
    .and_then(|token| token.id_token)
    .ok_or_else(|| "Google không trả về thông tin đăng nhập.".to_string())
}

pub(crate) fn client() -> Result<Client, String> {
  Ok(serde_json::from_str::<ClientFile>(CLIENT_JSON).map_err(|_| "File cấu hình đăng nhập Google không hợp lệ.".to_string())?.installed)
}

// Xin thêm quyền (vd Drive) qua trình duyệt ngoài, trả nguyên phản hồi token (access_token, refresh_token).
pub(crate) async fn authorize(app: &AppHandle, client: &Client, scope: &str, extra: &[(&str, &str)]) -> Result<serde_json::Value, String> {
  let verifier = random_token();
  let state = random_token();
  let listener = TcpListener::bind(("127.0.0.1", 0)).await.map_err(|_| "Không mở được cổng đăng nhập trên máy.".to_string())?;
  let port = listener.local_addr().map_err(|_| "Không mở được cổng đăng nhập trên máy.".to_string())?.port();
  let redirect_uri = format!("http://127.0.0.1:{port}");
  let challenge = code_challenge(&verifier);
  let mut params = vec![
    ("client_id", client.client_id.as_str()), ("redirect_uri", redirect_uri.as_str()), ("response_type", "code"), ("scope", scope),
    ("state", state.as_str()), ("code_challenge", challenge.as_str()), ("code_challenge_method", "S256"),
  ];
  params.extend_from_slice(extra);
  let auth_url = Url::parse_with_params(AUTH_URL, &params).map_err(|_| "Không tạo được liên kết đăng nhập.".to_string())?;
  app.opener().open_url(auth_url.as_str(), None::<&str>).map_err(|_| "Không mở được trình duyệt.".to_string())?;
  let code = timeout(SIGN_IN_TIMEOUT, wait_for_code(&listener, &state)).await.map_err(|_| "Hết 3 phút chờ cấp quyền, anh thử lại nhé.".to_string())??;
  if let Some(window) = app.get_webview_window("main") { let _ = window.set_focus(); }
  let response = reqwest::Client::new().post(TOKEN_URL)
    .form(&[("client_id", client.client_id.as_str()), ("client_secret", client.client_secret.as_str()), ("code", code.as_str()),
      ("code_verifier", verifier.as_str()), ("grant_type", "authorization_code"), ("redirect_uri", redirect_uri.as_str())])
    .send().await.map_err(|_| "Không kết nối được tới Google.".to_string())?;
  if !response.status().is_success() { return Err("Google từ chối cấp quyền, anh thử lại nhé.".to_string()); }
  response.json::<serde_json::Value>().await.map_err(|_| "Google trả phản hồi không đọc được.".to_string())
}

#[tauri::command]
pub async fn google_sign_in(app: AppHandle) -> Result<String, String> {
  let client = serde_json::from_str::<ClientFile>(CLIENT_JSON)
    .map_err(|_| "File cấu hình đăng nhập Google không hợp lệ.".to_string())?
    .installed;
  let verifier = random_token();
  let state = random_token();
  let listener = TcpListener::bind(("127.0.0.1", 0))
    .await
    .map_err(|_| "Không mở được cổng đăng nhập trên máy.".to_string())?;
  let port = listener
    .local_addr()
    .map_err(|_| "Không mở được cổng đăng nhập trên máy.".to_string())?
    .port();
  let redirect_uri = format!("http://127.0.0.1:{port}");
  let auth_url = Url::parse_with_params(
    AUTH_URL,
    &[
      ("client_id", client.client_id.as_str()),
      ("redirect_uri", redirect_uri.as_str()),
      ("response_type", "code"),
      ("scope", "openid email profile"),
      ("prompt", "select_account"),
      ("state", state.as_str()),
      ("code_challenge", code_challenge(&verifier).as_str()),
      ("code_challenge_method", "S256"),
    ],
  )
  .map_err(|_| "Không tạo được liên kết đăng nhập.".to_string())?;
  app
    .opener()
    .open_url(auth_url.as_str(), None::<&str>)
    .map_err(|_| "Không mở được trình duyệt.".to_string())?;

  let code = timeout(SIGN_IN_TIMEOUT, wait_for_code(&listener, &state))
    .await
    .map_err(|_| "Hết 3 phút chờ đăng nhập, anh thử lại nhé.".to_string())??;
  if let Some(window) = app.get_webview_window("main") {
    let _ = window.set_focus();
  }
  exchange_code(&client, &code, &verifier, &redirect_uri).await
}

#[cfg(test)]
mod tests {
  use super::*;

  // Ví dụ chuẩn trong RFC 7636, phụ lục B.
  #[test]
  fn pkce_challenge_matches_rfc() {
    assert_eq!(
      code_challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    );
  }

  #[tokio::test]
  async fn ignores_wrong_state_then_returns_code() {
    let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let waiting = tokio::spawn(async move { wait_for_code(&listener, "dung").await });
    for target in ["/favicon.ico", "/?state=sai&code=gia", "/?state=dung&code=that"] {
      let mut stream = TcpStream::connect(("127.0.0.1", port)).await.unwrap();
      stream.write_all(format!("GET {target} HTTP/1.1\r\n\r\n").as_bytes()).await.unwrap();
      let mut reply = String::new();
      stream.read_to_string(&mut reply).await.unwrap();
    }
    assert_eq!(waiting.await.unwrap(), Ok("that".to_string()));
  }
}
