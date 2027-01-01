import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const HEADER=/^(?:学生姓名|学员姓名|学生名字|学员名字|姓名|名字|学生|学员|studentname|name)$/i;
const EXCLUDE=/姓名|名字|学生|学员|名单|名册|序号|学号|班级|年级|学校|学院|教师|老师|家长|联系人|联系方式|电话|性别|年龄|备注|合计|总计|人数|出生|日期|成绩|数学|语文|英语|身份证|签字|住址|地址|分组|编号|班主任/;
const SURNAMES=new Set('赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝邬安常乐于傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯管卢莫房裘缪解应宗丁宣邓郁单杭洪包诸左石崔吉龚程嵇邢裴陆荣翁荀羊甄曲封储仲伊宁仇栾暴甘斜厉戎祖武符刘景詹龙叶幸司韶郜黎蓟薄印宿白怀蒲邰鄂索咸赖卓蔺屠蒙池乔阴胥能苍双闻莘党翟谭贡劳姬申扶堵冉宰郦雍桑桂牛寿通边扈燕冀浦尚农温庄晏柴瞿阎连茹习艾鱼容向古易慎戈廖庾终居衡步都耿满弘匡国文寇广禄阙东欧利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚简饶曾沙关查游权逯盖益桓公仝佟邝况仉牟帅佘佴哈谯笪年爱阳佟甯肖覃冼区阿朴纳岳栗迟银盛盖南宫尉迟司马欧阳上官诸葛东方皇甫夏侯公孙慕容令狐宇文司徒司空呼延端木'.split(''));
const array=value=>Array.isArray(value)?value:value==null?[]:[value];
const clean=value=>String(value??'').normalize('NFKC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u200b-\u200d\ufeff]/g,'').trim();
const heading=value=>clean(value).replace(/\([^)]*\)|（[^）]*）/g,'').replace(/[\s:：*＊]/g,'');
function name(value,trusted=false){
 let text=clean(value).replace(/^(?:学生姓名|学员姓名|姓名)\s*[:：]\s*/,'').replace(/^[（(]?\d+[)）.．、:：\s-]+/,'').trim();
 if(/[\p{Script=Han}]/u.test(text))text=text.replace(/\s+/g,'');else text=text.replace(/\s+/g,' ');
 if(!text||text.length>30||EXCLUDE.test(text)||/^(?:男|女|姓名|name|student|teacher|total|class|备注|缺勤|请假)$/i.test(text)||/\d|[，,、;；:：()（）\[\]<>!?。！？]/.test(text))return null;
 if(/^[\p{Script=Han}]{2,6}$/u.test(text)&&(trusted||SURNAMES.has(text[0])))return text;
 if(/^[\p{Script=Han}]{1,8}(?:[·•][\p{Script=Han}]{1,8}){1,3}$/u.test(text))return text.replace(/•/g,'·');
 if(trusted&&/^[A-Za-zÀ-ž][A-Za-zÀ-ž'’ .-]{1,29}$/.test(text))return text;
 return null;
}
function namesIn(value,trusted){const direct=name(value,trusted);if(direct)return [direct];return clean(value).split(/[\t\n,，、;；]+| {2,}/).map(v=>name(v,trusted)).filter(Boolean)}
function detectedClass(value){return clean(value).match(/(?:(?:七|八|九|初一|初二|初三|[789])年?级\s*)?(?:[（(]?[一二三四五六七八九十百\d]+[)）]?|[A-Za-z])\s*班/)?.[0].replace(/\s+/g,'')||''}
export function extractRosterNames(data,fileName='名单'){
 const groups=[];
 function add(label,names,className=''){const seen=new Set(),unique=names.filter(value=>{const key=clean(value).replace(/\s+/g,'').toLowerCase();if(!key||seen.has(key))return false;seen.add(key);return true});if(!unique.length)return;if(unique.length>1000)throw Error('单份班级名单超过 1000 人，请拆分后导入。');groups.push({label:clean(label)||'学生名单',className,names:unique,duplicateCount:names.length-unique.length})}
 for(const grid of array(data.grids)){
  const rows=array(grid.rows).map(row=>array(row).map(clean));let columns=[],classColumn=-1,foundHeader=false;
  const collected=new Map(),context=detectedClass([grid.name,...rows.slice(0,8).flat(),fileName].join(' '));let activeClass=context;
  function put(key,items){if(!collected.has(key))collected.set(key,[]);collected.get(key).push(...items)}
  for(const row of rows){
   const headers=row.map((value,i)=>HEADER.test(heading(value))?i:-1).filter(i=>i>=0);
   if(headers.length){columns=headers;classColumn=row.findIndex(value=>/^(?:班级|所在班级|所属班级)$/.test(heading(value)));foundHeader=true;continue}
   if(columns.length){if(classColumn>=0&&row[classColumn])activeClass=clean(row[classColumn]);for(const col of columns)put(activeClass,namesIn(row[col],true))}
  }
  if(!foundHeader&&!/教师|家长|联系人/.test(clean(grid.name)))for(const row of rows)put(context,row.flatMap(value=>namesIn(value,false)));
  for(const [className,names]of collected)add([grid.name,className].filter((s,i,a)=>s&&a.indexOf(s)===i).join(' · '),names,className);
 }
 if(!groups.length){
  const paragraphs=array(data.paragraphs).map(clean).filter(Boolean),context=detectedClass(paragraphs.slice(0,10).join(' ')+' '+fileName),names=[];
  for(const paragraph of paragraphs){
   const trusted=/^(?:学生姓名|学员姓名|姓名)\s*[:：]/.test(paragraph),text=paragraph.replace(/^(?:学生姓名|学员姓名|姓名)\s*[:：]/,'');
   const parts=text.split(/[\t\n,，、;；]+|\s+/).filter(Boolean),joined=parts.length>1&&parts.every(p=>/^[\p{Script=Han}]$/u.test(p))?parts.join(''):null;
   if(joined){const item=name(joined,trusted);if(item)names.push(item)}else for(const part of parts){const item=name(part,trusted);if(item)names.push(item)}
  }
  add(context||'Word 学生名单',names,context);
 }
 if(!groups.length)throw Error('未识别到学生姓名。请在姓名列标注“学生姓名”或“姓名”，Word 名单也可每行写一位学生。');
 return {groups};
}
export async function importRoster(bytes,fileName){
 const extension=path.extname(fileName).toLowerCase();if(!['.xlsx','.xls','.docx','.doc'].includes(extension))throw Error('请上传 Excel（XLSX / XLS）或 Word（DOCX / DOC）名单。');
 const tempRoot=path.join(root,'tmp','roster-imports');await fs.mkdir(tempRoot,{recursive:true});const dir=await fs.mkdtemp(path.join(tempRoot,'upload-'));
 try{
  const file=path.join(dir,'roster'+extension);await fs.writeFile(file,bytes);
  const {stdout}=await exec('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(root,'lib','read-roster.ps1'),'-InputFile',file],{windowsHide:true,encoding:'utf8',timeout:120000,maxBuffer:20*1024*1024});
  return extractRosterNames(JSON.parse(stdout.replace(/^\uFEFF/,'')),fileName);
 }catch(error){if(error.code==='ENOENT')throw Error('当前电脑无法运行名单读取服务。');if(error.killed)throw Error('名单读取超时，请关闭文件后拆分重试。');if(error.stderr)throw Error('名单读取失败，请确认文件未加密且格式正确。旧版 XLS / DOC 还需要本机 Excel / Word。');throw error}
 finally{if(dir.startsWith(tempRoot+path.sep))await fs.rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{})}
}
