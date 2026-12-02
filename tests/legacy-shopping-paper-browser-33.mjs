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
  const privateSize=await size();
  assert.equal(await paper.locator('.underlay').count(),1);
  await paper.locator('#choose').tap();
  await paper.getByRole('button',{name:/Zakupy rodzinne.*Dotychczasowa/}).tap();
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
  assert.ok(opened.y+opened.height>line,'the note overlaps the header rule');
  assert.equal((await firstProduct.boundingBox()).y,firstY,'opening leaves the products in place');
  assert.ok(await settings.isVisible());
  await settings.tap();
  assert.equal(await page.locator('#shoppingAccessDialog').getAttribute('data-note-trip'),'open','reduced motion goes straight to the sheet');
  await page.locator('#shoppingAccessDialog[open]').getByRole('button',{name:'Zamknij kartkę'}).tap();
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.ok(await page.locator('#shoppingModal').isHidden());
  assert.deepEqual(await size(),privateSize);
  assert.ok(await paper.locator('#rows .row').filter({hasText:'Masło'}).getByText('(Zosia)').isVisible());
  assert.ok(await paper.locator('#bought').getByRole('checkbox',{name:'Herbata'}).isDisabled());
  assert.equal((await api('read',{},true)).revision,initial.revision,'merely opening the sheet must not republish it');
  await button('Dodaj').tap();await paper.getByLabel('Nazwa produktu').fill('Oliwa');await paper.locator('form button').tap();
  await paper.locator('#rows').getByText('Oliwa').waitFor();
  const bread=paper.locator('#rows .row').filter({hasText:'Chleb'});
  await bread.locator('.sig').tap();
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
  await paper.locator('#bought .row').filter({hasText:'Oliwa'}).getByText('(Zosia)').waitFor();
  const boughtOil=paper.locator('#bought .paper-product').filter({hasText:'Oliwa'});
  assert.equal(await boughtOil.locator('.sig:visible').count(),2);
  await boughtOil.locator('.name').click({delay:620});
  await boughtOil.locator('.paper-bin').waitFor();
  assert.equal(await boughtOil.locator('.sig:visible').count(),0,'both author and buyer disappear in delete mode');
  await paper.locator('#pendingHeading').tap();
  assert.equal(await boughtOil.locator('.sig:visible').count(),2,'dismissing restores both signatures');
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
  assert.equal(await butter.locator('.sig:visible').count(),0,'Zosia gives way to the bin');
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
  await toggle.tap();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await paper.locator('#noteMount aside[data-open="true"]:not(.unrolling)').waitFor();
  const origin=await paper.locator('#noteMount aside').boundingBox();
  if(process.env.SHOPPING_NOTE_SCREENSHOT)await page.screenshot({path:process.env.SHOPPING_NOTE_SCREENSHOT});
  await settings.tap();
  const travel=await page.locator('#shoppingAccessDialog').evaluate(dialog=>{
    const animation=dialog.getAnimations().find(a=>a.effect.target===dialog && a.effect.getKeyframes().some(k=>k.transform));
    if(!animation)return null;
    animation.pause();
    const sheet=dialog.querySelector('.access-sheet'),duration=animation.effect.getTiming().duration;
    const boxes=[0,.5,1].map(t=>{
      animation.currentTime=t*duration;
      const b=sheet.getBoundingClientRect();return {width:b.width,x:b.x+b.width/2,y:b.y+b.height/2};
    });
    animation.play();
    return boxes;
  });
  assert.ok(travel,'the actual access sheet travels out of the note');
  assert.ok(Math.abs(travel[0].x-origin.x-origin.width/2)<3 && Math.abs(travel[0].y-origin.y-origin.height/2)<3,JSON.stringify({origin,travel}));
  assert.ok(Math.abs(travel[0].width-origin.width)<5 && travel[0].width<travel[1].width && travel[1].width<travel[2].width);
  await page.locator('#shoppingAccessDialog[data-note-trip="open"]').waitFor();
  await page.locator('#shoppingAccessDialog[open]').getByText('Zosia',{exact:true}).waitFor();
  const access=page.locator('#shoppingAccessDialog[open]');
  await access.getByRole('heading',{name:'Uczestnicy listy'}).waitFor();
  assert.ok(await access.locator('.access-paper image').count()===3);
  assert.ok(await access.locator('.access-tape').evaluate(el=>el.complete&&el.naturalWidth>0));
  assert.equal(await access.getByRole('button',{name:/powiadomienia|dołączanie/i}).count(),0);
  const lock=access.getByRole('button',{name:'Zablokuj dostęp: Zosia'});
  await page.emulateMedia({reducedMotion:'no-preference'});
  const openBow=await access.locator('[data-bow]').getAttribute('d');
  if(process.env.SHOPPING_ACCESS_SCREENSHOT)await page.screenshot({path:process.env.SHOPPING_ACCESS_SCREENSHOT});
  await lock.tap();
  await access.getByText('Dostęp zablokowany',{exact:true}).waitFor();
  assert.notEqual(await access.locator('[data-bow]').getAttribute('d'),openBow);
  assert.ok((await api('read',{},true)).removedParticipants.some(m=>m.nick==='Zosia'));
  await access.getByRole('button',{name:'Przywróć dostęp: Zosia'}).tap();
  await lock.waitFor();
  assert.equal(await access.locator('[data-bow]').getAttribute('d'),openBow);
  assert.ok((await api('read',{actor})).rows.length);
  await page.locator('#shoppingAccessDone').tap();
  await page.locator('#shoppingAccessDialog[data-note-trip="return"]').waitFor();
  await access.waitFor({state:'hidden'});
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.equal(await paper.locator('#noteMount [data-access-origin]').count(),0);
  await page.emulateMedia({reducedMotion:'reduce'});
  await button('Udostępnij').tap();await page.locator('#shoppingInviteDialog[open]').waitFor();
  await page.locator('#shoppingInviteClose').tap();
  assert.ok(await paper.getByRole('heading',{name:'Dom i ogród'}).isVisible());
  await button('Zamknij zakupy').tap();
  assert.deepEqual(await page.evaluate(()=>ideas.flatMap(i=>i.list?.items||[]).map(i=>i.text)),['Tylko prywatne']);
  await page.reload();await permissions.dismissInitialPermissions(page);
  await page.locator('#phoneShopping').tap();await paper.getByRole('heading',{name:'Moja lista'}).waitFor();
  assert.equal(await paper.locator('#more').count(),0);
  await paper.locator('#choose').tap();
  assert.equal(await paper.getByRole('button',{name:'Zestawienie list źródłowych'}).count(),0);
  await button('Zamknij okno').tap();await button('Zamknij zakupy').tap();
  await page.evaluate(()=>applyVoiceUiAction(null,{type:'shopping_summary'}));
  await page.locator('#shoppingResumeLegacy').tap();await paper.getByRole('heading',{name:'Dom i ogród'}).waitFor();
  assert.ok(await page.locator('#shoppingModal').isHidden());
  assert.ok(await paper.locator('#bought').getByText('Herbata').isVisible());
  assert.ok(!actions.includes('/shopping/create'));
  assert.deepEqual(errors,[]);
  console.log('Legacy list: stack, real server read without republishing, owner and guest purchases, signatures, existing invitation, members, native invitation controls, cached reopen and voice summary verified.');
}finally{await browser.close();db.close();}
