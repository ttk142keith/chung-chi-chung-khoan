/* Gắn phần luyện đề / thi thử / lý thuyết của bản cũ vào app online.
   Khi auth-gate.js phát 'cccm:bank-ready' (đã tải xong ngân hàng câu hỏi của tài khoản):
     1. nạp css/practice.css + khung js/practice/ontap.html vào <div id="practice"> trong #appMain
     2. kéo tiến độ của tài khoản từ máy chủ về localStorage (progress-sync.js; chờ tối đa 10 giây)
     3. đặt window.__CCCM_PRACTICE = {bank (bản sao), uid, programs, onChange, onAnswer, onExam}
        — ontap.js gọi các hàm on… khi ghi tiến độ / trả lời câu / nộp bài; nó tự gắn thêm refresh(keys)
     4. nạp js/practice/ontap.js (script thường, chạy 1 lần — mã cũ khai báo biến toàn cục).
   Vì mã cũ chỉ khởi động được 1 lần mỗi trang:
     - đăng xuất / bị chặn ('cccm:app-leave'): dừng đồng bộ, cất khung đi, chưa tải lại (để màn đăng nhập còn hiện thông báo);
     - vào lại app hoặc ngân hàng câu hỏi được tải lại (đổi kỳ thi được mở, đổi vai trò): tải lại trang.
   window.CCCM.flushProgress(): gửi nốt tiến độ chưa đồng bộ — auth-gate.js gọi trước khi đăng xuất. */
import { PROGRAMS, isStaff, esc } from './common.js';
import { createSync } from './progress-sync.js';

const VER = '20261218a';                    // đổi khi sửa các file bên dưới để trình duyệt không dùng bản cũ
const st = { started: false, sync: null };
// Phase 1 chỉ mở trang học. Phase 2 cung cấp hàm tải Quảng trường theo QUANG-TRUONG.md.
const loadPlaza = null;

window.addEventListener('cccm:bank-ready', e => {
  if (st.started) return location.reload();
  st.started = true;
  mount(e.detail).catch(err => {
    console.error(err);
    fail('Không mở được phần ôn tập: ' + (err && err.message ? err.message : err));
  });
});
/* 'cccm:auth-ready' chỉ phát khi khung app được dựng mới — đã chạy mã cũ rồi tức là vào lại (cùng hoặc khác tài khoản) */
window.addEventListener('cccm:auth-ready', () => { if (st.started) location.reload(); });
window.addEventListener('cccm:app-leave', () => {
  if (!st.started) return;
  if (st.sync) { st.sync.stop(); st.sync = null; }
  if (window.CCCM) window.CCCM.flushProgress = null;
  const el = document.getElementById('practice');
  if (el) { el.hidden = true; document.body.appendChild(el); }   // khỏi bị xoá cùng khung app → mã cũ không lỗi
  document.body.classList.remove('hdr-compact', 'one-on', 'exam-on', 'exone-on');
  document.documentElement.style.overflow = '';
});

async function mount(bank) {
  const profile = (window.CCCM && window.CCCM.profile) || {};
  const allowed = isStaff(profile) || !(profile.programs || []).length ? PROGRAMS.map(p => p.id) : profile.programs.slice();
  const uid = profile.id || (window.__CCCM_AUTH || {}).uid;
  const be = window.CCCM && window.CCCM.backend;
  const sync = uid && be && be.getProgress ? createSync(be, uid) : null;
  st.sync = sync;
  const [html] = await Promise.all([
    fetch(`js/practice/ontap.html?v=${VER}`).then(r => { if (!r.ok) throw new Error('khung ontap.html: HTTP ' + r.status); return r.text(); }),
    loadCss(`css/practice.css?v=${VER}`),
    sync ? sync.start() : null,                                 // kéo tiến độ về trước khi mã cũ đọc localStorage
  ]);
  const host = document.getElementById('appMain');
  if (!host || st.sync !== sync) return;                        // đã rời app trong lúc tải
  const root = document.createElement('div');
  root.id = 'practice';
  root.innerHTML = html;
  host.appendChild(root);
  window.__CCCM_PRACTICE = {
    bank: structuredClone(bank), uid, programs: allowed,
    ...(sync ? { onChange: sync.onChange, onAnswer: sync.onAnswer, onExam: sync.onExam } : {}),
  };
  if (sync) { window.CCCM.flushProgress = sync.flush; sync.paint(); }
  await loadScript(`js/practice/ontap.js?v=${VER}`);
  if (loadPlaza) {
    // Lỗi ở tính năng tùy chọn không được làm gián đoạn việc học.
    import('./plaza-entry.js').then(({ attachPlaza }) => {
      if (host.contains(root) && !root.hidden) attachPlaza(root, loadPlaza);
    }).catch(err => console.error('Không gắn được nút Quảng trường', err));
  }
}

function loadCss(href) {
  return new Promise((res, rej) => {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = href;
    l.onload = res; l.onerror = () => rej(new Error('không tải được ' + href));
    document.head.appendChild(l);
  });
}
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = res; s.onerror = () => rej(new Error('không tải được ' + src));
    document.body.appendChild(s);
  });
}
function fail(msg) {
  const slot = document.getElementById('contentSlot');
  if (!slot) return;
  slot.hidden = false;
  slot.insertAdjacentHTML('beforeend', `<div class="note note-err">${esc(msg)}. Tải lại trang để thử lại.</div>`);
}
