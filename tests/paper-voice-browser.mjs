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
  await page.evaluate(()=>{
    window.mockText='Przypnij dziś o 07:00';
    window.MediaRecorder=class{
      static isTypeSupported(){return true}
      start(){this.state='recording'}
      stop(){this.state='inactive';this.ondataavailable({data:new Blob(['mock'],{type:'audio/mp4'})});queueMicrotask(()=>this.onstop?.())}
    };
    navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[{stop(){window.trackStopped=true}}]});
    plannerRecordingAudible=async()=>true;
    plannerAudioPayload=async()=>({type:'audio/mp4',base64:'YQ=='});
    plannerApiRequest=async()=>({transcription:window.mockText});
  });
  const modal=page.locator('#paperConversation');
  const read=()=>page.evaluate(()=>oktiTaskBoard.list()[0]);
  const stop=()=>modal.locator('[aria-label="Zatrzymaj i wyślij"]').tap();
  const close=()=>modal.locator('[data-ui=close]').tap();
  const menu=async kind=>{
    await page.locator('.phone-add-slot').tap();
    await page.locator('#phoneAddActions [data-action='+kind+']').tap();
  };
  await menu('keyboard');
  await modal.locator('[data-ui=input]').fill('jutro o 09:00');
  await modal.locator('[data-ui=form] button').tap();
  await modal.getByText('Przypnij',{exact:true}).waitFor();
  await close();
  assert.ok(!(await read()).schedule);
  await menu('voice');
  await stop();
  await modal.getByText('19:00',{exact:true}).waitFor();
  if(process.env.OKTI_VISUAL)await page.screenshot({path:'/tmp/pv.png',scale:'css'});
  await modal.getByText('19:00',{exact:true}).tap();
  assert.ok(!(await read()).schedule);
  await modal.getByText('Przypnij',{exact:true}).tap();
  await paper.waitFor();
  assert.equal((await read()).schedule.time,'19:00');
  await paper.tap();
  await detail.locator('#talk-paper').tap();
  await page.waitForSelector('#paperConversation[data-mode=recording]');
  await close();
  assert.ok(await page.evaluate(()=>window.trackStopped));
  await page.evaluate(()=>window.mockText='Jednak o 17:30');
  await detail.locator('#talk-paper').tap();
  await stop();
  await modal.getByText('Przypnij',{exact:true}).tap();
  await paper.waitFor();
  assert.equal((await read()).schedule.date,day);
  assert.equal((await read()).schedule.time,'17:30');
  await paper.tap();
  await detail.locator("#talk-paper").tap();
  await page.evaluate(()=>window.mockText="Inna sprawa");
  await stop();
  await modal.waitFor({state:"detached"});
  assert.equal((await read()).schedule.time,"17:30");
  assert.deepEqual(errors,[]);
  console.log('Paper voice: board menu, keyboard, confirmation, calendar detail and cancellation OK');
}finally{await browser.close()}
