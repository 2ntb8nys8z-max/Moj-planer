const {chromium,devices}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {dismissInitialPermissions}=require('./permission-fixture.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLANNER_CHROMIUM,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 try{
 for(const reducedMotion of ['no-preference','reduce']){
 const page=await browser.newPage({...devices['iPhone 13'],viewport:{width:390,height:844},reducedMotion,permissions:['microphone'],serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  const u=new URL(r.request().url()),file=path.resolve(u.pathname==='/'?'index.html':u.pathname.slice(1));
  if(u.origin==='https://planner.test'&&fs.existsSync(file)&&fs.statSync(file).isFile())return r.fulfill({path:file});
  return r.fulfill(r.request().resourceType()==='script'?{body:'',contentType:'application/javascript'}:{json:{requiresAccess:false,protocolVersion:2,apiVersion:'2026.12.04.33.71-test'}});
 });
 await page.goto('https://planner.test/');await dismissInitialPermissions(page);await page.waitForTimeout(300);
 const plus=page.locator('.phone-add-slot'),sheet=page.locator('#phoneAddActions'),original=page.locator('.octi-dock[data-channel=main] .stage'),flight=page.locator('.okti-nav-flight,.voice-area.okti-nav-returning');
 const keys=()=>sheet.locator(':scope>button').evaluateAll(nodes=>nodes.map(n=>n.dataset.action));
 const near=(a,b)=>Math.abs(a-b)<3;
 assert.deepEqual(await keys(),['keyboard','camera','recorder']);
 const from=await original.boundingBox(),dock=await page.locator('.phone-bottom-bar').boundingBox();
 await page.locator('#phoneTasks').tap();
 await page.locator('#taskBoardDialog[open]').waitFor();
 assert.deepEqual(await keys(),['keyboard','voice']);
 if(reducedMotion==='no-preference'){
  await flight.waitFor();
  const delay=await flight.evaluate(el=>el.getAnimations()[0].effect.getTiming().delay);assert.equal(delay,500);
  const initial=await flight.boundingBox();
  assert.ok(near(initial.x+initial.width/2,from.x+from.width/2)&&near(initial.y+initial.height/2,from.y+from.height/2),'initial Okti matches the real source');
  await page.waitForTimeout(650);
  if(process.env.OKTI_NAV_SHOTS)await page.screenshot({path:'/tmp/okti529-flight.png'});
  await page.waitForFunction(()=>document.querySelector('.phone-add-slot').classList.contains('okti-arrival-glint'));
  if(process.env.OKTI_NAV_SHOTS){await page.waitForTimeout(120);await page.screenshot({path:'/tmp/okti529-glint.png'});}
  await flight.waitFor({state:'detached'});
  await page.waitForFunction(()=>!document.querySelector('.phone-add-slot').classList.contains('okti-arrival-glint'));
 }else assert.equal(await flight.count(),0);
 assert.equal(await original.isVisible(),false);
 await plus.tap();await sheet.locator('[data-action=voice]').waitFor();
 await page.waitForFunction(()=>!document.querySelector('#phoneAddActions [data-action=voice]').disabled);
 if(process.env.OKTI_NAV_SHOTS)await page.screenshot({path:'/tmp/okti529-menu.png'});
 await sheet.locator('[data-action=keyboard]').tap();
 await page.locator('#oktiTextComposer').waitFor();
 assert.equal(await page.locator('#taskBoardDialog').evaluate(el=>el.open),true);
 await page.keyboard.press('Escape');
 await plus.tap();await sheet.locator('[data-action=voice]').tap();
 await page.waitForFunction(()=>plannerRecordings.main?.mode==='recording');
 assert.equal(await original.isVisible(),true,'actual recorder becomes accessible in Tasks');
 assert.equal(await page.locator('#taskBoardDialog').evaluate(el=>el.open),true);
 await page.locator('#recordCancel').click();await page.waitForFunction(()=>!plannerRecordings.main&&!document.querySelector('.voice-area').classList.contains('okti-compact-active'));
 assert.equal(await original.isVisible(),false);
 await page.locator('#phoneCalendar').tap();
 assert.deepEqual(await keys(),['keyboard','camera','recorder']);
 await flight.waitFor({state:'detached'});assert.equal(await original.isVisible(),true);
 assert.ok(near((await page.locator('.phone-bottom-bar').boundingBox()).y,dock.y));
 await page.locator('#phoneShopping').tap();
 await page.locator('#ownerPaperDialog[open] iframe[data-paper-ready]').waitFor();
 assert.deepEqual(await keys(),['keyboard','voice']);
 await flight.waitFor({state:'detached'});
 await plus.tap();await sheet.locator('[data-action=keyboard]').tap();
 await page.locator('#ownerPaperDialog #oktiTextComposer').waitFor();await page.keyboard.press('Escape');
 await plus.tap();await sheet.locator('[data-action=voice]').tap();await page.waitForFunction(()=>plannerRecordings.main?.mode==='recording');
 assert.equal(await page.locator('#ownerPaperDialog>.voice-area').count(),1);
 assert.equal(await original.isVisible(),true);
 if(process.env.OKTI_NAV_SHOTS)await page.screenshot({path:'/tmp/okti529-shopping-voice.png'});
 await page.locator('#recordCancel').click();await page.waitForFunction(()=>!plannerRecordings.main&&!document.querySelector('#ownerPaperDialog>.voice-area'));
 // A clarification must sit in the shopping top layer, not behind its modal.
 await page.evaluate(()=>{const s=beginVoiceDialogue('main',null,null);showVoiceClarification(s,'Co dopisać do listy?')});
 await page.locator('#ownerPaperDialog #oktiDecision').waitFor();
 assert.equal(await page.locator('#oktiDecision').evaluate(el=>{const b=el.querySelector('section').getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}),true);
 await page.locator('#oktiDecision [aria-label="Zamknij pytanie"]').click();await page.waitForFunction(()=>document.getElementById('oktiDecision').parentElement===document.body);
 await page.locator('#phoneEntries').tap();await flight.waitFor({state:'detached'});
 assert.deepEqual(await keys(),['keyboard','camera','recorder']);assert.equal(await original.isVisible(),true);
 // Rapid task -> calendar -> shopping -> entries must leave one real dock and no orphan animation.
 for(const id of ['phoneTasks','phoneCalendar','phoneShopping','phoneTasks','phoneCalendar','phoneTasks','phoneEntries'])await page.locator('#'+id).tap();
 await flight.waitFor({state:'detached'});
 assert.equal(await page.locator('.octi-dock[data-channel=main]').count(),1);
 assert.equal(await page.locator('#voice').count(),1);
 assert.equal(await original.isVisible(),true);
 assert.deepEqual(await keys(),['keyboard','camera','recorder']);
 assert.deepEqual(errors,[]);
 console.log('Compact Okti navigation:',reducedMotion,'passed');await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
