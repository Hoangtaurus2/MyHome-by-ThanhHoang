// Tài nguyên công khai đã duyệt (sharedResources): câu truy vấn và phần hiển thị.
import { collection, getDocs, query, where } from './firestore-metered.js';
import { db } from '../firebase.js';
import { escapeHtml } from './access-policy.js';

export function publicResourceQuerySpec() {
  return { collection: 'sharedResources', where: ['visibility', '==', 'public'] };
}

export function renderPublicResources() {
  return `<main class="public-resources page"><section class="page-heading"><span class="eyebrow">My Home</span><h1>Tài nguyên công khai</h1><p>Khám phá những tài nguyên được chia sẻ công khai.</p><button class="primary-btn" type="button" data-public-login>Đăng nhập để vào nhà</button></section><div class="public-resource-list" data-public-resource-list aria-live="polite">Đang tải tài nguyên…</div></main>`;
}

export function mountPublicResources(root) {
  const list = root.querySelector('[data-public-resource-list]');
  getDocs(query(collection(db, 'sharedResources'), where('visibility', '==', 'public'))).then(snapshot => {
    const resources = snapshot.docs.map(item => item.data());
    list.innerHTML = resources.length
      ? resources.map(resource => `<article class="public-resource"><h2>${escapeHtml(resource.title || 'Tài nguyên')}</h2>${resource.description ? `<p>${escapeHtml(resource.description)}</p>` : ''}</article>`).join('')
      : 'Chưa có tài nguyên công khai.';
  }).catch(() => { list.textContent = 'Không thể tải tài nguyên công khai.'; });
}
