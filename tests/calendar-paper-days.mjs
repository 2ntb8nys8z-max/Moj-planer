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

  page.setDefaultTimeout(6000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.evaluate(()=>{
    selected=new Date('2026-12-31T12:00:00');
    window.edgeKey=oktiTaskBoard.add('Przenieś mnie','');
    oktiTaskBoard.schedule(edgeKey,{date:'2026-12-31',time:'14:30',x:.5},true);
    tasks.push({id:'busy',title:'Spotkanie',date:'2026-12-31',time:'13:00',endTime:'17:00'},
               {id:'first',title:'Nowy rok',date:'2027-01-01',time:''});
    renderDay();
  });
  const button=page.locator('.cal-paper button').first();
  const key=await page.evaluate(()=>window.edgeKey);
  const read=()=>page.evaluate(id=>oktiTaskBoard.list().find(t=>t.id===id).schedule,key);
  const day=()=>page.evaluate(()=>iso(selected));
  const until=async date=>{
    await page.waitForFunction(value=>iso(selected)===value,date,{timeout:3000});
    assert.equal(await page.locator('#date').inputValue(),date);
    assert.equal(await page.locator('.cal-paper-lift').count(),1);
    assert.ok(await page.evaluate(()=>window.startButton===document.querySelector('.cal-paper.moving button')));
    assert.deepEqual(await read(),original);
  };
  await button.waitFor();
  const cdp=useWebKit?null:await context.newCDPSession(page);
  async function send(type,x,y){
    if(cdp)return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y,id:1}]});
    if(type==='touchStart'){await page.mouse.move(x,y);await page.mouse.down();}
    else if(type==='touchMove')await page.mouse.move(x,y);
    else if(type==='touchCancel'){await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await page.mouse.up();}
    else await page.mouse.up();
  }
  async function start(){
    await button.scrollIntoViewIfNeeded();
    const b=await button.boundingBox();
    await button.evaluate(n=>window.startButton=n);
    await send('touchStart',b.x+b.width/2,b.y+b.height/2);
    await page.locator('.cal-paper.moving').waitFor({state:'attached'});
    return b.y+b.height/2;
  }
  const original=await read(),right=page.viewportSize().width-5;
  let y=await start();
  await send('touchMove',right,y);
  await until('2027-01-01');
  await page.waitForTimeout(500);
  assert.equal(await day(),'2027-01-01');
  await until('2027-01-02');
  await send('touchMove',180,y);
  await page.waitForTimeout(1120);
  assert.equal(await day(),'2027-01-02');
  assert.deepEqual(await read(),original);
  await send('touchMove',6,y);
  await until('2027-01-01');
  await send('touchCancel');
  await page.locator('.cal-paper-lift').waitFor({state:'detached'});
  assert.equal(await day(),original.date);
  assert.deepEqual(await read(),original);
  y=await start();
  await send('touchMove',6,y);
  await until('2026-12-30');
  await until('2026-12-29');
  await send('touchEnd');
  await page.waitForTimeout(1100);
  assert.equal(await day(),'2026-12-29');
  assert.equal((await read()).date,'2026-12-29');
  assert.equal((await read()).time,original.time);
  assert.equal(await page.locator('.cal-paper-lift,.cal-paper.is-lifted,#calendarPaperDetail').count(),0);
  Object.assign(original,await read());
  y=await start();
  await send('touchMove',right,y);
  await until('2026-12-30');
  await send('touchMove',195,y+10);
  await send('touchEnd');
  await page.waitForTimeout(350);
  const saved=await read();
  assert.equal(saved.date,'2026-12-30');
  assert.notEqual(saved.time,original.time);
  assert.ok(saved.x>.2&&saved.x<.8);
  await page.reload();await permissions.dismissInitialPermissions(page);
  assert.deepEqual(await read(),saved);
  assert.deepEqual(errors,[]);
  console.log('Edge repeat, direction change, stop, cancel and persistence passed.');
}finally{await browser.close();}
