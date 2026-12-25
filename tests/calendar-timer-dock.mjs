import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit,devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const safari=process.env.OKTI_BROWSER==='webkit';
const executablePath=safari?process.env.PLANNER_WEBKIT:process.env.PLANNER_CHROMIUM;
const browser=await (safari?webkit:chromium).launch(executablePath?{executablePath}:{});
const base='https://2ntb8nys8z-max.github.io/Moj-planer/';
try{
  const context=await browser.newContext({...devices['iPhone 13'],serviceWorkers:'block'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(/^(blob|data):/.test(url))return route.continue();
    if(!url.startsWith(base)||route.request().method()!=='GET')return route.abort();
    return route.fulfill({path:path.resolve(new URL(url).pathname.slice('/Moj-planer/'.length)||'index.html')});
  });
  await page.goto(base);
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>{
    const date=iso(today());
    const id=oktiTaskBoard.add('Sprzątanie kuchni','');
    oktiTaskBoard.schedule(id,{date,time:'20:40',x:.6},true);
    oktiTaskBoard.savePaper(id,'clock',{minutes:1,seconds:2,deadline:Date.now()+2000,left:null});
    renderDay();oktiTaskBoard.inspect(id,document.querySelector('.cal-paper'));
  });
  const detail=page.frameLocator('#calendarPaperDetail iframe');
  await detail.getByText('Czas minął.',{exact:true}).waitFor({timeout:8000});
  await detail.locator('.detail-close').tap();
  await page.locator('#calendarPaperDetail').waitFor({state:'detached',timeout:5000});
  // Simulate a lost composite mask on the decorative border.
  await page.addStyleTag({content:'.phone-bottom-bar:before{-webkit-mask:none!important;mask:none!important}'});
  const bar=page.locator('.okti-glass-nav');
  const layers=await bar.evaluate(el=>{
    const z=node=>Number(getComputedStyle(node).zIndex);
    return {rim:Number(getComputedStyle(el,'::before').zIndex),
      controls:[...el.querySelectorAll(':scope>button')].filter(b=>b.offsetWidth).map(z)};
  });
  assert.equal(layers.controls.length,5);
  assert.ok(layers.controls.every(z=>z>layers.rim),'rim must paint below all controls even without masking');
  await page.locator('#phoneTasks').tap();
  await page.locator('#taskBoardDialog[open]').waitFor({timeout:4000});
  await page.locator('#phoneCalendar').tap();
  await page.locator('.cal-paper button').waitFor({timeout:4000});
  assert.deepEqual(errors,[]);
  console.log('Calendar timer elapsed, dock controls above border, round trip to tasks passed.');
}finally{await browser.close()}
