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
  await page.goto(origin+'/Moj-planer/');
  await permissions.dismissInitialPermissions(page);
  const open = () => page.locator('#phoneTasks').tap();
  page.setDefaultTimeout(6000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  const board=page.frameLocator('#taskBoardDialog iframe');
  const detail=page.frameLocator('#calendarPaperDetail iframe');
  const paper=page.locator('.cal-paper button');
  const day=await page.evaluate(()=>iso(today()));
  await page.evaluate(date=>{
    tasks.push({id:'meeting',title:'Spotkanie',date,time:'14:00',endTime:'18:00'});
    saveTasks();
  },day);
  await open();
  await board.locator('#first-note').tap();
  await board.locator('#name').fill('Sprawdzić terminarz');
  await board.locator('#compose .accent').tap();
  await board.locator('.note').tap();
  await board.locator('#plan-toggle').tap();
  await board.locator('#plan-date').fill(day);
  await board.locator('#plan-time').fill('16:00');
  await board.locator('#plan-save').tap();
  await paper.waitFor();
  const read=()=>page.evaluate(()=>oktiTaskBoard.list()[0]);
  assert.equal((await read()).schedule.time,'16:00');
  await page.evaluate(()=>Promise.all(document.querySelector('.cal-paper button').getAnimations().map(a=>a.finished)));
  const shot=async n=>{if(process.env.OKTI_VISUAL)await page.screenshot({path:'/tmp/paper-'+n+'.png',scale:'css'});};
  await shot('day');
  await paper.tap();
  await detail.locator('#task-detail[open]').waitFor();
  assert.equal(await detail.locator('#detail-title').textContent(),'Sprawdzić terminarz');
  const dial=detail.locator('.timer-ring');
  await dial.press('ArrowUp');
  await dial.press('ArrowUp');
  assert.equal(await dial.getAttribute('aria-valuenow'),'2');
  await detail.locator('.detail-paper').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  await shot('detail');
  await detail.locator('.detail-close').tap();
  await page.locator('#calendarPaperDetail').waitFor({state:'detached'});
  assert.equal((await read()).clock.seconds,2);
  const drag=async(dx,dy)=>{
    const box=await paper.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:10});await page.mouse.up();
    assert.equal(await page.locator('#calendarPaperDetail').count(),0);
  };
  await drag(-80,2);
  assert.equal((await read()).schedule.time,'16:00');
  assert.ok((await read()).schedule.x<.8);
  await drag(0,34);
  assert.ok((await read()).schedule.time>'16:00');
  await drag(0,-45);
  const moved=await read();
  assert.ok(moved.schedule.time<'16:00');
  await page.reload();await permissions.dismissInitialPermissions(page);
  await paper.waitFor();
  assert.deepEqual((await read()).schedule,moved.schedule);
  assert.equal(await page.locator('.cal-paper time').textContent(),moved.schedule.time);
  // Track actual touch swipes too. A drag on paper must not navigate the day.
  if(!useWebKit){
    const cdp=await context.newCDPSession(page);
    const touch=async(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{
      type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1}]
    });
    const center=async el=>{
      const b=await el.boundingBox();
      return {x:b.x+b.width/2,y:b.y+b.height/2};
    };
    const title=page.locator('.phone-event-title-text').first();
    const area=await title.boundingBox();
    const start=await center(paper);
    // A stationary hold lifts just the sheet. Keep the time anchor under
    // the finger even when the enlarged paper has to grow inward.
    const sheet=paper.locator('i');
    const resting=await sheet.boundingBox();
    const liftedBox=()=>page.locator('.cal-paper-lift i').evaluate(el=>el.getBoundingClientRect().toJSON());
    await touch('touchStart',start.x,start.y);
    await page.locator('.cal-paper.moving').waitFor({state:'attached'});
    await page.waitForFunction(()=>document.querySelector('.cal-paper-lift i')?.style.transform.includes('scale(2.2)'));
    const lifted=await liftedBox();
    assert.ok(lifted.width>resting.width*2 && lifted.width<resting.width*2.4);
    assert.ok(Math.abs(lifted.y+lifted.height/2-start.y+78)<2);
    assert.ok(lifted.bottom<start.y-27,'whole sheet above the finger');
    assert.deepEqual(await center(paper),start);
    const timeline=await page.locator('#taskList .phone-timeline').boundingBox();
    await touch('touchMove',timeline.x+timeline.width-2,start.y);
    await page.waitForFunction(()=>document.querySelector('.cal-paper-lift i').getBoundingClientRect().right>innerWidth-24);
    const edge=await liftedBox();
    assert.ok(edge.right<=timeline.x+timeline.width);
    const view=await page.locator('#taskList').boundingBox();
    await touch('touchMove',timeline.x+timeline.width-2,view.y+2);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    const corner=await liftedBox();
    // The raised sheet may overlap the day strip, but cannot clip or flip below the finger.
    assert.ok(corner.y>=0 && corner.bottom<view.y-25 && corner.right<=timeline.x+timeline.width);
    await touch('touchCancel');
    await page.locator('.cal-paper-lift').waitFor({state:'detached'});
    assert.deepEqual(await sheet.boundingBox(),resting);
    assert.deepEqual((await read()).schedule,moved.schedule);
    assert.equal(await page.locator('#calendarPaperDetail').count(),0);
    const target={x:area.x+28,y:area.y+area.height/2};
    assert.ok(start.x-target.x>55);
    await page.evaluate(()=>{window.originalPaper=document.querySelector('.cal-paper button')});
    const swipe=async (from,to,end='touchEnd')=>{
      await touch('touchStart',from.x,from.y);
      if(from.x===to.x)await page.locator('.cal-paper.moving').waitFor({state:'attached'});
      for(let n=1;n<=12;n++){
        const x=from.x+(to.x-from.x)*n/12,y=from.y+(to.y-from.y)*n/12;
        await touch('touchMove',x,y);
        await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
        const actual=await center(paper);
        assert.ok(Math.hypot(x-actual.x,y-actual.y)<2,'pointer drift '+JSON.stringify({x,y,actual,n}));
      }
      await touch(end);
      assert.equal(await page.evaluate(()=>iso(selected)),day);
    };
    const across={x:target.x,y:start.y};
    await swipe(start,across);
    assert.ok(Math.abs((await center(paper)).x-target.x)<2);
    assert.equal((await read()).schedule.time,moved.schedule.time);
    await swipe(across,target);
    const placed=await center(paper);
    assert.ok(Math.abs(placed.x-target.x)<2&&Math.abs(placed.y-target.y)<4,JSON.stringify({placed,target}));
    assert.ok(await page.evaluate(()=>window.originalPaper===document.querySelector('.cal-paper button')));
    const saved=(await read()).schedule;
    assert.notEqual(saved.time,moved.schedule.time);
    await swipe(placed,{x:start.x,y:placed.y},'touchCancel');
    assert.deepEqual((await read()).schedule,saved);
    await page.reload();await permissions.dismissInitialPermissions(page);
    await paper.waitFor();
    assert.deepEqual((await read()).schedule,saved);
    assert.ok(Math.abs((await center(paper)).x-placed.x)<2);
    await swipe(await center(paper),{x:start.x,y:(await center(paper)).y});
    assert.ok(Math.abs((await center(paper)).x-start.x)<2);
    await cdp.detach();
  }
  await paper.tap();
  await detail.locator('#plan-toggle').tap();
  await detail.locator('#plan-remove').tap();
  await paper.waitFor({state:'detached'});
  assert.equal((await read()).schedule,null);
  assert.equal((await read()).clock.seconds,2);
  assert.equal(await page.evaluate(()=>tasks.length),1);
  await page.clock.setFixedTime(new Date('2027-01-03T10:00:00'));
  const scheduled=await page.evaluate(()=>{
    const key=oktiTaskBoard.list()[0].id;
    oktiTaskBoard.schedule(key,{date:'2027-01-07',time:'13:00'},true);
    return oktiTaskBoard.list()[0];
  });
  await page.clock.setFixedTime(new Date('2027-01-07T12:59:00'));
  assert.equal((await read()).ageDays,scheduled.ageDays);
  await page.clock.setFixedTime(new Date('2027-01-09T14:00:00'));
  assert.equal((await read()).ageDays,scheduled.ageDays+2);
  await page.evaluate(()=>oktiTaskBoard.complete(oktiTaskBoard.list()[0].id,true));
  await page.clock.setFixedTime(new Date('2027-01-18T10:00:00'));
  assert.equal((await read()).finishedPaper.days,scheduled.ageDays+2);
  assert.deepEqual(errors,[]);
  console.log('Calendar pin, timer, drag, persistence and unpin passed');
}finally{await browser.close();}
