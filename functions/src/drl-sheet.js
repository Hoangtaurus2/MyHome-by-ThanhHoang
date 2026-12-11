// Ghi sheet ĐRL từ web (tiện ích MyHome quét Facebook trên trình duyệt, web gọi Cloud Function drlWriteTab).
// Giống lệnh drl_write_tab của app Mac: ghi tiếp vào trang tính `tab`, chưa có trang thì tạo kèm hàng tiêu đề.
// Máy chủ dùng tài khoản dịch vụ mặc định của Cloud Functions: anh phải chia sẻ sheet ĐRL cho email đó (quyền Chỉnh sửa).
export const DRL_SHEET_ID = '1jpHWTIi8f7V2LgUwqBVpzywAAzr3jLhv1JBEONyFeS8';
const SHEETS = `https://sheets.googleapis.com/v4/spreadsheets/${DRL_SHEET_ID}`;

// Kiểm tra dữ liệu gửi lên; trả { tab, header, rows } hoặc null.
export function normalizeWrite(data) {
  const tab = String(data?.tab || '').trim();
  const header = Array.isArray(data?.header) ? data.header.map(cell => String(cell ?? '')) : [];
  const rows = Array.isArray(data?.rows) ? data.rows : [];
  if (!tab || [...tab].length > 60 || !header.length || header.length > 20 || rows.length > 500) return null;
  if (rows.some(row => !Array.isArray(row) || row.length !== header.length)) return null;
  const clean = rows.map(row => row.map(cell => String(cell ?? '').slice(0, 20000)));
  return { tab, header, rows: clean };
}

export const sheetRange = (tab, cells) => `'${tab.replace(/'/g, "''")}'!${cells}`;

async function accessToken() {
  const response = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/spreadsheets', { headers: { 'Metadata-Flavor': 'Google' } });
  if (!response.ok) throw new Error('Máy chủ không lấy được quyền Google.');
  return (await response.json()).access_token;
}

async function call(token, url, options = {}) {
  const response = await fetch(url, { ...options, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Google Sheets báo lỗi: ${body?.error?.message || response.status}`);
  return body;
}

export async function writeTab({ tab, header, rows }) {
  const token = await accessToken();
  const info = await call(token, `${SHEETS}?fields=sheets.properties.title`);
  if (!(info.sheets || []).some(sheet => sheet.properties?.title === tab)) {
    await call(token, `${SHEETS}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab, gridProperties: { frozenRowCount: 1 } } } }] }) });
    await call(token, `${SHEETS}/values/${encodeURIComponent(sheetRange(tab, 'A1'))}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [header] }) });
  }
  if (!rows.length) return 0;
  await call(token, `${SHEETS}/values/${encodeURIComponent(sheetRange(tab, 'A:A'))}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { method: 'POST', body: JSON.stringify({ values: rows }) });
  return rows.length;
}
