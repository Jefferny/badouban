import {BrowserService,installFetch} from './api.mjs';
import {PagesStore,baseURL} from './db.mjs';
import {PagesData} from './data-ui.mjs';
window.BADOUTBAN_ONLINE=true;window.FREE_BROWSER_MODE=true;window.BrowserService=BrowserService;window.PagesStore=PagesStore;window.PagesData=PagesData;installFetch();
try{
 await BrowserService.ready;
 for(const file of ['paper-preview.js','paper-classes.js','class-roster.js','student-export.js','paper-workflow.js','responsive.js','app-main.js'])await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('assets/'+file,baseURL).href;script.onload=resolve;script.onerror=()=>reject(Error('页面程序暂未加载成功，请刷新后重试。'));document.body.append(script)});
 if('serviceWorker'in navigator)navigator.serviceWorker.register(new URL('service-worker.js',baseURL),{scope:baseURL.pathname}).catch(()=>{});
}catch(error){const content=document.getElementById('content');content.replaceChildren();const box=document.createElement('div');box.className='empty';const title=document.createElement('h2');title.textContent='工作台暂时无法打开';const message=document.createElement('p');message.textContent=error.message;box.append(title,message);content.append(box);console.error(error)}
