/* Phần luyện đề / thi thử / lý thuyết — mã của app ôn tập bản cũ (OnTapCCCM-BanDayDu\index.html, build 2026-11-18),
   chuyển sang bản online ngày 07/12/2026. Script thường (không phải module): các nút trong HTML gọi hàm toàn cục qua onclick.
   Được js/practice.js nạp sau khi cổng đăng nhập tải xong ngân hàng câu hỏi; chỉ chạy 1 lần mỗi lần mở trang.

   Khác bản cũ:
   - Dữ liệu (SUBJECTS, META, DATA, CCHN_DATA, CCHNQLQ_DATA) lấy từ Firestore qua window.__CCCM_PRACTICE.bank (bản sao,
     vì mã bên dưới thêm môn CCHN vào SUBJECTS / DATA lúc chạy), không còn nhúng trong file.
   - Bỏ cổng đăng nhập cũ (ACCOUNTS, mật khẩu băm): tài khoản lấy từ window.__CCCM_AUTH do js/auth-gate.js đặt.
   - Tiến độ trong localStorage tách theo tài khoản: cccm.<uid>.<khoá> (máy dùng chung không lẫn tiến độ của nhau).
     Bỏ gopVeThietBi() và chuyển khoá v1 vì bản online là địa chỉ web mới, không có dữ liệu kiểu cũ.
   - Đồng bộ theo tài khoản (js/progress-sync.js): LS.set / LS.del báo __PR.onChange; hiện đáp án báo __PR.onAnswer;
     nộp bài báo __PR.onExam; __PR.refresh(khoá) nạp lại P sau khi gộp dữ liệu từ máy chủ.
   - Chỉ hiện các kỳ thi tài khoản được mở.
   - Thẻ môn: đã luyện mà chưa thi thử thì hiện "N câu đã luyện" (bản cũ hiện "Chưa bắt đầu").
   - Bỏ phần đầu trang cũ (tiêu đề, nút sáng/tối, nút đăng xuất): bản online đã có thanh đầu trang riêng. */
const __PR = window.__CCCM_PRACTICE || {};
const __B = __PR.bank || {};
const __UID = __PR.uid || 'anon';
const SUBJECTS = Array.isArray(__B.SUBJECTS) ? __B.SUBJECTS : [];
const DATA = (__B.DATA && typeof __B.DATA === 'object') ? __B.DATA : {};
const META = (__B.META && typeof __B.META === 'object') ? __B.META : { build: '' };
var CCHN_DATA = __B.CCHN_DATA || {};
var CCHNQLQ_DATA = __B.CCHNQLQ_DATA || {};

/* ============ cấu hình nơi nhận góp ý ============
   Dán link Web App (.../exec) của Google Apps Script vào FEEDBACK_URL.
   Xem hướng dẫn tạo trong _BaoMat\HUONG-DAN-GOPY.txt
   Để trống => app vẫn nhận góp ý nhưng chỉ lưu trên máy, người dùng xuất file/chép tay gửi admin. */
const FEEDBACK_URL="https://script.google.com/macros/s/AKfycbyqBpz3-UhaQG-jgPoO98KTYcqHUF0M1XQVuV4_q0gLSXfmiGi9CCy3-dIRTYhhwqxn/exec";
const FEEDBACK_MAX=4000;

/* ============ storage (per-subject) ============ */
const PROG_KEYS=['history','stats','overrides','bookmarks','resume','session'];
/* Bản online: khoá lưu THEO TÀI KHOẢN: cccm.<uid>.<khoá> (bản cũ: cccm_<khoá> theo thiết bị).
   Máy dùng chung thì mỗi tài khoản một bộ tiến độ. js/progress-sync.js đồng bộ các khoá này lên máy chủ
   (__PR.onChange báo có thay đổi). Tiến độ bản cũ chuyển sang bằng "Xuất tiến độ" ở bản cũ rồi
   "Nhập tiến độ" ở đây (mục Dữ liệu & góp ý). */
const nsKey=k=>'cccm.'+__UID+'.'+k;
const __changed=k=>{if(typeof __PR.onChange==='function')__PR.onChange(k);};
const LS={
  get:(k,d)=>{try{return JSON.parse(localStorage.getItem(nsKey(k)))??d}catch(e){return d}},
  set:(k,v)=>{localStorage.setItem(nsKey(k),JSON.stringify(v));__changed(k);},
  del:k=>{localStorage.removeItem(nsKey(k));__changed(k);}
};
/* lớp đồng bộ vừa ghi tiến độ gộp từ máy khác vào localStorage (keys: '<môn>_<loại>') → nạp lại vào bộ nhớ,
   để lần ghi sau của app không đè mất phần của máy khác */
__PR.refresh=function(keys){
  if(cur&&P){
    let hit=false;
    keys.forEach(k=>{const i=k.lastIndexOf('_');if(i<0)return;const sid=k.slice(0,i),part=k.slice(i+1);
      if(sid===cur.id&&PROG_KEYS.includes(part)){P[part]=loadProg(sid)[part];hit=true;}});
    if(hit&&$('#tiendo').classList.contains('show'))renderProgress();
  }else if($('#home').style.display!=='none'||$('#programs').style.display!=='none')renderHome();
};
function saveProg(part){LS.set(cur.id+'_'+part,P[part]);}

/* ============ tài khoản & phân quyền ============
   Bản KHÔNG đăng nhập: toàn quyền (admin) — giữ nguyên hành vi cũ.
   Bản online: js/auth-gate.js đặt window.__CCCM_AUTH={u,n,r,…} (r:'admin' cho admin & QTV);
   chỉ tài khoản r==='admin' mới được sửa đáp án (lưu trên máy, như bản cũ), còn lại chỉ được gửi góp ý.
   Mặc định là 'user' (bản cũ không đăng nhập mặc định là admin). */
const AUTH={user:'',name:'',role:'user'};
function applyAuth(){
  const a=window.__CCCM_AUTH;if(!a)return;
  AUTH.user=a.u||'';AUTH.name=a.n||a.u||'';AUTH.role=(a.r==='admin')?'admin':'user';
}
const isAdmin=()=>AUTH.role==='admin';

/* ============ state ============ */
let cur=null,DB=[],CHAPTERS=[],P=null;
/* override có thể là chuỗi (bản cũ: chỉ đáp án) hoặc object {a, note} (đáp án + chú thích đã sửa) */
const ansOf=q=>{const ov=P.overrides[q.id];return ov?(typeof ov==='string'?ov:ov.a):q.answer;};
const noteOf=q=>{const ov=P.overrides[q.id];return (ov&&typeof ov==='object'&&ov.note)?ov.note:(q.answerNote||'');};
const noteEdited=q=>{const ov=P.overrides[q.id];return !!(ov&&typeof ov==='object'&&ov.note);};

/* ============ helpers ============ */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>((s==null||s===false)?'':String(s)).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),1900);}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function confBadge(c){if(c==='high')return '<span class="badge b-green">Tin cậy cao</span>';
  if(c==='medium')return '<span class="badge b-amber">Trung bình</span>';
  if(c==='low')return '<span class="badge b-red">Cần kiểm tra</span>';return '';}
function vBadge(q){return q.verified?'<span class="badge b-green">Đáp án gốc</span>':'';}
/* câu được user sửa đáp án thủ công (overrides) -> coi như tin cậy cao, đáp án gốc */
const hasOv=q=>!!(P&&P.overrides&&P.overrides[q.id]);
const confOf=q=>hasOv(q)?'high':q.confidence;
function qBadges(q){return hasOv(q)?confBadge('high')+' <span class="badge b-green">Đáp án gốc</span>':[confBadge(q.confidence),vBadge(q)].filter(Boolean).join(' ');}
function pdfHref(sub,pdf){const path=pdf.includes('/')?pdf:sub.folder+'/'+pdf;return encodeURI('./'+path);}

/* ============ ghi nhớ phiên làm bài ============
   Lưu theo môn: tab đang mở, chương đang đọc, trạng thái tab Luyện đề
   (bộ lọc, số câu đã tải, đáp án đã chọn, câu đã hiện đáp án, câu làm gần nhất)
   và bài thi đang làm dở. Nhờ vậy thoát ra vào lại không mất dấu vết. */
function blankSession(){return {tab:'hoc',chapter:null,exam:null,
  luyen:{shown:0,filters:null,picked:{},revealed:[],last:null,ts:0}};}
function sess(){
  if(!P)return blankSession();
  if(!P.session||typeof P.session!=='object')P.session=blankSession();
  const s=P.session;
  if(!s.luyen||typeof s.luyen!=='object')s.luyen=blankSession().luyen;
  if(!s.luyen.picked||typeof s.luyen.picked!=='object')s.luyen.picked={};
  if(!Array.isArray(s.luyen.revealed))s.luyen.revealed=[];
  return s;
}
let _sessTimer=null;
function saveSession(now){
  if(!cur||!P)return;
  clearTimeout(_sessTimer);
  if(now){saveProg('session');return;}
  _sessTimer=setTimeout(()=>{if(cur&&P)saveProg('session');},250);
}

/* ============ HOME ============ */
function subjProgSummary(sid){
  const h=LS.get(sid+'_history',[]),st=LS.get(sid+'_stats',{});
  const best=h.reduce((m,x)=>Math.max(m,x.pct),0);
  return {attempts:h.length,best,practiced:Object.keys(st).length};
}

/* ============ subject open/close ============ */
$$('#tabs button').forEach(b=>b.onclick=()=>{switchTab(b.dataset.tab);window.scrollTo({top:0,behavior:'smooth'});});

/* ============ stripe ============ */
function renderStripe(){
  const topics=[...new Set(DB.map(q=>q.topic))];
  const verified=DB.filter(q=>q.verified).length;
  $('#stripe').innerHTML=`<span>📚 <b>${DB.length}</b> câu hỏi</span>
    <span>🗂️ <b>${topics.length}</b> chủ đề</span>
    <span>📖 <b>${CHAPTERS.length}</b> chương lý thuyết</span>
    ${verified?`<span>✅ <b>${verified}</b> câu có đáp án gốc</span>`:''}`;
}

/* ============ HOC: chapters ============ */
function renderChapters(){
  const wrap=$('#chapList');
  $('#hocTitle').textContent=`Học tập khái niệm — ${CHAPTERS.length} chương`;
  if(!CHAPTERS.length){wrap.innerHTML='<div class="empty">Chưa có nội dung lý thuyết cho môn này.</div>';return;}
  wrap.innerHTML='<div class="grid">'+CHAPTERS.map(c=>`
    <div class="chap" role="button" tabindex="0" data-activate onclick="openChapter(${c.chapter})">
      <div class="num">CHƯƠNG ${c.chapter}</div>
      <h3>${esc(c.title)}</h3>
      <div class="meta">${c.sections.length} mục • ${(c.keyTerms||[]).length} thuật ngữ</div>
    </div>`).join('')+'</div>';
}
function closeChapter(){if(cur&&P){sess().chapter=null;saveSession();}renderChapters();syncRoute(false);}
function openChapter(n,restoring){
  const c=CHAPTERS.find(x=>x.chapter===n);if(!c)return;
  if(cur&&P){sess().chapter=n;saveSession();}
  const wrap=$('#chapList');
  wrap.innerHTML=`<button class="backbtn" onclick="goUp(closeChapter,2)">← Quay lại danh sách chương</button>
  <div class="card chap-detail">
    <div class="num" style="color:var(--brand);font-weight:800;font-size:12px">CHƯƠNG ${c.chapter}</div>
    <h2>${esc(c.title)}</h2>
    <p style="color:var(--muted);font-size:14.5px">${esc(c.intro)}</p>
    ${(c.note&&!/\bAI\b/.test(c.note))?`<div class="note-banner">⚠️ ${esc(c.note)}</div>`:''}
    ${false?`<a class="pdfbtn" href="${pdfHref(cur,c.pdf)}" target="_blank">📄 Mở tài liệu gốc</a>
    <div style="font-size:12px;color:var(--muted);margin-top:6px">Link mở file trên máy — chỉ hoạt động khi app nằm cạnh các folder tài liệu.</div>`:''}
    ${c.sections.map(s=>`<div class="sec-block"><h4>${esc(s.heading)}</h4><ul>${s.points.map(p=>`<li>${esc(p)}</li>`).join('')}</ul></div>`).join('')}
    ${(c.keyTerms||[]).length?`<div class="sec-block"><h4>🔑 Thuật ngữ then chốt</h4>
      <div class="terms">${c.keyTerms.map(t=>`<div class="term"><b>${esc(t.term)}:</b> ${esc(t.def)}</div>`).join('')}</div>
    </div>`:''}
  </div>`;
  if(!restoring){window.scrollTo({top:0,behavior:'smooth'});syncRoute(true);}
}

/* ============ LUYEN ============ */
let luyenShown=0, _jumpedOnce=false; const PAGE=15;
let weakFocus=null;   /* danh sách id "câu hay sai" đang luyện lại; null = không giới hạn */
function initLuyenFilters(){
  const topics=[...new Set(DB.map(q=>q.topic))].sort();
  $('#fTopic').innerHTML='<option value="">Tất cả chủ đề</option>'+topics.map(t=>`<option>${esc(t)} (${DB.filter(q=>q.topic===t).length})</option>`).join('');
  $('#fConf').value='';$('#fSearch').value='';$('#fBookmark').checked=false;
  weakFocus=null;luyenShown=0;
}
['#fTopic','#fConf','#fSearch','#fBookmark'].forEach(s=>{
  document.addEventListener('DOMContentLoaded',()=>{});
});
/* trạng thái bộ lọc hiện tại + khôi phục lại từ phiên trước */
function luyenFilterState(){
  return {topic:$('#fTopic').value,conf:$('#fConf').value,search:$('#fSearch').value,bm:$('#fBookmark').checked};
}
function applyLuyenFilters(f){
  if(!f)return;
  let tv='';const want=(f.topic||'').replace(/ \(\d+\)$/,'');
  if(want)[...$('#fTopic').options].forEach(o=>{if(o.value.replace(/ \(\d+\)$/,'')===want)tv=o.value;});
  $('#fTopic').value=tv;$('#fConf').value=f.conf||'';$('#fSearch').value=f.search||'';$('#fBookmark').checked=!!f.bm;
}
function bindLuyenEvents(){
  ['#fTopic','#fConf','#fSearch','#fBookmark'].forEach(s=>$(s).addEventListener('input',()=>{
    weakFocus=null;            /* đụng vào bộ lọc là thoát chế độ luyện lại */
    luyenShown=0;
    if(cur&&P){const l=sess().luyen;l.filters=luyenFilterState();l.shown=0;l.oneId=null;saveSession();}
    renderLuyen();
  }));
  /* chế độ Từng câu: phím ←/→ (máy tính) và vuốt ngang (điện thoại) để chuyển câu */
  document.addEventListener('keydown',e=>{
    if(!_oneMode||!cur||!$('#luyen').classList.contains('show')||$('#modalHost').innerHTML)return;
    const t=e.target;if(t&&(/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)||t.isContentEditable))return;
    if(e.key==='ArrowRight'){e.preventDefault();oneStep(1);}else if(e.key==='ArrowLeft'){e.preventDefault();oneStep(-1);}
  });
  (function(){let x0=null,y0=0,t0=0;const ql=$('#qList');
    ql.addEventListener('touchstart',e=>{if(!_oneMode||e.touches.length!==1){x0=null;return;}
      x0=e.touches[0].clientX;y0=e.touches[0].clientY;t0=Date.now();},{passive:true});
    ql.addEventListener('touchend',e=>{if(x0==null||!_oneMode)return;
      const p=e.changedTouches[0],dx=p.clientX-x0,dy=p.clientY-y0;x0=null;
      if(Math.abs(dx)>70&&Math.abs(dy)<50&&Date.now()-t0<700)oneStep(dx<0?1:-1);},{passive:true});
  })();
  $('#fltToggle').onclick=()=>{   /* điện thoại: mở/gập bộ lọc */
    const open=!$('#luyenFlt').classList.contains('open');
    $('#luyenFlt').classList.toggle('open',open);$('#luyen').classList.toggle('flt-open',open);
    $('#fltToggle').setAttribute('aria-expanded',open?'true':'false');
  };
  $('#moreBtn').onclick=()=>moreLuyen();
  $('#revealAll').onclick=()=>{$$('#qList .q').forEach(el=>revealAnswer(el,true));};
  $('#hideAll').onclick=()=>{
    $$('#qList .explain').forEach(e=>e.remove());$$('#qList .opt').forEach(o=>o.classList.remove('correct','wrong'));
    if(cur&&P){const l=sess().luyen,ids=$$('#qList .q').map(el=>+el.dataset.id);
      l.revealed=l.revealed.filter(id=>!ids.includes(id));saveSession(true);}
  };
}
function bindLuyenOpts(){
  $$('#qList .opt').forEach(o=>o.onclick=()=>{const q=o.closest('.q');revealAnswer(q,false,o.dataset.k);});
}
/* ============ Luyện đề: chế độ "Từng câu" ============
   Dùng lại danh sách đã render (phân trang 15 câu/lần), chỉ hiện 1 thẻ .q.on + thanh Trước/Sau ở đáy.
   Câu đang xem lưu ở sess().luyen.oneId -> thoát/vào lại vẫn đúng câu.
   Mặc định: điện thoại = Từng câu, màn rộng = Danh sách; người dùng chọn lại thì nhớ (luyenView). */
let _oneMode=false,oneIdx=0;
function oneDefault(){const v=LS.get('luyenView',null);return v?v==='one':window.matchMedia('(max-width:640px)').matches;}
function oneSetMode(on,fromApp){
  _oneMode=!!on;
  $('#luyen').classList.toggle('one',_oneMode);
  $$('#luyen .seg button').forEach(b=>b.setAttribute('aria-pressed',((b.dataset.view==='one')===_oneMode)?'true':'false'));
  oneSyncBody();
  if(fromApp||!cur)return;
  LS.set('luyenView',_oneMode?'one':'list');
  if(_oneMode){oneGo(oneTargetIdx());}
  else{$$('#qList .q.on').forEach(e=>e.classList.remove('on'));
    const el=$$('#qList > .q')[oneIdx];if(el)scrollToQ(el,true);}   /* về Danh sách: đứng đúng câu đang xem */
}
function oneSyncBody(){document.body.classList.toggle('one-on',!!(cur&&_oneMode&&$('#luyen').classList.contains('show')));}
function oneTargetIdx(){   /* câu đang xem lần trước -> (chưa từng xem) câu làm gần nhất -> câu đầu */
  const l=sess().luyen,list=filteredQuestions();
  const ids=l.oneId!==undefined?[l.oneId]:[l.last];
  for(const id of ids){if(id==null)continue;const i=list.findIndex(q=>q.id===id);if(i>=0)return i;}
  return 0;
}
function scrollToQ(el,force){   /* đưa đầu thẻ câu hỏi xuống ngay dưới thanh tab đang dính */
  const t=$('#tabs'),off=(t?t.offsetHeight:0)+12,top=el.getBoundingClientRect().top;
  if(!force&&top>=off-2&&top<window.innerHeight*0.5)return;   /* đầu thẻ đang trong tầm nhìn thì thôi */
  window.scrollTo({top:Math.max(0,top+window.scrollY-off),behavior:'auto'});
}
function oneGo(i,noScroll){
  if(!cur)return;
  const n=filteredQuestions().length;
  if(!n){$('#oneN').textContent='0/0';$('#onePrev').disabled=$('#oneNext').disabled=true;return;}
  i=Math.max(0,Math.min(n-1,i));
  while(luyenShown<=i&&luyenShown<n)moreLuyen();   /* nạp thêm trang cho tới khi có câu thứ i */
  const cards=$$('#qList > .q'),el=cards[i];if(!el)return;
  cards.forEach(c=>c.classList.toggle('on',c===el));
  oneIdx=i;
  $('#oneN').textContent='Câu '+(i+1)+'/'+n;
  $('#onePrev').disabled=i===0;$('#oneNext').disabled=i>=n-1;
  if(P){sess().luyen.oneId=+el.dataset.id;saveSession();}
  if(!noScroll)scrollToQ(el);
}
function oneStep(d){oneGo(oneIdx+d);}
/* ============ học tiếp (đánh dấu tiến độ gần nhất) ============ */
function timeAgo(ts){
  if(!ts)return'';
  const m=Math.floor((Date.now()-ts)/60000);
  if(m<1)return'vừa xong';
  if(m<60)return m+' phút trước';
  const h=Math.floor(m/60);
  if(h<24)return h+' giờ trước';
  return Math.floor(h/24)+' ngày trước';
}
function renderResumeBanner(){
  const el=$('#resumeBanner');if(!el)return;
  const rs=P&&P.resume;
  if(!rs){el.innerHTML='';return;}
  const q=DB.find(x=>x.id===rs.qid);
  el.innerHTML=q?`<div class="resume-banner">
    <div>⏱ Lần trước bạn dừng ở <b>câu #${rs.qid}</b>${rs.topic?` · chủ đề “${esc(rs.topic)}”`:''} · ${timeAgo(rs.ts)}</div>
    <div class="rb-actions">
      <button class="btn btn-pri" onclick="resumeJump()">▶ Tiếp tục</button>
      <button class="btn btn-sec" onclick="clearResume()">✕ Xóa dấu</button>
    </div>
  </div>`:'';
}
function clearResume(){P.resume=null;LS.del(cur.id+'_resume');renderResumeBanner();renderHome();toast('Đã xóa dấu học tiếp.');}
/* ===== luyện lại các câu hay sai (mục "Câu hay sai nhất" ở tab Tiến độ) ===== */
function weakEntries(){            /* top 10 câu sai nhiều nhất - dùng chung cho bảng và nút */
  if(!P)return[];
  return Object.entries(P.stats).filter(([id,s])=>s.wrong>0).sort((a,b)=>b[1].wrong-a[1].wrong).slice(0,10);
}
function renderWeakFocusBar(){
  const el=$('#weakFocusBar');if(!el)return;
  el.innerHTML=(weakFocus&&weakFocus.length)?`<div class="focus-banner">
    <div>🔄 Đang luyện lại <b>${weakFocus.length} câu hay sai</b> · đáp án đã được ẩn để bạn làm lại từ đầu</div>
    <button class="btn btn-sec" onclick="clearWeakFocus()">✕ Thoát chế độ luyện lại</button>
  </div>`:'';
}
function startWeakReview(){
  if(!cur||!P)return;
  const ids=weakEntries().map(([id])=>+id).filter(id=>DB.some(q=>q.id===id));
  if(!ids.length){toast('Chưa có câu sai nào để luyện lại.');return;}
  weakFocus=ids;luyenShown=0;
  const l=sess().luyen;             /* ẩn đáp án đã hiện để làm lại; thống kê vẫn cộng dồn */
  l.revealed=l.revealed.filter(id=>!ids.includes(id));
  ids.forEach(id=>{delete l.picked[id];});
  l.shown=0;l.oneId=null;saveSession(true);
  $('#fTopic').value='';$('#fConf').value='';$('#fSearch').value='';$('#fBookmark').checked=false;
  switchTab('luyen');renderLuyen();
  window.scrollTo({top:0,behavior:'smooth'});
  toast('Đang luyện lại '+ids.length+' câu hay sai.');
}
function clearWeakFocus(){weakFocus=null;luyenShown=0;if(P)sess().luyen.oneId=null;renderLuyen();window.scrollTo({top:0,behavior:'smooth'});}
function resumeJump(){
  const rs=P&&P.resume;if(!rs)return;
  weakFocus=null;
  // khôi phục bộ lọc phiên trước (chủ đề đã lưu ở dạng bỏ hậu tố "(N)")
  let topicVal='';
  if(rs.topic){[...$('#fTopic').options].forEach(o=>{if(o.value.replace(/ \(\d+\)$/,'')===rs.topic)topicVal=o.value;});}
  $('#fTopic').value=topicVal;
  $('#fConf').value=rs.conf||'';
  $('#fSearch').value=rs.search||'';
  $('#fBookmark').checked=!!rs.bm;
  let list=filteredQuestions(),idx=list.findIndex(q=>q.id===rs.qid);
  if(idx<0){ // không khớp bộ lọc cũ -> bỏ lọc thử lại
    $('#fTopic').value='';$('#fConf').value='';$('#fSearch').value='';$('#fBookmark').checked=false;
    list=filteredQuestions();idx=list.findIndex(q=>q.id===rs.qid);
  }
  if(idx<0){toast('Câu đã đánh dấu không còn trong ngân hàng đề.');clearResume();luyenShown=0;renderLuyen();return;}
  luyenShown=Math.max(PAGE,Math.ceil((idx+1)/PAGE)*PAGE);
  renderLuyen();
  if(_oneMode){   /* Từng câu: mở đúng câu đã dừng */
    oneGo(idx);const el=$$('#qList > .q')[oneIdx];
    if(el){scrollToQ(el,true);el.classList.add('resume-hl');setTimeout(()=>el.classList.remove('resume-hl'),2600);}
    return;
  }
  const qEl=document.querySelector('#qList .q[data-id="'+rs.qid+'"]');
  if(qEl){
    qEl.scrollIntoView({behavior:'smooth',block:'center'});
    // dự phòng: nếu trình duyệt không cuộn mượt (reduced-motion...) thì nhảy thẳng
    setTimeout(()=>{
      const r=qEl.getBoundingClientRect();
      if(r.top<0||r.bottom>window.innerHeight)qEl.scrollIntoView({block:'center'});
    },700);
    qEl.classList.add('resume-hl');
    setTimeout(()=>qEl.classList.remove('resume-hl'),2600);
  }
}
function resumeStudy(sid){openSubject(sid);switchTab('luyen');setTimeout(resumeJump,60);}
/* cuộn thẳng tới câu vừa làm gần nhất của phiên trước */
function jumpToLast(highlight){
  if(!cur||!P)return;
  if(!$('#luyen').classList.contains('show'))return;
  if(_oneMode){   /* Từng câu: giữ câu đang xem (lần đầu trong phiên thì nháy sáng cho dễ thấy) */
    oneGo(oneTargetIdx(),true);const el=$$('#qList > .q')[oneIdx];
    if(el&&highlight&&sess().luyen.oneId!=null){el.classList.add('resume-hl');setTimeout(()=>el.classList.remove('resume-hl'),2600);}
    return;
  }
  if(weakFocus)return;
  const l=sess().luyen,id=l.last;if(!id)return;
  const list=filteredQuestions(),idx=list.findIndex(q=>q.id===id);
  if(idx<0)return;
  if(idx+1>luyenShown){ // tải đủ số trang để câu đó có mặt
    luyenShown=Math.min(list.length,Math.ceil((idx+1)/PAGE)*PAGE);
    l.shown=luyenShown;saveSession();renderLuyen();
  }
  const el=document.querySelector('#qList .q[data-id="'+id+'"]');if(!el)return;
  el.scrollIntoView({behavior:highlight?'smooth':'auto',block:'center'});
  if(highlight){
    setTimeout(()=>{const r=el.getBoundingClientRect();
      if(r.top<0||r.bottom>window.innerHeight)el.scrollIntoView({block:'center'});},700);
    el.classList.add('resume-hl');setTimeout(()=>el.classList.remove('resume-hl'),2600);
  }
}
/* vẽ lại đáp án đã chọn / đã hiện của phiên trước lên các thẻ vừa render */
function restoreLuyenState(){
  if(!cur||!P)return;
  const l=sess().luyen;if(!l.revealed.length)return;
  $$('#qList .q').forEach(el=>{const id=+el.dataset.id;
    if(l.revealed.includes(id))paintAnswer(el,l.picked[id]);});
}
/* append next page WITHOUT re-rendering existing cards, so answers already revealed stay intact */
function moreLuyen(){
  if(!cur)return;
  const list=filteredQuestions();
  const start=luyenShown;
  luyenShown=Math.min(luyenShown+PAGE,list.length);
  const slice=list.slice(start,luyenShown);
  $('#qList').insertAdjacentHTML('beforeend',slice.map((q,i)=>qCardHTML(q,start+i+1)).join(''));
  bindLuyenOpts();restoreLuyenState();
  if(cur&&P){sess().luyen.shown=luyenShown;saveSession();}
  $('#moreBtn').style.display=luyenShown<list.length?'inline-block':'none';
}
function filteredQuestions(){
  if(weakFocus&&weakFocus.length){   /* chế độ luyện lại: giữ thứ tự sai nhiều -> sai ít */
    const ord=new Map(weakFocus.map((id,i)=>[id,i]));
    return DB.filter(q=>ord.has(q.id)).sort((a,b)=>ord.get(a.id)-ord.get(b.id));
  }
  const tp=$('#fTopic').value.replace(/ \(\d+\)$/,''), cf=$('#fConf').value,
    s=$('#fSearch').value.trim().toLowerCase(), bm=$('#fBookmark').checked;
  return DB.filter(q=>{
    if(tp&&q.topic!==tp)return false;
    if(cf&&confOf(q)!==cf)return false;
    if(bm&&!P.bookmarks.includes(q.id))return false;
    if(s&&!(q.stem.toLowerCase().includes(s)||q.options.some(o=>o.text.toLowerCase().includes(s))))return false;
    return true;
  });
}
function qCardHTML(q,idx){
  const flags=[`<span class="qtopic badge b-blue">${esc(q.topic)}</span>`];
  if(q.verified||hasOv(q))flags.push('<span class="badge b-green">Đáp án gốc</span>');
  if(q.suspect&&isAdmin())flags.push('<span class="badge b-amber">Nghi lỗi ký tự</span>');
  if(q.legalCheck)flags.push('<span class="badge b-red">Cần đối chiếu luật hiện hành</span>');
  return `<div class="q" data-id="${q.id}">
    <div class="qhead"><span class="qnum">Câu ${idx}</span><div>${flags.join(' ')}</div></div>
    <div class="stem">${esc(q.stem)}</div>
    <ul class="opts${optsCls(q)}">${q.options.map(o=>`<li class="opt" data-k="${o.key}" role="button" tabindex="0" data-activate><span class="k">${o.key})</span><span>${esc(o.text)}</span></li>`).join('')}</ul>
    <div class="qfoot">
      <button class="btn btn-sec" onclick="revealAnswer(this.closest('.q'))">Hiện đáp án</button>
      <button class="linkbtn" onclick="toggleBookmark(${q.id},this)">${P.bookmarks.includes(q.id)?'★ Bỏ đánh dấu':'☆ Đánh dấu'}</button>
      ${isAdmin()?`<button class="linkbtn" onclick="editAnswer(${q.id})">✎ Sửa đáp án</button>`
                 :`<button class="linkbtn" onclick="openFeedback(${q.id})">💬 Góp ý đáp án</button>`}
      <span class="src-tag">Nguồn: ${esc((q.sources||[]).join(', '))}</span>
    </div>
  </div>`;
}
function renderLuyen(){
  if(!cur)return;
  renderResumeBanner();renderWeakFocusBar();
  const list=filteredQuestions();
  $('#luyenCount').textContent=list.length+' câu';
  const nf=[$('#fTopic').value,$('#fConf').value,$('#fBookmark').checked].filter(Boolean).length;
  $('#fltN').textContent=nf?nf:'';   /* số bộ lọc đang bật, hiện trên nút "Bộ lọc" */
  if(luyenShown===0)luyenShown=PAGE;
  if(luyenShown>list.length)luyenShown=Math.max(PAGE,list.length);
  const slice=list.slice(0,luyenShown);
  $('#qList').innerHTML=slice.map((q,i)=>qCardHTML(q,i+1)).join('')||'<div class="empty">Không có câu hỏi phù hợp bộ lọc.</div>';
  bindLuyenOpts();restoreLuyenState();
  if(cur&&P){sess().luyen.shown=luyenShown;}
  $('#moreBtn').style.display=luyenShown<list.length?'inline-block':'none';
  if(_oneMode)oneGo(oneTargetIdx(),true);
}
/* chỉ tô màu + chèn giải thích, KHÔNG ghi thống kê — dùng cả khi khôi phục phiên */
function paintAnswer(qEl,chosen){
  const id=+qEl.dataset.id;const q=DB.find(x=>x.id===id);if(!q)return;const ans=ansOf(q);
  qEl.querySelectorAll('.opt').forEach(o=>{
    o.classList.remove('correct','wrong','chosen');
    if(o.dataset.k===ans)o.classList.add('correct');
    if(chosen&&o.dataset.k===chosen&&chosen!==ans)o.classList.add('wrong');
  });
  if(!qEl.querySelector('.explain')){
    const low=confOf(q)==='low';
    const div=document.createElement('div');div.className='explain'+(low?' lowconf':'');
    div.innerHTML=`<b>Đáp án: ${ans})</b> ${qBadges(q)}${noteEdited(q)?' <span class="badge b-amber">Đã điều chỉnh</span>':''}<br>${fmtNote(noteOf(q))}`;
    qEl.querySelector('.qfoot').before(div);
  }
}
function revealAnswer(qEl,silent,chosen){
  const id=+qEl.dataset.id;const q=DB.find(x=>x.id===id);if(!q)return;const ans=ansOf(q);
  if(chosen){
    const st=P.stats[id]||{seen:0,correct:0,wrong:0};st.seen++;chosen===ans?st.correct++:st.wrong++;
    P.stats[id]=st;saveProg('stats');
    if(typeof __PR.onAnswer==='function')__PR.onAnswer(cur.id,id,chosen===ans);   // bản online: thống kê activity / qstats
  }
  if(qEl.closest('#qList')){ // chỉ ghi nhớ trong tab Luyện đề
    const l=sess().luyen;
    if(chosen)l.picked[id]=chosen;
    if(!l.revealed.includes(id))l.revealed.push(id);
    l.shown=luyenShown;l.filters=luyenFilterState();
    if(!silent){l.last=id;l.ts=Date.now();}   // "Hiện tất cả"/khôi phục không đổi câu gần nhất
    saveSession();
    if(chosen){
      P.resume={qid:id,topic:$('#fTopic').value.replace(/ \(\d+\)$/,''),conf:$('#fConf').value,search:$('#fSearch').value.trim(),bm:$('#fBookmark').checked,ts:Date.now()};
      saveProg('resume');renderResumeBanner();
    }
  }
  paintAnswer(qEl,chosen);
}
function toggleBookmark(id,btn){
  const i=P.bookmarks.indexOf(id);
  if(i>=0){P.bookmarks.splice(i,1);btn.textContent='☆ Đánh dấu';}else{P.bookmarks.push(id);btn.textContent='★ Bỏ đánh dấu';}
  saveProg('bookmarks');
}
function editAnswer(id){
  if(!isAdmin()){toast('Chỉ quản trị viên mới được sửa đáp án. Bạn hãy dùng nút “💬 Góp ý đáp án”.');return;}
  const q=DB.find(x=>x.id===id);if(!q)return;
  const keys=q.options.map(o=>o.key).join('/');
  const v=prompt(`Sửa đáp án đúng cho câu này (${keys}):`,ansOf(q));
  if(v&&q.options.some(o=>o.key===v.trim().toLowerCase())){
    const key=v.trim().toLowerCase();
    // cho phép sửa luôn chú thích đáp án nếu phát hiện sai
    const note=prompt('Sửa chú thích đáp án (để nguyên nếu không cần sửa, Cancel để giữ):',noteOf(q));
    const ov={a:key};
    if(note!==null&&note.trim()&&note.trim()!==(q.answerNote||'').trim())ov.note=note.trim();
    else if(noteEdited(q)&&note===null)ov.note=P.overrides[id].note; // Cancel: giữ chú thích đã sửa trước đó
    P.overrides[id]=ov;saveProg('overrides');toast('Đã lưu đáp án của bạn cho câu '+id);
    // update only this card in place so other questions keep their revealed state
    const qEl=$(`#qList .q[data-id="${id}"]`);
    if(qEl&&qEl.querySelector('.explain')){
      qEl.querySelector('.explain').remove();
      qEl.querySelectorAll('.opt').forEach(o=>o.classList.remove('correct','wrong','chosen'));
      revealAnswer(qEl,true);
    }
  }else if(v!==null){toast('Đáp án không hợp lệ.');}
}

/* ============ THI ============ */
let exam=null,examTimer=null,examOne=true;   /* examOne: đang thi ở chế độ Từng câu */
function stratifiedSample(n){
  let pool=DB.slice();
  const byTopic={};pool.forEach(q=>{(byTopic[q.topic]=byTopic[q.topic]||[]).push(q);});
  const topics=Object.keys(byTopic);
  let picked=[];
  topics.forEach(t=>{
    const k=Math.max(1,Math.round(n*byTopic[t].length/pool.length));
    picked=picked.concat(shuffle(byTopic[t]).slice(0,k));
  });
  picked=shuffle(picked);
  if(picked.length>n)picked=picked.slice(0,n);
  else if(picked.length<n){
    const have=new Set(picked.map(q=>q.id));
    for(const q of shuffle(pool)){if(picked.length>=n)break;if(!have.has(q.id)){picked.push(q);have.add(q.id);}}
  }
  return shuffle(picked);
}
$('#startExam').onclick=()=>{
  if(!DB.length){toast('Môn này chưa có câu hỏi.');return;}
  const n=Math.min(Math.min(200,DB.length),Math.max(5,+$('#exNum').value||50));
  const pass=Math.min(100,Math.max(1,+$('#exPass').value||70));
  const useTimer=$('#exTimer').checked, mins=+$('#exMin').value||60;
  const qs=stratifiedSample(n);
  exam={qs,answers:{},flags:{},idx:0,pass,start:Date.now(),useTimer,deadline:Date.now()+mins*60000};
  $('#examIntro').style.display='none';$('#examResult').style.display='none';$('#examResumeBar').innerHTML='';
  $('#examRun').style.display='block';renderExam();saveExam();
  if(useTimer){clearInterval(examTimer);examTimer=setInterval(tickTimer,1000);}
  window.scrollTo({top:0,behavior:'smooth'});
};
/* ---- giữ bài thi đang làm dở ---- */
function saveExam(){
  if(!cur||!P)return;
  const s=sess();
  if(!exam){s.exam=null;saveSession(true);return;}
  s.exam={qids:exam.qs.map(q=>q.id),answers:exam.answers,flags:exam.flags||{},idx:exam.idx||0,pass:exam.pass,useTimer:exam.useTimer,
    left:exam.useTimer?Math.max(0,exam.deadline-Date.now()):0,elapsed:Date.now()-exam.start,ts:Date.now()};
  saveSession(true);
}
function pendingExam(){
  const e=cur&&P?sess().exam:null;
  if(!e||!Array.isArray(e.qids)||!e.qids.length)return null;
  if(e.useTimer&&e.left<=0)return null;
  return e;
}
function renderExamResumeBar(){
  const bar=$('#examResumeBar');if(!bar)return;
  const e=exam?null:pendingExam();
  if(!e){bar.innerHTML='';return;}
  const done=Object.keys(e.answers||{}).length;
  bar.innerHTML=`<div class="resume-banner">
    <div>🎯 Bạn có <b>bài thi đang làm dở</b>: ${done}/${e.qids.length} câu${e.useTimer?` · còn <b>${Math.floor(e.left/60000)} phút</b>`:''} · ${timeAgo(e.ts)}</div>
    <div class="rb-actions">
      <button class="btn btn-pri" onclick="resumeExam()">▶ Làm tiếp</button>
      <button class="btn btn-sec" onclick="discardExam()">✕ Bỏ bài này</button>
    </div>
  </div>`;
}
function resumeExam(){
  const e=pendingExam();
  if(!e){toast('Không còn bài thi nào đang dở.');renderExamResumeBar();return;}
  const qs=e.qids.map(id=>DB.find(q=>q.id===id)).filter(Boolean);
  if(!qs.length){discardExam();return;}
  exam={qs,answers:Object.assign({},e.answers||{}),flags:Object.assign({},e.flags||{}),idx:Math.min(qs.length-1,Math.max(0,e.idx|0)),pass:e.pass||70,start:Date.now()-(e.elapsed||0),
    useTimer:!!e.useTimer,deadline:Date.now()+(e.left||0)};
  $('#examIntro').style.display='none';$('#examResult').style.display='none';$('#examResumeBar').innerHTML='';
  $('#examRun').style.display='block';renderExam();
  qs.forEach(q=>{const k=exam.answers[q.id];if(!k)return;
    const o=document.querySelector('#examRun .q[data-id="'+q.id+'"] .opt[data-k="'+k+'"]');if(o)o.classList.add('chosen');});
  updExProg();
  if(exam.useTimer){clearInterval(examTimer);examTimer=setInterval(tickTimer,1000);tickTimer();}
  switchTab('thi');window.scrollTo({top:0,behavior:'smooth'});
}
function discardExam(){
  if(!cur||!P)return;
  sess().exam=null;saveSession(true);renderExamResumeBar();toast('Đã bỏ bài thi đang dở.');
}
function renderExam(){
  const e=exam;
  examOne=exViewDefault();
  setExamMode(true);
  $('#examRun').innerHTML=`
    <div class="exam-bar">
      <button class="prog ex-navbtn" id="exProg" type="button" aria-haspopup="dialog" title="Bảng câu hỏi — nhảy tới câu bất kỳ" onclick="openExamNav()"></button>
      ${e.useTimer?'<span class="timer" id="exTime">--:--</span>':''}
      <span class="ex-acts">
        <button class="btn ex-pause" id="pauseExam" type="button" title="Tạm dừng — lưu bài, làm tiếp sau" aria-label="Tạm dừng bài thi">⏸</button>
        <button class="btn btn-sec" id="submitExam">Nộp bài</button>
      </span>
      <div class="ex-track" aria-hidden="true"><i id="exTrack"></i></div>
    </div>
    <div class="ex-sum">
      <div class="ex-st" role="group" aria-label="Tóm tắt bài làm — bấm để mở bảng câu hỏi theo trạng thái">
        <button type="button" class="exn-f f-todo" onclick="openExamNav('todo')"><i aria-hidden="true"></i>Chưa làm <b id="exNTodo">0</b></button>
        <button type="button" class="exn-f f-done" onclick="openExamNav('done')"><i aria-hidden="true"></i>Đã làm <b id="exNDone">0</b></button>
        <button type="button" class="exn-f f-flag" onclick="openExamNav('flag')"><i aria-hidden="true"></i>Cần xem lại <b id="exNFlag">0</b></button>
      </div>
      <div class="seg" role="group" aria-label="Cách hiển thị đề thi">
        <button type="button" data-view="one" onclick="exSetView(true)">▣ Từng câu</button>
        <button type="button" data-view="list" onclick="exSetView(false)">☰ Danh sách</button>
      </div>
    </div>
    ${e.qs.map((q,i)=>{const fl=!!(e.flags&&e.flags[q.id]);return `
      <div class="q${fl?' flagged':''}" data-id="${q.id}">
        <div class="qhead"><span class="qnum">Câu ${i+1}/${e.qs.length}</span><span class="qtopic badge b-blue">${esc(q.topic)}</span></div>
        <div class="stem">${esc(q.stem)}</div>
        <ul class="opts${optsCls(q)}">${q.options.map(o=>`<li class="opt${e.answers[q.id]===o.key?' chosen':''}" data-k="${o.key}" role="button" tabindex="0" data-activate onclick="pickExam(${q.id},'${o.key}',this)"><span class="k">${o.key})</span><span>${esc(o.text)}</span></li>`).join('')}</ul>
        <div class="qfoot"><button class="linkbtn ex-flag" type="button" aria-pressed="${fl}" onclick="toggleExamFlag(${q.id},this)">🚩 Đánh dấu xem lại</button></div>
      </div>`;}).join('')}
    <div class="ex-end" style="text-align:center;margin:10px 0 30px"><button class="btn btn-pri" id="submitExam2" style="padding:13px 34px;font-size:16px">Nộp bài &amp; chấm điểm</button></div>`;
  $('#submitExam').onclick=()=>confirmSubmit();$('#submitExam2').onclick=()=>confirmSubmit();
  $('#pauseExam').onclick=pauseExam;
  $('#examRun').classList.toggle('one',examOne);exSegSync();
  if(examOne)exGo(e.idx||0,true);
  exSyncBody();
  updExProg();
}
function pickExam(id,k,el){
  exam.answers[id]=k;
  el.parentElement.querySelectorAll('.opt').forEach(o=>o.classList.remove('chosen'));el.classList.add('chosen');
  updExProg();
  saveExam();
}
/* số câu đã làm: chữ + vạch tiến độ trên thanh thi (bấm vào chữ -> bảng câu hỏi) */
function updExProg(){
  if(!exam)return;
  const n=Object.keys(exam.answers).length,t=exam.qs.length,f=examFlagIdx().length;
  const p=$('#exProg');if(p)p.innerHTML=`<span class="exl">Đã trả lời </span>${n}/${t}${f?` · 🚩${f}`:''} <span aria-hidden="true">▾</span>`;
  const tr=$('#exTrack');if(tr)tr.style.width=(t?Math.round(n/t*100):0)+'%';
  const nt=$('#exNTodo');if(nt){nt.textContent=t-n;$('#exNDone').textContent=n;$('#exNFlag').textContent=f;}
  exOneBarSync();
}
/* ---- đánh dấu 🚩 câu cần xem lại + bảng câu hỏi để nhảy nhanh ---- */
function examFlagIdx(){const f=(exam&&exam.flags)||{};return exam?exam.qs.map((q,i)=>f[q.id]?i:-1).filter(i=>i>=0):[];}
function examTodoIdx(){return exam?exam.qs.map((q,i)=>exam.answers[q.id]?-1:i).filter(i=>i>=0):[];}
function toggleExamFlag(id,btn){
  if(!exam)return;
  exam.flags=exam.flags||{};
  if(exam.flags[id])delete exam.flags[id];else exam.flags[id]=1;
  const on=!!exam.flags[id];
  btn.setAttribute('aria-pressed',on?'true':'false');
  const q=btn.closest('.q');if(q)q.classList.toggle('flagged',on);
  updExProg();saveExam();
  toast(on?'🚩 Đã thêm vào nhóm “Cần xem lại”.':'Đã bỏ đánh dấu xem lại.');
}
/* bảng tóm tắt: 4 bộ lọc (Tất cả / Chưa làm / Đã làm / Cần xem lại), mỗi trạng thái một kiểu ô:
   chưa làm = viền đứt · đã làm = nền xanh + chữ cái đã chọn · cần xem lại = nền vàng + 🚩 · câu đang xem = vòng xanh dương */
let _exNavF='all';
function openExamNav(filter){
  if(!exam)return;
  const inside=!!$('#modalHost .exn');           /* đổi bộ lọc ngay trong bảng -> giữ focus ở nút lọc */
  _exNavF=filter||(inside?_exNavF:'all');
  const fk=_exNavF,a=exam.answers,fl=exam.flags||{},t=exam.qs.length,ci=exCurIdx();
  const nDone=exam.qs.filter(q=>a[q.id]).length,nFlag=exam.qs.filter(q=>fl[q.id]).length,nTodo=t-nDone;
  const want=q=>fk==='all'||(fk==='todo'&&!a[q.id])||(fk==='done'&&!!a[q.id])||(fk==='flag'&&!!fl[q.id]);
  const tiles=exam.qs.map((q,i)=>{
    if(!want(q))return'';
    const st=fl[q.id]?'flag':a[q.id]?'done':'todo';
    const lb=`Câu ${i+1}: ${fl[q.id]?'cần xem lại, ':''}${a[q.id]?'đã chọn '+a[q.id]:'chưa làm'}${i===ci?', đang xem':''}`;
    return `<button type="button" class="exn-t s-${st}${i===ci?' cur':''}"${i===ci?' aria-current="true"':''} onclick="examGoto(${i})" aria-label="${lb}">
      <span class="n">${i+1}</span><span class="k" aria-hidden="true">${a[q.id]?esc(a[q.id]):''}</span></button>`;}).join('');
  const empty={todo:'Không còn câu nào chưa làm — bạn đã trả lời đủ.',done:'Chưa có câu nào được trả lời.',
    flag:'Chưa đánh dấu câu nào. Bấm “🚩 Đánh dấu xem lại” dưới câu chưa chắc để gom vào đây.'}[fk]||'';
  const tab=(k,l,c)=>`<button type="button" class="exn-f f-${k}" aria-pressed="${fk===k}" onclick="openExamNav('${k}')"><i aria-hidden="true"></i>${l} <b>${c}</b></button>`;
  openModal(`<div class="exn"><h3>☰ Bảng tóm tắt bài thi</h3>
    <p class="sub">Đang ở câu <b>${ci+1}/${t}</b>. Bấm một ô để chạy tới câu đó.</p>
    <div class="exn-tabs" role="group" aria-label="Lọc theo trạng thái">
      ${tab('all','Tất cả',t)}${tab('todo','Chưa làm',nTodo)}${tab('done','Đã làm',nDone)}${tab('flag','Cần xem lại',nFlag)}</div>
    ${tiles?`<div class="exn-grid">${tiles}</div>`:`<div class="exn-empty">${empty}</div>`}
    <div class="exn-note"><span><span class="cur-sw"></span>Câu đang xem</span><span>Chữ nhỏ trong ô = phương án đã chọn</span></div>
    <div class="mrow">
      ${nTodo?`<button class="btn btn-sec" type="button" onclick="exNextTodo()">▶ Câu chưa làm tiếp theo</button>`:''}
      <button class="btn btn-ghost" type="button" onclick="closeModal()">Đóng</button>
      <button class="btn btn-pri" type="button" onclick="closeModal();confirmSubmit()">Nộp bài…</button></div></div>`);
  const fo=inside?$('#modalHost .exn-f[aria-pressed="true"]'):($('#modalHost .exn-t.cur')||$('#modalHost .exn-t')||$('#modalHost .exn-f[aria-pressed="true"]'));
  if(fo)fo.focus();
}
function examGoto(i){
  closeModal();
  if(!exam)return;
  const el=$$('#examRun .q')[i];if(!el)return;
  exam.idx=i;
  if(examOne)exGo(i,false,true);
  else exScrollTo(el,true);
  el.classList.add('resume-hl');setTimeout(()=>el.classList.remove('resume-hl'),2000);
  const o=el.querySelector('.opt');if(o)o.focus({preventScroll:true});
}
/* đang thi: ẩn thanh tab (tránh bấm nhầm sang tab khác, thanh đồng hồ không bị đè) */
function setExamMode(on){document.body.classList.toggle('exam-on',!!on);exSyncBody();}
/* ---- chế độ hiển thị khi thi: Từng câu (mặc định) | Danh sách — nhớ lựa chọn ở LS examView ---- */
function exViewDefault(){const v=LS.get('examView',null);return v?v==='one':true;}
function exSyncBody(){document.body.classList.toggle('exone-on',!!(exam&&examOne&&document.body.classList.contains('exam-on')));}
function exSegSync(){$$('#examRun .seg button').forEach(b=>b.setAttribute('aria-pressed',((b.dataset.view==='one')===examOne)?'true':'false'));}
function exCurIdx(){   /* Từng câu: câu đang hiện · Danh sách: câu đầu tiên còn thấy dưới thanh thi */
  if(!exam)return 0;
  if(examOne)return exam.idx||0;
  const cards=$$('#examRun .q'),bar=$('#examRun .exam-bar'),lim=(bar?bar.getBoundingClientRect().bottom:0)+10;
  const i=cards.findIndex(c=>c.getBoundingClientRect().bottom>lim);
  return i<0?0:i;
}
function exScrollTo(el,force){   /* đưa đầu thẻ câu hỏi xuống ngay dưới thanh thi đang dính */
  const bar=$('#examRun .exam-bar'),off=(bar?bar.offsetHeight:0)+20,top=el.getBoundingClientRect().top;
  if(!force&&top>=off-2&&top<window.innerHeight*0.45)return;
  window.scrollTo({top:Math.max(0,top+window.scrollY-off),behavior:'auto'});
}
function exSetView(one){
  if(!exam||!!one===examOne)return;
  const ci=exCurIdx();            /* lấy vị trí theo cách hiển thị CŨ trước khi đổi */
  examOne=!!one;LS.set('examView',examOne?'one':'list');
  $('#examRun').classList.toggle('one',examOne);exSegSync();
  if(examOne)exGo(ci,false,true);
  else{$$('#examRun .q.on').forEach(x=>x.classList.remove('on'));exam.idx=ci;const el=$$('#examRun .q')[ci];if(el)exScrollTo(el,true);saveExam();}
  exSyncBody();
}
function exGo(i,noScroll,force){
  if(!exam)return;
  const cards=$$('#examRun .q'),n=cards.length;if(!n)return;
  i=Math.max(0,Math.min(n-1,i|0));exam.idx=i;
  cards.forEach((c,k)=>c.classList.toggle('on',k===i));
  exOneBarSync();
  if(!noScroll)exScrollTo(cards[i],force);
  saveExam();
}
function exStep(d){if(exam)exGo((exam.idx||0)+d);}
function exNext(){if(!exam)return;if((exam.idx||0)>=exam.qs.length-1)confirmSubmit();else exStep(1);}
function exNextTodo(){   /* câu chưa làm kế tiếp sau câu đang xem (hết thì vòng lại đầu đề) */
  if(!exam)return;
  const t=exam.qs.length,ci=exCurIdx();
  for(let k=1;k<=t;k++){const i=(ci+k)%t;if(!exam.answers[exam.qs[i].id]){examGoto(i);return;}}
  closeModal();toast('Bạn đã trả lời đủ tất cả các câu.');
}
function exOneBarSync(){
  if(!exam)return;
  const n=exam.qs.length,i=Math.min(n-1,exam.idx||0),q=exam.qs[i],fl=!!(exam.flags&&exam.flags[q.id]);
  const nb=$('#exOneN');if(nb){nb.innerHTML=`Câu ${i+1}/${n}${fl?' 🚩':''} <span aria-hidden="true">☰</span>`;
    nb.setAttribute('aria-label',`Câu ${i+1} trên ${n}${fl?', đang đánh dấu xem lại':''} — mở bảng tóm tắt`);}
  const p=$('#exPrev');if(p)p.disabled=i===0;
  const nx=$('#exNext');if(nx)nx.textContent=i>=n-1?'Nộp bài…':'Sau →';
}
/* Từng câu: phím ←/→ (máy tính) và vuốt ngang (điện thoại) để chuyển câu */
document.addEventListener('keydown',e=>{
  if(!document.body.classList.contains('exone-on')||$('#modalHost').innerHTML)return;
  const t=e.target;if(t&&(/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)||t.isContentEditable))return;
  if(e.key==='ArrowRight'){e.preventDefault();exStep(1);}else if(e.key==='ArrowLeft'){e.preventDefault();exStep(-1);}
});
(function(){let x0=null,y0=0,t0=0;const r=$('#examRun');
  r.addEventListener('touchstart',e=>{if(!exam||!examOne||e.touches.length!==1){x0=null;return;}
    x0=e.touches[0].clientX;y0=e.touches[0].clientY;t0=Date.now();},{passive:true});
  r.addEventListener('touchend',e=>{if(x0==null||!exam||!examOne)return;
    const p=e.changedTouches[0],dx=p.clientX-x0,dy=p.clientY-y0;x0=null;
    if(Math.abs(dx)>70&&Math.abs(dy)<50&&Date.now()-t0<700)exStep(dx<0?1:-1);},{passive:true});
})();
/* tạm dừng: lưu bài + thời gian còn lại, quay về màn Thi thử (thanh "Làm tiếp" hiện ra) */
function pauseExam(){
  if(!exam)return;
  saveExam();resetExamView(true);
  toast('Đã tạm dừng — đồng hồ dừng lại, bấm “Làm tiếp” khi sẵn sàng.');
  window.scrollTo({top:0,behavior:'smooth'});
}
/* hỏi lại trước khi nộp — nút Nộp bài nằm trên thanh dính đầu trang, rất dễ chạm nhầm */
function confirmSubmit(){
  if(!exam)return;
  const t=exam.qs.length,n=Object.keys(exam.answers).length,left=t-n;
  let tl='';
  if(exam.useTimer){const ms=Math.max(0,exam.deadline-Date.now());tl=`${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms%60000/1000)).padStart(2,'0')}`;}
  openModal(`<h3>${left?'⚠️ Còn câu chưa trả lời':'✅ Nộp bài?'}</h3>
    <p class="sub">${left?`Bạn còn <b>${left} câu</b> chưa trả lời — câu bỏ trống tính là sai.`:'Bạn đã trả lời đủ tất cả các câu.'}</p>
    <div class="cf-stats">
      <div><b>${n}/${t}</b><span>đã trả lời</span></div>
      ${left?`<div class="warn"><b>${left}</b><span>chưa trả lời</span></div>`:''}
      ${tl?`<div><b>${tl}</b><span>thời gian còn lại</span></div>`:''}
    </div>
    ${(()=>{const todo=examTodoIdx(),fl=examFlagIdx(),f=exam.flags||{};   /* bấm số -> tới thẳng câu đó */
      const chip=i=>`<button type="button" class="${f[exam.qs[i].id]?'flag':''}" onclick="examGoto(${i})">${i+1}</button>`;
      return (todo.length?`<div class="cf-list">Câu chưa trả lời — bấm để tới:<div class="chips">${todo.map(chip).join('')}</div></div>`:'')
        +(fl.length?`<div class="cf-list">🚩 Câu đánh dấu xem lại:<div class="chips">${fl.map(chip).join('')}</div></div>`:'');})()}
    <div class="mrow">
      <button class="btn btn-ghost" id="cfBack">← Làm tiếp</button>
      <button class="btn btn-pri" id="cfGo">Nộp bài &amp; chấm điểm</button>
    </div>`);
  $('#cfBack').onclick=closeModal;
  $('#cfGo').onclick=()=>{closeModal();submitExam();};
  $(left?'#cfBack':'#cfGo').focus();
}
function tickTimer(){
  if(!exam){clearInterval(examTimer);return;}
  const left=Math.max(0,exam.deadline-Date.now());
  const m=Math.floor(left/60000),s=Math.floor((left%60000)/1000);
  const el=$('#exTime');if(el)el.textContent=`${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  if(left>0&&s%10===0)saveExam();   // định kỳ ghi lại thời gian còn lại
  if(left<=0){clearInterval(examTimer);toast('Hết giờ! Tự động nộp bài.');submitExam();}
}
function submitExam(){
  if(!exam)return;      // đã nộp rồi (vd hết giờ đúng lúc đang mở hộp xác nhận)
  if(examTimer)clearInterval(examTimer);
  closeModal();
  const e=exam;let correct=0;
  if(cur&&P){sess().exam=null;saveSession(true);}   // nộp rồi thì không còn bài dở
  e.qs.forEach(q=>{const a=ansOf(q);const u=e.answers[q.id];if(u===a)correct++;
    const st=P.stats[q.id]||{seen:0,correct:0,wrong:0};st.seen++;u===a?st.correct++:st.wrong++;P.stats[q.id]=st;});
  saveProg('stats');
  const total=e.qs.length,pct=Math.round(correct/total*1000)/10,passed=pct>=e.pass;
  const dur=Math.round((Date.now()-e.start)/1000);
  const hd=Date.now();
  /* bản online: báo lớp đồng bộ trước khi ghi lịch sử (ghi lịch sử sẽ kích hoạt gửi lên ngay) */
  if(typeof __PR.onExam==='function')__PR.onExam(cur.id,{start:e.start,date:hd,correct,total,pct,pass:passed,dur,
    answered:Object.keys(e.answers).length,results:e.qs.map(q=>[q.id,e.answers[q.id]===ansOf(q)])});
  P.history.unshift({date:hd,correct,total,pct,pass:passed,dur});if(P.history.length>100)P.history.pop();saveProg('history');
  $('#examRun').style.display='none';$('#examResult').style.display='block';
  $('#examResult').innerHTML=`
    <div class="result-banner ${passed?'pass':'fail'}">
      <div class="score">${correct}/${total}</div>
      <div class="lbl">${pct}% — ${passed?'✅ ĐẠT':'❌ CHƯA ĐẠT'} (ngưỡng ≥ ${e.pass}%)</div>
      <div style="font-size:13px;opacity:.9;margin-top:6px">Thời gian: ${Math.floor(dur/60)}p${dur%60}s • ${new Date().toLocaleString('vi-VN')}</div>
    </div>
    <div class="controls" style="justify-content:center">
      <button class="btn btn-pri" onclick="resetExamView()">Thi lại</button>
      <button class="btn btn-sec" id="toggleReview">Xem lại bài làm</button>
    </div>
    <div id="reviewWrap"></div>`;
  $('#toggleReview').onclick=()=>{const w=$('#reviewWrap');if(w.innerHTML){w.innerHTML='';return;}
    w.innerHTML=e.qs.map((q,i)=>{const a=ansOf(q),u=e.answers[q.id];
      return `<div class="q"><div class="qhead"><span class="qnum">Câu ${i+1}</span><span>${u===a?'<span class="badge b-green">Đúng</span>':'<span class="badge b-red">Sai</span>'} ${qBadges(q)}</span></div>
      <div class="stem">${esc(q.stem)}</div>
      <ul class="opts${optsCls(q)}">${q.options.map(o=>{let cls='opt';if(o.key===a)cls+=' correct';if(o.key===u&&u!==a)cls+=' wrong';return `<li class="${cls}"><span class="k">${o.key})</span><span>${esc(o.text)}</span></li>`;}).join('')}</ul>
      <div class="explain"><b>Đáp án: ${a})</b>${noteEdited(q)?' <span class="badge b-amber">Đã điều chỉnh</span>':''}<br>${fmtNote(noteOf(q))}</div></div>`;
    }).join('');};
  /* SỬA LỖI: trước đây biến exam vẫn còn sau khi nộp -> lúc chuyển tab/đóng app,
     flushSession() lưu lại bài vừa nộp thành "bài thi đang làm dở" (nộp lại sẽ tính 2 lần) */
  exam=null;examTimer=null;setExamMode(false);
  window.scrollTo({top:0,behavior:'smooth'});
}
function resetExamView(keepPending){
  if(examTimer)clearInterval(examTimer);examTimer=null;exam=null;setExamMode(false);
  if(!keepPending&&cur&&P){sess().exam=null;saveSession(true);}
  $('#examRun').style.display='none';$('#examRun').innerHTML='';
  $('#examResult').style.display='none';$('#examResult').innerHTML='';
  $('#examIntro').style.display='block';
  renderExamResumeBar();
}

/* ============ TIEN DO (per subject) ============ */
function renderProgress(){
  if(!cur)return;
  const attempts=P.history.length,best=P.history.reduce((m,h)=>Math.max(m,h.pct),0),
    passes=P.history.filter(h=>h.pass).length,
    practiced=Object.keys(P.stats).length;
  $('#statGrid').innerHTML=`
    <div class="stat"><div class="v">${attempts}</div><div class="l">Lượt thi thử</div></div>
    <div class="stat"><div class="v">${best}%</div><div class="l">Điểm cao nhất</div></div>
    <div class="stat"><div class="v">${attempts?Math.round(passes/attempts*100):0}%</div><div class="l">Tỉ lệ đạt</div></div>
    <div class="stat"><div class="v">${practiced}/${DB.length}</div><div class="l">Câu đã luyện</div></div>`;
  $('#histWrap').innerHTML=P.history.length?`<table class="hist"><tr><th>Thời gian</th><th>Điểm</th><th>%</th><th>Kết quả</th><th>TG</th></tr>`+
    P.history.map(h=>`<tr><td>${new Date(h.date).toLocaleString('vi-VN')}</td><td>${h.correct}/${h.total}</td><td>${h.pct}%</td>
    <td>${h.pass?'<span class="badge b-green">Đạt</span>':'<span class="badge b-red">Chưa đạt</span>'}</td><td>${Math.floor(h.dur/60)}p${h.dur%60}s</td></tr>`).join('')+`</table>`
    :'<div class="empty">Chưa có lượt thi nào. Hãy vào tab "Thi thử".</div>';
  const weak=weakEntries();
  const rb=$('#weakRedoBtn');if(rb)rb.style.display=weak.length?'inline-block':'none';
  $('#weakWrap').innerHTML=weak.length?weak.map(([id,s])=>{const q=DB.find(x=>x.id===+id);if(!q)return'';
    return `<div style="padding:8px 0;border-bottom:1px solid var(--line);font-size:13.5px">
      <span class="badge b-red">Sai ${s.wrong}/${s.seen}</span> ${esc(q.stem.slice(0,90))}${q.stem.length>90?'…':''}</div>`;}).join('')
    :'<div class="empty">Chưa có dữ liệu. Làm bài để theo dõi câu hay sai.</div>';
}
$('#resetBtn').onclick=()=>{if(!cur)return;
  if(confirm(`Xóa toàn bộ tiến độ môn "${cur.name}" (lịch sử thi, thống kê, đánh dấu, đáp án đã sửa)?`)){
    PROG_KEYS.forEach(k=>LS.del(cur.id+'_'+k));
    P=loadProg(cur.id);luyenShown=0;
    resetExamView();renderProgress();renderLuyen();toast('Đã xóa tiến độ môn này.');
  }};

/* ============ EXPORT / IMPORT (all subjects) ============ */
$('#exportBtn').onclick=()=>{
  if(cur&&P)saveProg('session');   // ghi nốt phiên đang mở trước khi xuất
  const progress={};
  SUBJECTS.forEach(s=>{
    const p=loadProg(s.id);
    if(p.history.length||Object.keys(p.stats).length||Object.keys(p.overrides).length||p.bookmarks.length||p.resume||p.session||(p.marks&&p.marks.length))progress[s.id]=p;
  });
  const data={app:'OnTapCCCM',version:2,exportedAt:new Date().toISOString(),progress,feedback:FB.all()};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const u=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=u;
  a.download='tien-do-on-tap-cccm-'+new Date().toISOString().slice(0,10)+'.json';
  a.click();URL.revokeObjectURL(u);
  toast('Đã xuất tiến độ '+Object.keys(progress).length+' môn.');
};
$('#importBtn').onclick=()=>$('#importFile').click();
$('#importFile').addEventListener('change',ev=>{
  const f=ev.target.files[0];if(!f)return;
  const rd=new FileReader();
  rd.onload=()=>{
    try{
      const data=JSON.parse(rd.result);
      let prog=null;
      if(data.app==='OnTapCCCM'&&data.progress)prog=data.progress;           // v2
      else if(data.history&&data.stats)prog={coban:{history:data.history,stats:data.stats,overrides:data.overrides||{},bookmarks:data.bookmarks||[]}}; // v1 cũ
      if(!prog)throw new Error('format');
      const sids=Object.keys(prog).filter(sid=>SUBJECTS.some(s=>s.id===sid));
      if(!sids.length)throw new Error('empty');
      const names=sids.map(sid=>SUBJECTS.find(s=>s.id===sid).name).join(', ');
      if(!confirm(`Nhập tiến độ cho ${sids.length} môn (${names})?\nTiến độ hiện có của các môn này trong tài khoản (mọi máy) sẽ bị THAY THẾ.`))return;
      sids.forEach(sid=>{
        const p=prog[sid];
        LS.set(sid+'_history',p.history||[]);LS.set(sid+'_stats',p.stats||{});
        LS.set(sid+'_overrides',p.overrides||{});LS.set(sid+'_bookmarks',p.bookmarks||[]);
        if(p.resume)LS.set(sid+'_resume',p.resume);else LS.del(sid+'_resume');
        if(p.session)LS.set(sid+'_session',p.session);else LS.del(sid+'_session');
        if(p.marks&&p.marks.length)LS.set(sid+'_marks',p.marks);else LS.del(sid+'_marks');
      });
      if(Array.isArray(data.feedback)&&data.feedback.length){
        const list=FB.all(),have=new Set(list.map(i=>i.id));
        data.feedback.forEach(i=>{if(i&&i.id&&!have.has(i.id)){list.push(i);have.add(i.id);}});
        list.sort((a,b)=>b.ts-a.ts);FB.save(list);
      }
      renderHome();toast('Đã nhập tiến độ '+sids.length+' môn.');
    }catch(e){alert('File không đúng định dạng tiến độ của app này.');}
    ev.target.value='';
  };
  rd.readAsText(f,'utf-8');
});
$('#resetAllBtn').onclick=()=>{
  if(confirm('Xóa tiến độ của TẤT CẢ các môn trong tài khoản này — trên mọi máy? (Nên xuất file sao lưu trước)')){
    SUBJECTS.forEach(s=>PROG_KEYS.forEach(k=>LS.del(s.id+'_'+k)));
    renderHome();toast('Đã xóa toàn bộ tiến độ.');
  }};

/* ============ GÓP Ý ĐÁP ÁN ============
   Ai cũng gửi được góp ý (nội dung dài tuỳ ý). Góp ý luôn được lưu trên máy trước,
   sau đó cố gửi lên FEEDBACK_URL (Google Apps Script). Gửi hỏng thì nằm hàng đợi,
   tự gửi lại lần sau; hoặc người dùng xuất file / chép nội dung gửi tay cho admin. */
const FB={
  all:()=>{const v=LS.get('feedback',[]);return Array.isArray(v)?v:[];},
  save:list=>LS.set('feedback',list),
  find:id=>FB.all().find(x=>x.id===id)
};
/* ---- hộp thoại chung ---- */
let _modalOpener=null;   /* nút đã mở hộp thoại -> đóng xong trả focus về đó (người dùng bàn phím) */
function closeModal(){
  const had=!!$('#modalHost').innerHTML;
  $('#modalHost').innerHTML='';document.documentElement.style.overflow='';
  const o=_modalOpener;_modalOpener=null;
  if(had&&o&&document.contains(o)&&o.offsetParent!==null){try{o.focus({preventScroll:true});}catch(e){}}
}
function openModal(html){
  if(!$('#modalHost').innerHTML)_modalOpener=document.activeElement;
  $('#modalHost').innerHTML=`<div class="modal-bg" onclick="if(event.target===this)closeModal()">
    <div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  document.documentElement.style.overflow='hidden';
  const m=$('#modalHost .modal'),h=m&&m.querySelector('h3');
  if(h){h.id='modalTitle';m.setAttribute('aria-labelledby','modalTitle');}
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#modalHost').innerHTML)closeModal();});
/* phím Tab chỉ chạy vòng trong hộp thoại đang mở */
document.addEventListener('keydown',e=>{
  if(e.key!=='Tab')return;
  const m=$('#modalHost .modal');if(!m)return;
  const fs=[...m.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x=>!x.disabled&&x.offsetParent!==null);
  if(!fs.length)return;
  const first=fs[0],last=fs[fs.length-1],a=document.activeElement;
  if(!m.contains(a)){e.preventDefault();first.focus();}
  else if(e.shiftKey&&a===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&a===last){e.preventDefault();first.focus();}
});

/* ---- viết góp ý cho 1 câu ---- */
function openFeedback(id){
  const q=DB.find(x=>x.id===id);if(!q||!cur)return;
  const radios=q.options.map(o=>`<label><input type="radio" name="fbSug" value="${o.key}"> ${o.key})</label>`).join('')
    +`<label><input type="radio" name="fbSug" value="" checked> Chưa chắc / góp ý khác</label>`;
  openModal(`<h3>💬 Góp ý về đáp án — câu #${q.id}</h3>
    <p class="sub">${esc(cur.name)} · chủ đề “${esc(q.topic)}” · đáp án app đang để: <b>${ansOf(q)})</b></p>
    <div class="qprev">${esc(q.stem)}

${q.options.map(o=>esc(o.key+') '+o.text)).join('\n')}</div>
    <label class="fl">Theo bạn đáp án đúng là</label>
    <div class="ansopt">${radios}</div>
    <label class="fl" for="fbBody">Nội dung góp ý — nêu căn cứ, điều luật, cách tính… (viết dài thoải mái)</label>
    <textarea id="fbBody" maxlength="${FEEDBACK_MAX}" placeholder="Ví dụ: Theo Điều 145 Luật Doanh nghiệp 2020, điều kiện họp ĐHĐCĐ lần 1 là trên 50% tổng số phiếu biểu quyết, không phải 51% như giải thích trong app…"></textarea>
    <div class="cc" id="fbCC">0/${FEEDBACK_MAX}</div>
    <div class="mrow">
      <button class="btn btn-ghost" onclick="closeModal()">Huỷ</button>
      <button class="btn btn-pri" onclick="submitFeedback(${q.id})">Gửi góp ý</button>
    </div>`);
  const ta=$('#fbBody');
  ta.addEventListener('input',()=>{$('#fbCC').textContent=ta.value.length+'/'+FEEDBACK_MAX;});
  ta.focus();
}
function submitFeedback(id){
  const q=DB.find(x=>x.id===id);if(!q||!cur)return;
  const body=$('#fbBody').value.trim();
  const picked=document.querySelector('input[name=fbSug]:checked');
  const sug=picked?picked.value:'';
  if(!body&&!sug){toast('Hãy chọn đáp án bạn cho là đúng hoặc viết nội dung góp ý.');return;}
  const item={id:'fb'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),
    sid:cur.id,sname:cur.name,qid:q.id,qstem:q.stem.slice(0,400),
    cur:ansOf(q),sug,body,user:AUTH.user||'(không đăng nhập)',name:AUTH.name||'',
    ts:Date.now(),sent:false,done:false};
  const list=FB.all();list.unshift(item);FB.save(list);
  closeModal();
  sendFeedback([item]).then(n=>{
    toast(n?(sendFeedback.unconfirmed?('Đã gửi đi góp ý câu '+q.id+' (chưa nhận được xác nhận).'):('Đã gửi góp ý câu '+q.id+'. Cảm ơn bạn!'))
           :('Đã lưu góp ý câu '+q.id+' trên máy'+(FEEDBACK_URL?' — sẽ tự gửi lại khi có mạng.':'. Hãy xuất file gửi cho người quản trị.')));
    renderFeedbackCard();
  });
}
/* ---- gửi lên Google Apps Script ---- */
/* Chỉ coi là "đã gửi" khi Apps Script trả về {ok:true}. Nếu trình duyệt không cho đọc phản hồi
   (bị chặn CORS) thì gửi lại kiểu no-cors và ghi nhận "đã gửi, chưa xác nhận": Apps Script bỏ qua
   góp ý trùng mã nên lần gửi lại không tạo dòng trùng trong Sheet. Phản hồi không phải JSON
   (vd trang đăng nhập Google) hoặc {ok:false} -> coi như chưa gửi, để lần sau gửi lại. */
function sendFeedback(items){
  sendFeedback.unconfirmed=false;
  if(!FEEDBACK_URL||!items.length)return Promise.resolve(0);
  const opt={method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
    body:JSON.stringify({app:'OnTapCCCM',sentAt:new Date().toISOString(),items})};
  const mark=ok=>{const ids=new Set(items.map(i=>i.id)),list=FB.all();
    list.forEach(i=>{if(ids.has(i.id)){i.sent=true;if(ok)delete i.unconfirmed;else i.unconfirmed=true;}});
    FB.save(list);sendFeedback.unconfirmed=!ok;return items.length;};
  return fetch(FEEDBACK_URL,opt)
    .then(r=>r.json(),()=>fetch(FEEDBACK_URL,Object.assign({},opt,{mode:'no-cors'})).then(()=>'noread'))
    .then(j=>j==='noread'?mark(false):((j&&j.ok)?mark(true):0))
    .catch(()=>0);
}
function retryFeedback(quiet){
  const pending=FB.all().filter(i=>!i.sent);
  if(!pending.length){if(!quiet)toast('Không có góp ý nào đang chờ gửi.');return;}
  if(!FEEDBACK_URL){if(!quiet)toast('App chưa cấu hình nơi nhận góp ý — hãy dùng “Xuất file góp ý”.');return;}
  sendFeedback(pending).then(n=>{renderFeedbackCard();
    if(!quiet)toast(n?(sendFeedback.unconfirmed?('Đã gửi đi '+n+' góp ý (chưa nhận được xác nhận).'):('Đã gửi '+n+' góp ý.')):'Chưa gửi được — kiểm tra kết nối mạng rồi thử lại.');});
}
/* ---- xuất / chép để gửi tay ---- */
function fbAsText(list){
  return list.map(i=>`— Môn: ${i.sname} | Câu #${i.qid} | Đáp án app: ${i.cur}) | Đề xuất: ${i.sug?i.sug+')':'(không nêu)'}
  Người góp ý: ${i.name||i.user} · ${new Date(i.ts).toLocaleString('vi-VN')}
  Đề bài: ${i.qstem}
  Nội dung: ${i.body||'(không có)'}`).join('\n\n');
}
function fbExport(){
  const list=FB.all();
  if(!list.length){toast('Chưa có góp ý nào.');return;}
  const data={app:'OnTapCCCM-GopY',version:1,exportedAt:new Date().toISOString(),
    user:AUTH.user,name:AUTH.name,items:list};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download='gop-y-on-tap-cccm-'+new Date().toISOString().slice(0,10)+'.json';a.click();
  URL.revokeObjectURL(u);toast('Đã xuất '+list.length+' góp ý ra file.');
}
function fbCopy(){
  const list=FB.all();
  if(!list.length){toast('Chưa có góp ý nào.');return;}
  const txt='GÓP Ý ĐÁP ÁN — ÔN TẬP CCCM\nNgười gửi: '+(AUTH.name||AUTH.user||'(không đăng nhập)')+'\n\n'+fbAsText(list);
  const ta=document.createElement('textarea');
  ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);
  ta.select();
  let ok=false;try{ok=document.execCommand('copy');}catch(e){}
  document.body.removeChild(ta);
  if(ok){toast('Đã chép '+list.length+' góp ý — dán vào Zalo/email gửi người quản trị.');return;}
  if(navigator.clipboard)navigator.clipboard.writeText(txt)
    .then(()=>toast('Đã chép '+list.length+' góp ý.'))
    .catch(()=>toast('Trình duyệt chặn chép tự động — hãy dùng “Xuất file góp ý”.'));
  else toast('Trình duyệt chặn chép tự động — hãy dùng “Xuất file góp ý”.');
}
/* ---- thẻ góp ý ở màn hình chính ---- */
function renderFeedbackCard(){
  const el=$('#fbCard');if(!el)return;
  const list=FB.all(),pend=list.filter(i=>!i.sent).length;
  /* mục "Dữ liệu & góp ý" đang gập: báo ngay trên dòng tiêu đề nếu còn góp ý chưa gửi được */
  const sb=$('#dataBoxSub');
  if(sb){const w=!!(pend&&FEEDBACK_URL);sb.classList.toggle('warn',w);
    sb.textContent=w?('📤 '+pend+' góp ý đang chờ gửi'):'Tiến độ tự đồng bộ theo tài khoản · sao lưu · góp ý đáp án';}
  let h='<h3 style="margin:0 0 8px">💬 Góp ý đáp án</h3>';
  if(isAdmin()){
    h+=`<p style="font-size:13.5px;color:var(--muted);margin:0 0 12px">Góp ý gửi qua mạng nằm ở Google Sheet của bạn. Với góp ý người dùng gửi tay bằng file, bấm <b>Nhập file góp ý</b> để xem và áp thẳng thành đáp án.</p>
    <div class="io-row">
      <button class="btn btn-sec" id="fbImportBtn">📥 Nhập file góp ý</button>
      <input type="file" id="fbImportFile" accept=".json,application/json" style="display:none">
      ${list.length?`<span class="count-pill">${list.length} góp ý</span><button class="btn btn-ghost" id="fbClearBtn">🗑️ Xoá danh sách</button>`:''}
    </div>`;
  }else{
    h+=`<p style="font-size:13.5px;color:var(--muted);margin:0 0 12px">Thấy đáp án chưa đúng? Bấm <b>💬 Góp ý đáp án</b> ngay dưới câu hỏi ở tab Luyện đề. Góp ý sẽ được chuyển tới người quản trị xem xét — bạn không sửa trực tiếp đáp án được.${FEEDBACK_URL?'':' <b>Bản này chưa nối với hệ thống nhận góp ý</b>, hãy bấm “Xuất file góp ý” (hoặc “Chép nội dung”) rồi gửi cho người quản trị qua Zalo/email.'}</p>
    <div class="io-row">
      <span class="count-pill">${list.length} góp ý đã viết${FEEDBACK_URL&&pend?' · '+pend+' chờ gửi':''}</span>
      ${pend&&FEEDBACK_URL?'<button class="btn btn-pri" id="fbRetryBtn">📤 Gửi lại góp ý đang chờ</button>':''}
      ${list.length?'<button class="btn btn-sec" id="fbExportBtn">⬇️ Xuất file góp ý</button><button class="btn btn-sec" id="fbCopyBtn">📋 Chép nội dung</button>':''}
    </div>`;
  }
  h+='<div id="fbList" style="margin-top:14px"></div>';
  el.innerHTML=h;
  const on=(sel,fn)=>{const b=$(sel);if(b)b.onclick=fn;};
  on('#fbImportBtn',()=>$('#fbImportFile').click());
  on('#fbClearBtn',()=>{if(confirm('Xoá toàn bộ danh sách góp ý đang lưu trên máy này?')){FB.save([]);renderFeedbackCard();toast('Đã xoá danh sách góp ý.');}});
  on('#fbRetryBtn',()=>retryFeedback());
  on('#fbExportBtn',fbExport);
  on('#fbCopyBtn',fbCopy);
  const inp=$('#fbImportFile');
  if(inp)inp.addEventListener('change',ev=>{
    const f=ev.target.files[0];if(!f)return;
    const rd=new FileReader();
    rd.onload=()=>{
      try{
        const d=JSON.parse(rd.result);
        if(d.app!=='OnTapCCCM-GopY'||!Array.isArray(d.items))throw new Error('format');
        const list=FB.all(),have=new Set(list.map(i=>i.id));
        let added=0;
        d.items.forEach(i=>{if(i&&i.id&&!have.has(i.id)){list.push(i);have.add(i.id);added++;}});
        list.sort((a,b)=>b.ts-a.ts);FB.save(list);renderFeedbackCard();
        toast(added?('Đã nhập '+added+' góp ý mới.'):'File không có góp ý nào mới.');
      }catch(e){alert('File không đúng định dạng góp ý của app này.');}
      ev.target.value='';
    };
    rd.readAsText(f,'utf-8');
  });
  renderFeedbackList();
  renderOvCard();
}
function renderFeedbackList(){
  const el=$('#fbList');if(!el)return;
  const list=FB.all();
  if(!list.length){el.innerHTML='';return;}
  el.innerHTML=list.map(i=>`<div class="fb-item${i.done?' fb-done':''}">
    <div class="fb-meta">
      <span class="badge b-blue">${esc(i.sname||i.sid)}</span>
      <b>Câu #${i.qid}</b>
      <span>đáp án app <b>${esc(i.cur||'?')})</b> → đề xuất <b>${i.sug?esc(i.sug)+')':'(không nêu)'}</b></span>
      ${isAdmin()?`<span>· ${esc(i.name||i.user||'')}</span>`:''}
      <span>· ${new Date(i.ts).toLocaleString('vi-VN')}</span>
      ${i.sent?(i.unconfirmed?'<span class="badge b-amber">Đã gửi, chưa xác nhận</span>':'<span class="badge b-green">Đã gửi</span>'):(FEEDBACK_URL?'<span class="badge b-amber">Chờ gửi</span>':'<span class="badge b-gray">Lưu trên máy</span>')}
      ${i.done?'<span class="badge b-gray">Đã xử lý</span>':''}
    </div>
    <div class="fb-body">${esc(i.body||'(không có nội dung)')}</div>
    <div class="fb-act">
      ${isAdmin()&&i.sug&&!i.done?`<button class="btn-mini" onclick="fbApply('${i.id}')">✔ Áp thành đáp án ${esc(i.sug)})</button>`:''}
      ${isAdmin()?`<button class="btn-mini" onclick="fbToggleDone('${i.id}')">${i.done?'↩ Bỏ đánh dấu':'☑ Đã xử lý'}</button>`:''}
      <button class="btn-mini" onclick="fbDelete('${i.id}')">🗑️ Xoá</button>
    </div>
  </div>`).join('');
}
function fbToggleDone(fid){
  const list=FB.all(),it=list.find(x=>x.id===fid);if(!it)return;
  it.done=!it.done;FB.save(list);renderFeedbackList();
}
function fbDelete(fid){
  const list=FB.all().filter(x=>x.id!==fid);FB.save(list);renderFeedbackCard();
}
/* admin: áp góp ý thành đáp án của môn tương ứng (ghi vào overrides) */
function fbApply(fid){
  if(!isAdmin())return;
  const it=FB.find(fid);if(!it||!it.sug)return;
  const sub=SUBJECTS.find(s=>s.id===it.sid);
  if(!sub||!DATA[it.sid]){toast('Không tìm thấy môn của góp ý này.');return;}
  const q=DATA[it.sid].questions.find(x=>x.id===it.qid);
  if(!q){toast('Không tìm thấy câu #'+it.qid+' trong môn '+sub.name);return;}
  if(!q.options.some(o=>o.key===it.sug)){toast('Đáp án đề xuất không hợp lệ.');return;}
  if(!confirm(`Đặt đáp án câu #${it.qid} (${sub.name}) thành "${it.sug})"?`))return;
  const ov=LS.get(it.sid+'_overrides',{});
  const oldNote=(ov[it.qid]&&typeof ov[it.qid]==='object'&&ov[it.qid].note)?ov[it.qid].note:(q.answerNote||'');
  ov[it.qid]={a:it.sug,note:(oldNote+'\n\n[Điều chỉnh theo góp ý của '+(it.name||it.user||'người dùng')+']: '+(it.body||'')).trim()};
  LS.set(it.sid+'_overrides',ov);
  if(cur&&cur.id===it.sid){P.overrides=ov;renderLuyen();}
  const list=FB.all(),x=list.find(y=>y.id===fid);if(x)x.done=true;FB.save(list);
  renderFeedbackList();
  toast('Đã đặt đáp án '+it.sug+') cho câu #'+it.qid+' — môn '+sub.name);
}

/* ============ admin: xuất chỉnh sửa đáp án ra file để nạp vào nguồn (12/11/2026) ============
   Chỉnh sửa bằng nút ✎ chỉ nằm trong localStorage của máy đang dùng. Thẻ #ovCard (chỉ admin thấy)
   gom mọi chỉnh sửa KHÁC dữ liệu trong file, xuất ra JSON app:'OnTapCCCM-ChinhSua' để nạp vào
   index.html nguồn bằng _BaoMat\nap-chinh-sua\nap-chinh-sua.pl. Chỉnh sửa đã trùng file thì dọn được. */
function ovSrc(sid,id){
  const Q=(typeof CCHNQLQ!=='undefined'&&CCHNQLQ)||{};
  if(sid==='cchn-luat')return {store:'CCHN',key:'luatQuestions',id:id};
  if(sid==='cchn-chuyenmon')return {store:'CCHN',key:'cmQuestions',id:id};
  if(sid==='cchnqlq-luat'){
    if(((Q.luat&&Q.luat.add)||[]).some(q=>q.id===id))return {store:'CCHNQLQ',key:'luat.add',id:id};
    return {store:'CCHN',key:'luatQuestions',id:id,shared:'cchn-luat'};
  }
  if(sid==='cchnqlq-cm'){
    const m=(Q.cmImport||[]).find(x=>x.newId===id);
    if(m)return {store:'DATA',sid:m.from,id:m.id,via:'cmImport',patched:!!(m.patch&&('answer' in m.patch||'answerNote' in m.patch))};
    return {store:'DATA',sid:'quanlyquy',id:id,shared:'quanlyquy'};
  }
  return {store:'DATA',sid:sid,id:id};
}
function ovCollect(){
  const out={pending:[],same:[],orphan:[]};
  SUBJECTS.forEach(s=>{
    const ov=LS.get(s.id+'_overrides',{})||{};
    const bank=(DATA[s.id]&&DATA[s.id].questions)||[];
    Object.keys(ov).forEach(k=>{
      const v=ov[k],q=bank.find(x=>String(x.id)===k);
      if(!q){out.orphan.push({sid:s.id,key:k});return;}
      const a=(typeof v==='string')?v:((v&&v.a)||q.answer);
      const note=(v&&typeof v==='object'&&v.note)?v.note:null;
      const it={sid:s.id,sname:s.name,qid:q.id,stem:q.stem,fileAnswer:q.answer,fileNote:q.answerNote||'',
        answer:a,note:note,src:ovSrc(s.id,q.id)};
      const same=a===q.answer&&(note===null||note.trim()===(q.answerNote||'').trim());
      (same?out.same:out.pending).push(it);
    });
  });
  return out;
}
function ovExport(){
  if(!isAdmin())return;
  const c=ovCollect();
  if(!c.pending.length){toast('Không có chỉnh sửa nào khác dữ liệu trong file.');return;}
  const data={app:'OnTapCCCM-ChinhSua',version:1,build:(typeof META!=='undefined'?META.build:''),
    exportedAt:new Date().toISOString(),user:AUTH.user,name:AUTH.name,items:c.pending};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download='chinh-sua-dap-an-'+new Date().toISOString().slice(0,10)+'.json';a.click();
  URL.revokeObjectURL(u);toast('Đã xuất '+c.pending.length+' chỉnh sửa ra file.');
}
function ovCleanSame(){
  if(!isAdmin())return;
  const c=ovCollect(),drop=c.same.map(i=>[i.sid,String(i.qid)]).concat(c.orphan.map(i=>[i.sid,i.key]));
  if(!drop.length)return;
  if(!confirm('Xoá '+drop.length+' chỉnh sửa đã trùng dữ liệu trong file (hoặc câu không còn tồn tại)? Đáp án hiển thị không thay đổi.'))return;
  const by={};drop.forEach(([sid,k])=>{(by[sid]=by[sid]||[]).push(k);});
  Object.keys(by).forEach(sid=>{
    const ov=LS.get(sid+'_overrides',{})||{};by[sid].forEach(k=>{delete ov[k];});
    LS.set(sid+'_overrides',ov);
    if(cur&&cur.id===sid&&P)P.overrides=ov;
  });
  renderOvCard();toast('Đã dọn '+drop.length+' chỉnh sửa.');
}
function renderOvCard(){
  const el=$('#ovCard');if(!el)return;
  if(!isAdmin()){el.style.display='none';el.innerHTML='';return;}
  el.style.display='';
  const c=ovCollect(),n=c.pending.length,m=c.same.length+c.orphan.length;
  let h=`<h3 style="margin:0 0 8px">✎ Chỉnh sửa đáp án trên máy này</h3>
  <p style="font-size:13.5px;color:var(--muted);margin:0 0 12px">Đáp án và chú thích sửa bằng nút <b>✎ Sửa đáp án</b> chỉ lưu trên trình duyệt này — máy khác không thấy. Muốn mọi người thấy: bấm <b>Xuất file chỉnh sửa</b> và gửi file để nạp vào bản phát hành mới. Sau khi bản mới lên, bấm <b>Dọn</b> để gỡ các chỉnh sửa đã có trong file.</p>
  <div class="io-row">
    <span class="count-pill">${n} chỉnh sửa chưa có trong file</span>
    ${n?'<button type="button" class="btn btn-pri" id="ovExportBtn">⬇️ Xuất file chỉnh sửa</button>':''}
    ${m?`<button type="button" class="btn btn-ghost" id="ovCleanBtn">🧹 Dọn ${m} chỉnh sửa đã có trong file</button>`:''}
  </div>`;
  if(n)h+='<div style="margin-top:12px">'+c.pending.map(i=>`<div class="fb-item"><div class="fb-meta">
      <span class="badge b-blue">${esc(i.sname)}</span><b>Câu #${i.qid}</b>
      <span>đáp án file <b>${esc(i.fileAnswer)})</b>${i.answer!==i.fileAnswer?` → <b>${esc(i.answer)})</b>`:''}${i.note!==null&&i.note.trim()!==i.fileNote.trim()?' · <span class="badge b-amber">sửa chú thích</span>':''}</span>
    </div><div class="fb-body">${esc(String(i.stem||'').slice(0,140))}${String(i.stem||'').length>140?'…':''}</div></div>`).join('')+'</div>';
  el.innerHTML=h;
  const on=(sel,fn)=>{const b=$(sel);if(b)b.onclick=fn;};
  on('#ovExportBtn',ovExport);on('#ovCleanBtn',ovCleanSame);
}

/* ============ keyboard activation for role=button divs/li ============ */
document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'&&e.key!==' ')return;
  const el=e.target.closest('[data-activate]');
  if(el){e.preventDefault();el.click();}
});

/* ============ giữ lại phiên khi đóng/ẩn tab ============ */
function flushSession(){
  if(!cur||!P)return;
  if(exam)saveExam();else saveProg('session');
}
window.addEventListener('beforeunload',flushSession);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushSession();});

/* ============ chuyển giao diện sáng / tối ============
   - Lựa chọn của người dùng lưu ở localStorage('cccm_theme') -> nhớ giữa các lần mở.
   - Chưa chọn lần nào thì bám theo cài đặt sáng/tối của hệ điều hành. */
var THEME_KEY='cccm_theme';
function currentTheme(){return document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';}
function paintThemeBtn(){
  var b=document.getElementById('themeBtn');if(!b)return;
  var dark=currentTheme()==='dark';
  var ico=b.querySelector('.ico')||b;
  ico.textContent=dark?'☀️':'🌙';
  var lbl=dark?'Chuyển sang giao diện sáng':'Chuyển sang giao diện tối';
  b.title=lbl;b.setAttribute('aria-label',lbl);
}
function setTheme(t,remember){
  document.documentElement.setAttribute('data-theme',t==='dark'?'dark':'light');
  var mt=document.getElementById('metaTheme');if(mt)mt.content=t==='dark'?'#076B33':'#068540';
  if(remember){try{localStorage.setItem(THEME_KEY,t);}catch(e){}}
  paintThemeBtn();
}
function toggleTheme(){
  var next=currentTheme()==='dark'?'light':'dark';
  setTheme(next,true);
  if(typeof toast==='function')toast(next==='dark'?'Đã bật giao diện tối 🌙':'Đã bật giao diện sáng ☀️');
}
(function(){
  var b=document.getElementById('themeBtn');
  if(b)b.addEventListener('click',toggleTheme);
  paintThemeBtn();
  /* chưa chọn thủ công -> đổi theo hệ điều hành ngay khi hệ điều hành đổi */
  if(window.matchMedia){
    var mq=window.matchMedia('(prefers-color-scheme: dark)');
    var onChange=function(e){
      var saved=null;try{saved=localStorage.getItem(THEME_KEY);}catch(err){}
      if(saved!=='light'&&saved!=='dark')setTheme(e.matches?'dark':'light',false);
    };
    if(mq.addEventListener)mq.addEventListener('change',onChange);
    else if(mq.addListener)mq.addListener(onChange);
  }
})();



/* ==================================================================
   MODULE CCHN — chọn kỳ thi (CCCM / CCHN) + các tab riêng của CCHN
   Đặt TRƯỚC phần init. Dùng `var` cho state để tránh lỗi TDZ. Các hàm
   loadProg, renderHome, openSubject, closeSubject, switchTab ở module này là
   định nghĩa DUY NHẤT (bản cũ phía trên đã gỡ khi gộp vào mã nguồn 23/9/2026);
   phần trên vẫn gọi được chúng nhờ hoisting.
   ================================================================== */

var PROGRAMS=[
  {id:'cccm',icon:'🎓',cls:'',name:'Chứng chỉ chuyên môn (CCCM)',
   sub:'Các môn thi chứng chỉ chuyên môn — UBCKNN / SRTC',
   facts:['9 môn học riêng biệt','Ngân hàng câu hỏi lớn nhất','Kèm chương lý thuyết từng môn']},
  {id:'cchn',icon:'📜',cls:'is-cchn',name:'Chứng chỉ hành nghề Môi giới chứng khoán',
   sub:'Thi sát hạch cấp chứng chỉ hành nghề Môi giới chứng khoán (CCHN MG)',
   facts:['2 bài thi: Luật và Chuyên môn (Môi giới & Phân tích)','Mỗi bài 35 câu / 60 phút','Thêm tab Mốc số, Công thức, Review đề thi']},
  {id:'cchnqlq',icon:'💼',cls:'is-qlq',name:'Chứng chỉ hành nghề Quản lý Quỹ',
   sub:'Thi sát hạch cấp chứng chỉ hành nghề Quản lý quỹ (CCHN QLQ)',
   facts:['2 bài thi: Luật và Chuyên môn Quản lý quỹ','Mỗi bài 35 câu / 60 phút','Tab Công thức QLQ, Review đề thi 04/2026']}
];
/* bản online: chỉ giữ kỳ thi tài khoản được mở (ngân hàng câu hỏi cũng chỉ tải phần của các kỳ thi này) */
if (Array.isArray(__PR.programs)) PROGRAMS = PROGRAMS.filter(function(p){ return __PR.programs.indexOf(p.id) >= 0; });
var curProgram=null;

/* mọi môn cũ thuộc chương trình CCCM */
SUBJECTS.forEach(function(s){ if(!s.program) s.program='cccm'; if(!s.tabs) s.tabs=['hoc','luyen','thi','tiendo']; });

/* ---- dữ liệu CCHN (chèn ở bước build; để rỗng thì app vẫn chạy) ---- */
var CCHN=(typeof CCHN_DATA!=='undefined')?CCHN_DATA:{};
function _cchn(k,d){ return (CCHN && CCHN[k]) ? CCHN[k] : d; }

SUBJECTS.push(
  {id:'cchn-luat',program:'cchn',icon:'⚖️',name:'CCHN Môi giới · Pháp luật về chứng khoán',
   tabs:['hoc','luyen','thi','mocso','reviewde','tiendo']},
  {id:'cchn-chuyenmon',program:'cchn',icon:'📈',name:'CCHN Môi giới · Chuyên môn (Môi giới & Phân tích)',
   tabs:['luyen','thi','mocso','congthuc','reviewde','tiendo']}
);
DATA['cchn-luat']={
  questions:_cchn('luatQuestions',[]), chapters:_cchn('luatChapters',[]),
  marks:_cchn('luatMarks',[]), formulas:[], review:_cchn('review',null)
};
DATA['cchn-chuyenmon']={
  questions:_cchn('cmQuestions',[]), chapters:_cchn('cmChapters',[]),
  marks:_cchn('cmMarks',[]), formulas:_cchn('formulas',[]), review:_cchn('review',null)
};

/* ---- Kỳ thi CCHN QUẢN LÝ QUỸ (07/10/2026) ----
   Dữ liệu riêng ở CCHNQLQ_DATA (khai báo ngay sau CCHN_DATA).
   - Bài Luật: bộ RIÊNG = bộ CCHN Luật (bỏ các chủ đề chỉ thuộc Môi giới, xem excludeTopics) + câu mới (luat.add)
   - Bài Chuyên môn: toàn bộ môn CCCM "Quản lý quỹ & Danh mục đầu tư" + bài tập liên môn (cmImport)
   Câu được SAO CHÉP lúc mở app, nên sửa câu ở môn gốc thì kỳ thi này tự cập nhật theo. */
var CCHNQLQ=(typeof CCHNQLQ_DATA!=='undefined')?CCHNQLQ_DATA:{};
(function(){
  function clone(x){ return JSON.parse(JSON.stringify(x)); }
  function bank(sid){ return (DATA[sid]&&DATA[sid].questions)||[]; }
  if(!CCHNQLQ.luat) return;
  SUBJECTS.push(
    {id:'cchnqlq-luat',program:'cchnqlq',icon:'⚖️',name:'CCHN Quản lý quỹ · Pháp luật (quỹ, CTQLQ, chào bán…)',
     tabs:['hoc','luyen','thi','mocso','reviewde','tiendo']},
    {id:'cchnqlq-cm',program:'cchnqlq',icon:'💼',name:'CCHN Quản lý quỹ · Chuyên môn Quản lý quỹ',folder:'7. QUẢN LÝ QUỸ',
     tabs:['hoc','luyen','thi','congthuc','reviewde','tiendo']}
  );
  var L=CCHNQLQ.luat, luatQ=bank('cchn-luat').filter(function(q){
    return (L.excludeTopics||[]).indexOf(q.topic)<0 || (L.keepIds||[]).indexOf(q.id)>=0;
  }).map(clone);
  (L.add||[]).forEach(function(q){ luatQ.push(Object.assign({verified:false,suspect:false,confidence:'high',legalCheck:false,sources:['Đề CCHN QLQ 04/2026'],origNum:null},q)); });
  DATA['cchnqlq-luat']={
    questions:luatQ, chapters:(DATA['cchn-luat']||{}).chapters||[],
    marks:(CCHNQLQ.marksExtra||[]).concat((DATA['cchn-luat']||{}).marks||[]), formulas:[], review:CCHNQLQ.review||null
  };
  var cmQ=bank('quanlyquy').map(clone);
  (CCHNQLQ.cmImport||[]).forEach(function(m){
    var src=bank(m.from).find(function(x){return x.id===m.id});
    if(!src){ console.warn('CCHN QLQ: không thấy câu nguồn',m.from,m.id); return; }
    cmQ.push(Object.assign(clone(src),{id:m.newId,topic:m.topic,sources:[m.label+' #'+m.id]},m.patch||{}));
  });
  DATA['cchnqlq-cm']={
    questions:cmQ, chapters:(DATA.quanlyquy||{}).chapters||[],
    marks:[], formulas:CCHNQLQ.formulas||[], review:CCHNQLQ.review||null
  };
})();


/* ---- tiến độ: thêm khoá 'marks' (mốc số đã thuộc) ---- */
if(PROG_KEYS.indexOf('marks')<0) PROG_KEYS.push('marks');
function loadProg(sid){
  return {
    history:LS.get(sid+'_history',[]),
    stats:LS.get(sid+'_stats',{}),
    overrides:LS.get(sid+'_overrides',{}),
    bookmarks:LS.get(sid+'_bookmarks',[]),
    resume:LS.get(sid+'_resume',null),
    session:LS.get(sid+'_session',null),
    marks:LS.get(sid+'_marks',[])
  };
}

/* ================= MÀN CHỌN KỲ THI ================= */
function progStats(pid){
  var q=0,c=0,n=0;
  SUBJECTS.filter(function(s){return s.program===pid}).forEach(function(s){
    var d=DATA[s.id]; if(!d) return;
    n++; q+=(d.questions||[]).length; c+=(d.chapters||[]).length;
  });
  return {subjects:n,questions:q,chapters:c};
}
function renderPrograms(){
  $('#progGrid').innerHTML=PROGRAMS.map(function(p){
    var st=progStats(p.id);
    var ready=st.questions>0;
    return '<div class="progcard '+p.cls+'" role="button" tabindex="0" data-activate onclick="openProgram(\''+p.id+'\')">'
      +'<div class="pc-ico">'+p.icon+'</div>'
      +'<h3>'+esc(p.name)+'</h3>'
      +'<div class="pc-sub">'+esc(p.sub)+'</div>'
      +'<div class="pc-facts">'+p.facts.map(function(f){return '• '+esc(f)}).join('<br>')+'</div>'
      +'<div class="pc-facts" style="margin-top:10px;color:var(--vds-text-primary)">'
        +'🗂️ <b>'+st.subjects+'</b> môn &nbsp;·&nbsp; 📚 <b>'+st.questions+'</b> câu'
        +(st.chapters?' &nbsp;·&nbsp; 📖 <b>'+st.chapters+'</b> chương':'')+'</div>'
      +'<div class="pc-go">'+(ready?'Bắt đầu ôn →':'Đang cập nhật nội dung →')+'</div>'
      +'</div>';
  }).join('');
  $('#homeStripe').innerHTML='<span>🎯 <b>'+PROGRAMS.length+'</b> kỳ thi</span>'
    +'<span>📚 <b>'+PROGRAMS.reduce(function(a,p){return a+progStats(p.id).questions},0)+'</b> câu hỏi</span>'
    +'<span>🛠️ Cập nhật: <b>'+META.build+'</b></span>'
    +(AUTH.user?'<span>👤 <b>'+esc(AUTH.name||AUTH.user)+'</b>'+(isAdmin()?' · quản trị':'')+'</span>':'');
  renderFeedbackCard();
}
function openProgram(pid){
  curProgram=PROGRAMS.find(function(p){return p.id===pid})||null;
  try{LS.set('lastProgram',pid);}catch(e){}
  $('#programs').style.display='none';
  $('#subject').style.display='none';
  $('#home').style.display='block';
  document.body.classList.add('hdr-compact');
  renderHome();
  window.scrollTo({top:0,behavior:'smooth'});
  syncRoute(true);
}
function backToPrograms(){
  curProgram=null;
  document.body.classList.remove('hdr-compact');
  try{LS.del('lastProgram');}catch(e){}
  $('#home').style.display='none';
  $('#subject').style.display='none';
  $('#programs').style.display='block';
  renderPrograms();
  window.scrollTo({top:0,behavior:'smooth'});
  syncRoute(false);
}

/* ================= MÀN CHỌN MÔN (lọc theo kỳ thi) ================= */
function renderHome(){
  if(!curProgram){ if($('#progGrid')) renderPrograms(); return; }
  var list=SUBJECTS.filter(function(s){return s.program===curProgram.id});
  var totQ=0,totC=0;
  $('#subGrid').innerHTML=list.map(function(s){
    var d=DATA[s.id]||{questions:[],chapters:[]};
    var nq=(d.questions||[]).length, nc=(d.chapters||[]).length; totQ+=nq; totC+=nc;
    var pr=subjProgSummary(s.id), rs=LS.get(s.id+'_resume',null);
    var verified=(d.questions||[]).filter(function(q){return q.verified}).length;
    if(!nq){
      return '<div class="subj" style="opacity:.6;cursor:default;border-left-color:var(--vds-text-tertiary)">'
        +'<div class="icon">'+s.icon+'</div><h3>'+esc(s.name)+'</h3>'
        +'<div class="meta"><span class="badge b-gray">Đang cập nhật nội dung</span></div></div>';
    }
    return '<div class="subj" role="button" tabindex="0" data-activate onclick="openSubject(\''+s.id+'\')">'
      +'<div class="icon">'+s.icon+'</div><h3>'+esc(s.name)+'</h3>'
      +'<div class="meta">📚 '+nq+' câu hỏi • 📖 '+nc+' chương'
      +(s.aiBank?'<br><span class="badge b-amber">Đề biên soạn từ slide</span>':'')+'</div>'
      +'<div class="prog-line">'+(pr.attempts?'🏆 Cao nhất <b>'+pr.best+'%</b> • '+pr.attempts+' lượt thi • '+pr.practiced+' câu đã luyện':pr.practiced?'📝 '+pr.practiced+' câu đã luyện • chưa thi thử':'<span style="color:var(--muted)">Chưa bắt đầu</span>')+'</div>'
      +(rs?'<div class="resume-line">⏱ Dừng ở câu <b>#'+rs.qid+'</b> · '+timeAgo(rs.ts)+'<button class="btn-resume" onclick="event.stopPropagation();resumeStudy(\''+s.id+'\')">▶ Học tiếp</button></div>':'')
      +'</div>';
  }).join('');
  var cr=$('#homeCrumb');
  if(cr) cr.innerHTML='<button class="backbtn" style="margin:0" onclick="goUp(backToPrograms,0)">← Chọn kỳ thi khác</button>'
    +'<span class="sep">/</span><b>'+esc(curProgram.name)+'</b>';
  $('#homeStripe').innerHTML='<span>🗂️ <b>'+list.length+'</b> môn học</span>'
    +'<span>📚 <b>'+totQ+'</b> câu hỏi</span>'
    +'<span>📖 <b>'+totC+'</b> chương lý thuyết</span>'
    +'<span>🛠️ Cập nhật: <b>'+META.build+'</b></span>'
    +(AUTH.user?'<span>👤 <b>'+esc(AUTH.name||AUTH.user)+'</b>'+(isAdmin()?' · quản trị':'')+'</span>':'');
  var da=$('#discAct');
  if(da)da.innerHTML=isAdmin()?'Bạn có thể tự sửa đáp án trong app.'
    :'Nếu thấy đáp án chưa đúng, hãy bấm <b>💬 Góp ý đáp án</b> dưới câu hỏi để gửi người quản trị.';
  applyDisc();
  renderFeedbackCard();
}
/* banner "Lưu ý về đáp án": đã bấm Đã hiểu thì lần sau chỉ hiện 1 dòng (nhớ theo tài khoản) */
function applyDisc(){var d=$('#disc');if(d)d.classList.toggle('collapsed',!!LS.get('discCollapsed',false));}
function discToggle(collapse){LS.set('discCollapsed',!!collapse);applyDisc();}
/* phương án đều ngắn (4 phương án, mỗi cái <= 34 ký tự) -> xếp 2 cột trên màn rộng */
function optsCls(q){
  var o=q.options||[];
  return (o.length===4&&o.every(function(x){return (x.text||'').length<=34&&(x.text||'').indexOf('\n')<0}))?' opts-2':'';
}
/* thanh tab trên điện thoại cuộn ngang: làm mờ mép còn tab bị che */
function updTabFade(){
  var t=$('#tabs');if(!t)return;
  t.classList.toggle('fade-l',t.scrollLeft>4);
  t.classList.toggle('fade-r',t.scrollLeft+t.clientWidth<t.scrollWidth-4);
}

/* ================= MỞ MÔN: dựng tab động ================= */
var TAB_LBL={hoc:'📖 Khái niệm',luyen:'📝 Luyện đề',thi:'🎯 Thi thử',
             mocso:'🔢 Mốc số',congthuc:'🧮 Công thức',reviewde:'📌 Review đề',tiendo:'📊 Tiến độ'};
function buildTabs(){
  var tabs=(cur&&cur.tabs)?cur.tabs:['hoc','luyen','thi','tiendo'];
  var nav=$('#tabs');
  nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Các phần của môn học');
  nav.innerHTML=tabs.map(function(t,i){
    var l=TAB_LBL[t],k=l.indexOf(' ');   /* "📖 Khái niệm" -> biểu tượng + nhãn (ĐT xếp chồng 2 dòng) */
    return '<button type="button" role="tab" data-tab="'+t+'" aria-controls="'+t+'" aria-selected="'+(i===0)+'"'+(i===0?' class="active"':'')+'>'
      +'<span class="ti" aria-hidden="true">'+l.slice(0,k)+'</span><span class="tl">'+l.slice(k+1)+'</span></button>';
  }).join('');
  $$('#tabs button').forEach(function(b){
    b.onclick=function(){ switchTab(b.dataset.tab); window.scrollTo({top:0,behavior:'smooth'}); };
  });
  if(!nav._fadeBound){nav.addEventListener('scroll',updTabFade,{passive:true});window.addEventListener('resize',updTabFade);nav._fadeBound=true;}
  nav.scrollLeft=0;setTimeout(updTabFade,0);
  $$('#subject .panel').forEach(function(p){p.setAttribute('role','tabpanel');});
  return tabs;
}
/* mở môn = 1 bước điều hướng (Back quay về danh sách môn). Các lệnh chuyển tab/mở chương
   chạy bên trong khi khôi phục phiên không được tự ghi lịch sử -> giữ _navHold trong lúc mở. */
function openSubject(sid){
  _navHold++;
  try{ _openSubject(sid); } finally{ _navHold--; }
  syncRoute(true);
}
function _openSubject(sid){
  cur=SUBJECTS.find(function(s){return s.id===sid});
  if(!curProgram) curProgram=PROGRAMS.find(function(p){return p.id===cur.program})||null;
  var d=DATA[sid];
  DB=d.questions||[]; CHAPTERS=d.chapters||[]; P=loadProg(sid);
  _jumpedOnce=false;
  $('#programs').style.display='none';
  $('#home').style.display='none';
  $('#subject').style.display='block';
  document.body.classList.add('hdr-compact');
  $('#subjTitle').textContent=cur.icon+' '+cur.name;
  $('#aiBankNote').innerHTML=cur.aiBank?'<div class="disclaimer" style="margin-top:6px"><span>🤖</span><div>Môn này <b>không có bộ đề ôn tập gốc</b> — câu hỏi được biên soạn từ slide bài giảng và quy định pháp luật hiện hành. Chỉ dùng để tự kiểm tra kiến thức, cần đối chiếu tài liệu gốc.</div></div>':'';
  var tabs=buildTabs();
  var s=sess();
  renderStripe();
  initLuyenFilters();
  applyLuyenFilters(s.luyen.filters);
  luyenShown=Math.max(0,s.luyen.shown||0);
  oneSetMode(oneDefault(),true);   /* Danh sách / Từng câu theo lựa chọn đã nhớ */
  renderLuyen();
  renderChapters();
  if(s.chapter!=null&&CHAPTERS.some(function(c){return c.chapter===s.chapter}))openChapter(s.chapter,true);
  resetExamView(true);
  renderProgress();
  if(tabs.indexOf('mocso')>=0) renderMocSo();
  if(tabs.indexOf('congthuc')>=0) renderCongThuc();
  if(tabs.indexOf('reviewde')>=0) renderReviewDe();
  /* CCHN thi 35 câu / 60 phút — đúng định dạng đề thật */
  var isC=/^cchn/.test(cur.program);
  var n=isC?Math.min(35,DB.length):Math.min(50,Math.max(5,DB.length));
  $('#exNum').value=n; if(isC){ $('#exMin').value=60; $('#exPass').value=70; }
  window.scrollTo({top:0,behavior:'smooth'});
  switchTab(tabs.indexOf(s.tab)>=0?s.tab:tabs[0]);
}
function closeSubject(){
  if(exam){saveExam();toast('Đã lưu bài thi đang làm — vào lại môn này để làm tiếp.');}
  if(cur&&P)saveProg('session');
  if(examTimer)clearInterval(examTimer);
  examTimer=null;exam=null;setExamMode(false);
  cur=null;P=null;oneSyncBody();
  $('#subject').style.display='none';
  $('#home').style.display='block';
  renderHome();window.scrollTo({top:0,behavior:'smooth'});
  syncRoute(false);
}
function switchTab(tab){
  $$('#tabs button').forEach(function(x){var on=x.dataset.tab===tab;x.classList.toggle('active',on);x.setAttribute('aria-selected',on?'true':'false');
    /* ĐT: tab đang chọn bị khuất bên phải -> cuộn thanh tab cho thấy (chỉ cuộn ngang, không đụng trang) */
    if(on){var n=x.parentElement;if(x.offsetLeft+x.offsetWidth>n.scrollLeft+n.clientWidth||x.offsetLeft<n.scrollLeft)n.scrollLeft=x.offsetLeft-12;}});
  updTabFade();
  $$('#subject .panel').forEach(function(p){p.classList.remove('show')});
  var el=$('#'+tab); if(el)el.classList.add('show');
  if(cur&&P){sess().tab=tab;saveSession();}
  if(tab==='tiendo')renderProgress();
  if(tab==='thi')renderExamResumeBar();
  if(tab==='mocso')renderMocSo();
  if(tab==='congthuc')renderCongThuc();
  if(tab==='reviewde')renderReviewDe();
  if(tab==='luyen'){var first=!_jumpedOnce;_jumpedOnce=true;setTimeout(function(){jumpToLast(first)},80);}
  oneSyncBody();
  syncRoute(false);
}

/* ================= ĐIỀU HƯỚNG THEO ĐỊA CHỈ (#/...) =================
   #/                    chọn kỳ thi          #/cccm/coban/luyen   môn + tab
   #/cccm                danh sách môn        #/cccm/coban/hoc/3   chương 3 (tab Khái niệm)
   - Nút Back của điện thoại / trình duyệt quay lại cấp trước; F5 giữ nguyên màn đang xem.
   - Mở kỳ thi / môn / chương = thêm 1 mục lịch sử; đổi tab = thay mục hiện tại (Back không lùi qua từng tab).
   - Nút "← ..." trong app: nếu mục hiện tại do app thêm (state.up) thì history.back(), để lịch sử không phình.
   - file:// không cho pushState thì lùi về location.hash (vẫn chạy, chỉ kém gọn). */
var _routing=false,_navHold=0,_routeReady=false;
function currentHash(){
  if(cur){
    var s=sess(),t=(cur.tabs||[]).indexOf(s.tab)>=0?s.tab:(cur.tabs||['hoc'])[0];
    return '#/'+cur.program+'/'+cur.id+'/'+t+(t==='hoc'&&s.chapter!=null?'/'+s.chapter:'');
  }
  if(curProgram&&$('#home').style.display!=='none')return '#/'+curProgram.id;
  return '#/';
}
/* Chuỗi cấp màn hình dẫn tới 1 địa chỉ: #/ → #/kỳ-thi → #/kỳ-thi/môn/tab → #/kỳ-thi/môn/hoc/chương (cấp 0 → 3).
   Phải khớp với currentHash() ở trên. */
function routeChain(h){
  var p=(h||'').replace(/^#\/?/,'').split('/').filter(Boolean),c=['#/'];
  if(p[0])c.push('#/'+p[0]);
  if(p[0]&&p[1]&&p[2])c.push('#/'+p.slice(0,3).join('/'));
  if(p[0]&&p[1]&&p[2]==='hoc'&&p[3]!=null)c.push('#/'+p.slice(0,4).join('/'));
  return c;
}
function routeDepth(h){return routeChain(h).length-1;}
function syncRoute(push){
  if(_routing||_navHold||!_routeReady)return;
  var h=currentHash(),here=location.hash||'#/';if(here===h)return;
  try{
    if(push){
      /* Thêm đủ từng cấp còn thiếu giữa màn đang đứng và màn mới, mỗi cấp 1 mục lịch sử
         (vd vào môn mà app tự mở lại chương đang đọc: thêm cả "danh sách chương" lẫn "chương").
         n = số bước có thể lùi mà vẫn rơi đúng vào màn cha. */
      var chain=routeChain(h),i=chain.indexOf(here),st=history.state||{},n;
      if(i<0){n=-1;i=chain.length>1?0:-1;}   /* màn đang đứng không phải cấp cha của màn mới */
      else n=st.up?(st.n==null?1:st.n):0;
      for(var k=i+1;k<chain.length;k++)history.pushState({app:1,up:1,n:++n},'',chain[k]);
    }else{
      /* đổi tab: giữ nguyên thông tin lùi; đổi sang cấp khác: mục này không còn lùi theo cấp được */
      var keep=routeDepth(h)===routeDepth(here)?(history.state||{}):{};
      history.replaceState(Object.assign({},keep,{app:1}),'',h);
    }
  }catch(e){try{if(push)location.hash=h;else location.replace(h);}catch(e2){}}
}
/* toDepth = cấp của màn đích: 0 chọn kỳ thi, 1 danh sách môn, 2 trong môn */
function goUp(fallback,toDepth){
  var st=history.state||{},d=routeDepth(location.hash);
  var k=d-(toDepth==null?d-1:toDepth);
  if(!_routing&&_routeReady&&st.up&&k>0&&k<=(st.n==null?1:st.n))history.go(-k);
  else fallback();
}
function parseRoute(){
  var p=(location.hash||'').replace(/^#\/?/,'').split('/').filter(Boolean);
  return {prog:p[0]||'',sid:p[1]||'',tab:p[2]||'',ch:p[3]!=null&&p[3]!==''?+p[3]:null};
}
function applyRoute(){
  var r=parseRoute();
  var prog=PROGRAMS.find(function(p){return p.id===r.prog})||null;
  var subj=prog&&r.sid?SUBJECTS.find(function(s){return s.id===r.sid&&s.program===prog.id&&DATA[s.id]&&(DATA[s.id].questions||[]).length}):null;
  _routing=true;
  try{
    if($('#modalHost').innerHTML)closeModal();
    if(!prog){
      if(cur)closeSubject();
      if(curProgram||$('#programs').style.display==='none')backToPrograms();
    }else if(!subj){
      if(cur)closeSubject();
      if(!curProgram||curProgram.id!==prog.id||$('#home').style.display==='none')openProgram(prog.id);
    }else{
      if(!cur||cur.id!==subj.id){curProgram=prog;openSubject(subj.id);}
      if(r.tab&&(cur.tabs||[]).indexOf(r.tab)>=0&&sess().tab!==r.tab)switchTab(r.tab);
      if(sess().tab==='hoc'){
        var open=sess().chapter;
        if(r.ch!=null&&CHAPTERS.some(function(c){return c.chapter===r.ch})){if(open!==r.ch)openChapter(r.ch);}
        else if(open!=null)closeChapter();
      }
    }
  }finally{_routing=false;}
  syncRoute(false);   /* địa chỉ lạ/không hợp lệ -> sửa lại cho khớp màn đang hiện */
}

/* ================= TAB: MỐC SỐ ================= */
var _mkMasked=true;
function markId(gi,ii){return gi+':'+ii;}
function renderMocSo(){
  var wrap=$('#mkWrap'); if(!wrap||!cur)return;
  var groups=(DATA[cur.id]&&DATA[cur.id].marks)||[];
  if(!groups.length){ wrap.innerHTML='<div class="card"><p style="margin:0;color:var(--muted)">Chưa có dữ liệu mốc số cho môn này.</p></div>'; $('#mkCount').textContent=''; return; }
  var known=P.marks||[], tot=0, done=0, navs=[];
  var body=groups.map(function(g,gi){
    var gt=0,gd=0;
    var items=(g.items||[]).map(function(it,ii){
        tot++;gt++; var id=markId(gi,ii); var ok=known.indexOf(id)>=0; if(ok){done++;gd++;}
        var val=esc(String(it.value||''))+(it.unit?' '+esc(it.unit):'');
        return '<div class="mk'+(_mkMasked&&!ok?' masked':'')+(ok?' ok':'')+'" data-mk="'+id+'">'
          +'<div class="mk-l">'+esc(it.label)+'</div>'
          +'<div class="mk-v" onclick="toggleMask(this)">'+val+'</div>'
          +(it.basis?'<div class="mk-b">📘 '+esc(it.basis)+'</div>':'')
          +(it.trap?'<div class="mk-trap">⚠️ Hay nhầm: '+esc(it.trap)+'</div>':'')
          +'<div><label style="font-size:11.5px;color:var(--muted);cursor:pointer;display:inline-flex;gap:5px;align-items:center">'
            +'<input type="checkbox" '+(ok?'checked':'')+' onchange="toggleKnown(\''+id+'\',this)"> đã thuộc</label></div>'
          +'</div>';
      }).join('');
    /* mục lục nhóm: bấm để nhảy tới nhóm, hiện số đã thuộc / tổng */
    navs.push('<button type="button" data-g="'+gi+'" class="'+(gd===gt?'all-ok':'')+'" title="'+esc(g.group).replace(/"/g,'&quot;')+'" onclick="mkJump('+gi+')">'
      +'<span class="lb">'+esc(g.group)+'</span><span class="n">'+gd+'/'+gt+'</span></button>');
    return '<div class="mk-group'+(gd===gt?' all-ok':'')+'" id="mkg-'+gi+'"><h3>'+esc(g.group)+'</h3><div class="mk-grid">'+items+'</div></div>';
  }).join('');
  wrap.innerHTML=(groups.length>1?'<nav class="mk-nav" aria-label="Nhóm mốc số">'+navs.join('')+'</nav>':'')+body
    +'<div class="empty mk-alldone">🎉 Bạn đã thuộc hết các mốc số của môn này.</div>';
  wrap.classList.toggle('todo-only',_mkTodo);wrap.classList.toggle('all-done',tot>0&&done===tot);
  var cb=$('#mkTodo');if(cb)cb.checked=_mkTodo;
  $('#mkCount').textContent='Đã thuộc '+done+'/'+tot;
}
/* ---- Mốc số: lọc "chưa thuộc" + nhảy theo nhóm ---- */
var _mkTodo=false;
function mkTodoToggle(on){_mkTodo=!!on;var w=$('#mkWrap');if(w)w.classList.toggle('todo-only',_mkTodo);}
function mkJump(gi){
  var g=$('#mkg-'+gi);if(!g)return;
  g.scrollIntoView({behavior:'smooth',block:'start'});
  /* dự phòng như resumeJump: trình duyệt không cuộn mượt (reduced-motion...) thì nhảy thẳng */
  setTimeout(function(){var r=g.getBoundingClientRect();if(r.top<0||r.top>window.innerHeight*0.4)g.scrollIntoView({block:'start'});},700);
}
function mkSyncGroup(c){   /* cập nhật nhóm + mục lục sau khi tick "đã thuộc" */
  var g=c&&c.closest('.mk-group');if(!g)return;
  var tt=g.querySelectorAll('.mk').length,dd=g.querySelectorAll('.mk.ok').length;
  g.classList.toggle('all-ok',dd===tt);
  var nb=document.querySelector('.mk-nav button[data-g="'+g.id.replace('mkg-','')+'"]');
  if(nb){nb.classList.toggle('all-ok',dd===tt);var n=nb.querySelector('.n');if(n)n.textContent=dd+'/'+tt;}
  var w=$('#mkWrap');if(w)w.classList.toggle('all-done',!w.querySelector('.mk:not(.ok)'));
}
function toggleMask(el){ var c=el.closest('.mk'); if(c)c.classList.toggle('masked'); }
function toggleKnown(id,cb){
  if(!P.marks)P.marks=[];
  var i=P.marks.indexOf(id);
  if(cb.checked){ if(i<0)P.marks.push(id); } else if(i>=0) P.marks.splice(i,1);
  saveProg('marks');
  var c=cb.closest('.mk'); if(c){ c.classList.toggle('ok',cb.checked); if(cb.checked)c.classList.remove('masked'); mkSyncGroup(c); }
  var groups=(DATA[cur.id]&&DATA[cur.id].marks)||[];
  var tot=groups.reduce(function(a,g){return a+(g.items||[]).length},0);
  $('#mkCount').textContent='Đã thuộc '+P.marks.length+'/'+tot;
}

/* ================= GHI CHÚ DÀI -> TỪNG Ý (tab Review đề, Công thức, lời giải thích đáp án) =================
   Không sửa dữ liệu, chỉ tách lúc hiển thị:
   - dấu xuống dòng có sẵn trong dữ liệu luôn được giữ (muốn tự ngắt dòng thì chèn \n);
   - xuống dòng sau mỗi câu (. ! ? …) nằm ngoài ngoặc đơn / ngoặc kép “ ”, khi câu sau mở đầu
     bằng chữ HOA, dấu “ hoặc mục (a)/(1); riêng "1." đầu mục thì không ngắt;
   - câu liệt kê dài -> dòng dẫn + gạch đầu dòng: "Dẫn: ý; ý; ý", "(1) …; (2) …",
     "… là: “A” / “B” / “C”", "…: dòng 5 (…), dòng 10 (…), …";
   - nhãn IN HOA đầu dòng (LƯU Ý:, KẾT LUẬN:, NGÀY LÀM VIỆC (…):) và dòng tiêu đề in hoa in đậm.
   Không dùng \p{..} trong regex để máy/trình duyệt cũ vẫn chạy. */
var NOTE_OPEN={'“':'”','"':'"','(':')','[':']'}, NOTE_ENUM=/^\((?:\d{1,2}|[a-zđ]{1,2})\)\s/, NOTE_END='.!?…';
function _nCaps(s){ var i,c,n=0,u=0; for(i=0;i<s.length;i++){ c=s.charAt(i); if(c.toLowerCase()!==c.toUpperCase()){ n++; if(c===c.toUpperCase())u++; } } return [n,u]; }
function _nMask(s){ /* true = ký tự nằm ngoài mọi ngoặc / ngoặc kép (“ ” hoặc " ") */
  var st=[],m=[],i,c;
  for(i=0;i<s.length;i++){ c=s.charAt(i);
    if(st.length&&c===st[st.length-1]){ st.pop(); m[i]=!st.length; }   /* đóng trước: " vừa mở vừa đóng */
    else if(NOTE_OPEN[c]){ m[i]=false; st.push(NOTE_OPEN[c]); }
    else m[i]=!st.length; }
  return m; }
function _nIdx(s,sub,last){ var m=_nMask(s),r=-1,i;
  for(i=0;i+sub.length<=s.length;i++) if(m[i]&&s.substr(i,sub.length)===sub){ if(!last)return i; r=i; }
  return r; }
function _nParts(s,sep,keep){ var m=_nMask(s),out=[],from=0,i,t;
  for(i=0;i+sep.length<=s.length;i++) if(m[i]&&s.substr(i,sep.length)===sep){
    t=s.slice(from,keep?i+sep.length:i).trim(); if(t)out.push(t); from=i+sep.length; i+=sep.length-1; }
  t=s.slice(from).trim(); if(t)out.push(t); return out; }
function _nStart(s,j){ var c=s.charAt(j);
  if(!c)return false;
  if(c==='“'||c==='"')return true;
  if(c==='(')return NOTE_ENUM.test(s.slice(j));
  return c.toLowerCase()!==c.toUpperCase()&&c===c.toUpperCase(); }
function _nSentences(p){ var m=_nMask(p),out=[],from=0,i,j,c,seg;
  for(i=0;i<p.length;i++){
    if(!m[i])continue; c=p.charAt(i);
    if(!(NOTE_END.indexOf(c)>=0||((c==='”'||c==='"'||c===')')&&NOTE_END.indexOf(p.charAt(i-1))>=0)))continue;
    for(j=i+1;j<p.length&&/\s/.test(p.charAt(j));j++);
    if(j===i+1||!_nStart(p,j))continue;
    seg=p.slice(from,i+1).trim();
    if(/^(?:\d{1,3}|[IVX]{1,5})\.$/.test(seg))continue;
    out.push(seg); from=j; }
  seg=p.slice(from).trim(); if(seg)out.push(seg); return out; }
function _nList(sen){
  var ci=_nIdx(sen,': ',false),lead=null,body=sen,parts=null,semi,x,k;
  if(ci>0&&_nIdx(sen.slice(0,ci),';',false)<0){ lead=sen.slice(0,ci+1).trim(); body=sen.slice(ci+1).trim(); }
  semi=_nParts(body,';',true);
  if(semi.length>=2&&semi.slice(1).every(function(t){return NOTE_ENUM.test(t);})) parts=semi;
  else if(semi.length>=3&&sen.length>=100) parts=semi;
  else if(lead&&sen.length>=160&&(x=_nParts(body,' / ',false)).length>=3) parts=x;
  else if(lead&&sen.length>=250&&(x=_nParts(body,',',true)).length>=4
          &&x.filter(function(t){return /\)[,.;]?$/.test(t);}).length>=x.length*0.75) parts=x;
  if(!parts)return null;
  if(lead&&!NOTE_ENUM.test(parts[0])&&(k=_nIdx(parts[0],' — ',true))>0){
    lead+=' '+parts[0].slice(0,k+2).trim(); parts[0]=parts[0].slice(k+3).trim(); }
  return {t:lead,sub:parts}; }
function _nBold(t){
  var cp=_nCaps(t),m,w=t.split(/\s+/),i,fw=null;
  for(i=0;i<w.length&&!fw;i++) if(_nCaps(w[i])[0]) fw=_nCaps(w[i]);   /* từ đầu tiên có chữ cái */
  if(fw&&fw[0]>=2&&fw[1]===fw[0]&&cp[0]>=8&&cp[1]>=cp[0]*0.7&&t.length<=180) return '<b>'+esc(t)+'</b>';
  m=t.match(/^([^\s:()“”]+(?: [^\s:()“”]+){0,8})(?: \([^()]*\))?:(?:\s|$)/);
  if(m){ cp=_nCaps(m[1]); if(cp[0]>=3&&cp[1]===cp[0]) return '<b>'+esc(m[1])+'</b>'+esc(t.slice(m[1].length)); }
  return esc(t); }
/* mode 'vars' (danh sách biến của công thức): mỗi "tên: nghĩa;" một dòng, không in đậm */
function fmtNote(text,mode){
  var rows=[],vars=mode==='vars',fx=vars?esc:_nBold;
  String(text==null?'':text).split(/\n+/).forEach(function(par){
    par=par.trim(); if(!par)return;
    _nSentences(par).forEach(function(s){
      if(vars){ var ps=_nParts(s,';',true);
        if(ps.length>=2&&ps.filter(function(t){return _nIdx(t,': ',false)>0;}).length>=ps.length*0.6) ps.forEach(function(t){rows.push({t:t,sub:[]});});
        else rows.push({t:s,sub:[]});
        return; }
      rows.push(_nList(s)||{t:s,sub:[]}); });
  });
  if(rows.length===1&&!rows[0].sub.length) return fx(rows[0].t);
  return rows.map(function(r){
    return (r.t!==null?'<div class="nl">'+fx(r.t)+'</div>':'')
      +(r.sub.length?'<ul class="nl-sub">'+r.sub.map(function(t){return '<li>'+fx(t)+'</li>';}).join('')+'</ul>':'');
  }).join('');
}

/* ================= TAB: CÔNG THỨC ================= */
function renderCongThuc(){
  var wrap=$('#fxWrap'); if(!wrap||!cur)return;
  var groups=(DATA[cur.id]&&DATA[cur.id].formulas)||[];
  if(!groups.length){ wrap.innerHTML='<div class="card"><p style="margin:0;color:var(--muted)">Chưa có dữ liệu công thức cho môn này.</p></div>'; $('#fxCount').textContent=''; return; }
  var kw=(($('#fxFind')&&$('#fxFind').value)||'').trim().toLowerCase();
  var shown=0;
  wrap.innerHTML=groups.map(function(g){
    var items=(g.items||[]).filter(function(it){
      if(!kw)return true;
      return ((it.name||'')+' '+(it.formula||'')+' '+(it.vars||'')+' '+(it.note||'')).toLowerCase().indexOf(kw)>=0;
    });
    if(!items.length)return '';
    shown+=items.length;
    return '<div class="fx-group"><h3>'+esc(g.group)+'</h3>'
      +items.map(function(it){
        return '<div class="fx"><div class="fx-n">'+esc(it.name)+'</div>'
          +'<div class="fx-f">'+esc(it.formula||'')+'</div>'
          +(it.vars?'<div class="fx-v">'+fmtNote(it.vars,'vars')+'</div>':'')
          +(it.note?'<div class="fx-note">'+fmtNote('⚠️ '+it.note)+'</div>':'')
          +(it.example?'<div class="fx-ex">'+fmtNote('Ví dụ: '+it.example)+'</div>':'')
          +'</div>';
      }).join('')+'</div>';
  }).join('');
  $('#fxCount').textContent=shown+' công thức';
  if(!shown)wrap.innerHTML='<div class="card"><p style="margin:0;color:var(--muted)">Không tìm thấy công thức nào khớp.</p></div>';
}

/* ================= TAB: REVIEW ĐỀ THI ================= */
function renderReviewDe(){
  var wrap=$('#rvWrap'); if(!wrap||!cur)return;
  var rv=(DATA[cur.id]&&DATA[cur.id].review)||null;
  if(!rv||!rv.sections||!rv.sections.length){ wrap.innerHTML='<div class="card"><p style="margin:0;color:var(--muted)">Chưa có dữ liệu review đề thi.</p></div>'; return; }
  var h='';
  if(rv.disclaimer) h+='<div class="disclaimer"><span>⚠️</span><div>'+fmtNote(rv.disclaimer)+'</div></div>';
  h+=rv.sections.map(function(s){
    var body='';
    if(s.kind==='table'&&s.table){
      var hd=s.table.headers||[];   /* data-label: điện thoại hiện tên cột phía trên từng ô (bảng -> thẻ) */
      body='<table class="rv-tbl"><thead><tr>'+hd.map(function(x){return '<th>'+esc(x)+'</th>'}).join('')+'</tr></thead>'
        +'<tbody>'+(s.table.rows||[]).map(function(r){return '<tr>'+r.map(function(c,ci){
          return '<td'+(hd[ci]?' data-label="'+esc(hd[ci]).replace(/"/g,'&quot;')+'"':'')+'>'+fmtNote(c)+'</td>'}).join('')+'</tr>'}).join('')+'</tbody></table>';
    } else if(s.kind==='list'&&s.items){
      body='<ul>'+s.items.map(function(x){return '<li>'+fmtNote(x)+'</li>'}).join('')+'</ul>';
    } else {
      body='<div class="rv-body">'+fmtNote(s.body||'')+'</div>';
      if(s.items&&s.items.length) body+='<ul>'+s.items.map(function(x){return '<li>'+fmtNote(x)+'</li>'}).join('')+'</ul>';
    }
    return '<div class="card rv-sec"><h3>'+esc(s.heading)+'</h3>'+body+'</div>';
  }).join('');
  wrap.innerHTML=h;
}

/* ================= khởi động ================= */
function bootPrograms(){
  var fx=$('#fxFind'); if(fx)fx.addEventListener('input',function(){renderCongThuc()});
  var mb=$('#mkMaskBtn'); if(mb)mb.onclick=function(){_mkMasked=true;$$('#mkWrap .mk').forEach(function(c){if(!c.classList.contains('ok'))c.classList.add('masked')});};
  var rb=$('#mkRevealBtn'); if(rb)rb.onclick=function(){_mkMasked=false;$$('#mkWrap .mk').forEach(function(c){c.classList.remove('masked')});};
  var qb=$('#mkResetBtn'); if(qb)qb.onclick=function(){ if(!cur)return; P.marks=[];saveProg('marks');renderMocSo();toast('Đã xóa đánh dấu đã thuộc.'); };
  renderPrograms();
  /* địa chỉ có sẵn (F5, link "#/cccm/coban/luyen") được ưu tiên; không có thì mở lại kỳ thi lần trước */
  if(parseRoute().prog){ applyRoute(); }
  else{
    var last=null; try{last=LS.get('lastProgram',null);}catch(e){}
    if(last&&PROGRAMS.some(function(p){return p.id===last})) openProgram(last);
  }
  _routeReady=true;
  try{if('scrollRestoration' in history)history.scrollRestoration='manual';}catch(e){}  /* app tự cuộn khi đổi màn */
  syncRoute(false);   /* ghi màn hiện tại vào địa chỉ (thay, không thêm lịch sử) */
  if(!window._routeBound){
    window.addEventListener('popstate',applyRoute);
    window.addEventListener('hashchange',applyRoute);
    window._routeBound=true;
  }
}

/* ============ init ============ */
applyAuth();
retryFeedback(true);
bindLuyenEvents();
bootPrograms();
