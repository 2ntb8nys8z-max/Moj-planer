import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,webkit} from 'playwright';
import permissions from './permission-fixture.cjs';
const engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
try{
 for(const reducedMotion of ['no-preference','reduce']){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion,serviceWorkers:'block'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.protocol==='blob:'||url.protocol==='data:')return route.continue();
   if(url.origin==='https://planner.test')return route.fulfill({path:path.resolve(url.pathname.slice(1)||'index.html')});
   return route.fulfill({json:{}});
  });
  await page.addInitScript(()=>{
   if(window===parent)return;
   const interval=window.setInterval,clear=window.clearInterval;
   window.noteTestIntervals=new Set();
   window.setInterval=(...args)=>{const id=interval(...args);noteTestIntervals.add(id);return id;};
   window.clearInterval=id=>{noteTestIntervals.delete(id);return clear(id);};
  });
  await page.goto('https://planner.test/');await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>{
   const cards=[{id:'private',private:true,title:'Prywatna',items:[]},
    {id:'shared-test',shared:true,invitationShared:true,hadGuests:false,members:[],title:'Lista wspólna świąteczna',items:[]},
    {id:'legacy-test',shared:true,legacy:true,hadGuests:false,members:[],title:'Dotychczasowa wspólna',items:[]},
    {id:'prepared-test',shared:true,hadGuests:false,members:[],title:'Przygotowany link',items:[]}];
   window.ownerPaperData={...ownerPaperData,list:async()=>structuredClone(cards),activate(){},refresh:async()=>{
    await new Promise(resolve=>setTimeout(resolve,150));
    cards[1].members=[{id:'zosia',nick:'Zosia'},{id:'zosia-2',nick:'Zosia'}];cards[1].hadGuests=true;
   }};
   openOwnerPaper();
  });
  const handle=await page.locator('#ownerPaperDialog iframe[data-paper-ready]').waitFor().then(()=>page.locator('#ownerPaperDialog iframe').elementHandle());
  const frame=await handle.contentFrame();
  await frame.waitForFunction(()=>!motion.length);
  const covered=await frame.locator('.underlay[data-list-index="1"]').evaluate(el=>({
   note:!el.querySelector('.snapshot-noteMount').hidden&&getComputedStyle(el.querySelector('.snapshot-noteMount')).visibility==='visible',
   grid:el.querySelector('header').classList.contains('is-shared')
  }));
  assert.deepEqual(covered,{note:true,grid:true},'covered shared sheet already has its participants panel and final header layout');
  assert.equal(await frame.locator('.underlay[data-list-index="2"] .snapshot-noteMount').evaluate(el=>!el.hidden),true,
   'legacy shared sheet has the panel before its first server read');
  assert.equal(await frame.locator('.underlay[data-list-index="3"] .snapshot-noteMount').evaluate(el=>el.hidden),true,
   'preparing a link alone does not display a participants panel');
  await frame.evaluate(()=>turnBySwipe(1,.8));
  await frame.waitForFunction(()=>card().id==='shared-test');
  const initial=await frame.evaluate(()=>{
   const title=$('title'),header=title.closest('header');
   return {note:!$('noteMount').hidden&&getComputedStyle($('noteMount')).visibility==='visible',grid:header.classList.contains('is-shared'),width:title.offsetWidth,height:header.offsetHeight};
  });
  assert.equal(initial.note,true,'participants panel is present from the first swipe frame');
  await frame.waitForFunction(()=>!motion.length);
  const before=await frame.evaluate(()=>({width:$('title').offsetWidth,height:$('title').closest('header').offsetHeight}));
  await frame.evaluate(()=>refresh());
  const after=await frame.evaluate(()=>({width:$('title').offsetWidth,height:$('title').closest('header').offsetHeight}));
  assert.deepEqual({width:initial.width,height:initial.height},before,'landing does not reflow the header');
  assert.deepEqual(after,before,'delayed participant data does not reflow the title');
  assert.equal(await frame.locator('#peopleCount').textContent(),'3 osoby');
  const holidayTitle=frame.getByRole('heading',{name:'Wspólna świąteczna',exact:true});
  await holidayTitle.waitFor();
  const headerLayout=await holidayTitle.evaluate(heading=>{
   const range=document.createRange(),ink=heading.querySelector('#title'),header=heading.closest('header');
   range.selectNodeContents(ink);
   const lines=[...range.getClientRects()];
   const note=document.querySelector('#noteMount').getBoundingClientRect();
   const close=document.querySelector('#exit').getBoundingClientRect();
   return {divider:getComputedStyle(header).borderBottomWidth,lineCount:lines.length,clear:lines.every(line=>line.right<note.left),
    closeLeft:close.right<note.left,noteBelowClose:note.top>close.top};
  });
  assert.deepEqual(headerLayout,{divider:'0px',lineCount:2,clear:true,closeLeft:true,noteBelowClose:true});
  await frame.getByRole('button',{name:'Zmień nazwę listy'}).tap();
  assert.equal(await frame.getByLabel('Nazwa listy',{exact:true}).inputValue(),'Lista wspólna świąteczna',
   'the compact heading does not rename the saved list');
  await frame.getByRole('button',{name:'Zamknij okno'}).tap();
  const lockCycles=await frame.evaluate(()=>{
   const note=$('noteMount').firstElementChild;
   setNoteOpen(note,true,false);
   const shape=()=>({height:note.offsetHeight,rows:[...note.querySelectorAll('li')].map(row=>row.offsetTop)});
   const initial=shape(),failures=[];
   for(let cycle=0;cycle<20;cycle++){
    const blocked=cycle%2===0;
    for(const member of card().members)member.revoked=blocked;
    render();
    const rows=[...note.querySelectorAll('.note-names li')];
    if(JSON.stringify(shape())!==JSON.stringify(initial))failures.push('layout');
    if(rows.length!==2||rows.some(row=>row.textContent!=='Zosia'))failures.push('names');
    if(rows.some(row=>getComputedStyle(row).textDecorationLine.includes('line-through')!==blocked))failures.push('strike');
    if(!note.querySelector('.note-wait').hidden)failures.push('extra status');
   }
   return failures;
  });
  assert.deepEqual(lockCycles,[],'blocking all participants preserves rows, order and note size, with a reversible strike');
  const longName=await frame.evaluate(()=>{
   const long='Aleksandra Katarzyna Bardzo Długie Nazwisko Kowalska';
   card().members[0].nick=long;render();
   const row=$('noteMount').querySelector('.note-names li'),style=getComputedStyle(row);
   const result={nowrap:style.whiteSpace==='nowrap',ellipsis:style.textOverflow==='ellipsis',clipped:row.scrollWidth>row.clientWidth,full:row.title===long&&row.textContent===long};
   card().members[0].nick='Zosia';render();return result;
  });
  assert.deepEqual(longName,{nowrap:true,ellipsis:true,clipped:true,full:true},'owner note truncates long names without changing stored names');
  const baseline=await frame.evaluate(()=>({nodes:document.querySelectorAll('#deck *').length,intervals:noteTestIntervals.size}));
  // Increase the playback rate only after checking the first real transition.
  for(let cycle=0;cycle<10;cycle++){
   for(let direction of [-1,1]){
    await frame.evaluate(direction=>{turnBySwipe(direction,.8);for(const animation of motion)animation.playbackRate=8;},direction);
    await frame.waitForFunction(()=>!motion.length);
   }
  }
  const final=await frame.evaluate(()=>({nodes:document.querySelectorAll('#deck *').length,intervals:noteTestIntervals.size}));
  assert.deepEqual(final,baseline,'20 swipes retain the same DOM and interval counts');
  assert.equal(await frame.locator('.arriving,.departing,.curved-paper-face,.stack-fold').count(),0,'temporary surfaces are cleaned');
  assert.equal(await frame.locator('#noteMount').count(),1,'one live participants panel');
  assert.deepEqual(errors,[]);
  await page.evaluate(()=>exitOwnerPaper());
  assert.equal(await page.locator('#ownerPaperDialog iframe').count(),0);
  await page.close();console.log('Participants panel and title stay synchronized; 20 swipes clean up correctly, '+reducedMotion);
 }
}finally{await browser.close();}
