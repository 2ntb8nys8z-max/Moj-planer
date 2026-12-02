const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const engines=require('playwright'),kind=process.env.PLANNER_BROWSER||'chromium';
const base=path.resolve('.');
async function checkCalendarGlass(page,r){
 const x=r.x+r.width*.16,y=r.y+r.height*.46;
 await page.evaluate(()=>{
  const day=document.getElementById('dayView'),stripes=document.createElement('div');
  day.style.position='relative';stripes.id='lens-test-lines';
  stripes.style.cssText='position:absolute;inset:0;z-index:11;pointer-events:none;background:repeating-linear-gradient(90deg,#121212 0 5px,white 5px 10px)';
  day.append(stripes);
 });
 await page.waitForFunction(()=>getComputedStyle(document.getElementById('dayView')).filter.includes('okti-lens-source'));
 async function pixels(){
  const data=(await page.screenshot({scale:'css'})).toString('base64');
  return page.evaluate(async({data,x,y})=>{
   const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=20;canvas.height=12;
   const ctx=canvas.getContext('2d');ctx.drawImage(img,-Math.floor(x),-Math.floor(y));
   return [...ctx.getImageData(0,0,20,12).data].filter((_,i)=>i%4===0);
  },{data,x,y});
 }
 const bent=await pixels();
 await page.evaluate(()=>document.querySelectorAll('#okti-lens-defs feDisplacementMap').forEach(el=>el.setAttribute('scale','0')));
 const soft=await pixels();
 const style=await page.addStyleTag({content:'#dayView{filter:none!important}.okti-dock .stage>.okti-glass-optics{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'});
 const plain=await pixels();
 const difference=(a,b)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
 console.log('Lens pixel differences',difference(bent,soft),difference(soft,plain));
 assert.ok(Math.max(...bent)-Math.min(...bent)>95,'The actual image behind the glass must be visible');
 assert.ok(difference(bent,soft)>5,'The rim bends the underlying lines');
 assert.ok(difference(soft,plain)>2,'The surface softens the underlying lines');
 await style.evaluate(el=>el.remove());
 await page.evaluate(()=>{
  document.getElementById('lens-test-lines').remove();document.getElementById('dayView').style.removeProperty('position');
  document.querySelectorAll('#okti-lens-defs feDisplacementMap').forEach(el=>el.setAttribute('scale','8'));
 });
}
async function checkShadowTravel(stage){
 const phases=await stage.evaluate(async stage=>{
  const rim=stage.querySelector('.okti-glass-rim');
  const symbol=stage.querySelector('.okti-static-glass');
  const cast=stage.querySelector('.okti-symbol-cast');
  const centerY=el=>{const r=el.getBoundingClientRect();return r.top+r.height/2};
  const idleY=centerY(rim),symbolY=centerY(symbol);
  const readings=[];
  for(const pressed of [true,false]){
   stage.classList.toggle('glass-pressed',pressed);
   const tracks=stage.getAnimations();
   const travel=tracks.find(a=>a.transitionProperty==='--okti-cap-lift');
   if(!travel)throw Error('Missing cap travel transition');
   const duration=travel.effect.getTiming().duration;
   if(duration<130||tracks.some(a=>a.effect.getTiming().duration!==duration))throw Error('Glass and shadows must share a continuous press/release');
   for(const track of tracks)track.pause();
   await Promise.all(tracks.map(track=>track.ready));
   const seat=stage.querySelector('.okti-glass-optics'),seatY=centerY(seat);
   for(const time of [.12,.4,.7,.9]){
    for(const track of tracks)track.currentTime=time*duration;
    if(centerY(seat)!==seatY)throw Error('Calendar sampling area moved during the press');
    const shadows=getComputedStyle(rim).boxShadow.replace(/rgba?\([^)]*\)/g,'').split(',');
    const shadow=shadows.at(-1).match(/-?[\d.]+px/g).map(parseFloat);
    readings.push({offset:centerY(rim)-idleY,symbolOffset:centerY(symbol)-symbolY,castGap:centerY(cast)-centerY(symbol),shadowY:shadow[1],blur:shadow[2]});
   }
   for(const track of tracks)track.finish();
   await Promise.all(tracks.map(track=>track.finished));
   await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  return readings;
 });
 for(const sample of phases){
  const lift=1-sample.offset/6;
  assert.ok(Math.abs(sample.castGap-(1.4+3.9*lift))<.08,'Projected tentacles stay close to the glass while pressed and lift with the button');
  assert.ok(Math.abs(sample.symbolOffset-sample.offset)<.04,'Emblem and raised rim travel together');
  assert.ok(Math.abs(sample.shadowY-(2+7*lift))<.08,'Ground shadow follows the measured cap height in each frame');
  assert.ok(Math.abs(sample.blur-(3+10*lift))<.10,'Shadow softness tracks the same height on release as on press');
 }
}
async function exercise(browser,nativeSwitch){
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true}),errors=[],legacyRequests=[];
 try{
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(native=>{
   window.pulses=[];window.activations=0;
   Object.defineProperty(navigator,'maxTouchPoints',{value:5});
   Object.defineProperty(navigator,'vibrate',{value:native?undefined:ms=>window.pulses.push(ms)});
   if(native&&!('switch' in HTMLInputElement.prototype))Object.defineProperty(HTMLInputElement.prototype,'switch',{value:false});
  },nativeSwitch);
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.protocol==='blob:')return route.continue();
   if(url.origin!=='https://planner.test')return route.fulfill({body:route.request().resourceType()==='script'?'':'{}'});
   const file=path.resolve(base,'.'+url.pathname);
   if(/octi-(pressure|listening|water-motion)/.test(url.pathname))legacyRequests.push(url.pathname);
   if(!file.startsWith(base+'/')||!fs.existsSync(file))return route.fulfill({status:404,body:''});
   const types={'.html':'text/html','.js':'application/javascript','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
   return route.fulfill({body:fs.readFileSync(file),contentType:types[path.extname(file)]||'application/json'});
  });
  await page.goto('https://planner.test/index.html');
  await require('./permission-fixture.cjs').dismissInitialPermissions(page);
  const dock=page.locator('.octi-dock[data-channel=main]'),mic=dock.locator('.voice'),glass=dock.locator('.okti-static-glass');
  await glass.evaluate(img=>img.decode());
  await page.evaluate(()=>{
   document.querySelector('#voice').addEventListener('click',()=>window.activations++);
   Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>({getTracks:()=>[{stop(){}}]})}});
   window.MediaRecorder=class{static isTypeSupported(){return true}start(){this.state='recording';this.onstart()}stop(){this.state='inactive';this.onstop()}};
  });
  const actionShadow=dock.locator('.action-fixed-shadow');
  assert.equal(await actionShadow.isVisible(),true);
  assert.equal(await dock.locator('.okti-haptic-switch').count(),nativeSwitch?1:0);
  if(!nativeSwitch){await checkCalendarGlass(page,await glass.boundingBox());await checkShadowTravel(dock.locator('.stage'))}
  // A down/up pair in one frame must visibly press. Retapping during its pending
  // lift must keep the new press held until that second pointer is released.
  await dock.evaluate(async root=>{
   const control=root.querySelector('.okti-haptic-switch')||root.querySelector('.voice');
   const box=control.getBoundingClientRect(),stage=root.querySelector('.stage'),rim=stage.querySelector('.okti-glass-rim');
   const fire=(type,id)=>control.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,button:0,pointerId:id,clientX:box.left+box.width/2,clientY:box.top+box.height/2}));
   const centerY=()=>{const r=rim.getBoundingClientRect();return r.top+r.height/2};
   const restY=centerY(),restEdge=getComputedStyle(rim,'::after').borderBottomColor;
   fire('pointerdown',1);fire('pointerup',1);
   const press=stage.getAnimations().find(a=>a.transitionProperty==='--okti-cap-lift');
   if(!press||!stage.classList.contains('glass-pressed'))throw Error('Fast tap skipped the downstroke');
   await press.finished;
   if(getComputedStyle(rim,'::after').borderBottomColor===restEdge)throw Error('Missing pressed rim cue');
   await new Promise(resolve=>requestAnimationFrame(resolve));
   if(Math.abs(centerY()-restY-6)>.06)throw Error('Brief contact must visibly reach full depth');
   const heldSince=performance.now();
   const lifted=new Promise(resolve=>{
    const observer=new MutationObserver(()=>{
     if(stage.classList.contains('glass-pressed'))return;
     observer.disconnect();resolve(performance.now());
    });
    observer.observe(stage,{attributes:true,attributeFilter:['class']});
   });
   const heldMs=(await lifted)-heldSince;
   if(heldMs<95)throw Error('A quick tap must remain visible after reaching the bottom');
   await Promise.all(stage.getAnimations().map(a=>a.finished));
   fire('pointerdown',1);fire('pointercancel',1);
   if(!stage.classList.contains('glass-pressed'))throw Error('Glancing contact lost its visual feedback');
   fire('pointerdown',2);
   // Let the held contact actually reach the bottom, including a paint on a slow device.
   const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
   await frame();
   await Promise.all(stage.getAnimations().map(a=>a.finished));
   await frame();await frame();
   await new Promise(resolve=>setTimeout(resolve,160));
   if(!stage.classList.contains('glass-pressed'))throw Error('Previous tap released a new contact');
   fire('pointercancel',2);
   if(stage.classList.contains('glass-pressed'))throw Error('Cancelled press stuck');
   await Promise.all(stage.getAnimations().map(a=>a.finished));
  });
  const r=await glass.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  const idleShadow=await dock.locator('.okti-glass-rim').evaluate(el=>getComputedStyle(el).boxShadow);
  await page.mouse.move(x,y);await page.mouse.down();
  await page.waitForFunction(()=>document.querySelector('.voice-area .stage').classList.contains('glass-pressed'));
  await glass.evaluate(el=>Promise.all(el.parentElement.getAnimations().map(animation=>animation.finished)));
  const down=await glass.boundingBox();
  assert.ok(down.y+down.height/2>y+5.9&&down.height<r.height*.96);
  assert.notEqual(await dock.locator('.okti-glass-rim').evaluate(el=>getComputedStyle(el).boxShadow),idleShadow);
  assert.deepEqual(await page.evaluate(()=>window.pulses),nativeSwitch?[]:[12]);
  // Drag off without clicking. A release outside must not start a recording.
  await page.mouse.move(2,2);await page.mouse.up();
  await page.waitForFunction(()=>!document.querySelector('.voice-area .stage').classList.contains('glass-pressed'));
  await glass.evaluate(el=>Promise.all(el.parentElement.getAnimations().map(animation=>animation.finished)));
  assert.equal(await page.evaluate(()=>window.activations),0);
  assert.deepEqual(await glass.boundingBox(),r);
  await page.evaluate(()=>window.pulses=[]);
  await page.touchscreen.tap(x,y);
  await page.waitForFunction(()=>document.querySelector('.octi-dock[data-channel=main]').dataset.mode==='recording');
  await page.waitForFunction(()=>document.querySelector('.voice-area .octi-dock').dataset.actionState==='cancel');
  assert.equal(await actionShadow.isVisible(),false,'The cancel cross cannot project onto the microphone');
  await page.waitForFunction(()=>!document.querySelector('.voice-area .stage').classList.contains('glass-pressed'));
  assert.equal(await page.evaluate(()=>window.activations),1);
  assert.deepEqual(await page.evaluate(()=>window.pulses),nativeSwitch?[]:[12,6]);
  await glass.evaluate(el=>Promise.all(el.parentElement.getAnimations().map(animation=>animation.finished)));
  assert.deepEqual(await glass.boundingBox(),r);
  assert.equal(await glass.evaluate(img=>img.getAnimations().length),0);
  await page.touchscreen.tap(x,y);
  await page.waitForFunction(()=>plannerRecordings.main===null);
  assert.equal(await page.evaluate(()=>window.activations),2);
  assert.deepEqual(await page.evaluate(()=>window.pulses),nativeSwitch?[]:[12,6,12,6]);
  await page.evaluate(()=>plannerRecordings.main={mode:'sending'});
  await page.waitForFunction(()=>document.querySelector('#voice').disabled);
  await page.touchscreen.tap(x,y);
  assert.equal(await page.evaluate(()=>window.activations),2);
  assert.deepEqual(legacyRequests,[]);assert.deepEqual(errors,[]);
  assert.equal(await mic.getAttribute('aria-pressed'),'false');
 }finally{await page.close()}
}
(async()=>{
 const options=kind==='chromium'&&process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{};
 const browser=await engines[kind].launch({headless:true,...options});
 try{await exercise(browser,false);await exercise(browser,true);console.log('Raised glass: press and release, cancellation, haptic timing, native switch and single recorder activation passed.')}
 finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
