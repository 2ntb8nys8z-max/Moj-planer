import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {shoppingFixture} from './shopping-card-service-fixture.mjs';
const service=await shoppingFixture(),engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
const origin='https://okti-wspolne-zakupy.oakgait2.chatgpt.site',owner=crypto.randomUUID(),id=crypto.randomUUID(),invite=crypto.randomUUID(),actor=crypto.randomUUID();
async function api(action,body={},key=owner){const r=await service.fetch(new Request(origin+'/shopping/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify({id,...body})}));const data=await r.json();assert.equal(r.status,200,JSON.stringify(data));return data;}
try{
 await api('create',{invite,seats:2,title:'Kasowanie',items:[{id:crypto.randomUUID(),text:'Produkt właściciela',done:false}]});
 await api('join',{invite,actor,nick:'Zosia'},null);
 await api('add',{actor,text:'Mój produkt',itemId:crypto.randomUUID()},null);
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'}),errors=[];
 let fail=false,calls=0;
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.fulfill({json:{}});
  if(url.pathname==='/shopping/remove'){calls++;if(fail)return route.fulfill({status:503,json:{error:'Próba bez połączenia'}});}
  const r=await service.fetch(new Request(url,{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}));
  return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:Buffer.from(await r.arrayBuffer())});
 });
 await page.addInitScript(({id,actor})=>{localStorage.setItem('okti:uczestnik:'+id,JSON.stringify({actor,nick:'Zosia'}));},{id,actor});
 await page.goto(origin+'/#'+new URLSearchParams({lista:id,zaproszenie:invite}));
 await page.waitForFunction(()=>revision>0&&!arriving&&!document.documentElement.classList.contains('arrival-wait'));
 assert.equal(await page.locator('.shopping-item-options,.shopping-item-trash').count(),0,'old guest menu is absent');
 const row=page.locator('.paper-product').filter({hasText:'Mój produkt'}),name=row.locator('.item-name');
 assert.equal(await page.locator('.paper-product').filter({hasText:'Produkt właściciela'}).count(),0,'owner product has no guest deletion surface');
 const at=await name.boundingBox();await page.mouse.move(at.x+8,at.y+8);await page.mouse.down();
 await page.waitForTimeout(600);await row.locator('.paper-bin').waitFor();
 assert.equal(await row.locator('.item').getAttribute('aria-pressed'),'false');
 assert.equal(await row.evaluate(el=>el.classList.contains('has-bin')),true);
 assert.equal(await row.locator('.bin-mouth,.bin-lid,.bin-arrow').count(),3,'same bin artwork as owner');
 await page.mouse.up();assert.equal(calls,0,'releasing the hold does not delete or buy');
 await page.locator('#listTitle').tap();assert.equal(await row.locator('.paper-bin').count(),0);
 await row.focus();await row.press('Delete');await row.press('Escape');assert.equal(await row.locator('.paper-bin').count(),0);
 fail=true;await row.press('Delete');await row.getByRole('button',{name:'Usuń produkt: Mój produkt',exact:true}).tap();
 await page.locator('#status').getByText('Próba bez połączenia').waitFor();
 assert.equal(await row.count(),1,'failed write leaves the product and bin available');
 assert.ok((await api('read',{actor},null)).rows.some(row=>row.text==='Mój produkt'));
 fail=false;await row.getByRole('button',{name:'Usuń produkt: Mój produkt',exact:true}).tap();
 await page.waitForFunction(()=>document.querySelector('.paper-product.removing .name')?.getAnimations().some(a=>a.effect.getTiming().duration===380));
 await row.locator('.name').evaluate(el=>{
  const animation=el.getAnimations().find(a=>a.effect.getTiming().duration===380);
  if(!animation)throw Error('missing shared 380ms flight into the bin');
 });
 await row.waitFor({state:'detached'});
 assert.equal(calls,2,'each deliberate bin confirmation issues one write');
 assert.equal((await api('read',{actor},null)).rows.some(row=>row.text==='Mój produkt'),false);
 assert.equal(await page.locator('.paper-bin,.hold-switch').count(),0);
 assert.deepEqual(errors,[]);
 console.log('Guest removal: owner bin/marker, 500ms hold, release suppression, outside/Escape cancel, existing permissions, failed-write retry, shared 380ms flight and cleanup passed.');
}finally{await browser.close();await service.close();}
