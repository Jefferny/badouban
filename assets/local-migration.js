(function(){
 function install(){
  if(window.BADOUTBAN_ONLINE)return;
  const dialog=document.createElement('dialog');dialog.className='modal';dialog.id='localMigrationDialog';dialog.innerHTML='<div class="modal-head"><h2>导出迁移备份</h2><button class="close" type="button" data-close="localMigrationDialog" aria-label="关闭">×</button></div><div class="form"><p class="paper-form-note">完整迁移包包含班级、名单、学生答题记录和原卷，用于导入网页版。</p><button type="button" class="btn primary migration-operation" id="downloadLocalMigration">导出完整迁移包</button><button type="button" class="btn secondary migration-operation" id="downloadLocalRecords">仅导出记录备份</button><p class="workflow-status" role="status" id="localMigrationStatus"></p></div>';document.body.append(dialog);
  function values(){return {'shiti-math-v1':JSON.stringify(data),'shiti-papers-v1':JSON.stringify(papers),'shiti-classes-v1':localStorage.getItem('shiti-classes-v1')||'[]'}}
  document.addEventListener('click',event=>{if(event.target.closest('button')?.id==='localMigration'){$('#localMigrationStatus').textContent='';dialog.showModal()}});
  $('#downloadLocalRecords').onclick=()=>{PaperWorkflow.download(new Blob([JSON.stringify({format:'badouban-records-v1',store:values(),exportedAt:new Date().toISOString()},null,2)],{type:'application/json'}),'八斗半-记录备份.json');$('#localMigrationStatus').textContent='记录备份已生成；此文件不包含原卷。'};
  $('#downloadLocalMigration').onclick=async()=>{const button=$('#downloadLocalMigration');button.disabled=true;$('#localMigrationStatus').textContent='正在整理原卷与记录…';try{const response=await PaperWorkflow.request('/api/migration-export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({store:values()})});PaperWorkflow.download(await response.blob(),'八斗半-完整迁移包.zip');$('#localMigrationStatus').textContent='迁移包已生成，请在网页版的数据管理中导入。'}catch(error){$('#localMigrationStatus').textContent=error.message}finally{button.disabled=false}};
 }
 window.LocalMigration={install};
})();
