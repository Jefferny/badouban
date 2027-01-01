(function(){
const API=location.protocol==='file:'?'http://127.0.0.1:8765':location.origin;
const states=new Map(),documents=new Map();
async function metadata(id){
 if(!documents.has(id))documents.set(id,(async()=>{
  let response;try{response=await fetch(API+'/api/papers/'+id+'/metadata',{signal:AbortSignal.timeout(15000)})}catch{throw Error('请先双击“启动八斗半.cmd”启动本地服务，再重试预览。')}
  const data=await response.json();if(!response.ok)throw Error(data.error||'暂时无法读取试卷。');return data;
 })().catch(error=>{documents.delete(id);throw error}));
 return documents.get(id);
}
function mount(p){
 const details=document.querySelector('.paper-material'),content=details?.querySelector('.material-content');
 if(!content||content.querySelector('.paper-preview'))return;
 const label=details.querySelector('.material-label');if(label?.firstChild)label.firstChild.textContent='预览试卷 ';
 const note=content.querySelector('.paper-form-note');if(note)note.remove();
 const viewer=document.createElement('section');viewer.className='paper-preview';viewer.setAttribute('aria-label','原卷预览');
 const key=p.id+':'+(p.sourceId||p.file?.name||''),state=states.get(key)||{open:false,page:1,zoom:'fit'};states.set(key,state);
 if(!p.sourceId){
  if(p.file&&/\.pdf$/i.test(p.file.name)){
   const frame=document.createElement('iframe');frame.className='paper-preview-legacy';frame.title='PDF 原卷预览';frame.loading='lazy';
   viewer.append(frame);const load=()=>{state.open=details.open;if(details.open&&!frame.src)frame.src=p.file.data};details.addEventListener('toggle',load);if(state.open){details.open=true;load()}
  }else{const hint=document.createElement('p');hint.className='paper-preview-status';hint.textContent=p.file?'这份历史 Word 尚未生成预览，请在“编辑试卷”中重新上传。':'此试卷尚未上传原文件。';viewer.append(hint)}
  content.append(viewer);return;
 }
 viewer.innerHTML=`<div class="paper-preview-toolbar"><span class="paper-preview-name"></span><div class="paper-preview-controls"><button type="button" class="paper-preview-arrow" data-preview-prev aria-label="上一页" disabled>‹</button><label class="paper-preview-pagination"><input type="number" aria-label="预览页码" min="1" value="1" disabled><span data-preview-total>/ —</span></label><button type="button" class="paper-preview-arrow" data-preview-next aria-label="下一页" disabled>›</button><select class="paper-preview-zoom" aria-label="预览缩放"><option value="fit">适应宽度</option><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option></select></div></div><div class="paper-preview-stage" tabindex="0" aria-label="试卷页面，可滚动查看"><div class="paper-preview-status" role="status"><span>正在读取试卷…</span><button type="button" class="source-question-link" data-preview-retry hidden>重试</button></div><img class="paper-preview-image" alt="" hidden></div>`;
 content.append(viewer);viewer.querySelector('.paper-preview-name').textContent=p.file?.name||p.name;
 const image=viewer.querySelector('img'),stage=viewer.querySelector('.paper-preview-stage'),status=viewer.querySelector('[role=status]'),message=status.querySelector('span'),retry=viewer.querySelector('[data-preview-retry]'),input=viewer.querySelector('input'),total=viewer.querySelector('[data-preview-total]'),previous=viewer.querySelector('[data-preview-prev]'),next=viewer.querySelector('[data-preview-next]'),zoom=viewer.querySelector('select');
 let data,loading=false;zoom.value=state.zoom;
 function scale(){image.style.width=state.zoom==='fit'?'100%':Math.round((data?.pages?.[state.page-1]?.width||595)*96/72*Number(state.zoom))+'px';image.style.maxWidth=state.zoom==='fit'?'1000px':'none'}
 function showPage(){
  input.value=state.page;input.max=data.pageCount;input.disabled=false;total.textContent='/ '+data.pageCount;previous.disabled=state.page<=1;next.disabled=state.page>=data.pageCount;
  status.hidden=false;retry.hidden=true;message.textContent='正在加载第 '+state.page+' 页…';image.hidden=true;scale();stage.scrollTo(0,0);
  image.alt=(p.name||'试卷')+' · 第 '+state.page+' 页';image.src=API+'/api/papers/'+p.sourceId+'/page?number='+state.page;
 }
 image.onload=()=>{if(!viewer.isConnected)return;status.hidden=true;image.hidden=false};
 image.onerror=()=>{if(!viewer.isConnected)return;image.hidden=true;status.hidden=false;message.textContent='此页暂时无法加载，请确认本地服务已启动。';retry.hidden=false};
 async function load(){
  if(loading||!viewer.isConnected)return;loading=true;
  try{data=await metadata(p.sourceId);if(!viewer.isConnected)return;state.page=Math.max(1,Math.min(state.page,data.pageCount));showPage()}
  catch(error){if(viewer.isConnected){message.textContent=error.message;retry.hidden=false}}finally{loading=false}
 }
 function turn(page){if(!data)return;state.page=Math.max(1,Math.min(Math.trunc(Number(page))||1,data.pageCount));showPage()}
 previous.onclick=()=>turn(state.page-1);next.onclick=()=>turn(state.page+1);input.onchange=()=>turn(input.value);input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();turn(input.value)}};
 zoom.onchange=()=>{state.zoom=zoom.value;scale()};retry.onclick=()=>{documents.delete(p.sourceId);retry.hidden=true;message.textContent='正在读取试卷…';load()};
 details.addEventListener('toggle',()=>{state.open=details.open;if(details.open&&!data)load()});
 if(state.open){details.open=true;load()}
}
window.PaperPreview={mount};
})();
