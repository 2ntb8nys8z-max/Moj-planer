const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=path.resolve('.');
const previewRelease=JSON.parse(fs.readFileSync(path.join(base,'preview33/release.json'),'utf8'));
async function routeFiles(page){
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url()),file=path.resolve(base,url.pathname.slice(1));
  if(url.protocol==='blob:')return route.continue();
  if(url.origin==='https://planner.test'&&file.startsWith(base+'/')&&fs.existsSync(file)&&fs.statSync(file).isFile()){
   const types={'.html':'text/html','.js':'application/javascript','.webp':'image/webp','.woff2':'font/woff2','.ttf':'font/ttf','.svg':'image/svg+xml'};
   return route.fulfill({body:fs.readFileSync(file),contentType:types[path.extname(file)]||'application/json'});
  }
  return route.fulfill({body:route.request().resourceType()==='script'?'':'{}'});
 });
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{}),args:['--no-sandbox','--disable-dev-shm-usage','--disable-accelerated-video-decode']});
 try{
  for(const [width,height] of [[320,568],[390,844],[430,932],[844,390]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'}),errors=[];
   page.on('pageerror',error=>errors.push(error.message));await routeFiles(page);await page.goto('https://planner.test/preview33/index.html',{waitUntil:'domcontentloaded'});await require('./permission-fixture.cjs').dismissInitialPermissions(page);
   const dock=page.locator('.octi-dock[data-channel=main]'),glass=dock.locator('.okti-static-glass');
   await glass.evaluate(el=>el.decode());
   assert.equal(await dock.locator('video,.octi-motion-media,.water-float').count(),0);
   const layout=await dock.evaluate(root=>{
    const mic=root.querySelector('.voice'),rect=mic.getBoundingClientRect(),app=document.querySelector('.app'),image=root.querySelector('.okti-static-glass');
    const height=app.scrollHeight;image.hidden=true;
    const result={height,without:app.scrollHeight,hit:mic.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),width:rect.width,bottom:rect.bottom,overflow:document.documentElement.scrollWidth>innerWidth};
    image.hidden=false;return result;
   });
   assert.equal(layout.hit,true);assert.ok(layout.width>=44);assert.ok(layout.bottom<=height);assert.equal(layout.overflow,false);assert.equal(layout.height,layout.without);
   assert.equal(await dock.locator('.commands').isVisible(),false,'Idle suggestions stay absent');
   // The real recorder target stays stable while its decorative bubble can flex.
   const voice=dock.locator('.voice'),pressStyles=()=>voice.evaluate(button=>{
    const style=getComputedStyle(button);
    return {filter:style.filter,transform:style.transform,tap:style.webkitTapHighlightColor};
   });
   const resting=await pressStyles(),buttonBox=await voice.boundingBox();
   await page.mouse.move(buttonBox.x+buttonBox.width/2,buttonBox.y+buttonBox.height/2);await page.mouse.down();
   assert.equal(await voice.evaluate(button=>button.matches(':active')),true);
   const pressed=await pressStyles();assert.deepEqual(pressed,resting,'Press feedback cannot dim or move the recorder target or its floating coordinate space');
   assert.equal(pressed.filter,'none');assert.equal(pressed.tap,'rgba(0, 0, 0, 0)');
   await page.mouse.move(1,1);await page.mouse.up();
   await page.waitForFunction(()=>{const stage=document.querySelector('.voice-area .stage');return !stage.classList.contains('glass-pressed')&&stage.getAnimations().every(animation=>animation.playState!=='running')});
   const stable=await glass.boundingBox();
   const idleAction=await dock.locator('.action-bubble').boundingBox();
   await dock.locator('.action-bubble').click();await page.waitForTimeout(100);const openingAngle=await dock.locator('.action-rotation').evaluate(el=>{const m=new DOMMatrix(getComputedStyle(el).transform);return Math.atan2(m.b,m.a)*180/Math.PI});assert.ok(openingAngle>0&&openingAngle<44.9,'The plus visibly rotates through intermediate angles on opening');
   await page.waitForFunction(()=>[...document.querySelectorAll('.octi-dock[data-channel=main] .menu-bud-neck')].some(c=>!c.hidden&&c.getContext('2d').getImageData(0,0,260,260).data.some((v,i)=>i%4===3&&v>30)),null,{timeout:10000});
   await page.waitForFunction(()=>!document.querySelector('.octi-dock[data-channel=main]').hasAttribute('data-menu-budding'));
   assert.equal(await dock.locator('.bubble-extra:not(:disabled)').count(),3);assert.equal((await dock.locator('.bubble-menu').textContent()).trim(),'','Bubbles contain symbols without captions');
   for(const action of await dock.locator('.bubble-extra').all()){const box=await action.boundingBox();assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height,'Each menu action fits the viewport');assert.equal(await action.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),true,'Each emerged bubble can be tapped');const offset=await action.evaluate(el=>{const b=el.querySelector('.menu-bud-skin').getBoundingClientRect(),s=el.querySelector('svg').getBoundingClientRect();return Math.hypot(b.x+b.width/2-s.x-s.width/2,b.y+b.height/2-s.y-s.height/2)});assert.ok(offset<1,'Action symbols stay centered in their moving bubbles');}
   fs.mkdirSync('test-output',{recursive:true});await page.screenshot({path:`test-output/cancel-bubble-menu-${width}.png`});
   await dock.locator('.action-bubble').click();await page.waitForTimeout(100);const closingAngle=await dock.locator('.action-rotation').evaluate(el=>{const m=new DOMMatrix(getComputedStyle(el).transform);return Math.atan2(m.b,m.a)*180/Math.PI});assert.ok(closingAngle>0&&closingAngle<44.9,'The X visibly rotates back through intermediate angles on closing');await dock.locator('.action-bubble').click();await page.waitForFunction(()=>!document.querySelector('.octi-dock[data-channel=main]').hasAttribute('data-menu-budding'));assert.equal(await dock.locator('.bubble-extra:not(:disabled)').count(),3,'Rapid close and reopen does not leave disabled or ghost actions');await dock.locator('.action-bubble').click();await page.waitForFunction(()=>!document.querySelector('.octi-dock[data-channel=main]').hasAttribute('data-menu-budding'));assert.equal(await dock.locator('.bubble-extra:visible').count(),0,'Closing collects every bubble');

   await page.evaluate(()=>{plannerRecordings.main={mode:'recording',deadline:Date.now()+RECORDING_SECONDS*1000,chunks:[]}});
   await page.waitForFunction(()=>document.querySelector('.octi-dock[data-channel=main]').dataset.mode==='recording');
   assert.equal(await dock.locator('.commands').isVisible(),false,'Recording has no timer ribbon');
   assert.equal(await dock.locator('.action-bubble').count(),1,'One action bubble serves both menu and cancel');assert.equal(await dock.locator('.dismiss,.dismiss-canvas,.dismiss-flow').count(),0,'No separate cancel bud is created');
   await page.waitForFunction(()=>!document.querySelector('.octi-dock[data-channel=main]').hasAttribute('data-action-moving'));
   const cancel=dock.locator('.action-bubble'),b=await cancel.boundingBox(),main=await dock.locator('.voice').boundingBox();
   assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=width&&b.y+b.height<=height,'Cancel remains on screen');
   assert.ok(b.x+b.width/2>main.x+main.width/2&&b.y+b.height/2<main.y+main.height/2,'Cancel sits above the right-hand finger, close to the main rim');assert.ok(b.y<idleAction.y-25,'The original plus visibly travels upward');
   const skin=await cancel.locator('.action-skin').evaluate(el=>{const r=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect(),mark=el.querySelector('.action-mark').getBoundingClientRect();return {offset:Math.hypot(r.x+r.width/2-mark.x-mark.width/2,r.y+r.height/2-mark.y-mark.height/2),width:r.width,target:p.width,background:getComputedStyle(el).backgroundImage,warm:el.style.getPropertyValue('--action-warm'),retiredArtworkAbsent:el.querySelector('img')===null}});assert.ok(skin.offset<1,'The glass and geometric X stay centered');assert.ok(skin.width<skin.target*.8,'Cancel ends visibly smaller while keeping a generous hit target');assert.match(skin.background,/gradient/);assert.equal(skin.warm,'1','Cancel has a warm internal glow');assert.equal(skin.retiredArtworkAbsent,true,'The retired invisible artwork stays absent while the glass gradient remains visible');
   assert.equal(await cancel.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),true,'The transformed bubble is reachable');
   await page.evaluate(()=>plannerRecordings.main.mode='ready');await page.waitForFunction(()=>document.querySelector('.octi-dock[data-channel=main]').dataset.mode==='ready');assert.equal(await dock.locator('.commands').isVisible(),false,'Ready recording does not restore the send ribbon');assert.equal(await cancel.getAttribute('aria-label'),'Skasuj nagranie');
   fs.mkdirSync('test-output',{recursive:true});await page.screenshot({path:`test-output/cancel-bubble-${width}.png`});
   await cancel.click();await page.waitForFunction(()=>plannerRecordings.main===null);assert.equal(await cancel.isVisible(),true,'Cancel reuses the plus instead of removing its target');await page.waitForFunction(()=>!document.querySelector('.octi-dock[data-channel=main]').hasAttribute('data-action-moving'));assert.equal(await cancel.getAttribute('aria-label'),'Dodatkowe działania');await cancel.click();assert.equal(await cancel.getAttribute('aria-expanded'),'true','The returned plus opens the existing action menu');await cancel.click();assert.equal(await dock.locator('.commands').isVisible(),false,'Cancelling never brings back the old ribbon');
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.deepEqual(await glass.boundingBox(),stable);
   assert.equal(await glass.evaluate(el=>el.getAnimations().length),0);
   await page.evaluate(()=>{const host=document.querySelector('.voice-area');host.dataset.qaBottom=host.style.bottom;host.style.bottom='0px'});
   const overlap=await dock.evaluate(root=>{const voice=root.querySelector('.voice'),b=voice.getBoundingClientRect(),nav=document.querySelector('.phone-bottom-bar'),n=nav.getBoundingClientRect(),x=b.x+b.width/2,y=Math.min(b.bottom-6,n.bottom-6),hit=document.elementFromPoint(x,y);return {overlaps:y>=n.top&&y>=b.top,hit:hit===voice||voice.contains(hit),recorderZ:Number(getComputedStyle(document.querySelector('.voice-area')).zIndex),navZ:Number(getComputedStyle(nav).zIndex)}});assert.equal(overlap.overlaps,true,'The test deliberately overlaps Okti with navigation');assert.equal(overlap.hit,true,'The floating bubble paints and receives touches above the bottom bar');assert.ok(overlap.recorderZ>overlap.navZ);await page.screenshot({path:`test-output/cancel-bubble-over-nav-${width}.png`});
   await page.evaluate(()=>{const host=document.querySelector('.voice-area');host.style.bottom=host.dataset.qaBottom;delete host.dataset.qaBottom});
   await page.evaluate(async()=>{clearVoiceDialogue('main');const api=plannerApiRequest,audio=plannerAudioPayload;plannerApiRequest=async()=>{throw Object.assign(new Error('Klucz OpenAI w Cloudflare wymaga sprawdzenia.'),{code:'openai_error'})};plannerAudioPayload=async()=>({base64:'YXVkaW8=',type:'audio/mp4'});const session=beginVoiceDialogue('main',null,null),state={session,mode:'ready',chunks:[new Blob(['audio'])]};plannerRecordings.main=state;$('toast').classList.remove('show');try{await sendPlannerRecording('main',state)}finally{plannerApiRequest=api;plannerAudioPayload=audio}});
   assert.equal(await page.locator('#voiceHint').textContent(),'Klucz OpenAI w Cloudflare wymaga sprawdzenia.');assert.equal(await page.locator('#toast').evaluate(el=>el.classList.contains('show')),false,'The API error appears once without a toast over navigation');
   await page.getByRole('button',{name:'Ustawienia',exact:true}).click();const settings=page.getByRole('dialog',{name:'Ustawienia',exact:true});await settings.waitFor({state:'visible'});assert.equal(await settings.isVisible(),true);assert.equal(await settings.evaluate(el=>el.matches(':modal')),true,'Settings are in the browser modal top layer');assert.equal((await settings.locator('#appVersion').textContent()).split(' · ')[0].trim(),'Aplikacja: '+previewRelease.version);assert.equal(await settings.locator('#appVersion').isVisible(),true);await page.evaluate(()=>toast('Kontrola powiadomienia'));assert.equal(await settings.getByRole('button',{name:'Zamknij ustawienia',exact:true}).isVisible(),true);await page.screenshot({path:`test-output/cancel-bubble-settings-${width}.png`});await settings.getByRole('button',{name:'Zamknij ustawienia',exact:true}).click();assert.equal(await page.locator('.app').evaluate(el=>el.inert),false,'Closing settings restores the bottom navigation after the recording error');await page.getByRole('button',{name:'Ustawienia',exact:true}).click();await page.keyboard.press('Escape');assert.equal(await settings.isVisible(),false);assert.equal(await page.locator('.app').evaluate(el=>el.inert),false,'Escape closes the native dialog without leaving the app inert');
   assert.deepEqual(errors,[]);await page.close();console.log(`Okti ${width}x${height}: static recorder, menus and navigation passed.`);
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
