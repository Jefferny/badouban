import {zipSync} from 'fflate';
import {exportQuestions} from './export-paper.mjs';
export function validateStudents(students){
 if(!Array.isArray(students)||!students.length||students.length>200)throw Error('请选择 1 至 200 名学生导出。');
 let count=0;
 for(const student of students){
  if(typeof student.studentName!=='string'||student.studentName.length>60||!Array.isArray(student.questionIds)||student.questionIds.length>300||student.questionIds.some(id=>typeof id!=='string'))throw Error('学生导出参数无效。');
  count+=student.questionIds.length;
 }
 if(count>6000)throw Error('本次题量过多，请分批导出。');
}
export function safeExportName(name){return String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/[. ]+$/g,'').slice(0,100)||'错题集'}
export async function exportBatch(metadata,dir,students,format,className=''){
 validateStudents(students);if(!['docx','pdf'].includes(format))throw Error('导出格式无效。');
 const entries={},cache=new Map();let size=0;
 for(const [index,student]of students.entries()){
  const bytes=await exportQuestions(metadata,dir,student.studentName||'未命名学生',student.questionIds,format,{allowEmpty:true,attendance:student.attendance,className,cache});
  size+=bytes.length;if(size>512*1024*1024)throw Error('导出文件超过 512 MB，请减少学生人数后分批导出。');
  const name=String(index+1).padStart(3,'0')+'-'+safeExportName((student.studentName||'未命名学生')+'-'+metadata.name+'-错题集')+'.'+format;
  entries[name]=[bytes,{level:0}];
 }
 return Buffer.from(zipSync(entries,{level:0}));
}
