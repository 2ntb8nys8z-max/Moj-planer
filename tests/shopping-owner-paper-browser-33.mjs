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
  const sheet=paper.locator('#sheet'),menu=()=>button('Ustawienia listy').click();
  const options=page.locator('#phoneSettingsModal[open]');
  const option=name=>options.getByRole('button',{name,exact:true});
  async function checkArrival() {
    await paper.locator('#deck > .curved-paper-face, #deck > .arriving').waitFor({state:'attached'});
    if(!await paper.locator('#deck > .curved-paper-face').count()){
      const samples=await paper.locator('#deck > .arriving').evaluate(wrapper=>{
        const animations=wrapper.ownerDocument.getAnimations(),edge=wrapper.lastElementChild;
        const timing=wrapper.getAnimations()[0].effect.getTiming();
        for(const animation of animations)animation.pause();
        function sample(fraction){
          for(const animation of animations)animation.currentTime=timing.delay+fraction*timing.duration;
          return {slope:new DOMMatrix(getComputedStyle(edge).transform).b,reverse:Number(getComputedStyle(edge.children[1]).opacity)};
        }
        const values=[sample(.44),sample(.98)];for(const animation of animations)animation.play();return values;
      });
      assert.ok(samples[0].slope<-.15&&samples[0].reverse>.9,'participant note fallback preserves the printed curved edge');
      assert.ok(Math.abs(samples[1].slope)<.03&&samples[1].reverse===0,'fallback settles flat');
      await paper.locator('#deck > .arriving').waitFor({state:'detached'});
      return;
    }
    const face=paper.locator('#deck > .curved-paper-face');
    const samples=await face.evaluate(wrapper=>{
      const doc=wrapper.ownerDocument,deck=doc.getElementById('deck');
      const canvas=wrapper.querySelector('canvas'),animations=doc.getAnimations();
      const strip=canvas.parentElement;
      const timing=strip.getAnimations()[0].effect.getTiming();
      for(const animation of animations)animation.pause();
      function sample(fraction){
        for(const animation of animations)animation.currentTime=timing.delay+fraction*timing.duration;
        return {x:deck.getBoundingClientRect().x,texture:getComputedStyle(strip).transform};
      }
      const values=[sample(0),sample(.44),sample(.98)];
      if(canvas.width<1||canvas.height<100)throw Error('Missing printed texture');
      for(const animation of animations)animation.play();
      return values;
    });
    assert.ok(samples[0].x < -200 && samples[1].x > samples[0].x && samples[2].x > samples[1].x,
      'the printed sheet enters continuously from the left');
    assert.notEqual(samples[0].texture,samples[1].texture,'curved paper advances through printed frames');
    assert.notEqual(samples[1].texture,samples[2].texture,'the curled edge settles to the final printed frame');
    await face.waitFor({state:'detached'});
    assert.equal(await sheet.evaluate(el=>getComputedStyle(el).opacity),'1');
    assert.equal(await sheet.evaluate(el=>el.style.clipPath),'','live sheet is restored after the flight');
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  // Delay the iframe script like a cold first visit. Only the dimmed previous
  // screen should paint until the paper and its lettering can travel together.
  let startPaper;
  const scriptGate=new Promise(resolve=>{startPaper=resolve;});
  await page.route('**/shopping-owner.js?*',async route=>{
    await scriptGate;await route.fallback();
  },{times:1});
  await page.locator('#phoneShopping').tap();
  await paper.locator('#exit').waitFor({state:'attached'});
  const dialog=page.locator('#ownerPaperDialog');
  const cold=await dialog.evaluate(el=>({
    background:getComputedStyle(el).backgroundColor,
    shade:getComputedStyle(el,'::backdrop').backgroundColor,
    opacity:getComputedStyle(el.querySelector('iframe')).opacity
  }));
  assert.equal(cold.background,'rgba(0, 0, 0, 0)');
  assert.equal(cold.shade,'rgba(38, 42, 48, 0.28)');
  assert.equal(cold.opacity,'0','empty iframe and unpainted text stay hidden');
  await sheet.evaluate(el=>{
    const doc=el.ownerDocument,win=doc.defaultView,deck=doc.getElementById('deck');
    win.openingFrames=[];
    function sample(){
      if(win.frameElement.hasAttribute('data-paper-ready')){
        win.openingFrames.push(deck.getBoundingClientRect().left);
        if(!deck.getAnimations().length)return;
      }
      win.requestAnimationFrame(sample);
    }
    win.requestAnimationFrame(sample);
  });
  startPaper();
  await dialog.locator('iframe[data-paper-ready]').waitFor();
  await sheet.evaluate(el=>new Promise(resolve=>{
    const panel=el.closest('.deck');
    if(!panel.getAnimations().length)return resolve();
    panel.getAnimations()[0].finished.then(resolve);
  }));
  const appearance=await sheet.evaluate(el=>{
    const doc=el.ownerDocument;
    return {positions:doc.defaultView.openingFrames,width:el.offsetWidth,
      html:getComputedStyle(doc.documentElement).backgroundColor,
      body:getComputedStyle(doc.body).backgroundImage,
      paper:getComputedStyle(el,'::before').backgroundImage};
  });
  assert.equal(appearance.html,'rgba(0, 0, 0, 0)');
  assert.equal(appearance.body,'none');
  assert.match(appearance.paper,/linear-gradient/,'paper remains opaque while image textures download');
  assert.ok(appearance.positions[0]<-appearance.width);
  assert.ok(appearance.positions.filter(x=>x<0 && x>-appearance.width).length>=3,'several painted frames carry the stack across the left edge');
  assert.ok(appearance.positions.at(-1)>0);
  await button('Zamknij zakupy').click();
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
  assert.equal(await paper.getByRole('button',{name:'Więcej opcji listy'}).count(),0);
  assert.equal(await paper.getByRole('button',{name:/Wybierz listę/}).count(),0);
  await checkKeyboardIndicator('exit');
  await page.keyboard.press('Tab');
  assert.equal(await focused(),'editTitle');
  await page.keyboard.press('Tab');
  assert.equal(await focused(),'createList');
  await page.keyboard.press('Tab');
  assert.equal(await focused(),'paperContent');
  assert.ok(await paper.locator('#share').isHidden(),'main list is not shared directly');
  assert.equal(await paper.locator('#dateHeading').textContent(),'Data dodania');
  assert.match(await paper.locator('#rows time').getAttribute('datetime'),/^\d{4}-\d{2}-\d{2}$/);
  assert.equal(await paper.locator('#foot #ownerBulkBin').count(),1,'main list trash stays in the footer');
  assert.match(appearance.paper,/shopping-paper-rose-top\.webp/);
  await menu();
  assert.equal(await option('Zamknij listę').count(),0,'private lists cannot be archived');
  await option('Archiwum').click();
  await paper.getByText('Archiwum jest puste.').waitFor();
  assert.equal(await focused(),'dialogTitle');
  await checkKeyboardIndicator('dismiss');
  await paper.locator('#dismiss').tap();
  assert.ok(await paper.locator('#panel').isHidden());
  const size=await sheet.evaluate(e=>[e.offsetWidth,e.offsetHeight]);
  assert.ok(size[1]>size[0]);assert.equal(await paper.locator('.underlay').count(),0);
  await button('Dodaj').click();await paper.getByLabel('Nazwa produktu').fill('Mleko');await paper.locator('form button').click();
  const milk=paper.getByRole('checkbox',{name:'Mleko',exact:true});
  await paper.locator('#rows').getByText('Mleko').tap();
  const milkRow=paper.locator('#rows .row').filter({hasText:'Mleko'});
  const milkBox=await milkRow.boundingBox();
  await page.touchscreen.tap(milkBox.x+milkBox.width-12,milkBox.y+milkBox.height/2);
  assert.equal(await milk.isChecked(),false,'short taps on the name and empty space leave the product pending');
  assert.equal(await paper.locator('.paper-bin').count(),0);
  await milk.tap();
  await paper.locator('#bought .row').waitFor({state:'attached'});
  assert.equal(await paper.locator('#bought').getByText('Mleko').isVisible(),true,'first purchase is shown automatically');
  await page.emulateMedia({reducedMotion:'no-preference'});
  async function checkPurchaseMotion(restoring){
    const source=paper.locator(restoring?'#bought .row':'#rows .row').filter({hasText:'Herbata'});
    const label=paper.locator('#boughtLabel');
    const labelStart=await label.evaluate(el=>el.getBoundingClientRect().top);
    await source.locator('.name').tap();
    const square=source.getByRole('checkbox');
    assert.equal(await square.isChecked(),restoring,'tapping the name in either section leaves its state alone');
    await square.tap();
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
  await button('Utwórz nową listę').click();await paper.getByLabel('Nazwa listy').fill('Na weekend');
  await button('Dalej').click();await paper.locator('#panel').getByLabel(/Herbata/).check();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await button('Utwórz z zaznaczonymi').click();
  await checkArrival();
  await page.emulateMedia({reducedMotion:'reduce'});
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  assert.deepEqual(await sheet.evaluate(e=>[e.offsetWidth,e.offsetHeight]),size);
  assert.equal(await paper.locator('.underlay').count(),1);
  assert.equal(await paper.locator('#rows .row').count(),1);
  assert.ok(await paper.locator('#noteMount').isHidden(),'an unshared card has no participants note');
  assert.ok(await paper.locator('#createList').isHidden(),'secondary list does not use the main-list action');
  assert.ok(await paper.locator('#dateHeading').isHidden(),'date column is only on the main card');
  assert.equal(await paper.locator('.owner-bin-bar #ownerBulkBin').count(),1,'secondary lists retain the original trash location');
  await button('Udostępnij').click();
  const panel=page.locator('#shoppingCardPanel');
  await panel.getByRole('heading',{name:'Ile osób chcesz zaprosić?'}).waitFor();
  assert.equal(await panel.evaluate(el=>el.closest('dialog').id),'phoneSettingsModal','sharing uses the same left glass settings host');
  assert.equal(await page.locator('#ownerPaperDialog iframe').count(),1,'current paper remains mounted');
  assert.ok(await page.locator('#shoppingModal').isHidden(),'no older paper is opened behind sharing');
  await panel.getByLabel('Mniej osób').click();
  await panel.getByRole('button',{name:'Udostępnij'}).click();
  const link=await panel.getByLabel('Link do tej listy').inputValue();
  assert.equal(new URL(link).origin,guest);
  await panel.getByRole('button',{name:'Wróć do kartki'}).click();
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  const note=paper.locator('#noteMount'),toggle=paper.locator('#people');
  assert.ok(await note.isHidden(),'a prepared link is not a completed share');
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Anulowano','AbortError');}}));
  await button('Udostępnij').tap();await panel.getByRole('button',{name:'Udostępnij'}).click();
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  assert.ok(await note.isHidden(),'cancelling the share does not show the waiting note');
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{}}));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await button('Udostępnij').tap();await panel.getByRole('button',{name:'Udostępnij'}).click();
  await page.waitForFunction(()=>shoppingPaperMotion?.source&&shoppingPaperMotion?.snapshot&&shoppingPaperMotion.progress>.1);
  assert.equal(await page.evaluate(()=>shoppingPaperMotion.snapshot.includesData),true);
  assert.equal(await page.locator('#ownerPaperDialog .shopping-paper-canvas').count(),1);
  assert.ok(await page.locator('#shoppingModal').isHidden(),'the actual selected sheet folds, without a legacy replacement');
  if(process.env.SHOPPING_PLANE_SCREENSHOT)await page.screenshot({path:process.env.SHOPPING_PLANE_SCREENSHOT});
  await page.waitForFunction(()=>!document.getElementById('ownerPaperDialog').open&&!shoppingPaperMotion);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#phoneShopping').tap();
  await paper.getByRole('heading',{name:'Główna lista'}).waitFor();
  await sheet.press('ArrowRight');
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  await toggle.tap();
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await note.getByText('Oczekujemy na dołączenie').waitFor();
  const invitation=new URLSearchParams(new URL(link).hash.slice(1));
  const guestActor=crypto.randomUUID();
  const join=await service.fetch(new Request(guest+'/shopping/join',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({id:invitation.get('lista'),
      invite:invitation.get('zaproszenie'),actor:guestActor,nick:'Zosia'})}));
  assert.equal(join.status,200);
  await paper.locator('#peopleCount').filter({hasText:'2 osoby'}).waitFor();
  await note.locator('[data-open="false"]').waitFor();
  await toggle.tap();
  await note.getByText('Zosia',{exact:true}).waitFor();
  assert.ok(await note.getByText('Oczekujemy na dołączenie').isHidden());
  assert.equal(await paper.locator('#peopleCount').textContent(),'2 osoby');
  await toggle.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  await toggle.press('Enter');await note.getByText('Zosia',{exact:true}).tap();
  const membersSheet=page.locator('#phoneSettingsModal[open] #shoppingAccessDialog');
  await membersSheet.getByRole('button',{name:'Zablokuj dostęp: Zosia'}).waitFor();
  assert.deepEqual((await membersSheet.innerText()).split(/\s+/),['Zosia']);
  const topHeight=await note.locator('aside').evaluate(el=>el.offsetHeight);
  await membersSheet.getByRole('button',{name:'Zablokuj dostęp: Zosia'}).tap();
  await membersSheet.getByRole('button',{name:'Przywróć dostęp: Zosia'}).waitFor();
  await sheet.evaluate(el=>el.ownerDocument.defaultView.refresh());
  await note.locator('.note-names li.is-blocked').waitFor({state:'attached'});
  assert.deepEqual(await note.locator('.note-names li').allTextContents(),['Zosia']);
  assert.equal(await note.locator('aside').evaluate(el=>el.offsetHeight),topHeight,'blocking the last active guest keeps note height');
  const guestRead=()=>service.fetch(new Request(guest+'/shopping/read',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id:invitation.get('lista'),actor:guestActor})}));
  assert.equal((await guestRead()).status,403,'blocked guest loses server access');
  await membersSheet.getByRole('button',{name:'Przywróć dostęp: Zosia'}).tap();
  await membersSheet.getByRole('button',{name:'Zablokuj dostęp: Zosia'}).waitFor();
  await sheet.evaluate(el=>el.ownerDocument.defaultView.refresh());
  await note.locator('.note-names li.is-blocked').waitFor({state:'detached'});
  assert.equal(await note.locator('aside').evaluate(el=>el.offsetHeight),topHeight);
  assert.equal((await guestRead()).status,200,'restoring access works on the server');

  assert.equal(await page.locator('#ownerPaperDialog[open]').count(),1,'the selected shopping sheet stays underneath');
  await page.locator('#phoneSettingsButton').tap();
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await sheet.press('ArrowLeft');
  await paper.locator('.paper-turn').waitFor({state:'attached'});await paper.locator('.paper-turn').waitFor({state:'detached'});
  await paper.getByRole('heading',{name:'Główna lista'}).waitFor();
  async function mouseSwipe(direction,distance){
    const row=await paper.locator('#sheet .row:visible').first().boundingBox();
    const x=row.x+row.width*(direction<0?.80:.20),y=row.y+row.height/2;
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x+direction*distance,y,{steps:8});
    assert.equal(await paper.locator('.paper-turn').count(),0);
    await page.mouse.up();await paper.locator('.paper-turn').waitFor({state:'detached'});
  }
  await mouseSwipe(1,212);
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  await mouseSwipe(-1,24);
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  await mouseSwipe(-1,215);
  await paper.getByRole('heading',{name:'Główna lista'}).waitFor();
  await mouseSwipe(-1,215);
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  const tea=paper.locator('#rows .row').filter({hasText:'Herbata'});
  const touch=await page.context().newCDPSession(page);
  const sendTouch=(type,x,y)=>touch.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y,radiusX:3,radiusY:3}]
  });
  const teaRect=await tea.boundingBox();
  await tea.evaluate(el=>{
    const win=el.ownerDocument.defaultView;
    win.shoppingPulses=[];
    Object.defineProperty(win.navigator,'vibrate',{configurable:true,value:ms=>{win.shoppingPulses.push(ms);return true;}});
  });
  await tea.locator('.name').tap();
  assert.deepEqual(await tea.evaluate(el=>el.ownerDocument.defaultView.shoppingPulses),[],'a short touch on the row is silent');
  await sendTouch('touchStart',teaRect.x+teaRect.width-20,teaRect.y+teaRect.height/2);
  const bin=button('Usuń produkt: Herbata');
  await bin.waitFor();
  assert.deepEqual(await tea.evaluate(el=>el.ownerDocument.defaultView.shoppingPulses),[8],'the hold pulse coincides with the bin while the finger is still down');
  await sendTouch('touchEnd');
  assert.equal(await tea.getByRole('checkbox').isChecked(),false,'releasing over the newly revealed bin leaves the product pending');
  await bin.tap();await paper.getByText('Lista jest pusta.').waitFor();
  const pulses=await sheet.evaluate(el=>{
    const win=el.ownerDocument.defaultView;
    delete win.navigator.vibrate;
    return win.shoppingPulses;
  });
  assert.deepEqual(pulses,[8,10],'hold and confirmation request distinct feedback');
  await menu();await option('Zamknij listę').click();
  await button('Wróć do kartki').click();
  await paper.getByRole('heading',{name:'Na weekend'}).waitFor();
  await menu();await option('Zamknij listę').click();
  await paper.getByRole('heading',{name:'Zamknąć listę „Na weekend”?'}).waitFor();await button('Zamknij i przenieś do archiwum').click();
  await paper.getByRole('heading',{name:'Główna lista'}).waitFor();await paper.locator('.paper-turn').waitFor({state:'detached'});
  assert.equal(await paper.locator('.underlay').count(),0);
  await page.reload();await permissions.dismissInitialPermissions(page);await page.locator('#phoneShopping').click();
  await menu();await option('Archiwum').click();await button('Na weekend').click();
  await paper.locator('#closed').waitFor();
  assert.ok(await paper.locator('#add').isHidden());
  await button('Wróć do zakupów').click();
  await paper.getByRole('heading',{name:'Główna lista'}).waitFor();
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
    await paper.locator('#bought').getByRole('checkbox',{name:'Produkt '+i,exact:true}).click();
    await paper.locator('#rows').getByText('Produkt '+i,{exact:true}).waitFor();
  }
  const mixedVisible=await visibleBought();
  // Restoring from a bought-only list now also reveals its pending heading.
  const headingRows=await paper.locator('#pendingHeading').evaluate(el=>{
    const s=getComputedStyle(el),row=document.querySelector('#rows .row');
    return Math.ceil((el.offsetHeight+parseFloat(s.marginTop)+parseFloat(s.marginBottom))/row.offsetHeight);
  });
  assert.ok(mixedVisible<=initiallyVisible-3&&mixedVisible>=initiallyVisible-3-headingRows,
    'three pending rows plus their newly visible heading use the available purchased space');
  assert.equal(await paper.locator('#pendingCount').textContent(),'(3)');
  assert.equal(await paper.locator('#boughtLabel').textContent(),'Kupione (21)');
  const waitForVisibleBought=(expected,shorter)=>page.waitForFunction(({expected,shorter})=>{
    const doc=document.querySelector('#ownerPaperDialog iframe').contentDocument;
    const view=doc.getElementById('paperContent').getBoundingClientRect();
    const count=[...doc.querySelectorAll('#bought .row')].filter(row=>{const r=row.getBoundingClientRect();return r.height>0&&r.top>=view.top&&r.bottom<=view.bottom;}).length;
    return shorter ? count<expected : count===expected;
  },{expected,shorter});
  await page.setViewportSize({width:390,height:650});
  await waitForVisibleBought(mixedVisible,true);
  assert.ok(await visibleBought()<mixedVisible,'shorter viewport shows fewer bought rows');
  await page.setViewportSize({width:390,height:844});
  await waitForVisibleBought(mixedVisible,false);
  assert.equal(await visibleBought(),mixedVisible);
  await paper.locator('#boughtLabel').click();
  await paper.locator('#rows').getByRole('checkbox',{name:'Produkt 1',exact:true}).click();
  await paper.locator('#boughtLabel').getByText('Kupione (22)').waitFor();
  assert.ok(await paper.locator('#bought').isHidden(),'manual fold survives a mixed-list update');
  for(let i=2;i<=3;i++)await paper.locator('#rows').getByRole('checkbox',{name:'Produkt '+i,exact:true}).click();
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
  const flight=paper.locator('#deck > .curved-paper-face');
  const stack=await flight.evaluate(wrapper=>{
    const deck=wrapper.parentElement;
    const travel=deck.getAnimations()[0];
    const animations=deck.getAnimations({subtree:true});
    for(const a of animations)a.pause();
    const layers=[...deck.querySelectorAll('#underlays > .underlay')];
    const actualSheets=[...layers,deck.querySelector('#sheet')];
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
    const curled=deck.querySelector('#underlays > .underlay:has(.stack-fold) .snapshot-title')?.textContent;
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

  const cover=paper.locator('#deck > .departing.paper-turn');
  const title=paper.locator('#title');
  async function swipeList(direction,moves,{interval=24,end='touchEnd',hold=false,target='#sheet .row:visible'}={}) {
    const product=paper.locator(target).first();
    await product.scrollIntoViewIfNeeded();
    const rect=await product.boundingBox();
    const x=Math.round(rect.x+rect.width*(direction<0?.80:.20));
    const y=Math.round(rect.y+rect.height/2);
    const before=await title.textContent();
    const pose=await sheet.evaluate(el=>el.getBoundingClientRect().x);
    let stamp=Date.now()/1000;
    function send(type,delta,dy=0){
      return touch.send('Input.dispatchTouchEvent',{type,...(hold?{}:{timestamp:stamp}),
        touchPoints:type==='touchStart'||type==='touchMove'?[{x:x+direction*delta,y:y+dy}]:[]});
    }
    await send('touchStart',0);
    if(hold){
      await page.waitForTimeout(470);
      assert.equal(await sheet.evaluate(el=>getComputedStyle(el,'::after').content),'none');
    }
    for(const move of moves){
      const [dx,dy]=Array.isArray(move)?move:[move,0];
      stamp+=interval/1000;
      await send('touchMove',dx,dy);
      assert.equal(await cover.count(),0,'no live preview while touching the sheet');
      assert.equal(await title.textContent(),before);
      if (dx>=12 && dx>Math.abs(dy)) {
        assert.equal(await sheet.getAttribute('data-swipe-edge'),direction>0?'right':'left');
        if (dx>page.viewportSize().width/2 || dx<72 || interval>260) {
          assert.equal(await sheet.evaluate(el=>el.hasAttribute('data-swipe-ready')),dx>page.viewportSize().width/2);
        }
      }
      assert.equal(await sheet.evaluate(el=>el.getBoundingClientRect().x),pose);
    }
    await send(end,0);
  }
  await swipeList(1,[],{hold:true});
  assert.equal(await paper.locator('#bought .row').count(),boughtBefore);
  const halfWidth=page.viewportSize().width/2;
  await swipeList(1,[halfWidth-15],{interval:500});
  assert.equal(await paper.locator('#notice.on').count(),0,'a short swipe does not show the removed instruction');
  assert.equal(await title.textContent(),privateTitle);
  for(const direction of [-1,1]){
    for(const moves of [[35],[halfWidth-1],[halfWidth],[halfWidth+18,halfWidth-1]]){
      await swipeList(direction,moves,{interval:500});
      assert.equal(await cover.count(),0);
      assert.equal(await title.textContent(),privateTitle);
    }
    await swipeList(direction,[24,halfWidth+8],{end:'touchCancel'});
    assert.equal(await cover.count(),0);
    assert.equal(await title.textContent(),privateTitle);
  }
  assert.equal(await paper.locator('#bought .row').count(),boughtBefore);
  async function checkReleasedTurn(direction,expected){
    const previous=await title.textContent();
    await swipeList(direction,[25,88,halfWidth+1]);
    const travel=await cover.evaluate(el=>{
      if (el.querySelectorAll('.paper-content').length!==1 || el.getAnimations({subtree:true}).length>2) {
        throw Error('A swipe must composite one sheet and one edge, even on a long list');
      }
      const motion=el.getAnimations()[0];
      const slide=motion.effect.getKeyframes();
      const edge=el.querySelector('.swipe-lip').getAnimations()[0].effect.getKeyframes();
      const duration=motion.effect.getTiming().duration;
      const visibleAt=time=>{
        motion.currentTime=time;
        const r=el.getBoundingClientRect();
        return Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.left))/r.width;
      };
      motion.pause();
      const early=visibleAt(160),mid=visibleAt(duration/2),end=visibleAt(duration-1);
      motion.play();
      return {early,mid,end,printed:el.querySelector('.snapshot-title').textContent,
        distance:new DOMMatrix(slide.at(-1).transform).e,slope:new DOMMatrix(edge.at(-1).transform).b};
    });
    assert.equal(travel.printed,previous,'the outgoing face still carries the previous list');
    assert.ok(travel.early>.7 && travel.early<.99,'first frames show the printed sheet starting to slide');
    assert.ok(travel.mid>.25 && travel.mid<.7,'both lists are visible halfway through the exit');
    assert.ok(travel.end<.02,'the old sheet leaves the screen before cleanup');
    assert.ok(direction*travel.distance>halfWidth,'sheet exits toward the swipe');
    assert.ok(direction*travel.slope<-.1,'fast swipe lifts the edge in the direction of travel');
    await cover.waitFor({state:'detached'});
    assert.equal(await title.textContent(),expected);
  }
  // A purchase is saved while the user's next finger is still on a product.
  const purchased=paper.locator('#bought .row');
  const touched=await purchased.nth(1).elementHandle();
  await touched.scrollIntoViewIfNeeded();
  const rect=await touched.boundingBox(),x=Math.round(rect.x+30),y=Math.round(rect.y+22);
  await purchased.first().getByRole('checkbox').tap();
  await sendTouch('touchStart',x,y);
  await sendTouch('touchMove',x+30,y);
  await touched.waitForElementState('hidden');
  assert.equal(await touched.evaluate(el=>el.isConnected),false,'the purchase refresh replaced the touch target');
  await sendTouch('touchMove',x+halfWidth+16,y);
  await sendTouch('touchEnd');
  await paper.getByRole('heading',{name:'Do piekarni',exact:true}).waitFor();
  await cover.waitFor({state:'detached'});
  await checkReleasedTurn(-1,privateTitle);

  await swipeList(1,[42,110,75]); // A fast motion that was pulled back.
  assert.equal(await title.textContent(),privateTitle);
  await checkReleasedTurn(1,'Do piekarni');
  await checkReleasedTurn(-1,privateTitle);
  await swipeList(-1,[35,90,halfWidth+1],{interval:500});
  assert.equal(await cover.locator('.swipe-lip').count(),0,'slow turn slides the flat sheet');
  assert.equal(await cover.locator('.paper-content').count(),1);
  await cover.waitFor({state:'detached'});
  assert.equal(await title.textContent(),'Do warzywniaka');
  // Touch Events can outlive the corresponding pointer stream in a scrolling sheet.
  await sheet.evaluate(el=>{
    el.ownerDocument.addEventListener('pointerdown',event=>{
      if(event.pointerType==='touch')event.stopImmediatePropagation();
    },true);
  });
  const diagonal=[[12,10],[62,13],[halfWidth+3,16]];
  await swipeList(1,diagonal);
  await cover.waitFor({state:'detached'});
  assert.equal(await title.textContent(),privateTitle,'slight initial diagonal is still a horizontal swipe');
  await swipeList(1,[25,halfWidth+2],{target:'#boughtLabel'});
  await cover.waitFor({state:'detached'});
  assert.equal(await title.textContent(),'Do piekarni','touch can start on the purchased heading');
  async function flickAcrossRowSpace(direction,expected){
    const row=paper.locator('#rows .row').first();
    const name=await row.locator('.name').boundingBox(),bounds=await row.boundingBox();
    const x=Math.round((name.x+name.width+bounds.x+bounds.width)/2),y=Math.round(name.y+name.height/2);
    const stamp=Date.now()/1000;
    for(const [type,delta,ms] of [['touchStart',0,0],['touchMove',35,45],['touchMove',92,90],['touchEnd',92,125]]){
      await touch.send('Input.dispatchTouchEvent',{type,timestamp:stamp+ms/1000,
        touchPoints:type==='touchEnd'?[]:[{x:x+delta*direction,y}]});
      if(type==='touchMove')assert.equal(await row.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
    }
    await paper.getByRole('heading',{name:expected,exact:true}).waitFor();
    await cover.waitFor({state:'detached'});
  }
  await flickAcrossRowSpace(1,'Do warzywniaka');
  await flickAcrossRowSpace(-1,'Do piekarni');
  assert.equal(await paper.locator('#rows .row').count(),1,'flicking the row did not purchase the product');
  await swipeList(1,[26,halfWidth+4],{target:'#exit'});
  await cover.waitFor({state:'detached'});
  assert.equal(await title.textContent(),'Do warzywniaka','touch can also start on the close button');
  assert.equal(await paper.locator('#panel').isVisible(),false,'a swipe on a button does not activate it');
  // The next touch starts while the first sheet is still flying over the deck.
  const quickSwipe=async()=>{
    await sendTouch('touchStart',52,280);
    await sendTouch('touchMove',80,282);
    await sendTouch('touchMove',282,283);
    await sendTouch('touchEnd');
  };
  await quickSwipe();
  assert.equal(await title.textContent(),privateTitle);
  assert.ok(await cover.count(),'second gesture starts during flight');
  await quickSwipe();
  await paper.getByRole('heading',{name:'Do piekarni',exact:true}).waitFor();
  await cover.waitFor({state:'detached'});
  await page.emulateMedia({reducedMotion:'reduce'});
  await quickSwipe();
  const fade=paper.locator('#deck > .departing');
  const faded=await fade.evaluate(el=>el.getAnimations()[0].effect.getKeyframes().map(k=>[+k.opacity,k.transform]));
  assert.deepEqual(faded,[[1,undefined],[0,undefined]],'reduced motion uses a stationary dissolve');
  await fade.waitFor({state:'detached'});
  assert.equal(await title.textContent(),'Do warzywniaka');
  await menu();
  await option('Archiwum').waitFor();
  // Exercise the alternate hit targets used by touch browsers with native switches.
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'vibrate',{configurable:true,value:undefined});
    if(!('switch' in HTMLInputElement.prototype))Object.defineProperty(HTMLInputElement.prototype,'switch',{configurable:true,value:false});
  });
  await page.reload();await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>addIdea({text:'Test dotyku',list:{type:'shopping',items:['Szczypiorek']}}));
  await page.locator('#phoneShopping').tap();
  const nativeItem=paper.locator('#sheet .paper-product').filter({hasText:'Szczypiorek'});
  const nativeSquare=nativeItem.getByRole('checkbox');
  const nativeHold=nativeItem.locator('.row-touch');
  assert.ok(await nativeHold.evaluate(el=>el.tagName==='LABEL'&&!el.control&&!el.textContent),'the touch target is empty and non-editable');
  const selection=await nativeItem.locator('.name').evaluate(el=>({
    style:getComputedStyle(el).userSelect,
    cancelled:!el.firstChild.dispatchEvent(new Event('selectstart',{bubbles:true,cancelable:true})),
    calloutCancelled:!el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))
  }));
  assert.deepEqual(selection,{style:'none',cancelled:true,calloutCancelled:true});
  await nativeHold.tap();
  assert.equal(await nativeSquare.isChecked(),false);
  const cancelHit=await nativeHold.boundingBox();
  await sendTouch('touchStart',cancelHit.x+cancelHit.width/2,cancelHit.y+cancelHit.height/2);
  await nativeItem.locator('.paper-bin').waitFor();
  await sendTouch('touchCancel');
  await nativeItem.locator('.paper-bin').waitFor({state:'detached'});
  assert.equal(await nativeHold.evaluate(el=>el.control),null,'a cancelled hold disarms native feedback');
  await nativeSquare.tap();
  await paper.locator('#bought').getByRole('checkbox',{name:'Szczypiorek'}).waitFor();
  const hit=await nativeHold.boundingBox();
  await nativeHold.evaluate(el=>{
    el.dataset.toggles='0';
    el.addEventListener('change',()=>el.dataset.toggles=String(Number(el.dataset.toggles)+1));
  });
  const nativeBin=button('Usuń produkt: Szczypiorek');
  await sendTouch('touchStart',hit.x+hit.width/2,hit.y+hit.height/2);
  await nativeBin.waitFor();
  assert.ok(await nativeHold.evaluate(el=>el.control?.hasAttribute('switch')&&getComputedStyle(el.control).pointerEvents==='none'),'only a recognised hold arms the native switch');
  await sendTouch('touchEnd');
  assert.equal(await nativeHold.getAttribute('data-toggles'),'1','a stationary trusted release reaches the feedback switch');
  assert.equal(await nativeHold.evaluate(el=>el.control),null,'the native feedback switch is disarmed after release');
  await nativeHold.tap();
  assert.equal(await nativeHold.evaluate(el=>el.control),null,'dismissing the bin with a short tap is silent');
  assert.equal(await nativeHold.getAttribute('data-toggles'),'1');
  await sendTouch('touchStart',hit.x+hit.width-18,hit.y+hit.height/2);
  await nativeBin.waitFor();
  await sendTouch('touchEnd');
  assert.equal(await nativeSquare.isChecked(),true,'a hold on a purchased row leaves it purchased');
  await nativeBin.tap();
  await nativeItem.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('Owner shopping sheet: private writes, selected copy, fixed portrait dimensions, left-side arrival and settling curl, layers, menu and pointer page turn, real invitation handler, archive and reload passed.');
} finally{await browser.close();await service.close();}
