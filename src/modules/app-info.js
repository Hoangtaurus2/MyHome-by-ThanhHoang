// Mục "Thông tin" trong menu tài khoản: danh sách phiên bản, bấm vào để xem nội dung cập nhật.
// Nhật ký phiên bản (~100 KB) KHÔNG nạp lúc mở trang: main.js tải sau khi trang đã hiện rồi truyền vào đây.
import { escapeHtml } from './access-policy.js';

export const CHANGE_GROUPS = [
  ['added', 'Thêm mới'],
  ['improved', 'Cải tiến'],
  ['fixed', 'Sửa lỗi'],
  ['removed', 'Bỏ đi']
];
export const STATUS_LABELS = { local: 'Đang thử', dev: 'Bản Dev', released: 'Đã phát hành', production: 'Đã phát hành' };

export const formatVersionDate = iso => { const [y, m, d] = String(iso || '').split('-'); return d ? `${d}.${m}.${y}` : ''; };

// Tên bản ở mục Thông tin (cũng là nhãn GitHub mỗi lần phát hành): dd.mm.yy.vxx, xx = lượt phát hành trong ngày (số bản cùng ngày trong nhật ký).
// Ví dụ 22.11.26.v02. Đổi từ yy.dd.mm sang ngày.tháng.năm ở 0.6.63 (anh chốt 2026-12-12).
export function buildLabel(entries = []) {
  const date = entries[0]?.date;
  const [y, m, d] = String(date || '').split('-');
  if (!d) return '';
  const count = entries.filter(entry => entry.date === date).length;
  return `${d}.${m}.${y.slice(2)}.v${String(count).padStart(2, '0')}`;
}

function versionItem(entry, index, open = false) {
  const groups = CHANGE_GROUPS
    .filter(([key]) => entry.changes?.[key]?.length)
    .map(([key, label]) => `<div class="version-group is-${key}"><span class="version-group-label">${label}</span><ul>${entry.changes[key].map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>`)
    .join('');
  const status = STATUS_LABELS[entry.status] || '';
  return `<details class="version-item"${index === 0 ? ' data-latest' : ''}${open ? ' open' : ''}>
    <summary><span class="version-number">v${escapeHtml(entry.version)}</span><span class="version-copy"><strong>${escapeHtml(entry.title)}</strong><small>${formatVersionDate(entry.date)}${status ? ` · <span class="version-status is-${escapeHtml(entry.status)}">${status}</span>` : ''}</small></span><i class="version-chevron" aria-hidden="true">›</i></summary>
    <div class="version-body">${groups}</div>
  </details>`;
}

// Mặc định chỉ hiện 2 phiên bản mới nhất; bấm "Xem tất cả" để mở cả danh sách.
export function renderAppInfo(entries = []) {
  return `<section class="app-info" aria-label="Thông tin phiên bản">
    <div class="app-info-head"><strong>Thông tin</strong><small>My Home · phiên bản ${escapeHtml(entries[0]?.version || '')}</small></div>
    <div class="version-list">${entries.slice(0, 2).map(versionItem).join('')}${entries.length > 2 ? `<details class="version-more"><summary>Xem tất cả ${entries.length} phiên bản</summary><div class="version-list">${entries.slice(2).map((entry, index) => versionItem(entry, index + 2)).join('')}</div></details>` : ''}</div>
  </section>`;
}

// Menu Tài khoản › Thông tin: cập nhật mới nhất mở sẵn, các bản cũ nằm trong "Xem tất cả".
export function renderLatestInfo(entries = []) {
  if (!entries.length) return '';
  return `<div class="version-list">${versionItem(entries[0], 0, true)}${entries.length > 1 ? `<details class="version-more"><summary>Xem tất cả ${entries.length} phiên bản</summary><div class="version-list">${entries.slice(1).map((entry, index) => versionItem(entry, index + 1)).join('')}</div></details>` : ''}</div>`;
}
