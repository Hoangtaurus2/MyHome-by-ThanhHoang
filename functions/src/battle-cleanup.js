// Dọn phòng thi đấu cũ (0.7.4): xoá phòng mở quá 1 ngày cùng danh sách người chơi bên trong. Chạy kèm lịch đêm nightlyLeaderboard.
export const BATTLE_KEEP_MS = 24 * 3_600_000;
export const BATTLE_BATCH = 200; // mỗi đêm dọn tối đa bấy nhiêu phòng, còn dư thì đêm sau dọn tiếp

export async function deleteOldBattles(db, now = new Date()) {
  const old = await db.collection('battles').where('createdAt', '<', new Date(now.getTime() - BATTLE_KEEP_MS)).limit(BATTLE_BATCH).get();
  for (const room of old.docs) await db.recursiveDelete(room.ref);
  return old.docs.length;
}
