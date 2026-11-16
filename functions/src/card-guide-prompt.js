// Lời dặn cho Gemini khi anh bấm nút Dịch ở Phòng học: dạy từ đầu để tự làm được câu hỏi.
// Chưa lật thẻ: chỉ hướng dẫn, KHÔNG nêu đáp án. Đã lật: giải thích vì sao đáp án đúng.
export const GUIDE_MAX_CONTENT = 6000;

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

export function guideInstruction({ kind, revealed, mode }) {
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
