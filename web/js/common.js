/* Hàm & hằng dùng chung cho index.html (cổng đăng nhập) và admin.html (quản trị). */
import { injectIcons, ic } from './icons.js';
export { ic, subjectIcon, MOTIF } from './icons.js';
injectIcons();

export const APP_NAME = 'Ôn tập Chứng chỉ Chứng khoán';
export const APP_SUB = 'Học Chứng chỉ Chứng khoán cùng TTK';   // dòng mô tả dưới tiêu đề app

/* Kỳ thi — trùng id với PROGRAMS của app cũ */
export const PROGRAMS = [
  { id: 'cccm', icon: '🎓', ico: 'cap', name: 'Chứng chỉ chuyên môn (CCCM)', short: 'CCCM' },
  { id: 'cchn', icon: '📜', ico: 'broker', name: 'CCHN Môi giới chứng khoán', short: 'CCHN MG' },
  { id: 'cchnqlq', icon: '💼', ico: 'fund', name: 'CCHN Quản lý quỹ', short: 'CCHN QLQ' },
];
export const programShort = id => (PROGRAMS.find(p => p.id === id) || { short: id }).short;

export const ROLE_LABEL = { admin: 'Admin', qtv: 'Quản trị viên', user: 'Người dùng' };
export const STATUS_LABEL = {
  pending: 'Chờ duyệt', active: 'Hoạt động', rejected: 'Bị từ chối',
  locked: 'Bị chặn', expired: 'Hết hạn', none: 'Chưa khai báo',
};
export const STATUS_BADGE = {
  pending: 'b-amber', active: 'b-green', rejected: 'b-red', locked: 'b-red', expired: 'b-red', none: 'b-gray',
};
export const PROVIDER_LABEL = { google: 'Google', password: 'Email + mật khẩu' };

/* ---------- DOM ---------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => (s == null || s === false ? '' : String(s))
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/* ---------- trạng thái tài khoản ---------- */
export const isStaff = p => !!p && (p.role === 'admin' || p.role === 'qtv') && p.status === 'active';
export const isAdminP = p => !!p && p.role === 'admin' && p.status === 'active';
/* "Hết hạn" = active nhưng expiresAt đã qua (không áp cho admin/QTV — khớp firestore.rules) */
export function effectiveStatus(p) {
  if (!p) return 'none';
  if (p.status === 'active' && p.role === 'user' && p.expiresAt && p.expiresAt < Date.now()) return 'expired';
  return p.status || 'none';
}

/* ---------- ngày giờ (luôn theo giờ Việt Nam) ---------- */
const TZ = 'Asia/Ho_Chi_Minh';
export const fmtDate = ms => ms ? new Date(ms).toLocaleDateString('vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
export const fmtDateTime = ms => ms ? new Date(ms).toLocaleString('vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
/* '2026-12-31' -> 23:59:59 ngày đó giờ VN */
export const dateInputToMs = s => s ? Date.parse(s + 'T23:59:59+07:00') : null;
export const msToDateInput = ms => ms ? new Date(ms + 7 * 3600e3).toISOString().slice(0, 10) : '';
export const isoToVn = s => s ? s.split('-').reverse().join('/') : '';
export function daysLeft(ms) { return Math.ceil((ms - Date.now()) / 86400e3); }
export function timeAgo(ms) {
  if (!ms) return '';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'vừa xong';
  if (m < 60) return m + ' phút trước';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' giờ trước';
  const d = Math.round(h / 24);
  if (d < 30) return d + ' ngày trước';
  return fmtDate(ms);
}

/* ---------- khai báo ---------- */
export const DECL_FIELDS = ['name', 'company', 'department'];
export function readDecl(form) {
  return Object.fromEntries(DECL_FIELDS.map(key =>
    [key, form.elements.namedItem(key).value.trim().replace(/\s+/g, ' ')]));
}
export function validateDecl(d) {
  const errors = {};
  if (d.name.length < 2 || d.name.length > 80) errors.name = 'Tên tài khoản cần từ 2 đến 80 ký tự.';
  if (!d.company || d.company.length > 150) errors.company = 'Nhập công ty công tác, tối đa 150 ký tự.';
  if (!d.department || d.department.length > 150) errors.department = 'Nhập đơn vị công tác, tối đa 150 ký tự.';
  return errors;
}
export function workRows(p) {
  const row = (label, value) => `<dt>${label}</dt><dd>${esc(value)}</dd>`;
  if (!p.company && !p.department && p.org) return row('Nơi công tác (hồ sơ cũ)', p.org);
  return row('Công ty công tác', p.company || '—') + row('Đơn vị công tác', p.department || '—');
}
export const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

/* ---------- lỗi Firebase -> tiếng Việt ---------- */
export function errMsg(err) {
  const c = (err && err.code) || '';
  const M = {
    'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
    'auth/wrong-password': 'Email hoặc mật khẩu không đúng.',
    'auth/user-not-found': 'Email hoặc mật khẩu không đúng.',
    'auth/invalid-login-credentials': 'Email hoặc mật khẩu không đúng.',
    'auth/invalid-email': 'Địa chỉ email không hợp lệ.',
    'auth/missing-password': 'Nhập mật khẩu.',
    'auth/email-already-in-use': 'Email này đã có tài khoản. Hãy đăng nhập, hoặc bấm "Quên mật khẩu".',
    'auth/weak-password': 'Mật khẩu quá yếu — dùng ít nhất 8 ký tự.',
    'auth/too-many-requests': 'Thao tác quá nhiều lần. Đợi vài phút rồi thử lại.',
    'auth/network-request-failed': 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
    'auth/user-disabled': 'Tài khoản đăng nhập này đã bị vô hiệu hoá.',
    'auth/account-exists-with-different-credential': 'Email này đã đăng ký bằng mật khẩu. Hãy đăng nhập bằng email + mật khẩu.',
    'auth/popup-blocked': 'Trình duyệt chặn cửa sổ đăng nhập Google. Cho phép cửa sổ bật lên rồi thử lại.',
    'auth/unauthorized-domain': 'Tên miền này chưa được cho phép đăng nhập (Firebase → Authentication → Settings → Authorized domains).',
    'auth/operation-not-allowed': 'Cách đăng nhập này chưa được bật trong Firebase console.',
    'auth/requires-recent-login': 'Phiên đăng nhập đã cũ. Đăng xuất rồi đăng nhập lại.',
    'auth/web-storage-unsupported': 'Trình duyệt đang chặn lưu dữ liệu (cửa sổ ẩn danh?). Hãy mở bằng cửa sổ thường.',
    'permission-denied': 'Không có quyền thực hiện thao tác này.',
    'unavailable': 'Mất kết nối máy chủ. Kiểm tra mạng rồi thử lại.',
    'not-found': 'Không tìm thấy dữ liệu.',
  };
  if (M[c]) return M[c];
  if (err && err.userMessage) return err.userMessage;
  return 'Có lỗi xảy ra' + (c ? ' (' + c + ')' : '') + '. Thử lại sau.';
}
/* Lỗi người dùng tự huỷ — không cần báo */
export const isSilentErr = err => ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'].includes(err && err.code);

/* Trình duyệt nhúng của Zalo / Facebook… — Google chặn đăng nhập trong các trình duyệt này */
export const isInAppBrowser = () => /Zalo|FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|TikTok/i.test(navigator.userAgent || '');

/* ---------- giao diện sáng / tối (cùng khoá với app cũ) ---------- */
const THEME_KEY = 'cccm_theme';
export function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* ẩn danh */ }
  const m = document.getElementById('metaTheme');
  if (m) m.content = '#103b28';                 // màu thanh đầu trang (design system TTK), cả 2 giao diện
  paintThemeButtons();
}
export function toggleTheme() {
  setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
}
export function paintThemeButtons() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  $$('[data-theme-btn]').forEach(b => {
    /* như design system: icon + chữ "Giao diện tối/sáng" (màn hẹp chỉ còn icon, xem .bar-lbl) */
    b.innerHTML = `${ic(dark ? 'sun' : 'moon')}<span class="bar-lbl">${dark ? 'Giao diện sáng' : 'Giao diện tối'}</span>`;
    const l = dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
    b.title = l; b.setAttribute('aria-label', l);
  });
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-theme-btn]')) toggleTheme();
});

/* ---------- thông báo nhỏ ---------- */
export function toast(msg, kind = '') {
  let host = $('#toastHost');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toastHost'; host.className = 'toast-host';
    host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite');
    document.body.appendChild(host);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  host.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, kind === 'err' ? 6000 : 3500);
}

/* Nút đang xử lý: khoá nút + đổi chữ, trả về hàm khôi phục */
export function busy(btn, text = 'Đang xử lý…') {
  if (!btn) return () => {};
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="spin-sm" aria-hidden="true"></span>' + esc(text);
  return () => { btn.disabled = false; btn.innerHTML = old; };
}

/* Thanh báo đang chạy demo */
export function demoBadge(be) {
  if (!be || be.mode !== 'demo' || $('#demoBadge')) return;
  const d = document.createElement('div');
  d.id = 'demoBadge'; d.className = 'demo-badge';
  d.innerHTML = '🧪 <b>Chế độ demo</b> — dữ liệu giả lập, chỉ lưu trên máy này · '
    + '<button type="button" class="link" data-demo-reset>Đặt lại</button> · '
    + '<a href="?demo=0">Thoát demo</a>';
  document.body.appendChild(d);
  d.querySelector('[data-demo-reset]').onclick = () => {
    if (confirm('Xoá toàn bộ dữ liệu demo và nạp lại tài khoản mẫu?')) { be.demoReset(); location.reload(); }
  };
}
