import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, devices } from 'playwright';
import permissions from './permission-fixture.cjs';

const origin = 'https://2ntb8nys8z-max.github.io';
const prefix = '/Moj-planer/';
const browser = await chromium.launch(process.env.PLANNER_CHROMIUM ? {executablePath:process.env.PLANNER_CHROMIUM} : {});
try {
  const context = await browser.newContext({...devices['iPhone 13'], serviceWorkers:'block'});
  const page = await context.newPage();
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['blob:', 'data:'].includes(url.protocol)) return route.continue();
    if (url.origin !== origin || !url.pathname.startsWith(prefix) || route.request().method() !== 'GET') return route.abort();
    return route.fulfill({path:path.resolve(url.pathname.slice(prefix.length) || 'index.html')});
  });
  await page.goto(origin+prefix);
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(() => {
    const id = oktiTaskBoard.add('Ćwiczenia 15 minut', '');
    oktiTaskBoard.savePaper(id,'clock',{minutes:20, deadline:null, left:null});
    oktiTaskBoard.add('Plan na jutro', '');
    oktiTaskBoard.add('Trzecia kartka', '');
    oktiTaskBoard.add('Godzina na czytanie', '');
    oktiTaskBoard.add('Zadzwonić później', '');
  });
  await page.locator('#phoneTasks').tap();
  const board = page.frameLocator('#taskBoardDialog iframe');
  const green = board.locator('.note[data-index="3"]');
  const paper = board.locator('.detail-paper');
  const dial = board.locator('.timer-dial');
  const face = board.locator('.timer-face');
  const control = board.locator('.timer-button');
  const ring = board.locator('.timer-ring');
  const detail = board.locator('#task-detail');
  const snapshot = name => process.env.OKTI_TIMER_CAPTURE
    ? page.screenshot({path:path.join(process.env.OKTI_TIMER_CAPTURE,name+'.png')}) : null;
  await green.waitFor();
  await snapshot('01-kartka');
  await green.locator('.note-open').tap();
  await face.waitFor();
  await paper.evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished.catch(()=>{}))));
  assert.equal(await paper.getAttribute('data-tone'), 'sage');
  assert.equal(await paper.evaluate(el=>getComputedStyle(el).getPropertyValue('--paper').trim()), '#f8f3e5');
  assert.equal(await dial.evaluate(el=>el.style.getPropertyValue('--sweep')), '120deg');
  assert.match(await board.locator('.timer-mechanism').evaluate(el=>getComputedStyle(el,'::before').backgroundImage), /conic-gradient/);
  assert.equal(await board.locator('.timer-value').innerText(),'00:20');
  await snapshot('02-otwarta');
  const fixed = await ring.boundingBox();
  const hit = await control.boundingBox();
  const input = await context.newCDPSession(page);
  const x = hit.x+hit.width/2, y = hit.y+hit.height*.69;
  const tap = async () => {
    await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await board.locator('.timer-dial.pressing').waitFor();
  await face.evaluate(el=>new Promise((resolve,reject)=>{
    const deadline=performance.now()+800;
    function inspect() {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      if (m.f>=4.5 && m.a<.97) return resolve();
      if (performance.now()>deadline) return reject(new Error('No visible press depth'));
      requestAnimationFrame(inspect);
    }
    inspect();
  }));
  assert.equal(await face.evaluate(el=>{
    const cap=getComputedStyle(el), rim=getComputedStyle(el.parentElement,'::before');
    const well=getComputedStyle(el.parentElement,'::after');
    return Number(rim.zIndex)>Number(cap.zIndex) && rim.maskImage.includes('radial-gradient')
      && well.backgroundImage.includes('conic-gradient');
  }),true,'The fixed rim masks the lower edge of the inset centre cap');
  assert.deepEqual(await ring.boundingBox(),fixed);
  assert.deepEqual(await control.boundingBox(),hit);
  assert.equal(await control.isChecked(),false);
  await snapshot('03-wcisnieta');
  await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await board.locator('.timer-dial[data-mode=running]').waitFor();
  await face.evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished.catch(()=>{}))));
  await board.locator('.timer-dial:not(.tap-depth)').waitFor();
  await tap();
  await board.locator('.timer-dial[data-mode=paused]').waitFor();
  await board.locator('.detail-close').tap();
  await detail.waitFor({state:'hidden'});
  assert.equal(await green.getAttribute('data-index'),'3');
  await green.locator('.note-open').tap();
  await board.locator('.timer-dial[data-mode=paused]').waitFor();
  assert.equal(await board.locator('.timer-value').innerText(),'00:20');
  await board.locator('.detail-close').tap();
  await detail.waitFor({state:'hidden'});
  for (const [index,tone,paperColor,arcColor] of [
    [4,'honey','#fbf4e3','#e5c27b'],
    [1,'blue','#eef3f8','#a6c5e1'],
    [5,'plum','#faf0f2','#dda6b5'],
  ]) {
    const note = board.locator(`.note[data-index="${index}"]`);
    await note.locator('.note-open').tap();
    await paper.evaluate(el=>Promise.all(el.getAnimations().map(anim=>anim.finished.catch(()=>{}))));
    assert.equal(await paper.getAttribute('data-tone'),tone);
    assert.deepEqual(await paper.evaluate(el=>{
      const css=getComputedStyle(el);
      return ['--paper','--dial-start'].map(key=>css.getPropertyValue(key).trim());
    }),[paperColor,arcColor]);
    const mechanism=board.locator('.timer-mechanism');
    assert.match(await mechanism.evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/conic-gradient/);
    await snapshot('palette-'+tone);
    await control.tap();
    await board.locator('.timer-dial[data-mode=running]').waitFor();
    await control.tap();
    await board.locator('.timer-dial[data-mode=paused]').waitFor();
    await board.locator('.detail-close').tap();
    await detail.waitFor({state:'hidden'});
    assert.equal(await note.getAttribute('data-index'),String(index));
  }
  console.log('Task timers: sage, honey, blue and rose palettes; recessed press, native touch, start/pause, sticky-note colours, and reopen passed.');
} finally {
  await browser.close();
}
