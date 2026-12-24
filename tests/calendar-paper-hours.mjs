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
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.goto(origin+'/Moj-planer/');
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(async()=>{
    await document.fonts.ready;
    const date=iso(today());
    tasks.push(
      {id:'m',title:'Wydarzenie',date,time:'18:30',endTime:'19:30',location:'Spotkanie',travelMinutes:20},
      {id:'n',title:'Wydarzenie',date,time:'19:40',endTime:'20:00'},
      {id:'p',title:'test zadań',date,time:'22:00',endTime:'23:00'});
    saveTasks();
    window.key=oktiTaskBoard.add('Zielona','');
    window.otherKey=oktiTaskBoard.add('Żółta','');
    oktiTaskBoard.schedule(key,{date,time:'18:45',x:.5},true);
    oktiTaskBoard.schedule(otherKey,{date,time:'22:10',x:.6},true);
    renderDay();
  });
  const hour=page.locator('#taskList .phone-hour[data-minute="1140"] span');
  const paper=page.locator('#taskList .cal-paper').filter({hasText:'Zielona'});
  await paper.waitFor({state:'attached'});
  const checkGuide=async()=>{
    const guide=await paper.evaluate(row=>{
      const style=getComputedStyle(row,'::before');
      return {left:style.left,right:style.right,height:style.height,opacity:style.opacity};
    });
    assert.deepEqual(guide,{left:'56px',right:'0px',height:'1px',opacity:'0.69'},'the thin line spans the event, including its title');
  };
  if(process.env.OKTI_VISUAL)await page.screenshot({path:'/tmp/guide-'+process.env.OKTI_VISUAL+'.png',scale:'css'});
  await checkGuide();
  const otherHour=page.locator('#taskList .phone-hour[data-minute="1320"] span');
  assert.equal(await hour.isVisible(),true,'18:45 leaves 19:00 readable');
  assert.equal(await otherHour.isVisible(),true,'22:10 leaves 22:00 visible even with overlapping text');
  const box=await paper.locator('button').boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  const line=await hour.evaluate(el=>el.parentElement.getBoundingClientRect().top);
  const frame=()=>page.evaluate(()=>new Promise(requestAnimationFrame));
  await page.mouse.move(x,y);await page.mouse.down();
  const step=(line-y)/3;
  for(const [target,visible,stamp] of [
    [line-step,true,'18:55'],[line,false,'19:00'],[line+step,true,'19:05'],
    [line+25,true],[line,false,'19:00'],[line-step,true,'18:55'],[y,true,'18:45'],[line,false,'19:00']
  ]){
    await page.mouse.move(x,target);
    await frame();
    assert.equal(await paper.evaluate(el=>el.classList.contains('moving')),true);
    await checkGuide();
    if(stamp)assert.equal(await paper.locator('time').textContent(),stamp);
    assert.equal(await hour.isVisible(),visible,'only a matching time replaces the hour during a drag');
    assert.equal(await otherHour.isVisible(),true);
  }
  await page.mouse.up();
  assert.equal(await hour.isVisible(),false);
  assert.equal(await paper.locator('time').textContent(),'19:00');
  await page.mouse.move(x,line);await page.mouse.down();await page.mouse.move(x,y);
  await frame();
  assert.equal(await hour.isVisible(),true,'19:00 returns before release');
  await page.mouse.up();
  assert.equal(await paper.locator('time').textContent(),'18:45');
  await checkGuide();
  await page.reload();await permissions.dismissInitialPermissions(page);
  await paper.waitFor({state:'attached'});
  assert.equal(await hour.isVisible(),true);
  assert.equal(await otherHour.isVisible(),true);
  for(const stamp of ['18:59','19:00','19:01']){
    await page.evaluate(time=>{
      const key=oktiTaskBoard.list().find(t=>t.title==='Zielona').id;
      oktiTaskBoard.schedule(key,{date:iso(today()),time,x:.5},true);
      renderDay();
    },stamp);
    assert.equal(await paper.locator('time').textContent(),stamp);
    assert.equal(await hour.isVisible(),stamp!=='19:00');
    assert.equal(await otherHour.isVisible(),true);
  }
  assert.deepEqual(errors,[]);
  console.log('Paper hour labels: exact time only, ±1 minute, live crossings both ways, independent second marker and reload passed');
}finally{await browser.close()}
