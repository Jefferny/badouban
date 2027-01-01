(function(){
 const KEY='shiti-classes-v1',LEGACY='历史试卷（未分学期）',TERMS=['七年级上','七年级下','八年级上','八年级下','九年级上','九年级下'];
 let classes=[],managing=false,managementSemester=null;const selectedClasses=new Set();try{const value=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(value))classes=value.filter(c=>c&&typeof c.id==='string'&&typeof c.name==='string'&&typeof c.semester==='string')}catch(error){console.warn('无法读取班级数据',error)}
 const term=p=>TERMS.includes(p.semester)?p.semester:LEGACY;
 function save(){try{localStorage.setItem(KEY,JSON.stringify(classes))}catch{throw Error('班级保存失败，浏览器存储不可用或空间不足。')}}
 function get(id){return classes.find(c=>c.id===id)}
 function resetManagement(){managing=false;selectedClasses.clear();managementSemester=null}
 function nameKey(value){return String(value??'').normalize('NFKC').replace(/[\s\u200b-\u200d\ufeff]/g,'').toLowerCase()}
 function cleanName(value){const text=String(value??'').normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'').trim();return /\p{Script=Han}/u.test(text)?text.replace(/\s+/g,''):text.replace(/\s+/g,' ')}
 function uniqueNames(values){const seen=new Set();return values.map(cleanName).filter(value=>{const key=nameKey(value);if(!key||seen.has(key))return false;seen.add(key);return true})}
 function roster(id){const seen=new Set();return (get(id)?.roster||[]).filter(student=>{if(!student||typeof student.id!=='string'||typeof student.name!=='string')return false;const key=nameKey(student.name);if(!key||seen.has(key))return false;seen.add(key);return true}).map(student=>({...student,name:cleanName(student.name)}))}
 function setRoster(id,names,fileName=''){
  const c=get(id);if(!c)throw Error('此班级已不存在，请重新选择。');
  if(!Array.isArray(names)||names.some(n=>typeof n!=='string'))throw Error('名单格式无效。');const values=uniqueNames(names);
  if(!values.length||values.length>1000||values.some(n=>n.length>30))throw Error('去重后的名单应包含 1 至 1000 位学生，每行一个姓名，不超过 30 个字。');
  const previous=JSON.stringify(classes),available=new Map(roster(id).map(student=>[nameKey(student.name),student]));
  c.roster=values.map(name=>({...available.get(nameKey(name)),id:available.get(nameKey(name))?.id||uid(),name}));c.rosterFileName=fileName||c.rosterFileName||'';c.rosterUpdatedAt=Date.now();
  try{save()}catch(error){classes=JSON.parse(previous);throw error}
 }
 function syncManagement(){
  const count=$('#classSelectionCount');if(count)count.textContent='已选 '+selectedClasses.size+' 个班级';
  if($('#deleteSelectedClasses'))$('#deleteSelectedClasses').disabled=!selectedClasses.size;
  if($('#importRosterForClass'))$('#importRosterForClass').disabled=selectedClasses.size!==1;
  const all=$('#selectAllClasses');if(all){const total=classes.filter(c=>c.semester===PaperWorkflow.getSemester()).length;all.checked=total>0&&selectedClasses.size===total;all.indeterminate=selectedClasses.size>0&&selectedClasses.size<total}
 }
 function deleteSelected(){
  const semester=PaperWorkflow.getSemester(),ids=new Set([...selectedClasses].filter(id=>get(id)?.semester===semester));if(!ids.size)return;
  const affected=papers.filter(p=>ids.has(p.classId)),records=affected.reduce((sum,p)=>sum+(p.results||[]).length,0);
  if(!confirm('确定删除所选 '+ids.size+' 个班级吗？\n将同时删除班级名单、'+affected.length+' 份试卷及 '+records+' 条学生答题记录。此操作无法撤销。'))return;
  const previousClasses=classes,previousPapers=papers,oldClassText=JSON.stringify(classes),oldPaperText=JSON.stringify(papers);
  try{
   const nextClasses=classes.filter(c=>!ids.has(c.id)),nextPapers=papers.filter(p=>!ids.has(p.classId));
   localStorage.setItem(PAPER_KEY,JSON.stringify(nextPapers));
   try{localStorage.setItem(KEY,JSON.stringify(nextClasses))}catch(error){localStorage.setItem(PAPER_KEY,oldPaperText);throw error}
   classes=nextClasses;papers=nextPapers;resetManagement();render();
  }catch(error){classes=previousClasses;papers=previousPapers;try{localStorage.setItem(KEY,oldClassText);localStorage.setItem(PAPER_KEY,oldPaperText)}catch{}alert('删除保存失败，已保留当前页面的原始数据，请确认浏览器存储可用后重试。')}
 }
 function ensure(){
  let changed=false;
  for(const p of papers){
   if(get(p.classId)?.semester===term(p))continue;
   const semester=term(p),id='unassigned:'+semester;
   if(!get(id))classes.push({id,name:'待整理班级',semester,createdAt:Date.now()});
   p.classId=id;changed=true;
  }
  if(changed){try{save();savePapers()}catch(error){console.warn(error.message)}}
 }
 function options(semester,selected=''){return '<option value="">请选择班级</option>'+classes.filter(c=>c.semester===semester).map(c=>`<option value="${esc(c.id)}" ${c.id===selected?'selected':''}>${esc(c.name)}</option>`).join('')}
 function markup({semester,classId,managePapers,selectedPapers}){
  if(classId||managementSemester!==semester){resetManagement();managementSemester=semester}
  for(const id of selectedClasses)if(get(id)?.semester!==semester)selectedClasses.delete(id);
  const current=get(classId),terms=TERMS.concat(papers.some(p=>term(p)===LEGACY)||classes.some(c=>c.semester===LEGACY)?[LEGACY]:[]),visible=papers.filter(p=>p.classId===classId),items=classes.filter(c=>c.semester===semester);
  const title=current?.name||semester||'试题统计',description=current?semester+' · 本班试卷与答题记录':semester?'选择班级，整理本学期的试卷。':'选择学期，整理班级与试卷。';
  let body;
  if(!semester)body=`<div class="term-grid">${terms.map(t=>`<button class="term-card" data-semester="${esc(t)}" data-half="${t.endsWith('上')?'upper':'lower'}"><span class="term-grade">${TERMS.includes(t)?esc(t.slice(0,-1)):'历史试卷'}</span><span class="term-season">${TERMS.includes(t)?(t.endsWith('上')?'上学期':'下学期'):'未分学期'}</span><span class="term-count">${classes.filter(c=>c.semester===t).length} 个班级 · ${papers.filter(p=>term(p)===t).length} 份试卷</span></button>`).join('')}</div>`;
  else if(!current)body=`${managing?`<div class="class-management"><label><input type="checkbox" id="selectAllClasses" ${selectedClasses.size===items.length&&items.length?'checked':''}>全选</label><span id="classSelectionCount">已选 ${selectedClasses.size} 个班级</span><button type="button" class="btn secondary" id="importRosterForClass" ${selectedClasses.size===1?'':'disabled'} title="选择一个班级导入名单">导入 Excel / Word 名单</button><button type="button" class="btn delete-classes" id="deleteSelectedClasses" ${selectedClasses.size?'':'disabled'}>删除班级</button><button type="button" class="btn secondary" id="finishClassManagement">完成</button></div>`:''}<div class="class-grid">${items.length?items.map(c=>`<article class="class-card">${managing?`<label class="class-choice"><input type="checkbox" data-select-class value="${esc(c.id)}" ${selectedClasses.has(c.id)?'checked':''}>选择此班级</label>`:''}<button class="class-open" data-class="${esc(c.id)}"><span class="class-card-label">${esc(c.semester)}</span><h2>${esc(c.name)}</h2><span class="class-card-count">${roster(c.id).length} 位学生 · ${papers.filter(p=>p.classId===c.id).length} 份试卷</span></button></article>`).join(''):'<div class="empty"><strong>本学期还没有班级</strong></div>'}</div>`;
  else body=`${managePapers?`<div class="paper-batch-bar"><span id="paperSelectedCount">已选 ${selectedPapers.size} 份试卷</span><button class="btn secondary" id="deleteSelectedPapers" ${selectedPapers.size?'':'disabled'}>删除所选试卷</button></div>`:''}<div class="paper-grid">${visible.length?visible.map(p=>`<article class="paper-card semester-paper">${managePapers?`<label class="paper-choice"><input type="checkbox" data-select-paper value="${esc(p.id)}" ${selectedPapers.has(p.id)?'checked':''}><span>选择此试卷</span></label>`:''}<button class="paper-open" data-open-paper="${esc(p.id)}"><span class="cat-icon during">▤</span><h3>${esc(p.name)}</h3><p>${(p.results||[]).length} 位学生 · ${(p.questionTemplate||[]).length} 道题目</p></button></article>`).join(''):'<div class="empty"><strong>本班还没有试卷</strong></div>'}</div>`;
  return `<div class="welcome"><div><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="actions">${current?'<button class="btn secondary" id="allClasses">全部班级</button><button class="btn secondary" id="editClass">编辑班级</button><button class="btn secondary" id="manageClassRoster">班级名单</button>':semester?'<button class="btn secondary" id="allSemesters">全部学期</button>':''}${semester&&!current&&TERMS.includes(semester)?'<button class="btn primary" id="newClass">＋ 创建班级</button>':''}${semester&&!current&&items.length?`<button class="btn secondary" id="manageClasses">${managing?'退出管理':'管理班级'}</button>`:''}${current&&TERMS.includes(semester)?'<button class="btn primary" id="newPaper">＋ 创建试卷</button>':''}${current&&visible.length?`<button class="btn secondary" id="managePapers">${managePapers?'完成管理':'管理试卷'}</button>`:''}</div></div>${body}`;
 }
 function install(){
  const dialog=document.createElement('dialog');dialog.className='modal';dialog.id='classDialog';dialog.innerHTML='<div class="modal-head"><h2 id="classDialogTitle">创建班级</h2><button class="close" type="button" data-close="classDialog" aria-label="关闭">×</button></div><form class="form" id="classForm"><p class="paper-form-note" id="classSemester"></p><label class="field">班级名称<input name="className" required maxlength="60" placeholder="例如：七年级 1 班"></label><p class="workflow-status" id="classStatus" role="status"></p><div class="form-actions"><button type="button" class="btn secondary" data-close="classDialog">取消</button><button type="submit" class="btn primary">保存班级</button></div></form>';document.body.append(dialog);
  let editing=null,semester=null;
  document.addEventListener('click',event=>{
   const button=event.target.closest('button');if(!button||!['newClass','editClass'].includes(button.id))return;
   editing=button.id==='editClass'?PaperWorkflow.getClass():null;semester=PaperWorkflow.getSemester();if(!semester)return;
   $('#classDialogTitle').textContent=editing?'编辑班级':'创建班级';$('#classSemester').textContent=semester;$('#classStatus').textContent='';$('#classForm').elements.className.value=editing?.name||'';dialog.showModal();
  });
  $('#classForm').onsubmit=event=>{
   event.preventDefault();const name=event.target.elements.className.value.trim();if(!name)return;
   if(classes.some(c=>c.semester===semester&&c.id!==editing?.id&&c.name===name)){$('#classStatus').textContent='本学期已有同名班级，请使用不同名称。';return}
   const previous=JSON.stringify(classes),entry=editing||{id:uid(),semester,createdAt:Date.now()};entry.name=name;if(!editing)classes.push(entry);
   try{save();dialog.close();PaperWorkflow.enterClass(entry.id)}catch(error){classes=JSON.parse(previous);editing=editing?get(editing.id):null;$('#classStatus').textContent=error.message}
  };
  document.addEventListener('change',event=>{
   const el=event.target;
   if(el.hasAttribute('data-select-class')){if(el.checked)selectedClasses.add(el.value);else selectedClasses.delete(el.value);syncManagement()}
   else if(el.id==='selectAllClasses'){selectedClasses.clear();if(el.checked)classes.filter(c=>c.semester===PaperWorkflow.getSemester()).forEach(c=>selectedClasses.add(c.id));render()}
  });
  document.addEventListener('click',event=>{
   const button=event.target.closest('button');if(!button)return;
   if(button.id==='manageClasses'){managing=!managing;selectedClasses.clear();render()}
   else if(button.id==='finishClassManagement'){resetManagement();render()}
   else if(button.id==='deleteSelectedClasses')deleteSelected();
   else if(button.id==='importRosterForClass'&&selectedClasses.size===1)ClassRoster.open([...selectedClasses][0]);
   else if(button.id==='manageClassRoster')ClassRoster.open(PaperWorkflow.getClass()?.id);
  });
 }
 window.PaperClasses={ensure,get,options,markup,install,term,resetManagement,roster,setRoster,nameKey,uniqueNames};
})();
