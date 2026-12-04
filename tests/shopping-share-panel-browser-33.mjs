import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit} from 'playwright';
import {shoppingFixture} from './shopping-card-service-fixture.mjs';
import permissions from './permission-fixture.cjs';
const service=await shoppingFixture(),engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
const origin='https://2ntb8nys8z-max.github.io',guest='https://okti-wspolne-zakupy.oakgait2.chatgpt.site';
try{
 for(const reducedMotion of ['no-preference','reduce']){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion,serviceWorkers:'block'});
  const errors=[],creates=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===guest){
    if(url.pathname==='/shopping/create')creates.push(JSON.parse(req.postData()));
    const response=await service.fetch(new Request(url,{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}));
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
   }
   if(url.protocol==='data:'||url.protocol==='blob:')return route.continue();
   if(url.origin===origin)return route.fulfill({path:path.resolve(url.pathname.slice('/Moj-planer/'.length)||'index.html')});
   return route.fulfill({json:{}});
  });
  await page.goto(origin+'/Moj-planer/');await permissions.dismissInitialPermissions(page);
  await page.evaluate(async()=>{const card=await ownerShoppingCards.create('Wyjazd testowy',[]);openOwnerPaper(card.id);});
  const handle=await page.locator('#ownerPaperDialog iframe').elementHandle(),frame=await handle.contentFrame();
  await frame.waitForFunction(()=>window.frameElement.dataset.paperReady!==undefined&&!motion.length);
  const share=frame.locator('#share'),panel=page.locator('#shoppingCardPanel'),modal=page.locator('#phoneSettingsModal');
  const send=panel.getByRole('button',{name:'Udostępnij',exact:true});
  const baseNodes=await modal.locator('*').count();
  for(let cycle=0;cycle<10;cycle++){
   await share.tap();await send.waitFor();
   await page.waitForFunction(()=>document.getElementById('phoneSettingsModal').dataset.settingsMotion==='open');
   assert.equal(await panel.evaluate(el=>el.closest('dialog').id),'phoneSettingsModal');
   assert.ok(await handle.evaluate(el=>el.isConnected),'same iframe stays mounted');
   assert.ok(await page.locator('#shoppingModal').isHidden());
   const bounds=await modal.locator('.phone-settings-sheet').boundingBox();assert.ok(bounds.x<=24&&bounds.width<=310);
   if(cycle===0&&reducedMotion==='no-preference')await page.screenshot({path:'/tmp/okti-share-panel.png'});
   await panel.getByRole('button',{name:'Anuluj',exact:true}).tap();
   assert.equal(await modal.evaluate(el=>el.open),false);
   assert.equal(await modal.locator('*').count(),baseNodes,'cancel restores the host without accumulating DOM');
   assert.equal(await page.locator('#shoppingCardPanel').count(),1);
  }
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Fresh tap required','NotAllowedError');}}));
  await share.tap();await panel.getByLabel('Mniej osób').tap();await send.tap();
  await panel.getByRole('button',{name:'Kopiuj link'}).waitFor();
  assert.equal(creates.length,1);assert.equal(creates[0].seats,2);
  assert.ok(await panel.getByLabel('Link do tej listy').isHidden(),'fresh-tap retry does not introduce a mandatory link step');
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Cancelled','AbortError');}}));
  await send.tap();await panel.waitFor({state:'hidden'});
  assert.ok(await handle.evaluate(el=>el.isConnected));
  assert.equal(await page.evaluate(()=>shoppingPaperMotion),null);
  assert.equal(await frame.locator('#noteMount').isHidden(),true,'cancellation does not record a completed share');
  await page.evaluate(()=>{
   window.shareCalls=0;
   Object.defineProperty(navigator,'share',{configurable:true,value:()=>{shareCalls++;return new Promise(resolve=>window.completeShare=resolve);}});
  });
  await share.tap();await send.tap();await page.waitForFunction(()=>window.completeShare);
  await send.dispatchEvent('click');
  assert.equal(await page.evaluate(()=>shareCalls),1,'double tap opens only one native share');
  assert.equal(creates.length,1,'retry uses the same prepared invitation');
  await page.evaluate(()=>completeShare());
  if(reducedMotion==='no-preference'){
   await page.waitForFunction(()=>shoppingPaperMotion?.source&&shoppingPaperMotion.snapshot&&shoppingPaperMotion.progress>.5);
   assert.equal(await page.locator('#ownerPaperDialog .shopping-paper-canvas').count(),1);
   assert.equal(await page.evaluate(()=>shoppingPaperMotion.snapshot.includesData),true);
   assert.ok(await page.locator('#shoppingModal').isHidden());
   await page.screenshot({path:process.env.SHOPPING_PLANE_SCREENSHOT||'/tmp/okti-share-plane.png'});
   await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}));
   const paused=await page.evaluate(()=>shoppingPaperMotion.progress);await page.waitForTimeout(300);
   assert.equal(await page.evaluate(()=>shoppingPaperMotion.progress),paused,'flight waits while the share target is in the foreground');
   await page.evaluate(()=>delete document.hidden);
  }
  await page.waitForFunction(()=>!document.getElementById('ownerPaperDialog').open&&!shoppingPaperMotion);
  assert.equal(await page.locator('.shopping-paper-canvas,.settings-grow-glass').count(),0,'temporary surfaces are removed');
  assert.equal(await page.locator('#ownerPaperDialog iframe').count(),0);
  assert.equal(await page.locator('.app .phone-bottom-bar').count(),1);
  assert.deepEqual(errors,[]);
  await page.close();console.log('Left share panel: 10 cancels, same iframe, seat selection, native retry/cancel, double tap, original plane, background pause and cleanup passed: '+reducedMotion);
 }
}finally{await browser.close();await service.close();}
