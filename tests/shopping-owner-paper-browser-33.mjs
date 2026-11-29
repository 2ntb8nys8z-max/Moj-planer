import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium} from 'playwright';
import {shoppingFixture} from './shopping-card-service-fixture.mjs';
import permissions from './permission-fixture.cjs';
const service=await shoppingFixture();
const browser=await chromium.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
const origin='https://2ntb8nys8z-max.github.io';
const guest='https://okti-wspolne-zakupy.oakgait2.chatgpt.site';
const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===guest){
    const result=await service.fetch(new Request(url,{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}));
    return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
  }
  if(url.origin===origin)return route.fulfill({path:path.resolve(url.pathname.slice('/Moj-planer/'.length)||'index.html')});
  return route.fulfill({json:{}});
});
try{
  await page.addInitScript(()=>Object.defineProperty(navigator,'share',{configurable:true,value:undefined}));
  await page.goto(origin+'/Moj-planer/');await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>{
    addIdea({text:'Dom',list:{type:'shopping',items:['Herbata']}});
  });
  const paper=page.frameLocator('#ownerPaperDialog iframe'),button=name=>paper.getByRole('button',{name,exact:true});
  const sheet=paper.locator('#sheet'),menu=()=>paper.locator('#choose').click();
  const more=()=>paper.locator('#more').click();
  async function checkArrival() {
    const flight=paper.locator('#deck > .arriving');
    const samples=await flight.evaluate(wrapper=>{
      const animations=wrapper.ownerDocument.getAnimations();
      const edge=wrapper.lastElementChild;
      const timing=wrapper.getAnimations()[0].effect.getTiming();
      for(const animation of animations)animation.pause();
      function sample(fraction){
        for(const animation of animations)animation.currentTime=timing.delay+fraction*timing.duration;
        return {x:wrapper.getBoundingClientRect().x,
          slope:new DOMMatrix(getComputedStyle(edge).transform).b,
          reverse:Number(getComputedStyle(edge.children[1]).opacity)};
      }
      const values=[sample(0),sample(.44),sample(.98)];
      for(const animation of animations)animation.play();
      return values;
    });
    assert.ok(samples[0].x < -200 && samples[1].x > samples[0].x && samples[2].x > samples[1].x);
    assert.ok(samples[1].slope < -.15 && samples[1].reverse > .9,'right edge lifts and shows the unprinted back');
    assert.ok(Math.abs(samples[2].slope)<.03 && samples[2].reverse===0,'edge flattens at landing');
    await flight.waitFor({state:'detached'});
    assert.equal(await sheet.evaluate(el=>getComputedStyle(el).opacity),'1');
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#phoneShopping').tap();
  await checkArrival();
  await paper.locator('#rows').getByText('Herbata').waitFor();
  await page.emulateMedia({reducedMotion:'reduce'});
  const focused=()=>sheet.evaluate(el=>el.ownerDocument.activeElement.id);
  async function checkKeyboardIndicator(id){
    await page.keyboard.press('Tab');
    assert.equal(await focused(),id);
    const style=await paper.locator('#'+id).evaluate(el=>{
      const css=getComputedStyle(el);
      return [css.outlineStyle,css.textDecorationLine];
    });
    assert.deepEqual(style,['none','underline']);
  }
  assert.equal(await focused(),'sheet');
  await checkKeyboardIndicator('choose');
  await page.keyboard.press('Tab');
  await checkKeyboardIndicator('exit');
  await paper.locator('#choose').tap();
  assert.equal(await focused(),'dialogTitle');
  await checkKeyboardIndicator('dismiss');
  await paper.locator('#dismiss').tap();
  assert.ok(await paper.locator('#panel').isHidden());
  const size=await sheet.evaluate(e=>[e.offsetWidth,e.offsetHeight]);
  assert.ok(size[1]>size[0]);assert.equal(await paper.locator('.underlay').count(),0);
  await button('Dodaj').click();await paper.getByLabel('Nazwa produktu').fill('Mleko');await paper.locator('form button').click();
  await paper.locator('#rows').getByText('Mleko').click();
  await paper.locator('#bought .row').waitFor({state:'attached'});
  assert.equal(await paper.locator('#bought').getByText('Mleko').isVisible(),true,'first purchase is shown automatically');
  await page.emulateMedia({reducedMotion:'no-preference'});
  async function checkPurchaseMotion(restoring){
    const source=paper.locator(restoring?'#bought .row':'#rows .row').filter({hasText:'Herbata'});
    const label=paper.locator('#boughtLabel');
    const labelStart=await label.evaluate(el=>el.getBoundingClientRect().top);
    await source.tap();
    const drawing=paper.locator(restoring?'.is-unmarking .tick':'.is-marking .tick');
    await drawing.waitFor({state:'attached'});
    await drawing.evaluate(el=>new Promise((resolve,reject)=>{
      function sample(){
        const offset=parseFloat(getComputedStyle(el).strokeDashoffset);
        if(offset>0 && offset<1)return resolve();
        if(!el.isConnected)return reject(Error('Missing intermediate ink stroke'));
        requestAnimationFrame(sample);
      }
      sample();
    }));
    const flight=paper.locator('.item-flight');
    await flight.waitFor();
    const dest=paper.locator((restoring?'#rows':'#bought')+' .landing .name');
    assert.equal(await dest.textContent(),'Herbata');
    assert.equal(await dest.evaluate(el=>getComputedStyle(el).visibility),'hidden');
    const middle=await label.evaluate(el=>new Promise((resolve,reject)=>{
      function sample(){
        const progress=el.getAnimations()[0]?.effect.getComputedTiming().progress;
        if(progress>0.3 && progress<0.85)return resolve(el.getBoundingClientRect().top);
        if(!el.ownerDocument.querySelector('.item-flight'))return reject(Error('Missing concurrent row motion'));
        requestAnimationFrame(sample);
      }
      sample();
    }));
    const travel=await flight.evaluate(el=>new Promise(resolve=>{
      const start=el.getBoundingClientRect().top;
      let last=start;
      function sample(){
        if(!el.isConnected)return resolve(last-start);
        last=el.getBoundingClientRect().top;
        requestAnimationFrame(sample);
      }
      sample();
    }));
    const labelEnd=await label.evaluate(el=>el.getBoundingClientRect().top);
    assert.ok((middle-labelStart)*(labelEnd-middle)>0,'heading moves through an intermediate position during flight');
    assert.ok(restoring?travel < -10:travel > 10,'visible travel in the correct direction');
    await paper.locator((restoring?'#rows':'#bought')+' .name').filter({hasText:'Herbata'}).waitFor();
  }
  await checkPurchaseMotion(false);await checkPurchaseMotion(true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await menu();await button('＋ Nowa lista wspólna').click();await paper.getByLabel('Nazwa listy').fill('Na weekend');
  await button('Dalej').click();await paper.getByLabel(/Herbata/).check();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await button('Utwórz z zaznaczonymi').click();
  await checkArrival();
  await page.emulateMedia({reducedMotion:'reduce'});
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  assert.deepEqual(await sheet.evaluate(e=>[e.offsetWidth,e.offsetHeight]),size);
  assert.equal(await paper.locator('.underlay').count(),1);
  assert.equal(await paper.locator('#rows .row').count(),1);
  await button('Udostępnij').click();
  const panel=page.locator('#shoppingCardPanel');
  await panel.getByRole('heading',{name:'Ile osób chcesz zaprosić?'}).waitFor();
  await panel.getByLabel('Mniej osób').click();
  await panel.getByRole('button',{name:'Wyślij zaproszenie'}).click();
  const link=await panel.getByLabel('Link do tej listy').inputValue();
  assert.equal(new URL(link).origin,guest);
  await panel.getByRole('button',{name:'Wróć do kartki'}).click();
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  await page.emulateMedia({reducedMotion:'no-preference'});await menu();
  await paper.getByRole('button',{name:/Moja lista.*Prywatna/}).click();
  await paper.locator('.paper-turn').waitFor({state:'attached'});await paper.locator('.paper-turn').waitFor({state:'detached'});
  await paper.getByRole('heading',{name:'Moja lista'}).waitFor();
  const grip=await paper.locator('#cornerGrip').boundingBox();
  const x=grip.x+5,y=grip.y+grip.height-6;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+212,y-120,{steps:14});await page.mouse.up();
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();await paper.locator('.paper-turn').waitFor({state:'detached'});
  async function pullLeft(distance) {
    const corner=await paper.locator('#rightCornerGrip').boundingBox();
    const x=corner.x+corner.width-6,y=corner.y+corner.height-8;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x-distance,y-8,{steps:8});
    await paper.locator('.paper-turn').waitFor({state:'attached'});
    await page.mouse.up();await paper.locator('.paper-turn').waitFor({state:'detached'});
  }
  await pullLeft(24);
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  await pullLeft(215);
  await paper.getByRole('heading',{name:'Moja lista'}).waitFor();
  await pullLeft(215);
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  await more();await button('Usuń produkt').click();await button('Herbata').click();await paper.getByText('Lista jest pusta.').waitFor();
  await more();await button('Zamknij listę').click();await button('Zamknij i przenieś do archiwum').click();
  await paper.getByRole('heading',{name:'Moja lista'}).waitFor();await paper.locator('.paper-turn').waitFor({state:'detached'});
  assert.equal(await paper.locator('.underlay').count(),0);
  await page.reload();await permissions.dismissInitialPermissions(page);await page.locator('#phoneShopping').click();
  await menu();await button('Archiwum').click();await paper.getByRole('button',{name:/Na weekend.*Zamknięta/}).click();
  await paper.locator('#closed').waitFor();
  assert.ok(await paper.locator('#add').isHidden());
  await button('Zamknij zakupy').click();assert.ok(await page.locator('#ownerPaperDialog').isHidden());
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>{
    const items=Array.from({length:24},(_,i)=>({id:crypto.randomUUID(),text:'Produkt '+(i+1),done:true}));
    ideas=[normalizeIdea({title:'Dom',text:'Zakupy',list:{type:'shopping',items}})];saveIdeas();
  });
  await page.locator('#phoneShopping').tap();
  await paper.locator('#bought').getByText('Produkt 1',{exact:true}).waitFor();
  const visibleBought=()=>paper.locator('#paperContent').evaluate(el=>{
    const view=el.getBoundingClientRect();
    return [...el.querySelectorAll('#bought .row')].filter(row=>{
      const rect=row.getBoundingClientRect();
      return rect.height>0 && rect.top>=view.top && rect.bottom<=view.bottom;
    }).length;
  });
  const initiallyVisible=await visibleBought();
  assert.ok(initiallyVisible>3 && initiallyVisible<24,'long bought-only list uses the available space');
  const last=paper.locator('#bought .row').last();
  await last.scrollIntoViewIfNeeded();
  assert.ok(await last.evaluate(row=>row.getBoundingClientRect().bottom<=document.getElementById('paperContent').getBoundingClientRect().bottom+2));
  await paper.locator('#paperContent').evaluate(el=>el.scrollTop=0);
  for(let i=1;i<=3;i++){
    await paper.locator('#bought').getByText('Produkt '+i,{exact:true}).click();
    await paper.locator('#rows').getByText('Produkt '+i,{exact:true}).waitFor();
  }
  const mixedVisible=await visibleBought();
  assert.equal(mixedVisible,initiallyVisible-3,'three pending rows take the space of three purchased rows');
  assert.equal(await paper.locator('#boughtLabel').textContent(),'Kupione (21)');
  await page.setViewportSize({width:390,height:650});
  assert.ok(await visibleBought()<mixedVisible,'shorter viewport shows fewer bought rows');
  await page.setViewportSize({width:390,height:844});
  assert.equal(await visibleBought(),mixedVisible);
  await paper.locator('#boughtLabel').click();
  await paper.locator('#rows').getByText('Produkt 1',{exact:true}).click();
  await paper.locator('#boughtLabel').getByText('Kupione (22)').waitFor();
  assert.ok(await paper.locator('#bought').isHidden(),'manual fold survives a mixed-list update');
  for(let i=2;i<=3;i++)await paper.locator('#rows').getByText('Produkt '+i,{exact:true}).click();
  await paper.locator('#boughtLabel').getByText('Kupione (24)').waitFor();
  assert.equal(await visibleBought(),initiallyVisible,'finishing the last pending row shows purchases again');
  assert.deepEqual(await sheet.evaluate(e=>[e.offsetWidth,e.offsetHeight]),size);
  await button('Zamknij zakupy').click();
  await page.evaluate(async()=>{
    for(const [title,text] of [['Do piekarni','Bułki'],['Do warzywniaka','Rzodkiewki']]){
      const id=await ownerPaperData.create(title,[]);
      await ownerPaperData.change(id,{type:'add',id:crypto.randomUUID(),text});
    }
  });
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#phoneShopping').tap();
  const flight=paper.locator('#deck > .arriving');
  const stack=await flight.evaluate(wrapper=>{
    const deck=wrapper.parentElement;
    const travel=deck.getAnimations()[0];
    const animations=deck.getAnimations({subtree:true});
    for(const a of animations)a.pause();
    const layers=[...deck.querySelectorAll('#underlays > .underlay')];
    const actualSheets=[...layers,wrapper];
    function positions(time){
      for(const a of animations)a.currentTime=time;
      return actualSheets.map(s=>{
        const rect=s.getBoundingClientRect();
        return rect.x+rect.width/2;
      });
    }
    const duration=travel.effect.getTiming().duration;
    const start=positions(0),mid=positions(duration*.43),end=positions(duration);
    const labels=layers.map(s=>[s.querySelector('.snapshot-title').textContent,s.querySelector('.name')?.textContent]);
    const curled=deck.querySelector('#underlays > .arriving .snapshot-title')?.textContent;
    for(const a of animations)a.play();
    return {start,mid,end,labels,curled};
  });
  assert.deepEqual(stack.labels.sort(),[['Do piekarni','Bułki'],['Do warzywniaka','Rzodkiewki']]);
  assert.ok(stack.labels.some(([title])=>title===stack.curled),'curled lower sheet keeps its own list content');
  assert.ok(stack.start.every(x=>x<0) && stack.end.every(x=>x>100));
  const front=stack.start.length-1;
  for(let i=0;i<front;i++){
    for(const frame of [stack.mid,stack.end]){
      const drift=(frame[i]-stack.start[i])-(frame[front]-stack.start[front]);
      assert.ok(Math.abs(drift)<4,'each lower sheet travels with the front sheet');
    }
  }
  await flight.waitFor({state:'detached'});
  assert.equal(await paper.locator('#underlays > .underlay').count(),2);
  const touch=await page.context().newCDPSession(page);
  const sendTouch=(type,x,y)=>touch.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,radiusX:3,radiusY:3}]
  });
  const content=paper.locator('#paperContent');
  const bounds=await content.boundingBox();
  const center={x:Math.round(bounds.x+bounds.width*.34),y:Math.round(bounds.y+bounds.height*.54)};
  const privateTitle=await paper.locator('#title').textContent();
  const boughtBefore=await paper.locator('#bought .row').count();
  await sendTouch('touchStart',center.x,center.y);
  for(let i=1;i<=7;i++)await sendTouch('touchMove',center.x,center.y-i*19);
  await sendTouch('touchEnd');
  await content.evaluate(el=>new Promise(resolve=>requestAnimationFrame(resolve)));
  assert.ok(await content.evaluate(el=>el.scrollTop)>0,'a vertical gesture scrolls the product list');
  await content.evaluate(el=>el.scrollTop=0);
  assert.equal(await paper.locator('#title').textContent(),privateTitle);

  async function holdProduct() {
    const product=paper.locator('#sheet .row:visible').first();
    await product.scrollIntoViewIfNeeded();
    const box=await product.boundingBox();
    const x=Math.round(box.x+box.width*.30),y=Math.round(box.y+box.height/2);
    await sendTouch('touchStart',x,y);
    await paper.locator('#sheet.held-corner').waitFor({state:'attached'});
    const opacity=await sheet.evaluate(el=>new Promise(resolve=>{
      function sample(){const value=Number(getComputedStyle(el,'::after').opacity);
        if(value>.85||!el.classList.contains('held-corner'))return resolve(value);
        requestAnimationFrame(sample);
      }
      sample();
    }));
    assert.ok(opacity>.85,'a held product raises the corner before movement');
    return {x,y};
  }
  await holdProduct();
  await sendTouch('touchEnd');
  assert.equal(await paper.locator('#bought .row').count(),boughtBefore,'hold alone does not mark an item');
  assert.equal(await paper.locator('#title').textContent(),privateTitle);
  let finger=await holdProduct();
  await sendTouch('touchMove',finger.x+27,finger.y);
  await sendTouch('touchEnd');
  await paper.locator('.paper-turn').waitFor({state:'detached'});
  assert.equal(await paper.locator('#title').textContent(),privateTitle,'short drag restores the current sheet');
  finger=await holdProduct();
  await sendTouch('touchMove',finger.x+40,finger.y);
  const cover=paper.locator('#deck > .departing.paper-turn');
  const coverX=()=>cover.evaluate(el=>new Promise(resolve=>
    requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(el.getBoundingClientRect().x)))));
  const firstX=await coverX();
  await sendTouch('touchMove',finger.x+122,finger.y-3);
  const advance=(await coverX())-firstX;
  assert.ok(Math.abs(advance-82)<4,'paper follows an 82px drag; measured '+advance+'px');
  await sendTouch('touchMove',finger.x+210,finger.y-3);
  await sendTouch('touchEnd');
  await cover.waitFor({state:'detached'});
  assert.equal(await paper.locator('#title').textContent(),'Do piekarni');
  assert.equal(await paper.locator('#rows .name').first().textContent(),'Bułki');
  // Compare the visible edge at the same distance with two input velocities.
  // Capture on pointermove to sample before the idle relaxation starts.
  await sheet.evaluate(el=>{
    const doc=el.ownerDocument;
    doc.defaultView.addEventListener('pointermove',()=>{
      const cover=doc.querySelector('#deck > .departing.paper-turn');
      if(!cover)return;
      const edge=cover.lastElementChild;
      cover.dataset.sample=JSON.stringify({
        slope:new DOMMatrix(getComputedStyle(edge).transform).b,
        back:Number(getComputedStyle(edge.children[1]).opacity)
      });
    });
  });
  async function measureSwipe(direction,interval,{accelerate=false,finishMoves=[]}={}){
    const row=paper.locator('#sheet .row:visible').first();
    await row.scrollIntoViewIfNeeded();
    const rect=await row.boundingBox();
    const x=Math.round(rect.x+rect.width*(direction<0?.75:.25)),y=Math.round(rect.y+rect.height/2);
    let time=Date.now()/1000-1;
    const event=(type,delta)=>touch.send('Input.dispatchTouchEvent',{type,timestamp:time,
      touchPoints:type==='touchEnd'?[]:[{x:x+direction*delta,y,radiusX:3,radiusY:3}]});
    await event('touchStart',0);
    let sample;
    for(let i=1;i<=8;i++){
      time+=(accelerate && i>4?7:interval)/1000;
      await event('touchMove',i*14);
      if(i===4)sample=await cover.getAttribute('data-sample');
    }
    const end=JSON.parse(await cover.getAttribute('data-sample'));
    for(const delta of finishMoves){
      time+=interval/1000;
      await event('touchMove',delta);
    }
    await event('touchEnd',finishMoves.at(-1) ?? 112);
    await cover.waitFor({state:'detached'});
    return {middle:JSON.parse(sample),end};
  }
  const halfWidth=page.viewportSize().width/2;
  const slowLeft=await measureSwipe(-1,120,{finishMoves:[halfWidth+1]});
  assert.ok(Math.abs(slowLeft.end.slope)<.09 && !slowLeft.end.back,'slow left swipe stays flat');
  assert.equal(await paper.locator('#title').textContent(),privateTitle);
  const fastRight=await measureSwipe(1,8);
  assert.ok(fastRight.end.slope<-.12 && fastRight.end.back>.8,'fast right swipe curls the right edge');
  assert.equal(await paper.locator('#title').textContent(),privateTitle,'a fast short swipe only peeks');
  for(const direction of [-1,1]){
    for(const finishMoves of [[halfWidth-1],[halfWidth],[halfWidth+15,halfWidth-4]]){
      await measureSwipe(direction,8,{finishMoves});
      assert.equal(await paper.locator('#title').textContent(),privateTitle,
        'release at or below half the viewport restores the same list');
    }
  }
  await measureSwipe(1,120,{finishMoves:[halfWidth+1]});
  assert.equal(await paper.locator('#title').textContent(),'Do piekarni');
  const changingLeft=await measureSwipe(-1,120,{accelerate:true,finishMoves:[halfWidth+1]});
  assert.ok(Math.abs(changingLeft.middle.slope)<.09 && changingLeft.end.slope>.12 && changingLeft.end.back>.8,
    'accelerating within a left swipe lifts the left edge');
  assert.equal(await paper.locator('#title').textContent(),privateTitle);
  assert.deepEqual(errors,[]);
  console.log('Owner shopping sheet: private writes, selected copy, fixed portrait dimensions, left-side arrival and settling curl, layers, menu and pointer page turn, real invitation handler, archive and reload passed.');
} finally{await browser.close();await service.close();}
