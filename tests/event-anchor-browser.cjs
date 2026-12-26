const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium,webkit}=require('playwright');
const kind=process.env.PLANNER_BROWSER||'chromium',engine=kind==='webkit'?webkit:chromium,out='test-results/event-anchor-'+kind;
const live=process.env.PLANNER_LIVE_URL,origin=live?new URL(live).origin:'https://planner.test';
const mime={'.svg':'image/svg+xml','.html':'text/html','.js':'application/javascript','.webp':'image/webp','.woff2':'font/woff2','.ttf':'font/ttf','.mp4':'video/mp4','.json':'application/json'};
(async()=>{fs.mkdirSync(out,{recursive:true});const browser=await engine.launch({headless:true,...(engine===chromium?{args:['--no-sandbox'],...(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{})}: {})});try{
 for(const [width,height] of [[390,844],[320,568],[430,932]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'Europe/Berlin'}),page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(15000);
  await page.route('**/*',route=>{const url=new URL(route.request().url()),file=path.resolve(url.pathname.slice(1)||'index.html');if(url.protocol==='blob:'||url.protocol==='data:')return route.continue();if(url.origin===origin){if(live)return route.continue();if(file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({body:fs.readFileSync(file),contentType:mime[path.extname(file)]||'application/octet-stream'});}if(route.request().resourceType()==='script')return route.fulfill({body:'',contentType:'application/javascript'});return route.fulfill({json:{requiresAccess:false}})});
  await page.goto(live||origin);await require('./permission-fixture.cjs').dismissInitialPermissions(page);await page.evaluate(()=>document.fonts.ready);
  const withTravel=width!==430;
  await page.evaluate(withTravel=>{
   showPlannerWeather=async()=>{};
   const api=plannerApiRequest;
   plannerApiRequest=(url,...args)=>url==='/routes/compute'?Promise.resolve({route:{available:true,durationMinutes:27}}):api(url,...args);
   selected=new Date('2026-12-24T12:00:00');
   tasks=Array.from({length:10},(_,i)=>({id:'ev'+i,title:'Spotkanie',time:(10+i)+':00',endTime:(11+i)+':00',date:'2026-12-24',location:'Rynek 1, Wrocław'}));
   if(withTravel)tasks[3].location='Leśna 2, Wrocław';
   renderAll();document.querySelector('.app').inert=false;
  },withTravel);
  const controls=page.locator('#taskList .okti-route-controls[data-destination-event-id="ev4"]');
  if(withTravel)await controls.filter({hasText:'27 min'}).waitFor();
  const tile=page.locator('#taskList [data-event-id="ev4"]').first();
  await tile.waitFor();
  for(const [name,y] of [['mid',height*.5],['low',height*.69],...(width===390?[['under',height*.88]]:[]),['high',Math.max(262,height*.36)]]){
   await tile.evaluate((n,y)=>{const list=document.getElementById('taskList'),r=n.getBoundingClientRect();list.scrollTop+=r.top+r.height/2-y},y);
   await page.waitForTimeout(300);
   const target=await tile.boundingBox(),x=Math.round(target.x+22),tap=Math.round(target.y+target.height*.35);
   assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-event-id]')?.dataset.eventId,[x,tap]),'ev4');
   const resting=withTravel?await controls.boundingBox():null;
   await page.touchscreen.tap(x,tap);
   await page.waitForFunction(()=>!document.getElementById('eventModal').classList.contains('hidden')&&!OktiEventMotion.getState(),null,{timeout:4000});
   const card=await page.locator('.event-sheet').boundingBox(),dock=await page.locator('#eventVoice').boundingBox();
   console.log(width,name,tap,card.y+card.height/2);
   await page.screenshot({path:out+'/anchor-'+width+name+'.png'});
   assert.ok(card.y>=11&&card.y+card.height<=dock.y-8);
   assert.ok(Math.abs(card.y-Math.max(12,Math.min(tap-card.height/2,dock.y-10-card.height)))<2);
   // The calendar and sheet have different docks. The visible lens must not
   // move or disappear when ownership switches back to the calendar.
   const lens=await page.locator('#eventFooter .okti-glass-rim').boundingBox();
   await page.evaluate(()=>{
    const footer=document.getElementById('eventFooter');
    const artwork=['#eventFooter','.voice-area'].map(root=>document.querySelector(root+' .stage>.okti-static-glass'));
    function painted(img){
     if(!img.complete||!img.naturalWidth||!img.getBoundingClientRect().width)return false;
     for(let n=img;n;n=n.parentElement){
      const style=getComputedStyle(n);
      if(style.visibility!=='visible'||style.display==='none'||Number(style.opacity)<0.99)return false;
     }
     return true;
    }
    window.closeFrames=[];
    window.returnPaint=null;
    document.getElementById('closeEvent').addEventListener('click',()=>{
     const panel=document.querySelector('.okti-event-return .okti-event-flight-panel');
     const address=panel?.querySelector('.phone-event-address');
     const fade=(address?.closest('.phone-event-place')||address)?.getAnimations()[0]?.effect.getComputedTiming();
     const route=panel?.querySelector('.okti-route-controls');
     const journey=route&&{id:route.dataset.destinationEventId,mode:route.querySelector('svg')?.dataset.transport,
      duration:route.querySelector('.okti-route-duration')?.textContent,ready:route.getAnimations()[0]?.effect.getComputedTiming().endTime,
      inert:route.inert,visible:getComputedStyle(route).visibility};
     const title=panel.querySelector('.okti-event-flight-label[data-kind="title"]');
     const face=panel.querySelector('.okti-event-flight-tile-art');
     const tile=document.querySelector('#taskList .phone-event[data-event-id="ev4"]');
     const caption=tile.nextElementSibling.querySelector('.phone-event-title-text');
     const timing=node=>node?.getAnimations()[0]?.effect.getComputedTiming().endTime;
     const last=title?.getAnimations()[0]?.effect.getKeyframes().at(-1);
     const rect=tile.getBoundingClientRect(),text=caption.getBoundingClientRect();
     const lettering=last&&{end:timing(title),face:timing(face),landing:timing(panel),
      x:parseFloat(last.left)+tile.clientLeft-(text.left-rect.left),
      y:parseFloat(last.top)+tile.clientTop-(text.top-rect.top),
      sameSize:last.fontSize===getComputedStyle(caption).fontSize,matched:title.textContent===caption.textContent};
     window.returnPaint={lettering,journey,address:address?.textContent,ready:fade?.endTime,mask:getComputedStyle(panel.parentElement).maskImage||getComputedStyle(panel.parentElement).webkitMaskImage};
     function sample(){
      if(!OktiEventMotion.getState()?.closing)return;
      const rim=footer.querySelector('.okti-glass-rim'),rect=rim.getBoundingClientRect();
      closeFrames.push({actor:artwork.every(painted),sameImage:artwork[0].currentSrc===artwork[1].currentSrc,x:rect.x,y:rect.y,width:rect.width,opacity:getComputedStyle(footer).opacity,visibility:getComputedStyle(rim).visibility});
      requestAnimationFrame(sample);
     }
     requestAnimationFrame(sample);
    },{once:true});
   });
   await page.locator('#closeEvent').tap();
   await page.waitForFunction(()=>!OktiEventMotion.getState());
   const paint=await page.evaluate(()=>window.returnPaint);
   const title=paint.lettering;
   assert.ok(title&&title.matched&&title.sameSize,'The frame carries the calendar title at its resting size');
   assert.ok(title.end===title.face&&title.end<title.landing,'Title and face settle together before the frame lands');
   assert.ok(Math.abs(title.x)<0.5&&Math.abs(title.y)<0.5,'Title remains aligned with the real tile at handoff');
   assert.match(paint.address,/Rynek 1/);
   assert.ok(paint.ready<=175,'Short address is visible before landing');
   if(withTravel){
    assert.deepEqual(paint.journey,{id:'ev4',mode:'drive',duration:'27 min',ready:paint.ready,inert:true,visible:'visible'},'Route returns on the same frame as the address');
    const restored=await controls.boundingBox();
    assert.ok(Math.abs(restored.y-resting.y)<0.5,'Press offset must not persist on the route');
    assert.ok(await controls.locator('.okti-route-badge').isVisible());
   }else assert.equal(paint.journey,null,'No route copied from another event');
   if(name==='under'){
    assert.ok(target.y+target.height>lens.y+20,'Tile overlaps glass');
    assert.match(paint.mask,/radial-gradient/);
    const circle=paint.mask.match(/at ([\d.]+)px ([\d.]+)px.*? ([\d.]+)px,/);
    assert.ok(circle,'Circular cutout for the entire return layer');
    for(const [actual,expected] of [[+circle[1],lens.x+lens.width/2],[+circle[2],lens.y+lens.height/2],[+circle[3],lens.width/2-.5]])assert.ok(Math.abs(actual-expected)<.5,'Mask follows the visible rim');
   }
   if(name==='high'&&Math.max(card.y+card.height,target.y+target.height)+24<=lens.y)assert.equal(paint.mask,'none','No mask above the lens');
   assert.equal(await page.locator('.okti-return-frost,.okti-event-return').count(),0);
   const frames=await page.evaluate(()=>window.closeFrames);
   assert.ok(frames.length>0,'Captured closing frames');
   for(const frame of frames){
    assert.ok(frame.actor&&frame.sameImage,'Both octopus images must be loaded and visible during the handoff');
    assert.equal(frame.opacity,'1');assert.equal(frame.visibility,'visible');
   }
   for(const frame of [...frames,await page.locator('.voice-area .okti-glass-rim').boundingBox()]){
    for(const prop of ['x','y','width'])assert.ok(Math.abs(frame[prop]-lens[prop])<0.5,'Stable lens '+prop);
   }
   assert.equal(await tile.isVisible(),true);
   assert.ok(Math.abs((await tile.boundingBox()).y-target.y)<0.5,'Restore focus without shifting the calendar');
  }
  assert.deepEqual(errors,[]);await context.close()
 }
}finally{await browser.close()}})()
