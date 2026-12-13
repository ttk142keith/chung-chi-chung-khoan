import { assemble, makeChunks, roundTripOk, programView, chunkId } from './bank-format.js';

export const actions = { add:'Thêm', edit:'Sửa', hide:'Ẩn', show:'Hiện lại', delete:'Xóa' };
export function check(ok, msg) {
  if (!ok) throw Object.assign(new Error(msg), {userMessage:msg});
}
export const logical = c => c.key || chunkId(c.set,c.path,c.part,c.parts);
export function subjects(ds) {
  const a = Object.entries(ds.DATA || {}).filter(([,d]) => Array.isArray(d?.questions)).map(([id,d]) =>
    ({id, name:'CCCM · '+(ds.SUBJECTS?.find(s=>s.id===id)?.name || id), list:d.questions}));
  const c=ds.CCHN_DATA, q=ds.CCHNQLQ_DATA;
  if(c?.luatQuestions) a.push({id:'cchn-luat', name:'CCHN · Pháp luật', list:c.luatQuestions});
  if(c?.cmQuestions) a.push({id:'cchn-chuyenmon',name:'CCHN · Chuyên môn',list:c.cmQuestions});
  if(q?.luat?.add) a.push({id:'cchnqlq-luat',name:'QLQ · Pháp luật bổ sung',list:q.luat.add});
  return a;
}
export function visibleBank(ds) {
  for (const {list} of subjects(ds)) {
    if (list.some(q=>q.hidden)) {
      const visible=list.filter(q=>!q.hidden);
      list.length=0;
      for(const q of visible) list.push(q);
    }
  }
  return ds;
}
export async function readBank(be,meta) {
  check(meta?.chunks,'Chưa có kho đề. Admin cần nạp bản HTML đầy đủ trước.');
  const items=await Promise.all(meta.chunks.map(async c=>{
    const d=await be.getBankChunk(c.id);
    check(d.hash===c.hash,'Dữ liệu vừa thay đổi. Hãy tải lại kho.');
    return {...c,data:d.data};
  }));
  const ds=assemble(items);
  const computed=await makeChunks(ds);
  check(computed.length===items.length && computed.every((c,i)=>c.hash===items[i].hash && c.id===logical(items[i])),
    'Kiểm tra dữ liệu thất bại. Đã dừng để bảo vệ bản gốc.');
  return ds;
}
export const clean = s => String(s??'').normalize('NFC').trim();
const norm = s => clean(s).toLowerCase().replace(/\s+/g,' ');
export const fields = ['stem','topic','a','b','c','d','e','f','g','answer','answerNote','basis','effective'];
export function values(q) {
  const data=Object.fromEntries(fields.map(k=>[k,clean(q?.[k])]));
  for(const o of q?.options||[]) data[o.key]=clean(o.text);
  return data;
}
export function validate(raw) {
  const x=Object.fromEntries(fields.map(k=>[k,clean(raw[k])]));
  x.answer=x.answer.toLowerCase();
  check(x.stem && x.topic,'Nhập nội dung câu hỏi và chủ đề.');
  check(!Object.hasOwn(Object.prototype,x.topic),'Tên chủ đề không hợp lệ.');
  check(x.stem.length<=6000 && x.topic.length<=250 && x.answerNote.length<=6000 && x.basis.length<=1200,'Nội dung hoặc chủ đề quá dài.');
  const keys=[...'abcdefg'].filter(k=>x[k]);
  check(keys.length>=2 && keys.join('')==='abcdefg'.slice(0,keys.length),'Điền liên tiếp từ A, tối thiểu hai lựa chọn.');
  check(keys.every(k=>x[k].length<=3000) && new Set(keys.map(k=>norm(x[k]))).size===keys.length,'Có lựa chọn bị trùng hoặc quá dài.');
  check(keys.includes(x.answer),'Đáp án đúng phải khớp với một lựa chọn có nội dung.');
  if (x.effective) {
    const t=Date.parse(x.effective);
    check(/^\d{4}-\d\d-\d\d$/.test(x.effective) && Number.isFinite(t) && new Date(t).toISOString().slice(0,10)===x.effective,'Ngày hiệu lực phải có dạng YYYY-MM-DD.');
  }
  return x;
}
export function find(ds,id) {
  const s=subjects(ds).find(s=>s.id===id);
  check(s,'Không tìm thấy mã môn '+String(id).slice(0,80));
  return s;
}
export function change(ds,subject,action,qid,raw={},reason='') {
  const group=find(ds,subject);
  const old=group.list.find(q=>q.id===qid);
  check(Object.hasOwn(actions,action) && (action==='add'? qid===0&&!old : !!old),'Không tìm thấy câu hoặc thao tác không hợp lệ.');
  const data=action==='add'||action==='edit'? validate(raw) : {};
  return {subject,action,qid,reason:clean(reason),before:JSON.stringify(old||null),after:JSON.stringify(data)};
}
export function apply(ds,r) {
  const group=find(ds,r.subject), list=group.list;
  const i=list.findIndex(q=>q.id===r.qid),old=list[i];
  check(Object.hasOwn(actions,r.action)&&Number.isSafeInteger(r.qid) && (r.action==='add'?r.qid===0:!!old),'Mã câu hỏi không hợp lệ hoặc câu đã bị xóa.');
  check(JSON.stringify(old||null)===r.before,'Câu gốc đã thay đổi. Hãy tải lại và lập đề xuất mới.');
  if(r.action==='delete'||r.action==='hide') {
    check(old.hidden || list.filter(q=>!q.hidden).length>1,'Cần giữ tối thiểu một câu đang dùng trong môn.');
    if(r.action==='delete') list.splice(i,1);
    else {check(!old.hidden,'Câu đã ẩn.');old.hidden=true;}
    return;
  }
  if(r.action==='show'){check(old.hidden,'Câu này đang hiển thị.'); delete old.hidden;return;}
  const x=validate(JSON.parse(r.after));
  check(!old || JSON.stringify(x)!==JSON.stringify(values(old)),'Chưa có thay đổi.');
  const dup=list.find(q=>q!==old && norm(q.stem)===norm(x.stem));
  check(!dup || (old && norm(old.stem)===norm(x.stem)),'Trùng nội dung với câu #'+dup?.id+' trong cùng môn.');
  // ID mới khác dải ID cũ và các ID dùng chung của môn Quản lý quỹ.
  let id=old?.id;
  if(!old) {
    const used=new Set([...list,...(ds.CCHN_DATA?.luatQuestions||[]),...(ds.CCHNQLQ_DATA?.luat?.add||[])].map(q=>q.id));
    for(const m of ds.CCHNQLQ_DATA?.cmImport||[]) used.add(m.newId);
    do { id=1000000+crypto.getRandomValues(new Uint32Array(1))[0]%2000000000; } while(used.has(id));
  }
  const q={...(old||{id,origNum:null,sources:[],suspect:false}),stem:x.stem,topic:x.topic,answer:x.answer,answerNote:x.answerNote,
    options:[...'abcdefg'].filter(k=>x[k]).map(k=>({key:k,text:x[k]})),basis:x.basis,effective:x.effective,verified:false};
  if(old) list[i]=q;else list.push(q);
}
export async function prepare(ds,cur,source) {
  const chunks=await makeChunks(ds);
  check(roundTripOk(ds,chunks),'Không thể ghép lại dữ liệu. Đã dừng nạp.');
  const old=new Map((cur?.chunks||[]).map(c=>[logical(c),c]));
  const upload=chunks.filter(c=>c.hash!==old.get(c.id)?.hash || JSON.stringify(c.programs)!==JSON.stringify(old.get(c.id)?.programs));
  const ids=new Set(chunks.map(c=>c.id)),remove=[...old.keys()].filter(k=>!ids.has(k));
  const view=programView(visibleBank(structuredClone(ds)));
  const totals={bytes:chunks.reduce((n,c)=>n+c.bytes,0),chunks:chunks.length};
  view.forEach(p=>totals[p.id]=p.questions);
  return {chunks,upload,remove,meta:{version:(cur?.version||0)+1,format:1,source,view,totals,build:String(ds.META?.build||'')}};
}
// Mỗi phần đã công bố là bất biến. Đổi mục lục một lần để chuyển phiên bản.
export function versionPlan(cur,plan) {
  const old=new Map((cur?.chunks||[]).map(c=>[logical(c),c]));
  const writes=[];
  const entries=plan.chunks.map(({data,...c})=>{
    const prev=old.get(c.id);
    if(prev && prev.hash===c.hash && JSON.stringify(prev.programs)===JSON.stringify(c.programs)) return prev;
    const entry={...c,key:c.id,id:crypto.randomUUID()};
    writes.push({...entry,data});
    return entry;
  });
  return {writes,index:{...plan.meta,chunks:entries,activeIds:entries.map(c=>c.id),requestId:plan.request?.id||''}};
}
