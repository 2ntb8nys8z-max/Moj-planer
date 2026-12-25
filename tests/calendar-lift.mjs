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
  page.setDefaultNavigationTimeout(30000);
  await page.goto(origin+'/Moj-planer/');
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(async()=>{
    await document.fonts.ready;
    const date=iso(today());
    tasks.push(
      {id:'m',title:'Spotkanie',date,time:'08:00',endTime:'09:00'},
      {id:'n',title:'Kawa z Anną',date,time:'09:15',endTime:'10:15'},
      {id:'p',title:'Zakupy',date,time:'11:00',endTime:'12:00'});
    saveTasks();
    window.key=oktiTaskBoard.add('Zadzwoń do mamy','');
    oktiTaskBoard.schedule(key,{date,time:'11:15',x:.56},true);
    renderDay();
  });
  const paper=page.locator('#taskList .cal-paper');
  await paper.waitFor({state:'attached'});
  await page.waitForTimeout(380);
  const button=paper.locator('button'),sheet=paper.locator('i');
  const floating=page.locator('.cal-paper-lift');
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const hold=async()=>{
    const b=await button.boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await page.mouse.down();
    await floating.waitFor({state:'attached'});
    await page.waitForFunction(()=>document.querySelector('.cal-paper-lift i')?.style.transform.includes('scale(2.2)'));
  };
  const checkAt=async(x,y)=>{
    const float=await floating.evaluate(el=>el.getBoundingClientRect().toJSON());
    assert.ok(Math.abs(float.x-x)<2 && Math.abs(float.y+78-y)<2,JSON.stringify({x,y,float}));
    const anchor=await button.boundingBox();
    assert.ok(Math.abs(anchor.y+anchor.height/2-y)<2);
    assert.ok(await sheet.isHidden());
  };
  const capture=async name=>{
    if(process.env.OKTI_VISUAL)await page.screenshot({path:'/tmp/'+process.env.OKTI_VISUAL+'-'+name+'.png',scale:'css'});
  };
  const hasGL=await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl'));
  await hold();
  await checkAt(240.75,407.5);
  await capture('lift');
  if(hasGL){
    await floating.locator('canvas').waitFor({state:'visible'});
    assert.ok(await floating.evaluate(el=>el.classList.contains('has-mesh')));
  }
  // Read the moving frame before the automation round trip. On a slow
  // software GPU the sheet may already have settled by the next command.
  if(hasGL)await floating.locator('canvas').evaluate(canvas=>{
    const gl=canvas.getContext('webgl'),w=canvas.width,h=canvas.height;
    const rgba=new Uint8Array(w*h*4);
    window.measureSheet=()=>{
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
      let count=0,x0=w,x1=0,y0=h,y1=0;
      for(let i=0;i<w*h;i++)if(rgba[i*4+3]>100){
        count++;
        x0=Math.min(i%w,x0);x1=Math.max(i%w,x1);
        y0=Math.min(Math.floor(i/w),y0);y1=Math.max(Math.floor(i/w),y1);
      }
      return {count,x0,x1,y0,y1};
    };
    document.querySelector('.cal-paper.moving button').addEventListener('pointermove',()=>{
      requestAnimationFrame(()=>{window.movingFrame=window.measureSheet();});
    },{once:true});
  });
  const pixels=()=>page.evaluate(()=>window.measureSheet());
  const a=hasGL?await pixels():null;
  if(a)assert.ok(a.count>22000 && a.y0>30 && a.y1<310,JSON.stringify(a));
  for(let i=1;i<=9;i++){
    await page.mouse.move(241-i*8,408-i*12);
    await frame();
  }
  await checkAt(169,300);
  if(a){
    const moving=await page.evaluate(()=>window.movingFrame);
    assert.ok(moving?.count>18000 && moving.y0>18,'entire moving sheet stays above the fingertip');
    assert.notDeepEqual(moving,a,'movement deforms the sheet');
  }
  await capture('wave');
  await page.mouse.move(175,234.5);await frame();
  await checkAt(175,234.5);
  await capture('top');
  const scheduled=await paper.locator('time').textContent();
  assert.equal(scheduled,'08:15');
  if(a){
    await page.waitForTimeout(650);await frame();
    const settled=await pixels();
    await page.waitForTimeout(180);
    assert.deepEqual(await pixels(),settled,'flutter stops without pointer movement');
  }
  await page.mouse.up();
  await floating.waitFor({state:'detached'});
  assert.ok(await sheet.isVisible());
  assert.equal(await page.evaluate(()=>oktiTaskBoard.list()[0].schedule.time),scheduled);
  await hold();
  await page.mouse.move(269,321.3,{steps:5});await frame();
  await checkAt(269,321.3);
  assert.equal(await paper.locator('time').textContent(),'09:45');
  await page.mouse.up();
  await floating.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>oktiTaskBoard.list()[0].schedule.time),'09:45');
  await page.emulateMedia({reducedMotion:'reduce'});
  await hold();
  assert.equal(await floating.locator('canvas').count(),0);
  await checkAt(269,321.3);
  await capture('reduced');
  await page.mouse.up();
  await floating.waitFor({state:'detached'});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await hold();await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  await floating.waitFor({state:'detached'});
  await page.mouse.up();
  assert.ok(await sheet.isVisible());
  assert.deepEqual(errors,[]);
  console.log('Calendar lift, floating sheet, two drops, reduced motion and cancellation passed. WebGL:',hasGL);
}finally{await browser.close()}
