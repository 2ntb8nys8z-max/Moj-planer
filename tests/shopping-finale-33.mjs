import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit} from 'playwright';
import {shoppingFixture} from './shopping-card-service-fixture.mjs';
import permissions from './permission-fixture.cjs';
const service=await shoppingFixture();
const engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
const origin='https://okti-wspolne-zakupy.oakgait2.chatgpt.site',planner='https://2ntb8nys8z-max.github.io';
const [owner,id,invite,actor,other]=Array.from({length:5},()=>crypto.randomUUID());
const errors=[];
async function api(action,body={},key=owner){
 const r=await service.fetch(new Request(origin+'/shopping/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify({id,...body})}));
 const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));return j;
}
async function routed(opts={}){
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block',...opts});
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===planner)return route.fulfill({path:path.resolve(url.pathname.slice('/Moj-planer/'.length)||'index.html')});
  if(url.origin!==origin)return route.fulfill({json:{}});
  const response=await service.fetch(new Request(url,{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}));
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
 return page;
}
const invitation=origin+'/#'+new URLSearchParams({lista:id,zaproszenie:invite});
async function opened(page){
 await page.goto(invitation);await page.waitForFunction(()=>revision>0&&!arriving&&!document.documentElement.classList.contains('arrival-wait'));
}
async function guest(actor,nick){
 const page=await routed();
 await page.addInitScript(({id,actor,nick})=>{
   if(location.origin==='null')return;
   localStorage.setItem('okti:uczestnik:'+id,JSON.stringify({actor,nick}));
   localStorage.setItem('okti.shopping.animationSounds','off');
   window.finaleNumbers=[];
   window.finalePulses=[];
   window.finaleMotion=[];window.finaleFlightWidths=[];
   window.finaleAudio=[];
   delete window.AudioContext;delete window.webkitAudioContext;
   window.Audio=function(url){window.finaleAudio.push(url);return {play:()=>Promise.resolve()};};
   Object.defineProperty(navigator,'vibrate',{configurable:true,value:ms=>{
     window.finalePulses.push([ms,document.querySelector('.shopping-finale-number')?.textContent]);
     return true;
   }});
   new MutationObserver(()=>{
    const flight=document.querySelector('.shopping-finale-flight');
    if(flight)window.finaleFlightWidths.push(flight.getBoundingClientRect().width);
    const n=document.querySelector('.shopping-finale-number')?.textContent;
    if(n&&n!==window.finaleNumbers.at(-1))window.finaleNumbers.push(n);
   }).observe(document,{subtree:true,childList:true});
   new MutationObserver(records=>{
     for(const {target} of records)if(target.dataset.motion&&target.dataset.motion!==window.finaleMotion.at(-1))window.finaleMotion.push(target.dataset.motion);
   }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-motion']});
 },{id,actor,nick});
 return page;
}
async function finale(page){
 await page.locator('.shopping-finale canvas').waitFor({state:'visible'});
 assert.equal(await page.locator('.shopping-finale-slash').textContent(),'/');
 assert.equal(await page.locator('.shopping-finale-denominator').textContent(),'7');
 await page.locator('.shopping-finale-stamp').waitFor({state:'visible'});
 assert.equal(await page.locator('.shopping-finale-stamp').evaluate(el=>el.closest('footer')?.tagName),'FOOTER');
 assert.deepEqual(await page.locator('.shopping-finale-stamp').evaluate(async el=>{await el.decode();return [el.naturalWidth,el.naturalHeight];}),[206,206]);
 await page.waitForFunction(()=>window.finaleMotion.includes('impact'));
 await page.waitForFunction(()=>!document.querySelector(".shopping-finale-stamp").dataset.motion);
 assert.deepEqual(await page.evaluate(()=>window.finaleMotion),['falling','impact']);
 assert.ok(await page.evaluate(()=>window.finaleFlightWidths.some(width=>width>=300)));
 assert.deepEqual(await page.evaluate(()=>window.finaleAudio),['shopping-finale-pop.wav?v=457'],'the previous arrival-sound preference cannot mute confetti');
 const b=await page.locator('.shopping-finale-stamp').boundingBox();
 const f=await page.locator('.shopping-foot').boundingBox();
 assert.ok(b.x>=12&&b.x<105&&b.width>=166&&b.y>f.y-210&&b.y+b.height<f.y&&Math.abs(b.width-b.height)<1,JSON.stringify({b,f}));
 assert.ok(await page.locator('.shopping-finale-stamp').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).b<-.16),'stamp tilts left');
 assert.deepEqual(await page.evaluate(()=>window.finaleNumbers),['1','2','3','4','5','6','7']);
 const layout=await page.evaluate(()=>{
   const stamp=document.querySelector('.shopping-finale-stamp-space');
   const scroll=document.querySelector('.guest-content');
   const toolbar=document.querySelector('.shopping-foot');
   const dimensions=()=>[scroll.clientHeight,scroll.scrollHeight,toolbar.getBoundingClientRect().top];
   const withStamp=dimensions();
   stamp.hidden=true;
   const withoutStamp=dimensions();
   stamp.hidden=false;
   const rows=[...document.querySelectorAll('#bought .item')];
   return {withStamp,withoutStamp,open:document.querySelector('#finished').open,
     visibleRows:rows.filter(row=>row.getBoundingClientRect().bottom<=scroll.getBoundingClientRect().bottom).length,
     pointerEvents:getComputedStyle(stamp).pointerEvents};
 });
 assert.deepEqual(layout.withStamp,layout.withoutStamp,'guest imprint never reserves list space');
 assert.equal(layout.open,true);
 assert.equal(layout.visibleRows,7,'all seven bought products fit the test phone');
 assert.equal(layout.pointerEvents,'none','the imprint cannot intercept taps or scrolling');

}
try{
 const items=Array.from({length:7},(_,i)=>({id:crypto.randomUUID(),text:i===6?'Kawa':'Produkt '+(i+1),done:i<6}));
 await api('create',{invite,seats:3,title:'Test finału',items});
 await api('join',{invite,actor,nick:'Zosia'},null);
 await api('join',{invite,actor:other,nick:'Ola'},null);
 const a=await guest(actor,'Zosia'), b=await guest(other,'Ola');
 await opened(a);
 await a.locator('#pending .item').filter({hasText:'Kawa'}).locator('.pen-box').tap();
 await finale(a);
 assert.deepEqual(await a.evaluate(()=>window.finalePulses.filter(([ms])=>ms===30)),[[30,'7']],'one finale pulse at the final count, even when sound is off');
 if(process.env.STAMP_PREVIEW)await a.screenshot({path:process.env.STAMP_PREVIEW,animations:'disabled'});
 await a.setViewportSize({width:320,height:435});
 assert.equal(await a.locator('#finished').evaluate(el=>el.open),true,'bought stays expanded on a short screen');
 const last=await a.locator('#bought .item').last().evaluate(el=>{
   el.scrollIntoView({block:'end'});
   const y=el.getBoundingClientRect().bottom;
   return y<=document.querySelector('.guest-content').getBoundingClientRect().bottom+1;
 });
 assert.equal(last,true,'the last item is reachable by scrolling');
 await a.setViewportSize({width:390,height:844});

 const done=await api('owner-read');assert.ok(done.completion>0);
 assert.equal((await api('read',{actor:other},null)).completion,done.completion);
 assert.equal(done.archived,false,'a finale never closes access');
 await opened(b);
 await finale(b);
 assert.deepEqual(await b.evaluate(()=>window.finalePulses),[],'no vibration when just opening a completed invitation without a gesture');
 await b.reload();await b.waitForFunction(()=>revision>0&&!arriving&&!document.documentElement.classList.contains("arrival-wait"));
 await b.locator('.shopping-finale-stamp').waitFor({state:'visible'});
 assert.deepEqual(await b.evaluate(()=>window.finaleNumbers),[],'opening twice never replays');
 await b.goto('about:blank');
 await api('edit',{change:{type:'rename',title:'Test finału po zmianie nazwy'}});
 assert.equal((await api('owner-read')).completion,done.completion,'rename is not another completed round');
 await a.evaluate(()=>refresh());await a.waitForFunction(()=>!busy&&!reading);
 await a.locator('#finished').evaluate(el=>{if(!el.open)el.querySelector('summary').click()});
 const undo=a.getByRole('button',{name:'Przywróć do kupienia: Kawa'});
 await undo.locator('.pen-box').tap();
 await a.locator('.shopping-finale-stamp').waitFor({state:'hidden'});
 assert.equal((await api('owner-read')).completion,null);
 await a.waitForFunction(()=>!busy&&!reading);
 await a.locator('#pending .item').filter({hasText:'Kawa'}).locator('.pen-box').tap();
 await a.locator('.shopping-finale-stamp').waitFor({state:'visible'});
 const twice=await api('owner-read');assert.ok(twice.completion>done.completion);
 // Ola was offline during reopen; exactly the same seven items can finish again.
 await b.bringToFront();await opened(b);await finale(b);
 const firstPop=await service.fetch(new Request(origin+'/shopping-finale-pop.wav?v=457'));
 assert.equal(firstPop.status,200);assert.equal(firstPop.headers.get('Content-Type'),'audio/wav');
 const hdStamp=await service.fetch(new Request(origin+"/shopping-finale-stamp-hd.png?v=457"));
 assert.equal(hdStamp.status,200);assert.equal(hdStamp.headers.get("Content-Type"),"image/png");
 const firstStamp=await service.fetch(new Request(origin+'/shopping-finale-stamp.png?v=457'));
 assert.equal(firstStamp.status,200);assert.equal(firstStamp.headers.get('Content-Type'),'image/png');
 const ownerPage=await routed({reducedMotion:'reduce'});
 await ownerPage.goto(planner+'/Moj-planer/');await permissions.dismissInitialPermissions(ownerPage);
 await ownerPage.evaluate(()=>{addIdea({text:'Dom',list:{type:'shopping',items:['Chleb']}});openOwnerPaper('private');});
 const paper=ownerPage.frameLocator('#ownerPaperDialog iframe');
 await paper.getByRole('checkbox',{name:'Chleb'}).check();
 await paper.locator('.shopping-finale-stamp').waitFor({state:'visible'});
 assert.equal(await paper.locator('.shopping-finale-stamp').evaluate(el=>el.parentElement.nextElementSibling.tagName),'FOOTER');
 assert.equal(await paper.locator('[data-motion]').count(),0,'no moving stamp in reduced motion');
 assert.equal(await paper.locator('.shopping-finale').count(),0,'reduced motion presents the stamp only');
 await paper.getByRole('checkbox',{name:'Chleb'}).uncheck();
 await paper.locator('.shopping-finale-stamp').waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
 console.log('Shopping finale: real Worker + isolated guest browsers, 1–7 once, later link opening, no duplicate, rename, undo, offline recompletion, assets, and owner paper/reduced motion passed.');
}finally{await browser.close();await service.close();}
