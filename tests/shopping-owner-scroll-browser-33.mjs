import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit} from 'playwright';
import permissions from './permission-fixture.cjs';

const engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
try {
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
 await page.route('**/*',route=>{
  const url=new URL(route.request().url());
  return url.origin==='https://planner.test'?route.fulfill({path:path.resolve(url.pathname.slice(1)||'index.html')}):route.fulfill({json:{}});
 });
 await page.goto('https://planner.test/');
 await permissions.dismissInitialPermissions(page);
 await page.evaluate(()=>{
  const list={
   id:'long-list',shared:true,invitationShared:true,title:'Zakupy na weekend',members:[{id:'zosia',nick:'Zosia'}],
   items:Array.from({length:34},(_,i)=>({id:String(i),text:'Produkt '+(i+1),done:i>=24,canUndo:true,by:i>=24?'Robert':''}))
  };
  const full={...structuredClone(list),id:'full',title:'Wszystko kupione'};
  full.items.forEach(item=>{item.done=true;});
  ownerPaperData={...ownerPaperData,list:async()=>structuredClone([list,full]),activate(){},refresh:async()=>{}};
  openOwnerPaper(list.id);
 });
 const frame=await(await page.locator('#ownerPaperDialog iframe').elementHandle()).contentFrame();
 await frame.waitForFunction(()=>window.frameElement.dataset.paperReady!==undefined&&!motion.length);
 await frame.evaluate(()=>document.fonts.ready);
 const bounds=()=>frame.evaluate(()=>['title','noteMount','pendingHeading','foot','rows'].map(id=>document.getElementById(id).getBoundingClientRect().top));
 const before=await bounds();
 assert.equal(await frame.locator('#finished').evaluate(el=>el.open),true,'mixed list shows purchases when opened');
 assert.equal(await frame.locator('#pendingCount').textContent(),'(24)');
 await frame.locator('#paperContent').evaluate(el=>el.scrollTop=370);
 const after=await bounds();
 assert.deepEqual(after.slice(0,4),before.slice(0,4),'title, participant note, pending heading and toolbar do not scroll');
 assert.ok(before[4]-after[4]>300,'the products move independently');
 await frame.waitForFunction(()=>!document.getElementById('finished').open,{},{timeout:6500});
 assert.equal(await frame.locator('#bought').isVisible(),false);
 await frame.locator('#boughtLabel').click();
 assert.equal(await frame.locator('#bought').isVisible(),true);
 await frame.waitForTimeout(4250);
 assert.equal(await frame.locator('#finished').evaluate(el=>el.open),true,'still open before five seconds');
 await frame.waitForFunction(()=>!document.getElementById('finished').open,{},{timeout:2000});
 await frame.locator('#boughtLabel').click();
 await frame.evaluate(()=>select(1));
 assert.equal(await frame.locator('#paperContent').evaluate(el=>el.scrollTop),0,'new card starts at the top');
 assert.equal(await frame.locator('#pendingHeading').isVisible(),false);
 assert.equal(await frame.locator('#bought').isVisible(),true,'completed list stays expanded');
 await frame.locator('#boughtLabel').evaluate(el=>el.click());
 await frame.waitForTimeout(5250);
 assert.equal(await frame.locator('#bought').isVisible(),true,'a preceding mixed timer does not close a completed list');
 await frame.evaluate(()=>select(0));
 assert.equal(await frame.locator('#bought').isVisible(),true,'reopening mixed list shows purchases again');
 console.log('Fixed headers and footer; independent product scroll; five-second mixed preview; completed purchases stay expanded.');
} finally { await browser.close(); }
