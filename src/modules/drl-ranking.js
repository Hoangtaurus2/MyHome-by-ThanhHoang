// Bảng xếp hạng Điểm rèn luyện (chỉ Admin, tab Sự kiện ở Phòng khách, anh chốt 2026-12-24):
// tên + tổng ĐRL học kì hiện tại của từng Member, tính từ phần theo dõi ĐRL họ tự tick/nhập (users/{uid}/timetable/drlMarks).
import { drlScore, drlTracking } from './drl-events.js';
import { escapeHtml } from './access-policy.js';

// members = [{ uid, name, marks, extra }] → [{ uid, name, total, rank }] xếp điểm cao trước, bằng điểm thì theo tên.
export function drlRankingRows(members = [], { semester = '', events = [] } = {}) {
  return members.map(member => {
    const found = drlTracking(member.marks || {}, { ensure: semester, events }).find(item => item.label === semester);
    const score = drlScore(found?.criteria || [], member.extra?.[semester] || {});
    return { uid: member.uid, name: member.name || 'Chưa đặt tên', total: score.shownTotal, rank: score.rank };
  }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'));
}

export function drlRankingHtml(rows, { semester = '', loading = false, error = false } = {}) {
  const head = `<header><h4>Bảng xếp hạng Điểm rèn luyện</h4><strong>${escapeHtml(semester)}</strong></header>`;
  const body = error ? '<p class="drl-part-empty">Chưa tải được bảng xếp hạng.</p>'
    : loading ? '<p class="drl-part-empty">Đang tải…</p>'
      : !rows?.length ? '<p class="drl-part-empty">Chưa có Member nào.</p>'
        : `<ol class="drl-ranking-list">${rows.map((row, at) => `<li class="${at < 3 ? `is-top is-top-${at + 1}` : ''}"><span class="drl-ranking-rank">${at + 1}</span><span class="drl-ranking-name">${escapeHtml(row.name)}</span><b>${row.total}<small> /100 · ${escapeHtml(row.rank)}</small></b></li>`).join('')}</ol>`;
  return `<section class="drl-track-semester drl-ranking">${head}${body}</section>`;
}

// Đọc mọi Member đang hoạt động + ô check ĐRL của từng người (Admin đọc được theo firestore.rules).
export async function loadDrlRankingMembers() {
  const [{ collection, doc, getDoc, getDocs, query, where }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const users = await getDocs(query(collection(db, 'users'), where('role', '==', 'member')));
  const active = users.docs.filter(user => user.data().status === 'active');
  return Promise.all(active.map(async user => {
    const data = (await getDoc(doc(db, 'users', user.id, 'timetable', 'drlMarks'))).data() || {};
    return { uid: user.id, name: user.data().displayName || user.data().email || '', marks: data.marks || {}, extra: data.extra || {} };
  }));
}
