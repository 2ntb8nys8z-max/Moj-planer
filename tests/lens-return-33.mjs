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
  // Drive the real key and day swipe handlers. Pause the underlying animations
  // so both the sampled position and the visible content can be compared.
  const checkMotion=await page.evaluate(async()=>{
    const rect=n=>n.getBoundingClientRect();
    const frame=()=>new Promise(requestAnimationFrame);
    const paint=async()=>{await frame();await frame()};
    const lens=rect(document.querySelector('.voice-area .okti-glass-optics'));
    const tile=[...document.querySelectorAll('#taskList .phone-event')].find(n=>rect(n).top<lens.bottom-4&&rect(n).bottom>lens.top+4);
    const id=tile.dataset.eventId,selector='.phone-event[data-event-id="'+id+'"]';
    const original=rect(tile).top;
    const send=(type,n)=>n.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,pointerType:'touch',pointerId:45,button:0,clientX:rect(tile).left+10,clientY:rect(tile).top+10}));
    send('pointerdown',tile);
    const animations=[tile,tile.nextElementSibling].flatMap(n=>n.getAnimations()).filter(a=>a.transitionProperty==='transform');
    if(!animations.length)throw Error('Missing press transition');
    for(const animation of animations){animation.pause();animation.currentTime=110}
    await paint();
    const mirror=testLens.querySelector(selector);
    const press={ready:lensState(),travel:rect(tile).top-original,delta:mirror?Math.abs(rect(mirror).top-rect(tile).top):1000};
    send('pointercancel',document);
    for(const animation of animations)if(animation.playState==='paused')animation.play();
    await Promise.all(tile.getAnimations().map(a=>a.finished.catch(()=>{})));
    await paint();
    const slides=[];
    for(const dx of [-130,130]){
      const list=$('taskList');
      for(const [type,x] of [['touchstart',180],['touchend',180+dx]]){
        const e=new Event(type,{bubbles:true});
        Object.defineProperty(e,type==='touchstart'?'touches':'changedTouches',{value:[{clientX:x,clientY:340}]});
        list.dispatchEvent(e);
      }
      const ghost=document.querySelector('.okti-day-slide-ghost');
      if(!ghost)throw Error('Day did not slide');
      const movements=[...ghost.getAnimations(),...list.getAnimations()];
      for(const a of movements){a.pause();a.currentTime=dx<0?25:160}
      await paint();
      const source=(dx<0?ghost:list).querySelector(selector);
      const sample=testLens.querySelector((dx<0?'.okti-lens-outgoing ':'.phone-timeline ')+selector);
      slides.push({ready:lensState(),delta:sample?Math.abs(rect(sample).left-rect(source).left):1000});
      for(const a of movements)a.finish();
      const deadline=performance.now()+5000;
      while(ghost.isConnected){
        if(performance.now()>deadline)throw Error('Day slide did not finish');
        await frame();
      }
      await paint();
    }
    return {press,slides,settled:lensState()&&!testLens.querySelector('.okti-lens-outgoing')};
  });
  const {press,slides,settled}=checkMotion;
  assert.ok(press.ready&&press.travel>0&&press.travel<4&&press.delta<1,JSON.stringify(checkMotion));
  assert.ok(settled&&slides.every(s=>s.ready&&s.delta<1),JSON.stringify(checkMotion));
  console.log('Pressed key and both swipe directions aligned',checkMotion);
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
