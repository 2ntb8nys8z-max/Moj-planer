import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium, webkit, devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const useWebKit=process.env.OKTI_BROWSER==='webkit';
const executablePath=useWebKit ? process.env.PLANNER_WEBKIT : process.env.PLANNER_CHROMIUM;
const browser=await (useWebKit ? webkit : chromium).launch(executablePath ? {executablePath} : {});
const origin = 'https://2ntb8nys8z-max.github.io';
try {
  const context = await browser.newContext({...devices['iPhone 13'], serviceWorkers:'block'});
  const page = await context.newPage();
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.protocol==='blob:' || url.protocol==='data:') return route.continue();
    if (url.origin !== origin || !url.pathname.startsWith('/Moj-planer/') || route.request().method() !== 'GET') return route.abort();
    return route.fulfill({path:path.resolve(url.pathname.slice('/Moj-planer/'.length) || 'index.html')});
  });
  await page.addInitScript(()=>{
    const attach=Element.prototype.attachShadow;
    Element.prototype.attachShadow=function(init){
      const root=attach.call(this,init);
      if(this.parentElement?.matches('.okti-day-lens'))window.testLens=root;
      return root;
    };
  });
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(30000);
  await page.goto(origin+'/Moj-planer/');
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>{
    tasks=Array.from({length:10},(_,i)=>({id:'lens'+i,title:'Spotkanie '+i,date:iso(today()),time:(10+i)+':00',endTime:(11+i)+':00'}));
    renderAll();
    window.lensState=()=>{
      const clip=document.querySelector('.voice-area .okti-day-lens');
      return !clip.hidden && clip.offsetWidth>0 && testLens.firstElementChild!==null &&
        getComputedStyle(testLens.host).filter.includes('okti-lens-source');
    };
  });
  await page.waitForFunction(()=>lensState()&&testLens.querySelector('.phone-event'));
  for(const motion of ['no-preference','reduce']){
    await page.emulateMedia({reducedMotion:motion});
    await page.evaluate(()=>openEventActions(tasks[1]));
    await page.waitForFunction(()=>!OktiEventMotion.getState());
    assert.ok(await page.evaluate(()=>lensState()),'The calendar lens stays ready under the event');
    const first=await page.evaluate(()=>new Promise(resolve=>{
      // Register before closing to catch updates postponed until a later frame.
      requestAnimationFrame(()=>resolve(lensState()));
      closeEventActions();
    }));
    assert.ok(first,'Event return must not expose an empty lens');
    await page.waitForFunction(()=>!OktiEventMotion.getState());
    for(const target of ['phoneEntries','phoneCalendar']){
      await page.evaluate(()=>$('phoneTasks').click());
      await page.waitForFunction(()=>$('taskBoardDialog').open&&!document.querySelector('.okti-nav-flight'));
      await page.evaluate(id=>$(id).click(),target);
      if(motion==='no-preference'){
        await page.waitForFunction(()=>document.querySelector('.okti-nav-flight'));
        assert.ok(await page.evaluate(()=>lensState()),'Prepare the correct source before touchdown');
      }
      await page.waitForFunction(()=>!document.querySelector('.okti-nav-flight')&&!$('taskBoardDialog').open);
      assert.ok(await page.evaluate(id=>{
        const clip=document.querySelector('.voice-area .okti-day-lens');
        return lensState()&&getComputedStyle(clip).opacity==='1'&&!clip.getAnimations().length&&
          !!testLens.querySelector(id==='phoneCalendar'?'.phone-event':'canvas');
      },target),target+' should have a stable, correctly sourced lens');
    }
    console.log(motion+': event, tasks, entries and calendar lens returns passed');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
