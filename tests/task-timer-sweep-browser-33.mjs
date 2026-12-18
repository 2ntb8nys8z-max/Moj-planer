import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const origin='https://2ntb8nys8z-max.github.io',prefix='/Moj-planer/';
const browser=await chromium.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
try {
 const page=await browser.newPage({...devices['iPhone 13'],serviceWorkers:'block',reducedMotion:'no-preference'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(['blob:','data:'].includes(u.protocol))return r.continue();
  if(u.origin!==origin||!u.pathname.startsWith(prefix)||r.request().method()!=='GET')return r.abort();
  return r.fulfill({path:path.resolve(u.pathname.slice(prefix.length)||'index.html')});
 });
 await page.goto(origin+prefix);await permissions.dismissInitialPermissions(page);
 await page.evaluate(()=>{
  const id=oktiTaskBoard.add('Test płynności pierścienia','');
  oktiTaskBoard.savePaper(id,'clock',{minutes:6,deadline:null,left:null,configured:true});
 });
 await page.locator('#phoneTasks').tap();
 const board=page.frameLocator('#taskBoardDialog iframe'),ring=board.locator('.timer-ring'),dial=board.locator('.timer-dial');
 await board.locator('.note-open').first().tap();await ring.waitFor();
 assert.equal(await board.locator('.detail-heading .task-mic, .note .task-mic').count(),0,'no microphone control on paper or detail');
 assert.equal(await board.locator('.detail-close').isVisible(),true);
 assert.equal(await board.locator('#entry').isVisible(),true);
 const visual=()=>dial.evaluate(el=>parseFloat(el.style.getPropertyValue('--visual-sweep')));
 const value=()=>ring.getAttribute('aria-valuenow');
 const target=()=>dial.evaluate(el=>parseFloat(el.style.getPropertyValue('--sweep')));
 const saved=()=>page.evaluate(()=>oktiTaskBoard.list()[0].clock);
 const settle=async expected=>{await dial.evaluate((el,v)=>new Promise((resolve,reject)=>{
  const deadline=performance.now()+1500;
  const step=()=>{if(Math.abs(parseFloat(el.style.getPropertyValue('--visual-sweep'))-v)<.001&&!el.style.getPropertyValue('--sweep-reveal'))return resolve();
   if(performance.now()>deadline)return reject(Error('sweep did not settle'));
   requestAnimationFrame(step);
  };step();
 }),expected);};
 assert.equal(await value(),'360');assert.equal(await visual(),36);
 await ring.press('PageDown');assert.equal(await value(),'60');await settle(6);
 // Sample actual animation frames rather than asserting only the final value.
 const crossing=async(key,from,to,seconds)=>{
  await settle(from);
  const revealed=await ring.evaluate((el,key)=>new Promise(resolve=>{
   const dial=el.parentElement,hand=dial.querySelector('.timer-hand'),old=dial.querySelector('.timer-hand-outgoing');
   const read=()=>({angle:parseFloat(dial.style.getPropertyValue('--visual-sweep')),
    from:parseFloat(dial.style.getPropertyValue('--reveal-from')),
    incoming:Number(getComputedStyle(hand).opacity),outgoing:Number(getComputedStyle(old).opacity),
    gradient:getComputedStyle(hand.parentElement,'::before').backgroundImage});
   el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
   const frames=[read()],begin=performance.now();
   const next=now=>{frames.push(read());if(now-begin<260)requestAnimationFrame(next);else resolve(frames);};
   requestAnimationFrame(next);
  }),key);
  assert.equal(await value(),String(seconds));assert.equal(await target(),to);
  assert.ok(revealed.every(f=>f.angle===to),'sector appears at destination, never sweeps around');
  assert.equal(revealed[0].from,from);
  assert.equal(revealed[0].incoming,0);assert.equal(revealed[0].outgoing,1);
  assert.ok(revealed.filter(f=>f.incoming>.05&&f.incoming<.95).length>=3,'several cross-faded frames');
  assert.ok(revealed.every(f=>Math.abs(f.incoming+f.outgoing-1)<.01&&f.gradient.includes('conic-gradient')),'both layers fade and rail retains gradient');
  assert.equal(revealed.at(-1).incoming,1);assert.equal(revealed.at(-1).outgoing,0);
  assert.ok(revealed.slice(0,-1).every((f,i)=>f.incoming<=revealed[i+1].incoming),'fade is monotonic');
  console.log(key,from,'→',to,revealed.length,'cross-faded frames, no full lap');
 };
 await crossing('ArrowLeft',6,354,59);
 assert.equal((await saved()).seconds,59);
 await crossing('ArrowRight',354,6,60);
 assert.equal((await saved()).minutes,1);assert.equal((await saved()).seconds,undefined);
 // Check full minute laps in both directions, including subsequent hours.
 for(let i=0;i<11;i++)await ring.press('PageUp');
 for(let i=0;i<4;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'3600');await settle(360);
 await crossing('ArrowRight',360,6,3660);
 await crossing('ArrowLeft',6,360,3600);
 for(let i=0;i<12;i++)await ring.press('PageUp');
 assert.equal(await value(),'7200');await settle(360);
 await crossing('ArrowRight',360,6,7260);
 await crossing('ArrowLeft',6,360,7200);
 // A full-scale jump must not spin the dial either.
 await crossing('Home',360,6,1);
 await crossing('End',6,360,86400);
 // Measure the actual rendered readout for both one- and two-digit hours.
 const readout=board.locator('.timer-value');
 const checkHours=async(expected)=>{
  await readout.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
  const measured=await readout.evaluate(el=>{
   const parts=[...el.querySelectorAll('.time-part')];
   return {format:el.dataset.format,text:parts.map(p=>p.textContent).join(''),
    font:parseFloat(getComputedStyle(el).fontSize),
    width:el.getBoundingClientRect().width,
    boxes:parts.map(p=>{const r=p.getBoundingClientRect();return {left:r.left,right:r.right};})};
  });
  assert.equal(measured.format,'hours');assert.equal(measured.text,expected);
  const gaps=measured.boxes.slice(1).map((r,i)=>(r.left-measured.boxes[i].right)/measured.font);
  console.log('Compact hours readout',expected,'gaps in em',gaps.map(g=>g.toFixed(2)).join(', '));
  assert.ok(gaps.every(g=>g>=-.015&&g<.28),'tight spaces between digits and colons without overlap');
  const span=measured.boxes.at(-1).right-measured.boxes[0].left;
  assert.ok(span<measured.width*.86,'readout fits comfortably on timer face');
 };
 await checkHours('24:00:00');
 await ring.press('Home');
 for(let i=0;i<23;i++)await ring.press('PageUp');
 for(let i=0;i<3;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'3600');await checkHours('1:00:00');
 // At the minute/hour boundary the new hour and colon must reveal together
 // in their final position, without jumping into the still-moving minutes.
 const readoutFrames=async(keys)=>{
  await readout.evaluate(el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
  return ring.evaluate((el,keys)=>new Promise(resolve=>{
   const display=el.parentElement.querySelector('.timer-value');
   const parts=[...display.querySelectorAll('.time-part')];
   const start=performance.now(),frames=[];
   let next=0;
   const press=key=>el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
   function sample(now){
    const t=now-start;
    while(next<keys.length&&t>=keys[next][0])press(keys[next++][1]);
    const d=display.getBoundingClientRect();
    const boxes=parts.map(p=>{const b=p.getBoundingClientRect();return {
     left:(b.left-d.left)/d.width,right:(b.right-d.left)/d.width,
     width:b.width/d.width,opacity:Number(getComputedStyle(p).opacity)
    };});
    frames.push({t,boxes});
    if(t<keys.at(-1)[0]+900)requestAnimationFrame(sample);else resolve(frames);
   }
   requestAnimationFrame(sample);
  }),keys);
 };
 const checkHourFrames=frames=>{
  const visible=frames.filter(f=>f.boxes[0].opacity>.05);
  assert.ok(visible.length>4,'hour has multiple visible animation frames');
  for(const {boxes:[hour,colon,minutes]} of visible){
   assert.ok(Math.abs(hour.right-.325)<.003,'hour right edge remains anchored');
   assert.ok(Math.abs((colon.left+colon.right)/2-.37)<.003,'hour colon remains anchored');
   assert.ok(Math.abs(hour.opacity-colon.opacity)<.02,'hour and colon fade together');
   assert.ok(hour.right<=colon.left+.002&&colon.right<=minutes.left+.003,'visible hour group never overlaps minutes');
  }
  assert.ok(frames.some(f=>f.boxes[0].opacity>.05&&f.boxes[0].opacity<.95),'hour fades, rather than popping in');
 };
 const backwards=await readoutFrames([[35,'ArrowLeft']]);
 assert.equal(await value(),'3540');checkHourFrames(backwards);
 assert.equal(backwards.at(-1).boxes[0].opacity,0);
 const forwards=await readoutFrames([[35,'ArrowRight']]);
 assert.equal(await value(),'3600');checkHourFrames(forwards);
 assert.equal(forwards.at(-1).boxes[0].opacity,1);
 // Reverse again while positions and opacity are in flight.
 const interrupted=await readoutFrames([[35,'ArrowLeft'],[125,'ArrowRight'],[510,'ArrowLeft'],[605,'ArrowRight']]);
 assert.equal(await value(),'3600');checkHourFrames(interrupted);
 assert.equal(interrupted.at(-1).boxes[0].opacity,1);
 console.log('Hour digits: stable anchor, synchronized fade, no overlaps, fast reversal passed.');


 // A scale change must use the same reveal even when the angular gap is small.
 await ring.press('Home');for(let i=0;i<12;i++)await ring.press('PageUp');
 assert.equal(await value(),'120');await settle(12);
 await crossing('Home',12,6,1);
 // Continuous sub-second pointer movement must shift the ring even while
 // the saved duration and integer display remain unchanged.
 await ring.press('Home');
 for(let i=0;i<5;i++)await ring.press('PageUp');
 for(let i=0;i<4;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'30');await settle(180);
 const box=await ring.boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2,r=box.width*.42;
 const point=degrees=>({x:cx+Math.sin(degrees*Math.PI/180)*r,y:cy-Math.cos(degrees*Math.PI/180)*r});
 // Fast touch jumps within a single scale should travel the visible arc,
 // even when the angular difference is greater than 180 degrees.
 const tapSweep=async(from,to,seconds)=>{
  await settle(from);
  await ring.evaluate(el=>{
   const dial=el.parentElement,hand=dial.querySelector('.timer-hand');
   el._fastTapFrames=new Promise(resolve=>{
    el.addEventListener('pointerdown',()=>{
     const start=performance.now(),frames=[];
     const read=()=>frames.push({angle:parseFloat(dial.style.getPropertyValue('--visual-sweep')),
      fade:hand.style.opacity||getComputedStyle(hand).opacity,elapsed:performance.now()-start});
     read();
     const sample=now=>{read();if(now-start<250)requestAnimationFrame(sample);else resolve(frames);};
     requestAnimationFrame(sample);
    },{once:true,capture:true});
   });
  });
  const dest=point(to);
  await page.touchscreen.tap(dest.x,dest.y);
  const frames=await ring.evaluate(el=>el._fastTapFrames);
  assert.equal(await value(),String(seconds));assert.equal(await target(),to);
  assert.equal(frames[0].angle,from);
  assert.ok(frames.every(f=>Number(f.fade)===1),'same-scale motion stays visible, no crossfade');
  const lo=Math.min(from,to),hi=Math.max(from,to);
  assert.ok(frames.filter(f=>f.angle>lo+10&&f.angle<hi-10).length>=4,'several intermediate positions are rendered');
  assert.ok(frames.every((f,i)=>!i||(to>from?f.angle>=frames[i-1].angle:f.angle<=frames[i-1].angle)),'motion follows direction, no reverse spin');
  assert.equal(frames.at(-1).angle,to);
  const arrival=frames.find(f=>f.angle===to);
  assert.ok(arrival.elapsed>=90&&arrival.elapsed<=220,'fast but visible travel');
  console.log('Fast touch',from,'→',to,'in',Math.round(arrival.elapsed),'ms, no fade');
 };
 await ring.press('Home');for(let i=0;i<4;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'5');await tapSweep(30,228,38);assert.equal((await saved()).seconds,38);
 await tapSweep(228,30,5);assert.equal((await saved()).seconds,5);
 // Also in minute scale, not a special case for seconds.
 for(let i=0;i<11;i++)await ring.press('PageUp');for(let i=0;i<4;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'300');await tapSweep(30,228,2280);assert.equal((await saved()).minutes,38);
 await tapSweep(228,30,300);assert.equal((await saved()).minutes,5);
 await ring.press('Home');for(let i=0;i<5;i++)await ring.press('PageUp');
 for(let i=0;i<4;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'30');await settle(180);
 const start=point(180),end=point(182);
 await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:5});
 await page.waitForTimeout(140);assert.equal(await value(),'30');assert.ok(await visual()>180.5&&await visual()<183.1,'fractional travel visible even before another second is selected');
 await page.mouse.up();await settle(180);assert.equal((await saved()).seconds,30);
 // The reported physical gesture: turn counter-clockwise from six minutes
 // across the one-minute boundary, then keep reducing seconds.
 await ring.press('Home');for(let i=0;i<13;i++)await ring.press('PageUp');
 assert.equal(await value(),'420');
 await ring.press('ArrowLeft');assert.equal(await value(),'360');await settle(36);
 const p6=point(36),p59=point(0),p56=point(342);
 await page.mouse.move(p6.x,p6.y);await page.mouse.down();
 await page.mouse.move(p59.x,p59.y,{steps:10});
 assert.equal(await value(),'59');
 assert.ok(await visual()>330,'sector appears at the seconds end, not at the minute start');
 await page.mouse.move(p56.x,p56.y,{steps:5});await page.waitForTimeout(100);
 assert.equal(await value(),'56');assert.ok(await visual()<350&&await visual()>330,'sector follows the decreasing gesture');
 await page.mouse.up();await settle(336);assert.equal((await saved()).seconds,56);
 const start56=point(336),forward=point(6);
 await page.mouse.move(start56.x,start56.y);await page.mouse.down();
 await page.mouse.move(forward.x,forward.y,{steps:10});
 assert.ok(Number(await value())>=60,'forward pointer crosses into minutes');
 assert.ok(await visual()<35,'forward sector appears near right side instead of tracing the full circle');
 await page.mouse.up();
 // Native touch events in the iPhone viewport, across an hour boundary
 // in both directions within one continuous gesture.
 await ring.press('Home');for(let i=0;i<23;i++)await ring.press('PageUp');
 for(let i=0;i<2;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'3540');await settle(354);
 const touch=await page.context().newCDPSession(page);
 const touchAt=(type,degrees)=>touch.send('Input.dispatchTouchEvent',{
  type,touchPoints:type==='touchEnd'?[]:[{...point(degrees),id:1}]
 });
 const waitValue=expected=>ring.evaluate((el,expected)=>new Promise((resolve,reject)=>{
  const deadline=performance.now()+800;
  const check=()=>{
   if(el.getAttribute('aria-valuenow')===String(expected))return resolve();
   if(performance.now()>deadline)return reject(Error('Touch value '+el.getAttribute('aria-valuenow')+' expected '+expected));
   requestAnimationFrame(check);
  };check();
 }),expected);
 await touchAt('touchStart',354);
 await touchAt('touchMove',0);await waitValue(3600);
 await touchAt('touchMove',6);await waitValue(3660);
 assert.equal(await value(),'3660');assert.ok(await visual()<30);
 await page.waitForTimeout(70);
 await touchAt('touchMove',0);await waitValue(3600);
 assert.equal(await value(),'3600');assert.ok(await visual()>330);
 await touchAt('touchMove',348);await waitValue(3480);
 assert.equal(await value(),'3480');assert.ok(await visual()>330);
 await touchAt('touchEnd',0);
 await settle(348);assert.equal((await saved()).minutes,58);
 await touch.detach();
 // Rapid reversal and closing must not leave an animation from one task on another.
 await ring.press('Home');for(let i=0;i<11;i++)await ring.press('PageUp');for(let i=0;i<3;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'59');await settle(354);
 const reverse=await ring.evaluate(el=>new Promise(resolve=>{
  const dial=el.parentElement, read=()=>Number(dial.style.getPropertyValue('--sweep-reveal')||1);
  const press=key=>el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  press('ArrowRight');
  const begin=performance.now();
  function frame(now){
   if(now-begin<65)return requestAnimationFrame(frame);
   const before=read();press('ArrowLeft');
   const after=read(),angle=parseFloat(dial.style.getPropertyValue('--visual-sweep'));
   resolve({before,after,angle});
  }
  requestAnimationFrame(frame);
 }));
 assert.ok(reverse.before>0&&reverse.before<1,'reversal during fade');
 assert.ok(Math.abs(reverse.after+reverse.before-1)<.001,'reverse retains current blend, no flash');
 assert.equal(reverse.angle,354);await settle(354);
 await board.locator('.detail-close').tap();await board.locator('.note-open').first().tap();
 assert.equal(await value(),'59');assert.equal(await visual(),354);
 await page.emulateMedia({reducedMotion:'reduce'});await ring.press('ArrowRight');
 assert.equal(await value(),'60');assert.equal(await visual(),6);
 await page.emulateMedia({reducedMotion:'no-preference'});
 const center=board.locator('.timer-button');
 await center.tap();
 const deadline=(await saved()).deadline;
 assert.ok(deadline>Date.now(),'deadline has been saved');
 const running=await ring.evaluate(el=>new Promise((resolve,reject)=>{
  const dial=el.parentElement,frames=[],start=performance.now();
  function sample(now){
   if(el.getAttribute('aria-valuenow')==='59'){
    frames.push({angle:parseFloat(dial.style.getPropertyValue('--visual-sweep')),
     fade:Number(dial.style.getPropertyValue('--sweep-reveal')||1)});
    if(frames.length>4&&frames.at(-1).fade===1)return resolve(frames);
   }
   if(now-start>2500)return reject(Error('running seconds crossing did not finish'));
   requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
 }));
 assert.ok(running.every(f=>f.angle===354),'running crossing uses the same no-spin reveal');
 assert.ok(running.some(f=>f.fade>0&&f.fade<1),'running crossing fades smoothly');
 assert.equal((await saved()).deadline,deadline,'visual transition does not modify running deadline');
 await center.tap();
 // Reset by dragging down to zero and letting go: idle, paused, and running
 // clocks all use the existing unconfigured state, not "Czas minął".
 const zeroTouch=await page.context().newCDPSession(page);
 const zeroAt=(type,degrees)=>zeroTouch.send('Input.dispatchTouchEvent',{
  type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{...point(degrees),id:2}]
 });
 const resetGesture=async(degrees,cancel=false)=>{
  await zeroAt('touchStart',degrees);
  await zeroAt('touchMove',0);
  await waitValue(0);
  await zeroAt(cancel?'touchCancel':'touchEnd',0);
 };
 const assertCleared=async()=>{
  await waitValue(0);await settle(0);
  const c=await saved();
  assert.equal(c.configured,false);
  assert.equal(c.deadline,null);assert.equal(c.left,null);
  assert.equal(c.seconds,undefined);
  assert.equal(await dial.getAttribute('data-mode'),'idle');
  assert.equal(await center.isDisabled(),true);
  assert.equal(await board.locator('.timer-notice').innerText(),'');
  assert.equal(await board.locator('.note .minutes').first().isVisible(),false);
 };
 // The clock is paused from the running-transition test above.
 await ring.press('Home');await ring.press('PageUp');assert.equal(await value(),'6');await settle(36);
 assert.equal(await dial.getAttribute('data-mode'),'paused');
 await resetGesture(36);await assertCleared();
 // Idle reset, then cancellation should keep the prior setting.
 await ring.press('Home');await ring.press('PageUp');assert.equal(await value(),'6');await settle(36);
 await resetGesture(36,true);await waitValue(6);await settle(36);
 assert.equal((await saved()).seconds,6);
 await resetGesture(36);await assertCleared();
 // Zero remains after closing and reopening the card.
 await board.locator('.detail-close').tap();await board.locator('.note-open').first().tap();await assertCleared();
 // Running reset cancels the real deadline, with no expiry notice.
 await ring.press('Home');await ring.press('PageUp');await settle(36);
 await center.tap();assert.ok((await saved()).deadline>Date.now());
 await resetGesture(36);await assertCleared();
 await page.waitForTimeout(1100);await assertCleared();
 // Keyboard can reach the same zero state; users can start configuring again.
 await ring.press('ArrowRight');assert.equal(await value(),'1');assert.equal(await center.isDisabled(),false);
 await ring.press('ArrowLeft');await assertCleared();
 await zeroTouch.detach();
 // Reload the app from persistent storage and reopen the same task.
 await page.reload();await permissions.dismissInitialPermissions(page);
 await page.locator('#phoneTasks').tap();
 await board.locator('.note-open').first().tap();await assertCleared();
 assert.deepEqual(errors,[]);
 console.log('Smooth timer sweep: continuous finger angle, both unit/lap boundaries, accurate persisted time, reversal, reopen and reduced motion passed.');
}finally{await browser.close();}
