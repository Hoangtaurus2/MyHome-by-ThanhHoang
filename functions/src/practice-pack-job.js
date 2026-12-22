// Lịch đêm (0.7.4): đổi gói câu hỏi Phòng tập cũ (còn đáp án) sang gói công khai không đáp án + bản đủ đáp án cho Admin,
// và ghi số KB của từng gói vào mục lục (Admin thấy dòng nhắc khi gói gần chạm 1 MB). Chạy lại nhiều lần không sao: chỉ ghi khi có thay đổi.
// Để người đang mở web cũ có thời gian tải lại, bước này chạy ban đêm chứ không chạy ngay lúc phát hành.
import { docKb, isPublicPack, publicQuestions, PACK_FORMAT } from './practice-pack-strip.js';

export async function stripOldPracticePacks(db) {
  const packs = await db.collection('practicePacks').get();
  let converted = 0;
  const kb = {};
  for (const pack of packs.docs) {
    const data = pack.data() || {};
    const adminRef = db.doc(`practiceAdminPacks/${pack.id}`);
    let full = null;
    if (!isPublicPack(data)) {
      const admin = await adminRef.get();
      const version = Number(data.version) || 0;
      full = data.questions || {};
      // Bản Admin mới hơn gói cũ (Admin đã sửa bằng web mới) thì giữ bản Admin.
      if (admin.exists && (Number(admin.data()?.version) || 0) > version) full = admin.data().questions || {};
      else await adminRef.set({ version, questions: full });
      await pack.ref.set({ version, format: PACK_FORMAT, questions: publicQuestions(full) });
      converted += 1;
    } else {
      full = (await adminRef.get()).data()?.questions || null;
    }
    if (full) kb[pack.id] = docKb(`practiceAdminPacks/${pack.id}`, { version: Number(data.version) || 0, questions: full });
  }
  const indexRef = db.doc('shared/practiceIndex');
  const index = (await indexRef.get()).data();
  const changes = {};
  for (const [packId, size] of Object.entries(kb)) if (index?.packs?.[packId] && index.packs[packId].kb !== size) changes[`packs.${packId}.kb`] = size;
  if (Object.keys(changes).length) await indexRef.update(changes);
  return { packs: packs.docs.length, converted, sized: Object.keys(changes).length };
}
