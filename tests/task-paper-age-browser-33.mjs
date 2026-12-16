import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium, webkit, devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const useWebKit = process.env.OKTI_BROWSER === 'webkit';
const executablePath = useWebKit ? process.env.PLANNER_WEBKIT : process.env.PLANNER_CHROMIUM;
const browser = await (useWebKit ? webkit : chromium).launch(executablePath ? {executablePath} : {});
const origin = 'https://2ntb8nys8z-max.github.io';
const prefix = '/Moj-planer/';
try {
  const page = await browser.newPage({...devices['iPhone 13'], locale:'pl-PL', timezoneId:'Europe/Warsaw', serviceWorkers:'block', reducedMotion:'reduce'});
  await page.clock.setFixedTime(new Date('2026-03-30T12:00:00+02:00'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.protocol==='blob:' || url.protocol==='data:') return route.continue();
    if (url.origin !== origin || !url.pathname.startsWith(prefix) || route.request().method() !== 'GET') return route.abort();
    return route.fulfill({path:path.resolve(url.pathname.slice(prefix.length) || 'index.html')});
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin+prefix);
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(() => {
    const rows = [
      ['iść do lekarza', '2026-03-28T15:00:00+01:00', 5],
      ['ćwiczenia 15 minut', '2026-03-30', 6],
      ['popracować nad Okti', '2026-03-25', 4, true],
      ['zakupy dla dzieciaków', '2026-03-19', 2, true],
      ['jeden dzień', '2026-03-29', 1],
      ['kartka z kopii', undefined, 0],
      ['ostatni dzień przed zmianą', '2026-03-23', 3],
      ['pierwszy dzień mocnych zagięć', '2026-03-22', 7]
    ];
    for (const [title,createdAt,surface,configured] of rows) {
      const record = addIdea({text:title,createdAt,taskPaper:makeTaskPaper(null,title)});
      record.taskPaper.surface = surface;
      if (configured) record.taskPaper.clock.configured = true;
      if (!createdAt) delete record.createdAt;
    }
    saveIdeas();
  });
  const open = () => page.locator('#phoneTasks').tap();
  const board = page.frameLocator('#taskBoardDialog iframe');
  await open();
  const notes = board.locator('.note');
  await notes.first().waitFor();
  const snapshot = () => notes.evaluateAll(cards => cards.map(card => ({
    level:card.dataset.ageLevel, angle:card.style.getPropertyValue('--angle'),
    tape:card.style.getPropertyValue('--tape-left'), age:card.querySelector('.paper-age').textContent,
    title:card.querySelector('.title').textContent, fullLabel:card.querySelector('.note-open').getAttribute('aria-label'),
    timer:card.querySelector('.minutes-value').textContent,
    timerHidden:card.querySelector('.minutes').hidden,
    effect:getComputedStyle(card.querySelector('.paper-ink')).filter
  })));
  const before = await snapshot();
  assert.deepEqual(before.map(card=>card.level),['1','0','2','3','1','0','2','3']);
  assert.deepEqual(before.map(card=>card.age),['2 dni','','5 dni','11 dni','1 dzień','','7 dni','8 dni']);
  assert.deepEqual(before.slice(0,4).map(card=>card.title),['Iść do lekarza','Ćwiczenia 15 minut','Popracować nad Okti','Zakupy dla dzieciaków']);
  assert.deepEqual(before.map(card=>card.timerHidden),[true,true,false,false,true,true,true,true]);
  assert.equal(before[2].timer,'25 min');
  assert.match(before[2].fullLabel,/25 min, 5 dni/);
  assert.equal(before[1].effect,'none');
  for (const i of [0,2,3]) assert.match(before[i].effect,/paper-ink-[123]/);
  assert.equal(await notes.locator('.task-mic,.note-glyph').count(),0);
  if (process.env.OKTI_PAPER_SCREENSHOT) {
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:process.env.OKTI_PAPER_SCREENSHOT});
  }
  await board.locator('#back').tap();
  await open();
  assert.deepEqual(await snapshot(),before,'Reopening retains the paper and rotation for each task');
  await notes.nth(1).locator('.note-open').tap();
  await board.locator('.timer-ring').press('Home');
  await board.locator('.timer-ring').press('PageUp');
  await board.locator('.detail-close').tap();
  assert.equal((await snapshot())[1].timer,'6 min');
  assert.equal(await page.evaluate(()=>oktiTaskBoard.list()[1].timerDuration),6);
  assert.deepEqual(errors,[]);
  console.log('Task papers: local dates across DST, four age levels, explicit timer, accessible labels and stable paper effects passed.');
} finally {
  await browser.close();
}
