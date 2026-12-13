import {esc, isAdminP, fmtDateTime, toast, errMsg} from './common.js';
import {actions,check,readBank,subjects,values,fields,change,apply,prepare,find} from './question-model.js';
import {workbook,readRows} from './question-xlsx.js';

const labels=['Mã môn','ID','Nội dung','Chủ đề','A','B','C','D','E','F','G','Đáp án','Giải thích','Căn cứ pháp lý','Ngày hiệu lực','Trạng thái','Phiên bản'];
const hint = 'Môn nguồn có thể dùng chung cho nhiều kỳ thi. Thay đổi sẽ áp dụng cho cả những kỳ thi dùng chung.';
const msg=x=>x.userMessage||errMsg(x);
const btn=(id,text,style='sec')=>`<button type="button" id="${id}" class="btn btn-sm btn-${style}">${text}</button>`;
const tag=s=>`<span class="badge" style="background:var(--ttk-bad-bg);color:var(--ttk-bad)">${esc(s)}</span>`;
function info(x) {
  return `<div class="q-body"><span class="small muted">${esc(x.topic)}</span><p><b>${esc(x.stem)}</b></p>${[...'abcdefg'].filter(k=>x[k]).map(k=>
    `<div class="${k===x.answer?'q-right':''}">${k.toUpperCase()}. ${esc(x[k])} ${k===x.answer?' ✓':''}</div>`).join('')}
    ${x.answerNote?`<p>${esc(x.answerNote)}</p>`:''}
    ${x.basis?`<p>Căn cứ · ${esc(x.basis)}</p>`:''}${x.effective?`<p>Hiệu lực · ${esc(x.effective)}</p>`:''}</div>`;
}
function diff(r) {
  try {
    const old=JSON.parse(r.before), next=JSON.parse(r.after);
    return (old?`<div class="eyebrow">Bản gốc ${old.hidden?'· Đã ẩn':''}</div>${info(values(old))}`:'')+
      (['edit','add'].includes(r.action)?`<div class="eyebrow">Nội dung đề xuất</div>${info(next)}`:'');
  } catch {return '<p>Đề xuất không đúng định dạng. Hãy từ chối.</p>';}
}
function download(rows,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(workbook(rows));a.download=name+'.xlsx';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
export function mountQuestions(el,be,me,dialog,invalidate) {
  const admin=isAdminP(me), $=s=>el.querySelector(s);
  let ds,meta,requests=[],versions=[],mode='list',sid='',filter='',page=0,status='',writing=false,serial=0;
  const style=`<style>
  .q-row{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px}
  .q-bar{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
  .q-row .input,.q-bar .input{width:auto;min-width:0;max-width:100%;flex:1 1 200px}
  .q-item{padding:16px 0;border-top:1px solid var(--ttk-line);overflow-wrap:anywhere}
  .q-item p,.q-body p{margin:6px 0 10px;white-space:pre-line;overflow-wrap:anywhere}
  .q-body{margin:8px 0 14px;padding:12px;border:1px solid var(--ttk-line);border-radius:12px;overflow-wrap:anywhere}
  .q-right{color:var(--ttk-accent);font-weight:700}
  .q-item summary{cursor:pointer;font-weight:600}.q-item .small{margin:0 0 5px}
  .q-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(205px,100%),1fr));column-gap:12px}
  .q-bar .btn[aria-pressed="true"]{background:var(--ttk-brand);color:var(--ttk-onbrand)}
  #p-questions{min-width:0}#p-questions h2{font-size:24px}
  #p-questions button{min-height:36px}#p-questions .q-bar{margin:8px 0}
  </style>`;
  async function refresh() {
    const n=++serial;
    el.innerHTML='<div class="card loading"><span class="spinner"></span>Đang tải kho câu hỏi…</div>';
    try {
      const [m,rs,vs]=await Promise.all([be.getBankMeta(),be.bankRequests(),admin?be.versions():[]]);
      const data=m ? (meta?.version===m.version && ds ? ds : await readBank(be,m)) : null;
      if(n!==serial||!el.isConnected)return;
      ds=data;meta=m;requests=rs;versions=vs;
      if(!ds) {
        el.innerHTML=`<div class="card">Chưa có dữ liệu. ${admin?'<a href="#bank">Nạp HTML bản đầy đủ</a>':'Admin cần nạp kho đề trước.'}</div>`;return;
      }
      if(!subjects(ds).some(s=>s.id===sid)) sid=subjects(ds)[0].id;
      render();
    } catch(e) {
      el.innerHTML=`<div class="card"><p role="alert">${esc(msg(e))}</p>${btn('qRetry','Tải lại')}</div>`;
      $('#qRetry').onclick=refresh;
    }
  }
  function render(){
    const pending=requests.filter(r=>r.status==='pending').length;
    const tabs=[['list','Câu hỏi'],['requests',(admin?'Duyệt đề xuất':'Đề xuất của tôi')+' · '+pending]];
    if(admin)tabs.push(['excel','Excel'],['versions','Phiên bản']);
    el.innerHTML=style+`<div class="card lead-card">
      <div class="q-row"><div><div class="eyebrow">Phiên bản #${meta.version}</div><h2>Ngân hàng câu hỏi</h2></div>
      <div class="q-bar">${btn('qRefresh','Tải lại')+btn('qAdd',admin?'+ Thêm câu hỏi':'+ Đề xuất thêm','pri')}</div></div>
      <p class="small muted">${admin?'Chỉ Admin có thể công bố thay đổi. Học viên nhận bản mới khi mở lại trang học.':'Thay đổi của bạn chỉ đến với học viên sau khi Admin duyệt.'}</p>
      <div class="q-bar">${tabs.map(([k,t])=>`<button type="button" class="btn btn-sm btn-sec" data-qmode="${k}" aria-pressed="${k===mode}">${t}</button>`).join('')}</div>
      </div><div class="card" id="qMain"></div>`;
    $('#qRefresh').onclick=refresh;
    $('#qAdd').onclick=()=>edit('add');
    el.querySelectorAll('[data-qmode]').forEach(b=>b.onclick=()=>{mode=b.dataset.qmode;render();});
    if(mode==='list')list();
    if(mode==='requests')reviews();
    if(mode==='excel'&&admin)excel();
    if(mode==='versions'&&admin)historyList();
  }
  const options=()=>subjects(ds).map(s=>`<option value="${esc(s.id)}" ${s.id===sid?'selected':''}>${esc(s.name)} (${s.list.length})</option>`).join('');
  function list(){
    $('#qMain').innerHTML=`<div class="q-row"><select aria-label="Môn nguồn" id="qSubject" class="input">${options()}</select>
      <input type="search" id="qSearch" class="input" placeholder="Tìm nội dung, chủ đề, ID…" aria-label="Tìm câu hỏi" value="${esc(filter)}">
      <select class="input" id="qStatus" aria-label="Trạng thái"><option value="">Tất cả trạng thái</option><option value="live">Đang dùng</option><option value="hidden">Đã ẩn</option><option value="duplicate">Trùng nội dung</option></select></div>
      <p class="small muted">${hint}</p><div id="qList"></div>`;
    $('#qStatus').value=status;
    $('#qSubject').onchange=e=>{sid=e.target.value;filter='';page=0;list();};
    $('#qSearch').oninput=e=>{filter=e.target.value;page=0;paint();};
    $('#qStatus').onchange=e=>{status=e.target.value;page=0;paint();};
    paint();
  }
  function paint(){
    const all=find(ds,sid).list,keys=new Map(),norm=s=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
    for(const q of all){const k=norm(q.stem);keys.set(k,(keys.get(k)||0)+1);}
    const duplicate=q=>keys.get(norm(q.stem))>1;
    const rows=all.filter(q=>(!status||(status==='duplicate'?duplicate(q):status==='hidden'?q.hidden:!q.hidden))&&
      (String(q.id)===filter.trim().replace(/^#/,'')||norm(q.stem+' '+q.topic).includes(norm(filter))));
    const max=Math.max(0,Math.ceil(rows.length/12)-1);page=Math.min(max,Math.max(0,page));
    const current=rows.slice(12*page,12*page+12);
    $('#qList').innerHTML=`<div class="q-row"><b>${rows.length} câu · ${esc(sid)}</b><div class="q-bar">${btn('qPrev','Trước')} ${page+1} / ${max+1} ${btn('qNext','Sau')}</div></div>`+
      current.map((q,i)=>`<article class="q-item"><div class="small muted">#${q.id} · ${esc(q.topic)} ${q.hidden?tag('Đã ẩn'):''} ${duplicate(q)?tag('Trùng nội dung'):''}</div>
        <details><summary>${esc(q.stem)}</summary>${info(values(q))}</details>
        <div class="q-bar">${['edit',q.hidden?'show':'hide','delete'].map(k=>`<button type="button" data-actq="${k}" data-i="${i}" class="btn btn-sm btn-${k==='delete'?'danger-soft':'sec'}">${admin?actions[k]:'Đề xuất '+actions[k].toLowerCase()}</button>`).join('')}</div></article>`).join('');
    $('#qPrev').disabled=page===0;$('#qNext').disabled=page===max;
    $('#qPrev').onclick=()=>{page--;paint();};$('#qNext').onclick=()=>{page++;paint();};
    el.querySelectorAll('[data-actq]').forEach(b=>b.onclick=()=>edit(b.dataset.actq,current[+b.dataset.i]));
  }
  async function publish(data,name,extra={}) {
    check(admin&&!writing,'Không thể công bố lúc này.');
    writing=true;
    try{
      const plan=await prepare(data,meta,{name});
      check(plan.upload.length||plan.remove.length,'Nội dung trùng bản đang dùng.');
      await be.saveBank({...plan,...extra},me);
      toast('Đã công bố phiên bản #'+plan.meta.version+'.','ok');
      invalidate();await refresh();
    } finally {writing=false;}
  }
  function edit(action,q){
    const x=values(q), editing=['edit','add'].includes(action);
    const input=(k,idx)=>`<div class="field"><label for="qx-${k}">${labels[idx+2]}</label>${['stem','answerNote','basis'].includes(k)?
      `<textarea class="input" id="qx-${k}" name="${k}" rows="${k==='stem'?4:2}">${esc(x[k])}</textarea>`:
      `<input id="qx-${k}" class="input" name="${k}" type="${k==='effective'?'date':'text'}" value="${esc(x[k])}">`}</div>`;
    const title=actions[action]+' câu hỏi'+(q?' #'+q.id:'');
    dialog({title,sub:esc(find(ds,sid).name),body:`<p class="small muted">${hint}</p>
      ${action==='add'?`<label>Môn nguồn<select class="input" name="subject">${options()}</select></label>`:''}
      ${editing?`<p class="small muted">Điền ít nhất A, B và một chữ cái cho đáp án đúng. Ngày hiệu lực dùng để tra cứu, không tự hẹn giờ.</p>
        ${input('stem',0)+input('topic',1)}<div class="q-fields">${fields.slice(2,10).map((k,i)=>input(k,i+2)).join('')}</div>
        ${fields.slice(10).map((k,i)=>input(k,i+10)).join('')}`:info(x)}
      ${action==='delete'?'<p class="note note-warn">Câu này sẽ bị gỡ khỏi kho đang học. Muốn tạm ngừng sử dụng, hãy chọn Ẩn.</p>':''}
      ${admin?'':'<div class="field"><label for="qReason">Lý do đề xuất</label><textarea id="qReason" class="input" name="reason" maxlength="500"></textarea></div>'}`,
      okText:admin?(action==='delete'?'Xóa và công bố':'Lưu và công bố'):'Gửi Admin duyệt',okClass:action==='delete'?'btn-danger':'btn-pri',
      onOk:async f=>{
        const form=Object.fromEntries(new FormData(f)),sub=form.subject||sid;
        const r=change(ds,sub,action,q?.id||0,form,form.reason);
        const next=structuredClone(ds);apply(next,r);
        if(admin){await publish(next,actions[action]+' · '+sub+(q?' #'+q.id:''),{type:action});}
        else {
          check(r.reason,'Nhập lý do đề xuất.');
          check(!requests.some(a=>a.status==='pending'&&a.subject===sub&&a.qid===r.qid&&(r.qid||a.after===r.after)),'Bạn đã có đề xuất đang chờ cho câu này.');
          await be.proposeBank({...r,version:meta.version},me);toast('Đã gửi Admin duyệt.','ok');mode='requests';await refresh();
        }
      }});
  }
  function reviews(){
    const sorted=[...requests].sort((a,b)=>Number(b.status==='pending')-Number(a.status==='pending'));
    $('#qMain').innerHTML='<h3>'+(admin?'Đề xuất câu hỏi':'Đề xuất của tôi')+'</h3><p class="small muted">Bấm Tải lại để nhận thay đổi mới nhất.</p>'+
      (sorted.map((r,i)=>{
        const pending=r.status==='pending',ok=r.status==='approved',title=actions[r.action]||'Đề xuất';
        return `<article class="q-item"><div class="q-row"><b>${esc(title)} · ${esc(r.subject)} ${r.qid?'#'+esc(r.qid):''}</b>
        ${pending?'Chờ Admin duyệt':ok?'Đã duyệt · #'+esc(r.publishedVersion):tag('Đã từ chối')}</div>
        <p class="small muted">${esc(r.name)} · ${esc(fmtDateTime(r.at))} · Bản #${esc(r.version)}</p>
        <p>${esc(r.reason)}</p>${r.comment?`<p>Lý do từ chối · ${esc(r.comment)}</p>`:''}
        <details ${pending&&i===0?'open':''}><summary>Xem nội dung</summary>${diff(r)}</details>
        ${admin&&pending?`<div class="q-bar">${btn('approveQ'+i,'Xem và duyệt','pri')+btn('rejectQ'+i,'Từ chối','danger-soft')}</div>`:''}</article>`;
      }).join('')||'<p>Chưa có đề xuất nào.</p>');
    if(admin)sorted.forEach((r,i)=>{
      if(r.status!=='pending')return;
      $('#approveQ'+i).onclick=()=>dialog({title:'Duyệt và công bố',sub:esc(actions[r.action]+' · '+r.subject+(r.qid?' #'+r.qid:'')),
        body:'<p>'+esc(r.reason)+'</p>'+diff(r)+'<p class="small muted">'+hint+'</p>',okText:'Duyệt và công bố',
        onOk:async()=>{
          check(r.author!==me.uid,'Cần một Admin khác xử lý đề xuất này.');
          const next=structuredClone(ds);apply(next,r);
          await publish(next,'Duyệt '+actions[r.action].toLowerCase()+' · '+r.subject+(r.qid?' #'+r.qid:''),{request:r,type:'approval'});
        }});
      $('#rejectQ'+i).onclick=()=>dialog({title:'Từ chối đề xuất',body:'<label>Lý do từ chối<textarea class="input" name="comment" maxlength="500" data-autofocus></textarea></label>',
        okText:'Xác nhận từ chối',okClass:'btn-danger',onOk:async f=>{
          const comment=f.elements.comment.value.trim();check(comment,'Hãy ghi lý do để người gửi biết cần sửa gì.');
          await be.rejectBank(r,comment,me);toast('Đã từ chối. Kho đề không thay đổi.','ok');await refresh();
        }});
    });
  }
  function historyList(){
    $('#qMain').innerHTML=`<h3>Khôi phục phiên bản</h3>
      <p class="small muted">Mỗi lần công bố lưu lại bản ngay trước đó. Khôi phục toàn bộ kho sẽ tạo bản mới, giữ lại lịch sử và tiến độ học viên.</p>`+
      [meta,...versions].map((v,i)=>`<div class="q-item q-row"><div><b>#${v.version} · ${esc(v.source?.name||'Kho đề')}</b>
      <p class="small muted">${esc(fmtDateTime(v.importedAt))} · ${esc(v.importedByName)} · ${(v.view||[]).map(p=>esc(p.id.toUpperCase())+' '+p.questions).join(' / ')}</p></div>
      ${i?btn('restoreQ'+i,'Khôi phục'):'Đang sử dụng'}</div>`).join('');
    versions.forEach((v,i)=>$('#restoreQ'+(i+1)).onclick=()=>dialog({title:'Khôi phục bản #'+v.version,
      body:`<p>Toàn bộ nội dung bản #${meta.version} sẽ được thay bằng bản #${v.version}. Bản hiện tại vẫn có thể khôi phục sau đó.</p>`,
      okText:'Khôi phục và công bố',onOk:async()=>publish(await readBank(be,v),'Khôi phục #'+v.version,{type:'restore'})}));
  }
  function excel(){
    $('#qMain').innerHTML=`<h3>Nhập và xuất Excel</h3>
      <p>Để trống ID khi thêm câu mới. Khi sửa, giữ mã môn, ID và phiên bản trong tệp xuất. Dòng bị bỏ khỏi tệp sẽ không làm mất câu trên hệ thống.</p>
      <p class="small muted">Một trang tính, tối đa 5.000 dòng và 16 MB. Điền lần lượt A đến G, đáp án là một chữ cái. Ngày hiệu lực dùng dạng YYYY-MM-DD. Đổi trạng thái và xóa tại mục Câu hỏi.</p>
      <div class="q-bar">${btn('qTemplate','Tải mẫu .xlsx')+btn('qExport','Xuất toàn bộ kho','pri')}</div>
      <details><summary>Mã môn sử dụng trong Excel</summary>${subjects(ds).map(s=>`<p><b>${esc(s.id)}</b> · ${esc(s.name)}</p>`).join('')}</details>
      <div class="field"><label for="qxFile">Chọn tệp Excel</label><input type="file" class="input" id="qxFile" accept=".xlsx"></div>
      <div id="qPreview" role="status"></div>`;
    $('#qTemplate').onclick=()=>download([labels,[sid]],'Mau-cau-hoi');
    $('#qExport').onclick=()=>{
      const rows=[labels];
      for(const s of subjects(ds))for(const q of s.list){
        const x=values(q);rows.push([s.id,q.id,...fields.map(k=>x[k]),q.hidden?'Đã ẩn':'Đang dùng',meta.version]);
      }
      download(rows,'Kho-de-v'+meta.version);
    };
    $('#qxFile').onchange=async e=>{
      const file=e.target.files[0],out=$('#qPreview');
      if(!file)return;
      e.target.disabled=true;out.textContent='Đang kiểm tra dữ liệu…';
      try{
        const rows=await readRows(file),head=rows.shift();
        check(labels.every((s,i)=>head?.data[i]===s),'Các cột không khớp. Hãy dùng tệp mẫu.');
        const next=structuredClone(ds),seen=new Set(),changes=[],errors=[];
        let added=0,skip=0;
        for(const {num,data:a} of rows){
          try {
            if(a[0] && a.length===1)continue;
            const sub=a[0],id=Number(a[1]||0);
            check(sub && (!a[1]||Number.isSafeInteger(id)&&id>0),'Thiếu mã môn hoặc ID không hợp lệ.');
            const raw=Object.fromEntries(fields.map((k,j)=>[k,a[j+2]||'']));
            raw.answer=raw.answer.toLowerCase();
            if(id){
              const old=find(ds,sub).list.find(q=>q.id===id);
              check(old,'ID không thuộc môn đã chọn.');
              check(!seen.has(sub+'/'+id),'ID lặp trong tệp.');seen.add(sub+'/'+id);
              check(a[15]===(old.hidden?'Đã ẩn':'Đang dùng'),'Không thể đổi trạng thái qua Excel.');
              if(JSON.stringify(raw)===JSON.stringify(values(old))){skip++;continue;}
              check(Number(a[16])===meta.version,'Bản Excel đã cũ. Xuất lại kho đề rồi sửa.');
            }else check(!a[15]||a[15]==='Đang dùng','Câu mới phải ở trạng thái đang dùng.');
            const r=change(next,sub,id?'edit':'add',id,raw);
            apply(next,r);changes.push(r);if(!id)added++;
          }catch(x){errors.push('Dòng '+num+' · '+msg(x));}
        }
        if(errors.length){
          out.innerHTML=`<div class="note note-err">Có ${errors.length} dòng lỗi. Chưa ghi dữ liệu.<br>${errors.slice(0,20).map(esc).join('<br>')}</div>`;return;
        }
        const summary=`${added} câu thêm · ${changes.length-added} câu sửa · ${skip} câu giữ nguyên`;
        out.innerHTML=`<p><b>${summary}</b></p>`;
        if(!changes.length)return;
        out.insertAdjacentHTML('beforeend',btn('qImport','Xác nhận nhập Excel','pri')+'<div id="qChanges"></div>');
        let k=0;
        const more=()=>{
          $('#qMore')?.remove();
          $('#qChanges').insertAdjacentHTML('beforeend',changes.slice(k,k+20).map(r=>`<details class="q-item"><summary>${actions[r.action]} · ${esc(r.subject)} · ${esc(JSON.parse(r.after).stem)}</summary>${diff(r)}</details>`).join(''));
          k+=20;
          if(k<changes.length){$('#qChanges').insertAdjacentHTML('beforeend',btn('qMore','Xem thêm'));$('#qMore').onclick=more;}
        };more();
        $('#qImport').onclick=()=>dialog({title:'Công bố thay đổi từ Excel',body:'<p>'+summary+'</p><p>'+hint+'</p>',okText:'Nhập và công bố',
          onOk:async()=>publish(next,'Excel · '+summary,{type:'excel'})});
      } catch(x){out.textContent=x.userMessage||'Không đọc được Excel. Hãy tải mẫu và lưu lại dưới dạng .xlsx.';}
      finally{e.target.disabled=false;e.target.value='';}
    };
  }
  refresh();
}
