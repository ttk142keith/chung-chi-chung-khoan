/* Trang quản trị tài khoản (DAC-TA mục 2, GĐ1).
   - QTV: duyệt hồ sơ học viên, đề xuất thay đổi câu hỏi để Admin duyệt.
   - Admin: thêm danh sách tài khoản (chặn / bỏ chặn, xoá, hạn dùng, kỳ thi được mở, vai trò) và tạo tài khoản.
   Quyền thật nằm ở firestore.rules — giao diện chỉ ẩn những gì không được làm. */
import {
  PROGRAMS, ROLE_LABEL, STATUS_LABEL, STATUS_BADGE, PROVIDER_LABEL, $, $$, esc, isStaff, isAdminP, effectiveStatus,
  fmtDate, fmtDateTime, dateInputToMs, msToDateInput, isoToVn, timeAgo, isEmail, errMsg, workRows, readDecl, validateDecl,
  paintThemeButtons, toast, busy, demoBadge, programShort, ic, subjectIcon, MOTIF,
} from './common.js';
import { mountQuestions } from './question-admin.js';
import { logical } from './question-model.js';
import { loadBackend } from './backend.js';
import { extractOldApp, makeChunks, roundTripOk, programView } from './bank-format.js';

const root = $('#root'), dlg = $('#dlg');
let be = null, user = null, me = null, unsubMe = null, unsubPend = null;
const st = {
  tab: 'pending', pending: [], users: null, renderedRole: '', filter: { q: '', status: '', role: '' },
  bank: { meta: undefined, prep: null, busy: false },
};
const myName = () => (me && (me.name || me.email)) || '';

paintThemeButtons();
boot();
window.addEventListener('hashchange', () => {
  const k = location.hash.slice(1);
  if (k !== st.tab && $$('[data-tab]').some(b=>b.dataset.tab===k)) showTab(k);
});

async function boot() {
  try { be = await loadBackend(); } catch (e) {
    console.error(e);
    return msgPage('risk', 'Không tải được thư viện', 'Kiểm tra kết nối mạng rồi tải lại trang.');
  }
  if (!be) return msgPage('risk', 'Chưa kết nối Firebase', 'Dán cấu hình vào <code>web/js/firebase-config.js</code> (xem HUONG-DAN-TRIEN-KHAI.md).', { home: true });
  demoBadge(be);
  be.onAuth(u => {
    user = u; me = null; stopAll();
    if (!u) return msgPage('user', 'Cần đăng nhập', 'Đăng nhập ở trang chính bằng tài khoản admin hoặc quản trị viên, rồi mở lại trang này.', { home: true, homeText: 'Tới trang đăng nhập' });
    unsubMe = be.watchProfile(u.uid, p => {
      me = p;
      /* bị chặn: về trang chính — cổng đăng nhập sẽ đăng xuất và báo lý do */
      if (p && p.status === 'locked') { stopAll(); location.replace('./'); return; }
      if (!isStaff(p)) {
        stopData();
        return msgPage('risk', 'Không có quyền', `Tài khoản <b>${esc(u.email)}</b> không phải admin / quản trị viên đang hoạt động.`, { home: true, logout: true });
      }
      if (st.renderedRole !== p.role || !$('#adm')) renderShell();
      else paintMe();
    }, err => msgPage('risk', 'Không đọc được hồ sơ', esc(errMsg(err)), { home: true, logout: true }));
  });
}

function stopData() {
  if (unsubPend) { unsubPend(); unsubPend = null; }
  st.users = null; st.renderedRole = '';
}
function stopAll() {
  stopData();
  if (unsubMe) { unsubMe(); unsubMe = null; }
}

function msgPage(icon, title, html, o = {}) {
  st.renderedRole = '';
  root.innerHTML = `<main class="gate"><div class="gate-card">
    <div class="status-ico">${ic(icon)}</div><h2>${title}</h2><p class="lead">${html}</p>
    <div class="actions">${o.home ? `<a class="btn btn-pri" href="./">${o.homeText || 'Về trang chính'}</a>` : ''}
    ${o.logout ? '<button class="btn btn-sec" type="button" id="mOut">Đăng xuất</button>' : ''}</div>
  </div></main>`;
  admBar('');
  paintThemeButtons();
  if (o.logout) $('#mOut').onclick = () => be.signOut();
}

/* ======================= khung trang ======================= */
const TAB_ICON = { pending: 'exam', users: 'user', create: 'practice', questions:'questions', bank: 'questions' };
/* nút riêng của trang quản trị trên thanh đầu trang (admin.html), đặt trước nút giao diện sáng/tối */
function admBar(html) {
  $$('#barActions [data-adm]').forEach(e => e.remove());
  if (!html) return;
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  [...t.content.children].reverse().forEach(n => { n.setAttribute('data-adm', ''); $('#barActions').prepend(n); });
}
function renderShell() {
  const admin = isAdminP(me);
  st.renderedRole = me.role;
  const tabs = [['pending', 'Chờ duyệt']].concat(admin ? [['users', 'Tài khoản'], ['create', 'Tạo tài khoản'], ['bank', 'Nạp HTML']] : []).concat([['questions','Ngân hàng câu hỏi']]);
  const want = (location.hash || '').slice(1);
  st.tab = tabs.some(t => t[0] === want) ? want : 'pending';
  root.innerHTML = `<div class="wrap" id="adm">
    <div class="hero">
      <div><div class="eyebrow">Quản trị <span>/</span> ${admin ? 'Admin' : 'Quản trị viên'}</div>
        <h1>Quản trị học viện</h1><p id="meLine"></p></div>
      ${MOTIF}
    </div>
    <nav class="tabs" role="tablist" aria-label="Mục quản trị">
      ${tabs.map(([k, l]) => `<button type="button" role="tab" id="t-${k}" aria-controls="p-${k}" data-tab="${k}">${ic(TAB_ICON[k])}${l}${k === 'pending' ? '<span class="count" id="pendCount"></span>' : ''}</button>`).join('')}
    </nav>
    ${tabs.map(([k]) => `<section id="p-${k}" role="tabpanel" aria-labelledby="t-${k}"></section>`).join('')}
  </div>`;
  admBar(`<a class="bar-btn" href="./">← Về app</a>
    <button class="bar-btn" type="button" id="outBtn" aria-label="Đăng xuất">${ic('logout')}<span class="bar-lbl">Đăng xuất</span></button>`);
  paintThemeButtons();
  paintMe();
  $('#outBtn').onclick = () => be.signOut();
  $$('[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  showTab(st.tab);
  if (unsubPend) unsubPend();
  unsubPend = be.watchPending(list => {
    st.pending = list.sort((a, b) => (a.submittedAt || 0) - (b.submittedAt || 0));
    const c = $('#pendCount'); if (c) c.textContent = list.length || '';
    renderPending();
  }, err => { const p = $('#p-pending'); if (p) p.innerHTML = `<div class="note note-err">${esc(errMsg(err))}</div>`; });
}
function paintMe() {
  const l = $('#meLine');
  if (l) l.innerHTML = `${esc(myName())} · <b>${esc(ROLE_LABEL[me.role])}</b>${be.mode === 'demo' ? ' · demo' : ''}`;
}
function showTab(k) {
  st.tab = k;
  history.replaceState(null, '', '#' + k);
  $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === k)));
  $$('[role=tabpanel]').forEach(p => { p.hidden = p.id !== 'p-' + k; });
  if (k === 'pending') renderPending();
  if (k === 'users') { if (!st.users) loadUsers(); else renderUsers(); }
  if (k === 'create') renderCreate();
  if (k === 'bank') renderBank();
  if (k === 'questions' && !$('#p-questions').children.length) mountQuestions($('#p-questions'),be,me,openDialog,()=>{st.bank.meta=undefined;st.bank.prep=null;const el=$('#p-bank');if(el)el.innerHTML='';});
}

/* ======================= dùng chung: hộp thoại & bộ chọn ======================= */
function openDialog({ title, sub = '', body, okText = 'Lưu', okClass = 'btn-pri', onOk, cancelText = 'Huỷ' }) {
  dlg.innerHTML = `<form novalidate>
    <div class="dlg-head"><h3 id="dlgTitle">${title}</h3>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    <div class="dlg-body">${body}<div class="note note-err" id="dlgErr" role="alert"></div></div>
    <div class="dlg-foot"><button type="button" class="btn btn-ghost" id="dlgCancel">${cancelText}</button>
      ${onOk ? `<button type="submit" class="btn ${okClass}" id="dlgOk">${okText}</button>` : ''}</div>
  </form>`;
  const form = dlg.querySelector('form');
  $('#dlgCancel', dlg).onclick = () => dlg.close();
  form.onsubmit = async e => {
    e.preventDefault();
    const err = $('#dlgErr', dlg); err.textContent = '';
    const done = busy($('#dlgOk', dlg), 'Đang lưu…');
    try {
      const keep = await onOk(form);
      if (keep !== false) dlg.close();
    } catch (x) {
      if (!(x && x.userMessage)) console.error(x);
      err.textContent = x && x.userMessage ? x.userMessage : errMsg(x);
    }
    done();
  };
  if (!dlg.open) dlg.showModal();          // mở hộp thoại mới ngay trong hộp đang mở (vd. Sửa → Xoá)
  const f = dlg.querySelector('[data-autofocus]'); if (f) f.focus();
  return form;
}
const userErr = m => { const e = new Error(m); e.userMessage = m; return e; };

function expiryPicker(curMs, examDate) {
  const has = !!curMs;
  const quick = [['+3 tháng', 3], ['+6 tháng', 6], ['+12 tháng', 12]];
  return `<div class="exp-pick">
    <label class="radio-line"><input type="radio" name="expMode" value="none" ${has ? '' : 'checked'}> Không giới hạn</label>
    <label class="radio-line"><input type="radio" name="expMode" value="date" ${has ? 'checked' : ''}> Đến hết ngày
      <input type="date" class="input" name="expDate" value="${esc(msToDateInput(curMs))}" style="width:auto;min-height:38px;padding:6px 10px"></label>
    <div class="quick">${quick.map(([l, m]) => `<button type="button" data-exp-months="${m}">${l}</button>`).join('')}
      ${examDate ? `<button type="button" data-exp-date="${esc(examDate)}" data-exp-plus="7">Sau ngày thi 7 ngày (${esc(isoToVn(examDate))})</button>` : ''}</div>
  </div>`;
}
function bindExpiry(form) {
  const date = form.elements.expDate;
  const setDate = s => { date.value = s; form.querySelector('input[name=expMode][value=date]').checked = true; };
  date.addEventListener('input', () => { if (date.value) form.querySelector('input[name=expMode][value=date]').checked = true; });
  $$('[data-exp-months]', form).forEach(b => b.onclick = () => {
    const d = new Date(); d.setMonth(d.getMonth() + +b.dataset.expMonths);
    setDate(msToDateInput(d.getTime()));
  });
  $$('[data-exp-date]', form).forEach(b => b.onclick = () => {
    const ms = Date.parse(b.dataset.expDate + 'T12:00:00+07:00') + (+b.dataset.expPlus) * 86400e3;
    setDate(msToDateInput(ms));
  });
}
/* -> null (không hạn) | mili-giây; lỗi nếu chọn "đến ngày" mà để trống */
function readExpiry(form) {
  if (form.querySelector('input[name=expMode]:checked').value === 'none') return null;
  const v = form.elements.expDate.value;
  if (!v) throw userErr('Chọn ngày hết hạn, hoặc chọn "Không giới hạn".');
  return dateInputToMs(v);
}
function programsPicker(sel = []) {
  return `<div class="chips">${PROGRAMS.map(g => `<label class="chip"><input type="checkbox" name="progs" value="${g.id}" ${sel.includes(g.id) ? 'checked' : ''}>${ic(g.ico)}<span>${esc(g.short)}</span></label>`).join('')}</div>
    <div class="hint">Không chọn kỳ thi nào = mở tất cả.</div>`;
}
const readPrograms = form => $$('input[name=progs]:checked', form).map(i => i.value);
const progText = list => (list && list.length ? list.map(programShort).join(', ') : 'Tất cả');
const sameList = (a, b) => [...(a || [])].sort().join() === [...(b || [])].sort().join();

const statusBadge = p => { const s = effectiveStatus(p); return `<span class="badge ${STATUS_BADGE[s] || 'b-gray'}">${esc(STATUS_LABEL[s] || s)}</span>`; };
const roleBadge = r => `<span class="badge ${r === 'admin' ? 'b-purple' : r === 'qtv' ? 'b-blue' : 'b-gray'}">${esc(ROLE_LABEL[r] || r)}</span>`;
const provBadge = p => `<span class="badge b-gray">${p.provider === 'google' ? 'Google' : 'Email'}</span>`;

/* ======================= Tab: Chờ duyệt ======================= */
function renderPending() {
  const el = $('#p-pending');
  if (!el || st.tab !== 'pending') return;
  if (!st.pending.length) {
    el.innerHTML = '<div class="card empty"><div class="big">' + ic('results') + '</div>Không có hồ sơ nào đang chờ duyệt.</div>';
    return;
  }
  el.innerHTML = `<p class="muted small" style="margin:0 0 10px">${st.pending.length} hồ sơ đang chờ — gửi sớm nhất ở trên. Danh sách tự cập nhật.</p>
    <div class="req-list">${st.pending.map(p => `<article class="req-card">
      <div class="hd"><b>${esc(p.name)}</b>${provBadge(p)}<span class="when" title="${esc(fmtDateTime(p.submittedAt))}">Gửi ${esc(timeAgo(p.submittedAt))}</span></div>
      <div class="u-mail">${esc(p.email)}</div>
      <dl class="kv">${workRows(p)}</dl>
      ${p.rejectReason ? `<div class="prev">↺ Gửi lại sau khi bị từ chối${p.rejectedByName ? ' (bởi ' + esc(p.rejectedByName) + ')' : ''}: “${esc(p.rejectReason)}”</div>` : ''}
      <div class="actions">
        <button type="button" class="btn btn-pri btn-sm" data-approve="${esc(p.id)}">✓ Duyệt</button>
        <button type="button" class="btn btn-danger-soft btn-sm" data-reject="${esc(p.id)}">✕ Từ chối</button>
      </div></article>`).join('')}</div>`;
  $$('[data-approve]', el).forEach(b => b.onclick = () => approveDialog(st.pending.find(p => p.id === b.dataset.approve)));
  $$('[data-reject]', el).forEach(b => b.onclick = () => rejectDialog(st.pending.find(p => p.id === b.dataset.reject)));
}

function approveDialog(p) {
  if (!p) return;
  const admin = isAdminP(me);
  const form = openDialog({
    title: 'Duyệt tài khoản',
    sub: `${esc(p.name)} · ${esc(p.email)}`,
    okText: '✓ Duyệt',
    body: `<p>Người này vào được app ngay sau khi duyệt.</p>
      ${admin
        ? `<div class="sec-title">Hạn sử dụng</div>${expiryPicker(null, p.examDate)}
           <div class="sec-title">Kỳ thi được mở</div>${programsPicker([])}
           ${(p.exams || []).length ? `<div class="hint">Người này khai báo đang ôn: <b>${esc(p.exams.map(programShort).join(', '))}</b>.</div>` : ''}`
        : '<div class="note note-info">Hạn sử dụng và kỳ thi được mở do admin đặt sau (mặc định: không hạn, mở tất cả).</div>'}`,
    onOk: async f => {
      const opts = admin ? { expiresAt: readExpiry(f), programs: readPrograms(f) } : undefined;
      await be.approve(p, opts, me);
      toast(`Đã duyệt ${p.name || p.email}.`, 'ok');
      patchLocal(p.id, { status: 'active', approvedAt: Date.now(), approvedByName: myName(), ...(opts || {}) });
    },
  });
  if (admin) bindExpiry(form);
}

const REJECT_QUICK = ['Thông tin chưa đầy đủ — vui lòng ghi rõ công ty và chi nhánh.', 'Không xác minh được đơn vị công tác.', 'Tên tài khoản chưa rõ.', 'Không thuộc đối tượng sử dụng.'];
function rejectDialog(p) {
  if (!p) return;
  const form = openDialog({
    title: 'Từ chối khai báo',
    sub: `${esc(p.name)} · ${esc(p.email)}`,
    okText: '✕ Từ chối', okClass: 'btn-danger',
    body: `<div class="field"><label for="rjReason">Lý do <span class="req">*</span> <span class="muted" style="font-weight:400">— người đăng ký sẽ thấy và sửa theo</span></label>
      <textarea class="input" id="rjReason" name="reason" maxlength="500" data-autofocus></textarea>
      <div class="quick">${REJECT_QUICK.map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>`,
    onOk: async f => {
      const reason = f.elements.reason.value.trim();
      if (!reason) throw userErr('Nhập lý do từ chối.');
      await be.reject(p, reason, me);
      toast(`Đã từ chối ${p.name || p.email}.`, 'ok');
      patchLocal(p.id, { status: 'rejected', rejectReason: reason, rejectedAt: Date.now(), rejectedByName: myName() });
    },
  });
  $$('[data-q]', form).forEach(b => b.onclick = () => { form.elements.reason.value = b.dataset.q; form.elements.reason.focus(); });
}

/* ======================= Tab: Tài khoản (admin) ======================= */
async function loadUsers() {
  const el = $('#p-users');
  el.innerHTML = '<div class="card"><div class="loading"><div class="spinner" aria-hidden="true"></div>Đang tải danh sách tài khoản…</div></div>';
  try {
    st.users = await be.listUsers();
    renderUsers(true);
  } catch (x) {
    console.error(x);
    el.innerHTML = `<div class="note note-err">${esc(errMsg(x))}</div>`;
  }
}
function patchLocal(id, patch) {
  if (!st.users) return;
  const u = st.users.find(x => x.id === id);
  if (u) Object.assign(u, patch);
  if (st.tab === 'users') renderUsers();
}

const ST_ORDER = { pending: 0, active: 1, expired: 2, rejected: 3, locked: 4 };
function renderUsers(fresh) {
  const el = $('#p-users');
  if (!el || !st.users) return;
  if (fresh || !$('#uBody')) {
    el.innerHTML = `<div class="toolbar">
        <input class="input grow" type="search" id="uQ" placeholder="Tìm tên, email, công ty, đơn vị…" aria-label="Tìm tài khoản" value="${esc(st.filter.q)}">
        <select class="input" id="uSt" aria-label="Lọc trạng thái"><option value="">Mọi trạng thái</option>
          ${['active', 'pending', 'expired', 'rejected', 'locked'].map(s => `<option value="${s}">${STATUS_LABEL[s]}</option>`).join('')}</select>
        <select class="input" id="uRole" aria-label="Lọc vai trò"><option value="">Mọi vai trò</option>
          ${['admin', 'qtv', 'user'].map(r => `<option value="${r}">${ROLE_LABEL[r]}</option>`).join('')}</select>
        <button type="button" class="btn btn-sec btn-sm" id="uReload">↻ Tải lại</button>
      </div>
      <p class="muted small" id="uCount" style="margin:0 0 10px"></p>
      <div class="tbl-wrap"><table class="users">
        <thead><tr><th>Tài khoản</th><th>Vai trò</th><th>Trạng thái</th><th>Hạn dùng</th><th>Kỳ thi mở</th><th>Vào gần nhất</th><th></th></tr></thead>
        <tbody id="uBody"></tbody></table></div>`;
    $('#uSt').value = st.filter.status; $('#uRole').value = st.filter.role;
    $('#uQ').oninput = e => { st.filter.q = e.target.value; paintRows(); };
    $('#uSt').onchange = e => { st.filter.status = e.target.value; paintRows(); };
    $('#uRole').onchange = e => { st.filter.role = e.target.value; paintRows(); };
    $('#uReload').onclick = () => loadUsers();
  }
  paintRows();
}
function paintRows() {
  const f = st.filter, q = f.q.trim().toLowerCase();
  const all = st.users;
  const rows = all.filter(u => {
    if (f.status && effectiveStatus(u) !== f.status) return false;
    if (f.role && u.role !== f.role) return false;
    if (q && ![u.name, u.email, u.company, u.department, u.org].join(' ').toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => (ST_ORDER[effectiveStatus(a)] ?? 9) - (ST_ORDER[effectiveStatus(b)] ?? 9)
    || String(a.name || a.email).localeCompare(String(b.name || b.email), 'vi'));
  const cnt = {};
  all.forEach(u => { const s = effectiveStatus(u); cnt[s] = (cnt[s] || 0) + 1; });
  $('#uCount').innerHTML = `Tổng <b>${all.length}</b> tài khoản · `
    + ['active', 'pending', 'expired', 'rejected', 'locked'].filter(s => cnt[s]).map(s => `${STATUS_LABEL[s]} ${cnt[s]}`).join(' · ')
    + (rows.length !== all.length ? ` — đang hiện ${rows.length}` : '');
  $('#uBody').innerHTML = rows.length ? rows.map(u => `<tr>
      <td class="u-main"><div class="u-name">${esc(u.name || '(chưa có tên)')}${u.id === me.id ? ' <span class="badge b-blue">bạn</span>' : ''}</div>
        <div class="u-mail">${esc(u.email)}</div><div class="u-mail">${esc([u.company, u.department].filter(Boolean).join(" · ") || u.org)}</div></td>
      <td data-l="Vai trò">${roleBadge(u.role)}</td>
      <td data-l="Trạng thái">${statusBadge(u)}</td>
      <td data-l="Hạn dùng">${u.expiresAt ? esc(fmtDate(u.expiresAt)) : '<span class="muted">Không hạn</span>'}</td>
      <td data-l="Kỳ thi mở">${esc(progText(u.programs))}</td>
      <td data-l="Vào gần nhất"><span title="${esc(fmtDateTime(u.lastActiveAt))}">${u.lastActiveAt ? esc(timeAgo(u.lastActiveAt)) : '<span class="muted">—</span>'}</span></td>
      <td data-l=""><button type="button" class="btn btn-sec btn-sm" data-edit="${esc(u.id)}">Sửa</button></td>
    </tr>`).join('') : '<tr><td colspan="7" class="empty">Không có tài khoản nào khớp bộ lọc.</td></tr>';
  $$('[data-edit]', $('#uBody')).forEach(b => b.onclick = () => editDialog(st.users.find(u => u.id === b.dataset.edit)));
}

function editDialog(u) {
  if (!u) return;
  const self = u.id === me.id;
  const opt = (map, cur) => Object.entries(map).map(([k, l]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`).join('');
  const meta = [
    u.approvedAt ? `Duyệt ${esc(fmtDateTime(u.approvedAt))}${u.approvedByName ? ' bởi ' + esc(u.approvedByName) : ''}` : '',
    u.createdByName ? `Tạo bởi ${esc(u.createdByName)}` : '',
    u.lastActiveAt ? `Vào gần nhất ${esc(fmtDateTime(u.lastActiveAt))}` : '',
  ].filter(Boolean).join(' · ');
  const form = openDialog({
    title: esc(u.name || u.email),
    sub: `${esc(u.email)} · ${esc(PROVIDER_LABEL[u.provider] || u.provider || '')}`,
    body: `<div class="sec-title">Khai báo</div>
      <dl class="kv">${workRows(u)}</dl>
      ${meta ? `<div class="hint">${meta}</div>` : ''}
      <div class="sec-title">Quyền &amp; trạng thái</div>
      <div class="grid2">
        <div class="field"><label for="eRole">Vai trò</label>
          <select class="input" id="eRole" name="role" ${self ? 'disabled' : ''}>${opt(ROLE_LABEL, u.role)}</select></div>
        <div class="field"><label for="eStatus">Trạng thái</label>
          <select class="input" id="eStatus" name="status" ${self ? 'disabled' : ''}>${opt({ active: 'Hoạt động', pending: 'Chờ duyệt', rejected: 'Bị từ chối', locked: 'Bị chặn' }, u.status)}</select></div>
      </div>
      ${self ? '<div class="hint">Không tự đổi vai trò / trạng thái của chính mình được — nhờ admin khác.</div>' : ''}
      <div class="field" id="eReasonBox" hidden><label for="eReason" id="eReasonLbl"></label>
        <textarea class="input" id="eReason" name="reason" maxlength="500"></textarea></div>
      <div class="sec-title">Hạn sử dụng</div>
      ${expiryPicker(u.expiresAt, u.examDate)}
      <div class="hint" id="eExpHint" ${u.role === 'user' ? 'hidden' : ''}>Admin / QTV không bị áp hạn dùng.</div>
      <div class="sec-title">Kỳ thi được mở</div>
      ${programsPicker(u.programs || [])}
      ${u.provider === 'password' ? `<div class="sec-title">Mật khẩu</div>
        <button type="button" class="btn btn-sec btn-sm" id="eReset" style="margin-top:8px">${ic('mail')}Gửi email đặt lại mật khẩu</button>` : ''}
      ${self ? '' : `<div class="danger-zone">
        <div class="sec-title" style="margin:0">Chặn / xoá tài khoản</div>
        <div class="dz-row">
          ${u.status === 'locked'
            ? '<button type="button" class="btn btn-sec btn-sm" id="eUnblock">Bỏ chặn</button>'
            : '<button type="button" class="btn btn-danger-soft btn-sm" id="eBlock">Chặn đăng nhập</button>'}
          <button type="button" class="btn btn-danger btn-sm" id="eDelete">Xoá tài khoản</button>
        </div>
        <div class="hint"><b>Chặn</b>: giữ hồ sơ, người này bị đăng xuất ngay và không vào lại được cho tới khi bỏ chặn.
          <b>Xoá</b>: xoá hẳn hồ sơ và dữ liệu học, không khôi phục được.</div>
      </div>`}`,
    onOk: async f => {
      const patch = {}, changes = {};
      const set = (k, v, from) => { patch[k] = v; changes[k] = [from ?? null, v ?? null]; };
      const role = f.elements.role.value, status = f.elements.status.value, reason = f.elements.reason.value.trim();
      if (!self && role !== u.role) {
        if (role === 'admin' && !confirm(`Cấp quyền ADMIN cho ${u.email}? Admin có toàn quyền, kể cả sửa tài khoản admin khác.`)) return false;
        set('role', role, u.role);
      }
      if (!self && status !== u.status) {
        set('status', status, u.status);
        if (status === 'active') Object.assign(patch, { approvedBy: me.id, approvedByName: myName(), approvedAt: 'now' });
        if (status === 'rejected') {
          if (!reason) throw userErr('Nhập lý do từ chối.');
          Object.assign(patch, { rejectReason: reason, rejectedBy: me.id, rejectedByName: myName(), rejectedAt: 'now' });
        }
        if (status === 'locked') Object.assign(patch, { lockReason: reason, lockedBy: me.id, lockedByName: myName(), lockedAt: 'now' });
      } else if (status === 'locked' && reason !== (u.lockReason || '')) set('lockReason', reason, u.lockReason);
      else if (status === 'rejected' && reason && reason !== (u.rejectReason || '')) set('rejectReason', reason, u.rejectReason);
      const exp = readExpiry(f);
      if (msToDateInput(exp) !== msToDateInput(u.expiresAt)) set('expiresAt', exp, u.expiresAt || null);
      const progs = readPrograms(f);
      if (!sameList(progs, u.programs)) set('programs', progs, u.programs || []);
      if (!Object.keys(patch).length) { toast('Không có thay đổi.'); return; }
      const action = 'status' in changes
        ? ({ active: u.status === 'locked' ? 'unlock' : 'approve', locked: 'lock', rejected: 'reject', pending: 'set-pending' })[status]
        : 'role' in changes ? 'role' : 'update';
      await be.updateUser(u, patch, me, action, { changes });
      const now = Date.now();
      const local = { ...patch };
      for (const k of ['approvedAt', 'rejectedAt', 'lockedAt']) if (local[k] === 'now') local[k] = now;
      patchLocal(u.id, local);
      toast('Đã lưu ' + (u.name || u.email) + '.', 'ok');
    },
  });
  bindExpiry(form);
  const box = $('#eReasonBox', form), lbl = $('#eReasonLbl', form), rs = form.elements.reason;
  const syncReason = () => {
    const s = form.elements.status.value;
    box.hidden = !(s === 'locked' || s === 'rejected');
    lbl.innerHTML = s === 'locked' ? 'Lý do chặn <span class="muted" style="font-weight:400">— người dùng sẽ thấy (không bắt buộc)</span>'
      : 'Lý do từ chối <span class="req">*</span> <span class="muted" style="font-weight:400">— người đăng ký sẽ thấy</span>';
    if (s === 'locked' && !rs.dataset.touched) rs.value = u.lockReason || '';
    if (s === 'rejected' && !rs.dataset.touched) rs.value = u.rejectReason || '';
  };
  rs.addEventListener('input', () => { rs.dataset.touched = '1'; });
  form.elements.status.addEventListener('change', syncReason);
  form.elements.role.addEventListener('change', () => { $('#eExpHint', form).hidden = form.elements.role.value === 'user'; });
  syncReason();
  const rb = $('#eReset', form);
  if (rb) rb.onclick = async () => {
    if (!confirm(`Gửi email đặt lại mật khẩu tới ${u.email}?`)) return;
    const done = busy(rb, 'Đang gửi…');
    try { await be.sendResetTo(u.email); toast('Đã gửi email đặt lại mật khẩu.', 'ok'); } catch (x) { toast(errMsg(x), 'err'); }
    done();
  };
  const bb = $('#eBlock', form), ub = $('#eUnblock', form), db = $('#eDelete', form);
  if (bb) bb.onclick = () => blockDialog(u);
  if (ub) ub.onclick = () => unblockDialog(u);
  if (db) db.onclick = () => deleteDialog(u);
}

/* ======================= Chặn / bỏ chặn / xoá (admin) ======================= */
const AUTH_CONSOLE = () => (be.projectId
  ? `https://console.firebase.google.com/project/${encodeURIComponent(be.projectId)}/authentication/users` : '');
const whoLine = u => `<b>${esc(u.name || u.email)}</b> · ${esc(u.email)} · ${esc(ROLE_LABEL[u.role] || u.role)}`;

function blockDialog(u) {
  openDialog({
    title: 'Chặn đăng nhập',
    sub: whoLine(u),
    okText: 'Chặn tài khoản', okClass: 'btn-danger',
    body: `<p>Người này bị <b>đăng xuất ngay</b> (kể cả đang mở app) và không vào lại được cho tới khi bỏ chặn.
        Hồ sơ và tiến độ học vẫn giữ nguyên.</p>
      <div class="field"><label for="bReason">Lý do <span class="muted" style="font-weight:400">— người dùng sẽ thấy khi đăng nhập (không bắt buộc)</span></label>
        <textarea class="input" id="bReason" name="reason" maxlength="500" data-autofocus>${esc(u.lockReason || '')}</textarea></div>
      ${u.role !== 'user' ? `<div class="note note-warn">Đây là tài khoản <b>${esc(ROLE_LABEL[u.role])}</b> — bị chặn thì mất luôn quyền quản trị.</div>` : ''}`,
    onOk: async f => {
      const reason = f.elements.reason.value.trim();
      const patch = { status: 'locked', lockReason: reason, lockedBy: me.id, lockedByName: myName(), lockedAt: 'now' };
      await be.updateUser(u, patch, me, 'lock', { changes: { status: [u.status, 'locked'] }, reason });
      patchLocal(u.id, { ...patch, lockedAt: Date.now() });
      toast(`Đã chặn ${u.name || u.email}.`, 'ok');
    },
  });
}

function unblockDialog(u) {
  openDialog({
    title: 'Bỏ chặn',
    sub: whoLine(u),
    okText: 'Bỏ chặn',
    body: `<p>Tài khoản trở lại trạng thái <b>Hoạt động</b> và đăng nhập được ngay. Hạn dùng và kỳ thi được mở giữ như cũ.</p>
      ${u.lockReason ? `<div class="hint">Lý do chặn trước đây: ${esc(u.lockReason)}</div>` : ''}`,
    onOk: async () => {
      const patch = { status: 'active', approvedBy: me.id, approvedByName: myName(), approvedAt: 'now' };
      await be.updateUser(u, patch, me, 'unlock', { changes: { status: ['locked', 'active'] } });
      patchLocal(u.id, { ...patch, approvedAt: Date.now() });
      toast(`Đã bỏ chặn ${u.name || u.email}.`, 'ok');
    },
  });
}

function deleteDialog(u) {
  const form = openDialog({
    title: 'Xoá tài khoản khỏi hệ thống',
    sub: whoLine(u),
    okText: 'Xoá vĩnh viễn', okClass: 'btn-danger',
    body: `<div class="note note-err" style="margin-top:12px"><b>Không khôi phục được.</b> Sẽ xoá: hồ sơ khai báo, quyền,
        hạn dùng, tiến độ học, lịch sử làm bài của tài khoản này.</div>
      <p class="small muted">Giữ lại: nhật ký thao tác (ghi việc xoá này) và các góp ý câu hỏi đã gửi.
        Muốn người này <b>không vào lại được</b> mà vẫn giữ hồ sơ thì dùng <b>Chặn đăng nhập</b> thay vì xoá.</p>
      ${u.role === 'admin' ? '<div class="note note-warn">Đây là tài khoản <b>Admin</b>.</div>' : ''}
      <div class="field"><label for="dConfirm">Gõ lại email <b>${esc(u.email)}</b> để xác nhận</label>
        <input class="input" id="dConfirm" name="confirm" autocomplete="off" spellcheck="false" data-autofocus></div>`,
    onOk: async f => {
      if (f.elements.confirm.value.trim().toLowerCase() !== String(u.email).toLowerCase()) throw userErr('Email gõ lại chưa khớp.');
      const r = await be.deleteUser(u, me);
      if (st.users) st.users = st.users.filter(x => x.id !== u.id);
      if (st.tab === 'users') renderUsers();
      deletedDialog(u, r);
      return false;                                 // giữ hộp thoại: đã thay bằng thông báo kết quả
    },
  });
  const ok = $('#dlgOk', form), inp = form.elements.confirm;
  const sync = () => { ok.disabled = inp.value.trim().toLowerCase() !== String(u.email).toLowerCase(); };
  inp.addEventListener('input', sync);
  sync();
}

function deletedDialog(u, r) {
  const link = AUTH_CONSOLE();
  openDialog({
    title: 'Đã xoá dữ liệu tài khoản',
    sub: esc(u.email),
    cancelText: 'Đóng',
    body: `<p>Đã xoá hồ sơ${r && r.removed ? ` và ${r.removed} bản ghi học tập` : ''} của <b>${esc(u.email)}</b>.</p>
      <div class="note note-warn"><b>Còn 1 bước làm tay:</b> tài khoản đăng nhập vẫn còn trong <b>Firebase Authentication</b>
        (gói miễn phí không cho xoá bằng code). Nếu để nguyên, người này vẫn đăng nhập được nhưng phải khai báo và chờ duyệt lại như người mới.
        <br>Xoá hẳn: Firebase console → <b>Authentication</b> → <b>Users</b> → tìm email → <b>⋮</b> → <b>Delete account</b>.</div>
      ${link ? `<div class="actions"><a class="btn btn-sec btn-sm" href="${link}" target="_blank" rel="noopener">Mở Firebase Authentication ↗</a></div>`
        : '<p class="small muted">🧪 Demo: tài khoản đăng nhập giả lập vẫn còn, đăng nhập lại sẽ thấy màn khai báo.</p>'}`,
  });
}

/* ======================= Tab: Tạo tài khoản (admin) ======================= */
function renderCreate() {
  const el = $('#p-create');
  if (!el || $('#cForm')) return;
  el.innerHTML = `<div class="card" style="max-width:680px">
    <h3>Tạo tài khoản — hoạt động ngay</h3>
    <p class="muted small">Hệ thống tạo tài khoản đăng nhập bằng email và gửi thư <b>đặt mật khẩu</b> tới địa chỉ này.
      Người dùng bấm link trong thư để tự đặt mật khẩu rồi đăng nhập bằng email + mật khẩu (địa chỉ Gmail thì đăng nhập bằng Google cũng được).</p>
    <form id="cForm" novalidate>
      <div class="grid2">
        <div class="field"><label for="cEmail">Email <span class="req">*</span></label>
          <input class="input" id="cEmail" name="email" type="email" inputmode="email" autocomplete="off" spellcheck="false" placeholder="VD: abcd@gmail.com"></div>
        <div class="field"><label for="cName">Tên tài khoản <span class="req">*</span></label>
          <input class="input" id="cName" name="name" maxlength="80" autocomplete="off" placeholder="VD: Nguyễn Văn A"></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="cCompany">Công ty công tác <span class="req">*</span></label>
          <input class="input" id="cCompany" name="company" maxlength="150" autocomplete="off" required></div>
        <div class="field"><label for="cDepartment">Đơn vị công tác <span class="req">*</span></label>
          <input class="input" id="cDepartment" name="department" maxlength="150" autocomplete="off" required></div>
      </div>
      <div class="field"><label for="cRole">Vai trò</label>
        <select class="input" id="cRole" name="role"><option value="user">Người dùng</option><option value="qtv">Quản trị viên</option></select></div>
      <div class="sec-title">Hạn sử dụng</div>
      ${expiryPicker(null, '')}
      <div class="sec-title">Kỳ thi được mở</div>
      ${programsPicker([])}
      <div class="note" id="cMsg" role="status"></div>
      <div class="actions"><button class="btn btn-pri" type="submit">Tạo tài khoản &amp; gửi email</button></div>
    </form>
    <div class="note note-warn small">Gói miễn phí giới hạn số email gửi mỗi ngày — tạo nhiều tài khoản thì chia làm nhiều đợt.</div>
  </div>`;
  const form = $('#cForm'), msg = $('#cMsg');
  bindExpiry(form);
  form.onsubmit = async e => {
    e.preventDefault();
    const v = n => form.elements[n].value.trim().replace(/\s+/g, ' ');
    const data = { email: v('email').toLowerCase(), ...readDecl(form), role: form.elements.role.value };
    const show = (m, k) => { msg.className = 'note note-' + k; msg.innerHTML = m; };
    if (!isEmail(data.email)) return show('Nhập địa chỉ email hợp lệ.', 'err');
    const firstError = Object.values(validateDecl(data))[0];
    if (firstError) return show(firstError, 'err');
    try { data.expiresAt = readExpiry(form); } catch (x) { return show(esc(x.userMessage), 'err'); }
    data.programs = readPrograms(form);
    const done = busy(e.submitter || form.querySelector('button[type=submit]'), 'Đang tạo…');
    try {
      const { uid } = await be.createAccount(data, me);
      show(`✓ Đã tạo tài khoản <b>${esc(data.email)}</b> và gửi thư đặt mật khẩu.`
        + (be.mode === 'demo' ? ` 🧪 Demo: bấm “Quên mật khẩu” ở trang đăng nhập để đặt mật khẩu <code>${esc(be.demoPassword)}</code>.` : ''), 'ok');
      if (st.users) st.users.push({ id: uid, uid, ...data, status: 'active', provider: 'password', createdAt: Date.now(), approvedAt: Date.now(), createdByName: myName(), approvedByName: myName() });
      ['email', 'name', 'company', 'department'].forEach(n => { form.elements[n].value = ''; });
      form.elements.email.focus();
    } catch (x) {
      console.error(x);
      if (x && x.code === 'auth/email-already-in-use') {
        show(`Email <b>${esc(data.email)}</b> đã có tài khoản đăng nhập. Nếu người này đã tự đăng ký, hãy duyệt ở tab <b>Chờ duyệt</b> hoặc tìm trong tab <b>Tài khoản</b>.`, 'warn');
      } else show(esc(errMsg(x)), 'err');
    }
    done();
  };
}

/* ======================= Tab: Ngân hàng câu hỏi (admin) ======================= */
/* Nạp từ file index.html của app bản cũ: đọc + chia phần ngay trên máy (bank-format.js), so mã băm với bản đang có,
   chỉ gửi phần thay đổi. Danh sách tài khoản / mật khẩu cũ trong file không được đọc. */
const MB = b => (b / 1048576).toFixed(b < 1048576 ? 2 : 1) + ' MB';
const progName = id => { const g = PROGRAMS.find(x => x.id === id); return g ? `${ic(g.ico)} ${esc(g.name)}` : esc(id); };
const pbar = (n, t, label) => `<div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="${t}" aria-valuenow="${n}"><i style="width:${t ? Math.round(n / t * 100) : 0}%"></i></div>
  <div class="small muted">${esc(label)} ${n}/${t}</div>`;

function renderBank() {
  const el = $('#p-bank');
  if (!el) return;
  if (!$('#bkStatus')) {
    el.innerHTML = `<div class="card" id="bkStatus"></div>
      <div class="card">
        <h3>Nạp từ app ôn tập bản cũ</h3>
        <p class="muted small">Chọn file <b>index.html</b> của app ôn tập bản đầy đủ (bản chạy offline). File được đọc ngay trên máy này;
          chỉ gửi lên câu hỏi, chương, lý thuyết, công thức — danh sách tài khoản / mật khẩu cũ trong file <b>không</b> được gửi.
          Lần nạp sau chỉ gửi những phần có thay đổi.</p>
        <div class="field"><label for="bkFile">File index.html bản cũ</label>
          <input class="input" type="file" id="bkFile" accept=".html,.htm,text/html"></div>
        <div id="bkPrep"></div>
      </div>`;
    $('#bkFile').onchange = e => { const f = e.target.files[0]; if (f) prepareImport(f); };
  }
  if (st.bank.meta === undefined) loadBankMeta(); else paintBankStatus();
}

async function loadBankMeta() {
  const box = $('#bkStatus');
  if (box) box.innerHTML = '<div class="loading"><div class="spinner" aria-hidden="true"></div>Đang đọc ngân hàng câu hỏi trên hệ thống…</div>';
  try {
    st.bank.meta = await be.getBankMeta();
  } catch (x) {
    console.error(x);
    if (box) box.innerHTML = `<h3>Ngân hàng câu hỏi trên hệ thống</h3><div class="note note-err">${esc(errMsg(x))}</div>
      ${x && x.code === 'permission-denied' ? '<div class="note note-warn">Kiểm tra đã đăng bản <code>firestore.rules</code> mới nhất lên Firebase chưa.</div>' : ''}`;
    return false;
  }
  paintBankStatus();
  return true;
}

/* bảng số câu theo kỳ thi / môn; cmp = view của bản đang có để hiện chênh lệch */
function viewTable(view, cmp) {
  const old = new Map();
  (cmp || []).forEach(p => { old.set(p.id, p.questions); (p.subjects || []).forEach(s => old.set(p.id + '/' + s.id, s.questions)); });
  const delta = (key, n) => {
    if (!cmp || !old.has(key)) return cmp ? ' <span class="delta up">mới</span>' : '';
    const d = n - old.get(key);
    return d ? ` <span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</span>` : '';
  };
  return `<div class="bank-wrap"><table class="bank-tbl">
    <thead><tr><th>Kỳ thi / môn</th><th>Số câu</th><th>Chương</th></tr></thead><tbody>
    ${(view || []).map(p => `<tr class="grp"><td>${progName(p.id)}</td><td>${p.questions}${delta(p.id, p.questions)}</td><td></td></tr>
      ${(p.subjects || []).map(s => `<tr><td class="sub">${ic(subjectIcon(s.id, s.name))} ${esc(s.name)}</td>
        <td>${s.questions}${delta(p.id + '/' + s.id, s.questions)}</td><td>${s.chapters || '—'}</td></tr>`).join('')}`).join('')}
    </tbody></table></div>`;
}

function paintBankStatus() {
  const box = $('#bkStatus');
  if (!box) return;
  const m = st.bank.meta;
  if (!m) {
    box.innerHTML = `<h3>Ngân hàng câu hỏi trên hệ thống</h3>
      <div class="note note-warn">Chưa có dữ liệu — học viên vào app sẽ thấy “chưa có nội dung”. Nạp từ file bản cũ ở khung bên dưới.</div>`;
    return;
  }
  const src = m.source || {}, t = m.totals || {};
  box.innerHTML = `<h3>Ngân hàng câu hỏi trên hệ thống</h3>
    <dl class="kv">
      <dt>Phiên bản</dt><dd>#${esc(m.version)}${m.build ? ` · dữ liệu ngày <b>${esc(isoToVn(m.build))}</b>` : ''}</dd>
      <dt>Nạp lúc</dt><dd>${esc(fmtDateTime(m.importedAt))}${m.importedByName ? ' bởi ' + esc(m.importedByName) : ''}</dd>
      ${src.name ? `<dt>Nguồn</dt><dd>${esc(src.name)} · ${MB(src.size || 0)}${src.lastModified ? ' · sửa lúc ' + esc(fmtDateTime(src.lastModified)) : ''}</dd>` : ''}
      <dt>Dung lượng</dt><dd>${MB(t.bytes || 0)} · ${(m.chunks || []).length} phần</dd>
    </dl>
    ${viewTable(m.view)}`;
}

async function prepareImport(file) {
  const out = $('#bkPrep');
  if (st.bank.busy) return;
  st.bank.prep = null;
  const step = msg => { out.innerHTML = `<div class="loading"><div class="spinner" aria-hidden="true"></div>${esc(msg)}</div>`; return new Promise(r => setTimeout(r, 30)); };
  try {
    if (st.bank.meta === undefined && !(await loadBankMeta())) throw userErr('Chưa đọc được bản đang có trên hệ thống — thử lại sau.');
    await step('Đang đọc file…');
    const text = await file.text();
    await step('Đang tách dữ liệu câu hỏi…');
    const { datasets, warnings } = extractOldApp(text);
    await step('Đang chia phần và kiểm tra…');
    const chunks = await makeChunks(datasets);
    if (!roundTripOk(datasets, chunks)) throw userErr('Kiểm tra chia / ghép lại không khớp — dừng, không nạp. Báo lại cho người phát triển.');
    const cur = st.bank.meta;
    const old = new Map(((cur && cur.chunks) || []).map(c => [logical(c), c.hash]));
    const upload = chunks.filter(c => old.get(c.id) !== c.hash);
    const ids = new Set(chunks.map(c => c.id));
    const remove = [...old.keys()].filter(id => !ids.has(id));
    const view = programView(datasets);
    const totals = { bytes: chunks.reduce((n, c) => n + c.bytes, 0), chunks: chunks.length };
    view.forEach(p => { totals[p.id] = p.questions; });
    st.bank.prep = {
      file: { name: file.name, size: file.size, lastModified: file.lastModified || null },
      build: String((datasets.META && datasets.META.build) || ''),
      chunks, upload, remove, view, totals, warnings,
    };
    paintPrep();
  } catch (x) {
    console.error(x);
    out.innerHTML = `<div class="note note-err">${esc(x.userMessage || x.message || errMsg(x))}</div>`;
  }
}

function paintPrep() {
  const out = $('#bkPrep'), p = st.bank.prep, cur = st.bank.meta;
  if (!out || !p) return;
  const older = !!(cur && cur.build && p.build && p.build < cur.build);
  const same = !!cur && !p.upload.length && !p.remove.length;
  out.innerHTML = `<div class="sec-title">Kết quả kiểm tra file</div>
    <dl class="kv">
      <dt>File</dt><dd>${esc(p.file.name)} · ${MB(p.file.size)}${p.file.lastModified ? ' · sửa lúc ' + esc(fmtDateTime(p.file.lastModified)) : ''}</dd>
      <dt>Dữ liệu ngày</dt><dd>${p.build ? `<b>${esc(isoToVn(p.build))}</b>` : '<span class="muted">không ghi</span>'}${cur && cur.build ? ` <span class="muted">(bản trên hệ thống: ${esc(isoToVn(cur.build))})</span>` : ''}</dd>
      <dt>Chia phần</dt><dd>${p.chunks.length} phần · ${MB(p.totals.bytes)} · ghép lại khớp 100% ✓</dd>
      <dt>So với hệ thống</dt><dd>${cur ? `<b>${p.upload.length}</b> phần thay đổi / mới · ${p.chunks.length - p.upload.length} giữ nguyên · ${p.remove.length} bỏ đi` : 'Nạp lần đầu — gửi toàn bộ'}</dd>
    </dl>
    ${p.warnings.map(w => `<div class="note note-warn">${esc(w)}</div>`).join('')}
    ${older ? '<div class="note note-warn"><b>File này cũ hơn bản đang có trên hệ thống.</b> Nạp vào sẽ thay bản mới hơn bằng bản cũ — kiểm tra lại đã chọn đúng file chưa.</div>' : ''}
    ${viewTable(p.view, cur && cur.view)}
    ${same ? '<div class="note note-ok">Dữ liệu giống hệt bản đang có trên hệ thống — không cần nạp.</div>' : ''}
    <div class="actions">
      <button type="button" class="btn btn-pri" id="bkGo" ${same ? 'disabled' : ''}>⬆ Nạp lên hệ thống${cur && !same ? ` (${p.upload.length} phần)` : ''}</button>
      <button type="button" class="btn btn-ghost" id="bkCancel">Huỷ</button>
    </div>
    <div id="bkProg" role="status"></div>`;
  $('#bkCancel').onclick = () => { st.bank.prep = null; out.innerHTML = ''; $('#bkFile').value = ''; };
  $('#bkGo').onclick = () => doImport(older);
}

async function doImport(older) {
  const p = st.bank.prep, cur = st.bank.meta;
  if (!p || st.bank.busy) return;
  if (cur && !confirm('Nạp HTML thay toàn bộ kho, kể cả thay đổi đã duyệt trên web. Xác nhận đã kiểm tra các phần bị thay và số câu giảm?')) return;
  if (older && !confirm('File này CŨ HƠN bản đang có trên hệ thống. Vẫn nạp?')) return;
  st.bank.busy = true;
  const guard = e => { e.preventDefault(); e.returnValue = ''; };
  window.addEventListener('beforeunload', guard);
  const go = $('#bkGo'), cancel = $('#bkCancel'), prog = $('#bkProg'), fileInp = $('#bkFile');
  const done = busy(go, 'Đang nạp…');
  cancel.disabled = true; fileInp.disabled = true;
  const meta = { format: 1, version: ((cur && cur.version) || 0) + 1, build: p.build, source: p.file, view: p.view, totals: p.totals };
  try {
    await be.saveBank({ chunks: p.chunks, upload: p.upload, remove: p.remove, meta }, me,
      (n, t) => { prog.innerHTML = pbar(n, t, 'Đang gửi phần'); });
    st.bank.prep = null;
    $('#p-questions').innerHTML='';
    $('#bkPrep').innerHTML = `<div class="note note-ok">✓ Đã nạp phiên bản <b>#${meta.version}</b> (${p.upload.length} phần gửi lên${p.remove.length ? `, ${p.remove.length} phần bỏ đi` : ''}).
      Học viên nhận bản mới ở lần mở app tiếp theo.</div>`;
    fileInp.value = '';
    toast('Đã nạp ngân hàng câu hỏi.', 'ok');
    await loadBankMeta();
  } catch (x) {
    console.error(x);
    prog.innerHTML = `<div class="note note-err">${esc(errMsg(x))}<br>Bản trên hệ thống chưa bị thay — bấm “Nạp lên hệ thống” để thử lại.</div>`;
    done(); cancel.disabled = false;
  }
  fileInp.disabled = false;
  st.bank.busy = false;
  window.removeEventListener('beforeunload', guard);
}
