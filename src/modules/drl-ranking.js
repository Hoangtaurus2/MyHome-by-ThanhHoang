// Bảng xếp hạng Điểm rèn luyện (tab Sự kiện ở Phòng khách, Admin + Member xem, anh chốt 2026-12-24):
// tên + tổng ĐRL học kì hiện tại của từng User/Member (từ 0.7.20, kể cả tài khoản thử nghiệm), tính từ phần theo dõi ĐRL họ tự tick/nhập (users/{uid}/timetable/drlMarks).
import { drlScore, drlTracking } from './drl-events.js';
import { escapeHtml } from './access-policy.js';
import { boardName } from '../../functions/src/fire-rules.js';

// members = [{ uid, name, marks, extra }] → [{ uid, name, total, rank }] xếp điểm cao trước, bằng điểm thì theo tên.
export function drlRankingRows(members = [], { semester = '', events = [] } = {}) {
  return members.map(member => {
    const found = drlTracking(member.marks || {}, { ensure: semester, events }).find(item => item.label === semester);
    const score = drlScore(found?.criteria || [], member.extra?.[semester] || {});
    // Tên lót + tên, giống Bảng xếp hạng chung ("Trần Thanh Hoàng (Taurus)" → "Thanh Hoàng").
    return { uid: member.uid, name: boardName(member.name), total: score.shownTotal, rank: score.rank };
  }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'));
}

// Mặc định hiện 5 người dẫn đầu; còn lại nằm trong "Xem cả bảng" (bấm mới mở, nhớ trạng thái qua data-drl-open). anh chốt 2026-12-25.
export const RANKING_TOP = 5;
const rankingRow = (row, at) => `<li class="${at < 3 ? `is-top is-top-${at + 1}` : ''}"><span class="drl-ranking-rank">${at + 1}</span><span class="drl-ranking-name">${escapeHtml(row.name)}</span><b>${row.total}<small> /100 · ${escapeHtml(row.rank)}</small></b></li>`;
// Ai còn 30/100 trở xuống (gần như chưa tự theo dõi) thì không hiện trên bảng (anh chốt 2026-12-26).
export const RANKING_MIN_TOTAL = 30;
export function drlRankingHtml(allRows, { semester = '', loading = false, error = false, open = false } = {}) {
  const rows = (allRows || []).filter(row => Number(row.total) > RANKING_MIN_TOTAL);
  const head = `<header><h4>Bảng xếp hạng Điểm rèn luyện</h4><strong>${escapeHtml(semester)}</strong></header>`;
  const rest = (rows || []).slice(RANKING_TOP);
  const more = rest.length ? `<details class="drl-ranking-more" data-drl-open="ranking-all"${open ? ' open' : ''}><summary><span class="is-closed">Xem cả bảng (${rows.length} người)</span><span class="is-open">Thu gọn</span></summary><ol class="drl-ranking-list" start="${RANKING_TOP + 1}">${rest.map((row, i) => rankingRow(row, RANKING_TOP + i)).join('')}</ol></details>` : '';
  const body = error ? '<p class="drl-part-empty">Chưa tải được bảng xếp hạng.</p>'
    : loading ? '<p class="drl-part-empty">Đang tải…</p>'
      : !rows?.length ? '<p class="drl-part-empty">Chưa có ai.</p>'
        : `<ol class="drl-ranking-list">${rows.slice(0, RANKING_TOP).map(rankingRow).join('')}</ol>${more}`;
  return `<section class="drl-track-semester drl-ranking">${head}${body}</section>`;
}

// Đọc mọi User/Member đang hoạt động + ô check ĐRL của từng người (Admin đọc được theo firestore.rules).
export const DRL_RANKING_ROLES = ['user', 'member'];
export async function loadDrlRankingMembers() {
  const [{ collection, doc, getDoc, getDocs, query, where }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const users = await getDocs(query(collection(db, 'users'), where('role', 'in', DRL_RANKING_ROLES)));
  // Tài khoản thử nghiệm (vd "Hoàng Member") vẫn lên bảng (anh chốt 2026-12-25).
  const active = users.docs.filter(user => user.data().status === 'active');
  return Promise.all(active.map(async user => {
    const data = (await getDoc(doc(db, 'users', user.id, 'timetable', 'drlMarks'))).data() || {};
    return { uid: user.id, name: user.data().displayName || user.data().email || '', marks: data.marks || {}, extra: data.extra || {} };
  }));
}

// Member cũng xem bảng (anh chốt 2026-12-24) nhưng không được đọc ô check của người khác, nên mỗi Member tự ghi
// tổng điểm của mình vào drlScores/{uid} { name, semester, total, rank } (firestore.rules). Admin mở bảng thì ghi bù
// cho Member chưa mở app. Điểm vốn do Member tự tick/nhập nên ghi tổng không mở thêm đường gian lận nào.
export const scoreEntry = (row, semester) => ({ name: String(row.name || '').slice(0, 100), semester, total: Number(row.total) || 0, rank: row.rank || '' });
export const sameScore = (a, b) => Boolean(a && b) && a.name === b.name && a.semester === b.semester && a.total === b.total && a.rank === b.rank;


// Khách (chưa đăng nhập): đọc bản rút gọn shared/drlRanking do máy chủ ghi (functions/src/drl-ranking-public.js).
export async function loadPublicDrlRanking(semester) {
  const [{ doc, getDoc }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const data = (await getDoc(doc(db, 'shared', 'drlRanking'))).data();
  return data?.semester === semester && Array.isArray(data.rows) ? data.rows.map(({ name, total, rank }) => ({ name, total, rank })) : [];
}

// Bảng chung không có mã tài khoản: dòng của mình nhận ra bằng tên + điểm đã lưu lúc tải, thay bằng điểm đang tính.
export function mergePublicOwn(rows = [], saved = null, own = null) {
  const at = saved ? rows.findIndex(row => row.name === saved.name && row.total === saved.total) : -1;
  const rest = at < 0 ? [...rows] : rows.filter((_, index) => index !== at);
  if (own) rest.push({ name: own.name, total: own.total, rank: own.rank });
  return rest.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'vi'));
}

export async function loadOwnDrlScore(uid) {
  const [{ doc, getDoc }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  return (await getDoc(doc(db, 'drlScores', uid))).data() || null;
}

export async function loadDrlScores(semester) {
  const [{ collection, getDocs, query, where }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  const snapshot = await getDocs(query(collection(db, 'drlScores'), where('semester', '==', semester)));
  return snapshot.docs.map(item => ({ uid: item.id, ...item.data() }));
}

// Admin bỏ khỏi bảng: người không còn là User/Member đang hoạt động.
export async function deleteDrlScore(uid) {
  const [{ deleteDoc, doc }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  await deleteDoc(doc(db, 'drlScores', uid));
}

export async function saveDrlScore(uid, entry) {
  const [{ doc, serverTimestamp, setDoc }, { db }] = await Promise.all([import('./firestore-metered.js'), import('../firebase.js')]);
  await setDoc(doc(db, 'drlScores', uid), { ...entry, updatedAt: serverTimestamp() });
}
