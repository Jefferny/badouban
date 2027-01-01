(function(){
 let targetClass=null,groups=[],activeFile='',afterSave=null,sequence=0;
 function rawNames(){return $('#rosterNames').value.split(/\r?\n/).map(n=>n.trim()).filter(Boolean)}
 function names(){return PaperClasses.uniqueNames(rawNames())}
 function count(){const values=names(),removed=rawNames().length-values.length;$('#rosterCount').textContent=values.length+' 位学生'+(removed?' · 已忽略 '+removed+' 个重复姓名':'');$('#saveClassRoster').disabled=!values.length||values.length>1000}
 function showGroup(){const group=groups[Number($('#rosterGroup').value)];if(!group)return;$('#rosterNames').value=group.names.join('\n');$('#rosterImportStatus').textContent='已提取 '+group.names.length+' 个姓名'+(group.duplicateCount?'，已自动去重 '+group.duplicateCount+' 项':'')+'，请核对后保存。';count()}
 function open(classId,callback=null){
  const c=PaperClasses.get(classId);if(!c){alert('请先选择班级。');return}
  sequence++;targetClass=classId;afterSave=callback;groups=[];activeFile=c.rosterFileName||'';
  $('#classRosterForm').reset();$('#rosterDialogTitle').textContent=c.name+'名单';$('#rosterNames').value=PaperClasses.roster(classId).map(s=>s.name).join('\n');$('#rosterGroupField').hidden=true;$('#rosterImportStatus').textContent='';count();$('#classRosterDialog').showModal();
 }
 function notify(text){const notice=$('#rosterNotice');notice.textContent=text;notice.hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>{notice.hidden=true},6000)}
 function importIntoPaper(){
  const p=papers.find(p=>p.id===currentPaper),c=p&&PaperClasses.get(p.classId);if(!p||!c)return;
  const roster=PaperClasses.roster(c.id);
  if(!roster.length){const id=p.id;open(c.id,()=>{if(currentPaper===id)importIntoPaper()});return}
  let added=0,existing=0;
  const normalize=PaperClasses.nameKey;
  if(updateStatistics(p=>{
   for(const student of roster){
    const row=p.results.find(r=>normalize(r.studentName)===normalize(student.name));
    if(row){row.rosterStudentId=student.id;existing++}
    else{p.results.push({id:uid(),rosterStudentId:student.id,studentName:student.name,attendance:'正常到课',answers:[],createdAt:Date.now()});added++}
   }
  })){refreshStatistics();notify('已补充 '+added+' 位学生，已有 '+existing+' 位；原有出勤与答题记录已保留。')}
 }
 function install(){
  const dialog=document.createElement('dialog');dialog.className='modal class-roster-dialog';dialog.id='classRosterDialog';
  dialog.innerHTML='<div class="modal-head"><h2 id="rosterDialogTitle">班级名单</h2><button class="close" type="button" data-close="classRosterDialog" aria-label="关闭">×</button></div><form class="form" id="classRosterForm"><label class="field">导入 Excel / Word<input type="file" id="rosterFile" accept=".xlsx,.xls,.docx,.doc"><span class="paper-form-note">自动提取学生姓名，保存前可核对或修改。</span></label><label class="field" id="rosterGroupField" hidden>工作表 / 名单分组<select id="rosterGroup"></select></label><label class="field">学生姓名<textarea id="rosterNames" rows="8" maxlength="40000" placeholder="识别结果每行一位学生，重复姓名自动去重。"></textarea></label><div class="roster-summary"><span id="rosterCount"></span><span>每行一位学生</span></div><p class="workflow-status" id="rosterImportStatus" role="status"></p><div class="form-actions"><button type="button" class="btn secondary" data-close="classRosterDialog">取消</button><button type="submit" class="btn primary" id="saveClassRoster">保存名单</button></div></form>';
  const notice=document.createElement('div');notice.id='rosterNotice';notice.className='roster-notice';notice.setAttribute('role','status');notice.hidden=true;document.body.append(dialog,notice);
  $('#rosterNames').oninput=count;$('#rosterNames').onblur=()=>{$('#rosterNames').value=names().join('\n');count()};
  $('#rosterFile').onchange=async event=>{
   const file=event.target.files[0];if(!file)return;const token=++sequence;
   if(file.size>12*1024*1024){$('#rosterImportStatus').textContent='名单文件超过 12 MB，请拆分后上传。';return}
   const controls=[$('#rosterFile'),$('#rosterNames'),$('#rosterGroup'),$('#saveClassRoster')];controls.forEach(el=>el.disabled=true);$('#rosterImportStatus').textContent='正在读取名单并识别学生姓名…';
   try{
    const response=await PaperWorkflow.request('/api/roster-import',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-File-Name':encodeURIComponent(file.name)},body:await file.arrayBuffer()}),data=await response.json();
    if(token!==sequence||!dialog.open)return;groups=data.groups.map(group=>{const values=PaperClasses.uniqueNames(group.names);return {...group,names:values,duplicateCount:(group.duplicateCount||0)+group.names.length-values.length}});activeFile=file.name;
    const c=PaperClasses.get(targetClass),normalize=s=>String(s||'').replace(/[\s（）()·]/g,'');let index=groups.findIndex(g=>g.className&&normalize(g.className)===normalize(c.name));if(index<0)index=0;
    $('#rosterGroup').innerHTML=groups.map((g,i)=>'<option value="'+i+'">'+esc(g.label)+'（'+g.names.length+' 人）</option>').join('');$('#rosterGroup').value=index;$('#rosterGroupField').hidden=groups.length<2;showGroup();
   }catch(error){if(token===sequence&&dialog.open)$('#rosterImportStatus').textContent=error.message}
   finally{if(token===sequence){controls.forEach(el=>el.disabled=false);count()}}
  };
  $('#rosterGroup').onchange=showGroup;
  $('#classRosterForm').onsubmit=event=>{
   event.preventDefault();try{PaperClasses.setRoster(targetClass,names(),activeFile);dialog.close();render();const callback=afterSave;afterSave=null;if(callback)callback();else notify('班级名单已保存。')}
   catch(error){$('#rosterImportStatus').textContent=error.message}
  };
  dialog.addEventListener('close',()=>{if(dialog.open)return;sequence++;$('#rosterFile').disabled=false;$('#rosterNames').disabled=false;$('#rosterGroup').disabled=false});
  document.addEventListener('click',event=>{if(event.target.closest('button')?.id==='importClassRoster')importIntoPaper()});
 }
 window.ClassRoster={install,open,importIntoPaper};
})();
