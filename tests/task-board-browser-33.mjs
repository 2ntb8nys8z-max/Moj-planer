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
  const board = page.frameLocator('#taskBoardDialog iframe');
  const bar = page.getByRole('navigation',{name:'Główna nawigacja'});
  const calendarFont = await page.locator('body').evaluate(el=>getComputedStyle(el).fontFamily);
  const originalBar = await bar.elementHandle();
  const barBox = await bar.boundingBox();
  await page.locator('#phoneCalendar').tap();
  assert.equal(await page.locator('.app').getAttribute('data-phone-view'),'week');
  await open();
  assert.equal(await bar.evaluate((el,original)=>el===original, originalBar),true);
  assert.deepEqual(await bar.boundingBox(),barBox);
  assert.equal(await page.locator('#phoneTasks').getAttribute('aria-current'),'page');
  assert.equal(await page.locator('#phoneCalendar').getAttribute('aria-current'),null);
  const frameBox=await page.locator('#taskBoardDialog iframe').boundingBox();
  assert.ok(frameBox.y+frameBox.height<=barBox.y+1,'The board fits above the actual navigation');
  for(const button of await bar.getByRole('button').all()){
    assert.equal(await button.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),true);
  }
  const phoneSize=page.viewportSize();
  for(const size of [{width:320,height:568},{width:844,height:390},phoneSize]){
    await page.setViewportSize(size);
    await page.waitForFunction(()=>{
      const board=document.querySelector('#taskBoardDialog iframe').getBoundingClientRect();
      const nav=document.querySelector('.phone-bottom-bar').getBoundingClientRect();
      return board.height>100 && Math.abs(board.bottom-nav.top)<2 && nav.bottom<=innerHeight+1;
    });
  }
  await bar.getByRole('button',{name:'Ustawienia'}).tap();
  await page.locator('#phoneSettingsModal[open]').getByRole('button',{name:'Zamknij ustawienia'}).tap();
  await page.locator('#phoneShopping').tap();
  await page.locator('#ownerPaperDialog[open]').waitFor();
  await page.frameLocator('#ownerPaperDialog iframe').getByRole('button',{name:'Zamknij zakupy'}).tap();
  await page.locator('#ownerPaperDialog').waitFor({state:'hidden'});
  await page.locator('#phoneCalendar').tap();
  assert.equal(await page.locator('.app').getAttribute('data-phone-view'),'week');
  assert.equal(await page.locator('#taskBoardDialog').isVisible(),false);
  await open();
  await page.locator('#phoneEntries').tap();
  assert.equal(await page.locator('#ideasView').isVisible(),true);
  assert.equal(await page.locator('#phoneEntries').getAttribute('aria-current'),'page');
  await open();
  await board.locator('#first-note').tap();
  await board.locator('#name').fill('Lista zakupów: przygotować jadłospis');
  await board.locator('#body').fill('Sprawdzić zapasy w szafce.');
  await board.locator('#compose .accent').tap();
  const note = board.locator('.note');
  await note.waitFor();
  const type = await note.locator('.title').evaluate(async el=>{
    const d=el.ownerDocument;
    await d.fonts.ready;
    return {family:getComputedStyle(el).fontFamily,weight:getComputedStyle(el).fontWeight,
      loaded:[...d.fonts].some(f=>f.family.includes('Okti Nunito')&&f.status==='loaded')};
  });
  assert.equal(type.family,calendarFont);
  assert.equal(type.weight,'550');
  assert.equal(type.loaded,true);
  await note.tap();
  assert.equal(await board.locator('#detail-title').evaluate(el=>getComputedStyle(el).fontFamily),calendarFont);
  await page.locator('#phoneEntries').tap();
  assert.equal(await page.locator('#ideasView').isVisible(),true);
  await open();
  await board.locator('#back').tap();
  await page.evaluate(() => {
    addIdea({text:'Lista zakupów: jabłka'});
    addIdea({text:'Wizyta',status:'calendar'});
    addIdea({text:'Zadzwonić jutro',status:'todo'});
    addIdea({text:'Starsza notatka',entryType:'task'});
  });
  await open();
  await note.waitFor();
  assert.equal(await note.count(),1);
  assert.equal(await board.locator('.pushpin, .pin-hardware, .pin-head').count(),0);
  assert.equal(await board.locator('body.adhesive').count(),1);
  await note.tap();
  assert.match(await board.locator('.detail-description').innerText(),/zapasy/);
  const ring = board.locator('.timer-ring');
  await ring.press('Home');
  await ring.press('PageUp');
  assert.equal(await board.locator('.timer-value').innerText(),'00:06');
  await board.locator('.timer-button').tap();
  await board.locator('.detail-close').tap();
  await board.locator('#task-detail[open]').waitFor({state:'hidden'});

  const before = await note.boundingBox();
  const point={x:before.x+before.width/2,y:before.y+before.height/2};
  if (useWebKit) {
    await page.mouse.move(point.x,point.y);
    await page.mouse.down();
    await board.locator('.note.peeling .peel-face .paper-strip').first().waitFor({state:'attached'});
    assert.equal(await board.locator('.note.peeling .pushpin').count(),0);
    await page.mouse.move(point.x+48,point.y+60,{steps:5});
    await page.mouse.up();
  } else {
    const touch=await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await board.locator('.note.peeling .peel-face .paper-strip').first().waitFor({state:'attached'});
    assert.equal(await board.locator('.note.peeling .pushpin').count(),0);
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x+48,y:point.y+60}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await board.locator('.note.peeling').waitFor({state:'detached'});
  assert.equal(await board.locator('.peel-face, .peel-shadow, .paper-strip').count(),0);
  assert.equal(await board.locator('#task-detail[open]').count(),0);
  const moved = await note.boundingBox();
  assert.ok(moved.x>before.x+40 && moved.y>before.y+50);

  await page.reload();
  await permissions.dismissInitialPermissions(page);
  await open();
  await note.waitFor();
  const restored = await note.boundingBox();
  assert.ok(Math.abs(restored.x-moved.x)<2 && Math.abs(restored.y-moved.y)<2);
  await note.tap();
  assert.equal(await board.locator('.timer-action').innerText(),'Pauza');
  await board.locator('.timer-button').tap();
  assert.equal(await board.locator('.timer-action').innerText(),'Wznów');
  await board.locator('#task-finished').check();
  await board.locator('.detail-close').tap();
  await board.locator('#empty:visible').waitFor();
  await board.locator('#done').tap();
  await note.tap();
  await board.locator('#entry').tap();
  assert.equal(await page.locator('#ideaModal').isVisible(),true);
  assert.match(await page.locator('#entryTitle').innerText(),/przygotować jadłospis/);
  // Reopen the same persistent timer from the journal, including completed tasks.
  await page.locator('#entryMore').tap();
  await page.getByRole('button',{name:'Otwórz karteczkę'}).tap();
  await board.locator('#task-detail[open]').waitFor();
  assert.equal(await board.locator('.timer-action').innerText(),'Wznów');
  await board.locator('#task-finished').uncheck();
  await board.locator('.detail-close').tap();
  await board.locator('#task-detail[open]').waitFor({state:'hidden'});
  await board.locator('#todo').tap();
  await note.tap();
  // Inject a controlled wall clock in the board frame. Wall time survives PWA closure.
  const epoch = Date.UTC(2026,10,30,18);
  const clock = () => page.evaluate(() => JSON.parse(localStorage.getItem('moj-planer-data-v1')).data.ideas.find(x=>x.taskPaper).taskPaper.clock);
  const setTime = time => board.locator('body').evaluate((body,now)=>{body.ownerDocument.defaultView.Date.now=()=>now;},time);
  const clockBefore = await clock();
  await setTime(epoch);
  await board.locator('.timer-button').tap();
  assert.deepEqual(await clock(),{minutes:6,deadline:epoch+clockBefore.left,left:null});
  await setTime(epoch+12345);
  await board.locator('.timer-button').tap();
  const paused = await clock();
  assert.equal(paused.left,clockBefore.left-12345);
  await page.reload();
  await permissions.dismissInitialPermissions(page);
  await open(); await note.tap();
  assert.equal(await board.locator('.timer-action').innerText(),'Wznów');
  assert.deepEqual(await clock(),paused);
  await setTime(epoch+8*3600000);
  await board.locator('.timer-button').tap();
  const running=await clock();
  assert.equal(running.deadline,epoch+8*3600000+paused.left);
  // A new top-level page in the same context uses the actual same origin storage.
  const next=await page.context().newPage();
  const stateBeforeClose=await page.evaluate(()=>localStorage.getItem('moj-planer-data-v1'));
  await page.close();
  await next.addInitScript(now=>{Date.now=()=>now;},running.deadline+1);
  await next.goto(origin+'/Moj-planer/');
  await permissions.dismissInitialPermissions(next);
  await next.locator('#phoneTasks').tap();
  const returned=next.frameLocator('#taskBoardDialog iframe');
  await returned.locator('.note').tap();
  assert.equal(await returned.locator('.timer-value').innerText(),'00:00');
  assert.equal(await returned.locator('.timer-action').innerText(),'Od nowa');
  assert.equal(await returned.locator('#task-finished').isChecked(),false);
  assert.equal(await next.evaluate(()=>localStorage.getItem('moj-planer-data-v1')),stateBeforeClose);
  console.log('Task board: notes excluded, adhesive cards, peel/re-stick, tap/long press, position, exact pause/resume, close/reopen, expiry, full entry and manual completion passed.');
} finally {
  await browser.close();
}
