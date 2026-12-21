import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium, webkit, devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const browserType = process.env.OKTI_BROWSER === 'webkit' ? webkit : chromium;
const executablePath = browserType === webkit ? process.env.PLANNER_WEBKIT : process.env.PLANNER_CHROMIUM;
const browser = await browserType.launch(executablePath ? {executablePath} : {});
const origin = 'https://2ntb8nys8z-max.github.io';
const prefix = '/Moj-planer/';
try {
  const page = await browser.newPage({...devices['iPhone 13'], viewport:{width:390,height:844},
    deviceScaleFactor:2, locale:'pl-PL', timezoneId:'Europe/Warsaw', serviceWorkers:'block'});
  await page.clock.setFixedTime(new Date('2026-03-30T12:00:00+02:00'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue();
    if (url.origin !== origin || !url.pathname.startsWith(prefix) || route.request().method() !== 'GET') return route.abort();
    return route.fulfill({path:path.resolve(url.pathname.slice(prefix.length) || 'index.html')});
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin+prefix);
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>{
    for(const [title,day,legacy] of [['Pierwsze',26],['Drugie',25],['Dziś',30],['Wczoraj',29],['Dawne',10,true],['Brak historii',12,true]]){
      const taskPaper=makeTaskPaper(null,title);
      taskPaper.clock.configured=true;
      const item=addIdea({text:title,createdAt:'2026-03-'+day,taskPaper,done:!!legacy});
      if(title==='Dawne')item.history=[{summary:'Oznaczono zadanie jako wykonane.',at:'2026-03-15T12:00:00Z'}];
    }
    saveIdeas();
  });
  const board=page.frameLocator('#taskBoardDialog iframe');
  const note=title=>board.locator('.note').filter({hasText:title});
  const art=title=>note(title).evaluate(n=>n.style.getPropertyValue('--surface'));
  const check=async()=>{
    for(const [title,label] of [['Drugie','Zrobione po 5 dniach'],['Dziś','Zrobione tego samego dnia'],['Wczoraj','Zrobione po 1 dniu'],['Dawne','Zrobione po 5 dniach'],['Brak historii','Zrobione']]){
      assert.equal(await note(title).locator('.paper-age').textContent(),label);
    }
    assert.equal(await art('Drugie'),original);
    assert.equal(await note('Dawne').getAttribute('data-age-level'),'3');
  };
  await page.locator('#phoneTasks').tap();
  const original=await art('Drugie');
  assert.notEqual(original,await art('Pierwsze'));
  await note('Drugie').locator('.note-open').tap();
  await board.locator('#task-finished').press('Enter');
  await page.waitForFunction(()=>oktiTaskBoard.list().find(t=>t.title==='Drugie').done);
  await page.evaluate(()=>{
    for(const t of oktiTaskBoard.list()) if(['Dziś','Wczoraj'].includes(t.title))oktiTaskBoard.complete(t.id,true);
  });
  for (const date of ['2026-03-30','2026-04-30']){
    await page.clock.setFixedTime(new Date(date+'T12:00:00+02:00'));
    await page.reload();await permissions.dismissInitialPermissions(page);
    await page.locator('#phoneTasks').tap();await board.locator('#done').tap();
    await check();
    if(process.env.OKTI_FINISHED_CAPTURE) await page.screenshot({path:process.env.OKTI_FINISHED_CAPTURE});
  }
  await page.evaluate(()=>oktiTaskBoard.complete(oktiTaskBoard.list().find(t=>t.title==='Drugie').id,false));
  await board.locator('#todo').tap();
  assert.equal(await note('Drugie').locator('.paper-age').textContent(),'36 dni');
  assert.deepEqual(errors,[]);
  console.log('Completion day, exact texture, restored history, reload after a month and reopening verified.');
} finally { await browser.close(); }
