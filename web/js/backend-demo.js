import {check,versionPlan} from './question-model.js';
/* Backend DEMO — giả lập Firebase bằng localStorage để xem thử toàn bộ luồng khi chưa có project.
   Chỉ bật trên localhost bằng ?demo=1. Không gửi gì ra ngoài.
   Phiên đăng nhập lưu theo TAB (sessionStorage): mở 2 tab để một bên là người đăng ký, một bên là admin.
   Mật khẩu chung của mọi tài khoản mẫu: xem DEMO_PW. */

const KEY = 'cccm_demo_db_v1';
const SESSION = 'cccm_demo_session';
const DEMO_PW = 'demo1234';
const DAY = 86400e3;

function seed() {
  const now = Date.now();
  const acc = {}, prof = {};
  const add = (email, a, p) => {
    const uid = 'demo-' + email.split('@')[0];
    acc[email] = { uid, password: DEMO_PW, verified: true, provider: 'password', ...a };
    if (p) {
      prof[uid] = {
        uid, email, provider: acc[email].provider,
        name: '', company: 'Chứng khoán ABC', department: 'Hội sở',
        role: 'user', status: 'pending', programs: [], expiresAt: null,
        createdAt: now - 20 * DAY, updatedAt: now - 2 * DAY, submittedAt: now - 2 * DAY, ...p,
      };
    }
  };
  add('admin@demo.test', {}, { name: 'Admin Demo', role: 'admin', status: 'active', approvedAt: now - 20 * DAY, lastActiveAt: now - 3600e3 });
  add('qtv@demo.test', {}, { name: 'Quản Trị Viên Demo', role: 'qtv', status: 'active', approvedAt: now - 15 * DAY, org: 'Công ty Chứng khoán ABC — Phòng Đào tạo' });
  add('hocvien@demo.test', {}, { name: 'Nguyễn Văn Học', status: 'active', exams: ['cchn'], programs: ['cchn'], expiresAt: now + 60 * DAY, examDate: '2027-01-16', approvedByName: 'Admin Demo', approvedAt: now - 10 * DAY, lastActiveAt: now - 5 * 3600e3 });
  add('choduyet1@gmail.com', { provider: 'google' }, { name: 'Trần Thị Chờ', company: 'Công ty Chứng khoán XYZ — CN Hà Nội', department: 'Hội sở', exams: ['cchn', 'cccm'], examDate: '2027-02-20', referrer: 'Anh Tuấn (HN)', submittedAt: now - 3 * 3600e3 });
  add('choduyet2@demo.test', {}, { name: 'Lê Văn Đợi', company: 'Công ty ABC', department: 'Hội sở', exams: ['cchnqlq'], referrer: '', submittedAt: now - 26 * 3600e3, rejectReason: 'Chưa ghi rõ chi nhánh', rejectedByName: 'Quản Trị Viên Demo', rejectedAt: now - 30 * 3600e3 });
  add('tuchoi@demo.test', {}, { name: 'Phạm Bị Từ Chối', status: 'rejected', org: 'Không rõ', rejectReason: 'Không xác minh được đơn vị công tác. Vui lòng ghi rõ công ty và chi nhánh.', rejectedByName: 'Admin Demo', rejectedAt: now - DAY });
  add('khoa@demo.test', {}, { name: 'Hoàng Bị Chặn', status: 'locked', lockReason: 'Chia sẻ tài khoản cho người khác.', approvedAt: now - 12 * DAY });
  add('hethan@demo.test', {}, { name: 'Võ Hết Hạn', status: 'active', expiresAt: now - 2 * DAY, approvedAt: now - 90 * DAY });
  add('chuaxacminh@demo.test', { verified: false }, null);
  add('moi@demo.test', {}, null);
  return { accounts: acc, profiles: prof, audit: [] };
}

function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.accounts) return d; } catch (e) { /* hỏng thì nạp lại */ }
  const d = seed();
  localStorage.setItem(KEY, JSON.stringify(d));
  return d;
}

/* tiến độ / activity / qstats / exams giả lập: khoá riêng, để mỗi lần đồng bộ không làm "hồ sơ đổi" ở các tab khác */
const SKEY = 'cccm_demo_stats_v1';
function loadStats() {
  try { const d = JSON.parse(localStorage.getItem(SKEY)); if (d && d.progress) return d; } catch (e) { /* hỏng thì làm lại */ }
  return { progress: {}, activity: {}, qstats: {}, exams: {} };
}
const saveStats = d => localStorage.setItem(SKEY, JSON.stringify(d));

function fail(code, msg) { const e = new Error(msg || code); e.code = code; return e; }
const wait = (ms = 250) => new Promise(r => setTimeout(r, ms));

export function createBackend() {
  let db = load();
  const authCbs = new Set(), profCbs = new Set(), pendCbs = new Set();

  const sessionEmail = () => { try { return sessionStorage.getItem(SESSION); } catch (e) { return null; } };
  const currentAcc = () => { const e = sessionEmail(); return e && db.accounts[e] ? { email: e, ...db.accounts[e] } : null; };
  const userObj = () => { const a = currentAcc(); return a ? { uid: a.uid, email: a.email, emailVerified: !!a.verified, provider: a.provider } : null; };
  const myProfile = () => { const a = currentAcc(); return a ? db.profiles[a.uid] || null : null; };
  const clone = o => (o ? JSON.parse(JSON.stringify(o)) : o);
  const withId = p => (p ? { id: p.uid, ...clone(p) } : null);

  function emitData() {
    profCbs.forEach(f => f());
    pendCbs.forEach(f => f());
  }
  function save() { localStorage.setItem(KEY, JSON.stringify(db)); emitData(); }
  function emitAuth() { const u = userObj(); authCbs.forEach(cb => cb(u)); }
  /* tab khác (vd. admin) sửa dữ liệu -> cập nhật tab này, giống onSnapshot */
  window.addEventListener('storage', e => { if (e.key === KEY) { db = load(); emitData(); } });

  const isStaffP = p => p && (p.role === 'admin' || p.role === 'qtv') && p.status === 'active';
  const isAdminP = p => p && p.role === 'admin' && p.status === 'active';
  function audit(action, target, detail, me) {
    db.audit.push({ action, targetUid: target.uid || target.id, targetEmail: target.email, by: currentAcc().uid, byName: (me && me.name) || '', at: Date.now(), detail: detail || {} });
  }
  function signIn(email) {
    sessionStorage.setItem(SESSION, email);
    emitAuth();
  }

  return {
    mode: 'demo',
    projectId: null,
    analyticsOn: false,
    track() {},
    demoPassword: DEMO_PW,
    demoReset() { localStorage.removeItem(KEY); localStorage.removeItem(SKEY); sessionStorage.removeItem(SESSION); try { indexedDB.deleteDatabase('cccm_demo_bank'); } catch (e) { /* bỏ qua */ } },
    /* giả lập bấm link trong email xác minh */
    async demoVerify() { await wait(); const a = currentAcc(); if (a) { db.accounts[a.email].verified = true; save(); } },

    onAuth(cb) { authCbs.add(cb); setTimeout(() => cb(userObj()), 0); return () => authCbs.delete(cb); },
    redirectError: () => Promise.resolve(null),

    async signInGoogle() {
      const email = (prompt('Chế độ demo — nhập địa chỉ Gmail giả lập để "đăng nhập Google":', 'ban.demo@gmail.com') || '').trim().toLowerCase();
      if (!email) throw fail('auth/popup-closed-by-user');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail('auth/invalid-email');
      await wait();
      if (!db.accounts[email]) { db.accounts[email] = { uid: 'demo-g-' + Date.now(), password: null, verified: true, provider: 'google' }; save(); }
      else if (db.accounts[email].provider !== 'google') { db.accounts[email].provider = 'google'; db.accounts[email].verified = true; save(); }
      signIn(email);
    },
    async signInEmail(email, pw) {
      await wait();
      const a = db.accounts[String(email).toLowerCase()];
      if (!a || !a.password || a.password !== pw) throw fail('auth/invalid-credential');
      signIn(String(email).toLowerCase());
    },
    async signUpEmail(email, pw) {
      await wait();
      email = String(email).toLowerCase();
      if (db.accounts[email]) throw fail('auth/email-already-in-use');
      db.accounts[email] = { uid: 'demo-u-' + Date.now(), password: pw, verified: false, provider: 'password' };
      save();
      signIn(email);
    },
    async sendVerification() { await wait(); },
    async refreshUser() { await wait(150); db = load(); return userObj(); },
    async resetPassword(email) {
      await wait();
      const a = db.accounts[String(email).toLowerCase()];
      if (a) { a.password = DEMO_PW; save(); }
    },
    async signOut() { sessionStorage.removeItem(SESSION); emitAuth(); },

    watchProfile(uid, cb) {
      const f = () => cb(withId(db.profiles[uid]));
      profCbs.add(f); setTimeout(f, 0);
      return () => profCbs.delete(f);
    },
    async submitDeclaration(decl, mode) {
      await wait();
      const a = currentAcc(); const now = Date.now();
      const p = db.profiles[a.uid];
      if (mode === 'create') {
        if (p) throw fail('permission-denied');
        if (!a.verified) throw fail('permission-denied');
        db.profiles[a.uid] = { ...decl, uid: a.uid, email: a.email, provider: a.provider, role: 'user', status: 'pending', createdAt: now, updatedAt: now, submittedAt: now };
      } else if (mode === 'resubmit') {
        if (!p || p.status !== 'rejected') throw fail('permission-denied');
        Object.assign(p, decl, { status: 'pending', updatedAt: now, submittedAt: now });
      } else {
        if (!p) throw fail('permission-denied');
        Object.assign(p, decl, { updatedAt: now });
      }
      save();
    },
    async touchActive() { const p = myProfile(); if (p) { p.lastActiveAt = Date.now(); save(); } },

    watchPending(cb, onErr) {
      const f = () => {
        if (!isStaffP(myProfile())) { onErr && onErr(fail('permission-denied')); return; }
        cb(Object.values(db.profiles).filter(p => p.status === 'pending').map(withId));
      };
      pendCbs.add(f); setTimeout(f, 0);
      return () => pendCbs.delete(f);
    },
    async listUsers() {
      await wait();
      if (!isAdminP(myProfile())) throw fail('permission-denied');
      return Object.values(db.profiles).map(withId);
    },
    async approve(target, opts, me) {
      await wait();
      const mine = myProfile(), p = db.profiles[target.id];
      if (!isStaffP(mine) || p?.status !== 'pending' || p.updatedAt !== target.updatedAt) throw fail('permission-denied');
      if (!isAdminP(mine) && opts && Object.keys(opts).length) throw fail('permission-denied');
      Object.assign(p, { status: 'active', approvedBy: mine.uid, approvedByName: mine.name, approvedAt: Date.now(), updatedAt: Date.now() }, opts || {});
      audit('approve', p, opts, me); save();
    },
    async reject(target, reason, me) {
      await wait();
      const mine = myProfile(), p = db.profiles[target.id];
      if (!isStaffP(mine) || p?.status !== 'pending' || p.updatedAt !== target.updatedAt) throw fail('permission-denied');
      Object.assign(p, { status: 'rejected', rejectReason: reason, rejectedBy: mine.uid, rejectedByName: mine.name, rejectedAt: Date.now(), updatedAt: Date.now() });
      audit('reject', p, { reason }, me); save();
    },
    async updateUser(target, patch, me, action, detail) {
      await wait();
      const mine = myProfile(), p = db.profiles[target.id];
      if (!isAdminP(mine) || !p) throw fail('permission-denied');
      if (p.uid === mine.uid && (('role' in patch && patch.role !== p.role) || ('status' in patch && patch.status !== p.status))) throw fail('permission-denied');
      const q = { ...patch };
      for (const k of ['approvedAt', 'rejectedAt', 'lockedAt']) if (q[k] === 'now') q[k] = Date.now();
      Object.assign(p, q, { updatedAt: Date.now() });
      audit(action || 'update', p, detail, me); save();
    },
    async createAccount(data, me) {
      await wait(400);
      const mine = myProfile();
      if (!isAdminP(mine)) throw fail('permission-denied');
      const email = data.email.toLowerCase();
      if (db.accounts[email]) throw fail('auth/email-already-in-use');
      const uid = 'demo-a-' + Date.now();
      db.accounts[email] = { uid, password: null, verified: false, provider: 'password' };
      const now = Date.now();
      db.profiles[uid] = {
        uid, email, provider: 'password', name: data.name, company: data.company, department: data.department, role: data.role || 'user', status: 'active',
        expiresAt: data.expiresAt || null, programs: data.programs || [],
        createdBy: mine.uid, createdByName: mine.name, approvedBy: mine.uid, approvedByName: mine.name,
        createdAt: now, updatedAt: now, approvedAt: now,
      };
      audit('create', db.profiles[uid], { role: data.role }, me); save();
      return { uid };
    },
    async sendResetTo(email) { await this.resetPassword(email); },
    /* như bản thật: xoá hồ sơ, giữ "tài khoản đăng nhập" (đăng nhập lại sẽ phải khai báo) */
    async deleteUser(target, me) {
      await wait(400);
      const mine = myProfile(), p = db.profiles[target.id];
      if (!isAdminP(mine) || !p || p.uid === mine.uid) throw fail('permission-denied');
      const S = loadStats(), uid = target.id;
      let removed = Object.keys(S.progress[uid] || {}).length;
      delete S.progress[uid];
      for (const col of ['activity', 'exams']) {
        for (const [id, d] of Object.entries(S[col])) if (d.uid === uid) { delete S[col][id]; removed++; }
      }
      saveStats(S);
      audit('delete', p, { name: p.name, role: p.role, status: p.status, removed }, me);
      delete db.profiles[target.id];
      save();
      return { removed };
    },

    /* tiến độ & thống kê — cùng quyền như firestore.rules: chính chủ, tài khoản đang hoạt động */
    async getProgress(uid) {
      await wait(150);
      const p = myProfile();
      if (!p || p.uid !== uid || !isActiveP(p)) throw fail('permission-denied');
      const mine = loadStats().progress[uid] || {};
      return Object.fromEntries(Object.entries(mine).map(([sid, d]) => [sid, clone(d.data)]));
    },
    async commitProgress(uid, sids, build) {
      await wait(150);
      const p = myProfile();
      if (!p || p.uid !== uid || !isActiveP(p)) throw fail('permission-denied');
      const S = loadStats(), now = Date.now();
      const mine = S.progress[uid] = S.progress[uid] || {};
      const server = {};
      sids.forEach(s => { if (mine[s]) server[s] = clone(mine[s].data); });
      const out = build(server);
      for (const [sid, d] of Object.entries(out.docs)) mine[sid] = { v: 1, sid, data: clone(d.data), ...d.summary, updatedAt: now };
      for (const a of out.activity) {
        const id = `${uid}_${a.day}`;
        const r = S.activity[id] = S.activity[id] || { uid, date: `${a.day.slice(0, 4)}-${a.day.slice(4, 6)}-${a.day.slice(6, 8)}`, n: 0, c: 0, s: {} };
        for (const [sid, v] of Object.entries(a.subjects)) {
          const x = r.s[sid] = r.s[sid] || { n: 0, c: 0 };
          x.n += v.n; x.c += v.c; r.n += v.n; r.c += v.c;
        }
        r.updatedAt = now;
      }
      for (const [sid, m] of Object.entries(out.qstats)) {
        const r = S.qstats[sid] = S.qstats[sid] || { q: {} };
        for (const [qid, v] of Object.entries(m)) { const x = r.q[qid] = r.q[qid] || { n: 0, w: 0 }; x.n += v.n; x.w += v.w; }
        r.updatedAt = now;
      }
      for (const e of out.exams) S.exams[e.id] = { ...clone(e), uid, at: now };
      saveStats(S);
      return out;
    },

    /* ngân hàng câu hỏi: lưu trong IndexedDB của trình duyệt (localStorage không đủ chỗ) */
    async getBankMeta() {
      const p = myProfile();
      if (!p || !isActiveP(p)) throw fail('permission-denied');
      return clone((await bankStore().get('meta')) || null);
    },
    async getBankChunk(id) {
      const p = myProfile();
      const c = await bankStore().get('chunk:' + id);
      if (!c) throw fail('not-found', `Thiếu phần "${id}" của ngân hàng câu hỏi — tải lại trang.`);
      const mine = (p && p.programs) || [];
      if (!p || !isActiveP(p) || !(isStaffP(p) || !c.programs.length || !mine.length || c.programs.some(x => mine.includes(x)))) throw fail('permission-denied');
      return c;
    },
    async bankRequests(){
      const p=myProfile();
      if(!isStaffP(p)) throw fail('permission-denied');
      return ((await bankStore().get('requests'))||[]).filter(r=>isAdminP(p)||r.author===p.uid);
    },
    async proposeBank(r) {
      const p=myProfile();
      if(!isStaffP(p)||p.role!=='qtv') throw fail('permission-denied');
      const store=bankStore(),all=(await store.get('requests'))||[];
      all.unshift({...r,id:crypto.randomUUID(),at:Date.now(),author:p.uid,name:p.name,status:'pending'});
      await store.put('requests',all);
    },
    async rejectBank(r,comment){
      if(!isAdminP(myProfile())) throw fail('permission-denied');
      const all=await this.bankRequests(),req=all.find(x=>x.id===r.id);
      check(req?.status==='pending','Đề xuất đã được xử lý.');
      Object.assign(req,{status:'rejected',comment});
      await bankStore().put('requests',all);
    },
    async versions(){
      if(!isAdminP(myProfile())) throw fail('permission-denied');
      return (await bankStore().get('versions'))||[];
    },
    async saveBank(plan,me,onProgress=()=>{}) {
      if(!isAdminP(myProfile())) throw fail('permission-denied');
      const s=bankStore(),cur=await this.getBankMeta(),all=await this.bankRequests();
      check((cur?.version||0)+1===plan.meta.version,'Kho đề đã thay đổi. Hãy tải lại.');
      const {writes,index}=versionPlan(cur,plan);
      if(plan.request) {
        const req=all.find(x=>x.id===plan.request.id);
        check(req?.status==='pending'&&req.author!==me.uid,'Đề xuất đã được xử lý.');
        Object.assign(req,{status:'approved',publishedVersion:index.version});
      }
      for(const c of writes)await s.put('chunk:'+c.id,c);
      if(cur)await s.put('versions',[cur,...await this.versions()]);
      await s.put('meta',{...index,importedAt:Date.now(),importedBy:me.uid,importedByName:me.name});
      if(plan.request)await s.put('requests',all);
      onProgress(writes.length,writes.length);
    },
  };
}

/* Tách riêng để chỉ mở IndexedDB khi cần */
let bankDb = null;
async function loadStore() { return (await import('./bank-cache.js')).makeStore('cccm_demo_bank'); }
function bankStore() {
  const p = bankDb || (bankDb = loadStore());
  const call = name => async (...a) => (await p)[name](...a);
  return { get: call('get'), put: call('put'), del: call('del') };
}
function isActiveP(p) {
  if (p.status !== 'active') return false;
  if (p.role === 'admin' || p.role === 'qtv') return true;
  return !p.expiresAt || p.expiresAt > Date.now();
}
