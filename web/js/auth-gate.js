/* Cổng đăng nhập của app học viên (DAC-TA mục 3).
   Màn hình: Đăng nhập (Google / email / đăng ký / quên mật khẩu) → Xác minh email → Khai báo → Chờ duyệt → App.
   Hồ sơ users/{uid} được theo dõi trực tiếp: được duyệt / bị chặn / bị xoá là màn hình tự đổi, không cần tải lại.

   Khi vào được app:
     window.__CCCM_AUTH = {u, n, r, role, uid, programs, expiresAt}   (r: 'admin' cho admin & QTV — như bản cũ)
     sự kiện window 'cccm:auth-ready' {detail: {profile, backend}}
   Sau đó tải ngân hàng câu hỏi (bank-loader.js, chỉ các phần thuộc kỳ thi được mở):
     window.CCCM.bank = {meta, SUBJECTS, META, DATA, CCHN_DATA, CCHNQLQ_DATA}   (đúng tên biến của bản cũ)
     sự kiện window 'cccm:bank-ready' {detail: window.CCCM.bank} */
import {
  APP_NAME, APP_SUB, PROGRAMS, ROLE_LABEL, PROVIDER_LABEL, $, $$, esc, isStaff, isAdminP, effectiveStatus,
  fmtDate, fmtDateTime, workRows, daysLeft, readDecl, validateDecl, isEmail, errMsg, isSilentErr,
  isInAppBrowser, paintThemeButtons, toast, busy, demoBadge, programShort, ic, MOTIF,
} from './common.js';
import { loadBackend, isLocalHost } from './backend.js';
import { loadBank, clearBankCache } from './bank-loader.js';
import './practice.js';                    // phần luyện đề / thi thử / lý thuyết, mở khi có 'cccm:bank-ready'

const gate = $('#gate'), appEl = $('#app');
// Cổng học viên dùng chung tranh minh họa. ?ui=classic giữ bố cục gốc.
const campusTemplate = document.documentElement.classList.contains('ttk-v2') ? $('#ttk-campus') : null;
let be = null, user = null, profile = null, unsubProfile = null, unsubPending = null, expiryTimer = null;
const ui = { editing: false, appShown: false, lastHtml: '', justSent: false, loginNotice: '', kicking: false };
const bank = { seq: 0, key: '' };

const G_LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

paintThemeButtons();
boot();

/* ======================= khởi động ======================= */
async function boot() {
  try {
    be = await loadBackend();
  } catch (e) {
    console.error(e);
    return showGate(`<h2>Không tải được thư viện đăng nhập</h2>
      <p class="lead">Kiểm tra kết nối mạng rồi tải lại trang.</p>
      <div class="actions"><button class="btn btn-pri" type="button" onclick="location.reload()">Tải lại</button></div>`);
  }
  if (!be) return renderSetup();
  demoBadge(be);
  window.CCCM = { backend: be, signOut: () => be.signOut() };

  be.redirectError().then(e => {
    if (e && !isSilentErr(e) && !user) renderLogin('login', { error: errMsg(e) });
  });

  be.onAuth(u => {
    user = u; profile = undefined;
    ui.editing = false;
    leaveApp();                               // đổi / thoát tài khoản: bỏ khung app, ngân hàng câu hỏi và phần ôn tập của phiên trước
    ui.appShown = false;
    removeUserMenu();                         // menu tài khoản trên thanh đầu trang được vẽ lại khi vào app
    if (unsubProfile) { unsubProfile(); unsubProfile = null; }
    if (!u) {
      step('login');
      clearBankCache();                       // máy dùng chung: đăng xuất là không giữ câu hỏi trên máy
      const notice = ui.loginNotice;
      ui.loginNotice = ''; ui.kicking = false;
      return renderLogin('login', notice ? { notice } : {});
    }
    renderLoading('Đang tải hồ sơ…');
    unsubProfile = be.watchProfile(u.uid, p => {
      const had = profile;
      profile = p;
      /* đang dùng thì bị admin xoá hồ sơ -> đăng xuất, báo lý do ở màn đăng nhập */
      if (p === null && had && had.id === u.uid) {
        return kickOut(`<div class="note note-warn"><b>Hồ sơ của ${esc(u.email)} đã bị quản trị viên xoá khỏi hệ thống.</b><br>
          Muốn dùng lại: đăng nhập, khai báo lại và chờ duyệt.</div>`);
      }
      route();
    }, onProfileError);
  });

  /* quay lại tab sau khi bấm link xác minh trong email -> tự kiểm tra */
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !user || profile !== null || user.emailVerified) return;
    try { const u = await be.refreshUser(); if (u && u.emailVerified) { user = u; route(); } } catch (e) { /* bỏ qua */ }
  });
}

function onProfileError(err) {
  console.error(err);
  showGate(`<div class="status-ico">${ic('risk')}</div><h2>Không đọc được hồ sơ tài khoản</h2>
    <p class="lead">${esc(errMsg(err))}</p>
    ${err && err.code === 'permission-denied' ? '<div class="note note-warn">Người quản trị: kiểm tra đã đăng luật <code>firestore.rules</code> lên Firebase chưa.</div>' : ''}
    <div class="actions"><button class="btn btn-pri" type="button" onclick="location.reload()">Thử lại</button>
    <button class="btn btn-sec" type="button" data-act="logout">Đăng xuất</button></div>`);
}

/* ======================= điều hướng theo trạng thái ======================= */
function route() {
  if (!user || profile === undefined) return;
  const st = effectiveStatus(profile);
  if (ui.editing) {
    /* đang điền form: không đổi màn hình, trừ khi trạng thái chuyển hẳn sang loại khác (vd. bị chặn) */
    if (['none', 'pending', 'rejected'].includes(st) || (ui.editing === 'profile' && st === 'active')) return;
    ui.editing = false;
  }
  if (st !== 'active') leaveApp();
  step(st === 'none' ? (user.emailVerified ? 'declare' : 'verify') : st === 'active' ? 'app' : st);
  switch (st) {
    case 'none': return user.emailVerified ? renderDecl('create') : renderVerify();
    case 'pending':
    case 'rejected': return renderWaiting();
    case 'locked': return kickOut(`<div class="note note-err"><b>Tài khoản ${esc(user.email)} đã bị chặn đăng nhập.</b>
      ${profile.lockReason ? `<br>Lý do: ${esc(profile.lockReason)}` : ''}<br>Liên hệ quản trị viên nếu cần mở lại.</div>`);
    case 'expired': return renderBlocked('expired');
    case 'active': return enterApp();
    default: return renderBlocked('unknown');
  }
}

/* Bị chặn / bị xoá: đăng xuất ngay (kể cả khi đang mở app — hồ sơ được theo dõi trực tiếp)
   rồi hiện thông báo ở màn đăng nhập. Luật bảo mật vẫn chặn dữ liệu, đây là lớp giao diện. */
function kickOut(noticeHtml) {
  if (ui.kicking) return;
  ui.kicking = true;
  ui.loginNotice = noticeHtml;
  leaveApp();
  renderLoading('Đang đăng xuất…');
  be.signOut().catch(e => { ui.kicking = false; toast(errMsg(e), 'err'); });
}

/* ======================= thống kê (Google Analytics, ẩn danh) ======================= */
/* bước của cổng: login | verify | declare | pending | rejected | locked | expired | app — để xem người dùng bỏ ngang ở đâu */
function step(s) {
  if (ui.step === s) return;
  ui.step = s;
  if (be) be.track('gate_step', { step: s });
}
const track = (name, params) => { if (be) be.track(name, params); };

/* ======================= khung chung ======================= */
function showGate(html, { wide = false, powered = false } = {}) {
  const campus = powered && !!campusTemplate;
  const full = `<div class="gate-card${wide ? ' wide' : ''}">${html}</div>
    <div class="gate-foot">${campus ? '' : 'Chỉ dành cho người dùng đã được duyệt.'}
    ${powered ? '<div class="powered">Powered by <b>TTK</b></div>' : ''}</div>`;   // "Powered by" chỉ ở trang đăng nhập
  appEl.hidden = true; gate.hidden = false;
  if (full === ui.lastHtml && gate.firstElementChild) return false;   // không vẽ lại khi không có gì đổi
  ui.lastHtml = full;
  gate.classList.toggle('campus', campus);
  gate.innerHTML = full;
  if (campus) gate.firstElementChild.prepend(campusTemplate.content.cloneNode(true));
  paintThemeButtons();
  const f = gate.querySelector('[data-autofocus]');
  if (f && matchMedia('(pointer:fine)').matches) f.focus();
  return true;
}
function renderLoading(msg = 'Đang tải…') {
  showGate(`<div class="loading"><div class="spinner" aria-hidden="true"></div>${esc(msg)}</div>`);
}
const setNote = (el, msg, kind = 'err') => { if (!el) return; el.className = 'note note-' + kind; el.innerHTML = msg || ''; };

/* các nút dùng chung trong cổng */
gate.addEventListener('click', e => {
  const t = e.target.closest('[data-pw-toggle]');
  if (t) {
    const inp = t.parentElement.querySelector('input');
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    t.textContent = show ? 'Ẩn' : 'Hiện';
    t.setAttribute('aria-pressed', String(show));
    return;
  }
  if (e.target.closest('[data-act="logout"]')) doLogout();
});
let loggingOut = false;
async function doLogout() {
  if (loggingOut) return;
  loggingOut = true;
  try {
    /* gửi nốt tiến độ chưa đồng bộ (practice.js) — mạng chậm thì chờ tối đa 5 giây, phần còn lại vẫn nằm trên máy này */
    const flush = window.CCCM && window.CCCM.flushProgress;
    if (flush) await Promise.race([flush().catch(() => {}), new Promise(r => setTimeout(r, 5000))]);
    await be.signOut();
  } catch (e) { toast(errMsg(e), 'err'); } finally { loggingOut = false; }
}

/* ======================= chưa cấu hình ======================= */
function renderSetup() {
  showGate(`<div class="status-ico">${ic('risk')}</div><h2>Chưa kết nối Firebase</h2>
    <p class="lead">Ứng dụng chưa có cấu hình Firebase nên chưa đăng nhập được.</p>
    <div class="note note-info">Người quản trị: dán cấu hình vào <code>web/js/firebase-config.js</code> — xem <b>HUONG-DAN-TRIEN-KHAI.md</b>.</div>
    ${isLocalHost() ? '<div class="actions"><a class="btn btn-sec" href="?demo=1">🧪 Xem thử bằng dữ liệu giả lập</a></div>' : ''}`);
}

/* ======================= 1. Đăng nhập / đăng ký / quên mật khẩu ======================= */
function demoAccounts() {
  if (be.mode !== 'demo') return '';
  const list = [
    ['admin@demo.test', 'Admin'], ['qtv@demo.test', 'Quản trị viên'], ['hocvien@demo.test', 'Học viên đang hoạt động'],
    ['choduyet2@demo.test', 'Đang chờ duyệt'], ['tuchoi@demo.test', 'Bị từ chối'], ['khoa@demo.test', 'Bị chặn'],
    ['hethan@demo.test', 'Hết hạn'], ['chuaxacminh@demo.test', 'Chưa xác minh email'], ['moi@demo.test', 'Chưa khai báo'],
  ];
  return `<details class="demo-accounts" open><summary>🧪 Tài khoản mẫu — bấm để điền (mật khẩu chung <code>${esc(be.demoPassword)}</code>)</summary><ul>
    ${list.map(([m, l]) => `<li><button type="button" class="link" data-demo-email="${m}">${m}</button> — ${l}</li>`).join('')}
    </ul></details>`;
}

function renderLogin(view = 'login', opts = {}) {
  if (view === 'register') return renderRegister(opts);
  if (view === 'forgot') return renderForgot(opts);
  const inApp = isInAppBrowser();
  const forgot = '<button type="button" class="link" id="toForgot">Quên mật khẩu?</button>';
  const passwordLabel = '<label for="lPw">Mật khẩu</label>';
  const lead = campusTemplate ? 'Tiếp tục ôn thi chứng chỉ chứng khoán.'
    : 'Dùng Google hoặc email. Tài khoản mới cần được Admin hoặc quản trị viên duyệt.';
  const signUpInfo = campusTemplate
    ? '<div class="campus-note">Tài khoản mới cần được quản trị viên duyệt.</div>'
    : '<div class="small muted" style="margin-top:4px">Lần đầu dùng Google, chọn “Tiếp tục với Google” rồi điền hồ sơ.</div>';
  showGate(`
    <h2>Đăng nhập</h2>
    <p class="lead">${lead}</p>
    ${opts.notice || ''}
    ${inApp ? `<div class="note note-warn">Bạn đang mở trong Zalo / Facebook — Google không cho đăng nhập ở đây.
      Bấm <b>⋯</b> ở góc trên → <b>Mở bằng trình duyệt</b>, hoặc dùng email + mật khẩu bên dưới.</div>` : ''}
    <div class="actions" style="margin-top:16px">
      <button class="btn btn-google btn-block" id="gBtn" type="button">${G_LOGO}<span>Tiếp tục với Google</span></button>
    </div>
    <div id="googleHint" class="small muted" style="margin-top:8px" role="status" hidden></div>
    <div class="divider">hoặc dùng email</div>
    <form id="loginForm" novalidate>
      <div class="field"><label for="lEmail">Email đăng nhập</label>
        <input class="input" id="lEmail" name="email" type="email" inputmode="email" autocomplete="username" spellcheck="false" placeholder="VD: abcd@gmail.com" value="${esc(opts.email || '')}" data-autofocus></div>
      <div class="field">${campusTemplate ? `<div class="campus-pw-line">${passwordLabel}${forgot}</div>` : passwordLabel}
        <div class="pw"><input class="input" id="lPw" name="pw" type="password" autocomplete="current-password">
        <button type="button" class="pw-toggle" data-pw-toggle aria-controls="lPw" aria-pressed="false">Hiện</button></div></div>
      ${campusTemplate ? '' : `<div class="row-between"><span></span>${forgot}</div>`}
      <div class="note note-err" id="lErr" role="alert">${esc(opts.error || '')}</div>
      <button class="btn btn-pri btn-block" type="submit" style="margin-top:16px">Đăng nhập</button>
    </form>
    <div class="switch-line">Chưa có tài khoản? <button type="button" class="link" id="toRegister">Đăng ký bằng email</button>
      ${signUpInfo}</div>
    ${demoAccounts()}`, { powered: true });

  const err = $('#lErr');
  const hint = $('#googleHint');
  if (!inApp) be.prepareGoogle?.();
  $('#gBtn').onclick = async e => {
    setNote(err, '');
    hint.hidden = true;
    const done = busy(e.currentTarget, 'Đang mở Google…');
    const help = setTimeout(() => {
      if (!hint.isConnected) return;
      hint.textContent = 'Hãy chọn tài khoản trong cửa sổ Google. Nếu chưa thấy, kiểm tra các thẻ đang mở.';
      hint.hidden = false;
    }, 4000);
    const slow = setTimeout(() => {
      if (!hint.isConnected) return;
      hint.textContent = 'Nếu danh sách tài khoản vẫn chưa hiện, hãy đóng cửa sổ Google, kiểm tra kết nối và thử lại.';
    }, 15000);
    try {
      await be.signInGoogle();
      track('login', { method: 'google' });
    } catch (x) {
      if (!isSilentErr(x)) setNote(err, esc(errMsg(x)));
    } finally {
      clearTimeout(help);
      clearTimeout(slow);
      hint.hidden = true;
      done();
    }
  };
  $('#toForgot').onclick = () => renderLogin('forgot', { email: $('#lEmail').value.trim() });
  $('#toRegister').onclick = () => renderLogin('register', { email: $('#lEmail').value.trim() });
  $$('[data-demo-email]').forEach(b => b.onclick = () => {
    $('#lEmail').value = b.dataset.demoEmail; $('#lPw').value = be.demoPassword; $('#lPw').focus();
  });
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    const email = $('#lEmail').value.trim(), pw = $('#lPw').value;
    if (!isEmail(email)) return setNote(err, 'Nhập địa chỉ email hợp lệ.');
    if (!pw) return setNote(err, 'Nhập mật khẩu.');
    setNote(err, '');
    const done = busy(e.submitter || $('#loginForm button[type=submit]'), 'Đang đăng nhập…');
    try { await be.signInEmail(email, pw); track('login', { method: 'password' }); } catch (x) { setNote(err, esc(errMsg(x))); done(); }
  };
}

function renderRegister(opts = {}) {
  showGate(`
    <h2>Đăng ký bằng email</h2>
    <p class="lead">Xác minh email, sau đó điền tên tài khoản và nơi công tác để gửi duyệt.</p>
    <form id="regForm" novalidate>
      <div class="field"><label for="rEmail">Email đăng nhập</label>
        <input class="input" id="rEmail" type="email" inputmode="email" autocomplete="username" spellcheck="false" placeholder="VD: abcd@gmail.com" value="${esc(opts.email || '')}" data-autofocus></div>
      <div class="field"><label for="rPw">Mật khẩu</label>
        <div class="pw"><input class="input" id="rPw" type="password" autocomplete="new-password" aria-describedby="rPwHint">
        <button type="button" class="pw-toggle" data-pw-toggle aria-controls="rPw" aria-pressed="false">Hiện</button></div>
        <div class="hint" id="rPwHint">Ít nhất 8 ký tự.</div></div>
      <div class="field"><label for="rPw2">Nhập lại mật khẩu</label>
        <input class="input" id="rPw2" type="password" autocomplete="new-password"></div>
      <div class="note note-err" id="rErr" role="alert"></div>
      <button class="btn btn-pri btn-block" type="submit" style="margin-top:16px">Tạo tài khoản</button>
    </form>
    <div class="switch-line">Đã có tài khoản? <button type="button" class="link" id="toLogin">Đăng nhập</button></div>`, { powered: true });

  const err = $('#rErr');
  $('#toLogin').onclick = () => renderLogin('login', { email: $('#rEmail').value.trim() });
  $('#regForm').onsubmit = async e => {
    e.preventDefault();
    const email = $('#rEmail').value.trim(), pw = $('#rPw').value, pw2 = $('#rPw2').value;
    if (!isEmail(email)) return setNote(err, 'Nhập địa chỉ email hợp lệ.');
    if (pw.length < 8) return setNote(err, 'Mật khẩu cần ít nhất 8 ký tự.');
    if (pw !== pw2) return setNote(err, 'Hai lần nhập mật khẩu chưa khớp.');
    setNote(err, '');
    const done = busy(e.submitter || $('#regForm button[type=submit]'), 'Đang tạo tài khoản…');
    ui.justSent = true;
    try { await be.signUpEmail(email, pw); track('sign_up', { method: 'password' }); } catch (x) { ui.justSent = false; setNote(err, esc(errMsg(x))); done(); }
  };
}

function renderForgot(opts = {}) {
  showGate(`
    <h2>Quên mật khẩu</h2>
    <p class="lead">Nhập email đã đăng ký — chúng tôi gửi link để bạn đặt mật khẩu mới.</p>
    <form id="fgForm" novalidate>
      <div class="field"><label for="fEmail">Email</label>
        <input class="input" id="fEmail" type="email" inputmode="email" autocomplete="username" spellcheck="false" placeholder="VD: abcd@gmail.com" value="${esc(opts.email || '')}" data-autofocus></div>
      <div class="note note-err" id="fErr" role="alert"></div>
      <button class="btn btn-pri btn-block" type="submit" style="margin-top:16px">Gửi link đặt lại mật khẩu</button>
    </form>
    <div class="switch-line"><button type="button" class="link" id="toLogin">← Quay lại đăng nhập</button></div>`, { powered: true });

  const err = $('#fErr');
  $('#toLogin').onclick = () => renderLogin('login', { email: $('#fEmail').value.trim() });
  $('#fgForm').onsubmit = async e => {
    e.preventDefault();
    const email = $('#fEmail').value.trim();
    if (!isEmail(email)) return setNote(err, 'Nhập địa chỉ email hợp lệ.');
    const done = busy(e.submitter || $('#fgForm button[type=submit]'), 'Đang gửi…');
    try {
      await be.resetPassword(email);
      /* không tiết lộ email có tài khoản hay không */
      setNote(err, `Nếu <b>${esc(email)}</b> có tài khoản, link đặt lại mật khẩu đã được gửi tới email này. Xem cả mục Spam / Quảng cáo.`
        + (be.mode === 'demo' ? `<br>🧪 Demo: mật khẩu đã được đặt thành <code>${esc(be.demoPassword)}</code>.` : ''), 'ok');
    } catch (x) {
      if (x && x.code === 'auth/user-not-found') setNote(err, `Nếu <b>${esc(email)}</b> có tài khoản, link đã được gửi.`, 'ok');
      else setNote(err, esc(errMsg(x)));
    } finally { done(); }
  };
}

/* ======================= 2. Xác minh email ======================= */
let resendAt = 0;
function renderVerify() {
  const demo = be.mode === 'demo';
  showGate(`
    <div class="status-ico">${ic('mail')}</div>
    <h2>Xác minh email</h2>
    ${ui.justSent
      ? `<p class="lead">Đã gửi link xác minh tới <b>${esc(user.email)}</b>.</p>`
      : `<p class="lead">Email <b>${esc(user.email)}</b> chưa được xác minh.</p>`}
    <p>Mở hộp thư (xem cả mục <b>Spam / Quảng cáo</b>), bấm link trong thư, rồi quay lại đây bấm <b>“Tôi đã xác minh”</b>.
      Không thấy thư sau vài phút thì bấm “Gửi lại email”.</p>
    <div class="note" id="vMsg" role="status"></div>
    <div class="actions">
      <button class="btn btn-pri" type="button" id="vDone">Tôi đã xác minh</button>
      <button class="btn btn-sec" type="button" id="vResend">Gửi lại email</button>
    </div>
    ${demo ? '<div class="actions" style="margin-top:8px"><button class="btn btn-ghost btn-block" type="button" id="vDemo">🧪 Demo: giả lập bấm link trong email</button></div>' : ''}
    <div class="switch-line"><button type="button" class="link" data-act="logout">Đăng xuất / dùng email khác</button></div>`);

  const msg = $('#vMsg');
  $('#vDone').onclick = async e => {
    const done = busy(e.currentTarget, 'Đang kiểm tra…');
    try {
      const u = await be.refreshUser();
      if (u && u.emailVerified) { user = u; ui.justSent = false; route(); return; }
      setNote(msg, 'Email vẫn chưa được xác minh. Hãy bấm link trong thư rồi thử lại.', 'warn');
    } catch (x) { setNote(msg, esc(errMsg(x))); }
    done();
  };
  const resend = $('#vResend');
  const tick = () => {
    const s = Math.ceil((resendAt - Date.now()) / 1000);
    if (!resend.isConnected) return;
    if (s > 0) { resend.disabled = true; resend.textContent = `Gửi lại sau ${s}s`; setTimeout(tick, 1000); }
    else { resend.disabled = false; resend.textContent = 'Gửi lại email'; }
  };
  if (ui.justSent && !resendAt) resendAt = Date.now() + 60e3;
  tick();
  resend.onclick = async () => {
    resend.disabled = true;
    try {
      await be.sendVerification();
      ui.justSent = true; resendAt = Date.now() + 60e3;
      setNote(msg, `Đã gửi lại link xác minh tới <b>${esc(user.email)}</b>.`, 'ok');
    } catch (x) { setNote(msg, esc(errMsg(x))); resendAt = Date.now() + 15e3; }
    tick();
  };
  if (demo) $('#vDemo').onclick = async () => { await be.demoVerify(); setNote(msg, 'Demo: email đã được xác minh — bấm “Tôi đã xác minh”.', 'ok'); };
}

/* ======================= 3. Khai báo ======================= */
const DECL_TEXT = {
  create: ['Hoàn tất đăng ký', 'Admin và quản trị viên dùng thông tin này để xét duyệt quyền học. Các mục có dấu <span class="req">*</span> là bắt buộc.', 'Gửi yêu cầu duyệt'],
  resubmit: ['Sửa khai báo và gửi lại', 'Sửa theo phản hồi của quản trị viên rồi gửi lại để được xem xét.', 'Gửi lại khai báo'],
  edit: ['Sửa khai báo', 'Khai báo đang chờ duyệt — sửa xong bấm Lưu.', 'Lưu thay đổi'],
  profile: ['Hồ sơ của tôi', 'Cập nhật tên hiển thị và nơi công tác.', 'Lưu thay đổi'],
};
function renderDecl(mode) {
  const p = profile || {};
  const [title, lead, submitText] = DECL_TEXT[mode];
  const field = (id, label, input, req, hint = '') => `<div class="field" data-f="${id}">
      <label for="d_${id}">${label}${req ? ' <span class="req">*</span>' : ''}</label>${input}
      ${hint ? `<div class="hint">${hint}</div>` : ''}<div class="ferr" id="e_${id}"></div></div>`;
  ui.lastHtml = '';   // form luôn vẽ mới
  showGate(`<div class="gate-top"><button class="btn btn-ghost btn-sm" type="button" data-act="logout">Đăng xuất</button></div>
    <h2>${title}</h2><p class="lead">${lead}</p>
    ${mode === 'resubmit' && p.rejectReason ? `<div class="reason"><b>Phản hồi của quản trị viên:</b>\n${esc(p.rejectReason)}</div>` : ''}
    <form id="declForm" novalidate>
      <div class="grid2">
        ${field('name', 'Tên tài khoản (tên hiển thị)', `<input class="input" id="d_name" name="name" autocomplete="name" maxlength="80" placeholder="VD: Nguyễn Văn A" value="${esc(p.name || user.displayName || '')}" data-autofocus>`, true)}
        ${field('email', 'Email đăng nhập', `<input class="input" id="d_email" value="${esc(user.email)}" readonly>`, false, 'Lấy theo tài khoản đăng nhập.')}
      </div>
      <div class="grid2">
        ${field('company', 'Công ty công tác', `<input class="input" id="d_company" name="company" autocomplete="organization" maxlength="150" placeholder="VD: Chứng khoán ABC" value="${esc(p.company || '')}" required>`, true)}
        ${field('department', 'Đơn vị công tác', `<input class="input" id="d_department" name="department" maxlength="150" placeholder="VD: Phòng Môi giới, Chi nhánh 1" value="${esc(p.department || '')}" required>`, true)}
      </div>
      ${!p.company && p.org ? `<p class="hint">Nơi công tác đã khai báo trước đây: ${esc(p.org)}. Hãy nhập riêng công ty và đơn vị.</p>` : ''}
      <div class="note note-err" id="dErr" role="alert"></div>
      <div class="actions">
        <button class="btn btn-pri" type="submit">${submitText}</button>
        ${mode !== 'create' ? '<button class="btn btn-sec" type="button" id="dCancel">Huỷ</button>' : ''}
      </div>
    </form>`, { wide: true });

  const form = $('#declForm');
  if (mode !== 'create') $('#dCancel').onclick = () => { ui.editing = false; route(); };
  form.addEventListener('input', e => {
    const f = e.target.closest('[data-f]');
    if (f && f.classList.contains('has-err')) { f.classList.remove('has-err'); const er = $('#e_' + f.dataset.f); if (er) er.textContent = ''; }
  });
  form.onsubmit = async e => {
    e.preventDefault();
    const d = readDecl(form);
    const errs = validateDecl(d);
    $$('[data-f]', form).forEach(f => {
      const m = errs[f.dataset.f] || '';
      f.classList.toggle('has-err', !!m);
      const er = $('#e_' + f.dataset.f); if (er) er.textContent = m;
    });
    const first = Object.keys(errs)[0];
    if (first) { const el = form.querySelector(`[name="${first}"]`); if (el) el.focus(); return; }
    const errBox = $('#dErr'); setNote(errBox, '');
    const done = busy(e.submitter || form.querySelector('button[type=submit]'), 'Đang gửi…');
    const prevEditing = ui.editing;
    ui.editing = ui.editing || mode;            // giữ form trong lúc chờ máy chủ xác nhận
    try {
      await be.submitDeclaration(d, mode === 'create' ? 'create' : mode === 'resubmit' ? 'resubmit' : 'edit');
      ui.editing = false;
      track('declaration', { mode });
      toast(mode === 'create' || mode === 'resubmit' ? 'Đã gửi khai báo.' : 'Đã lưu thay đổi.', 'ok');
      route();
    } catch (x) {
      ui.editing = prevEditing;
      console.error(x);
      setNote(errBox, esc(errMsg(x)));
      done();
    }
  };
}

/* ======================= 4. Chờ duyệt / bị từ chối ======================= */
function declSummary(p) {
  const row = (k, v) => `<dt>${k}</dt><dd>${v || '<span class="muted">—</span>'}</dd>`;
  return `<dl class="kv">
    ${row('Tên tài khoản', esc(p.name))}${row('Email đăng nhập', esc(p.email))}
    ${workRows(p)}</dl>`;
}
function renderWaiting() {
  const p = profile;
  const rejected = p.status === 'rejected';
  const html = rejected
    ? `
      <div class="status-ico">${ic('review')}</div><h2>Khai báo chưa được duyệt</h2>
      <p class="lead">Quản trị viên đã phản hồi${p.rejectedAt ? ' lúc ' + esc(fmtDateTime(p.rejectedAt)) : ''}:</p>
      <div class="reason">${esc(p.rejectReason || 'Không có lý do cụ thể.')}</div>
      <p class="small muted" style="margin-top:12px">Sửa lại thông tin theo phản hồi rồi gửi lại để được xem xét.</p>
      ${declSummary(p)}
      <div class="actions"><button class="btn btn-pri" type="button" id="wEdit">Sửa khai báo và gửi lại</button>
        <button class="btn btn-sec" type="button" data-act="logout">Đăng xuất</button></div>`
    : `
      <div class="status-ico">${ic('exam')}</div><h2>Đang chờ duyệt</h2>
      <p class="lead">Khai báo đã được gửi${p.submittedAt ? ' lúc ' + esc(fmtDateTime(p.submittedAt)) : ''}. Quản trị viên sẽ xem và duyệt tài khoản của bạn.</p>
      <div class="note note-info">Trang này tự chuyển vào app ngay khi tài khoản được duyệt — không cần tải lại.</div>
      ${declSummary(p)}
      <div class="actions"><button class="btn btn-sec" type="button" id="wEdit">Sửa khai báo</button>
        <button class="btn btn-ghost" type="button" data-act="logout">Đăng xuất</button></div>`;
  if (!showGate(html, { wide: true })) return;
  $('#wEdit').onclick = () => { ui.editing = rejected ? 'resubmit' : 'edit'; renderDecl(ui.editing); };
}

/* ======================= hết hạn (bị chặn: xem kickOut) ======================= */
function renderBlocked(kind) {
  const p = profile || {};
  const body = {
    expired: `<div class="status-ico">${ic('exam')}</div><h2>Tài khoản đã hết hạn</h2>
      <p class="lead">Hạn sử dụng của <b>${esc(user.email)}</b> đã kết thúc ngày <b>${esc(fmtDate(p.expiresAt))}</b>.</p>
      <p>Liên hệ quản trị viên để được gia hạn.</p>`,
    unknown: `<div class="status-ico">${ic('risk')}</div><h2>Trạng thái tài khoản không hợp lệ</h2>
      <p class="lead">Liên hệ quản trị viên để được kiểm tra.</p>`,
  }[kind];
  showGate(`${body}
    <div class="actions"><button class="btn btn-sec" type="button" data-act="logout">Đăng xuất</button></div>`);
}

/* ======================= 5. App ======================= */
function enterApp() {
  const p = profile;
  window.__CCCM_AUTH = {
    u: p.email, n: p.name || p.email, r: isStaff(p) ? 'admin' : 'user',
    role: p.role, uid: p.id, programs: p.programs || [], expiresAt: p.expiresAt || null,
  };
  if (window.CCCM) window.CCCM.profile = p;
  gate.hidden = true; appEl.hidden = false; ui.lastHtml = '';
  if (!ui.appShown || !appEl.firstElementChild) {
    ui.appShown = true;
    renderAppShell();
    if (!p.lastActiveAt || Date.now() - p.lastActiveAt > 30 * 60e3) be.touchActive().catch(() => {});
    if (isStaff(p)) watchStaffPending();
    window.dispatchEvent(new CustomEvent('cccm:auth-ready', { detail: { profile: p, backend: be } }));
  }
  paintApp();
  /* tải (lại) ngân hàng câu hỏi khi mới vào, hoặc khi admin đổi vai trò / kỳ thi được mở */
  if (bankKey(p) !== bank.key) startBank(p);
  /* tự chuyển sang màn "hết hạn" khi tới hạn trong lúc đang mở app */
  clearTimeout(expiryTimer);
  if (p.role === 'user' && p.expiresAt) {
    const ms = p.expiresAt - Date.now();
    if (ms > 0 && ms < 2 ** 31 - 1) expiryTimer = setTimeout(route, ms + 1000);
  }
}
function leaveApp() {
  if (!ui.appShown) return;
  ui.appShown = false;
  if (unsubPending) { unsubPending(); unsubPending = null; }
  clearTimeout(expiryTimer);
  window.__CCCM_AUTH = null;
  bank.seq++; bank.key = '';                  // bỏ kết quả của lượt tải đang chạy
  if (window.CCCM) window.CCCM.bank = null;
  window.dispatchEvent(new Event('cccm:app-leave'));   // practice.js cất phần ôn tập trước khi xoá khung app
  appEl.innerHTML = '';
  removeUserMenu();
}

/* ======================= 6. Ngân hàng câu hỏi ======================= */
const bankKey = p => [p.role, (p.programs || []).slice().sort().join(',')].join('|');
const allowedPrograms = p => (isStaff(p) || !(p.programs || []).length ? PROGRAMS.map(g => g.id) : p.programs);

function startBank(p) {
  const seq = ++bank.seq;
  bank.key = bankKey(p);
  if (window.CCCM) window.CCCM.bank = null;
  paintBank({ kind: 'loading', done: 0, total: 0 });
  loadBank(be, p, (n, t) => { if (seq === bank.seq) paintBank({ kind: 'loading', done: n, total: t }); })
    .then(r => {
      if (seq !== bank.seq) return;
      if (!r.meta) return paintBank({ kind: 'empty' });
      const data = { meta: r.meta, ...r.datasets };
      window.CCCM.bank = data;
      paintBank({ kind: 'ready', meta: r.meta });
      window.dispatchEvent(new CustomEvent('cccm:bank-ready', { detail: data }));
    })
    .catch(e => {
      if (seq !== bank.seq) return;
      console.error(e);
      bank.key = '';
      paintBank({ kind: 'error', error: e });
    });
}

function paintBank(s) {
  const el = $('#contentSlot');
  if (!el) return;
  el.hidden = false;
  const p = profile, head = `<h2>${ic('questions')}Nội dung ôn tập</h2>`;
  if (s.kind === 'loading') {
    const pct = s.total ? Math.round(s.done / s.total * 100) : 0;
    el.innerHTML = `${head}<div class="loading"><div class="spinner" aria-hidden="true"></div>Đang tải ngân hàng câu hỏi${s.total ? ` — ${s.done}/${s.total} phần` : '…'}</div>
      ${s.total ? `<div class="pbar" role="progressbar" aria-label="Tiến độ tải" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>` : ''}`;
    return;
  }
  if (s.kind === 'empty') {
    el.innerHTML = `${head}<p class="muted">Ngân hàng câu hỏi chưa được nạp lên hệ thống. Vui lòng quay lại sau.</p>
      ${isAdminP(p) ? `<div class="actions"><a class="btn btn-sec btn-sm" href="admin.html#bank">${ic('questions')}Nạp ngân hàng câu hỏi</a></div>` : ''}`;
    return;
  }
  if (s.kind === 'error') {
    el.innerHTML = `${head}<div class="note note-err">Không tải được ngân hàng câu hỏi: ${esc(errMsg(s.error))}</div>
      ${s.error && s.error.code === 'permission-denied' && isStaff(p) ? '<div class="note note-warn">Người quản trị: kiểm tra đã đăng bản <code>firestore.rules</code> mới nhất chưa.</div>' : ''}
      <div class="actions"><button class="btn btn-sec btn-sm" type="button" id="bankRetry">↻ Thử lại</button></div>`;
    $('#bankRetry').onclick = () => startBank(profile);
    return;
  }
  /* đã có câu hỏi: phần ôn tập (js/practice.js) thay chỗ thẻ này */
  const allow = allowedPrograms(p);
  if ((s.meta.view || []).some(v => allow.includes(v.id) && v.questions)) { el.hidden = true; el.innerHTML = ''; return; }
  el.innerHTML = `${head}<div class="note note-warn">Chưa có nội dung cho kỳ thi được mở cho tài khoản này. Liên hệ quản trị viên.</div>`;
}

function renderAppShell() {
  appEl.innerHTML = `<div class="wrap">
    <div class="hero">
      <div>
        <h1>${esc(APP_NAME)}</h1>
        <p>${esc(APP_SUB)}</p></div>
      ${MOTIF}
    </div>
    <div id="staffBanner"></div>
    <main id="appMain">
      <section class="card" id="accCard"></section>
      <section class="card lead-card" id="contentSlot" aria-live="polite"></section>
    </main>
  </div>`;
  /* menu tài khoản nằm trên thanh đầu trang (index.html), cạnh nút giao diện sáng/tối */
  removeUserMenu();
  $('#barActions').insertAdjacentHTML('afterbegin', `<details class="menu" id="userMenu">
      <summary class="bar-btn" id="userBtn"></summary>
      <div class="menu-pop" id="userPop"></div>
    </details>`);
  paintThemeButtons();
  $('#userPop').addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    $('#userMenu').open = false;
    if (a.dataset.act === 'logout') doLogout();
    if (a.dataset.act === 'profile') { ui.editing = 'profile'; renderDecl('profile'); }
  });
}
function removeUserMenu() { const m = $('#userMenu'); if (m) m.remove(); }
/* đóng menu tài khoản khi bấm ra ngoài / bấm Esc */
document.addEventListener('click', e => { const m = $('#userMenu'); if (m && m.open && !m.contains(e.target)) m.open = false; });
document.addEventListener('keydown', e => {
  const m = $('#userMenu');
  if (e.key === 'Escape' && m && m.open) { m.open = false; $('#userBtn').focus(); }
});

function paintApp() {
  const p = profile;
  const staff = isStaff(p);
  const roleTag = p.role === 'admin' ? 'admin' : p.role === 'qtv' ? 'QTV' : '';
  $('#userBtn').innerHTML = `${ic('user')}<span class="nm">${esc(p.name || p.email)}</span>${roleTag ? `<span class="role-chip">${roleTag}</span>` : ''}`;
  $('#userBtn').setAttribute('aria-label', 'Tài khoản: ' + (p.name || p.email));
  $('#userPop').innerHTML = `<div class="who"><b>${esc(p.name || '')}</b>${esc(p.email)} · ${esc(ROLE_LABEL[p.role] || p.role)}</div>
    <button type="button" data-act="profile">${ic('user')}Hồ sơ của tôi</button>
    ${staff ? `<a href="admin.html">${ic('dashboard')}Trang quản trị</a>` : ''}
    <button type="button" data-act="logout">${ic('logout')}Đăng xuất</button>`;

  let exp = 'Không giới hạn';
  let warn = '';
  if (p.expiresAt && p.role === 'user') {
    const d = daysLeft(p.expiresAt);
    exp = `${fmtDate(p.expiresAt)} <span class="muted small">(còn ${d} ngày)</span>`;
    if (d <= 7) warn = `<div class="note note-warn">Tài khoản sẽ hết hạn sau ${d} ngày. Liên hệ quản trị viên nếu cần gia hạn.</div>`;
  }
  const progs = (p.programs || []).length ? p.programs.map(programShort).join(', ') : 'Tất cả kỳ thi';
  $('#accCard').innerHTML = `<h2>Xin chào, ${esc(p.name || p.email)}</h2>
    <div class="info-grid">
      <div><div class="k">Vai trò</div><div class="v">${esc(ROLE_LABEL[p.role] || p.role)}</div></div>
      <div><div class="k">Hạn sử dụng</div><div class="v">${exp}</div></div>
      <div><div class="k">Kỳ thi được mở</div><div class="v">${esc(progs)}</div></div>
      <div><div class="k">Đăng nhập bằng</div><div class="v">${esc(PROVIDER_LABEL[p.provider] || p.provider || '')}</div></div>
    </div>${warn}`;
}

function watchStaffPending() {
  if (unsubPending) unsubPending();
  unsubPending = be.watchPending(list => {
    const el = $('#staffBanner');
    if (!el) return;
    el.innerHTML = list.length
      ? `<div class="banner"><span>${ic('flag')}Có <b>${list.length}</b> tài khoản đang chờ duyệt.</span><a class="btn btn-pri btn-sm" href="admin.html">Mở trang quản trị</a></div>`
      : '';
  }, err => console.warn('watchPending', err));
}
