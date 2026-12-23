const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const permissions=require('./permission-fixture.cjs');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    return u.origin==='https://planner.test'?r.fulfill({path:path.resolve(u.pathname.slice(1)||'index.html')}):r.fulfill({json:{}});
  });
  await page.goto('https://planner.test/');
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>{
    const items=['Chleb','Mleko','Masło','Ser'].map(text=>({id:crypto.randomUUID(),text,done:true}));
    ideas=[normalizeIdea({title:'Dom',text:'Zakupy',list:{type:'shopping',items}})];
    saveIdeas();
  });
  await page.locator('#phoneShopping').tap();
  const f=await (await page.locator('#ownerPaperDialog iframe').elementHandle()).contentFrame();
  await f.waitForFunction(()=>window.frameElement.dataset.paperReady!==undefined&&!motion.length);
  await f.locator('.shopping-finale-stamp').first().waitFor();
  await f.evaluate(()=>{
    const inputs=[...document.querySelectorAll('#bought input')];
    inputs[0].click(); inputs[1].click(); inputs[1].click();
  });
  await f.waitForFunction(()=>!busy);
  const pending=()=>f.locator('#rows .name').allTextContents();
  assert.deepEqual(await pending(),['Chleb','Mleko']);
  const box=await f.getByRole('checkbox',{name:'Masło'}).boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();await page.waitForTimeout(420);await page.mouse.up();
  await f.waitForFunction(()=>!busy);
  assert.deepEqual(await pending(),['Chleb','Mleko','Masło']);
  await page.reload();await permissions.dismissInitialPermissions(page);await page.locator('#phoneShopping').tap();
  const paper=page.frameLocator('#ownerPaperDialog iframe');
  await paper.locator('#bought .name').first().waitFor();
  assert.deepEqual(await paper.locator('#bought .name').allTextContents(),['Ser']);
  const client=await page.context().newCDPSession(page);
  async function gesture(name,dx,dy){
    const box=await paper.getByRole('checkbox',{name,exact:true}).boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    const touch=(type,points)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    await touch('touchStart',[{x,y}]);
    await touch('touchMove',[{x:x+dx,y:y+dy}]);
    await touch('touchEnd',[]);
  }
  await paper.locator('#deck:not([inert])').waitFor();
  await gesture('Ser',32,0);
  await page.waitForTimeout(600);
  assert.deepEqual(await paper.locator('#bought .name').allTextContents(),['Ser']);
  await gesture('Ser',10,1);
  await paper.locator('#rows').getByText('Ser',{exact:true}).waitFor();
  assert.equal(await paper.locator('#bought .row').count(),0);
  console.log('Rapid restore, duplicate, long press, reload and touch drift passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
