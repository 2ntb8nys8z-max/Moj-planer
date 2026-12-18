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
 const visual=()=>dial.evaluate(el=>parseFloat(el.style.getPropertyValue('--visual-sweep')));
 const value=()=>ring.getAttribute('aria-valuenow');
 const target=()=>dial.evaluate(el=>parseFloat(el.style.getPropertyValue('--sweep')));
 const saved=()=>page.evaluate(()=>oktiTaskBoard.list()[0].clock);
 const settle=async expected=>{await dial.evaluate((el,v)=>new Promise((resolve,reject)=>{
  const deadline=performance.now()+1500;
  const step=()=>{if(Math.abs(parseFloat(el.style.getPropertyValue('--visual-sweep'))-v)<.001)return resolve();
   if(performance.now()>deadline)return reject(Error('sweep did not settle'));
   requestAnimationFrame(step);
  };step();
 }),expected);};
 assert.equal(await value(),'360');assert.equal(await visual(),36);
 await ring.press('PageDown');assert.equal(await value(),'60');await settle(6);
 // Sample actual animation frames rather than asserting only the final value.
 const crossing=async(key,from,to,seconds)=>{
  const samples=await ring.evaluate((el,{key,from,to})=>new Promise(resolve=>{
   const dial=el.parentElement,read=()=>parseFloat(dial.style.getPropertyValue('--visual-sweep'));
   el.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
   const frames=[{time:0,value:read()}],begin=performance.now();
   const step=now=>{frames.push({time:now-begin,value:read()});if(now-begin<420)requestAnimationFrame(step);else resolve(frames)};requestAnimationFrame(step);
  }),{key,from,to});
  assert.equal(await value(),String(seconds));assert.equal(await target(),to);
  assert.ok(Math.abs(samples[0].value-from)<.5,'the visual arc never jumps at the boundary');
  assert.ok(samples.filter(f=>f.value>Math.min(from,to)+10&&f.value<Math.max(from,to)-10).length>=4,'several intermediate values render');
  assert.ok(samples.every((f,i)=>!i||(to>from?f.value>=samples[i-1].value:f.value<=samples[i-1].value)),'motion is monotonic');
  assert.equal(samples.at(-1).value,to);
  assert.ok(samples.find(f=>f.value===to).time>=200,'long reset takes about 250 ms');
  console.log(key,from,'→',to, samples.length,'frames');
 };
 const revealed=await ring.evaluate(el=>new Promise(resolve=>{
  const dial=el.parentElement,hand=dial.querySelector('.timer-hand'),old=dial.querySelector('.timer-hand-outgoing');
  const read=()=>({angle:parseFloat(dial.style.getPropertyValue('--visual-sweep')),
   from:parseFloat(dial.style.getPropertyValue('--reveal-from')),
   incoming:Number(getComputedStyle(hand).opacity),outgoing:Number(getComputedStyle(old).opacity),
   gradient:getComputedStyle(hand.parentElement,'::before').backgroundImage});
  el.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true,cancelable:true}));
  const frames=[read()],begin=performance.now();
  const next=now=>{frames.push(read());if(now-begin<260)requestAnimationFrame(next);else resolve(frames);};
  requestAnimationFrame(next);
 }));
 assert.equal(await value(),'59');assert.equal(await target(),354);
 assert.ok(revealed.every(f=>f.angle===354),'new sector appears at destination, never sweeps in reverse');
 assert.equal(revealed[0].from,6);
 assert.equal(revealed[0].incoming,0);assert.equal(revealed[0].outgoing,1);
 assert.ok(revealed.filter(f=>f.incoming>.05&&f.incoming<.95).length>=3,'several cross-faded frames');
 assert.ok(revealed.every(f=>Math.abs(f.incoming+f.outgoing-1)<.01&&f.gradient.includes('conic-gradient')),'both marker layers fade and rail retains gradient');
 assert.equal(revealed.at(-1).incoming,1);assert.equal(revealed.at(-1).outgoing,0);
 console.log('Minutes to seconds crossfade:',revealed.length,'frames, no reverse sweep');
 assert.equal((await saved()).seconds,59);
 await crossing('ArrowRight',354,6,60);
 assert.equal((await saved()).minutes,1);assert.equal((await saved()).seconds,undefined);
 // Full minute lap also drains/fills naturally.
 for(let i=0;i<11;i++)await ring.press('PageUp');
 for(let i=0;i<4;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'3600');await settle(360);
 await crossing('ArrowRight',360,6,3660);
 await crossing('ArrowLeft',6,360,3600);
 // Continuous sub-second pointer movement must shift the ring even while
 // the saved duration and integer display remain unchanged.
 await ring.press('Home');
 for(let i=0;i<5;i++)await ring.press('PageUp');
 for(let i=0;i<4;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'30');await settle(180);
 const box=await ring.boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2,r=box.width*.42;
 const point=degrees=>({x:cx+Math.sin(degrees*Math.PI/180)*r,y:cy-Math.cos(degrees*Math.PI/180)*r});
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
 // Rapid reversal and closing must not leave an animation from one task on another.
 await ring.press('Home');for(let i=0;i<11;i++)await ring.press('PageUp');for(let i=0;i<3;i++)await ring.press('ArrowRight');
 assert.equal(await value(),'59');await settle(354);
 await ring.press('ArrowRight');await ring.press('ArrowLeft');await settle(354);
 await board.locator('.detail-close').tap();await board.locator('.note-open').first().tap();
 assert.equal(await value(),'59');assert.equal(await visual(),354);
 await page.emulateMedia({reducedMotion:'reduce'});await ring.press('ArrowRight');
 assert.equal(await value(),'60');assert.equal(await visual(),6);
 assert.deepEqual(errors,[]);
 console.log('Smooth timer sweep: continuous finger angle, both unit/lap boundaries, accurate persisted time, reversal, reopen and reduced motion passed.');
}finally{await browser.close();}
