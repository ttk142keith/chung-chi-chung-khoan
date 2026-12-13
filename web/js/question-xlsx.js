// XLSX một trang tính. Chỉ đọc ô văn bản/số, không thực thi công thức hay liên kết.
import {check} from './question-model.js';
const enc=new TextEncoder(), dec=new TextDecoder();
function crc(b) {
  let c=-1;
  for(const x of b){ c^=x;for(let j=0;j<8;j++) c=(c>>>1)^((c&1)?0xedb88320:0); }
  return (c^-1)>>>0;
}
function bin(...fields){
  const out=[];
  for(const [value,n] of fields)for(let j=0;j<n;j++)out.push((value>>>(8*j))&255);
  return new Uint8Array(out);
}
function zip(parts) {
  let size=0,dirSize=0;
  const data=[],dir=[];
  for(const [key,xml] of Object.entries(parts)){
    const name=enc.encode(key),b=enc.encode(xml);
    const common=[[20,2],[0,2],[0,2],[0,2],[33,2],[crc(b),4],[b.length,4],[b.length,4],[name.length,2],[0,2]];
    const file=bin([0x04034b50,4],...common);
    const item=bin([0x02014b50,4],[20,2],...common,[0,2],[0,2],[0,2],[0,4],[size,4]);
    data.push(file,name,b);dir.push(item,name);
    size+=file.length+name.length+b.length;dirSize+=item.length+name.length;
  }
  const n=Object.keys(parts).length;
  return new Blob([...data,...dir,bin([0x06054b50,4],[0,4],[n,2],[n,2],[dirSize,4],[size,4],[0,2])],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const xml=s=>String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const relations=items=>`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([type,path],i)=>`<Relationship Id="rId${i+1}" Type="${rel}/${type}" Target="${path}"/>`).join('')}</Relationships>`;
export function workbook(rows) {
  const types={'/xl/workbook.xml':'sheet.main','/xl/worksheets/sheet1.xml':'worksheet','/xl/styles.xml':'styles'};
  const sheet=rows.map((r,i)=>`<row r="${i+1}" ht="${i?56:28}" customHeight="1">${r.map((s,j)=>`<c r="${String.fromCharCode(65+j)}${i+1}" t="inlineStr" s="${i?0:1}"><is><t xml:space="preserve">${xml(s)}</t></is></c>`).join('')}</row>`).join('');
  return zip({
    '[Content_Types].xml':`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${Object.entries(types).map(([p,t])=>`<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${t}+xml"/>`).join('')}</Types>`,
    '_rels/.rels':relations([['officeDocument','xl/workbook.xml']]),
    'xl/workbook.xml':`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Câu hỏi" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':relations([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),
    'xl/styles.xml':`<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF135640"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml':`<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" state="frozen"/></sheetView></sheetViews><cols>${rows[0].map((s,j)=>`<col min="${j+1}" max="${j+1}" width="${[20,15,64,32,32,32,32,32,32,32,32,14,52,36,22,16,15][j]||20}" style="0" customWidth="1"/>`).join('')}</cols><sheetData>${sheet}</sheetData><autoFilter ref="A1:${String.fromCharCode(64+rows[0].length)}${rows.length}"/></worksheet>`
  });
}
export async function readRows(file) {
  check(/\.xlsx$/i.test(file.name)&&file.size<=16000000,'Chọn tệp .xlsx tối đa 16 MB.');
  const b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer);
  const u=i=>v.getUint16(i,true),d=i=>v.getUint32(i,true);
  let i=b.length-22;
  while(i>=0&&i>b.length-65600&&d(i)!==0x06054b50)i--;
  check(i>=0&&d(i)===0x06054b50&&u(i+10)<256,'Tệp Excel không hợp lệ hoặc đã mã hóa.');
  const files=new Map(),count=u(i+10);
  i=d(i+16);
  for(let n=0;n<count;n++){
    check(d(i)===0x02014b50,'Tệp Excel bị hỏng.');
    const name=dec.decode(b.subarray(i+46,i+46+u(i+28)));
    files.set(name,i);
    i+=46+u(i+28)+u(i+30)+u(i+32);
  }
  check(!files.has('xl/vbaProject.bin'),'Không nhận tệp có macro.');
  let budget=26000000;
  async function parse(path){
    const a=files.get(path);
    check(a!==undefined,'Không tìm thấy trang tính chuẩn. Hãy dùng tệp mẫu.');
    const p=d(a+42),start=p+30+u(p+26)+u(p+28),size=d(a+24),method=u(a+10);
    check(d(p)===0x04034b50 && size<=budget && [0,8].includes(method),'Không hỗ trợ kiểu nén hoặc tệp quá lớn.');
    budget-=size;
    let raw=b.subarray(start,start+d(a+20));
    if(method===8) {
      const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      raw=new Uint8Array(size);let offset=0;
      for(;;){const {done,value}=await reader.read();if(done)break;
        if(offset+value.length>size){await reader.cancel();check(false,'Tệp nén không hợp lệ.');}
        raw.set(value,offset);offset+=value.length;
      }
      check(offset===size,'Tệp chưa đầy đủ.');
    }
    check(raw.length===size&&crc(raw)===d(a+16),'Không thể kiểm tra tệp Excel.');
    const text=dec.decode(raw);
    check(!/<!DOCTYPE|<!ENTITY/i.test(text),'Tệp không hợp lệ.');
    const doc=new DOMParser().parseFromString(text,'application/xml');
    check(!doc.querySelector('parsererror'),'Không đọc được XML trong tệp.');
    return doc;
  }
  const strings=files.has('xl/sharedStrings.xml')?Array.from((await parse('xl/sharedStrings.xml')).querySelectorAll('si'),x=>x.textContent):[];
  const doc=await parse('xl/worksheets/sheet1.xml'),rows=[];
  check([...files.keys()].filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).length===1,'Chỉ nhận tệp có một trang tính.');
  for(const row of doc.querySelectorAll('sheetData row')){
    const data=[],num=Number(row.getAttribute('r'));
    for(const c of row.querySelectorAll('c')){
      const col=c.getAttribute('r').replace(/\d/g,''),t=c.getAttribute('t');
      check(!c.querySelector('f')&&t!=='e','Dòng '+num+' có công thức hoặc lỗi Excel. Hãy dán giá trị.');
      const val=c.querySelector('v')?.textContent||'';
      const text=t==='inlineStr'?c.querySelector('is')?.textContent:t==='s'?strings[Number(val)]:val;
      if(!text?.trim())continue;
      check(/^[A-Q]$/.test(col),'Dòng '+num+' có cột ngoài mẫu.');
      data[col.charCodeAt(0)-65]=text.trim();
    }
    if(data.length)rows.push({num,data});
    check(rows.length<=5001,'Mỗi lần nhập tối đa 5.000 câu.');
  }
  return rows;
}
