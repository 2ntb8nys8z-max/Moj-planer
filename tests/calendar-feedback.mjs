import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit,devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const safari=process.env.OKTI_BROWSER==='webkit';
const executablePath=safari?process.env.PLANNER_WEBKIT:process.env.PLANNER_CHROMIUM;
const browser=await (safari?webkit:chromium).launch(executablePath?{executablePath}:{});
const base='https://2ntb8nys8z-max.github.io/Moj-planer/';
try{
  const context=await browser.newContext({...devices['iPhone 13'],serviceWorkers:'block'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{
    const url=route.request().url();
    if(/^(blob|data):/.test(url))return route.continue();
    if(!url.startsWith(base)||route.request().method()!=='GET')return route.abort();
    return route.fulfill({path:path.resolve(new URL(url).pathname.slice('/Moj-planer/'.length)||'index.html')});
  });
  await page.goto(base);
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(safari=>{
    window.probe={pulses:[],clips:[],switches:0};
    // Count successful starts on the browser's real decoder and AudioContext.
    const start=AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start=function(...args){
      const result=start.apply(this,args);
      if(Math.abs(this.buffer?.duration-.272)<.001)probe.clips.push([args[1],args[2],this.context.state]);
      return result;
    };
    if(safari){
      // Linux WebKit has no iOS switch or haptic motor. Simulate the
      // capabilities and verify the actual switch events, not physical pulses.
      Object.defineProperty(navigator,'maxTouchPoints',{configurable:true,value:5});
      if(!('switch' in HTMLInputElement.prototype))
        Object.defineProperty(HTMLInputElement.prototype,'switch',{configurable:true,value:false});
      Object.defineProperty(PointerEvent.prototype,'pointerType',{get:()=> 'touch'});
      document.addEventListener('change',e=>{if(e.target.id==='okti-event-tap-feedback')probe.switches++},true);
    }else Object.defineProperty(navigator,'vibrate',{configurable:true,value:ms=>{probe.pulses.push(ms);return true}});
    const date=iso(today());
    tasks.push({id:'m',title:'Spotkanie',date,time:'08:00',endTime:'09:00'});
    saveTasks();
    const id=oktiTaskBoard.add('Zadzwoń do mamy','');
    oktiTaskBoard.schedule(id,{date,time:'08:30',x:.5},true);renderDay();
  },safari);
  page.setDefaultTimeout(9000);
  const cdp=safari?null:await context.newCDPSession(page);
  const press=async(type,x,y)=>{
    if(cdp)return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,id:1}]});
    if(type==='touchStart'){await page.mouse.move(x,y);await page.mouse.down();}
    else if(type==='touchMove')await page.mouse.move(x,y);
    else await page.mouse.up();
  };
  const button=page.locator('#taskList .cal-paper button');
  const label=page.locator('#taskList .cal-paper time');
  const read=()=>page.evaluate(()=>window.probe);
  const box=await button.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  await press('touchStart',x,y);
  await page.locator('.cal-paper.moving').waitFor({state:'attached'});
  await page.waitForTimeout(350);
  const first=await read();
  console.log('lift',first);
  if(safari)assert.equal(first.switches,1);
  else assert.deepEqual(first.pulses,[18]);
  assert.deepEqual(first.clips,[],'lifting a note is silent');
  await press('touchMove',x+55,y);
  await page.waitForTimeout(200);
  assert.deepEqual(await read(),first,'no feedback from horizontal motion or the wave');
  for(const [dy,stamp] of [[5,'08:35'],[10,'08:40'],[5,'08:35'],[0,'08:30']]){
    await press('touchMove',x,y+dy);
    await page.waitForFunction(t=>document.querySelector('#taskList .cal-paper time').textContent===t,stamp);
    await page.waitForTimeout(72);
  }
  assert.equal(await label.textContent(),'08:30');
  const steps=await read();
  console.log('steps',steps);
  if(safari)assert.equal(steps.switches,5);
  else assert.deepEqual(steps.pulses,[18,7,7,7,7]);
  assert.deepEqual(steps.clips,[],'time changes in either direction are silent');
  await press('touchEnd');
  await page.locator('.cal-paper-lift').waitFor({state:'detached'});
  assert.deepEqual(await read(),steps,'no queued clicks after release');
  assert.equal(await page.evaluate(()=>oktiTaskBoard.list()[0].schedule.time),'08:30');
  await button.tap();
  await page.locator('#calendarPaperDetail').waitFor();
  assert.deepEqual(await read(),steps,'normal tap opens the detail without lift feedback');
  await page.frameLocator('#calendarPaperDetail iframe').locator('.detail-close').tap();
  await page.locator('#calendarPaperDetail').waitFor({state:'detached'});
  // Verify that the keyboard still plays these samples. Repeat the drag
  // with audio already unlocked to rule out a false pass from autoplay policy.
  await page.locator('.phone-add-slot').tap();
  await page.locator('#phoneAddActions [data-action=keyboard]').tap();
  await page.waitForFunction(()=>probe.clips.length>=3);
  const keyboard=await read();
  assert.deepEqual(keyboard.clips.slice(0,3),[0,.034,.068].map(offset=>[offset,.032,'running']));
  await page.keyboard.press('Escape');
  await page.locator('#oktiTextComposer').waitFor({state:'hidden'});
  await page.evaluate(()=>{probe.clips.length=0;});
  if(cdp){
    const at=await button.boundingBox(),cx=at.x+at.width/2,cy=at.y+at.height/2;
    await press('touchStart',cx,cy);
    await page.locator('.cal-paper.moving').waitFor({state:'attached'});
    await page.waitForTimeout(100);
    await press('touchMove',cx,cy+24);
    await page.waitForFunction(()=>document.querySelector('.cal-paper time').textContent==='08:55');
    await press('touchCancel');
    await page.waitForTimeout(200);
    const rapid=await read();
    assert.deepEqual(rapid.pulses.slice(steps.pulses.length),[18,7],'one pulse for a jump across five slots');
    assert.deepEqual(rapid.clips,[],'a rapid drag and cancel remain silent after using the keyboard');
    assert.equal(await label.textContent(),'08:30');
    await page.evaluate(()=>{
      Object.defineProperty(navigator,'vibrate',{value:()=>{throw Error('blocked')}});
      AudioContext.prototype.createBufferSource=()=>{throw Error('blocked')};
    });
    await press('touchStart',cx,cy);
    await page.locator('.cal-paper.moving').waitFor({state:'attached'});
    await page.waitForTimeout(100);
    await press('touchMove',cx,cy-10);
    await page.waitForFunction(()=>document.querySelector('.cal-paper time').textContent==='08:20');
    await press('touchEnd');
    await page.locator('.cal-paper-lift').waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>oktiTaskBoard.list()[0].schedule.time),'08:20','disabled effects cannot block the drop');
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual((await read()).clips,[],'no delayed keyboard sounds after returning to the calendar');
  console.log('Calendar notes keep haptics without audio. Keyboard ticks verified separately.');
}finally{await browser.close()}
