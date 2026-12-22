// Menu nhỏ khi bấm biểu tượng tiện ích: Cập nhật TKB, Lấy bài viết mới, Sửa prompt, Thông tin.
import { DEFAULT_PROMPTS } from './prompts.js';
import { AUTHOR, EXT_CHANGELOG } from './info.js';

const main = document.querySelector('main');
const back = document.querySelector('.back');
const esc = value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function go(view) {
  main.dataset.view = view;
  back.hidden = view === 'menu';
  if (view === 'prompt') loadPromptForm();
  if (view === 'info') renderInfo();
}
document.addEventListener('click', event => {
  const target = event.target.closest('[data-go]');
  if (target) go(target.dataset.go);
});

// Cập nhật TKB
document.querySelector('[data-run-hiu]').addEventListener('click', async event => {
  event.target.disabled = true;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.runtime.sendMessage({ type: 'hiu-run', tab: { id: tab.id, url: tab.url || '', index: tab.index } });
  document.querySelector('[data-hiu-status]').textContent = 'Đang mở lịch HIU và My Home…';
});

// Lấy bài viết mới: mở thẳng trang trung tâm điều khiển quét (tab riêng, menu nhỏ tự đóng khi bấm ra ngoài).
document.querySelector('[data-open-drl]').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('drl.html') });
  window.close();
});

// Sửa prompt
async function loadPromptForm() {
  const { prompts } = await chrome.storage.local.get('prompts');
  for (const box of document.querySelectorAll('[data-prompt]')) box.value = prompts?.[box.dataset.prompt]?.trim() || DEFAULT_PROMPTS[box.dataset.prompt];
  document.querySelector('[data-prompt-status]').textContent = prompts ? 'Đang dùng prompt anh đã sửa.' : 'Đang dùng prompt mặc định.';
}
document.querySelector('[data-save]').addEventListener('click', async () => {
  const prompts = Object.fromEntries([...document.querySelectorAll('[data-prompt]')].map(box => [box.dataset.prompt, box.value.trim()]));
  await chrome.storage.local.set({ prompts });
  document.querySelector('[data-prompt-status]').textContent = 'Đã lưu. Lần hỏi AI sau sẽ dùng prompt này.';
});
document.querySelector('[data-reset]').addEventListener('click', async () => {
  await chrome.storage.local.remove('prompts');
  await loadPromptForm();
  document.querySelector('[data-prompt-status]').textContent = 'Đã khôi phục prompt mặc định.';
});

// Thông tin
function renderInfo() {
  const version = chrome.runtime.getManifest().version;
  const latest = EXT_CHANGELOG[0];
  document.querySelector('[data-info]').innerHTML = `
    <div class="info-card"><h3>MyHome ${esc(version)}</h3><p class="muted">Phát hành ${esc(latest.date.split('-').reverse().join('/'))}</p></div>
    ${EXT_CHANGELOG.map(entry => `<div class="info-card"><h3>Bản ${esc(entry.version)} <span class="muted">· ${esc(entry.date.split('-').reverse().join('/'))}</span></h3><ul>${entry.changes.map(change => `<li>${esc(change)}</li>`).join('')}</ul></div>`).join('')}
    <div class="info-card"><h3>${esc(AUTHOR.name)}</h3><p class="muted">${esc(AUTHOR.note)}</p><p><a href="${esc(AUTHOR.web)}" target="_blank">${esc(AUTHOR.web.replace('https://', ''))}</a></p></div>`;
}
