// Run from the repo root with node tests/day-start-browser-33.cjs (PLANNER_BROWSER=chromium optional).
// Emulates iOS's standalone flag and the visibility lifecycle, not the iPhone compositor.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {webkit,chromium,devices}=require('playwright');
const kind=process.env.PLANNER_BROWSER||'webkit',device=devices['iPhone 13'];
const base=new URL('https://planner.test/Moj-planer/');
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));
const home=new URL(manifest.start_url,base),date='2026-12-11';
const tasks=[
 {id:'one',title:'Poranna kawa',date,time:'08:30',endTime:'09:30',location:'Rynek 1'},
 {id:'two',title:'Spotkanie',date,time:'10:30',endTime:'11:30',location:'Park 2',travelMinutes:30}
];
const storageFor=(tasks,ideas=[])=>({cookies:[],origins:[{origin:base.origin,localStorage:[
 {name:'moj-planer-data-v1',value:JSON.stringify({version:1,data:{tasks,ideas,note:'',deleteQueue:[]},previous:null})},
 {name:'okti-device-permissions-v1',value:JSON.stringify({reviewed:true,location:'skipped',microphone:'skipped'})}
]}]});

function serve(route){
 const req=route.request(),url=new URL(req.url());
 if(url.href.startsWith(base.href)){
  const file=path.resolve(url.pathname.slice(base.pathname.length)||'index.html');
  if(file.startsWith(process.cwd()+path.sep)&&fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.fulfill({path:file});
 }
 if(req.resourceType()==='script')return route.fulfill({body:'',contentType:'application/javascript'});
 if(url.pathname.endsWith('/routes/compute'))return route.fulfill({json:{success:true,route:{available:true,mode:req.postDataJSON().mode,durationMinutes:30,distanceMeters:18000}}});
 return route.fulfill({json:{requiresAccess:false,protocolVersion:2,apiVersion:'2026.12.04.33.71-test'}});
}

// Start sampling before app scripts. Waiting for load or tapping away a dialog would miss startup.
function observe(standalone){
 Object.defineProperty(navigator,'standalone',{value:standalone});
 window.captureDay=()=>{
  window.dayFrames=[];
  function frame(){
   const day=document.querySelector('#dayView');
   if(day?.offsetHeight&&day.querySelector('.phone-week-strip')){
    const visible=selector=>[...day.querySelectorAll(selector)].filter(n=>n.offsetWidth&&n.offsetHeight&&getComputedStyle(n).visibility==='visible');
    dayFrames.push({filter:getComputedStyle(day).filter,weekday:visible('.phone-day-weekday')[0]?.textContent,
     strip:visible('.phone-week-strip button').length,hours:visible('.phone-hour span').map(n=>n.textContent),
     cards:visible('.phone-event').map(n=>n.dataset.eventId),titles:visible('.phone-event-title-text').map(n=>n.textContent)});
   }
   if(dayFrames.length<6)requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
 };
 captureDay();
}

// Check actual painted pixels. Element boxes and titles survive when a card face disappears.
async function checkPaint(page,label){
 const out=process.env.OKTI_DAY_SCREENSHOTS;
 const png=await page.screenshot({scale:'css',path:out&&path.join(out,kind+'-'+label+'.png')});
 const missing=await page.evaluate(async data=>{
  const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
  const missing=[];
  function contrast(name,x,y,w,h,minimum=45){
   const rgba=ctx.getImageData(Math.floor(x),Math.floor(y),Math.floor(w),Math.floor(h)).data;
   let low=255,high=0;
   for(let i=0;i<rgba.length;i+=4){const v=(rgba[i]+rgba[i+1]+rgba[i+2])/3;low=Math.min(low,v);high=Math.max(high,v)}
   if(high-low<minimum)missing.push(name);
  }
  for(const el of document.querySelectorAll('#dayView :is(.phone-day-weekday,.phone-week-strip button,.phone-hour span,.phone-event-title-text,.phone-event-time-range,.phone-event)')){
   const {x,y,width,height}=el.getBoundingClientRect();
   if(el.matches('.phone-event')){
    contrast('card stripe '+el.dataset.eventId,x+3,y+10,10,height-20);
    contrast('card edge '+el.dataset.eventId,x+width*.45,y+height-5,24,10,12);
   }else contrast(el.textContent,x,y,width,height);
  }
  return missing;
 },png.toString('base64'));
 assert.deepEqual(missing,[],label+' has obscured calendar pixels');
}

async function setDate(page){
 // Pin only the date. Keep native requestAnimationFrame and scroll scheduling.
 await page.addInitScript(iso=>{
  const RealDate=Date;
  window.Date=class extends RealDate{
   constructor(...args){super(...(args.length?args:[iso]))}
   static now(){return RealDate.parse(iso)}
  };
 },date+'T10:00:00Z');
}

async function run(browser,standalone,url,label){
 const page=await browser.newPage({...device,viewport:device.screen,storageState:storageFor(tasks),locale:'pl-PL',timezoneId:'Europe/Warsaw'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await setDate(page);
 await page.route('**/*',serve);
 await page.addInitScript(observe,standalone);
 await page.goto(url.href,{waitUntil:'commit'});
 async function verify(phase){
  await page.waitForFunction(()=>window.dayFrames?.length>0);
  await checkPaint(page,label+'-'+phase);
  await page.waitForFunction(()=>dayFrames.length===6);
  const frames=await page.evaluate(()=>dayFrames);
  for(const f of frames){
   assert.equal(f.weekday,'piątek');assert.equal(f.strip,7);
   assert.deepEqual(f.hours.slice(0,4),['08:00','09:00','10:00','11:00']);
   assert.deepEqual(f.cards,tasks.map(t=>t.id));assert.deepEqual(f.titles,tasks.map(t=>t.title));
  }
  await page.waitForLoadState('domcontentloaded');
  const day=page.locator('#dayView');
  assert.ok(frames.every(f=>f.filter==='none'),'No panel-wide SVG filter in '+label);
  assert.equal(await day.evaluate(el=>getComputedStyle(el).filter),'none');
  assert.equal(await page.locator('.app > .okti-day-lens').count(),1);
  console.log(label,phase,'6 frames, filters:',[...new Set(frames.map(f=>f.filter))]);
  assert.equal(await page.locator('#phoneCalendar').getAttribute('aria-current'),'page');
  assert.match(await page.locator('.okti-glass-nav').evaluate(el=>getComputedStyle(el).backdropFilter),/blur/);
  assert.equal(await page.locator('.phone-nav-glass:visible').count(),1);
  assert.match(await page.locator('.voice-area .okti-glass-optics').evaluate(el=>getComputedStyle(el).backdropFilter),/blur/);
  await page.waitForFunction(()=>!document.querySelector('.phone-nav-glass').getAnimations().length);
  const lens=await page.locator('.phone-nav-glass').boundingBox(),tab=await page.locator('#phoneCalendar').boundingBox();
  assert.ok(Math.abs(lens.x+lens.width/2-tab.x-tab.width/2)<2,'Glass indicator centered on Day');
 }
 await verify('cold');
 await page.locator('.okti-route-badge svg').waitFor();
 assert.equal(await page.locator('.okti-route-duration').textContent(),'30 min');
 await checkPaint(page,label+'-settled');
 // Headless WebKit leaves visibilityState unchanged when switching tabs.
 await page.evaluate(()=>{
  Object.defineProperties(document,{hidden:{value:true,configurable:true},visibilityState:{value:'hidden',configurable:true}});
  document.dispatchEvent(new Event('visibilitychange'));
 });
 await page.evaluate(()=>{
  delete document.hidden;delete document.visibilityState;
  captureDay();document.dispatchEvent(new Event('visibilitychange'));
 });
 await verify('resume');
 await page.locator('#phoneTasks').tap();
 await page.locator('#taskBoardDialog[open]').waitFor();
 assert.equal(await page.locator('#phoneTasks').getAttribute('aria-current'),'page');
 await page.evaluate(()=>captureDay());
 await page.locator('#phoneCalendar').tap();
 await page.locator('#taskBoardDialog[open]').waitFor({state:'hidden'});
 await verify('return');
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('moj-planer-data-v1')).data.tasks),tasks);
 assert.deepEqual(errors,[]);
 await page.close();
}
// Use an event edge under the glass and a high-contrast pattern to distinguish
// displacement from plain blur. Compare the same page without moving any controls.
async function checkLocalLens(browser,viewport,standalone=true){
 const data=[...tasks,
 {id:'three',title:'Odbiór książek z biblioteki',date,time:'12:00',endTime:'13:30'},
 {id:'four',title:'Spotkanie zespołu projektowego',date,time:'14:00',endTime:'15:30'},
 {id:'five',title:'Warsztaty malarskie dla dorosłych',date,time:viewport.width===430?'16:30':'16:00',endTime:'17:30'},
 {id:'six',title:'Próba orkiestry',date,time:'19:00',endTime:'21:30'}];
 const page=await browser.newPage({...device,viewport,storageState:storageFor(data),locale:'pl-PL',timezoneId:'Europe/Warsaw'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await setDate(page);
 await page.route('**/*',serve);
 await page.addInitScript(observe,standalone);
 await page.goto(standalone?home.href:base.href);
 await page.evaluate(()=>document.fonts.ready);
 await page.locator('.okti-route-badge svg').waitFor();
 const cap=page.locator('.voice-area .okti-glass-optics'),lens=page.locator('.okti-day-lens');
 await lens.waitFor({timeout:5000});
 const box=await cap.boundingBox();
 assert.deepEqual(await lens.boundingBox(),box);
 assert.ok(await lens.evaluate(el=>el.inert&&el.ariaHidden==='true'&&getComputedStyle(el).pointerEvents==='none'));
 assert.equal(await page.locator('.phone-event').count(),data.length);
 assert.ok(await page.evaluate(()=>dayFrames.every(frame=>frame.filter==='none')));
 const filter=await lens.locator(':scope > span').evaluate(el=>getComputedStyle(el).filter);
 assert.match(filter,/okti-lens-source/);
 const displacement=page.locator('#okti-lens-source-0 feDisplacementMap');
 const strength=Number(await displacement.getAttribute('scale'));
 const scale=value=>displacement.evaluate((node,v)=>node.setAttribute('scale',v),value);
 async function capture(){
  await page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)});
  return (await page.screenshot({scale:'css'})).toString('base64');
 }
 async function measure(name,required){
  const bent=await capture();
  await scale(0);const soft=await capture();await scale(strength);
  await lens.evaluate(el=>el.style.display='none');
  const plain=await capture();
  await lens.evaluate(el=>el.style.removeProperty('display'));
  const neutral=await page.addStyleTag({content:'.okti-day-lens>span{filter:none!important}'});
  const raw=await capture();await neutral.evaluate(el=>el.remove());
  const differences=await page.evaluate(async({box,shots})=>{
   const [bent,soft,plain,raw]=await Promise.all(shots.map(async png=>{
    const img=new Image();img.src='data:image/png;base64,'+png;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,c.width,c.height).data;
   }));
   const r=box.width/2;let refracted=0,leaked=0,misaligned=0;
   for(let i=0;i<bent.length;i+=4){
    const x=i/4%innerWidth+.5,y=Math.floor(i/4/innerWidth)+.5;
    const d=Math.hypot(x-box.x-r,y-box.y-r);
    const changed=other=>[0,1,2].some(channel=>Math.abs(bent[i+channel]-other[i+channel])>10);
    if(d<r&&[0,1,2].some(j=>Math.abs(raw[i+j]-plain[i+j])>30))misaligned++;
    if(d<r&&changed(soft))refracted++;
    if(d>r+1&&(changed(plain)||changed(soft)))leaked++;
   }
   return {refracted,leaked,misaligned};
  },{box,shots:[bent,soft,plain,raw]});
  console.log(kind,viewport.width,name,differences);
  assert.ok(differences.refracted>=required,'SVG must displace visible pixels');
  if(name!=='stripes')assert.ok(differences.misaligned<20,'The neutral copy must track the actual card');
  assert.equal(differences.leaked,0,'Check the area beyond the round clip');
 }
 // Let the header artwork finish its entrance before comparing full-screen pixels.
 // The separate startup test samples immediately, without waiting for these transitions.
 await page.evaluate(()=>Promise.allSettled(document.getAnimations()
  .filter(a=>a.effect?.getComputedTiming().endTime<1200).map(a=>a.finished)));
 await page.waitForTimeout(500);
 await measure('events',10);
 await page.locator('#taskList').evaluate(list=>new Promise(resolve=>{
  list.addEventListener('scroll',resolve,{once:true});list.scrollTop=50;
 }));
 assert.equal(await page.locator('#taskList').evaluate(list=>list.scrollTop),50);
 await measure('scroll',10);
 // Exercise the real press/cancel handlers without starting a microphone session.
 if(viewport.width===390){
  const travel=await page.locator('.voice-area .stage').evaluate(async stage=>{
   const rim=stage.querySelector('.okti-glass-rim'),lens=document.querySelector('.app > .okti-day-lens');
   const control=stage.querySelector('.okti-haptic-switch')||stage.querySelector('.voice');
   const box=control.getBoundingClientRect(),x=box.x+box.width/2,y=box.y+box.height/2;
   if(document.elementFromPoint(x,y)?.closest('.okti-day-lens'))throw Error('Lens intercepted a tap');
   const center=el=>{const r=el.getBoundingClientRect();return r.y+r.height/2};
   const before=center(rim),fixed=center(lens);
   const fire=type=>control.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,button:0,pointerId:1,clientX:x,clientY:y}));
   async function until(done){
    for(let i=0;i<90&&!done();i++)await new Promise(requestAnimationFrame);
   }
   fire('pointerdown');await until(()=>center(rim)-before>5.9);
   const down=center(rim),offset=center(lens)-fixed;
   fire('pointercancel');await until(()=>Math.abs(center(rim)-before)<.1);
   return [down-before,center(rim)-before,offset];
  });
  console.log(kind,'press + cancel',travel);
  assert.ok(travel[0]>5&&Math.abs(travel[1])<.2&&travel[2]===0);
 }
 await page.evaluate(()=>{
  const timeline=document.querySelector('.phone-timeline'),pattern=document.createElement('div');
  pattern.className='phone-hour';
  pattern.style.cssText='position:absolute;inset:0;width:100%;height:100%;margin:0;border:0;z-index:60;background:repeating-linear-gradient(90deg,#203f60 0 5px,#f5fafd 5px 10px)';
  timeline.append(pattern);
 });
 await measure('stripes',1000);
 if(viewport.width===390){
  // Measure actual spacing, not just differences caused by blur or translation.
  // Two different pairs of fixed lines also identify which part of the day is sampled.
  const stage=page.locator('.voice-area .stage');
  const icon=stage.locator('.okti-static-glass'),original=await icon.boundingBox();
  const mask=await page.addStyleTag({content:'.voice-area .stage>:is(.okti-static-glass,.okti-symbol-cast,.okti-glass-rim){visibility:hidden!important}'});
  await page.evaluate(box=>{
   const pattern=document.querySelector('.phone-timeline').lastElementChild;
   const x=box.x+box.width/2-pattern.getBoundingClientRect().left;
   const line=i=>'linear-gradient(to right,transparent '+(i-1.5)+'px,#142e46 '+(i-1.5)+'px '+(i+1.5)+'px,transparent '+(i+1.5)+'px)';
   pattern.style.background=[x-22,x+22,x-84-15,x-84+15].map(line).join(',')+',white';
  },box);
  async function spacing(x){
   return page.evaluate(async({png,x,y})=>{
    const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
    const ctx=document.createElement('canvas').getContext('2d');
    ctx.drawImage(image,Math.round(x)-40,Math.round(y)-2,80,4,0,0,80,4);
    const data=ctx.getImageData(0,0,80,4).data;
    const centers=[-1,1].map(sign=>{
     let weight=0,moment=0;
     for(let i=0;i<320;i++){
      const pos=i%80+.5-40;
      if(pos*sign<7||pos*sign>38)continue;
      const w=(255-data[i*4])**2;
      weight+=w;moment+=w*pos;
     }
     return moment/weight;
    });
    return {span:centers[1]-centers[0],offset:(centers[1]+centers[0])/2};
   },{png:await capture(),x,y:box.y+box.height/2});
  }
  for(const dx of [0,-84]){
   if(dx)await stage.evaluate(async el=>{
    for(let step=1;step<=14;step++){
     await new Promise(requestAnimationFrame);el.style.translate=(-6*step)+'px 0';
    }
   });
   const x=box.x+box.width/2+dx;
   const actual=await spacing(x);await scale(0);const reference=await spacing(x);await scale(strength);
   const zoom=actual.span/reference.span;
   console.log(kind,'zoom',dx,zoom,'center error',actual.offset);
   assert.ok(Math.abs(reference.span-(dx?30:44))<1,'Must sample the new background position');
   // The centre is 1.5x. The line pair lies off axis, where radial magnification decreases.
   const r=actual.span/box.width,h=(1-r*r)**2*(1+1.5*r*r);
   const expected=1/(1-h/(3*(h+.3355*(1-h))));
   assert.ok(Math.abs(zoom-expected)<.06&&Math.abs(actual.offset)<1.5);
   if(dx)assert.ok(Math.abs(zoom-1.50)<.06,'Central marks should retain approximately 1.5x zoom');
   assert.deepEqual(await lens.boundingBox(),await cap.boundingBox());
  }
  await mask.evaluate(el=>el.remove());
  const moved=await icon.boundingBox();
  assert.deepEqual(moved,{...original,x:original.x-84});
  await stage.evaluate(el=>el.style.removeProperty('translate'));
  const strip=page.locator('#dayView .phone-week-strip button');
  for(const index of [5,4]){
   await strip.nth(index).tap();
   await page.waitForFunction(()=>!document.querySelector('.okti-day-slide-ghost'));
  }
  await page.locator('#dayView .phone-event[data-event-id="five"]').waitFor();
  await page.locator('#phoneTasks').tap();
  await page.locator('#taskBoardDialog[open]').waitFor();
  await page.locator('#phoneCalendar').tap();
  await page.locator('#taskBoardDialog[open]').waitFor({state:'hidden'});
  await lens.waitFor({timeout:5000});
  assert.equal(await page.locator('#dayView').evaluate(el=>getComputedStyle(el).filter),'none');
  assert.match(await lens.locator(':scope > span').evaluate(el=>getComputedStyle(el).filter),/okti-lens-source/);
 }

 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('moj-planer-data-v1')).data.tasks),data);
 assert.deepEqual(errors,[]);
 await page.close();
}

// Real journal rows, including dates with many entries. Only the two calibration
// marks in measureZoom() are synthetic. The production button never moves here.
async function checkViews(browser,viewport,standalone){
 const ideas=Array.from({length:240},(_,i)=>({
  id:'sample-'+i,title:'Notatka '+(i+1)+' • Spotkanie w ogrodzie',
  text:'Notatka '+(i+1)+' • Spotkanie w ogrodzie',
  content:i%2?'Lista piosenek na spotkanie z rodziną. Próba generalna o osiemnastej.':'Przygotować materiały na zajęcia, sprawdzić plan i trasę powrotu.',
  createdAt:new Date(Date.parse(date+'T10:30:00Z')-(Math.floor(i/12)*1440+i%12*5)*60000).toISOString()
 }));
 const label=[kind,viewport.width,standalone?'icon':'web'].join('-');
 const page=await browser.newPage({...device,viewport,storageState:storageFor(tasks,ideas),locale:'pl-PL',timezoneId:'Europe/Warsaw'});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(12000);
 const settle=()=>page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)});
 const shot=async name=>{
  await settle();
  const out=process.env.OKTI_DAY_SCREENSHOTS;
  return (await page.screenshot({scale:'css',path:out&&name&&path.join(out,label+'-'+name+'.png')})).toString('base64');
 };
 const cap=page.locator('.voice-area .okti-glass-optics'),clip=page.locator('.app > .okti-day-lens');
 const surface=clip.locator(':scope > span'),entry=page.locator('#ideasView');
 const calendar=page.locator('#phoneCalendar');
 async function verify(id){
  await page.locator('#'+id).waitFor();await clip.waitFor();await settle();
  assert.deepEqual(await cap.boundingBox(),await clip.boundingBox());
  assert.equal(await page.locator('#'+id).evaluate(n=>getComputedStyle(n).filter),'none');
  assert.match(await surface.evaluate(n=>getComputedStyle(n).filter),/okti-lens-source/);
  assert.ok(await cap.evaluate(el=>{
   const r=el.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return !!at.closest('.voice,.okti-haptic-switch');
  }),'Oktopus remains the hit target');
 }
 async function checkPixels(view){
  const box=await cap.boundingBox();
  const on=await shot(view);
  const mask=await page.addStyleTag({content:'.okti-day-lens>span{filter:none!important}'});
  const raw=await shot();await mask.evaluate(el=>el.remove());
  const result=await page.evaluate(async({on,raw,box})=>{
   const pixels=async data=>{
    const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,c.width,c.height).data;
   };
   const [a,b]=await Promise.all([pixels(on),pixels(raw)]);
   let inside=0,outside=0;
   const r=box.width/2;
   for(let i=0;i<a.length;i+=4){
    if(![0,1,2].some(k=>Math.abs(a[i+k]-b[i+k])>12))continue;
    const x=i/4%innerWidth+.5,y=Math.floor(i/4/innerWidth)+.5;
    const d=Math.hypot(x-box.x-r,y-box.y-r);
    if(d<r)inside++;
    if(d>r+1)outside++;
   }
   return {inside,outside};
  },{on,raw,box});
  console.log(label,view,result);
  assert.ok(result.inside>25,view+' must refract actual content');assert.equal(result.outside,0);
 }
 async function measureZoom(){
  // Position two lines on a real card. When the list scrolls the measured
  // centre must travel with the lines. No change to the foreground symbol.
  const box=await cap.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  const card=page.locator('[data-entry-id="sample-121"]');
  await card.evaluate((el,{x,y})=>{
   const view=document.getElementById('ideasView');
   view.scrollTop+=el.getBoundingClientRect().top+72-y;
   const b=el.getBoundingClientRect(),target=document.createElement('div');
   target.id='lens-gauge';
   target.style.cssText='position:absolute;z-index:8;background:white;left:'+(x-b.left-61)+'px;top:10px;width:120px;height:120px';
   for(const top of [38,82]){
    const line=document.createElement('span');
    line.style.cssText='position:absolute;top:'+top+'px;left:0;width:100%;height:3px;background:#142e46';
    target.append(line);
   }
   el.append(target);
  },{x,y});
  const mask=await page.addStyleTag({content:'.voice-area .stage>:is(.okti-static-glass,.okti-symbol-cast,.okti-glass-rim){visibility:hidden!important}'});
  async function spacing(){
   return page.evaluate(async({png,x,y})=>{
    const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
    const ctx=document.createElement('canvas').getContext('2d');
    ctx.drawImage(image,Math.round(x)-2,Math.round(y)-42,4,84,0,0,4,84);
    const data=ctx.getImageData(0,0,4,84).data;
    const centers=[-1,1].map(sign=>{
     let weight=0,moment=0;
     for(let i=0;i<336;i++){
      const pos=Math.floor(i/4)+.5-42;
      if(pos*sign<6)continue;
      const w=(255-data[i*4])**2;
      weight+=w;moment+=w*pos;
     }
     return moment/weight;
    });
    return {span:centers[1]-centers[0],offset:(centers[1]+centers[0])/2};
   },{png:await shot(),x,y});
  }
  const actual=await spacing();
  const hidden=await page.addStyleTag({content:'.okti-day-lens{display:none!important}'});
  const reference=await spacing();await hidden.evaluate(el=>el.remove());
  const zoom=actual.span/reference.span;
  await entry.evaluate(el=>el.scrollTop+=5);const moved=await spacing();
  console.log(label,'Entries zoom',zoom,'scroll delta',moved.offset-actual.offset);
  assert.ok(Math.abs(reference.span-44)<1&&Math.abs(zoom-1.5)<.07);
  assert.ok(actual.offset-moved.offset>5&&actual.offset-moved.offset<10,'Lens samples the current row');
  await mask.evaluate(el=>el.remove());
  await page.locator('#lens-gauge').evaluate(el=>el.remove());
 }
 try{
  await setDate(page);await page.route('**/*',serve);await page.addInitScript(observe,standalone);
  await page.goto((standalone?home:base).href);await page.evaluate(()=>document.fonts.ready);
  const before=await page.evaluate(()=>localStorage.getItem('moj-planer-data-v1'));
  await calendar.tap();await verify('weekView');
  await page.waitForTimeout(700);
  await checkPixels('week');
  await calendar.tap();await verify('monthView');
  // On tall phones the grid normally ends above the glass. Exercise a tall month.
  const tall=await page.addStyleTag({content:'#monthGrid .month-day{min-height:150px}'});
  await page.waitForTimeout(700);await checkPixels('month');await tall.evaluate(el=>el.remove());
  await page.locator('#phoneEntries').tap();await verify('ideasView');
  assert.equal(await page.locator('#ideasList .journal-row').count(),ideas.length);
  await page.waitForTimeout(650);
  await entry.evaluate(el=>el.scrollTop=Math.round(el.scrollHeight/2));
  await verify('ideasView');await checkPixels('middle');
  await entry.evaluate(el=>el.scrollTop+=55);await checkPixels('scrolled');
  if(viewport.width===390)await measureZoom();
  await entry.evaluate(el=>el.scrollTop=el.scrollHeight);await verify('ideasView');
  assert.ok(await page.locator('.journal-row').last().evaluate(el=>el.getBoundingClientRect().bottom<document.querySelector('.voice-area').getBoundingClientRect().top));
  await page.locator('#phoneTasks').tap();await page.locator('#taskBoardDialog[open]').waitFor();assert.equal(await cap.isVisible(),false);
  await page.locator('#phoneShopping').tap();await page.locator('#ownerPaperDialog[open]').waitFor();assert.equal(await cap.isVisible(),false);
  await page.locator('#phoneEntries').tap();await verify('ideasView');
  assert.equal(await page.locator('.app > .okti-day-lens').count(),1);
  assert.equal(await page.evaluate(()=>localStorage.getItem('moj-planer-data-v1')),before);
  assert.deepEqual(errors,[]);
 }finally{await page.close()}
}


(async()=>{
 assert.equal(manifest.display,'standalone');
 const browser=await (kind==='webkit'?webkit:chromium).launch({executablePath:process.env['PLANNER_'+kind.toUpperCase()]});
 try{
  for(const viewport of [device.screen,{width:320,height:640},{width:430,height:932}])await checkLocalLens(browser,viewport);
  await checkLocalLens(browser,device.screen,false);
  for(const viewport of [device.screen,{width:320,height:640},{width:430,height:932}])await checkViews(browser,viewport,true);
  await checkViews(browser,device.screen,false);
  await run(browser,true,home,'icon');
  await run(browser,false,base,'browser');
  // Directly opening the manifest URL in a browser must keep the refraction too.
  await run(browser,false,home,'link');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
