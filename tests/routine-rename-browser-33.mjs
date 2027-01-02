import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit,devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const useWebKit=process.env.OKTI_BROWSER==='webkit';
const executablePath=useWebKit?process.env.PLANNER_WEBKIT:process.env.PLANNER_CHROMIUM;
const browser=await (useWebKit?webkit:chromium).launch({executablePath});
const origin='https://2ntb8nys8z-max.github.io';
const prefix='/Moj-planer/';
const key='okti-routines-v1';
const renamed='Wieczorna lektura';
const items=Array.from({length:16},(_,i)=>({
  id:'r'+(i+1),name:i===12?'Czytanie książki':'Czynność '+(i+1),kind:'blok',
  start:String(i+6).padStart(2,'0')+':00',timing:'',minutes:30,dayOffset:0,
  repeat:i===12?'poniedziałek, wtorek':i===1?'Pn, Wt, Cz, Pt, So, Nd':i===2?'weekend':'',after:'',immediateAfter:'',
  details:'',proposal:'',sources:{},exceptions:[]
}));
const saved={format:2,revision:3,approvedRevision:3,nextId:17,items,issues:[],active:null,
  memory:'',repeat:'codziennie',sources:{},reply:'Gotowe.',question:'',mode:'review',conflicts:[]};

try{
  const context=await browser.newContext({...devices['iPhone 13'],viewport:devices['iPhone 13'].screen,deviceScaleFactor:1,locale:'pl-PL',serviceWorkers:'block'});
  const calls=[],errors=[];
  await context.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true,configurable:true}));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.protocol==='blob:'||url.protocol==='data:')return route.continue();
    if(url.pathname==='/routines')calls.push(route.request().method());
    if(url.origin!==origin||!url.pathname.startsWith(prefix)||route.request().method()!=='GET')return route.abort();
    return route.fulfill({path:path.resolve(url.pathname.slice(prefix.length)||'index.html')});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto(origin+prefix);
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(({key,saved})=>localStorage.setItem(key,JSON.stringify(saved)),{key,saved});
  const board=page.frameLocator('#taskBoardDialog iframe');
  const open=async()=>{
    await page.locator('#phoneTasks').tap();
    await board.locator('#r-open').tap();
    await board.locator('#r-list .r-item').first().waitFor();
  };
  const measure=()=>page.evaluate(()=>{
    const iframe=document.querySelector('#taskBoardDialog iframe');
    const frame=iframe.getBoundingClientRect();
    const dock=document.querySelector('.phone-bottom-bar').getBoundingClientRect();
    const doc=iframe.contentDocument;
    const scroller=doc.querySelector('#r-scroll');
    const clip=scroller.getBoundingClientRect();
    const row=doc.querySelector('#r-list [data-id="r13"]');
    const box=row.getBoundingClientRect();
    return {dock:dock.top,height:frame.height,gap:dock.top-frame.bottom,clip:clip.height,scroll:scroller.scrollTop,
      inView:box.top>=clip.top-1&&box.bottom<=clip.bottom+1&&box.height>0,
      hittable:row.contains(doc.elementFromPoint(box.x+box.width/2,box.y+box.height/2))};
  });
  await open();
  const target=board.locator('#r-list [data-id="r13"]');
  // Columns stay in place even when Wednesday is free or only the weekend is selected.
  const week=async id=>board.locator('#r-list [data-id="'+id+'"] .r-weekdays').evaluate(strip=>
    Array.from(strip.children,cell=>{
      const rect=cell.getBoundingClientRect(),css=getComputedStyle(cell),bar=getComputedStyle(cell,'::before');
      return {day:cell.textContent,x:rect.x,ink:css.color,background:css.backgroundColor,
        dash:bar.content!=='none'&&parseFloat(bar.width)>parseFloat(bar.height)&&parseFloat(bar.height)>0};
    }));
  const all=await week('r1');
  assert.deepEqual(all.map(c=>c.day),['Pn','Wt','Śr','Cz','Pt','So','Nd']);
  assert.equal(new Set(all.map(c=>c.ink+c.background)).size,1);
  for(const [id,days] of [['r2',['Pn','Wt','','Cz','Pt','So','Nd']],['r3',['','','','','','So','Nd']]]){
    const cells=await week(id);
    assert.deepEqual(cells.map(c=>c.day),days);
    assert.deepEqual(cells.map(c=>c.x),all.map(c=>c.x));
    assert.deepEqual(cells.map(c=>c.dash),days.map(d=>!d));
  }
  await target.evaluate(row=>row.scrollIntoView({block:'center'}));
  const before=await measure();
  assert(before.inView&&before.scroll>0&&Math.abs(before.gap)<=1);
  await target.tap();
  await board.locator('#r-name').fill(renamed);
  // Safari can raise the dock first, then resize the window, but only report
  // a visual viewport change on dismissal of the software keyboard.
  await page.evaluate(()=>{
    Object.defineProperty(visualViewport,'height',{get:()=>370,configurable:true});
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.waitForFunction(()=>document.querySelector('.phone-bottom-bar').getBoundingClientRect().top<370);
  await page.evaluate(()=>window.dispatchEvent(new Event('resize')));
  await page.waitForFunction(()=>document.querySelector('#taskBoardDialog iframe').getBoundingClientRect().bottom<=370);
  await board.locator('#r-apply').tap();
  await page.evaluate(()=>{
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await board.locator('#r-edit').waitFor({state:'hidden'});
  await page.waitForFunction(top=>Math.abs(document.querySelector('.phone-bottom-bar').getBoundingClientRect().top-top)<=1,before.dock);
  await board.locator('#r-panel').evaluate(async panel=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await Promise.all(panel.getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
  });
  const after=await measure();
  assert(Math.abs(after.gap)<=1&&Math.abs(after.height-before.height)<=1,
    'The iframe must fill the space above the restored dock. '+JSON.stringify({before,after}));
  assert(after.clip>=before.clip-5&&after.scroll>0&&after.inView&&after.hittable,
    'The edited row should already be visible and tappable without scrolling. '+JSON.stringify(after));
  assert.equal(await board.locator('#r-list .r-item').count(),items.length);
  assert.equal(await target.locator('strong').innerText(),renamed);
  const checkControls=async()=>{
    assert.equal(await board.locator('#r-approve,#r-save,.r-summary').count(),0);
    assert.doesNotMatch(await board.locator('#r-panel').innerText(),/szkic|wzorzec|wzorca/i);
  };
  await checkControls();
  const result=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  assert.equal(result.approvedRevision,result.revision);
  assert.deepEqual(result.items,items.map((item,i)=>i===12?{...item,name:renamed,sources:result.items[i].sources}:item));
  await page.reload();
  await permissions.dismissInitialPermissions(page);
  await open();
  assert.equal(await target.locator('strong').innerText(),renamed);
  await checkControls();
  await target.tap();
  await board.locator('#r-days button').nth(2).tap();
  await board.locator('#r-clock').fill('18:15');
  await board.locator('#r-apply').tap();
  await checkControls();
  const readItem=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).items.find(i=>i.id==='r13'),key);
  assert.equal((await readItem()).repeat,'poniedziałek, wtorek, środa');
  assert.deepEqual((await week('r13')).map(c=>c.day),['Pn','Wt','Śr','','','','']);
  assert.equal((await readItem()).start,'18:15');
  await target.tap();
  await board.locator('#r-enabled').tap();
  await board.locator('#r-apply').tap();
  assert.equal((await readItem()).paused,true);
  await page.reload();
  await permissions.dismissInitialPermissions(page);
  await open();
  await checkControls();
  assert.match(await target.innerText(),/Wyłączona/);
  assert.deepEqual((await week('r13')).map(c=>c.day),['Pn','Wt','Śr','','','','']);
  await target.tap();
  assert.equal(await board.locator('#r-days [aria-pressed=true]').count(),3);
  assert.equal(await board.locator('#r-clock').inputValue(),'18:15');
  await board.locator('#r-enabled').tap();
  await board.locator('#r-apply').tap();
  assert.equal((await readItem()).paused,false);
  await board.locator('#r-undo').tap();
  assert.equal((await readItem()).paused,true);
  assert.deepEqual(calls,[]);
  assert.deepEqual(errors,[]);
  console.log('Routines: keyboard recovery, scrolled row, rename, time, weekdays, pause, reload, resume, undo, no extra confirmation or AI requests.',after);
}finally{await browser.close()}
