import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createCanvas,DOMMatrix,ImageData,Path2D,loadImage} from '@napi-rs/canvas';
import {classifyKnowledge,detectType} from './curriculum.mjs';
globalThis.DOMMatrix=DOMMatrix;globalThis.ImageData=ImageData;globalThis.Path2D=Path2D;
const require=createRequire(import.meta.url),execFileAsync=promisify(execFile);
const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
const packageRoot=path.dirname(require.resolve('pdfjs-dist/package.json'));
let ocrWorker;
export async function closeOCR(){if(ocrWorker){await ocrWorker.terminate();ocrWorker=null}}
async function recognize(image){
 if(!ocrWorker){const {createWorker}=await import('tesseract.js');const langDir=path.resolve('.data/tessdata');await fs.mkdir(langDir,{recursive:true});for(const code of ['chi_sim','eng']){const source=require('@tesseract.js-data/'+code);await fs.copyFile(path.join(source.langPath,code+'.traineddata.gz'),path.join(langDir,code+'.traineddata.gz'))}ocrWorker=await createWorker(['chi_sim','eng'],1,{langPath:langDir,cachePath:langDir,gzip:true});}
 const {data}=await ocrWorker.recognize(image,{}, {blocks:true});
 const lines=[];for(const block of data.blocks||[])for(const paragraph of block.paragraphs||[])for(const line of paragraph.lines||[])lines.push({text:line.text.trim(),x:line.bbox.x0,y:line.bbox.y0,w:line.bbox.x1-line.bbox.x0,h:line.bbox.y1-line.bbox.y0});return lines;
}
export async function convertWord(input,output){
 try{await execFileAsync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.resolve('lib/convert-word.ps1'),'-InputFile',input,'-OutputFile',output],{windowsHide:true,timeout:180000,maxBuffer:1024*1024})}
 catch(e){throw Error('Word 转换失败。请确认本机 Microsoft Word 可正常打开该文件，或将试卷另存为 PDF 后上传。'+String(e.stderr||e.message).slice(0,300))}
}
function numbered(text){const m=text.match(/^\s*(\d{1,3})\s*[.．、﹒](?!\d)\s*(.*)/);return m?{number:m[1],tail:m[2]}:null}
function sectionType(text){return /^[一二三四五六七八九十]+[、.．\s]|^(?:选择题|填空题|判断题|解答题|计算题|证明题)/.test(text)&&/选择|填空|判断|解答|计算|证明|综合/.test(text)?text:null}
export function splitQuestions(pages){
 const streams=[],warnings=[];
 for(const [pageIndex,originalPage]of pages.entries()){
  const page={...originalPage,lines:originalPage.lines.map(l=>({...l,text:l.text.replace(/([\p{Script=Han}])\s+(?=[\p{Script=Han}])/gu,'$1')}))};
  const anchors=page.lines.filter(l=>numbered(l.text)),twoColumns=anchors.some(l=>l.x>page.width*.45)&&anchors.some(l=>l.x<page.width*.35);
  for(const [left,right]of(twoColumns?[[0,page.width/2],[page.width/2,page.width]]:[[0,page.width]]))streams.push({page:pageIndex,left,right,top:12,bottom:page.height-12,lines:page.lines.filter(l=>l.x>=left&&l.x<right).sort((a,b)=>a.y-b.y||a.x-b.x)});
 }
 const questions=[],answers=[];let current=null,section='',answerMode=false,answerSectionFound=false;
 function finish(){if(!current)return;current.text=current.parts.join('\n');delete current.parts;if(current.isAnswer)answers.push(current);else{current.rawNumber=current.number;current.type=detectType(current.text,current.section);Object.assign(current,classifyKnowledge(current.text));current.note=current.knowledge.join(' / ');questions.push(current)}current=null}
 for(const stream of streams){let segmentTop=current?stream.top:null;const append=bottom=>{if(current&&segmentTop!==null&&bottom>segmentTop+2)current.regions.push({page:stream.page,left:stream.left,right:stream.right,top:segmentTop,bottom})};
  for(const line of stream.lines){
   const compact=line.text.replace(/\s/g,'');
   if(/^(?:参考答案|答案与解析|答案解析|参考解答|试题解析|参考答案及解析|答案和解析)/.test(compact)){append(Math.max(stream.top,line.y-5));finish();answerMode=true;answerSectionFound=true;section='';segmentTop=null;continue}
   if(/第\s*\d+\s*页|共\s*\d+\s*页|^page\s*\d+/i.test(line.text)&&line.y>stream.bottom*.85){stream.bottom=Math.min(stream.bottom,line.y-5);continue}
   const heading=sectionType(line.text);if(heading){append(Math.max(stream.top,line.y-5));finish();section=heading;segmentTop=null;continue}
   if(answerMode){const keys=[...line.text.matchAll(/(\d{1,3})\s*[.．、](?!\d)/g)];if(keys.length>1){append(Math.max(stream.top,line.y-4));finish();segmentTop=null;keys.forEach((key,i)=>answers.push({number:key[1],section,text:line.text.slice(key.index,keys[i+1]?.index).trim(),regions:[],isAnswer:true,compact:true}));continue}}
   const mark=numbered(line.text)||(answerMode&&line.text.match(/^第\s*(\d{1,3})\s*题[:：]?/)?.[1]?{number:line.text.match(/^第\s*(\d{1,3})\s*题/)[1]}:null);
   if(mark){append(Math.max(stream.top,line.y-4));finish();current={number:mark.number,section,isAnswer:answerMode,parts:[line.text],regions:[]};segmentTop=Math.max(stream.top,line.y-4)}else if(current)current.parts.push(line.text);
  }append(stream.bottom);
 }finish();
 const used=new Set(),kind=s=>/选择/.test(s)?'选择题':/填空/.test(s)?'填空题':/判断/.test(s)?'判断题':s?'大题':'';
 for(const [i,q]of questions.entries()){
  const duplicates=questions.filter(x=>x.rawNumber===q.rawNumber);let candidates=answers.filter(a=>a.number===q.rawNumber);
  if(duplicates.length>1){const typed=candidates.filter(a=>kind(a.section)&&kind(a.section)===kind(q.section));if(typed.length)candidates=typed;else if(candidates.length===duplicates.length)candidates=[candidates[duplicates.indexOf(q)]];else candidates=[]}
  const answer=candidates.sort((a,b)=>b.text.length-a.text.length)[0];q.answerText=answer?.text||'';q.answerRegions=answer?.regions||[];q.hasAnswer=!!answer;
  const original=q.number;if(used.has(q.number)){q.number=(q.section.match(/^[一二三四五六七八九十]+/)?.[0]||'分组')+'-'+q.number;if(used.has(q.number))q.number+='-'+(i+1);warnings.push('存在重复题号 '+original+'，已按分组区分。')}used.add(q.number);q.id='q'+(i+1);delete q.isAnswer;
 }
 if(!questions.length)throw Error('未识别到题号。支持以“1.”、“1．”、“1、”开头的题目；请检查扫描清晰度或试卷编号排版。');
 const pending=questions.filter(q=>q.knowledgeConfidence==='待识别').length;if(pending)warnings.push(pending+' 题的知识点未能可靠匹配，已标记待识别。');
 const unmatched=questions.filter(q=>!q.hasAnswer).length;if(answerSectionFound&&unmatched)warnings.push('参考答案区中有 '+unmatched+' 题未能可靠对应，导出时会标记未找到答案，不会生成答案。');
 return {questions,warnings,answerSectionFound,answerSchemaVersion:1};
}

export async function analyzePDF(file,dir){
 const bytes=new Uint8Array(await fs.readFile(file));const task=pdfjs.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true,cMapUrl:packageRoot.replaceAll('\\','/')+'/cmaps/',cMapPacked:true,standardFontDataUrl:packageRoot.replaceAll('\\','/')+'/standard_fonts/'});const document=await task.promise;
 try{if(document.numPages>80)throw Error('一次最多处理 80 页，请拆分试卷。');const pages=[];let ocrPages=0;
 for(let i=1;i<=document.numPages;i++){
  const page=await document.getPage(i),viewport=page.getViewport({scale:2}),canvas=createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;const image=canvas.toBuffer('image/png');await fs.writeFile(path.join(dir,'page-'+i+'.png'),image);const content=await page.getTextContent();const width=viewport.width/2,height=viewport.height/2,textViewport=page.getViewport({scale:1});
  let lines=[];const raw=content.items.filter(t=>t.str?.trim()).map(t=>{const m=pdfjs.Util.transform(textViewport.transform,t.transform),h=Math.hypot(m[2],m[3])||10;return {text:t.str,x:m[4],y:m[5]-h,w:t.width,h}});
  for(const item of raw.sort((a,b)=>a.y-b.y||a.x-b.x)){const line=lines.find(l=>Math.abs(l.y-item.y)<3&&Math.abs((l.x+l.w)-item.x)<Math.max(22,item.h*2));if(line){line.text+=' '+item.text;line.w=Math.max(line.w,item.x+item.w-line.x);line.h=Math.max(line.h,item.h)}else lines.push({...item})}
  if(raw.reduce((n,l)=>n+l.text.length,0)<35||!lines.some(l=>numbered(l.text))){const ocr=await recognize(image);if(ocr.length){lines=ocr.map(l=>({...l,x:l.x/2,y:l.y/2,w:l.w/2,h:l.h/2}));ocrPages++}}
  pages.push({width,height,lines});
 }
 const result=splitQuestions(pages);const firstLines=pages[0]?.lines.filter(l=>l.y<pages[0].height*.3&&!numbered(l.text)&&!sectionType(l.text)&&/试卷|测试|考试|练习|数学/.test(l.text.replace(/\s/g,'')))||[];result.detectedTitle=firstLines.slice(0,2).map(l=>l.text.replace(/([\p{Script=Han}])\s+(?=[\p{Script=Han}])/gu,'$1')).join(' ').slice(0,100);if(ocrPages)result.warnings.unshift(ocrPages+' 页使用 OCR，复杂公式、多栏及图形题边界可能存在误差，请查看原题预览。');return {...result,pages:pages.map(({width,height})=>({width,height})),ocrPages,pageCount:pages.length};
 }finally{await task.destroy()}
}
export async function cropRegion(dir,region){
 const image=await loadImage(path.join(dir,'page-'+(region.page+1)+'.png'));const scale=2,x=Math.max(0,Math.floor(region.left*scale)),y=Math.max(0,Math.floor(region.top*scale)),w=Math.min(image.width-x,Math.ceil((region.right-region.left)*scale)),h=Math.min(image.height-y,Math.ceil((region.bottom-region.top)*scale));const canvas=createCanvas(w,h);canvas.getContext('2d').drawImage(image,x,y,w,h,0,0,w,h);const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;let first=h,last=-1;for(let row=0;row<h;row++){let ink=0;for(let col=0;col<w;col+=2){const n=(row*w+col)*4;if(pixels[n+3]>50&&Math.min(pixels[n],pixels[n+1],pixels[n+2])<246)ink++;if(ink>=2){first=Math.min(first,row);last=row;break}}}if(last>=first){const top=Math.max(0,first-10),height=Math.min(h,last+11)-top,trimmed=createCanvas(w,height);trimmed.getContext('2d').drawImage(canvas,0,top,w,height,0,0,w,height);return {buffer:trimmed.toBuffer('image/png'),width:w,height}}return {buffer:canvas.toBuffer('image/png'),width:w,height:h};
}
