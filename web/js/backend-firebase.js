import {check,versionPlan} from './question-model.js';
/* Backend thật: Firebase Auth + Firestore (gói Spark, không cần Cloud Functions).
   Giao diện hàm: xem chú thích đầu backend.js. */

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';

/* Mốc thời gian Firestore -> mili-giây, để giao diện chỉ làm việc với số */
function toProfile(snap) {
  if (!snap.exists()) return null;
  const d = snap.data({ serverTimestamps: 'estimate' });
  const out = { id: snap.id };
  for (const [k, v] of Object.entries(d)) out[k] = v && typeof v.toMillis === 'function' ? v.toMillis() : v;
  return out;
}

/* users/{uid}/progress/{môn}: nội dung nằm trong chuỗi JSON `data` (tránh giới hạn kiểu dữ liệu của Firestore, vd mảng lồng mảng) */
function parseProgress(d) {
  try { const o = JSON.parse(d.data || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
}

function randomPassword() {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, b => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%'[b % 61]).join('');
}

// Firebase Auth 10.14.1 dùng gapi.iframes để mở popup. Chỉ chuẩn bị thư viện,
// không mở cửa sổ, yêu cầu quyền hoặc bắt người học chờ lúc bấm đăng nhập.
let warming = false, popupStarted = false;
function prepareGoogle(authDomain) {
  if (warming || popupStarted || navigator.connection?.saveData || !navigator.onLine) return;
  warming = true;
  for (const origin of ['https://accounts.google.com', 'https://' + authDomain]) {
    const hint = document.createElement('link');
    hint.rel = 'preconnect';
    hint.href = origin;
    document.head.append(hint);
  }
  const loadFrames = () => {
    if (popupStarted || !window.gapi?.load || window.gapi.iframes?.Iframe) return;
    const ignore = () => {}; // Khi lỗi, để SDK tự tải lại theo luồng thông thường.
    try {
      window.gapi.load('gapi.iframes', { callback: ignore, onerror: ignore, timeout: 8000, ontimeout: ignore });
    } catch { /* Việc tải trước là tùy chọn. */ }
  };
  if (window.gapi?.load) return loadFrames();
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://apis.google.com/js/api.js';
  script.onload = loadFrames;
  document.head.append(script);
}

export async function createBackend(config) {
  const [appM, A, F] = await Promise.all([
    import(SDK + 'firebase-app.js'),
    import(SDK + 'firebase-auth.js'),
    import(SDK + 'firebase-firestore.js'),
  ]);

  const app = appM.initializeApp(config);
  const auth = A.getAuth(app);
  auth.languageCode = 'vi';                       // email xác minh / đặt mật khẩu bằng tiếng Việt
  const db = F.getFirestore(app);
  const ts = () => F.serverTimestamp();
  const toTs = ms => (ms == null ? null : F.Timestamp.fromMillis(ms));
  const userRef = uid => F.doc(db, 'users', uid);
  /* link "tiếp tục" trong email đưa người dùng quay về app (thư mục của trang hiện tại,
     để vẫn đúng khi web nằm trong thư mục con, ví dụ GitHub Pages: /ten-repo/) */
  const acs = () => ({ url: new URL('.', location.href).href });

  const normUser = u => u && {
    uid: u.uid,
    email: u.email || '',
    emailVerified: !!u.emailVerified,
    displayName: u.displayName || '',
    provider: u.providerData.some(p => p.providerId === 'google.com') ? 'google' : 'password',
  };

  const redirectP = A.getRedirectResult(auth).then(() => null, e => e);

  /* Google Analytics: chỉ bật khi có measurementId và đang chạy trên tên miền thật (không phải localhost),
     để số liệu không lẫn lượt chạy thử. Chỉ ghi tên bước / cách đăng nhập — KHÔNG gửi email, họ tên, SĐT. */
  const h = location.hostname;
  const analyticsOn = !!config.measurementId
    && !(h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.localhost'));
  let gaP = null;
  const ga = () => {
    if (!analyticsOn) return null;
    gaP = gaP || import(SDK + 'firebase-analytics.js')
      .then(async M => ((await M.isSupported()) ? { M, a: M.getAnalytics(app) } : null))   // tự ghi page_view
      .catch(() => null);
    return gaP;
  };

  function auditInto(batch, action, target, detail, me) {
    batch.set(F.doc(F.collection(db, 'auditLog')), {
      action,
      targetUid: target.id || target.uid || '',
      targetEmail: target.email || '',
      by: auth.currentUser.uid,
      byEmail: auth.currentUser.email || '',
      byName: (me && (me.name || me.email)) || '',
      at: ts(),
      detail: detail || {},
    });
  }
  // Chỉ xử lý đúng phiên bản hồ sơ mà người duyệt vừa xem.
  function review(target, patch, action, detail, me) {
    const ref = userRef(target.id);
    return F.runTransaction(db, async tx => {
      const current = toProfile(await tx.get(ref));
      if (current?.status !== 'pending' || current.updatedAt !== target.updatedAt) {
        throw Object.assign(new Error('stale-profile'), { userMessage: 'Hồ sơ đã thay đổi hoặc đã được xử lý. Hãy xem lại danh sách chờ duyệt.' });
      }
      tx.update(ref, patch);
      auditInto(tx, action, target, detail, me);
    });
  }
  /* patch từ giao diện (mili-giây) -> giá trị Firestore */
  function toFs(patch) {
    const o = { ...patch };
    if ('expiresAt' in o) o.expiresAt = toTs(o.expiresAt);
    return o;
  }

  return {
    mode: 'firebase',
    projectId: config.projectId,
    analyticsOn,
    /* ghi sự kiện thống kê; tham số chỉ được là giá trị không định danh (tên bước, cách đăng nhập, vai trò) */
    track(name, params) {
      const p = ga();
      if (p) p.then(x => { if (x) x.M.logEvent(x.a, name, params || {}); });
    },

    /* ---------- đăng nhập ---------- */
    onAuth: cb => A.onAuthStateChanged(auth, u => cb(normUser(u))),
    redirectError: () => redirectP,

    prepareGoogle: () => prepareGoogle(config.authDomain),
    async signInGoogle() {
      popupStarted = true;
      const p = new A.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      try {
        await A.signInWithPopup(auth, p);
      } catch (e) {
        /* điện thoại / trình duyệt chặn cửa sổ bật lên -> chuyển trang */
        if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') {
          await A.signInWithRedirect(auth, p);
          return;
        }
        throw e;
      }
    },
    signInEmail: (email, pw) => A.signInWithEmailAndPassword(auth, email, pw),
    async signUpEmail(email, pw) {
      const cred = await A.createUserWithEmailAndPassword(auth, email, pw);
      await A.sendEmailVerification(cred.user, acs()).catch(() => {});
    },
    sendVerification: () => A.sendEmailVerification(auth.currentUser, acs()),
    async refreshUser() {
      const u = auth.currentUser;
      if (!u) return null;
      await A.reload(u);
      await u.getIdToken(true);                     // để luật bảo mật thấy email_verified mới
      return normUser(auth.currentUser);
    },
    resetPassword: email => A.sendPasswordResetEmail(auth, email, acs()),
    signOut: () => A.signOut(auth),

    /* ---------- hồ sơ của chính mình ---------- */
    watchProfile: (uid, cb, onErr) => F.onSnapshot(userRef(uid), s => cb(toProfile(s)), onErr),

    async submitDeclaration(decl, mode) {
      const u = auth.currentUser;
      const ref = userRef(u.uid);
      if (mode === 'create') {
        await F.setDoc(ref, {
          ...decl,
          uid: u.uid,
          email: u.email,
          provider: normUser(u).provider,
          role: 'user',
          status: 'pending',
          createdAt: ts(), updatedAt: ts(), submittedAt: ts(),
        });
      } else if (mode === 'resubmit') {
        await F.updateDoc(ref, { ...decl, status: 'pending', updatedAt: ts(), submittedAt: ts() });
      } else {
        await F.updateDoc(ref, { ...decl, updatedAt: ts() });
      }
    },
    touchActive: () => F.updateDoc(userRef(auth.currentUser.uid), { lastActiveAt: ts() }),

    /* ---------- admin / QTV ---------- */
    watchPending(cb, onErr) {
      const q = F.query(F.collection(db, 'users'), F.where('status', '==', 'pending'));
      return F.onSnapshot(q, qs => cb(qs.docs.map(toProfile)), onErr);
    },
    async listUsers() {
      const qs = await F.getDocs(F.collection(db, 'users'));
      return qs.docs.map(toProfile);
    },
    async approve(target, opts, me) {
      const patch = {
        status: 'active',
        approvedBy: auth.currentUser.uid,
        approvedByName: (me && (me.name || me.email)) || '',
        approvedAt: ts(),
        updatedAt: ts(),
      };
      const detail = {};
      if (opts && 'expiresAt' in opts) { patch.expiresAt = toTs(opts.expiresAt); detail.expiresAt = opts.expiresAt; }
      if (opts && 'programs' in opts) { patch.programs = opts.programs; detail.programs = opts.programs; }
      return review(target, patch, 'approve', detail, me);
    },
    async reject(target, reason, me) {
      return review(target, {
        status: 'rejected',
        rejectReason: reason,
        rejectedBy: auth.currentUser.uid,
        rejectedByName: (me && (me.name || me.email)) || '',
        rejectedAt: ts(),
        updatedAt: ts(),
      }, 'reject', { reason }, me);
    },
    async updateUser(target, patch, me, action, detail) {
      const b = F.writeBatch(db);
      const p = toFs(patch);
      for (const k of ['approvedAt', 'rejectedAt', 'lockedAt']) if (p[k] === 'now') p[k] = ts();
      b.update(userRef(target.id), { ...p, updatedAt: ts() });
      auditInto(b, action || 'update', target, detail || {}, me);
      await b.commit();
    },
    async createAccount(data, me) {
      /* Gói Spark không có Admin SDK: tạo tài khoản bằng một "app phụ" để phiên admin không bị đổi */
      const sec = appM.initializeApp(config, 'tao-tk-' + Date.now());
      let uid;
      try {
        const secAuth = A.initializeAuth(sec, { persistence: A.inMemoryPersistence });
        const cred = await A.createUserWithEmailAndPassword(secAuth, data.email, randomPassword());
        uid = cred.user.uid;
        await A.signOut(secAuth);
      } finally {
        appM.deleteApp(sec).catch(() => {});
      }
      const b = F.writeBatch(db);
      const myName = (me && (me.name || me.email)) || '';
      b.set(userRef(uid), {
        uid,
        email: data.email,
        provider: 'password',
        name: data.name, company: data.company, department: data.department,
        role: data.role || 'user',
        status: 'active',
        expiresAt: toTs(data.expiresAt),
        programs: data.programs || [],
        createdBy: auth.currentUser.uid, createdByName: myName,
        approvedBy: auth.currentUser.uid, approvedByName: myName,
        createdAt: ts(), updatedAt: ts(), approvedAt: ts(),
      });
      auditInto(b, 'create', { id: uid, email: data.email },
        { role: data.role || 'user', expiresAt: data.expiresAt || null, programs: data.programs || [] }, me);
      await b.commit();
      await A.sendPasswordResetEmail(auth, data.email, acs());
      return { uid };
    },
    sendResetTo: email => A.sendPasswordResetEmail(auth, email, acs()),

    /* Xoá tài khoản khỏi Firestore (chỉ admin, không tự xoá mình).
       Gói Spark không có Admin SDK nên bản ghi trong Firebase Authentication phải xoá tay trên console.
       Xoá dữ liệu con trước, hồ sơ sau cùng: lỗi giữa chừng thì hồ sơ còn nguyên, bấm xoá lại được. */
    async deleteUser(target, me) {
      const uid = target.id;
      if (!uid || uid === auth.currentUser.uid) throw Object.assign(new Error('Không tự xoá chính mình.'), { code: 'permission-denied' });
      const lists = await Promise.all([
        F.getDocs(F.collection(db, 'users', uid, 'progress')),
        F.getDocs(F.query(F.collection(db, 'activity'), F.where('uid', '==', uid))),
        F.getDocs(F.query(F.collection(db, 'exams'), F.where('uid', '==', uid))),
      ]);
      const refs = lists.flatMap(qs => qs.docs.map(d => d.ref));
      for (let i = 0; i < refs.length; i += 450) {          // một batch tối đa 500 thao tác
        const b = F.writeBatch(db);
        refs.slice(i, i + 450).forEach(r => b.delete(r));
        await b.commit();
      }
      const b = F.writeBatch(db);
      b.delete(userRef(uid));
      auditInto(b, 'delete', target, {
        name: target.name || '', role: target.role || '', status: target.status || '',
        provider: target.provider || '', removed: refs.length,
      }, me);
      await b.commit();
      return { removed: refs.length };
    },

    /* ---------- tiến độ & thống kê (DAC-TA mục 6; cách gộp: progress-sync.js) ---------- */
    async getProgress(uid) {
      const qs = await F.getDocs(F.collection(db, 'users', uid, 'progress'));
      const out = {};
      qs.docs.forEach(d => { out[d.id] = parseProgress(d.data()); });
      return out;
    },
    /* 1 transaction: đọc tiến độ các môn cần gửi → build(bản trên máy chủ) gộp → ghi tiến độ + activity + qstats + exams.
       build phải là hàm thuần (Firestore có thể chạy lại khi bản trên máy chủ vừa đổi). */
    commitProgress(uid, sids, build) {
      const pref = sid => F.doc(db, 'users', uid, 'progress', sid);
      return F.runTransaction(db, async tx => {
        const snaps = await Promise.all(sids.map(s => tx.get(pref(s))));
        const server = {};
        snaps.forEach((s, i) => { if (s.exists()) server[sids[i]] = parseProgress(s.data()); });
        const out = build(server);
        for (const [sid, d] of Object.entries(out.docs)) {
          tx.set(pref(sid), { v: 1, sid, data: JSON.stringify(d.data), ...d.summary, updatedAt: ts() });
        }
        for (const a of out.activity) {
          let n = 0, c = 0;
          const s = {};
          for (const [sid, v] of Object.entries(a.subjects)) { s[sid] = { n: F.increment(v.n), c: F.increment(v.c) }; n += v.n; c += v.c; }
          tx.set(F.doc(db, 'activity', `${uid}_${a.day}`), {
            uid, date: `${a.day.slice(0, 4)}-${a.day.slice(4, 6)}-${a.day.slice(6, 8)}`,
            n: F.increment(n), c: F.increment(c), s, updatedAt: ts(),
          }, { merge: true });
        }
        for (const [sid, m] of Object.entries(out.qstats)) {
          const q = {};
          for (const [qid, v] of Object.entries(m)) q[qid] = { n: F.increment(v.n), w: F.increment(v.w) };
          tx.set(F.doc(db, 'qstats', sid), { q, updatedAt: ts() }, { merge: true });
        }
        for (const e of out.exams) tx.set(F.doc(db, 'exams', e.id), { ...e, uid, at: ts() });
        return out;
      });
    },

    /* ---------- ngân hàng câu hỏi (DAC-TA mục 4–5, định dạng: bank-format.js) ---------- */
    async getBankMeta() {
      const s = await F.getDoc(F.doc(db, 'bankMeta', 'index'));
      return toProfile(s);
    },
    async getBankChunk(id) {
      const s = await F.getDoc(F.doc(db, 'bank', id));
      if (!s.exists()) throw Object.assign(new Error(`Thiếu phần "${id}" của ngân hàng câu hỏi — tải lại trang.`), { code: 'not-found' });
      return s.data();
    },
    async bankRequests() {
      const c=F.collection(db,'bankRequests'),uid=auth.currentUser.uid;
      const me=await F.getDoc(userRef(uid));
      const result=await F.getDocs(me.data().role==='admin'?c:F.query(c,F.where('author','==',uid)));
      return result.docs.map(toProfile).sort((a,b)=>b.at-a.at);
    },
    async proposeBank(r,me) {
      await F.addDoc(F.collection(db,'bankRequests'),{...r,author:auth.currentUser.uid,name:me.name,at:ts(),status:'pending'});
    },
    async rejectBank(r,comment,me) {
      const ref=F.doc(db,'bankRequests',r.id);
      await F.runTransaction(db,async tx=>{
        const d=(await tx.get(ref)).data();
        check(d?.status==='pending','Đề xuất đã được xử lý.');
        tx.update(ref,{status:'rejected',reviewer:auth.currentUser.uid,reviewedAt:ts(),comment});
        auditInto(tx,'reject-bank',{id:r.id},{action:d.action,subject:d.subject},me);
      });
    },
    async versions() {
      const list=await F.getDocs(F.collection(db,'bankVersions'));
      return list.docs.map(toProfile).sort((a,b)=>b.version-a.version);
    },
    async saveBank(plan,me,onProgress=()=>{}) {
      const uid=auth.currentUser.uid, byName=me.name||me.email||'';
      const indexRef=F.doc(db,'bankMeta','index');
      const cur=(await F.getDoc(indexRef)).data();
      const {meta,request}=plan;
      check((cur?.version||0)+1===meta.version,'Kho đề đã thay đổi. Hãy tải lại trước khi duyệt.');
      const {index,writes}=versionPlan(cur,plan);
      check(writes.length<450 && writes.reduce((s,c)=>s+c.bytes,0)<8000000,'Bản thay đổi quá lớn. Hãy chia thành nhiều lần nhập.');
      const req=request && F.doc(db,'bankRequests',request.id);
      const summary={version:meta.version,source:meta.source,totals:meta.totals,build:meta.build,changed:writes.length,removed:plan.remove.length,requestId:index.requestId};
      onProgress(0,writes.length);
      await F.runTransaction(db,async tx=>{
        const current=(await tx.get(indexRef)).data();
        check((current?.version||0)+1===meta.version,'Có phiên bản mới. Hãy tải lại kho đề.');
        if(req) {
          const actual=(await tx.get(req)).data();
          check(actual?.status==='pending' && actual.author!==uid &&
            ['author','subject','action','qid','before','after','reason'].every(k=>request[k]===actual[k]),'Đề xuất đã thay đổi hoặc đã được xử lý.');
          tx.update(req,{status:'approved',reviewer:uid,reviewedAt:ts(),publishedVersion:meta.version});
        }
        if(current) tx.set(F.doc(db,'bankVersions',String(current.version)),current);
        for(const c of writes) tx.set(F.doc(db,'bank',c.id),{...c,updatedAt:ts(),updatedBy:uid});
        tx.set(indexRef,{...index,importedAt:ts(),importedBy:uid,importedByName:byName});
        tx.set(F.doc(F.collection(db,'bankHistory')),{type:plan.type||'import',by:uid,byName,at:ts(),...summary});
        auditInto(tx,req?'approve-bank':(plan.type||'import-bank'),{id:index.requestId},summary,me);
      });
      onProgress(writes.length,writes.length);
    },
  };
}
