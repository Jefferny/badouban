import {Document,Packer,Paragraph,TextRun,ImageRun,HeadingLevel} from 'docx';
import {PDFDocument} from 'pdf-lib';
import {zipSync} from 'fflate';
import {canvas,png,pieces} from './render.mjs';
import {validateStudents,safeExportName} from './generated/export-helpers.mjs';
async function labelImage(text){const surface=canvas(1400,110),context=surface.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,1400,110);context.fillStyle='#222';context.font='28px -apple-system, BlinkMacSystemFont, "Microsoft YaHei", sans-serif';context.fillText(String(text),12,65,1370);const blob=await png(surface);surface.width=0;return blob}
export async function exportStudent(record,student,ids,format,options={}){
 if(!['docx','pdf'].includes(format))throw Error('导出格式无效。');const unique=new Set(ids),metadata=record.metadata,questions=metadata.questions.filter(q=>unique.has(q.id));if(unique.size!==questions.length)throw Error('部分题目已无法对应原卷。');if(!questions.length&&!options.allowEmpty)throw Error('没有选择错题。');const title=student+'的错题集',groups=[],cache=options.cache||new Map();
 for(const q of questions){if(!cache.has(q.id)){const crops=record.crops[q.id];if(!crops)throw Error('未找到原题片段，请重新导入完整备份或试卷。');cache.set(q.id,{images:await pieces(crops.original),answers:await pieces(crops.answers)})}groups.push({q,...cache.get(q.id)})}
 const emptyText=options.attendance==='请假'?'本次出勤状态：请假，未统计答题错题。':'本次没有标记为 × 的题目。',context=[options.className,options.paperName||metadata.name].filter(Boolean).join(' · '),questionLabel=q=>'原卷第 '+q.number+' 题（'+q.type+'）',knowledge=q=>(q.knowledge||[q.note||'待识别']).join('、');
 if(format==='docx'){
  const children=[new Paragraph({text:title,heading:HeadingLevel.TITLE}),new Paragraph({text:context+'，共 '+questions.length+' 道错题',spacing:{after:240}})],heading=text=>new Paragraph({children:[new TextRun({text,bold:true})],spacing:{before:180,after:100},keepNext:true});
  async function imageParagraph(image){return new Paragraph({children:[new ImageRun({data:new Uint8Array(await image.blob.arrayBuffer()),type:'png',transformation:{width:640,height:Math.round(image.height/image.width*640)}})],spacing:{after:120}})}
  children.push(new Paragraph({text:'原题',heading:HeadingLevel.HEADING_1}));if(!groups.length)children.push(new Paragraph({text:emptyText}));for(const {q,images}of groups){children.push(heading(questionLabel(q)),new Paragraph({text:'知识点：'+knowledge(q),spacing:{after:120},keepNext:true}));for(const image of images)children.push(await imageParagraph(image))}
  if(groups.length){children.push(new Paragraph({text:'参考答案与试题解析',heading:HeadingLevel.HEADING_1,pageBreakBefore:true}));for(const {q,answers}of groups){children.push(heading(questionLabel(q)));if(answers.length)for(const image of answers)children.push(await imageParagraph(image));else for(const text of(q.answerText||'原卷未找到可可靠对应的参考答案与解析。').split('\n'))children.push(new Paragraph({text,spacing:{after:100}}))}}
  return Packer.toBlob(new Document({styles:{default:{document:{run:{font:'Microsoft YaHei',size:22}}}},sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:850,right:850,bottom:850,left:850}}},children}]}));
 }
 const pdf=await PDFDocument.create();pdf.setTitle(title);let page,y;function newPage(){page=pdf.addPage([595.28,841.89]);y=805}
 async function draw(blob,width,height,gap=10){if(!page||y-height<38)newPage();const image=await pdf.embedPng(await blob.arrayBuffer());page.drawImage(image,{x:38,y:y-height,width,height});y-=height+gap}
 async function label(text,height=32){await draw(await labelImage(text),519,height)}
 await label(title,38);await label(context+' · '+questions.length+' 道错题',30);await label('原题',35);if(!groups.length)await label(emptyText);for(const {q,images}of groups){await label(questionLabel(q)+' · '+knowledge(q),35);for(const image of images)await draw(image.blob,519,image.height/image.width*519,15)}
 if(groups.length){newPage();await label('参考答案与试题解析',35);for(const {q,answers}of groups){await label(questionLabel(q));if(answers.length)for(const image of answers)await draw(image.blob,519,image.height/image.width*519,15);else for(const text of(q.answerText||'原卷未找到可可靠对应的参考答案与解析。').split('\n'))await label(text)}}return new Blob([await pdf.save()],{type:'application/pdf'});
}
export async function exportBatch(record,input,progress=()=>{}){
 validateStudents(input.students);const entries={},cache=new Map();let size=0;for(const [index,student]of input.students.entries()){progress('正在生成 '+(index+1)+' / '+input.students.length+' 位学生的错题文档…');const blob=await exportStudent(record,student.studentName||'未命名学生',student.questionIds,input.format,{allowEmpty:true,attendance:student.attendance,className:input.className,paperName:input.paperName,cache});size+=blob.size;if(size>256*1024*1024)throw Error('导出超过 256 MB，请减少学生人数。');const name=String(index+1).padStart(3,'0')+'-'+safeExportName((student.studentName||'未命名学生')+'-'+(input.paperName||record.metadata.name)+'-错题集')+'.'+input.format;entries[name]=[new Uint8Array(await blob.arrayBuffer()),{level:0}];await new Promise(resolve=>setTimeout(resolve,0))}return new Blob([zipSync(entries,{level:0})],{type:'application/zip'});
}
