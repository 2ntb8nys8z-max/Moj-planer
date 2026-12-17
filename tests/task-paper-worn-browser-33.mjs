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
  await page.evaluate(() => {
    const samples = [
      ['zakupy dla dzieciaków','2026-03-19',1,true],
      ['na granicy wieku','2026-03-23',2],
      ['inna kartka','2026-03-19',1],
      ['bez ustawionego czasu','2026-03-22',2],
      ['starsze wykonane','2026-03-15',2,false,true]
    ];
    for (const [title,createdAt,surface,configured,done] of samples) {
      const taskPaper = makeTaskPaper(null,title);
      taskPaper.surface = surface;
      if (configured) taskPaper.clock.configured = true;
      addIdea({text:title,createdAt,taskPaper,done});
    }
  });
  await page.locator('#phoneTasks').tap();
  const board = page.frameLocator('#taskBoardDialog iframe');
  const cards = board.locator('.note');
  const worn = cards.first();
  await worn.waitFor();
  assert.deepEqual(await cards.evaluateAll(notes=>notes.map(note=>note.hasAttribute('data-worn'))),[true,false,false,false]);
  assert.equal(await worn.locator('.paper-age').textContent(),'11 dni');
  assert.equal(await worn.locator('.minutes-value').textContent(),'25 min');
  assert.equal(await cards.last().locator('.minutes').textContent(),'00:25');
  assert.equal(await cards.nth(1).locator('.minutes').textContent(),'00:25');
  assert.equal(await worn.locator('.note-open').getAttribute('aria-label'),'Zakupy dla dzieciaków, 25 min, 11 dni');
  const paper = await worn.evaluate(async note => {
    await document.fonts.ready;
    const art = getComputedStyle(note,'::after').backgroundImage;
    const shadow = getComputedStyle(note,'::before').backgroundImage;
    const ink = getComputedStyle(note.querySelector('.worn-ink')).maskImage;
    await Promise.all([art,shadow,ink].map(async layer => {
      const image = new Image();
      image.src = new URL(layer.slice(5,-2),document.baseURI).href;
      await image.decode();
    }));
    return art;
  });
  assert.match(paper,/sheet-peach-worn\.webp/);
  const box = await worn.boundingBox();
  if (process.env.OKTI_PAPER_SCREENSHOT) {
    await page.waitForTimeout(600);
    await page.screenshot({path:process.env.OKTI_PAPER_SCREENSHOT, clip:{x:Math.floor(box.x)-12,y:Math.floor(box.y)-13,
      width:Math.ceil(box.width)+25,height:Math.ceil(box.height)+28}});
  }
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  const strip = worn.locator('.paper-strip').first();
  await strip.waitFor({state:'attached'});
  assert.equal(await strip.evaluate(el=>getComputedStyle(el).backgroundImage),paper);
  await page.mouse.move(box.x+box.width/2+15,box.y+box.height/2+12);
  await page.mouse.up();
  await strip.waitFor({state:'detached'});
  await board.getByRole('button',{name:'Wykonane',exact:true}).tap();
  await board.getByText('starsze wykonane',{exact:true}).waitFor();
  assert.equal(await board.locator('.note[data-worn]').count(),0);
  await board.getByRole('button',{name:'Do zrobienia',exact:true}).tap();
  assert.equal(await board.locator('.note[data-worn]').count(),1);
  await board.getByRole('button',{name:'Wróć do Okti'}).tap();
  await page.evaluate(() => {
    ideas = [];
    const taskPaper = makeTaskPaper(null,'Dzisiaj');
    addIdea({text:'Dzisiaj',taskPaper});
  });
  await page.locator('#phoneTasks').tap();
  await board.locator('.note[data-worn]').waitFor();
  assert.equal(await board.locator('.note[data-worn]').count(),1);
  assert.equal(await board.locator('.paper-age').isVisible(),false);
  assert.equal(await board.locator('.minutes').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('Exactly one worn paper: oldest active task, fresh fallback, timer, ink and drag verified.');
} finally {
  await browser.close();
}
