const { chromium, webkit, devices } = require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=process.env.OKTI_DOCK_SCREENSHOTS;
(async()=>{
const browser=process.env.PLANNER_BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.PLANNER_CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
for(const width of [320,390,430]){
const page=await browser.newPage({...devices['iPhone 13'],defaultBrowserType:'chromium',viewport:{width,height:844},deviceScaleFactor:width===390?2:1,timezoneId:'Europe/Berlin',reducedMotion:'reduce'});
const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.route('**/*',async r=>{
 const u=new URL(r.request().url()), file=path.resolve(u.pathname==='/'?'index.html':u.pathname.slice(1));
 if(u.origin==='https://planner.test'&&fs.existsSync(file)&&fs.statSync(file).isFile()){
  const types={'.css':'text/css','.html':'text/html','.js':'application/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.mp4':'video/mp4'};
  return r.fulfill({path:file,contentType:types[path.extname(file)]||'application/octet-stream'});
 }
 return r.fulfill(r.request().resourceType()==='script'?{body:'',contentType:'application/javascript'}:{json:{requiresAccess:false,protocolVersion:2,apiVersion:'2026.12.04.33.71-test'}});
});
await page.goto('https://planner.test/'); await require('./permission-fixture.cjs').dismissInitialPermissions(page);
await page.evaluate(()=>{
 selected=new Date('2026-12-11T12:00:00');tasks=[{id:'one',title:'Kino w domu',date:'2026-12-11',time:'19:00',endTime:'20:00'},{id:'two',title:'Spotkanie',date:'2026-12-11',time:'21:30',endTime:'22:30'}];
 renderAll();showView('day');
 document.querySelector('.phone-system-bar span').textContent='19:00';
});
await page.evaluate(()=>document.fonts.ready);
const add=page.getByRole('button',{name:'Dodaj',exact:true});await add.waitFor();
const bar=page.getByRole('navigation',{name:'Główna nawigacja'}), initial=await bar.boundingBox();
assert.ok(Math.abs((844-initial.y-initial.height)-4)<1,JSON.stringify(initial));
assert.deepEqual(await bar.locator('.phone-nav-icon .dock-glyph-body').evaluateAll(nodes=>nodes.map(el=>getComputedStyle(el).stroke)),
 ['rgb(52, 129, 179)','rgb(63, 145, 190)','rgb(63, 145, 190)','rgb(63, 145, 190)']);
await page.evaluate(()=>window.scrollTo(0,350));
assert.equal((await bar.boundingBox()).y,initial.y);
await page.evaluate(()=>window.scrollTo(0,0));
assert.equal(await page.locator('.octi-dock .menu-toggle,.octi-dock .action-bubble').count(),0);
const newBubble=await add.boundingBox();
assert.deepEqual([newBubble.width,newBubble.height],[62,62]);
for (const name of [/Dzień/i,/^Zadania$/, /^Zakupy/,/^Wpisy$/]) assert.equal(await bar.getByRole('button',{name}).count(),1,String(name));
assert.deepEqual(await bar.locator('.phone-dock-label').evaluateAll(nodes=>nodes.map(el=>[el.clientWidth,el.clientHeight])),[[1,1],[1,1],[1,1],[1,1]]);
const lens=bar.locator('.phone-nav-glass');assert.equal(await lens.count(),1);
assert.deepEqual(await add.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).boxShadow,getComputedStyle(el,'::before').content]),['rgba(0, 0, 0, 0)','none','none']);
const glyph=await add.locator('.phone-add-glyph').boundingBox();
assert.deepEqual([glyph.width,glyph.height],[32,32]);
assert.ok(newBubble.x+newBubble.width<initial.x+initial.width);
if(width===390&&out){
 await page.waitForTimeout(300);
 await page.screenshot({path:out+'/Okti 33.468 - ekran.png'});
 await page.screenshot({path:out+'/Okti 33.468 - ikony.png',clip:{x:0,y:Math.floor(initial.y)-8,width,height:844-Math.floor(initial.y)+8}});
}
await add.tap();await page.getByRole('button',{name:'Aparat',exact:true}).waitFor();
const controls=await page.locator('#phoneAddActions button').allTextContents();
assert.deepEqual(controls,['Klawiatura','Aparat','Dyktafon']);
const bubbles=await page.locator('#phoneAddActions>button').evaluateAll(nodes=>nodes.map(el=>{
 const b=el.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height};
}));
const plus=await add.boundingBox();
for(const bubble of bubbles){
 assert.ok(Math.abs(bubble.x+bubble.width/2-plus.x-plus.width/2)<.5,'all bubbles share the exact plus axis');
 assert.deepEqual([bubble.width,bubble.height],[56,56]);
 assert.ok(bubble.x>=0&&bubble.x+bubble.width<=width&&bubble.y>=0,'bubbles stay inside the screen');
}
assert.ok(Math.abs(bubbles[0].y-bubbles[1].y-bubbles[1].height-18)<.5,'keyboard and camera have an 18px gap');
assert.ok(Math.abs(bubbles[1].y-bubbles[2].y-bubbles[2].height-18)<.5,'camera and recorder have an 18px gap');
assert.equal(await page.locator('[data-action=recorder] .dock-glyph-body circle').count(),2,'cassette has two reels');
assert.equal(await add.locator('.phone-add-glyph').evaluate(el=>getComputedStyle(el,'::before').backgroundColor),'rgb(210, 131, 146)');
const disc=await page.locator('.octi-dock[data-channel=main] .okti-hit-disc').boundingBox();
assert.ok(disc.x+disc.width+11.5<=bubbles[0].x,'Okti leaves a 12px gap to the bubble column');
assert.ok(Math.abs((await bar.boundingBox()).y-initial.y)<.5,'opening actions does not move the navigation');
if(width===320){
 // A larger Okti footprint must move left instead of moving the menu off its axis.
 const hit=page.locator('.octi-dock[data-channel=main] .okti-hit-disc');
 await hit.evaluate(el=>{el.style.width='200px';window.dispatchEvent(new Event('resize'));});
 await page.waitForFunction(()=>{
  const disc=document.querySelector('.octi-dock[data-channel=main] .okti-hit-disc').getBoundingClientRect();
  const bubble=document.querySelector('[data-action=keyboard]').getBoundingClientRect();
  return disc.right+11.5<=bubble.left;
 });
 await hit.evaluate(el=>{el.style.removeProperty('width');window.dispatchEvent(new Event('resize'));});
}


if(width===390&&out){await page.waitForTimeout(450);await page.screenshot({path:out+'/Okti 33.468 - menu.png'});}
assert.equal(await lens.count(),1);
await page.keyboard.press('Escape');
assert.equal(await add.getAttribute('aria-expanded'),'false');
await add.tap();await page.getByRole('button',{name:'Klawiatura',exact:true}).tap();
await page.locator('#oktiTextComposer.is-glass-preview').waitFor();
assert.equal(await page.locator('#oktiTextForm').isVisible(),true);
assert.equal(await page.evaluate(()=>document.activeElement.id),'oktiTextInput');
assert.equal(await page.locator('#oktiTextForm .okti-text-label').isVisible(),false);
assert.equal(await page.locator('#oktiTextForm .okti-text-manual').isVisible(),false);
assert.equal(await page.locator('#oktiTextForm header').isVisible(),false);
assert.equal(await page.locator('#oktiTextForm footer').isVisible(),false);
assert.equal(await page.locator('#oktiTextInput').getAttribute('placeholder'),null);
assert.deepEqual(await page.locator('#oktiTextInput').evaluate(el=>[getComputedStyle(el).borderTopWidth,getComputedStyle(el).backgroundColor]),['0px','rgba(0, 0, 0, 0)']);
await page.keyboard.press('Escape');assert.equal(await page.locator('#oktiTextComposer').isVisible(),false);
if(width===390){
 if(process.env.OKTI_MOCK_BLOB_STORAGE==='1'){
  // Headless Linux WebKit in the test runner can stall on IndexedDB blob writes.
  // Route the actual controls through the note flow with byte storage stubbed.
  await page.evaluate(()=>{
   const blobs=new Map();
   saveVoiceMemo=async(id,blob)=>{blobs.set(id,blob)};
   loadVoiceMemo=async id=>blobs.get(id)||null;
  });
 }
 await page.evaluate(()=>{
  $('photoNoteLocation').checked=false;
  window.photoRequests=0;$('photoNoteInput').addEventListener('click',event=>{window.photoRequests++;event.preventDefault()});
  tasks[0].attachments=[{id:'old-audio',type:'audio',name:'Archiwalne nagranie'}];
  openEventActions(tasks[0]);
 });
 await page.locator('#eventModal #actionPeople').tap();
 await page.locator('#eventPeopleModal').waitFor();
 await page.locator('#closeEventPeople').tap();
 assert.equal(await page.evaluate(()=>document.activeElement.id),'actionPeople');
 await page.locator('#eventModal #octiEventMedia audio').waitFor({state:'attached'});
 const eventAdd=page.locator('#eventModal .phone-add-slot');
 await eventAdd.tap();
 await page.locator('#eventModal #phoneAddActions [data-action=camera]').tap();
 assert.equal(await page.evaluate(()=>window.photoRequests),1);
 assert.equal(await page.locator('#eventModal').isVisible(),false);
 await page.locator('#photoNoteInput').setInputFiles({name:'proba.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')});
 await page.locator('#ideaModal').waitFor();
 assert.deepEqual(await page.evaluate(()=>({attachment:activeIdea.attachments[0].name,existing:tasks[0].attachments.map(item=>item.id)})),{attachment:'proba.png',existing:['old-audio']});
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>({getTracks:()=>[{stop(){}}]})}});
  window.MediaRecorder=class{
   static isTypeSupported(){return true}
   start(){this.state='recording'}
   stop(){this.state='inactive';this.ondataavailable({data:new Blob(['mock audio'],{type:'audio/mp4'})});this.onstop()}
  };
 });
 await page.locator('#ideaModal .phone-add-slot').tap();
 await page.locator('#ideaModal #phoneAddActions [data-action=recorder]').tap();
 await page.waitForFunction(()=>memoSession?.mode==='recording');
 await page.locator('#memoToolsSave').tap();
 await page.waitForFunction(()=>ideas.some(note=>note.entryType==='voice'&&note.voiceMemoId));
 assert.deepEqual(await page.evaluate(()=>tasks[0].attachments.map(item=>item.id)),['old-audio']);
 await page.emulateMedia({reducedMotion:'no-preference'});
 await add.tap();
 const actionButtons=page.locator('#phoneAddActions>button');
 await page.evaluate(()=>{
  window.dockFlights=[...document.querySelectorAll('#phoneAddActions>button')].map(button=>button.getAnimations()[0]);
  for(const flight of window.dockFlights)flight.pause();
 });
 async function seekActions(time){
  await page.evaluate(async time=>{
   for(const flight of window.dockFlights)flight.currentTime=time;
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  },time);
 }
 const actionCenters=()=>actionButtons.evaluateAll(nodes=>nodes.map(el=>{const b=el.getBoundingClientRect();return b.y+b.height/2;}));
 await seekActions(300);
 assert.equal(await actionButtons.nth(0).isVisible(),true,'keyboard begins first');
 assert.equal(await actionButtons.nth(1).isVisible(),false,'camera waits until the first bubble has moved');
 assert.equal(await actionButtons.nth(2).isVisible(),false,'recorder waits for the second bubble');
 const plusBox=await add.boundingBox(),plusY=plusBox.y+plusBox.height/2;
 await seekActions(340);
 let centers=await actionCenters();
 assert.ok(Math.abs(centers[1]-centers[0])<.5,'camera starts at the moving keyboard, not at the plus');
 assert.ok(plusY-centers[1]>20,'the second birth point has already left the plus');
 await seekActions(680);
 centers=await actionCenters();
 assert.ok(Math.abs(centers[2]-centers[1])<.5,'recorder starts at the moving camera');
 assert.ok(plusY-centers[2]>80,'the third birth point is above the first bubble');
 assert.equal(await page.evaluate(()=>window.dockFlights[0].effect.getTiming().duration),1360,'complete chain takes 1.36s');
 await seekActions(1360);
 await page.evaluate(()=>{for(const flight of window.dockFlights)flight.finish();});
 await page.waitForFunction(()=>!document.querySelector('[data-action=recorder]').disabled);
 const aligned=await actionButtons.evaluateAll(nodes=>nodes.map(el=>{const b=el.getBoundingClientRect();return b.x+b.width/2;}));
 assert.ok(aligned.every(x=>Math.abs(x-plusBox.x-plusBox.width/2)<.5),'normal-motion flights finish on the plus axis');
 if(out)await page.screenshot({path:out+'/Okti-33.482-menu-animowane.png'});
 // Reversing an unfinished collapse keeps visible bubbles and actual menu state in sync.
 await add.tap();await page.waitForTimeout(150);await add.tap();
 await page.waitForFunction(()=>!document.querySelector('[data-action=recorder]').disabled);
 assert.equal(await add.getAttribute('aria-expanded'),'true');
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>document.querySelector('#phoneAddActions').hidden);
 assert.equal(await actionButtons.evaluateAll(nodes=>nodes.filter(el=>!el.disabled).length),0);
 const from=(await lens.boundingBox()).x;
 await page.evaluate(()=>{
  const lens=document.querySelector('.phone-nav-glass');
  window.watchLensMove=new Promise(resolve=>{
   const begin=performance.now();const tick=()=>{
    if(lens.getAnimations().some(a=>a.playState==='running'))resolve(true);
    else if(performance.now()-begin>2400)resolve(false);
    else requestAnimationFrame(tick);
   };tick();
  });
 });
 await bar.getByRole('button',{name:'Wpisy',exact:true}).tap();
 assert.equal(await page.evaluate(()=>window.watchLensMove),true);
 await page.waitForFunction(()=>!document.querySelector('.phone-nav-glass').getAnimations().length);
 const to=(await lens.boundingBox()).x;
 assert.ok(to-from>150,{from,to});assert.equal(await lens.count(),1);
 if(out)await page.screenshot({path:out+'/Okti - kropla na Wpisach.png',clip:{x:0,y:Math.floor(initial.y)-8,width,height:844-Math.floor(initial.y)+8}});
}
await page.getByRole('button',{name:'Ustawienia',exact:true}).tap();
const settings=page.locator('#phoneSettingsModal[open]');await settings.waitFor();
assert.equal(await settings.getAttribute('data-settings-origin'),'top');
const panel=await settings.locator('.phone-settings-sheet').boundingBox();
assert.ok(panel.y>0&&panel.y<100);
await settings.locator('header button').tap();await settings.waitFor({state:'hidden'});
await page.evaluate(()=>{
 window.mediaClicks=[];
 for(const id of ['recordMemo','createPhotoNote']){
  const target=document.getElementById(id);
  target.addEventListener('click',e=>{window.mediaClicks.push(id);e.stopImmediatePropagation();},true);
 }
});
for(const label of ['Dyktafon','Aparat']){
 await add.tap();await page.locator('#phoneAddActions').getByRole('button',{name:label,exact:true}).tap();
}
assert.deepEqual(await page.evaluate(()=>window.mediaClicks),['recordMemo','createPhotoNote']);
async function verifyUnifiedDock(host,selected){
 const nav=host.getByRole('navigation',{name:'Główna nawigacja'});
 assert.equal(await page.locator('.phone-bottom-bar:visible').count(),1);
 assert.equal(await nav.locator('.phone-nav-glass').count(),1);
 assert.equal(await nav.locator('#phoneSettingsButton:visible').count(),0,'no legacy gear in the dock');
 const controls=await nav.locator(':scope > button:visible').evaluateAll(nodes=>nodes.map(node=>node.id||node.getAttribute('aria-label')));
 assert.deepEqual(controls,['phoneCalendar','phoneTasks','phoneShopping','phoneEntries','Dodaj']);
 assert.deepEqual(await nav.locator('.phone-dock-label').evaluateAll(nodes=>nodes.map(el=>[el.clientWidth,el.clientHeight])),[[1,1],[1,1],[1,1],[1,1]]);
 assert.equal(await nav.locator('.phone-nav-icon>svg:visible').count(),4,'one visible icon per tab');
 assert.equal(await nav.locator('button.active').getAttribute('id'),selected);
 await nav.locator('.phone-nav-glass').evaluate(async el=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  await Promise.allSettled(el.getAnimations().map(animation=>animation.finished));
 });
 const mark=await nav.locator('.phone-nav-glass').boundingBox();
 const active=await nav.locator('#'+selected).boundingBox();
 assert.ok(Math.abs((mark.x+mark.width/2)-(active.x+active.width/2))<2,'lens centered under selected tab');
 return nav;
}
await bar.getByRole('button',{name:'Zadania',exact:true}).tap();
await page.locator('#taskBoardDialog[open]').waitFor();
await verifyUnifiedDock(page,'phoneTasks');
await page.locator('#phoneCalendar').tap();
await page.locator('#taskBoardDialog[open]').waitFor({state:'hidden'});
await verifyUnifiedDock(page,'phoneCalendar');
await page.locator('#phoneEntries').tap();
await page.waitForFunction(()=>document.querySelector('.phone-nav-glass').getAnimations().length===0);
const entriesNav=await verifyUnifiedDock(page,'phoneEntries');
await entriesNav.getByRole('button',{name:'Dodaj',exact:true}).tap();
await entriesNav.getByRole('button',{name:'Klawiatura',exact:true}).tap();
const entriesGlass=page.locator('#oktiTextComposer.is-glass-preview');
await entriesGlass.waitFor();
assert.match(await entriesGlass.innerText(),/GREETINGS PROFESSOR FALKEN\s*:\)\s*Dzień dobry, Robercie\.\s*Czym mogę Ci pomóc\?/);
assert.equal(await page.locator('#oktiTextInput').isVisible(),true);
assert.equal(await page.evaluate(()=>document.activeElement.id),'oktiTextInput');
assert.match(await page.locator('#oktiTextForm').evaluate(el=>getComputedStyle(el).fontFamily),/Okti Terminal/);
assert.equal(await entriesGlass.locator('.action-card').evaluate(el=>getComputedStyle(el).backdropFilter),'none');
assert.equal(await entriesGlass.locator('.okti-terminal-input-mirror').count(),1);
assert.equal(await entriesGlass.evaluate(el=>el.parentElement===document.body),true);
assert.equal(await page.locator('#ideasView').isVisible(),true,'notes remain underneath the glass');
const raisedPane=await entriesGlass.locator('.action-card').boundingBox();
assert.ok(raisedPane.y<844*.2,'pane leaves the lower screen for the future keyboard');
if(width===390&&out)await page.screenshot({path:out+'/glass-entries.png'});
await page.touchscreen.tap(5,5);
assert.equal(await entriesGlass.isVisible(),false);
await page.locator('#phoneShopping').tap();
const owner=page.locator('#ownerPaperDialog[open]');
await owner.waitFor();
await page.waitForFunction(()=>document.querySelector('.phone-nav-glass').getAnimations().length===0);
const onPaper=await verifyUnifiedDock(owner,'phoneShopping');
assert.equal(await owner.locator('#phoneSettingsButton').isVisible(),true,'shopping settings still accessible above paper');
assert.equal(await page.locator('.app>.phone-top-settings').isVisible(),false,'no header gear showing through the paper backdrop');
assert.equal(await page.locator('.app>.voice-area').isVisible(),false,'no octopus showing through the paper backdrop');
await owner.locator('iframe[data-paper-ready]').waitFor();
if(width===390&&out){
 await owner.frameLocator('iframe').getByRole('heading',{name:'Główna lista'}).waitFor();
 await owner.frameLocator('iframe').locator('#deck').evaluate(async el=>{
  await Promise.allSettled(el.getAnimations({subtree:true}).filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished));
 });
 await page.screenshot({path:out+'/Okti 33.468 - Zakupy.png'});
}
await owner.locator('#phoneSettingsButton').tap();
const listSettings=page.locator('#phoneSettingsModal[open]');
await listSettings.waitFor();
await page.locator('#phoneSettingsModal[data-settings-motion=open]').waitFor();
await verifyUnifiedDock(listSettings,'phoneShopping');
await listSettings.locator('#phoneSettingsButton').tap();
await listSettings.waitFor({state:'hidden'});
await onPaper.getByRole('button',{name:'Dodaj',exact:true}).tap();
await onPaper.getByRole('button',{name:'Klawiatura',exact:true}).tap();
await page.locator('#oktiTextComposer.is-glass-preview').waitFor();
assert.equal(await page.locator('#oktiTextForm').isVisible(),true);
assert.equal(await page.evaluate(()=>document.activeElement.id),'oktiTextInput');
assert.equal(await owner.count(),1,'shopping stays open underneath the glass');
assert.equal(await page.locator('#oktiTextComposer').evaluate(el=>el.parentElement.id),'ownerPaperDialog');
assert.match(await page.locator('#oktiTextComposer').innerText(),/GREETINGS PROFESSOR FALKEN\s*:\)\s*Dzień dobry, Robercie\.\s*Czym mogę Ci pomóc\?/);
const shoppingPane=await page.locator('#oktiTextComposer .action-card').boundingBox();
assert.ok(Math.abs(shoppingPane.y-raisedPane.y)<1,'shopping and notes use the same raised position');
assert.equal(await page.evaluate(()=>{
 const pane=document.querySelector('#oktiTextComposer .action-card'),r=pane.getBoundingClientRect();
 return pane.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
}),true,'glass is reachable above the shopping iframe');
if(width===390&&out)await page.screenshot({path:out+'/glass-shopping.png'});
await page.keyboard.press('Escape');
assert.equal(await page.locator('#oktiTextComposer').isVisible(),false);
assert.equal(await owner.count(),1,'dismissing the glass returns to shopping');
assert.equal(await page.locator('#oktiTextComposer').evaluate(el=>el.parentElement===document.body),true,'hidden glass survives shopping dialog cleanup');
assert.equal(await onPaper.getByRole('button',{name:'Dodaj',exact:true}).evaluate(el=>el===document.activeElement),true);
await page.locator('#phoneEntries').tap();
await page.locator('#phoneAddActions').waitFor({state:'hidden'});
await page.locator('.app>.phone-bottom-bar .phone-add-slot').tap();
await page.getByRole('button',{name:'Klawiatura',exact:true}).tap();
await page.locator('#oktiTextComposer.is-glass-preview').waitFor();
assert.equal(await page.locator('#oktiTextComposer').evaluate(el=>el.parentElement===document.body),true,'reopening after shopping restores the correct host');
await page.keyboard.press('Escape');
assert.deepEqual(errs,[]); console.log(width,initial,controls); await page.close();
}
await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
