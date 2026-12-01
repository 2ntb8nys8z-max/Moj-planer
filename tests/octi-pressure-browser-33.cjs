const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const engines=require('playwright'),kind=process.env.PLANNER_BROWSER||'chromium';
const base=path.resolve('preview33');
async function exercise(browser,nativeSwitch){
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true}),errors=[],legacyRequests=[];
 try{
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(native=>{
   window.pulses=[];window.activations=0;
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
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>({getTracks:()=>[{stop(){}}]})});
   window.MediaRecorder=class{static isTypeSupported(){return true}start(){this.state='recording';this.onstart()}stop(){this.state='inactive';this.onstop()}};
  });
  assert.equal(await dock.locator('.okti-haptic-switch').count(),nativeSwitch?1:0);
  const r=await glass.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  await page.touchscreen.tap(x,y);
  await page.waitForFunction(()=>document.querySelector('.octi-dock[data-channel=main]').dataset.mode==='recording');
  assert.equal(await page.evaluate(()=>window.activations),1);
  assert.deepEqual(await page.evaluate(()=>window.pulses),nativeSwitch?[]:[12]);
  assert.deepEqual(await glass.boundingBox(),r);
  assert.equal(await glass.evaluate(img=>img.getAnimations().length),0);
  await page.touchscreen.tap(x,y);
  await page.waitForFunction(()=>plannerRecordings.main===null);
  assert.equal(await page.evaluate(()=>window.activations),2);
  assert.deepEqual(await page.evaluate(()=>window.pulses),nativeSwitch?[]:[12,12]);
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
 try{await exercise(browser,false);await exercise(browser,true);console.log('Static glass: tap, recorder, single haptic request, native switch path and disabled states passed.')}
 finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
