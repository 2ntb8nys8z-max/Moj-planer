const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path');
const engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
(async()=>{
 const browser=await engine.launch({headless:true,...(engine===chromium&&process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{})});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const page=await context.newPage(),requested=[],errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  let resume;
  const slow=new Promise(resolve=>{resume=resolve});
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(['blob:','data:'].includes(u.protocol))return route.continue();
   if(u.origin!=='https://planner.test')return route.abort();
   if(u.pathname.startsWith('/assets/okti-art/')){
    requested.push(u.pathname);
    if(u.pathname.includes('15-kawa'))await slow;
    if(u.pathname.includes('02-tramwaj'))return route.abort();
   }
   return route.fulfill({path:path.resolve(u.pathname.slice(1)||'index.html')});
  });
  await page.goto('https://planner.test/');
  await require('./permission-fixture.cjs').dismissInitialPermissions(page);
  await page.evaluate(()=>{
   selected=new Date('2026-12-26T12:00:00');
   tasks=['Kawa','Rower','Tramwaj','Koncert'].map((title,i)=>({id:'cold'+i,title,date:i===3?'2026-12-27':'2026-12-26',time:(10+i)+':00',endTime:(11+i)+':00'}));
   renderAll();document.querySelector('.app').inert=false;
  });
  await page.waitForFunction(()=>plannerWarmHeaders.get('rower')?.full.naturalWidth&&plannerWarmHeaders.get('kawa')?.preview.naturalWidth);
  await page.evaluate(()=>plannerWarmHeaders.get('rower').full.decode());
  assert.deepEqual([...new Set(requested)].sort(),['/assets/okti-art/02-tramwaj.webp','/assets/okti-art/14-rower.webp','/assets/okti-art/15-kawa.webp']);
  assert.ok(await page.locator('#eventModal').isHidden());
  const tile=page.locator('[data-event-id="cold0"]').first();
  await tile.scrollIntoViewIfNeeded();
  await tile.tap();
  await page.waitForFunction(()=>!$('eventModal').classList.contains('hidden')&&!OktiEventMotion.getState(),null,{timeout:5000});
  const header=page.locator('.okti-event-header-art');
  const css=await header.evaluate(n=>getComputedStyle(n).backgroundImage);
  assert.match(css,/15-kawa.webp.*data:image\/webp/);
  assert.equal(await page.evaluate(()=>plannerWarmHeaders.get('kawa').full.naturalWidth),0);
  assert.equal(await page.evaluate(()=>plannerWarmHeaders.get('kawa').full.fetchPriority),'high');
  const before=await header.boundingBox();
  if(process.env.OKTI_VISUAL)await header.screenshot({path:'/tmp/okti-slow.png'});
  resume();
  await page.evaluate(()=>plannerWarmHeaders.get('kawa').full.decode());
  assert.deepEqual(await header.boundingBox(),before);
  if(process.env.OKTI_VISUAL)await header.screenshot({path:'/tmp/okti-full.png'});
  await page.locator('#closeEvent').tap();
  await page.waitForFunction(()=>!OktiEventMotion.getState());
  await page.evaluate(()=>openEventActions(tasks[2]));
  await page.waitForFunction(()=>!OktiEventMotion.getState());
  assert.match(await header.evaluate(n=>getComputedStyle(n).backgroundImage),/02-tramwaj.webp.*data:image\/webp/);
  if(process.env.OKTI_VISUAL)await header.screenshot({path:'/tmp/okti-offline.png'});
  await page.evaluate(()=>{closeEventActions();OktiEventMotion.stop();selected=new Date('2026-12-27T12:00:00');renderDay()});
  await page.waitForFunction(()=>plannerWarmHeaders.size===1&&plannerWarmHeaders.get('koncert')?.full.naturalWidth);
  assert.deepEqual(errors,[]);
  console.log('Cold day, press priority, delayed art, failed request and day change passed.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
