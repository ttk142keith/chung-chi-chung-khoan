import { visibleBank } from './question-model.js';
/* Tải ngân hàng câu hỏi cho app học viên.
   - Đọc bankMeta/index (1 lượt đọc) → danh sách phần + mã băm.
   - Chỉ lấy các phần thuộc kỳ thi tài khoản được mở (luật bảo mật cũng chặn phần không được phép).
   - Phần nào trùng mã băm với bản đệm trên máy (IndexedDB) thì dùng lại, không tải lại.
   - Ghép lại đúng các biến của bản cũ: SUBJECTS, META, DATA, CCHN_DATA, CCHNQLQ_DATA. */
import { assemble } from './bank-format.js';
import { makeStore } from './bank-cache.js';
import { isStaff } from './common.js';

const cache = makeStore('cccm_bank_cache');

export function allowedChunks(meta, profile) {
  const mine = (profile && profile.programs) || [];
  const staff = isStaff(profile);
  return (meta.chunks || []).filter(c =>
    staff || !(c.programs || []).length || !mine.length || c.programs.some(p => mine.includes(p)));
}

export async function loadBank(be, profile, onProgress = () => {}) {
  const meta = await be.getBankMeta();
  if (!meta || !(meta.chunks || []).length) return { meta: null, datasets: null, fetched: 0, total: 0 };
  const want = allowedChunks(meta, profile);
  const cached = await cache.all().catch(() => new Map());
  let done = 0, fetched = 0;
  onProgress(0, want.length);

  const datas = new Array(want.length);
  const jobs = want.map((c, i) => async () => {
    const hit = cached.get(c.id);
    if (hit && hit.hash === c.hash) datas[i] = hit.data;
    else {
      const doc = await be.getBankChunk(c.id);
      datas[i] = doc.data;
      fetched++;
      cache.put(c.id, { hash: doc.hash || c.hash, data: doc.data }).catch(() => {});
    }
    onProgress(++done, want.length);
  });
  /* tải song song tối đa 4 phần */
  const queue = jobs.slice();
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => { while (queue.length) await queue.shift()(); }));

  /* dọn bản đệm của phần đã bị xoá / không còn được phép */
  const keep = new Set(want.map(c => c.id));
  const stale = [...cached.keys()].filter(k => !keep.has(k));
  if (stale.length) cache.del(stale).catch(() => {});

  const datasets = assemble(want.map((c, i) => ({ ...c, data: datas[i] })));
  return { meta, datasets: visibleBank(datasets), fetched, total: want.length };
}

/* Gọi khi đăng xuất: máy dùng chung không giữ lại câu hỏi */
export const clearBankCache = () => cache.clear().catch(() => {});
