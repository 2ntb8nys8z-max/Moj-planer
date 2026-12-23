import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium} from 'playwright';
import permissions from './permission-fixture.cjs';

const browser=await chromium.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
try {
  for(const reducedMotion of ['no-preference','reduce']){
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion});
    page.setDefaultTimeout(10000);
    const origin='https://planner.test';
    const rows=Array.from({length:25},(_,i)=>({id:crypto.randomUUID(),text:i?'Produkt '+i:'ryż',by:'Zosiu',done:true,canUndo:false}));
    const snapshot={rows,title:'Zakupy mamy',revision:3,completion:3,members:[],used:1};
    const gate=Promise.withResolvers(),read=Promise.withResolvers();
    const writes=[];
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===origin)return route.fulfill({path:path.resolve(url.pathname.slice(1)||'index.html')});
      const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,content-type'};
      if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
      if(url.pathname==='/shopping/owner-read'){
        read.resolve();
        await gate.promise;
        return route.fulfill({headers,json:snapshot});
      }
      if(url.pathname==='/shopping/edit'){
        writes.push(req.postDataJSON().change);
        return route.fulfill({headers,json:{...snapshot,revision:4,completion:null,rows:[{...rows[0],done:false,by:''},...rows.slice(1)]}});
      }
      return route.fulfill({headers,json:{}});
    });
    await page.goto(origin);
    await permissions.dismissInitialPermissions(page);
    await page.evaluate(async card=>{
      const db=await new Promise(resolve=>{
        const req=indexedDB.open('okti-shopping-cards-v1:'+shoppingPrivatePrefix,1);
        req.onupgradeneeded=()=>req.result.createObjectStore('cards',{keyPath:'id'});
        req.onsuccess=()=>resolve(req.result);
      });
      await new Promise(resolve=>{
        const tx=db.transaction('cards','readwrite');
        tx.objectStore('cards').put(card);
        tx.oncomplete=resolve;
      });
      db.close();
      openOwnerPaper(card.id);
    },{id:crypto.randomUUID(),createdAt:new Date().toISOString(),items:rows,share:{owner:crypto.randomUUID(),ready:true,revision:3,completion:3},title:snapshot.title});
    const frame=await (await page.locator('#ownerPaperDialog iframe').elementHandle()).contentFrame();
    await Promise.race([read.promise,page.waitForTimeout(6000).then(()=>{throw Error('Missing initial read')})]);
    if(reducedMotion==='no-preference')assert.ok(await frame.evaluate(()=>motion.length>0),'Fetch started during arrival');
    await frame.waitForFunction(()=>!motion.length);
    assert.equal(await frame.locator('#bought input:enabled').count(),25);
    await frame.locator('#bought input').first().tap();
    await frame.locator('#rows .name').first().waitFor();
    gate.resolve();
    await frame.waitForFunction(()=>!refreshing.size);
    assert.equal(writes.length,1);
    assert.equal(writes[0].id,rows[0].id);
    assert.equal(writes[0].done,false);
    assert.equal(await frame.locator('#bought input').count(),24);
    assert.deepEqual(await frame.locator('#rows .name').allTextContents(),['ryż']);
    assert.equal(await page.evaluate(async()=>(await ownerShoppingCards.storedCards())[0].share.revision),4);
    console.log(reducedMotion,'first tap persisted despite late owner-read');
    await page.close();
  }
} finally {await browser.close();}
