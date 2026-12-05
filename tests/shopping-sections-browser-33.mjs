import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit} from 'playwright';
import permissions from './permission-fixture.cjs';
import {shoppingFixture} from './shopping-card-service-fixture.mjs';
const engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{}),service=await shoppingFixture();
const guest='https://okti-wspolne-zakupy.oakgait2.chatgpt.site',owner=crypto.randomUUID(),id=crypto.randomUUID(),invite=crypto.randomUUID(),actor=crypto.randomUUID(),names=['Chleb','Mleko','Pomidory'];
async function api(action,body={},key=owner){const r=await service.fetch(new Request(guest+'/shopping/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify({id,...body})}));const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d;}
async function check(scope,pending,bought){
 assert.equal(await scope.locator('#pendingHeading').isVisible(),pending>0);
 assert.equal(await scope.locator('#pendingCount').textContent(),pending?'('+pending+')':'');
 assert.equal(await scope.locator('#finished').isVisible(),bought>0);
 assert.equal(await scope.locator('#count').textContent(),bought?'('+bought+')':'');
 assert.equal(await scope.locator('.section-heading').filter({hasText:/\(0\)/}).count(),0);
 if(pending&&bought){
  const styles=await scope.locator('.section-heading').evaluateAll(heads=>heads.map(el=>{const s=getComputedStyle(el);return [s.color,s.fontFamily,s.fontSize,s.fontWeight,s.borderBottomColor,s.borderBottomWidth];}));
  assert.deepEqual(styles[0],styles[1],'the headings share blue ink, font and underline');
  assert.equal(await scope.locator('#pendingCount').evaluate(el=>getComputedStyle(el).font===getComputedStyle(el.parentElement).font),true,'counts use the handwritten heading font');
 }
}
async function typography(scope,selectors){
 return scope.locator(selectors.join(',')).evaluateAll((nodes,order)=>order.map(selector=>{
  const style=getComputedStyle(nodes.find(node=>node.matches(selector)));
  return [style.fontFamily,style.fontSize,style.fontWeight,style.fontStyle,style.lineHeight];
 }),selectors);
}
const commonType=['#pendingHeading > span','#pendingCount','.note-count > span','.note-first'];
const ownerType=['#title','#rows .name','#sheet #add',...commonType];
const guestType=['#listTitle','#pending .item-name','#openAddProduct > span',...commonType];
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin===guest){const r=await service.fetch(new Request(u,{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}));return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:Buffer.from(await r.arrayBuffer())});}
  if(u.origin==='https://planner.test')return route.fulfill({path:path.resolve(u.pathname.slice(1)||'index.html')});
  return route.fulfill({json:{}});
 });
 await page.goto('https://planner.test/');await permissions.dismissInitialPermissions(page);
 await page.evaluate(names=>{
  const authors=['Robert','Zosia','Zuzia'];
  const list={id:'headers',shared:true,invitationShared:true,title:'Dom i ogród',
   members:[{id:'zo',nick:'Zosia'},{id:'zu',nick:'Zuzia'}],
   items:names.map((text,id)=>({id:String(id),text,done:false,authorName:authors[id],canUndo:true}))};
  ownerPaperData={...ownerPaperData,list:async()=>structuredClone([list]),activate(){},refresh:async()=>{},change:async(id,change)=>{const item=list.items.find(i=>i.id===change.id);item.done=change.done;item.by=change.done?'Robert':'';return change.id;}};
  openOwnerPaper('headers');
 },names);
 const frame=await(await page.locator('#ownerPaperDialog iframe').elementHandle()).contentFrame();
 await frame.waitForFunction(()=>window.frameElement.dataset.paperReady!==undefined&&!motion.length);
 const ownerTypography=[];
 await frame.evaluate(()=>document.fonts.ready);
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  const guestWidth=await frame.evaluate(()=>innerWidth);
  ownerTypography.push([guestWidth,await typography(frame,ownerType)]);
 }
 await page.setViewportSize({width:390,height:844});
 const before=await frame.locator('#sheet').evaluate(el=>({width:el.offsetWidth,height:el.offsetHeight}));
 await check(frame,3,0);
 const ownerRow=(section,text)=>frame.locator('#'+section+' .row').filter({hasText:text});
 async function checkOwnerMarks(section){
  assert.equal(await frame.locator('#'+section+' .shopping-author').count(),0,'authors are absent from product rows');
 }
 for(let cycle=0;cycle<3;cycle++){
  await frame.getByRole('button',{name:'Ustawienia listy',exact:true}).click();
  const settings=page.locator('#phoneSettingsModal');
  await settings.waitFor({state:'visible'});
  assert.deepEqual(await settings.locator('.shopping-added-products strong').allTextContents(),['Mleko','Pomidory']);
  assert.deepEqual(await settings.locator('.shopping-added-products li span').allTextContents(),['Dodane przez: Zosia','Dodane przez: Zuzia']);
  assert.equal(await settings.locator('.shopping-added-products').count(),1);
  assert.equal(await settings.locator('.shopping-added-products').evaluate(el=>!!(el.compareDocumentPosition(el.parentElement.querySelector('button'))&Node.DOCUMENT_POSITION_FOLLOWING)),true,'authors precede archive and close-list buttons');
  assert.equal(await settings.getByRole('button',{name:'Archiwum',exact:true}).count(),1);
  assert.equal(await settings.getByRole('button',{name:'Zamknij listę',exact:true}).count(),1);
  await page.waitForFunction(()=>document.querySelector('#phoneSettingsModal').dataset.settingsMotion==='open');
  await settings.getByRole('button',{name:'Zamknij ustawienia',exact:true}).click();
  await settings.waitFor({state:'hidden'});
 }
 await checkOwnerMarks('rows');
 assert.equal(await frame.locator('#rows .buyer').count(),0);
 let ownerPurchasedType;
 for(let i=0;i<3;i++){
  await frame.getByRole('checkbox',{name:names[i],exact:true}).check();
  await frame.waitForFunction(()=>!busy);await check(frame,2-i,i+1);
  if(i===0)ownerPurchasedType=await typography(frame,['#boughtLabel > span','#count','#bought .buyer']);
 }

 await checkOwnerMarks('bought');
 assert.deepEqual(await frame.locator('#bought .buyer').allTextContents(),['Robert','Robert','Robert']);
 assert.equal(await frame.locator('#bought .buyer .shopping-buyer-cart[aria-hidden=true]').count(),3);
 for(let i=0;i<3;i++){await frame.getByRole('checkbox',{name:names[i],exact:true}).uncheck();await frame.waitForFunction(()=>!busy);await check(frame,i+1,2-i);}
 assert.deepEqual(await frame.locator('#sheet').evaluate(el=>({width:el.offsetWidth,height:el.offsetHeight})),before);
 await api('create',{invite,seats:2,title:'Dom i ogród',items:names.map(text=>({id:crypto.randomUUID(),text,done:false}))});
 await api('join',{invite,actor,nick:'Zosia'},null);
 await page.addInitScript(({id,actor})=>localStorage.setItem('okti:uczestnik:'+id,JSON.stringify({actor,nick:'Zosia'})),{id,actor});
 await page.goto(guest+'/#'+new URLSearchParams({lista:id,zaproszenie:invite}));
 await page.waitForFunction(()=>revision>0&&!arriving&&!document.documentElement.classList.contains('arrival-wait'));
 await check(page,3,0);
 for(const [width,styles] of ownerTypography){
  await page.setViewportSize({width,height:844});
  assert.deepEqual(await typography(page,guestType),styles,'owner and guest typography at '+width+'px');
 }
 await page.setViewportSize({width:390,height:844});
 const guestSize=await page.locator('main').evaluate(el=>({width:el.offsetWidth,height:el.offsetHeight}));
 const firstProduct=page.locator('#pending .item').filter({hasText:names[0]});
 const productBox=await firstProduct.boundingBox();
 const labelBox=await firstProduct.locator('.item-name').boundingBox();
 for(const x of [labelBox.x+8,productBox.x+productBox.width-5]){
  await page.touchscreen.tap(x,productBox.y+productBox.height/2);
  await page.waitForFunction(()=>!busy);
  assert.equal(await firstProduct.getAttribute('aria-pressed'),'false','product text and empty row space do not mark a purchase');
 }
 for(let i=0;i<3;i++){
  const item=page.locator('#pending .item').filter({hasText:names[i]});
  if(i===2)await item.press('Enter');
  else await item.locator('.pen-box').tap();
  await page.waitForFunction(()=>!busy);await check(page,2-i,i+1);
 }
 for(let i=0;i<3;i++){
  await page.locator('#bought .item').filter({hasText:names[i]}).locator('.pen-box').tap();
  await page.waitForFunction(()=>!busy);await check(page,i+1,2-i);
 }
 assert.deepEqual(await page.locator('main').evaluate(el=>({width:el.offsetWidth,height:el.offsetHeight})),guestSize);
 assert.equal(await page.locator('#pending .shopping-author').count(),0,'owner products have no initials in the invitation');
 const added=await api('add',{actor,itemId:crypto.randomUUID(),text:'Winogrona'},null);
 await page.evaluate(()=>refresh());
 const grapes=page.locator('.item').filter({hasText:'Winogrona'});
 assert.equal(await grapes.locator('.shopping-author').count(),0);
 await api('join',{invite,actor:crypto.randomUUID(),nick:'Zuzia'},null);
 await page.evaluate(()=>refresh());
 assert.equal(await grapes.locator('.shopping-author').count(),0,'joining a participant does not add author marks');
 const key=added.rows.find(row=>row.text==='Winogrona').key;
 await api('edit',{change:{type:'mark',id:key,done:true}});
 await page.evaluate(()=>refresh());
 assert.equal(await page.locator('#bought .shopping-author').count(),0);
 assert.deepEqual(await page.locator('#bought .item em').allTextContents(),['Robert']);
 assert.deepEqual(await typography(page,['summary > span:not(.fold-marker)','#count','#bought .item em']),ownerPurchasedType,
  'owner and guest purchased heading, count and buyer typography agree');

 assert.equal(await page.locator('#bought em .shopping-buyer-cart[aria-hidden=true]').count(),1);
 await api('edit',{change:{type:'mark',id:key,done:false}});
 await page.evaluate(()=>refresh());
 assert.equal(await page.locator('#pending .shopping-author').count(),0);
 assert.equal(await grapes.locator('em').count(),0,'undo removes the buyer and preserves the author');
 assert.deepEqual(await page.locator('.shopping-foot button').evaluateAll(buttons=>buttons.map(b=>b.id)),['shoppingInstall','openAddProduct'],'guest footer only offers Install and Add');
 assert.equal(await page.getByRole('button',{name:/Ustawienia listy|Udostępnij|Archiwum|Zamknij listę/}).count(),0);
 assert.equal((await api('owner-read')).rows.find(row=>row.text==='Winogrona').authorName,'Zosia','author data remains available after buying and restoring');
 assert.deepEqual(errors,[]);
 console.log('Owner and guest sections: 3/0 → 2/1 → 1/2 → 0/3 and reverse, hidden empty headings, no zeros, equal typography and stable paper size passed. Owner data simulated; guest uses real local service/SQLite.');
}finally{await browser.close();await service.close();}
