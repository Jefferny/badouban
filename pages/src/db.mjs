export const baseURL=new URL('../',import.meta.url);
export const namespace='badouban-pages:'+baseURL.pathname;
let opening;
export function database(){return opening||=(new Promise((resolve,reject)=>{const request=indexedDB.open(namespace,1);request.onupgradeneeded=()=>request.result.createObjectStore('papers',{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(Error('浏览器无法打开文件存储，请允许网站保存数据后重试。'))}))}
async function transaction(mode,operation){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('papers',mode),request=operation(tx.objectStore('papers'));tx.oncomplete=()=>resolve(request?.result);tx.onerror=()=>reject(tx.error||Error('文件保存失败'));tx.onabort=()=>reject(tx.error||Error('文件保存被中止'))})}
export const readPaper=id=>transaction('readonly',store=>store.get(id));
export const allPapers=()=>transaction('readonly',store=>store.getAll());
export const writePaper=paper=>transaction('readwrite',store=>store.put(paper));
export async function writePapers(records){return transaction('readwrite',store=>{for(const record of records)store.put(record)})}
export function validateRecords(values){
 const keys=['shiti-math-v1','shiti-papers-v1','shiti-classes-v1'];if(!values||typeof values!=='object')throw Error('备份数据格式不正确。');const result={};for(const key of keys){if(typeof values[key]!=='string')throw Error('备份缺少班级、试卷或学生记录。');result[key]=values[key]}
 if(new Blob([JSON.stringify(result)]).size>20*1024*1024)throw Error('记录备份超过 20 MB。');const math=JSON.parse(result[keys[0]]),papers=JSON.parse(result[keys[1]]),classes=JSON.parse(result[keys[2]]);if(!math||!Array.isArray(math.students)||!Array.isArray(math.records)||!Array.isArray(papers)||!Array.isArray(classes))throw Error('备份中的数据结构无效。');
 for(const paper of papers){if(!paper||typeof paper.id!=='string'||!Array.isArray(paper.results||[]))throw Error('试卷记录格式无效。');if(paper.sourceId&&!/^[a-f0-9-]{36}$/.test(paper.sourceId))throw Error('原卷标识无效。');if(paper.sourceId&&paper.file)paper.file.data=new URL('api/papers/'+paper.sourceId+'/source',baseURL).href;else if(paper.file&&!/^data:application\/(pdf|msword|vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,/.test(paper.file.data||''))paper.file=null}
 result[keys[1]]=JSON.stringify(papers);return result;
}
export const recordKeys=['shiti-math-v1','shiti-papers-v1','shiti-classes-v1'];
export const recordKey=key=>namespace+':'+key;
export const PagesStore={getItem:key=>localStorage.getItem(recordKey(key)),setItem:(key,value)=>localStorage.setItem(recordKey(key),value)};
export function currentRecords(){return Object.fromEntries(recordKeys.map(key=>[key,PagesStore.getItem(key)||(key==='shiti-math-v1'?'{"students":[],"records":[]}':'[]')]))}
export function replaceRecords(values){const validated=validateRecords(values),previous=recordKeys.map(key=>[key,PagesStore.getItem(key)]);try{for(const key of recordKeys)PagesStore.setItem(key,validated[key])}catch(error){for(const [key,value]of previous){try{if(value===null)localStorage.removeItem(recordKey(key));else PagesStore.setItem(key,value)}catch{}}throw error}}
