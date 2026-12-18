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
  // Check a short timer through the app's real save path, including a board reopen.
  await board.getByRole('button',{name:'Do zrobienia',exact:true}).tap();
  await cards.first().locator('.note-open').click();
  const ring = board.locator('.timer-ring');
  const start = board.locator('.timer-button');
  await ring.waitFor();
  await page.waitForTimeout(500);
  const bounds = await ring.boundingBox();
  const pointAt = tick => page.mouse.move(
    bounds.x + bounds.width * (.5 + .4 * Math.sin(tick * Math.PI / 30)),
    bounds.y + bounds.height * (.5 - .4 * Math.cos(tick * Math.PI / 30)));
  await pointAt(0);
  await page.mouse.down();
  for (let tick=5; tick<=30; tick+=5) await pointAt(tick);
  await page.mouse.up();
  assert.equal(await ring.getAttribute('aria-valuenow'),'30');
  await start.click();
  // Check all four palettes while the ring is half full.
  const timerPaper = board.locator('.detail-paper');
  const originalTone = await timerPaper.getAttribute('data-tone');
  const comet = board.locator('.timer-glint');
  const sceneLight = () => timerPaper.evaluate(el=>getComputedStyle(el).getPropertyValue('--timer-scene-light').trim());
  const faceFilter = () => board.locator('.timer-face').evaluate(el=>getComputedStyle(el).filter);
  await page.waitForTimeout(450);
  const midLight = Number(await sceneLight());
  assert.ok(midLight > .85 && midLight < 1, 'Gradual dimming: ' + midLight);
  await page.waitForTimeout(1350);
  assert.equal(Number(await sceneLight()), .85);
  assert.equal(await faceFilter(), 'brightness(0.85)');
  const image = await comet.evaluate(async el=>{
    const css = getComputedStyle(el);
    const img = new Image();
    img.src = css.backgroundImage.slice(5,-2);
    await img.decode();
    return {path:img.src,width:img.naturalWidth,filter:css.filter};
  });
  assert.match(image.path,/timer-comet-33-526\.png$/);
  assert.equal(image.width,720);
  assert.equal(image.filter,'none');

  for (const [tone, rgb] of Object.entries({
    blue:'140, 175, 210', plum:'203, 142, 159', honey:'215, 173, 96', sage:'81, 155, 116'
  })) {
    const fill = await timerPaper.evaluate((el, tone) => {
      el.dataset.tone = tone;
      const surface = getComputedStyle(el,'::before');
      if (surface.backgroundColor !== 'rgb(255, 252, 244)' || surface.backgroundImage !== 'none') {
        throw new Error(tone + ': opened paper must match the cream timer face');
      }
      return getComputedStyle(el.querySelector('.timer-mechanism'), '::before').backgroundImage;
    }, tone);
    assert.ok(fill.includes('rgb(' + rgb + ')'), tone + ' timer: ' + fill);
  }
  await timerPaper.evaluate((el, tone) => { el.dataset.tone = tone; }, originalTone);
  const epoch = Date.parse('2026-03-30T12:00:00+02:00');
  await page.clock.setFixedTime(new Date(epoch + 1250));
  await start.click();
  const savedClock = () => page.evaluate(()=>oktiTaskBoard.list()[0].clock);
  assert.equal((await savedClock()).left,28750);
  await page.waitForTimeout(250);
  const phase = await comet.evaluate(el=>el.style.transform);
  assert.equal(phase,'rotate(-75deg)');
  const progress = () => comet.evaluate(el=>({phase:el.style.transform,tail:Number(el.dataset.tail),growth:Number(el.dataset.growth)}));
  const catching = await progress();
  assert.ok(catching.tail > 0 && catching.tail < 1);
  assert.ok(catching.growth > 0 && catching.growth < 1);
  await page.waitForTimeout(850);
  assert.deepEqual(await progress(), {phase,tail:0,growth:1});
  const pauseFrame = () => comet.locator('canvas').evaluate(canvas=>canvas.toDataURL());
  const firstFrame = await pauseFrame();
  await page.waitForTimeout(180);
  assert.notEqual(await pauseFrame(), firstFrame, 'Paused light shimmers without rotating');
  assert.equal(await comet.evaluate(el=>el.style.transform),phase);
  assert.equal(Number(await sceneLight()),.85);
  assert.equal(await comet.evaluate(el=>getComputedStyle(el).opacity),'1');
  await start.click();
  await page.clock.setFixedTime(new Date(epoch + 1550));
  await page.waitForTimeout(320);
  const restarting = await progress();
  assert.ok(restarting.tail > 0 && restarting.tail < 1);
  assert.notEqual(restarting.phase, phase);
  // A second pause before full acceleration must not jump to the full tail.
  await start.click();
  await page.waitForTimeout(40);
  assert.ok((await progress()).tail < restarting.tail + .025);
  await page.clock.setFixedTime(new Date(epoch + 1250));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForTimeout(900);
  assert.equal(await sceneLight(),'1');
  assert.equal(await faceFilter(),'brightness(1)');
  assert.equal(await comet.evaluate(el=>getComputedStyle(el).visibility),'hidden');
  await page.emulateMedia({reducedMotion:'no-preference'});

  await page.evaluate(()=>oktiTaskBoard.close());
  await page.locator('#phoneTasks').tap();
  await cards.first().locator('.note-open').click();
  await ring.waitFor();
  assert.equal(await ring.getAttribute('aria-valuenow'),'29');
  await ring.press('Home');
  for (let i=1;i<60;i++) await ring.press('ArrowRight');
  assert.equal(await ring.getAttribute('aria-valuenow'),'60');
  for (let i=1;i<20;i++) await ring.press('ArrowRight');
  assert.equal((await savedClock()).minutes,20);
  await start.click();
  await page.clock.setFixedTime(new Date(epoch + 2250));
  await start.click();
  assert.equal(await board.locator('.minutes-part').textContent(),'19');
  assert.equal(await board.locator('.seconds').textContent(),'59');
  for (let i=0;i<8;i++) await ring.press('PageUp');
  assert.equal(await board.locator('.timer-value').getAttribute('data-format'),'hours');
  assert.equal(await board.locator('.hours').textContent(),'1');
  assert.equal(await board.locator('.minutes-part').textContent(),'00');
  assert.equal(await board.locator('.seconds').textContent(),'00');
  await ring.press('Home');
  await start.click();
  await page.clock.setFixedTime(new Date(epoch + 4250));
  await page.waitForTimeout(3000);
  assert.equal(await board.locator('.timer-dial').getAttribute('data-mode'),'done');
  assert.equal(await sceneLight(),'1');
  assert.equal(await faceFilter(),'brightness(1)');
  assert.equal(await comet.evaluate(el=>getComputedStyle(el).opacity),'0');
  assert.deepEqual(errors,[]);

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
  async function checkInkFollowsPaper(note, grip, markCount) {
    assert.equal(await note.locator('.worn-ink [data-paper-mark]:not([hidden])').count(),markCount);
    const box=await note.boundingBox();
    const x=box.x+box.width*grip, y=box.y+box.height*.52;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await note.locator('.paper-strip').first().waitFor({state:'attached'});
    const inkError=()=>note.evaluate(el=>{
      const strips=[...el.querySelectorAll('.paper-strip')];
      const dx=Math.sin(parseFloat(el.style.getPropertyValue('--peel-direction')));
      const dy=Math.sqrt(1-dx*dx);
      const origin=Math.min(0,dx*el.offsetWidth);
      const length=Math.abs(dx)*el.offsetWidth+dy*el.offsetHeight;
      return Math.max(...[...el.querySelectorAll('.worn-ink [data-paper-mark]:not([hidden])')].map(mark=>{
        let left=0, top=0;
        for(let child=mark;child!==el;child=child.offsetParent){
          left+=child.offsetLeft;
          top+=child.offsetTop;
        }
        const midX=mark.offsetWidth/2, midY=mark.offsetHeight/2;
        const band=Math.max(0,Math.min(strips.length-1,Math.floor(strips.length*
          ((left+midX)*dx+(top+midY)*dy-origin)/length)));
        const strip=new DOMMatrix(strips[band].style.transform);
        const panel=new DOMMatrix(strips[band].parentElement.style.transform.replace('translateZ(0) ',''));
        const ink=new DOMMatrix(mark.style.transform);
        return Math.max(...[new DOMPoint(0,0), new DOMPoint(midX,midY)].map(point=>{
          const onPaper=new DOMPoint(point.x+left,point.y+top).matrixTransform(strip).matrixTransform(panel);
          const onInk=point.matrixTransform(ink);
          return Math.hypot(onPaper.x-onInk.x-left,onPaper.y-onInk.y-top);
        }));
      }));
    });
    try {
      await page.waitForTimeout(260);
      assert.ok(await inkError()<.02,'Ink follows the paper during lift');
      await page.mouse.move(x+18,y+12,{steps:5});
      await page.waitForTimeout(480);
      assert.ok(await inkError()<.02,'Ink follows the paper during carry');
      await page.mouse.up();
      await page.waitForTimeout(130);
      assert.ok(await inkError()<.02,'Ink follows the paper during re-stick');
      await note.locator('.paper-strip').first().waitFor({state:'detached'});
      assert.equal(await note.locator('[data-paper-mark][style*="transform:"]').count(),0);
    } finally { await page.mouse.up(); }
  }
  await checkInkFollowsPaper(fresh.first(),.3,1);
  await page.goto(origin+prefix+'podglad-karteczki.html');
  await sample.getByRole('heading',{name:'Cztery kartki'}).waitFor();
  await checkInkFollowsPaper(sample.locator('.note[data-age-level="4"]'),.7,3);
  assert.deepEqual(errors,[]);
  console.log('Four paper ages: cutoffs, assets, timer, accessible labels, drag and public demo verified.');
} finally {
  await browser.close();
}
