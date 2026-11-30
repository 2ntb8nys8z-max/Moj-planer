import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium, devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const browser = await chromium.launch(process.env.PLANNER_CHROMIUM ? {executablePath:process.env.PLANNER_CHROMIUM} : {});
const origin = 'https://2ntb8nys8z-max.github.io';
try {
  const page = await browser.newPage({...devices['iPhone 13'], serviceWorkers:'block'});
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
    return route.fulfill({path:path.resolve(url.pathname.slice('/Moj-planer/'.length) || 'index.html')});
  });
  await page.goto(origin+'/Moj-planer/');
  await permissions.dismissInitialPermissions(page);
  const open = () => page.locator('#phoneTasks').tap();
  const board = page.frameLocator('#taskBoardDialog iframe');
  await open();
  await board.locator('#first-note').tap();
  await board.locator('#name').fill('Lista zakupów: przygotować jadłospis');
  await board.locator('#body').fill('Sprawdzić zapasy w szafce.');
  await board.locator('#compose .accent').tap();
  const note = board.locator('.note');
  await note.waitFor();
  await board.locator('#back').tap();
  await page.evaluate(() => {
    addIdea({text:'Lista zakupów: jabłka'});
    addIdea({text:'Wizyta',status:'calendar'});
  });
  await open();
  await note.waitFor();
  assert.equal(await note.count(),1);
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
  const touch = await page.context().newCDPSession(page);
  const point = {x:before.x+before.width/2,y:before.y+before.height/2};
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await board.locator('.note.peeling').waitFor();
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x+48,y:point.y+60}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await board.locator('.note.peeling').waitFor({state:'detached'});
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
  console.log('Task board: journal integration, touch peeling, saved layout, timer and completion verified.');
} finally {
  await browser.close();
}
