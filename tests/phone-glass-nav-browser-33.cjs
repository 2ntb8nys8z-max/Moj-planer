const { chromium, devices } = require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=process.env.OKTI_DOCK_SCREENSHOTS;
(async()=>{
const browser=await chromium.launch({executablePath:process.env.PLANNER_CHROMIUM||'/usr/bin/chromium', args:['--no-sandbox']});
for(const width of [320,390,430]){
const page=await browser.newPage({...devices['iPhone 13'],defaultBrowserType:'chromium',viewport:{width,height:844},deviceScaleFactor:width===390?2:1,timezoneId:'Europe/Berlin',reducedMotion:'reduce'});
const errs=[];page.on('pageerror',e=>errs.push(e.message));
await page.route('**/*',async r=>{
 const u=new URL(r.request().url()), file=path.resolve(u.pathname==='/'?'index.html':u.pathname.slice(1));
 if(u.origin==='https://planner.test'&&fs.existsSync(file)&&fs.statSync(file).isFile()){
  const types={'.html':'text/html','.js':'application/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.mp4':'video/mp4'};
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
assert.ok(844-initial.y-initial.height<=10,JSON.stringify(initial));
await page.evaluate(()=>window.scrollTo(0,350));
assert.equal((await bar.boundingBox()).y,initial.y);
await page.evaluate(()=>window.scrollTo(0,0));
const oldBubble=await page.locator('.octi-dock[data-channel=main] .action-bubble').boundingBox();
const newBubble=await add.boundingBox();
assert.deepEqual([newBubble.width,newBubble.height],[oldBubble.width,oldBubble.height]);
for (const name of [/Dzień/i,/^Zadania$/, /^Zakupy/,/^Wpisy$/]) assert.equal(await bar.getByRole('button',{name}).count(),1,String(name));
assert.deepEqual(await bar.locator('.phone-dock-label').evaluateAll(nodes=>nodes.map(el=>[el.clientWidth,el.clientHeight])),[[1,1],[1,1],[1,1],[1,1]]);
const lens=bar.locator('.phone-nav-glass');assert.equal(await lens.count(),1);
assert.deepEqual(await add.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).boxShadow,getComputedStyle(el,'::before').content]),['rgba(0, 0, 0, 0)','none','none']);
const glyph=await add.locator('.phone-add-glyph').boundingBox();
const oldGlyph=await page.locator('.octi-dock[data-channel=main] .action-mark:not(.action-travel-mark)').boundingBox();
assert.deepEqual([glyph.width,glyph.height],[oldGlyph.width,oldGlyph.height]);
assert.ok(newBubble.x+newBubble.width<initial.x+initial.width);
if(width===390&&out){
 await page.waitForTimeout(300);
 await page.screenshot({path:out+'/Okti 33.466 - ekran.png'});
 await page.screenshot({path:out+'/Okti 33.466 - ikony.png',clip:{x:0,y:Math.floor(initial.y)-8,width,height:844-Math.floor(initial.y)+8}});
}
await add.tap();await page.getByRole('button',{name:'Aparat',exact:true}).waitFor();
const controls=await page.locator('#phoneAddActions button').allTextContents();
assert.deepEqual(controls,['Klawiatura','Dyktafon','Aparat']);
if(width===390&&out){await page.waitForTimeout(180);await page.screenshot({path:out+'/Okti 33.466 - menu.png'});}
assert.equal(await lens.count(),1);
await page.keyboard.press('Escape');
assert.equal(await add.getAttribute('aria-expanded'),'false');
await add.tap();await page.getByRole('button',{name:'Klawiatura',exact:true}).tap();
await page.locator('#oktiTextForm').waitFor();
await page.keyboard.press('Escape');if(await page.locator('#oktiTextForm').isVisible())await page.getByRole('button',{name:'Zamknij pisanie do Okti'}).tap();
if(width===390){
 await page.emulateMedia({reducedMotion:'no-preference'});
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
await bar.getByRole('button',{name:'Zadania',exact:true}).tap();
await page.locator('#taskBoardDialog[open]').waitFor();
await page.locator('#phoneCalendar').tap();
await page.locator('#taskBoardDialog[open]').waitFor({state:'hidden'});
await page.locator('#phoneShopping').tap();
const owner=page.locator('#ownerPaperDialog[open]');
await owner.waitFor();
assert.equal(await owner.locator('.phone-add-slot').isVisible(),false);
assert.equal(await owner.locator('#phoneSettingsButton').isVisible(),true);
assert.deepEqual(errs,[]); console.log(width,initial,controls); await page.close();
}
await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
