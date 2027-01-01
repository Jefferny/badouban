import {baseURL,allPapers,readPaper,writePaper,writePapers,validateRecords,currentRecords,replaceRecords} from './db.mjs';
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';
const records=new Map(),urls=new Map();let queue=Promise.resolve();
const response=(value,type='application/json')=>new Response(type==='application/json'?JSON.stringify(value):value,{headers:{'Content-Type':type}});
function progress(text){const target=document.querySelector('#importStatus')||document.querySelector('#exportStatus');if(target)target.textContent=text}
function putURLs(record){
 const old=urls.get(record.id);if(old){URL.revokeObjectURL(old.source);URL.revokeObjectURL(old.pdf);old.pages.forEach(URL.revokeObjectURL);for(const value of Object.values(old.previews))value.forEach(URL.revokeObjectURL)}
 records.set(record.id,record);urls.set(record.id,{source:URL.createObjectURL(record.original),pdf:URL.createObjectURL(record.pdf),pages:record.pages.map(p=>URL.createObjectURL(p.blob)),previews:Object.fromEntries(Object.entries(record.crops).map(([id,value])=>[id,value.original.map(p=>URL.createObjectURL(p.blob))]))});
}
async function paper(id){const record=records.get(id)||await readPaper(id);if(!record)throw Error('原卷不在当前设备，请导入完整备份或重新上传试卷。');return record}
function url(id,kind,first,second){const entry=urls.get(id);if(!entry)return '';if(kind==='source'||kind==='pdf')return entry[kind];if(kind==='page')return entry.pages[Number(first)-1]||'';if(kind==='preview')return entry.previews[first]?.[Number(second)||0]||'';return ''}
function fileURL(paper){if(paper.sourceId)return url(paper.sourceId,'source');return /^data:application\//.test(paper.file?.data||'')?paper.file.data:''}
export async function exportMigration(values=currentRecords()){
 const store=validateRecords(values),ids=new Set(JSON.parse(store['shiti-papers-v1']).map(p=>p.sourceId).filter(Boolean)),entries={'manifest.json':strToU8(JSON.stringify({format:'badouban-migration-v1',exportedAt:new Date().toISOString(),store}))};let size=entries['manifest.json'].length;
 for(const id of ids){const record=await paper(id);for(const [name,blob]of [['metadata.json',new Blob([JSON.stringify(record.metadata)])],['document.pdf',record.pdf],['original'+record.metadata.extension,record.original]]){size+=blob.size;if(size>255*1024*1024)throw Error('迁移包超过 256 MB，请减少试卷后分批备份。');entries['papers/'+id+'/'+name]=[new Uint8Array(await blob.arrayBuffer()),{level:0}]}}
 return new Blob([zipSync(entries,{level:0})],{type:'application/zip'});
}
export async function importMigration(bytes,onProgress=()=>{}){
 if(bytes.byteLength>256*1024*1024)throw Error('迁移包超过 256 MB。');let size=0,count=0;const files=unzipSync(new Uint8Array(bytes),{filter:entry=>{if(++count>5000||entry.originalSize>256*1024*1024||(size+=entry.originalSize)>256*1024*1024)throw Error('迁移包解压后过大。');if(entry.name!=='manifest.json'&&!/^papers\/[a-f0-9-]{36}\/(metadata\.json|document\.pdf|original\.(pdf|doc|docx))$/.test(entry.name))throw Error('迁移包中包含不支持的文件。');return true}}),manifest=files['manifest.json']&&JSON.parse(strFromU8(files['manifest.json']));if(manifest?.format!=='badouban-migration-v1')throw Error('请选择八斗半导出的完整迁移包。');
 const store=validateRecords(manifest.store),ids=[...new Set(JSON.parse(store['shiti-papers-v1']).map(p=>p.sourceId).filter(Boolean))],staged=[],before=JSON.stringify(currentRecords());const {rebuildPaper}=await import('./processor.mjs');
 for(const [index,id]of ids.entries()){
  onProgress('正在恢复原卷 '+(index+1)+' / '+ids.length+'…');const prefix='papers/'+id+'/',raw=files[prefix+'metadata.json'],pdf=files[prefix+'document.pdf'];if(!raw||!pdf)throw Error('迁移包缺少原卷或题目索引。');const metadata=JSON.parse(strFromU8(raw));if(!['.pdf','.doc','.docx'].includes(metadata.extension)||!Array.isArray(metadata.questions))throw Error('试卷索引格式无效。');const original=files[prefix+'original'+metadata.extension];if(!original)throw Error('迁移包缺少原始附件。');metadata.id=id;const previous=await readPaper(id);if(previous){const a=new Uint8Array(await crypto.subtle.digest('SHA-256',await previous.pdf.arrayBuffer())),b=new Uint8Array(await crypto.subtle.digest('SHA-256',pdf));if(a.some((value,i)=>value!==b[i]))throw Error('原卷标识冲突，已保留当前设备文件。')}
  staged.push(await rebuildPaper({metadata,original:new Blob([original],{type:metadata.extension==='.pdf'?'application/pdf':'application/octet-stream'}),pdf:new Blob([pdf],{type:'application/pdf'})},onProgress));
 }
 if(before!==JSON.stringify(currentRecords()))throw Error('恢复过程中记录发生修改，请重新导入。');const old=await Promise.all(staged.map(r=>readPaper(r.id)));await writePapers(staged);try{replaceRecords(store)}catch(error){await writePapers(old.filter(Boolean));throw error}for(const record of staged)putURLs(record);return {sourceCount:ids.length};
}
async function handle(route,options){
 const target=new URL(route,baseURL),pathname=target.pathname.replace(baseURL.pathname.replace(/\/$/,''),'');
 if(pathname==='/api/health')return response({ok:true,browser:true});
 if(pathname==='/api/import'){
  const name=decodeURIComponent(new Headers(options.headers).get('X-File-Name')||'paper.pdf'),{importPaper}=await import('./processor.mjs'),bytes=options.body instanceof Blob?await options.body.arrayBuffer():options.body;const record=await importPaper(bytes,name,text=>{const target=document.querySelector('#importStatus');if(target)target.textContent=text});await writePaper(record);putURLs(record);return response(record.metadata);
 }
 if(pathname==='/api/roster-import'){const {importRoster}=await import('./roster.mjs'),name=decodeURIComponent(new Headers(options.headers).get('X-File-Name')||'roster.xlsx');return response(importRoster(options.body,name))}
 const match=pathname.match(/^\/api\/papers\/([a-f0-9-]{36})\/(metadata|source|document\.pdf|page|preview)$/);if(match){const record=await paper(match[1]);if(match[2]==='metadata')return response(record.metadata);if(match[2]==='source')return response(record.original,record.original.type||'application/octet-stream');if(match[2]==='document.pdf')return response(record.pdf,'application/pdf');if(match[2]==='page'){const blob=record.pages[Number(target.searchParams.get('number'))-1]?.blob;if(!blob)throw Error('页码超出试卷范围。');return response(blob,'image/png')}const blob=record.crops[target.searchParams.get('question')]?.original[Number(target.searchParams.get('part')||0)]?.blob;if(!blob)throw Error('未找到原题片段。');return response(blob,'image/png')}
 if(pathname==='/api/export'||pathname==='/api/export-batch'){
  const input=JSON.parse(options.body),record=await paper(input.paperId),{exportStudent,exportBatch}=await import('./exporter.mjs'),blob=pathname.endsWith('batch')?await exportBatch(record,input,text=>{const target=document.querySelector('#exportStatus');if(target)target.textContent=text}):await exportStudent(record,input.studentName,input.questionIds,input.format,{allowEmpty:input.allowEmpty===true,attendance:input.attendance,className:input.className,paperName:input.paperName});return response(blob,blob.type);
 }
 if(pathname==='/api/migration-export'){const input=options.body?JSON.parse(options.body):null;return response(await exportMigration(input?.store),'application/zip')}
 throw Error('免费浏览器版不支持该操作。');
}
async function request(route,options={}){const task=queue.then(()=>handle(route,options));queue=task.catch(error=>{BrowserService.lastError=error.stack||error.message});return task}
const ready=(async()=>{for(const record of await allPapers())putURLs(record)})();
export const BrowserService={ready,request,url,fileURL,baseOrigin:baseURL.href.replace(/\/$/,''),baseURL,exportMigration,importMigration};
export function installFetch(){const native=window.fetch.bind(window);window.fetch=(input,options={})=>{const target=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href),prefix=new URL('api/',baseURL);if(target.origin===prefix.origin&&target.pathname.startsWith(prefix.pathname))return request(target.href,options).catch(error=>new Response(JSON.stringify({error:error.message}),{status:400,headers:{'Content-Type':'application/json'}}));return native(input,options)}}
