import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit} from 'playwright';
import fixture from './legacy-shopping-worker-fixture.cjs';
import permissions from './permission-fixture.cjs';

const {worker,db,env,token}=await fixture.legacyShoppingWorker();
const base='https://2ntb8nys8z-max.github.io/Moj-planer/';
const id=crypto.randomUUID(),invite=crypto.randomUUID(),actor=crypto.randomUUID();
const engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const exe=engine===webkit?process.env.PLANNER_WEBKIT:process.env.PLANNER_CHROMIUM;
const browser=await engine.launch(exe?{executablePath:exe}:{});
try{
  async function api(action,body,owner=false){
    const res=await worker.fetch(new Request('https://example.test/shopping/'+action,{method:'POST',
      headers:{'Content-Type':'application/json',...(owner?{Authorization:'Bearer '+token}:{})},
      body:JSON.stringify({id,...body})}),env);
    const data=await res.json();
    assert.ok(res.ok,action+': '+(data.error||res.status));return data;
  }
  // The installation has a saved ID and title, but no local copy of the older server rows.
  await api('publish',{revision:0,title:'Zakupy rodzinne',inviteOnly:true,rows:[
    {key:'bread',text:'Chleb',done:false,by:''},{key:'tea',text:'Herbata',done:false,by:''}
  ]},true);
  await api('invite',{invite,seats:2,canAdd:true},true);
  const joined=await api('join',{actor,invite,nick:'Zosia'});
  await api('mark',{actor,keys:['tea'],done:true,revision:joined.revision});
  await api('add',{actor,itemId:crypto.randomUUID(),text:'Masło'});
  const initial=await api('read',{},true);
  const owner=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
  const actions=[];
  await owner.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.pathname.startsWith('/shopping/')){
      actions.push(url.pathname);
      const result=await worker.fetch(new Request(url,{method:request.method(),headers:await request.allHeaders(),body:request.postDataBuffer()}),env);
      return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
    }
    if(url.href.startsWith(base))return route.fulfill({path:path.resolve(url.pathname.slice('/Moj-planer/'.length)||'index.html')});
    return route.fulfill({json:{}});
  });
  const page=await owner.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'?source=home-screen');await permissions.dismissInitialPermissions(page);
  await page.evaluate(async({token,id})=>{
    saveShopping('id',id);saveShopping('title','Zakupy rodzinne');await setupShoppingOwner(token);
    addIdea({text:'Moje produkty',list:{type:'shopping',items:['Tylko prywatne']}});
  },{token,id});
  const paper=page.frameLocator('#ownerPaperDialog iframe');
  const sheet=paper.locator('#sheet');
  const size=()=>sheet.evaluate(el=>[el.offsetWidth,el.offsetHeight]);
  const button=name=>paper.getByRole('button',{name,exact:true});
  await page.locator('#phoneShopping').tap();
  await paper.locator('#rows').getByText('Tylko prywatne').waitFor();
  assert.equal(await paper.locator('#rows .shopping-author').count(),0,'private products have no author initials');
  const privateSize=await size();
  assert.equal(await paper.locator('.underlay').count(),1);
  await sheet.press('ArrowRight');
  await paper.getByRole('heading',{name:'Zakupy rodzinne',exact:true}).waitFor();
  const toggle=paper.locator('#people');
  await toggle.getByText('2 osoby').waitFor();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  const settings=paper.getByRole('button',{name:'Ustawienia uczestników'});
  assert.equal(await settings.count(),0,'the folded note has no settings in the accessibility tree');
  const firstProduct=paper.locator('#rows .row').first();
  const firstY=(await firstProduct.boundingBox()).y;
  const header=paper.locator('#sheet header'),line=(await header.boundingBox()).y+(await header.boundingBox()).height;
  await toggle.tap();
  await paper.locator('#noteMount').getByText('Zosia',{exact:true}).waitFor();
  const opened=await paper.locator('#noteMount aside').boundingBox();
  assert.ok(opened.y+opened.height>line,'the open note extends below the heading');
  assert.equal((await firstProduct.boundingBox()).y,firstY,'opening leaves the products in place');
  assert.ok(await settings.isVisible());
  await settings.tap();
  assert.equal(await page.locator('#phoneSettingsModal').getAttribute('data-settings-motion'),'open','reduced motion goes straight to the sheet');
  await page.locator('#phoneSettingsButton').tap();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.ok(await page.locator('#shoppingModal').isHidden());
  assert.deepEqual(await size(),privateSize);
  assert.equal(await paper.locator('.shopping-author').count(),0,'legacy product rows do not show authors');
  await paper.getByRole('button',{name:'Ustawienia listy',exact:true}).tap();
  const addedProducts=page.locator('#phoneSettingsModal .shopping-added-products');
  assert.ok(await addedProducts.getByText('Masło',{exact:true}).isVisible());
  assert.ok((await addedProducts.textContent()).includes('Dodane przez: Zosia'));
  assert.equal(await addedProducts.getByText('Chleb',{exact:true}).count(),0,'owner additions stay out of the list');
  await page.getByRole('button',{name:'Zamknij ustawienia',exact:true}).tap();
  assert.ok(await paper.locator('#bought').getByRole('checkbox',{name:'Herbata'}).isDisabled());
  assert.equal((await api('read',{},true)).revision,initial.revision,'merely opening the sheet must not republish it');
  await button('Dodaj').tap();await paper.getByLabel('Nazwa produktu').fill('Oliwa');await paper.locator('form button').tap();
  await paper.locator('#rows').getByText('Oliwa').waitFor();
  const bread=paper.locator('#rows .row').filter({hasText:'Chleb'});
  assert.equal(await bread.locator('.shopping-author').count(),0,'owner entries have no author initials');
  await bread.locator('.name').tap();
  assert.equal(await bread.getByRole('checkbox').isChecked(),false);
  await bread.getByRole('checkbox').tap();
  await paper.locator('#bought .row').filter({hasText:'Chleb'}).waitFor();
  await page.waitForFunction(()=>!legacyPaperDirty&&!shoppingSyncBusy);
  const guestView=await api('read',{actor});
  assert.equal(guestView.rows.find(row=>row.key==='bread').by,'Robert');
  assert.ok(guestView.rows.some(row=>row.text==='Oliwa'));
  assert.ok(!guestView.rows.some(row=>row.text==='Tylko prywatne'));
  const oil=guestView.rows.find(row=>row.text==='Oliwa');
  await api('mark',{actor,keys:[oil.key],done:true,revision:guestView.revision});
  await paper.locator('#bought .row').filter({hasText:'Oliwa'}).getByText('Zosia',{exact:true}).waitFor();
  const boughtOil=paper.locator('#bought .paper-product').filter({hasText:'Oliwa'});
  assert.equal(await boughtOil.locator('.shopping-author').count(),0);
  assert.deepEqual(await boughtOil.locator('.sig:visible').allTextContents(),['Zosia']);
  await boughtOil.locator('.name').click({delay:620});
  await boughtOil.locator('.paper-bin').waitFor();
  assert.equal(await boughtOil.locator('.sig:visible').count(),0,'the buyer gives way to the bin');
  await paper.locator('#pendingHeading').tap();
  assert.deepEqual(await boughtOil.locator('.sig:visible').allTextContents(),['Zosia'],'dismissing restores the buyer');
  await page.emulateMedia({reducedMotion:'no-preference'});
  const butter=paper.locator('#rows .row').filter({hasText:'Masło'});
  const markerStart=await butter.evaluate(el=>{
    const row=el.parentElement,next=el.ownerDocument.getElementById('boughtLabel');
    const start={height:row.offsetHeight,neighbor:next.getBoundingClientRect().top};
    const samples=[];
    el.ownerDocument.defaultView.removalSamples=samples;
    function frame(){
      if(!row.isConnected)return;
      if(row.classList.contains('has-bin')){
        const name=el.querySelector('.name');
        samples.push({mask:parseFloat(getComputedStyle(row,'::before').maskPosition),
          height:row.offsetHeight,neighbor:next.getBoundingClientRect().top,
          flight:name.getAnimations()[0]?.effect.getTiming().duration,
          collapse:row.getAnimations().find(a=>a.effect.getKeyframes().some(k=>'height' in k))?.effect.getTiming().duration});
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return start;
  });
  await butter.click({delay:620});
  assert.equal(await butter.getByRole('checkbox').isChecked(),false);
  const butterBin=paper.locator('.paper-product.has-bin .paper-bin');
  await butterBin.waitFor();
  assert.equal(await butter.locator('.shopping-author:visible').count(),0,'no author label is created when revealing the bin');
  assert.ok(await butter.locator('.name').isVisible());
  const artwork=await butterBin.evaluate(async el=>{
    const lid=el.querySelector('.bin-lid'),arrow=el.querySelector('.bin-arrow');
    await Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished));
    const shaft=arrow.children[5],end=shaft.getTotalLength();
    const tip=shaft.getPointAtLength(end),before=shaft.getPointAtLength(end-1);
    const mouth=el.querySelector('.bin-mouth'),level=mouth.cy.baseVal.value;
    const projected=new DOMPoint(tip.x+(tip.x-before.x)*(level-tip.y)/(tip.y-before.y),level);
    return {tilt:new DOMMatrix(getComputedStyle(lid).transform).b,
      stroke:getComputedStyle(arrow.firstElementChild).animationName,
      inBin:tip.y<level-mouth.ry.baseVal.value && mouth.isPointInFill(projected)};
  });
  assert.ok(artwork.tilt>.5&&artwork.inBin&&artwork.stroke==='bin-arrow-stroke','the lid opens at reveal and the drawn arrow points into the mouth');
  const marker=await butter.evaluate(el=>{
    const row=el.parentElement,ink=getComputedStyle(row,'::before');
    return {duration:ink.animationDuration,name:ink.animationName,scale:new DOMMatrix(getComputedStyle(row).transform).a};
  });
  assert.equal(marker.name,'marker-stroke');
  assert.equal(marker.duration,'0.43s');
  assert.ok(Math.abs(marker.scale-1.03)<.001);
  await button('Usuń produkt: Masło').tap();
  await paper.locator('#rows .row').filter({hasText:'Masło'}).waitFor({state:'detached'});
  await page.waitForFunction(()=>!legacyPaperDirty&&!shoppingSyncBusy);
  const samples=await paper.locator('#sheet').evaluate(el=>el.ownerDocument.defaultView.removalSamples);
  assert.ok(samples.some(s=>s.mask>10&&s.mask<90),'the nib crosses the row before it is fully marked');
  assert.ok(samples.some(s=>s.flight===380&&!s.collapse&&Math.abs(s.neighbor-markerStart.neighbor)<1),
    'the next section stays still during the flight');
  assert.ok(samples.some(s=>s.collapse===300&&s.height>0&&s.height<markerStart.height&&s.neighbor<markerStart.neighbor-1),
    'after landing the gap closes progressively and the next section follows');
  assert.ok(!(await api('read',{actor})).rows.some(row=>row.text==='Masło'));
  const rename=button('Zmień nazwę listy'),titleBox=paper.getByLabel('Nazwa listy',{exact:true});
  await rename.tap();
  assert.equal(await titleBox.getAttribute('enterkeyhint'),'done');
  assert.equal(await button('Zapisz').count(),0);
  await titleBox.fill('Anulowana nazwa');await paper.locator('#dismiss').tap();
  await paper.getByRole('heading',{name:'Zakupy rodzinne',exact:true}).waitFor();
  await page.evaluate(()=>{
    const change=ownerPaperData.change;
    window.renames=[];
    ownerPaperData.change=(id,changeSet)=>{
      if(changeSet.type==='rename')window.renames.push(changeSet.title);
      return change.call(ownerPaperData,id,changeSet);
    };
  });
  await rename.tap();
  await titleBox.fill('Pierwsza nazwa');await titleBox.press('Enter');
  await paper.getByRole('heading',{name:'Pierwsza nazwa',exact:true}).waitFor();
  await rename.tap();await titleBox.fill('Druga nazwa');
  await titleBox.evaluate(el=>el.blur());
  await paper.getByRole('heading',{name:'Druga nazwa',exact:true}).waitFor();
  await rename.tap();await titleBox.fill('Dom i ogród');
  // Simulate a keyboard which retracts while the field keeps focus in the iframe.
  await page.evaluate(()=>{
    const viewport=window.visualViewport,height=viewport.height;
    Object.defineProperty(viewport,'height',{configurable:true,value:height-270});
    viewport.dispatchEvent(new Event('resize'));
    delete viewport.height;viewport.dispatchEvent(new Event('resize'));
  });
  await paper.getByRole('heading',{name:'Dom i ogród'}).waitFor();
  await page.waitForFunction(()=>!legacyPaperDirty&&!shoppingSyncBusy);
  assert.deepEqual(await page.evaluate(()=>window.renames),['Pierwsza nazwa','Druga nazwa','Dom i ogród']);
  assert.equal((await api('read',{actor})).title,'Dom i ogród');
  assert.equal((await api('invite-info',{invite})).available,true,'existing unspent seat survives');
  const otherActor=crypto.randomUUID();
  await api('join',{actor:otherActor,invite,nick:'Zosia'});
  await toggle.getByText('3 osoby').waitFor();
  await toggle.tap();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await paper.locator('#noteMount aside[data-open="true"]:not(.unrolling)').waitFor();
  const gear=page.locator('#phoneSettingsButton');
  const dockBox=await page.locator('#ownerPaperDialog .phone-bottom-bar').boundingBox();
  const gearBox=await gear.boundingBox();
  assert.ok(gearBox.y<dockBox.y,'shopping settings moved above the card');
  if(process.env.SHOPPING_NOTE_SCREENSHOT)await page.screenshot({path:process.env.SHOPPING_NOTE_SCREENSHOT});
  await settings.tap();
  const modal=page.locator('#phoneSettingsModal');
  await modal.locator('.settings-grow-glass').waitFor();
  await page.waitForFunction(()=>document.querySelector('#phoneSettingsModal').dataset.settingsMotion==='spreading');
  await page.locator('#phoneSettingsModal[data-settings-motion="open"]').waitFor();
  const access=modal.locator('#shoppingAccessDialog');
  assert.deepEqual((await access.innerText()).split(/\s+/),['Zosia','Zosia']);
  const panelBox=await modal.locator('.phone-settings-sheet').boundingBox();
  assert.ok(Math.abs(panelBox.x-(dockBox.x+8))<2 && panelBox.y+panelBox.height<dockBox.y,'member panel stays above the same navigation');
  assert.ok(panelBox.width>gearBox.width && panelBox.width<250);
  assert.equal(await modal.getByRole('button',{name:/powiadomienia|dołączanie|Zaproś osobę/i}).count(),0);
  const rows=access.locator('#shoppingInviteMembers .access-person');
  const lock=rows.nth(0).getByRole('button',{name:'Zablokuj dostęp: Zosia'});
  const restore=rows.nth(0).getByRole('button',{name:'Przywróć dostęp: Zosia'});
  const second=rows.nth(1).getByRole('button',{name:'Zablokuj dostęp: Zosia'});
  const secondKey=await second.getAttribute('data-member-key');
  const rowY=()=>rows.evaluateAll(items=>items.map(item=>item.getBoundingClientRect().y));
  const initialY=await rowY();
  const topNote=paper.locator('#noteMount aside');
  const topShape=()=>topNote.evaluate(note=>({height:note.offsetHeight,rows:[...note.querySelectorAll('li')].map(row=>row.offsetTop)}));
  const initialNote=await topShape();
  await page.emulateMedia({reducedMotion:'no-preference'});
  const openBow=await rows.nth(0).locator('[data-bow]').getAttribute('d');
  if(process.env.SHOPPING_ACCESS_SCREENSHOT)await page.screenshot({path:process.env.SHOPPING_ACCESS_SCREENSHOT});
  await lock.tap();
  await restore.waitFor();
  assert.deepEqual((await access.innerText()).split(/\s+/),['Zosia','Zosia']);
  assert.notEqual(await rows.nth(0).locator('[data-bow]').getAttribute('d'),openBow);
  assert.ok((await api('read',{},true)).removedParticipants.some(m=>m.nick==='Zosia'));
  assert.deepEqual(await rowY(),initialY);
  assert.equal(await second.getAttribute('data-member-key'),secondKey);
  await paper.locator('#sheet').evaluate(el=>el.ownerDocument.defaultView.refresh());
  await paper.locator('#noteMount .note-names li.is-blocked').waitFor({state:'attached'});
  assert.deepEqual(await paper.locator('#noteMount .note-names li').allTextContents(),['Zosia','Zosia']);
  assert.deepEqual(await topShape(),initialNote,'top note keeps size and row order after a real legacy lock');
  await assert.rejects(api('read',{actor}),/wymaga zaproszenia/);
  assert.ok((await api('read',{actor:otherActor})).rows.length);
  await gear.tap();await access.waitFor({state:'hidden'});
  await toggle.tap();await settings.tap();
  await page.locator('#phoneSettingsModal[data-settings-motion="open"]').waitFor();
  await restore.waitFor();
  assert.equal(await second.getAttribute('data-member-key'),secondKey);
  await restore.tap();
  await lock.waitFor();
  assert.deepEqual(await rowY(),initialY);
  assert.equal(await second.getAttribute('data-member-key'),secondKey);
  assert.equal(await rows.nth(0).locator('[data-bow]').getAttribute('d'),openBow);
  await paper.locator('#sheet').evaluate(el=>el.ownerDocument.defaultView.refresh());
  await paper.locator('#noteMount .note-names li.is-blocked').waitFor({state:'detached'});
  assert.deepEqual(await topShape(),initialNote,'top note keeps its geometry after access is restored');
  assert.ok((await api('read',{actor})).rows.length);
  await modal.evaluate(el=>{
    window.closeStages=[];
    new MutationObserver(()=>{
      if(el.dataset.settingsMotion)window.closeStages.push(el.dataset.settingsMotion);
    }).observe(el,{attributes:true,attributeFilter:['data-settings-motion']});
  });
  await gear.tap();
  await access.waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>window.closeStages),['closing','lowering','returning']);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.equal(await paper.locator('#noteMount [data-settings-source]').count(),0);
  await page.emulateMedia({reducedMotion:'reduce'});
  await button('Udostępnij').tap();await page.locator('#phoneSettingsModal[open] #shoppingInviteDialog').waitFor();
  await page.locator('#shoppingInviteClose').tap();
  assert.ok(await paper.getByRole('heading',{name:'Dom i ogród'}).isVisible());
  await button('Zamknij zakupy').tap();
  assert.deepEqual(await page.evaluate(()=>ideas.flatMap(i=>i.list?.items||[]).map(i=>i.text)),['Tylko prywatne']);
  await page.reload();await permissions.dismissInitialPermissions(page);
  await page.locator('#phoneShopping').tap();await paper.getByRole('heading',{name:'Główna lista'}).waitFor();
  assert.equal(await paper.locator('#more').count(),0);
  await button('Ustawienia listy').tap();
  const listSettings=page.locator('#phoneSettingsModal[open]');
  await listSettings.getByRole('button',{name:'Archiwum',exact:true}).waitFor();
  assert.equal(await listSettings.getByRole('button',{name:'Zestawienie list źródłowych'}).count(),0);
  await page.locator('#phoneSettingsButton').tap();await button('Zamknij zakupy').tap();
  await page.evaluate(()=>applyVoiceUiAction(null,{type:'shopping_summary'}));
  await page.locator('#shoppingResumeLegacy').tap();await paper.getByRole('heading',{name:'Dom i ogród'}).waitFor();
  assert.ok(await page.locator('#shoppingModal').isHidden());
  assert.ok(await paper.locator('#bought').getByText('Herbata').isVisible());
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Fresh tap required','NotAllowedError');}}));
  await button('Udostępnij').tap();
  await page.locator('#shoppingPrepareInvite').tap();
  await page.locator('#shoppingInviteStatus').getByText(/Stuknij/).waitFor();
  assert.ok(await paper.getByRole('heading',{name:'Dom i ogród'}).isVisible());
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('Cancelled','AbortError');}}));
  await page.locator('#shoppingShareInvite').tap();
  assert.equal(await page.evaluate(()=>shoppingPaperMotion),null,'legacy cancellation leaves the current sheet in place');
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{}}));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#shoppingShareInvite').tap();
  await page.waitForFunction(()=>shoppingPaperMotion?.source&&shoppingPaperMotion.snapshot&&shoppingPaperMotion.progress>.1);
  assert.equal(await page.locator('#ownerPaperDialog .shopping-paper-canvas').count(),1);
  assert.ok(await page.locator('#shoppingModal').isHidden(),'legacy invitation folds the same live sheet');
  await page.waitForFunction(()=>!document.getElementById('ownerPaperDialog').open&&!shoppingPaperMotion);
  assert.equal(await page.locator('.shopping-paper-canvas,.settings-grow-glass').count(),0);
  assert.ok(!actions.includes('/shopping/create'));
  assert.deepEqual(errors,[]);
  console.log('Legacy list: stack, real server read without republishing, owner and guest purchases, signatures, existing invitation, members, native invitation controls, cached reopen and voice summary verified.');
}finally{await browser.close();db.close();}
