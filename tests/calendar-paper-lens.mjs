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
  page.setDefaultTimeout(5000);
  await page.goto(origin+'/Moj-planer/');
  await permissions.dismissInitialPermissions(page);
  const tick=()=>page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)});
  await page.evaluate(()=>{
    const date=iso(today());
    tasks.push({id:'m',title:'Spotkanie',date,time:'14:00',endTime:'18:00'});
    saveTasks();renderDay();
    window.key=oktiTaskBoard.add('Karteczka','');
  });
  const axis=()=>page.evaluate(()=>Array.from(document.querySelectorAll('#taskList .phone-timeline,#taskList .phone-hour,#taskList .phone-event'),el=>[el.style.top,el.style.height,el.dataset.minute]));
  const baseline=await axis();
  const pin=async time=>{
    await page.evaluate(time=>{
      oktiTaskBoard.schedule(window.key,time?{date:iso(today()),time,x:.5}:null,true);
      renderDay();
    },time);
    await tick();
  };
  for(const time of ['12:00','16:00','20:00',null]){
    await pin(time);
    assert.deepEqual(await axis(),baseline);
  }
  await pin('16:00');
  const paper=page.locator('#taskList .cal-paper button');
  const center=async el=>{const b=await el.boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2}};
  const a=await center(paper);
  await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(a.x,a.y-90,{steps:10});await page.mouse.up();
  assert.ok(await page.evaluate(()=>oktiTaskBoard.list()[0].schedule.time<'14:00'));
  assert.deepEqual(await axis(),baseline);
  await page.evaluate(()=>renderDay());
  assert.deepEqual(await axis(),baseline);
  for(const time of ['06:15','23:35']){
    await pin(time);
    assert.ok(await paper.evaluate(el=>{
      const y=parseFloat(el.parentElement.style.top);
      return y>=0&&y<=el.closest('.phone-timeline').offsetHeight;
    }));
  }
  await page.evaluate(()=>{
    tasks.push({id:'b',title:'Pierwsze',date:iso(today()),time:'08:00',endTime:'13:30'},
      {id:'c',title:'Ostatnie',date:iso(today()),time:'18:30',endTime:'22:00'});
  });
  await pin('19:30');
  const cap=page.locator('.voice-area .okti-glass-optics');
  const lens=await center(cap);
  const at=await center(paper);
  await page.evaluate(({at,lens})=>{
    const timeline=document.querySelector('#taskList .phone-timeline');
    const x=(lens.x-timeline.getBoundingClientRect().left-79)/(timeline.clientWidth-103);
    oktiTaskBoard.schedule(window.key,{date:iso(today()),time:'19:30',x},true);
    renderDay();
    document.querySelector('#taskList').scrollTop+=at.y-lens.y;
  },{at,lens});
  await tick();
  await page.waitForFunction(()=>window.testLens?.querySelector('.cal-paper i'));
  const check=async()=>{
    await tick();
    const result=await page.evaluate(()=>{
      const a=document.querySelector('#taskList .cal-paper i'),b=window.testLens.querySelector('.cal-paper i');
      const output=el=>[getComputedStyle(el,'::before').backgroundImage,getComputedStyle(el,'::before').filter,getComputedStyle(el,'::after').backgroundColor,el.textContent,el.offsetWidth];
      const rect=a.getBoundingClientRect(),lens=b.getBoundingClientRect();
      return {original:output(a),mirror:output(b),delta:Math.hypot(rect.x-lens.x,rect.y-lens.y),filter:getComputedStyle(window.testLens.host).filter};
    });
    assert.deepEqual(result.mirror,result.original);
    assert.match(result.mirror[0],/sheet-/);
    assert.match(result.filter,/okti-lens-source/);
    assert.ok(result.delta<2,JSON.stringify(result));
  };
  await check();
  // Start outside the glass, then drag through it without lifting the pointer.
  await page.evaluate(()=>{
    oktiTaskBoard.schedule(window.key,{date:iso(today()),time:'19:30',x:.08},true);
    renderDay();
  });
  await page.evaluate(dy=>document.querySelector("#taskList").scrollTop+=dy,at.y-lens.y);
  await tick();
  const point=await center(paper);
  await page.mouse.move(point.x,point.y);await page.mouse.down();
  for(const dx of [-38,0,33]){
    await page.mouse.move(lens.x+dx,lens.y,{steps:5});
    await page.waitForTimeout(210);
    await check();
  }
  await page.mouse.up();
  await page.waitForTimeout(210);
  await check();
  await pin(null);
  assert.ok(await page.evaluate(()=>!window.testLens.querySelector('.cal-paper')));

  // A short day can start with two events and a pinned note above the
  // highest position normally reachable by the glass.
  await page.setViewportSize({width:390,height:814});
  await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true,configurable:true}));
  await page.reload();
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>{
    selected=today();
    selected.setDate(selected.getDate()+1);
    const date=iso(selected);
    for(const [id,time,endTime] of [['one','18:30','19:30'],['two','19:40','20:00'],
      ['three','21:00','21:45'],['four','22:00','23:00']]){
      const location=['one','three'].includes(id)?'Park Miejski':'';
      tasks.push({id,title:'Spotkanie',date,time,endTime,location});
    }
    saveTasks();
    const key=oktiTaskBoard.add('Karteczka na jutro','');
    oktiTaskBoard.schedule(key,{date,time:'20:20',x:.5},true);
    renderDay();
    document.getElementById('taskList').scrollTop=0;
  });
  await page.waitForFunction(()=>window.testLens?.querySelector('.phone-event[data-event-id="four"]'));
  // Let startup transitions and card artwork settle before testing the
  // steady scroll path independently of timeline reconstruction.
  await page.evaluate(()=>Promise.allSettled(document.getAnimations()
    .filter(a=>a.effect?.getComputedTiming().endTime<1500).map(a=>a.finished)));
  await tick();
  const pull=await page.evaluate(async()=>{
    const list=document.getElementById('taskList'),clip=testLens.host.parentElement;
    const rect=node=>node.getBoundingClientRect();
    const mid=node=>rect(node).top+rect(node).height/2;
    const selectors=['one','two',null,'three','four'].map(id=>
      id?'.phone-event[data-event-id="'+id+'"]':'.cal-paper i');
    const original=selectors.map(s=>list.querySelector(s));
    const above=original.filter(node=>rect(node).bottom<rect(clip).top-16).length;
    // Simulate Safari's elastic scroll offset and matching movement of the
    // real timeline. Avoid DOM mutations, so only the scroll path runs.
    const style=document.createElement('style');document.head.append(style);
    style.sheet.insertRule('#taskList>.phone-timeline-scroll{transform:none}',0);
    let offset=0;
    Object.defineProperty(list,'scrollTop',{configurable:true,get:()=>offset});
    const move=async top=>{
      offset=top;
      style.sheet.cssRules[0].style.transform='translateY('+(-top)+'px)';
      list.dispatchEvent(new Event('scroll'));
      await new Promise(requestAnimationFrame);
    };
    const delta=original.map(node=>mid(node)-mid(clip)),samples=[];
    try{
      for(const i of [4,3,2,1,0,1,2,3,4]){
        await move(delta[i]);
        const mirror=testLens.querySelector(selectors[i]);
        samples.push({target:selectors[i],offset,error:mirror&&!clip.hidden?
          Math.max(Math.abs(mid(mirror)-mid(clip)),Math.abs(rect(mirror).x-rect(original[i]).x)):null});
      }
    }finally{
      await move(0);
      delete list.scrollTop;style.remove();
    }
    return {above,range:list.scrollHeight-list.clientHeight,samples};
  });
  assert.ok(pull.range>0&&pull.above===3,'Expected a scrollable day with three upper items '+JSON.stringify(pull));
  assert.ok(pull.samples.every(s=>s.error!==null&&s.error<1),JSON.stringify(pull));
  console.log('Elastic scroll simulation: all four events and pinned paper aligned in both directions');
  assert.deepEqual(errors,[]);
  console.log('Stable timeline, early/late notes and lens material, filter and alignment passed');
}finally{await browser.close()}
