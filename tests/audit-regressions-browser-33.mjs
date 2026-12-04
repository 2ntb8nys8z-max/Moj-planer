import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit} from 'playwright';
import {shoppingFixture} from './shopping-card-service-fixture.mjs';
import permissions from './permission-fixture.cjs';
const service=await shoppingFixture();
const engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
const origin='https://2ntb8nys8z-max.github.io',guest='https://okti-wspolne-zakupy.oakgait2.chatgpt.site';
let loseReply=false, lostId;
const requests=[];
page.on('request',req=>requests.push(req.url()));
await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.protocol==='blob:'||url.protocol==='data:')return route.continue();
  if(url.origin===guest){
    const result=await service.fetch(new Request(url,{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}));
    if(loseReply&&url.pathname==='/shopping/edit'){
      loseReply=false;lostId=JSON.parse(req.postData()).change.id;
      return route.abort('failed'); // Real SQLite commit succeeded. Lose only its response.
    }
    return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
  }
  if(url.origin===origin)return route.fulfill({path:path.resolve(url.pathname.slice('/Moj-planer/'.length)||'index.html')});
  return route.fulfill({json:{}});
});
await page.addInitScript(()=>{
  if(window===window.parent)return;
  window.runningPaperSeeks=0;
  const time=Object.getOwnPropertyDescriptor(Animation.prototype,'currentTime');
  Object.defineProperty(Animation.prototype,'currentTime',{...time,set(value){
    if(this.playState==='running'&&this.effect?.target?.closest('#deck'))runningPaperSeeks++;
    time.set.call(this,value);
  }});
});
try{
  await page.goto(origin+'/Moj-planer/');await permissions.dismissInitialPermissions(page);
  assert.equal(await page.locator('#ideasList .idea').count(),0,'hidden journal has no cards on startup');
  await page.evaluate(()=>{for(let i=0;i<100;i++)ideas.push(normalizeIdea({id:'audit-'+i,text:'Notatka '+i}));saveIdeas();renderAll();});
  assert.equal(await page.locator('#ideasList .idea').count(),0,'hidden journal is not built after saving entries');
  await page.evaluate(()=>showView('ideas'));
  assert.equal(await page.locator('#ideasList .idea').count(),100,'journal builds current entries when opened');
  await page.evaluate(()=>showView('day'));
  assert.ok(!requests.some(url=>url.includes('octi-water-glass.webp')),'invisible glass texture is never requested');
  const id=await page.evaluate(async()=>{
    const c=await ownerShoppingCards.create('Audyt',[]);
    const owner=crypto.randomUUID(),invite=crypto.randomUUID();
    await fetch('https://okti-wspolne-zakupy.oakgait2.chatgpt.site/shopping/create',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+owner},body:JSON.stringify({id:c.id,invite,seats:2,title:c.title,items:[]})});
    await new Promise((resolve,reject)=>{const r=indexedDB.open('okti-shopping-cards-v1:'+shoppingPrivatePrefix,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('cards','readwrite');tx.objectStore('cards').put({...c,share:{owner,invite,ready:true,revision:1,members:[]}});tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>reject(tx.error)};r.onerror=()=>reject(r.error)});
    return c.id;
  });
  loseReply=true;
  assert.equal(await page.evaluate(async id=>{try{await ownerShoppingCards.changeProduct(id,{type:'add',id:crypto.randomUUID(),text:'Mleko'});return false}catch{return true}},id),true);
  await page.reload();await permissions.dismissInitialPermissions(page);
  const afterRetry=await page.evaluate(id=>ownerShoppingCards.changeProduct(id,{type:'add',id:crypto.randomUUID(),text:'Mleko'}),id);
  assert.equal(afterRetry.items.length,1,'retry after reload does not duplicate committed product');
  assert.equal(afterRetry.items[0].id,lostId,'operation identity survives reload');
  assert.ok(!afterRetry.pendingProductAdds,'confirmed operation is cleared');
  const afterNew=await page.evaluate(id=>ownerShoppingCards.changeProduct(id,{type:'add',id:crypto.randomUUID(),text:'Mleko'}),id);
  assert.equal(afterNew.items.length,2,'a fresh intentional add with identical text is preserved');
  const concurrent=await page.evaluate(async id=>{
    await Promise.all([0,1].map(()=>ownerShoppingCards.changeProduct(id,{type:'add',id:crypto.randomUUID(),text:'Jabłka'})));
    return ownerShoppingCards.refresh(id);
  },id);
  assert.equal(concurrent.items.filter(item=>item.text==='Jabłka').length,2,'independent concurrent adds retain separate IDs');
  const privateCard=await page.evaluate(async()=>{const c=await ownerShoppingCards.create('Prywatny test',[]),change={type:'add',id:crypto.randomUUID(),text:'Chleb'};await ownerShoppingCards.changeProduct(c.id,change);return ownerShoppingCards.changeProduct(c.id,change)});
  assert.equal(privateCard.items.length,1,'local retry is idempotent too');
  for(let cycle=0;cycle<10;cycle++){
    await page.evaluate(()=>oktiTaskBoard.open());
    const taskFrame=await (await page.locator('#taskBoardDialog iframe').elementHandle()).contentFrame();
    await taskFrame.waitForFunction(()=>typeof taskCelebration!=='undefined');
    await page.evaluate(()=>window.oktiCorkPopBytes);
    await page.evaluate(()=>oktiTaskBoard.close());
  }
  assert.equal(requests.filter(url=>url.includes('cork-pop.wav')).length,1,'10 task visits share one sound download');
  assert.equal(await page.locator('#taskBoardDialog iframe').count(),0,'task iframe is released');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>openOwnerPaper());
  await page.locator('#ownerPaperDialog iframe[data-paper-ready]').waitFor();
  const paperFrame=await (await page.locator('#ownerPaperDialog iframe').elementHandle()).contentFrame();
  await page.waitForTimeout(120);
  assert.equal(await paperFrame.evaluate(()=>runningPaperSeeks),0,'the running flight has one clock and is not repeatedly sought by a competing JS loop');
  const flight=await paperFrame.evaluate(()=>{
    const face=document.querySelector('.curved-paper-face');
    const animations=document.getAnimations();
    for(const animation of animations){animation.pause();animation.currentTime=380;}
    return {printed:!!face?.querySelector('canvas'),elements:document.querySelectorAll('#deck *').length,animations:animations.length};
  });
  assert.ok(flight.printed,'opening uses the printed curved texture');
  assert.equal(await paperFrame.evaluate(()=>{
    const strips=[...document.querySelector('.curved-paper-face').children];
    return strips.length===12&&strips.every(strip=>{
      const frames=strip.getAnimations()[0].effect.getKeyframes();
      return frames.length>=60&&frames.every(frame=>!frame.easing.includes('steps'));
    });
  }),true,'curvature uses continuously interpolated geometry rather than a stepped filmstrip');
  assert.ok(flight.elements<700&&flight.animations<45,'opening avoids cloned text in dozens of strips '+JSON.stringify(flight));
  if(process.env.PLANNER_AUDIT_SCREENSHOT)await page.screenshot({path:process.env.PLANNER_AUDIT_SCREENSHOT});
  await page.evaluate(()=>exitOwnerPaper());
  await page.emulateMedia({reducedMotion:'reduce'});
  for(let cycle=0;cycle<10;cycle++){
    await page.evaluate(()=>openOwnerPaper());
    await page.locator('#ownerPaperDialog iframe[data-paper-ready]').waitFor();
    await page.evaluate(()=>exitOwnerPaper());
  }
  assert.equal(await page.locator('#ownerPaperDialog iframe').count(),0,'shopping iframe is released after 10 visits');
  await page.clock.install();
  await page.evaluate(()=>startTimer(2,null,true));
  await page.clock.fastForward(181000);
  assert.equal(await page.evaluate(()=>interval),null,'legacy timer expires by wall time after throttled interval');
  assert.equal(await page.evaluate(()=>timer),300,'completed timer resets once');
  console.log('Audit regressions: deferred journal, invisible texture, committed-but-lost response across reload, intentional duplicate and local retry passed. Real local service and SQLite, synthetic records.');
}finally{await browser.close();await service.close();}
