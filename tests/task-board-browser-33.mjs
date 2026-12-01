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
  const sample = board.locator('#sample-ad');
  const photo = sample.locator('img');
  await photo.evaluate(img => img.decode());
  const imageBox = await photo.boundingBox();
  assert.equal(imageBox.width,125);
  assert.equal(imageBox.height,125);
  assert.equal(await page.evaluate(()=>oktiTaskBoard.list().length),0);
  if (!useWebKit) {
    const session = await context.newCDPSession(page);
    const x = imageBox.x + 62, y = imageBox.y + 62;
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-55,y}]});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await session.detach();
    assert.ok(Math.abs((await photo.boundingBox()).x - (imageBox.x-55)) < 2);
  }
  await sample.press('Shift+ArrowLeft');
  await board.getByRole('button',{name:'Przywróć przykład'}).tap();
  assert.equal((await photo.boundingBox()).x,imageBox.x);
  await board.locator('#done').tap();
  assert.equal(await sample.isVisible(),false);
  await board.locator('#todo').tap();
  assert.equal(await sample.isVisible(),true);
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
  assert.equal(await note.locator(':scope > .paper-tape').count(),1);
  assert.equal(await note.locator(':scope > .note-glyph svg').count(),1);
  assert.equal(await note.locator('.minutes').evaluate(el=>getComputedStyle(el).fontVariantNumeric),'tabular-nums');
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
  const center=board.locator('.timer-button');
  const face=board.locator('.timer-face');
  const hand=board.locator('.timer-hand');
  assert.equal(await ring.evaluate(el=>getComputedStyle(el).outlineStyle),'none','No circle around the rail after focusing it');
  assert.equal(await hand.evaluate(el=>getComputedStyle(el,'::after').outlineStyle),'solid','The keyboard focus indicator belongs to the handle');
  assert.equal(await face.locator('.timer-value, .timer-unit, .timer-action').count(),3);
  assert.equal(await face.locator('.timer-hand, .timer-glint').count(),0);
  const restingShadow=await face.evaluate(el=>getComputedStyle(el).boxShadow);
  assert.equal(await center.getAttribute('switch'),'');
  assert.equal(await center.isChecked(),false);
  await center.scrollIntoViewIfNeeded();
  const centerBounds=await center.boundingBox();
  await page.mouse.move(centerBounds.x+centerBounds.width/2,centerBounds.y+centerBounds.height/2);
  const fixedHand=await hand.boundingBox(), fixedRail=await ring.boundingBox();
  await page.mouse.down();
  await face.evaluate(el=>new Promise((resolve,reject)=>{
    const deadline=performance.now()+1200;
    function inspect() {
      const css=getComputedStyle(el);
      const scale=new DOMMatrix(css.transform).a;
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced ? css.filter.includes('0.95') : scale<.97 && scale>.90) return resolve();
      if (performance.now()>deadline) return reject(Error('Held face: '+[css.transform,css.filter,reduced,el.parentElement.className]));
      requestAnimationFrame(inspect);
    }
    inspect();
  }));
  assert.deepEqual(await hand.boundingBox(),fixedHand);
  assert.deepEqual(await ring.boundingBox(),fixedRail);
  assert.notEqual(await face.evaluate(el=>getComputedStyle(el).boxShadow),restingShadow);
  await page.mouse.up();
  assert.equal(await center.isChecked(),true);
  await board.locator('.detail-close').tap();
  await board.locator('#task-detail[open]').waitFor({state:'hidden'});

  const before = await note.boundingBox();
  const point={x:before.x+before.width/2,y:before.y+before.height/2};
  // Several input samples may arrive before the display draws its next frame.
  // Read the inputs' effect before and after that frame, including a reversal.
  await note.evaluate(el=>el.addEventListener('pointerdown', e=>{
    el.probePointer={pointerId:e.pointerId,pointerType:e.pointerType,x:e.clientX,y:e.clientY};
  },{once:true}));
  async function checkCarry(){
    assert.equal(await note.locator('.peel-face .title, .peel-face .minutes').count(),0,'The bending paper never duplicates text across strips');
    assert.equal(await note.locator(':scope > .title').isVisible(),true);
    const sample=await note.evaluate(async el=>{
      const w=el.ownerDocument.defaultView;
      const p=el.probePointer, start=el.getBoundingClientRect();
      let reads=0;
      const restore=[];
      for(const [proto,keys] of [[w.HTMLElement.prototype,['offsetWidth','offsetHeight']],
                                  [w.Element.prototype,['clientWidth','clientHeight']]]){
        for(const key of keys){
          const desc=Object.getOwnPropertyDescriptor(proto,key);
          Object.defineProperty(proto,key,{...desc,get(){reads++;return desc.get.call(this)}});
          restore.push(()=>Object.defineProperty(proto,key,desc));
        }
      }
      const changes=new w.MutationObserver(()=>{});
      changes.observe(el,{attributes:true,attributeFilter:['style']});
      const move=(dx,dy)=>el.dispatchEvent(new w.PointerEvent('pointermove',{
        bubbles:true,pointerId:p.pointerId,pointerType:p.pointerType,isPrimary:true,buttons:1,
        clientX:p.x+dx,clientY:p.y+dy
      }));
      try {
        for(let x=1;x<=32;x++)move(x,x/2);
        for(let x=31;x>=16;x--)move(x,x/2);
        const writes=changes.takeRecords().length;
        await new Promise(resolve=>w.requestAnimationFrame(resolve));
        const end=el.getBoundingClientRect();
        return {reads,writes,dx:end.left-start.left,dy:end.top-start.top};
      } finally { changes.disconnect();for(const reset of restore)reset(); }
    });
    console.log('48 input samples during drag:',JSON.stringify(sample));
    assert.equal(sample.reads,0,'Movement uses the board bounds measured at lift');
    assert.equal(sample.writes,0,'Input samples wait for one display update');
    assert.ok(Math.abs(sample.dx-16)<1 && Math.abs(sample.dy-8)<1,'Frame follows the latest finger position');
    const wave=await note.evaluate(async el=>{
      const w=el.ownerDocument.defaultView;
      const frame=()=>new Promise(resolve=>w.requestAnimationFrame(resolve));
      const pause=ms=>new Promise(resolve=>w.setTimeout(resolve,ms));
      await pause(1100); await frame(); await frame(); // Let the initial peel and the previous drag impulse finish.
      const face=el.querySelector('.peel-face'), shadow=el.querySelector('.peel-shadow');
      const width=el.offsetWidth, height=el.offsetHeight, pointer=el.probePointer;
      const leftToRight=Math.sin(parseFloat(el.style.getPropertyValue('--peel-direction')))>0;
      const corner=new w.DOMPoint(leftToRight?0:width,0), center=new w.DOMPoint(width/2,height/2);
      const bands=[...face.querySelectorAll('.paper-strip')];
      const project=(band,point)=>{
        const warped=point.matrixTransform(new w.DOMMatrix(band.style.transform));
        return warped.matrixTransform(new w.DOMMatrix(band.parentElement.style.transform || undefined));
      };
      const middle=bands[Math.floor(bands.length/2)];
      const rest=project(bands[0],corner), grip=project(middle,center);
      const cast=project(shadow.firstChild,corner);
      const offset=()=>project(bands[0],corner).x-rest.x;
      let gripDrift=0, right=[], left=[];
      async function sample(dx,series){
        el.dispatchEvent(new w.PointerEvent('pointermove',{bubbles:true,isPrimary:true,buttons:1,
          pointerId:pointer.pointerId,pointerType:pointer.pointerType,clientX:pointer.x+dx,clientY:pointer.y+8}));
        await frame();
        series.push(offset());
        const here=project(middle,center);
        gripDrift=Math.max(gripDrift,Math.hypot(here.x-grip.x,here.y-grip.y));
      }
      for(const x of [24,32,40,48,56,64,64,64,64])await sample(x,right);
      for(const x of [54,44,34,24,14,4,0,0,0,0,0])await sample(x,left);
      await pause(1100); await frame(); await frame();
      return {lag:Math.min(...right),rebound:Math.max(...left),gripDrift,restError:Math.abs(offset()),
        shadowGap:cast.y-rest.y,opacity:Number(getComputedStyle(shadow).opacity)};
    });
    console.log('Paper flex (CSS pixels):',JSON.stringify(wave));
    assert.ok(wave.lag<-.35 && wave.lag>-14 && wave.rebound>.35 && wave.rebound<14,'Free edge follows both directions of travel');
    assert.ok(wave.gripDrift<.1 && wave.restError<.1,'The held point stays fixed and the wave settles');
    assert.ok(wave.opacity>.15 && wave.shadowGap>3,'The elevated sheet casts a separate shadow');
  }
  if (useWebKit) {
    await page.mouse.move(point.x,point.y);
    await page.mouse.down();
    await board.locator('.note.peeling .peel-face .paper-strip').first().waitFor({state:'attached'});
    assert.equal(await board.locator('.note.peeling .pushpin').count(),0);
    await checkCarry();
    await page.mouse.move(point.x+48,point.y+60,{steps:5});
    await page.mouse.up();
  } else {
    const touch=await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await board.locator('.note.peeling .peel-face .paper-strip').first().waitFor({state:'attached'});
    assert.equal(await board.locator('.note.peeling .pushpin').count(),0);
    await checkCarry();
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
  const finish = board.locator('#task-finished');
  const dial = board.locator('.timer-dial');
  assert.equal(await dial.getAttribute('data-mode'),'paused');
  const glint=board.locator('.timer-glint');
  const angle=()=>glint.evaluate(el=>getComputedStyle(el).transform);
  const position=await angle();
  await page.waitForTimeout(210);
  assert.equal(await angle(),position,'The light stays exactly where it paused');
  assert.equal(await glint.evaluate(el=>getComputedStyle(el).opacity),'1');
  const phase=()=>glint.evaluate(el=>parseFloat(el.style.transform.slice(7)));
  const pausedAngle=await phase();
  await board.locator('.timer-button').tap();
  assert.equal(await dial.getAttribute('data-mode'),'running');
  const advance=(pausedAngle-(await phase())+360)%360;
  assert.ok(advance<30,'Orbit continues from its paused phase');
  await glint.evaluate((el,previous)=>new Promise((resolve,reject)=>{
    const start=performance.now();
    function sample() {
      if (getComputedStyle(el).transform!==previous) return resolve();
      if (performance.now()-start>1200) return reject(Error('Orbit remained still after resume'));
      requestAnimationFrame(sample);
    }
    sample();
  }),position);
  // A quarter-turn still takes 1.5 s. Sample the painted phase and clock in the same frame.
  const motion = await glint.evaluate(el => new Promise(resolve => {
    requestAnimationFrame(() => {
      const t0 = Date.now(), a0 = parseFloat(el.style.transform.slice(7));
      function sample() {
        const elapsed = Date.now() - t0;
        if (elapsed < 350) return requestAnimationFrame(sample);
        const angle = parseFloat(el.style.transform.slice(7));
        resolve({elapsed, counterclockwise:(a0-angle+360)%360});
      }
      requestAnimationFrame(sample);
    });
  }));
  assert.ok(Math.abs(motion.counterclockwise-motion.elapsed*360/6000) < 3,
    'The glint moves counterclockwise at its original six-second cadence');
  async function slideFinish(fraction) {
    const knob=await board.locator('.finish-handle').boundingBox(), track=await finish.boundingBox();
    const x=track.x+4+knob.width/2, y=track.y+track.height/2;
    const dest=x+(track.width-knob.width-8)*fraction;
    if (useWebKit) {
      await page.mouse.move(x,y); await page.mouse.down();
      await page.mouse.move(dest,y,{steps:7}); await page.mouse.up();
    } else {
      const session=await context.newCDPSession(page);
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:dest,y}]});
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await session.detach();
    }
  }
  if (!useWebKit) await finish.evaluate(() => {
    window.completionPulses=[];
    Object.defineProperty(navigator,'vibrate',{configurable:true,value:ms=>{window.completionPulses.push(ms);return true;}});
  });
  await finish.tap();
  assert.equal(await finish.getAttribute('aria-pressed'),'false','tapping the track cannot complete by accident');
  await slideFinish(.4);
  assert.equal(await page.locator('.task-confetti').count(),0);
  assert.equal(await finish.getAttribute('aria-pressed'),'false');
  if (!useWebKit) assert.deepEqual(await finish.evaluate(()=>window.completionPulses),[]);
  await slideFinish(1);
  if (!useWebKit) assert.deepEqual(await finish.evaluate(()=>window.completionPulses),[30]);
  assert.equal(await finish.getAttribute('aria-pressed'),'true');
  assert.equal(await dial.getAttribute('data-mode'),'finished');
  assert.equal(await board.locator('.timer-button').isDisabled(),true);
  assert.equal(await page.evaluate(()=>oktiTaskBoard.list()[0].clock.deadline),null);
  const confetti=page.locator('canvas.task-confetti');
  const screen=await page.evaluate(()=>({w:innerWidth,h:innerHeight}));
  const overlay=await confetti.boundingBox();
  assert.ok(overlay && overlay.y===0 && overlay.x===0 && overlay.width>=screen.w-1 && overlay.height>=screen.h-1,
    'The celebration covers the app, including the toolbar outside the board frame.');
  assert.equal(await confetti.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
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
  await board.locator('#task-finished').tap();
  assert.equal(await board.locator('#task-finished').getAttribute('aria-pressed'),'false');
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
  assert.equal(await returned.locator('#task-finished').getAttribute('aria-pressed'),'false');
  assert.equal(await next.evaluate(()=>localStorage.getItem('moj-planer-data-v1')),stateBeforeClose);
  // On a long board the grab point stays under the pointer while the page scrolls.
  await next.locator('#phoneCalendar').tap();
  await next.evaluate(()=>{
    for(let i=0;i<14;i++) oktiTaskBoard.add('Zadanie '+i,'');
    window.positionWrites=0;
    const save=oktiTaskBoard.savePaper;
    oktiTaskBoard.savePaper=(id,field,value)=>{
      if(field==='position')window.positionWrites++;
      return save(id,field,value);
    };
  });
  await next.locator('#phoneTasks').tap();
  const first=returned.locator('.note').first();
  await first.waitFor();
  const originBox=await first.boundingBox();
  const anchor={x:originBox.x+originBox.width/2,y:originBox.y+originBox.height/2};
  await first.evaluate(el=>el.addEventListener('pointerdown', e=>{
    el.probePointer={pointerId:e.pointerId,x:e.clientX,y:e.clientY};
  }));
  async function pickUp(){
    await next.mouse.move(anchor.x,anchor.y);
    await next.mouse.down();
    await returned.locator('.note.lift').waitFor();
  }
  await pickUp();
  const viewport=await next.locator('#taskBoardDialog iframe').boundingBox();
  const edge=viewport.y+viewport.height-6;
  await next.mouse.move(anchor.x+10,edge);
  const frame=next.frames().find(f=>f.url().includes('/task-board/'));
  await frame.waitForFunction(()=>window.scrollY>35,{},{timeout:5000});
  const atEdge=await first.boundingBox();
  assert.ok(Math.abs((atEdge.y+atEdge.height/2)-edge)<3,'Edge scroll preserves the grab point');
  assert.equal(await next.evaluate(()=>window.positionWrites),0);
  await first.evaluate(el=>el.dispatchEvent(new PointerEvent('pointercancel',{
    bubbles:true,pointerId:el.probePointer.pointerId
  })));
  await next.mouse.up();
  await frame.evaluate(()=>window.scrollTo(0,0));
  await returned.locator('.note.peeling').waitFor({state:'detached'});
  assert.equal(await next.evaluate(()=>window.positionWrites),0);
  const rolledBack=await first.boundingBox();
  assert.ok(Math.abs(rolledBack.x-originBox.x)<1 && Math.abs(rolledBack.y-originBox.y)<1);
  // Release after reversal in the same event-loop turn, before the next animation frame.
  await pickUp();
  await first.evaluate(el=>{
    const {pointerId,x,y}=el.probePointer;
    for(const [type,dx,dy] of [['pointermove',70,50],['pointerup',28,32]]){
      el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId,isPrimary:true,
        pointerType:'mouse',clientX:x+dx,clientY:y+dy}));
    }
  });
  await next.mouse.up();
  await returned.locator('.note.peeling').waitFor({state:'detached'});
  assert.equal(await next.evaluate(()=>window.positionWrites),1);
  const dropped=await first.boundingBox();
  assert.ok(Math.abs(dropped.x-originBox.x-28)<1 && Math.abs(dropped.y-originBox.y-32)<1);
  await next.emulateMedia({reducedMotion:'reduce'});
  await next.mouse.move(dropped.x+dropped.width/2,dropped.y+dropped.height/2);
  await next.mouse.down();
  await returned.locator('.note.lift').waitFor();
  assert.equal(await returned.locator('.peel-face, .peel-shadow').count(),0);
  assert.ok(await first.evaluate(el=>Number(getComputedStyle(el,'::before').opacity)>.3));
  await next.mouse.up();
  // Move two existing tasks into a stack, then lift the lower task through the keyboard path.
  const second=returned.locator('.note').nth(1);
  const stackKeys=await Promise.all([first,second].map(el=>el.getAttribute('data-id')));
  await next.evaluate(keys=>{
    keys.forEach((key,i)=>oktiTaskBoard.savePaper(key,'position',{x:.3,row:.45,z:10+i}));
  },stackKeys);
  await next.locator('#phoneCalendar').tap();
  await next.locator('#phoneTasks').tap();
  assert.equal(await second.getAttribute('data-stacked'),'');
  await first.locator('.note-open').press('ArrowRight');
  assert.equal(await first.getAttribute('data-stacked'),'');
  assert.ok(await first.evaluate(el=>Number(el.style.zIndex))>await second.evaluate(el=>Number(el.style.zIndex)));
  await next.reload();
  await permissions.dismissInitialPermissions(next);
  await next.locator('#phoneTasks').tap();
  assert.equal(await first.getAttribute('data-stacked'),'');
  assert.ok(await first.evaluate(el=>Number(el.style.zIndex))>await second.evaluate(el=>Number(el.style.zIndex)));
  // The two native buttons share a sheet without nesting one inside the other.
  // Provide a local audio track to exercise the recorder without using a device.
  await next.evaluate(() => {
    // Linux WebKit may have audio input without the MediaRecorder interface.
    if (!window.MediaRecorder) window.MediaRecorder = class {
      static isTypeSupported() { return true; }
      start() { this.state='recording'; queueMicrotask(() => this.onstart()); }
      stop() { this.state='inactive'; queueMicrotask(() => this.onstop()); }
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      const destination = audio.createMediaStreamDestination();
      const source = audio.createOscillator();
      source.connect(destination);
      source.start();
      await audio.resume();
      window.testAudio = audio;
      return destination.stream;
    };
  });
  const mic = first.locator('.task-mic');
  const key = await first.getAttribute('data-id');
  for (const expanded of [false,true]) {
    if (expanded) await first.locator('.note-open').tap();
    const shortcut = expanded ? returned.locator('.detail-heading .task-mic') : mic;
    await shortcut.tap();
    try {
      await next.waitForFunction(() => plannerRecordings.idea?.mode === 'recording',null,{timeout:5000});
    } catch (error) {
      console.error(await next.evaluate(() => ({
        title:document.querySelector('#entryTitle').textContent, mode:plannerRecordings.idea?.mode,
        hint:document.querySelector('#ideaVoiceHint').textContent, toast:document.querySelector('#toast').textContent,
        recorder:typeof MediaRecorder, audio:window.testAudio?.state
      })));
      throw error;
    }
    assert.equal(await next.evaluate(() => JSON.stringify(plannerRecordings.idea.session.id)),key);
    await next.locator('#closeIdea').tap();
    await next.evaluate(() => window.testAudio.close());
    if (expanded) {
      await returned.locator('#task-detail[open]').waitFor();
      await returned.locator('.detail-close').tap();
    } else {
      await mic.waitFor();
      assert.equal(await mic.evaluate(el => el === document.activeElement),true);
      assert.equal(await returned.locator('#task-detail[open]').count(),0);
    }
  }
  await next.locator('#phoneCalendar').tap();
  await next.emulateMedia({reducedMotion:'no-preference'});
  const bubble = next.locator('.octi-dock[data-channel="main"] .water-float');
  const voice = next.locator('#voice');
  const b = await voice.boundingBox();
  await next.mouse.move(b.x+b.width/2,b.y+b.height/2);
  await next.mouse.down();
  await next.waitForFunction(() => {
    const artwork = document.querySelector('.octi-dock[data-channel="main"] .water-float');
    return artwork.dataset.contact === 'down' && parseFloat(getComputedStyle(artwork).scale) < .9;
  });
  // Cancel off the control so this visual test does not send an audio command.
  await next.mouse.move(2,2);
  await next.mouse.up();
  assert.equal(await bubble.getAttribute('data-contact'),null);
  console.log('Task board: notes excluded, adhesive cards, peel/re-stick, tap/long press, position, exact pause/resume, close/reopen, expiry, full entry and manual completion passed.');
} finally {
  await browser.close();
}
