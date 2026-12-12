import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium} from 'playwright';
import permissions from './permission-fixture.cjs';
const browser=await chromium.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
try {
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block',reducedMotion:'no-preference'});
 const errors=[];const remoteWrites=[];page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin==='https://planner.test')return route.fulfill({path:path.resolve(url.pathname.slice(1)||'index.html')});
   if(route.request().method()==='POST'&&url.pathname.startsWith('/shopping/'))remoteWrites.push(url.pathname);
   return route.fulfill({json:{}});
 });
 await page.goto('https://planner.test/');await permissions.dismissInitialPermissions(page);
 await page.evaluate(()=>{
  addIdea({text:'Istniejąca lista',list:{type:'shopping',items:[
    {text:'Makaron',id:'older',done:false,createdAt:'2026-12-10T12:00:00Z'},
    {text:'Historia bez czasu',id:'undated',done:false},
    {text:'Herbata',id:'done',done:true},
    ...Array.from({length:18},(_,i)=>'Produkt nr '+i)
  ]}});
  openOwnerPaper();
 });
 const paper=page.frameLocator('#ownerPaperDialog iframe');
 const button=name=>paper.getByRole('button',{name,exact:true});
 await paper.getByRole('heading',{name:'Główna lista',exact:true}).waitFor();
 const suit=paper.locator('#sheet');assert.match(await suit.evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/shopping-paper-rose-top/);
 const logo=paper.locator('#wordmark');
 await logo.waitFor();
 assert.ok(await logo.evaluate(img=>img.complete&&img.naturalWidth>0));
 assert.equal(await paper.getByText('Lista prywatna',{exact:true}).count(),0);
 if(!(await button('Utwórz nową listę').boundingBox()))throw new Error('Main create control not visible');
 const [markBox,createBox,paperBox]=await Promise.all([logo.boundingBox(),button('Utwórz nową listę').boundingBox(),suit.boundingBox()]);
 assert.ok(markBox.y-paperBox.y>26,'space above lowered title');
 assert.ok(markBox.x+markBox.width<createBox.x+1,'title and create control do not overlap');
 assert.match(await button('Utwórz nową listę').evaluate(el=>getComputedStyle(el).backgroundColor),/161, 194, 185/);
 const day=paper.locator('#rows .row').filter({hasText:'Makaron'}).locator('time');
 assert.equal(await day.textContent(),'10.12');assert.equal(await day.getAttribute('datetime'),'2026-12-10');
 assert.equal(await paper.locator('#rows .row').filter({hasText:'Historia bez czasu'}).locator('.added-date').textContent(),'–');
 assert.equal(await paper.locator('#dateHeading').textContent(),'Data dodania');
 assert.ok(await paper.locator('#share').isHidden());
 assert.equal(await paper.locator('#foot #ownerBulkBin').count(),1);
 const bin=paper.locator('#ownerBulkBin'),before=(await bin.boundingBox()).y;
 await paper.locator('#paperContent').evaluate(el=>el.scrollTop=500);
 assert.ok(Math.abs((await bin.boundingBox()).y-before)<1,'trash stays in the footer while products scroll');
 await paper.locator('#paperContent').evaluate(el=>el.scrollTop=0);
 if(process.env.MAIN_SHOPPING_SCREENSHOT){
  await suit.evaluate(el=>Promise.allSettled(el.closest('.deck').getAnimations({subtree:true}).map(a=>a.finished)));
  await paper.locator('.curved-paper-face').waitFor({state:'detached'});
  await page.screenshot({path:process.env.MAIN_SHOPPING_SCREENSHOT});
 }
 await button('Dodaj').click();await paper.getByLabel('Nazwa produktu').fill('Pomidory');await paper.locator('form button').click();
 await paper.locator('#rows .row').filter({hasText:'Pomidory'}).locator('time').waitFor();
 await paper.locator('#sheet').evaluate(el=>{
   const w=el.ownerDocument.defaultView, animate=w.Element.prototype.animate;
   w.mainTrashFlights=0;
   w.Element.prototype.animate=function(...args){
     if(this.matches('.owner-bulk-flight'))w.mainTrashFlights++;
     return animate.apply(this,args);
   };
 });
 const hint=paper.locator('#foot #ownerBulkPanel');
 await bin.click();
 await hint.waitFor();
 const anchor=await bin.boundingBox(),bubble=await hint.boundingBox();
 assert.ok(Math.abs(anchor.x-bubble.x)<5&&bubble.y+bubble.height<=anchor.y,'hint stays above the footer bin');
 assert.equal(await bin.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
 const makaron=paper.locator('#rows .row').filter({hasText:'Makaron'});
 const rowColor=()=>makaron.evaluate(el=>getComputedStyle(el).backgroundColor);
 assert.equal(await rowColor(),'rgba(0, 0, 0, 0)','unselected rows do not change colour');
 const check=paper.getByRole('checkbox',{name:'Zaznacz do usunięcia: Makaron',exact:true});
 await check.check();
 assert.equal(await rowColor(),'rgba(0, 0, 0, 0)','selecting for deletion keeps the paper visible');
 assert.equal(await makaron.locator('.box path').first().evaluate(el=>getComputedStyle(el).stroke),'rgb(33, 67, 106)','the square keeps the original blue ink');
 assert.equal(await makaron.locator('.tick').evaluate(el=>getComputedStyle(el).stroke),'rgb(188, 53, 59)','only the deletion tick is red');
 assert.equal(await paper.locator('#ownerBulkBadge').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(188, 53, 59)');
 await hint.getByRole('button',{name:'Anuluj'}).click();
 assert.ok(await hint.isHidden());
 assert.equal(await makaron.count(),1);
 await bin.click();
 await check.check();
 assert.ok(await paper.locator('#ownerBulkBadge').isVisible());
 await bin.click();
 await paper.locator('#rows .row').filter({hasText:'Makaron'}).waitFor({state:'detached'});
 await paper.locator('#notice.on').waitFor();
 assert.equal(await paper.locator('#notice').textContent(),'Usunięto 1 produkt.');
 assert.equal(await suit.evaluate(el=>el.ownerDocument.defaultView.mainTrashFlights),1);
 assert.ok(await paper.locator('#rows .row').filter({hasText:'Pomidory'}).count());
 await button('Utwórz nową listę').click();await paper.getByLabel('Nazwa listy').fill('Grill');
 await button('Dalej').click();await paper.getByRole('dialog',{name:'Skopiować produkty?'}).getByLabel(/Pomidory/).check();await button('Utwórz z zaznaczonymi').click();
 await paper.getByRole('heading',{name:'Grill',exact:true}).waitFor();
 assert.equal(await paper.locator('#rows .row').count(),1);
 assert.ok(await paper.locator('#rows').getByText('Pomidory').isVisible());
 assert.ok(await paper.locator('#share').isVisible());
 assert.ok(await paper.locator('#dateHeading').isHidden());
 assert.ok(await logo.isHidden());
 assert.equal(await paper.locator('.owner-bin-bar #ownerBulkBin').count(),1);
 assert.doesNotMatch(await suit.evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/shopping-paper-rose/);
 assert.equal(await (await page.evaluate(()=>ownerPaperData.list()))[0].items.find(i=>i.text==='Pomidory').done,false);
 assert.deepEqual(remoteWrites,[],'new list remains private until explicitly shared');
 assert.deepEqual(errors,[]);
 console.log('Private main paper, true dates, footer anchoring, add, bulk delete, independent private copy and original secondary styling passed.');
} finally { await browser.close(); }
