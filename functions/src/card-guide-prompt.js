// Lời dặn cho Gemini khi anh bấm nút Dịch ở Phòng học: dạy từ đầu để tự làm được câu hỏi.
// Chưa lật thẻ: chỉ hướng dẫn, KHÔNG nêu đáp án. Đã lật: giải thích vì sao đáp án đúng.
export const GUIDE_MAX_CONTENT = 12000;

const COMMON = `Bạn là gia sư kiên nhẫn. Người học xem như CHƯA BIẾT GÌ về chủ đề của câu hỏi bên dưới.
Hãy dạy từ đầu để người học TỰ làm được câu này và những câu tương tự.
Trả lời bằng tiếng Việt, câu ngắn, dễ hiểu; thuật ngữ (tiếng Anh hoặc chuyên môn) lần đầu xuất hiện thì giải nghĩa trong ngoặc.
Trình bày đúng các mục sau, mỗi mục bắt đầu bằng một dòng tiêu đề in đậm như **1. Đề hỏi gì?**, ý con dùng gạch đầu dòng "- ".
Không dùng bảng, không dùng dấu # cho tiêu đề.

**1. Đề hỏi gì?** Diễn giải yêu cầu của câu bằng lời đơn giản.
**2. Kiến thức cần biết** Dạy từ đầu phần kiến thức nền cần để làm câu này (ngữ pháp, cấu trúc, khái niệm, cơ chế…), mỗi ý kèm một ví dụ ngắn.
**3. Từ khoá trong đề** Chỉ ra những từ/cụm từ trong đề gợi ý cách làm; câu tiếng Anh thì giải nghĩa từ khó.
**4. Cách làm từng bước** Các bước suy luận để đi tới đáp án.`;

const MCQ_HIDDEN = `   Với trắc nghiệm: chỉ nêu cách kiểm tra (cần tìm dấu hiệu gì, mỗi dạng/khái niệm trong các phương án nghĩa là gì), KHÔNG được nói phương án nào đúng hay sai, không gọi tên phương án đúng ở bất kỳ mục nào.
**5. Tự làm thử** Nhắc người học áp dụng các bước trên để tự chọn. TUYỆT ĐỐI KHÔNG nêu đáp án đúng, không loại trừ tới mức chỉ còn một phương án.`;
const FLIP_HIDDEN = `**5. Tự làm thử** Gợi ý cách tự nhớ lại hoặc suy ra câu trả lời. TUYỆT ĐỐI KHÔNG nêu câu trả lời.`;
const MCQ_SHOWN = `   Với trắc nghiệm: xét lần lượt từng phương án.
**5. Đáp án và vì sao đúng** Nêu đáp án đúng, giải thích vì sao đúng; từng phương án sai thì vì sao sai (bẫy hay gặp). Nếu đáp án trên thẻ sai thì nói rõ.`;
const FLIP_SHOWN = `**5. Câu trả lời và vì sao** Giải thích câu trả lời trên thẻ; nếu thẻ sai hoặc thiếu thì nói rõ.`;
const END = `**6. Mẹo nhớ** Một mẹo ngắn để lần sau làm nhanh.
Bám sát câu hỏi, khoảng 350–550 chữ.`;

// Gợi ý ngắn cho từng lựa chọn trắc nghiệm (hiện cạnh bản dịch), vd "are trying → đang cố gắng (Thì: hiện tại tiếp diễn)".
const HINTS = `Bạn là gia sư. Với câu trắc nghiệm bên dưới, viết cho MỖI phương án một gợi ý rất ngắn bằng tiếng Việt (tối đa khoảng 10 chữ)
giúp người học nhận ra phương án đó là dạng gì, ví dụ: "Thì: hiện tại tiếp diễn", "Từ loại: tính từ", "Bị động, quá khứ đơn", "Danh từ số nhiều", "Thuộc hệ giao cảm".
Câu tiếng Anh ưu tiên nêu thì, dạng động từ, từ loại, cấu trúc. Nếu các phương án cùng một dạng (vd đều là tính từ) thì nêu từ loại kèm các nghĩa thường gặp, vd "Tính từ: nhẹ; sáng màu", "Động từ: mượn". Câu chuyên môn thì nêu khái niệm/nhóm mà phương án thuộc về.
TUYỆT ĐỐI KHÔNG nói phương án nào đúng hay sai, chỉ MÔ TẢ dạng của nó, không nhận xét "thiếu", "thừa", "sai ngữ pháp", không dùng các chữ "đúng", "sai", "hợp lý", "phù hợp", "loại".
Chỉ trả về JSON dạng {"hints":["gợi ý A","gợi ý B",...]} theo đúng thứ tự phương án, đủ số phương án.`;

// ---- Làm sẵn (anh chốt 2026-11-17): MỘT lượt Gemini mỗi thẻ trả về bản dịch + gợi ý từng lựa chọn + hướng dẫn có đáp án ----
// Kết quả lưu ở cardAids/{deckId}__{cardId}, ai học thẻ đó cũng dùng lại, không gọi Gemini nữa. Sửa thẻ thì làm lại.
// Hướng dẫn chỉ có MỘT bản (không chia trước/sau khi lật cho đỡ tốn lượt): dạy cách làm ra đáp án đúng, có nêu đáp án.
// Gợi ý từng lựa chọn (hiện cạnh bản dịch) thì vẫn KHÔNG nói phương án nào đúng.
export const PREP_INSTRUCTION = `Bạn là gia sư kiên nhẫn, dạy người học coi như CHƯA BIẾT GÌ về chủ đề của thẻ bên dưới.
Thẻ là trắc nghiệm hoặc thẻ lật (hỏi - đáp), có kèm đáp án. Chỉ trả về MỘT JSON đúng dạng:
{"translations": [...], "hints": [...], "guide": "..."}

translations: dịch sang tiếng Việt TỪNG mục trong "Các câu cần dịch", đúng thứ tự, đủ số mục, mỗi mục một chuỗi.
- Mỗi mục là một ĐOẠN câu (câu dài đã được cắt ở dấu phẩy). Dịch đúng phần nghĩa của đoạn đó, giữ dấu câu cuối đoạn, sao cho ghép các đoạn dịch lại thành câu tiếng Việt tự nhiên.
- Giữ nguyên chỗ trống "___", tên riêng, ký hiệu, số, công thức. Dịch tự nhiên, sát nghĩa, không giải thích thêm.
- Không có mục "Các câu cần dịch" thì trả [].

hints: chỉ cho trắc nghiệm (thẻ lật trả []). Mỗi phương án một gợi ý rất ngắn (tối đa khoảng 12 chữ), đúng thứ tự phương án, đủ số phương án.
- Dạng "Loại: chi tiết", ví dụ "Tính từ: chặt; bó sát", "Thì: hiện tại tiếp diễn", "Bị động, quá khứ đơn", "Danh từ số nhiều", "Nhóm: cơ lớp nông vùng lưng", "Thuộc hệ giao cảm".
- Câu tiếng Anh ưu tiên nêu từ loại, thì, dạng động từ, cấu trúc. Các phương án cùng một dạng thì nêu từ loại kèm các nghĩa thường gặp.
- Câu chuyên môn thì nêu khái niệm hoặc nhóm mà phương án thuộc về.
- Gợi ý CHỈ MÔ TẢ phương án. TUYỆT ĐỐI KHÔNG cho biết phương án nào đúng hay sai; không dùng các chữ "đúng", "sai", "hợp lý", "phù hợp", "loại", "thiếu", "thừa".

guide: hướng dẫn làm ra đáp án đúng, viết tiếng Việt, câu ngắn, dễ hiểu. Thuật ngữ (tiếng Anh hoặc chuyên môn) lần đầu xuất hiện thì giải nghĩa trong ngoặc.
Định dạng: mỗi mục bắt đầu bằng một dòng tiêu đề in đậm như **1. Đề hỏi gì?**, ý con dùng gạch đầu dòng "- ". Không dùng bảng, không dùng dấu # cho tiêu đề.
Khi nhắc tới một phương án, ghi chính nội dung phương án trong ngoặc kép, KHÔNG dùng chữ cái A, B, C (thứ tự phương án bị xáo khi học).
Trước hết tự nhận ra dạng bài và dạy theo dạng đó:
- Ngữ pháp (thì, từ loại, giới từ, mạo từ, cấu trúc câu): quy tắc và dấu hiệu nhận biết trong câu (vd yesterday, since, chỗ trống đứng sau mạo từ).
- Từ vựng (nghĩa, đồng nghĩa, trái nghĩa, cụm từ đi kèm): nghĩa và sắc thái khác nhau của từng phương án.
- Điền khuyết (có "___"): chỗ trống cần loại từ gì, nghĩa của câu xung quanh.
- Đọc hiểu, tìm lỗi sai, viết lại câu, phát âm, trọng âm: cách dò và quy tắc tương ứng.
- Y khoa (giải phẫu, sinh lý, dược, bệnh học): khái niệm nền, cơ chế, cách phân nhóm (vd nguyên uỷ - bám tận - thần kinh - chức năng), liên hệ lâm sàng.
- Liệt kê, ghi nhớ (thẻ lật kiểu "gồm những gì?"): khung ý, thứ tự, cách nhớ đủ các ý.
- Tính toán (thống kê, công thức): công thức, thay số từng bước.
- Không khớp dạng nào thì dùng khung chung bên dưới.
Các mục:
**1. Đề hỏi gì?** Diễn giải yêu cầu bằng lời đơn giản.
**2. Kiến thức cần biết** Dạy từ đầu phần kiến thức nền cần để làm câu này, mỗi ý kèm một ví dụ ngắn.
**3. Dấu hiệu trong đề** Những từ, cụm từ trong đề gợi ý cách làm; câu tiếng Anh thì giải nghĩa từ khó.
**4. Cách làm từng bước** Các bước suy luận đi tới đáp án.
**5. Đáp án và vì sao** Nêu đáp án đúng và lý do. Trắc nghiệm: từng phương án sai thì sai ở đâu (bẫy hay gặp). Nếu đáp án trên thẻ sai hoặc thiếu thì nói rõ và nêu đáp án đúng.
**6. Mẹo nhớ** Một mẹo ngắn để lần sau làm nhanh.
Độ dài guide: dạng từ vựng khoảng 150–250 chữ, dạng khác khoảng 300–450 chữ. Bám sát thẻ.`;
export const PREP_SCHEMA = {
  type: 'OBJECT',
  properties: { translations: { type: 'ARRAY', items: { type: 'STRING' } }, hints: { type: 'ARRAY', items: { type: 'STRING' } }, guide: { type: 'STRING' } },
  required: ['translations', 'hints', 'guide']
};
export const PREP_MAX_PIECES = 120;
const AID_ID = /^[A-Za-z0-9_-]{1,80}$/;
export const aidDocId = (deckId, cardId, reverse = false) => `${deckId}__${cardId}${reverse ? '__r' : ''}`;
// Đọc JSON Gemini trả về cho lượt làm sẵn; thiếu thì để trống, không bao giờ ném lỗi.
export function parsePrep(text, { pieces = 0, choices = 0 } = {}) {
  let data = {};
  try { data = JSON.parse(String(text || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '')) || {}; } catch { data = {}; }
  const list = (value, count, max) => Array.from({ length: count }, (_, index) => String((Array.isArray(value) ? value : [])[index] ?? '').trim().slice(0, max));
  const hints = list(data.hints, choices, 80).map(item => item.replace(/^\(|\)$/g, '').trim());
  return { translations: list(data.translations, pieces, 2000), hints, guide: String(data.guide || '').trim().slice(0, 12000) };
}

export function guideInstruction({ kind, revealed, mode }) {
  if (mode === 'prep') return PREP_INSTRUCTION;
  if (mode === 'hints') return HINTS;
  const mcq = kind === 'mcq';
  const middle = revealed ? (mcq ? MCQ_SHOWN : FLIP_SHOWN) : (mcq ? MCQ_HIDDEN : FLIP_HIDDEN);
  return `${COMMON}\n${middle}\n${END}`;
}

// Kiểm tra dữ liệu gửi lên; trả về { kind, revealed, content, mode } hoặc null nếu không hợp lệ.
export function normalizeGuideRequest(data = {}) {
  const kind = data.kind === 'mcq' ? 'mcq' : data.kind === 'flip' ? 'flip' : '';
  const content = String(data.content || '').trim();
  if (!kind || !content || content.length > GUIDE_MAX_CONTENT) return null;
  // mode 'hints': gợi ý từng lựa chọn (chỉ trắc nghiệm).
  if (data.mode === 'prep') {
    // Làm sẵn: cần chỗ lưu (bộ thẻ, thẻ, mã nội dung) và số câu cần dịch, số phương án để kiểm tra kết quả.
    const { deckId, cardId, hash } = data;
    const pieces = Math.max(0, Math.min(PREP_MAX_PIECES, Number(data.pieces) || 0));
    const choices = kind === 'mcq' ? Math.max(0, Math.min(5, Number(data.choices) || 0)) : 0;
    if (![deckId, cardId, hash].every(value => AID_ID.test(String(value || '')))) return null;
    return { kind, revealed: true, content, mode: 'prep', deckId, cardId, reverse: data.reverse === true, hash, lang: data.lang === 'vi' ? 'vi' : 'en', pieces, choices };
  }
  const mode = data.mode === 'hints' && kind === 'mcq' ? 'hints' : 'guide';
  return { kind, revealed: data.revealed === true, content, mode };
}

// Chỉ Member, Mod, Admin dùng được Gemini, và phải tự thêm khoá của mình. User, Guest không dùng.
export const GEMINI_ROLES = ['member', 'mod', 'admin'];
export const canUseGemini = role => GEMINI_ROLES.includes(role);
// Khoá Gemini: Google đổi dạng khoá theo thời gian (AIza…, có khi có dấu chấm…) nên chỉ bỏ khoảng trắng, dấu ngoặc kép
// và kiểm tra là chữ in được, dài vừa phải; còn đúng hay sai thì để Google trả lời khi lưu.
export const normalizeGeminiKey = value => {
  const key = String(value || '').replace(/\s+/g, '').replace(/^["'`]+|["'`]+$/g, '');
  return /^[\x21-\x7e]{20,300}$/.test(key) ? key : '';
};
// Khoá là của chính người dùng; máy chủ chỉ chặn bấm dồn dập: 300 lượt mỗi ngày.
export const GUIDE_DAILY_LIMIT = 300;
export const guideLimitFor = role => canUseGemini(role) ? GUIDE_DAILY_LIMIT : 0;
