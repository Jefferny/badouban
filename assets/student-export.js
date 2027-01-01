(function(){
 let selected=new Set();
 function current(){return papers.find(p=>p.id===currentPaper)}
 function count(p,r){return r.attendance==='请假'?[]:paperSchema(p).filter(q=>answerFor(r,q)?.status==='错误').map(q=>q.id)}
 function sync(){
  const p=current(),total=(p.results||[]).length;$('#exportSelectionCount').textContent='已选 '+selected.size+' / '+total+' 位学生';
  $('#exportAllStudents').checked=selected.size===total&&total>0;$('#exportAllStudents').indeterminate=selected.size>0&&selected.size<total;
  document.querySelectorAll('[data-export-student]').forEach(el=>{el.checked=selected.has(el.value)});
  $('#exportFormatHint').textContent=selected.size>1?'每人一份文档，统一保存为 ZIP 压缩包。':'每人一份文档，原题在前，答案与解析在后。';
 }
 function open(all=false){
  const p=current();if(!p?.sourceId){alert('此试卷尚未自动解析，请编辑试卷并重新上传原文件。');return}
  if(!p.results?.length){alert('请先录入学生信息和答题情况。');return}
  selected=new Set(all?p.results.map(r=>r.id):[p.results[0].id]);
  $('#exportStudentList').innerHTML=p.results.map(r=>`<label class="export-student"><input type="checkbox" data-export-student value="${esc(r.id)}"><span>${esc(r.studentName||'未命名学生')}</span><small>${r.attendance==='请假'?'请假':count(p,r).length+' 道错题'}</small></label>`).join('');
  $('#exportClassName').textContent=[PaperWorkflow.getClass()?.name,p.name].filter(Boolean).join(' · ');$('#exportStatus').textContent='';sync();$('#wrongExportDialog').showModal();
 }
 function install(){
  const dialog=document.createElement('dialog');dialog.className='modal student-export-dialog';dialog.id='wrongExportDialog';
  dialog.innerHTML='<div class="modal-head"><h2>导出学生错题</h2><button class="close" type="button" data-close="wrongExportDialog" aria-label="关闭">×</button></div><form class="form" id="wrongExportForm"><p class="paper-form-note" id="exportClassName"></p><div class="export-students-toolbar"><label><input type="checkbox" id="exportAllStudents">全选</label><button type="button" class="source-question-link" id="exportWholeClass">选择全班</button><span id="exportSelectionCount"></span></div><div class="export-student-list" id="exportStudentList"></div><label class="field">文件格式<select id="exportFormat"><option value="docx">Word（.docx）</option><option value="pdf">PDF（.pdf）</option></select></label><label class="field">保存方式<select id="exportSaveMode"><option value="choose">选择本地保存路径</option><option value="download">使用浏览器下载目录</option></select></label><p class="paper-form-note" id="exportFormatHint"></p><p class="paper-form-note">无错题、请假学生会生成说明页。</p><p class="workflow-status" id="exportStatus" role="status"></p><div class="form-actions"><button class="btn secondary" type="button" data-close="wrongExportDialog">取消</button><button class="btn primary" type="submit">导出到电脑</button></div></form>';
  document.body.append(dialog);
  $('#exportAllStudents').onchange=event=>{selected=event.target.checked?new Set(current().results.map(r=>r.id)):new Set();sync()};
  $('#exportWholeClass').onclick=()=>{selected=new Set(current().results.map(r=>r.id));sync()};
  $('#exportStudentList').onchange=event=>{if(!event.target.matches('[data-export-student]'))return;if(event.target.checked)selected.add(event.target.value);else selected.delete(event.target.value);sync()};
  $('#wrongExportForm').onsubmit=async event=>{
   event.preventDefault();const p=current(),students=p.results.filter(r=>selected.has(r.id)).map(r=>({studentName:r.studentName||'未命名学生',attendance:r.attendance,questionIds:count(p,r)}));
   if(!students.length){$('#exportStatus').textContent='请至少选择一名学生。';return}
   const format=$('#exportFormat').value,batch=students.length>1,extension=batch?'zip':format,className=PaperWorkflow.getClass()?.name||'',name=String(batch?className||'全班':students[0].studentName)+'-'+p.name+(batch?'-'+(format==='pdf'?'PDF':'Word'):'')+'-错题集.'+extension;
   const filename=name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,180),choose=$('#exportSaveMode').value==='choose',form=event.target,button=form.querySelector('[type=submit]');
   const controls=[...form.querySelectorAll('input,select,button')];controls.forEach(el=>el.disabled=true);let handle;
   try{
    if(choose&&typeof window.showSaveFilePicker==='function'){
     try{handle=await window.showSaveFilePicker({suggestedName:filename,types:[{description:batch?'学生错题压缩包':format==='pdf'?'PDF 文档':'Word 文档',accept:batch?{'application/zip':['.zip']}:format==='pdf'?{'application/pdf':['.pdf']}:{'application/vnd.openxmlformats-officedocument.wordprocessingml.document':['.docx']}}]})}
     catch(error){if(!['SecurityError','NotSupportedError'].includes(error.name))throw error}
    }
    $('#exportStatus').textContent='正在生成 '+students.length+' 位学生的错题文档…';
    const native=choose&&!handle,route='/api/export'+(batch?'-batch':'')+(native?'-save':''),input={paperId:p.sourceId,paperName:p.name,className,format,...(batch?{students}:{...students[0],allowEmpty:true})};
    const response=await PaperWorkflow.request(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
    if(native){const saved=await response.json();$('#exportStatus').textContent=saved.cancelled?'已取消保存。':'已保存 '+students.length+' 份文档到：'+saved.path}
    else if(handle){const writable=await handle.createWritable();try{await writable.write(await response.blob());await writable.close()}catch(error){await writable.abort().catch(()=>{});throw error}$('#exportStatus').textContent='已保存到所选位置：'+handle.name+'（'+students.length+' 份文档）'}
    else{PaperWorkflow.download(await response.blob(),filename);$('#exportStatus').textContent='已生成 '+students.length+' 份文档，请查看浏览器下载记录。'}
   }catch(error){$('#exportStatus').textContent=error.name==='AbortError'?'已取消保存。':error.message}
   finally{controls.forEach(el=>el.disabled=false);button.disabled=false}
  };
 }
 window.StudentExport={install,open};
})();
