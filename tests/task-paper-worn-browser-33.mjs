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
      ['ćwiczenia 15 minut','2026-03-30',0],
      ['iść do lekarza','2026-03-28T15:00:00+01:00',0],
      ['popracować nad Okti','2026-03-25',0,true],
      ['zakupy dla dzieciaków','2026-03-19',0,true],
      ['ostatni dzień drugiego poziomu','2026-03-27',0],
      ['pierwszy dzień trzeciego poziomu','2026-03-26',0],
      ['ostatni dzień trzeciego poziomu','2026-03-23',0],
      ['pierwszy dzień czwartego poziomu','2026-03-22',0],
      ['starsze wykonane','2026-03-15',0,false,true],
      ['dane bez daty',undefined,0]
    ];
    for (const [title,createdAt,surface,configured,done] of samples) {
      const taskPaper = makeTaskPaper(null,title);
      taskPaper.surface = surface;
      if (configured) taskPaper.clock.configured = true;
      const record = addIdea({text:title,createdAt,taskPaper,done});
      if (!createdAt) delete record.createdAt;
    }
  });
  await page.locator('#phoneTasks').tap();
  const board = page.frameLocator('#taskBoardDialog iframe');
  const cards = board.locator('.note');
  const worn = cards.nth(3);
  await worn.waitFor();
  assert.deepEqual(await cards.evaluateAll(notes=>notes.map(note=>note.dataset.ageLevel)),['1','2','3','4','2','3','3','4','1']);
  assert.deepEqual(await cards.evaluateAll(notes=>notes.map(note=>note.hasAttribute('data-alternate-paper'))),
    [false,true,false,false,false,false,false,false,false]);
  assert.deepEqual(await cards.locator('.paper-age').allTextContents(),['','2 dni','5 dni','11 dni','3 dni','4 dni','7 dni','8 dni','']);
  assert.equal(await cards.first().locator('.paper-age').isVisible(),false);
  assert.equal(await cards.nth(1).locator('.minutes').isVisible(),false);
  assert.equal(await worn.locator('.minutes-value').textContent(),'25 min');
  assert.equal(await worn.locator('.note-open').getAttribute('aria-label'),'Zakupy dla dzieciaków, 25 min, 11 dni');
  const papers = await cards.evaluateAll(async notes => {
    await document.fonts.ready;
    return Promise.all(notes.slice(0,4).map(async note => {
      const art = getComputedStyle(note,'::after').backgroundImage;
      const shadow = getComputedStyle(note,'::before').backgroundImage;
      const ink = getComputedStyle(note.querySelector('.worn-ink')).maskImage;
      await Promise.all([art,shadow,ink].filter(layer=>layer!=='none').map(async layer => {
        const image = new Image();
        image.src = new URL(layer.slice(5,-2),document.baseURI).href;
        await image.decode();
      }));
      return art;
    }));
  });
  assert.deepEqual(papers.map(art=>art.match(/sheet-[\w-]+\.webp/)[0]),
    ['sheet-0.webp','sheet-light-alternate.webp','sheet-medium.webp','sheet-peach-worn.webp']);
  const paper = papers[3];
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
  await board.getByText('Starsze wykonane',{exact:true}).waitFor();
  assert.equal(await board.locator('.note').getAttribute('data-age-level'),'4');
  await page.goto(origin+prefix+'podglad-karteczki.html');
  const sample = page.frameLocator('iframe');
  await sample.getByRole('heading',{name:'Cztery kartki'}).waitFor();
  assert.deepEqual(await sample.locator('.note').evaluateAll(notes=>notes.map(note=>note.dataset.ageLevel)),['1','2','3','4']);
  assert.deepEqual(errors,[]);
  if (process.env.OKTI_DEMO_SCREENSHOT) {
    await sample.locator('.note').evaluateAll(async notes => {
      await document.fonts.ready;
      await Promise.all(notes.map(async note => {
        const image = new Image();
        image.src = new URL(getComputedStyle(note,'::after').backgroundImage.slice(5,-2),document.baseURI).href;
        await image.decode();
      }));
    });
    await page.waitForTimeout(650);
    await page.screenshot({path:process.env.OKTI_DEMO_SCREENSHOT});
  }
  await page.goto(origin+prefix+'podglad-karteczki.html?poziom=2');
  await sample.getByRole('heading',{name:'Kartki 1–3 dni'}).waitFor();
  const pink = sample.locator('.note');
  assert.deepEqual(await pink.evaluateAll(notes=>notes.map(note=>note.hasAttribute('data-alternate-paper'))),[true,false]);
  const pinkB = pink.first(), pinkA = pink.last();
  const pinkArt = note => note.evaluate(el=>getComputedStyle(el,'::after').backgroundImage);
  assert.match(await pinkArt(pinkB),/sheet-light-alternate\.webp/);
  assert.match(await pinkArt(pinkA),/sheet-light\.webp/);
  const pinkBox = await pinkB.boundingBox();
  await page.mouse.move(pinkBox.x+pinkBox.width/2,pinkBox.y+pinkBox.height/2);
  await page.mouse.down();
  const pinkStrip = pinkB.locator('.paper-strip').first();
  await pinkStrip.waitFor({state:'attached'});
  assert.match(await pinkStrip.evaluate(el=>getComputedStyle(el).backgroundImage),/sheet-light-alternate\.webp/);
  await page.mouse.move(pinkBox.x+pinkBox.width/2+12,pinkBox.y+pinkBox.height/2+10);
  await page.mouse.up();
  await pinkStrip.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  await page.goto(origin+prefix+'podglad-karteczki.html?poziom=1');
  await sample.getByRole('heading',{name:'Świeże kartki'}).waitFor();
  const fresh = sample.locator('.note');
  assert.equal(await fresh.count(),3);
  assert.equal(await fresh.locator('.paper-age:visible').count(),0);
  for (const [index, variant] of [3,4,2].entries()) {
    const note = fresh.nth(index);
    assert.equal(await note.getAttribute('data-index'),String(variant));
    assert.ok((await pinkArt(note)).includes('sheet-' + variant + '.webp'));
    const shadow = await note.evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
    assert.ok(shadow.includes('shade-' + variant + '.webp'));
  }
  assert.deepEqual(errors,[]);
  console.log('Four paper ages: cutoffs, assets, timer, accessible labels, drag and public demo verified.');
} finally {
  await browser.close();
}
