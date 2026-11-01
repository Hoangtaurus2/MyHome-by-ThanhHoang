// Nối MyHome với kho Obsidian: tên thư mục/file an toàn, ghi chú buổi học, bộ thẻ → Markdown.
// Không phụ thuộc Firebase/Tauri để kiểm thử được.
import { CHOICE_LETTERS } from './anki-cards.js';
import { TITLE_PREFIX, formatSessionDate, lessonLines } from './library-link.js';

export const NOTE_TEMPLATE = '_Mẫu/Bài giảng.md';
export const CARDS_FOLDER = 'Thẻ lật';
export const CARDS_NOTICE = 'Tự xuất từ MyHome — sửa trên MyHome';
export const MYHOME_LIBRARY_URL = 'https://thanhhoang.web.app/#library';
const FALLBACK_TEMPLATE = '---\nhoc-phan: \ngiang-vien: \nbuoi: \nngay: \nmyhome: \n---\n\n# {{title}}\n';
const MAX_NAME = 80;
const IMAGE = '[ảnh]';
// Em-space không bị Markdown bỏ đi đầu dòng và không biến dòng thành khối code như Tab.
const INDENT = '  ';

// Bỏ các ký tự Obsidian/macOS không cho dùng trong tên.
export function safeName(value, fallback = 'Chưa đặt tên') {
  const clean = String(value ?? '').normalize('NFC').replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').slice(0, MAX_NAME).replace(/^[\s.]+|[\s.]+$/g, '');
  return clean || fallback;
}

// "Học kỳ 4" bắt đầu 03/09/2026 → "HK4 2026-2027". Năm học đổi vào tháng 8.
export function semesterFolder(semester) {
  const number = String(semester?.name || '').match(/\d+/)?.[0] || '';
  const [, month, year] = String(semester?.startDate || '').match(/^\d{2}\/(\d{2})\/(\d{4})$/) || [];
  if (!year) return safeName(`HK${number}`);
  const first = Number(month) >= 8 ? Number(year) : Number(year) - 1;
  return safeName(`HK${number} ${first}-${first + 1}`);
}

const lecturerFolder = name => safeName(String(name || '').replace(TITLE_PREFIX, ''));

export function sessionNotePath({ semester, course, lecturerName, label, date }) {
  const session = safeName([label, formatSessionDate(date)].filter(Boolean).join(' - '));
  return `${semesterFolder(semester)}/${safeName(course?.name)}/${lecturerFolder(lecturerName)}/${session}/Ghi chú.md`;
}

export function fillLessonNote(template, { course, lecturerName, label, date, title }) {
  const fields = { 'hoc-phan': course?.name || '', 'giang-vien': lecturerName || '', buoi: label || '', ngay: date || '', myhome: MYHOME_LIBRARY_URL };
  const heading = [label, lessonLines(title).filter(Boolean).join(' · ')].filter(Boolean).join(': ');
  return Object.entries(fields)
    .reduce((text, [key, value]) => text.replace(new RegExp(`^${key}:.*$`, 'm'), () => `${key}: ${JSON.stringify(value)}`), template || FALLBACK_TEMPLATE)
    .replaceAll('{{title}}', () => heading);
}

// Giữ thụt lề; dòng bắt đầu bằng # hay --- không được biến thành tiêu đề, gạch ngang của Markdown.
function bodyLine(line) {
  const [, lead, rest] = line.match(/^([\t ]*)(.*)$/);
  return INDENT.repeat((lead.match(/\t| {4}/g) || []).length) + rest.replace(/^(#|-{3,}|={3,})/, '\\$1');
}
const bodyText = value => (value || '').split('\n').map(bodyLine).join('\n');

function cardBlock(title, parts) {
  const [first, ...more] = (title || IMAGE).split('\n');
  const body = [bodyText(more.join('\n').trim()), ...parts].filter(Boolean).join('\n\n');
  return `### ${first.trim()}${body ? `\n\n${body}` : ''}`;
}

export function cardToMarkdown(card) {
  if (card.type === 'mcq') {
    const choices = card.choices.map((choice, index) => `- ${CHOICE_LETTERS[index]}. ${choice.replace(/\s*\n\s*/g, ' ')}${index === card.correct ? ' ✓' : ''}`).join('\n');
    return cardBlock(card.question, [card.question && card.image ? IMAGE : '', choices, bodyText(card.explanation)]);
  }
  if (card.type === 'occlusion') {
    return cardBlock(card.title, [card.title ? IMAGE : '', card.masks.map(mask => `- ${mask.label}`).join('\n')]);
  }
  return cardBlock(card.front, [card.front && card.frontImage ? IMAGE : '', bodyText(card.back), card.backImage ? IMAGE : '']);
}

// Thẻ đang ẩn không xuất, giống lúc học không thấy.
export const visibleCards = cards => (cards || []).filter(card => !card.hidden);

export const deckToMarkdown = cards => `${[CARDS_NOTICE, ...visibleCards(cards).map(cardToMarkdown)].join('\n\n')}\n`;

// Hai bộ thẻ trùng tên (hai giảng viên cùng học phần) không được ghi đè nhau: thêm số theo thứ tự deckId.
export function deckFilePaths(decks) {
  const used = new Map();
  return new Map([...decks].sort((a, b) => a.id.localeCompare(b.id)).map(deck => {
    const title = lessonLines(deck.title)[0] || (deck.number ? `Buổi ${deck.number}` : deck.id);
    const base = `${CARDS_FOLDER}/${safeName(deck.courseName, 'Học phần khác')} - ${safeName(title)}`;
    const key = base.toLocaleLowerCase('vi');
    const count = (used.get(key) || 0) + 1;
    used.set(key, count);
    return [deck.id, `${base}${count > 1 ? ` (${count})` : ''}.md`];
  }));
}
