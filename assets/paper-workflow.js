(function(){
const SEMESTERS=['七年级上','七年级下','八年级上','八年级下','九年级上','九年级下'];
let currentSemester=null,currentClass=null,managePapers=false;
const selectedPapers=new Set(),API=location.protocol==='file:'?'http://127.0.0.1:8765':location.origin;
async function request(route,options={}){
 let response;try{response=await fetch(API+route,{...options,signal:AbortSignal.timeout(600000)})}
 catch(e){throw Error(e.name==='TimeoutError'?'处理超时，请拆分试卷或减少学生人数后重试。':'请先双击“启动八斗半.cmd”启动本地解析服务。')}
 if(!response.ok){const value=await response.json().catch(()=>({}));throw Error(value.error||'处理失败，请重试。')}return response;
}
function paper(){return papers.find(p=>p.id===currentPaper)}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
function resetSemester(){currentSemester=null;currentClass=null;managePapers=false;selectedPapers.clear();PaperClasses.resetManagement()}
function enterClass(id){const c=PaperClasses.get(id);if(!c)return;currentClass=id;currentSemester=c.semester;managePapers=false;selectedPapers.clear();PaperClasses.resetManagement();page='papers';currentPaper=null;render();window.scrollTo({top:0,behavior:'instant'})}
function renderLibrary(){
 const visible=papers.filter(p=>p.classId===currentClass);
 for(const id of selectedPapers)if(!visible.some(p=>p.id===id))selectedPapers.delete(id);
 $('#content').innerHTML=PaperClasses.markup({semester:currentSemester,classId:currentClass,managePapers,selectedPapers});decorateWorkspace();
}
function deleteSelectedPapers(){
 if(!selectedPapers.size||!confirm('确定删除所选 '+selectedPapers.size+' 份试卷及其学生答题记录吗？'))return;
 const previous=papers;papers=papers.filter(p=>!selectedPapers.has(p.id));
 if(savePapers()){selectedPapers.clear();managePapers=false;render()}else papers=previous;
}
function open(edit=false){
 const p=edit?paper():null;
 if(!edit&&!PaperClasses.get(currentClass)){alert('请先创建或选择班级，再创建试卷。');return}
 editingPaper=p?.id||null;existingFile=p?.file||null;
 const form=$('#paperForm');form.reset();$('#paperDialogTitle').textContent=edit?'编辑试卷':'上传试卷';
 form.elements.paperName.value=p?.name||'';form.elements.paperName.readOnly=!edit;
 form.elements.semester.value=p?.semester||(SEMESTERS.includes(currentSemester)?currentSemester:'');
 form.elements.classId.innerHTML=PaperClasses.options(form.elements.semester.value,p?.classId||currentClass);
 $('#importStatus').textContent='';$('#fileNote').textContent=edit?'选择新文件将重新识别题目；不换文件可修改名称或所属班级。':'支持 PDF、Word（DOC / DOCX），含扫描版。';
 form.elements.file.required=!edit;$('#paperDialog').showModal();
}
async function preview(id){
 const p=paper(),q=p?.questionTemplate.find(q=>q.id===id);if(!p?.sourceId||!q)return;
 $('#sourceQuestionTitle').textContent='原卷第 '+q.number+' 题';$('#sourceQuestionContent').innerHTML='<p class="paper-form-note">读取原题…</p>';$('#sourceQuestionDialog').showModal();
 try{
  const data=await(await request('/api/papers/'+p.sourceId+'/metadata')).json(),source=data.questions.find(x=>x.id===id);if(!source)throw Error('此题未找到对应原文。');
  $('#sourceQuestionContent').innerHTML='<p class="paper-form-note">'+esc(source.type)+' · '+esc(source.knowledge.join(' / '))+' · '+esc(source.knowledgeConfidence)+'</p>'+source.regions.map((r,i)=>'<img class="source-question-image" alt="第'+esc(q.number)+'题原卷片段'+(i+1)+'" src="'+API+'/api/papers/'+p.sourceId+'/preview?question='+encodeURIComponent(id)+'&part='+i+'">').join('');
 }catch(error){$('#sourceQuestionContent').textContent=error.message}
}
function decorate(){
 if(page!=='papers')return;PaperClasses.ensure();const p=paper();
 if(p){currentSemester=PaperClasses.term(p);currentClass=p.classId}
 if(!p){renderLibrary();return}
 PaperPreview.mount(p);
 const actions=$('.grid-toolbar-actions');
 if(actions&&!$('#exportWrongQuestions')){
  for(const [id,text]of [['importClassRoster','导入班级名单'],['exportWrongQuestions','导出错题']]){
   const button=document.createElement('button');button.className='btn secondary';button.type='button';button.id=id;button.textContent=text;actions.append(button);
  }
 }
 if(!p.sourceId)return;
 document.querySelectorAll('[data-edit-question]').forEach(el=>{if(el.tagName==='SELECT')el.disabled=true;else el.readOnly=true;el.title='由试卷自动识别'});
 document.querySelectorAll('[data-question-header]').forEach(th=>{
  if(th.querySelector('[data-preview-question]'))return;const button=document.createElement('button');button.className='source-question-link';button.type='button';button.dataset.previewQuestion=th.dataset.questionHeader;button.textContent='查看原题';th.append(button);
 });
}
function install(){
 PaperClasses.install();ClassRoster.install();StudentExport.install();
 $('#paperForm').innerHTML='<label class="field">试卷名称<input name="paperName" required maxlength="100" placeholder="从试卷标题自动命名" readonly></label><label class="field">所属学期<select name="semester" required><option value="">请选择学期</option>'+SEMESTERS.map(s=>'<option>'+s+'</option>').join('')+'</select></label><label class="field">所属班级<select name="classId" required></select></label><label class="field">上传试卷<input name="file" type="file" accept=".pdf,.doc,.docx" required><span class="paper-form-note" id="fileNote"></span></label><p class="paper-form-note">识别在本机完成，题号、题型与知识点自动提取。</p><p id="importStatus" class="workflow-status" role="status"></p><div class="form-actions"><button class="btn secondary" type="button" data-close="paperDialog">取消</button><button class="btn primary" type="submit">识别并保存</button></div>';
 const form=$('#paperForm');form.elements.file.onchange=event=>{if(!editingPaper&&event.target.files[0])form.elements.paperName.value=event.target.files[0].name.replace(/\.[^.]+$/,'')};
 form.elements.semester.onchange=()=>{form.elements.classId.innerHTML=PaperClasses.options(form.elements.semester.value)};
 const dialog=document.createElement('dialog');dialog.className='modal source-question-dialog';dialog.id='sourceQuestionDialog';dialog.innerHTML='<div class="modal-head"><h2 id="sourceQuestionTitle">原题预览</h2><button class="close" type="button" data-close="sourceQuestionDialog" aria-label="关闭">×</button></div><div class="form" id="sourceQuestionContent"></div>';document.body.append(dialog);
 form.addEventListener('submit',async event=>{
  event.preventDefault();const f=event.target,name=f.elements.paperName.value.trim(),file=f.elements.file.files[0],button=f.querySelector('[type=submit]'),editing=papers.find(p=>p.id===editingPaper),semester=f.elements.semester.value,classId=f.elements.classId.value;
  if(!name||!SEMESTERS.includes(semester)||PaperClasses.get(classId)?.semester!==semester)return;
  if(!file&&editing){
   const previous={name:editing.name,semester:editing.semester,classId:editing.classId};Object.assign(editing,{name,semester,classId});
   if(savePapers()){currentSemester=semester;currentClass=classId;$('#paperDialog').close();render()}else Object.assign(editing,previous);return;
  }
  if(!file)return;
  if(editing?.results?.some(r=>resultAnswers(r).some(a=>a.status))&&!confirm('替换试卷会清空本卷答题勾选并保留学生姓名、出勤，是否继续？'))return;
  button.disabled=true;f.elements.file.disabled=true;$('#importStatus').textContent='正在转换试卷并识别题目，扫描件可能需要数分钟…';
  try{
   const data=await(await request('/api/import',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent(file.name)},body:await file.arrayBuffer()})).json(),before=JSON.stringify(papers);
   const parsed={name:editing?name:(data.detectedTitle||name),semester,classId,sourceId:data.id,file:{name:file.name,data:API+'/api/papers/'+data.id+'/source'},questions:'',questionTemplate:data.questions.map(q=>({id:q.id,number:q.number,type:q.type,note:q.note,knowledgeConfidence:q.knowledgeConfidence})),questionsConfigured:true,recognitionWarnings:data.warnings,sourcePageCount:data.pageCount,answerMatchedCount:data.questions.filter(q=>q.hasAnswer).length};
   if(editing){Object.assign(editing,parsed,{results:(editing.results||[]).map(r=>({...r,answers:[]}))});currentPaper=editing.id}
   else{const p={id:uid(),...parsed,results:[]};papers.push(p);currentPaper=p.id}
   if(savePapers()){currentSemester=semester;currentClass=classId;$('#paperDialog').close();render()}else papers=JSON.parse(before);
  }catch(error){$('#importStatus').textContent=error.message}finally{button.disabled=false;f.elements.file.disabled=false}
 });
 document.addEventListener('change',event=>{
  if(!event.target.hasAttribute('data-select-paper'))return;
  if(event.target.checked)selectedPapers.add(event.target.value);else selectedPapers.delete(event.target.value);
  $('#paperSelectedCount').textContent='已选 '+selectedPapers.size+' 份试卷';$('#deleteSelectedPapers').disabled=!selectedPapers.size;
 });
 document.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.dataset.class)enterClass(button.dataset.class);
  else if(button.dataset.semester){currentSemester=button.dataset.semester;currentClass=null;managePapers=false;selectedPapers.clear();page='papers';currentPaper=null;render();window.scrollTo({top:0,behavior:'instant'})}
  else if(button.id==='allSemesters'){resetSemester();render()}
  else if(button.id==='allClasses'){currentClass=null;managePapers=false;selectedPapers.clear();render()}
  else if(button.id==='managePapers'){managePapers=!managePapers;selectedPapers.clear();render()}
  else if(button.id==='deleteSelectedPapers')deleteSelectedPapers();
  else if(button.id==='exportWrongQuestions')StudentExport.open();
  else if(button.dataset.previewQuestion)preview(button.dataset.previewQuestion);
 });
}
window.PaperWorkflow={install,open,decorate,request,download,enterClass,resetSemester,getSemester:()=>currentSemester,getClass:()=>PaperClasses.get(currentClass),restoreSemester:value=>{currentSemester=value;currentClass=null;managePapers=false;selectedPapers.clear()}};
})();
