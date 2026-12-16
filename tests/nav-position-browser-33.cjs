// Run from the project root, e.g. PLANNER_BROWSER=webkit node tests/nav-position-browser-33.cjs.
// Optional OKTI_NAV_CANDIDATE points to the new index.html for same-tab before/after measurements.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const pw=require(require.resolve('playwright',{paths:[process.cwd()]}));
const candidate=process.env.OKTI_NAV_CANDIDATE,out=process.env.OKTI_NAV_OUT;
const kind=process.env.PLANNER_BROWSER||'chromium',engine=pw[kind];
const base=new URL('https://planner.test/Moj-planer/'),home=new URL(JSON.parse(fs.readFileSync('manifest.webmanifest')).start_url,base);
const day='2026-12-11',hour=h=>String(h).padStart(2,'0')+':00';
const tasks=Array.from({length:14},(_,n)=>({id:'t'+n,date:day,title:'Wydarzenie '+n,time:hour(n+8),endTime:hour(n+9)}));
const ideas=Array.from({length:18},(_,n)=>({id:'i'+n,title:'Kartka '+n,text:'Notatka '+n,createdAt:day+'T08:00:00Z',
 taskPaper:{version:1,surface:n%8,iconKey:'document',position:null,clock:{minutes:25,deadline:null,left:null}}}));
ideas.push({id:'shop',title:'Lista',text:'Lista zakupów',createdAt:day+'T07:30:00Z',list:{type:'shopping',
 items:Array.from({length:36},(_,i)=>({id:'p'+i,text:'Produkt '+i,done:false}))}});
const storageState={cookies:[],origins:[{origin:base.origin,localStorage:[
 {name:'moj-planer-data-v1',value:JSON.stringify({version:1,data:{tasks,ideas,note:'',deleteQueue:[]},previous:null})},
 {name:'okti-device-permissions-v1',value:JSON.stringify({reviewed:true,location:'skipped',microphone:'skipped'})}
]}]};
async function compare(browser,width,height,icon,safe){
 const config=[kind,width,icon?'icon':'browser',safe].join('-');
 const page=await browser.newPage({...pw.devices['iPhone 13'],viewport:{width,height},screen:{width,height},storageState,
  serviceWorkers:'block',locale:'pl-PL',timezoneId:'Europe/Warsaw'});
 page.setDefaultTimeout(9000);
 const errors=[],warnings=new Set();let visiting='';
 // WebKit emits a single layout notification on entering the journal in 33.469.
 // Report it explicitly and fail for all other errors, repeats or views.
 page.on('pageerror',error=>{
  if(kind==='webkit'&&visiting==='before:Entries'&&!warnings.has(visiting)&&
     error.message==='ResizeObserver loop completed with undelivered notifications.'){
   warnings.add(visiting);console.warn(config,visiting,error.message);
  }else errors.push(error.message);
 });
 try{
  let html;
  await page.clock.setFixedTime(new Date(day+'T10:00:00Z'));
  await page.addInitScript(flag=>Object.defineProperty(navigator,'standalone',{value:flag}),icon);
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===base.origin&&url.pathname.startsWith(base.pathname)){
    const name=url.pathname.slice(base.pathname.length);
    if(!name)return route.fulfill({body:html,contentType:'text/html'});
    const file=path.resolve(name);
    if(file.startsWith(process.cwd()+path.sep)&&fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.fulfill({path:file});
   }
   if(req.resourceType()==='script')return route.fulfill({body:'',contentType:'application/javascript'});
   return route.fulfill({json:{requiresAccess:false,protocolVersion:2,apiVersion:'2026.12.04.33.71-test'}});
  });
  const rows=[];
  for(const phase of candidate?['before','after']:['after']){
   html=fs.readFileSync(phase==='after'&&candidate?candidate:'index.html','utf8');
   // Mobile profiles don't supply a physical home indicator. Leave the zero-inset case native.
   if(safe)html=html.replace(/env\(safe-area-inset-bottom(?:,\s*0px)?\)/g,safe+'px')
    .replace(/env\(safe-area-inset-top(?:,\s*0px)?\)/g,'59px');
   const topClearance=Math.max(72,(safe?59:0)+22);
   await page.goto((icon?home:base).href);
   await page.evaluate(()=>document.fonts.ready);
   const bar=page.locator('.phone-bottom-bar');
   const original=await bar.elementHandle();
   let first;
   async function measure(view,at){
    const record=await bar.evaluate(async(el,original)=>{
     for(let i=0;i<2;i++)await new Promise(requestAnimationFrame);
     await Promise.allSettled(el.querySelector('.phone-nav-glass').getAnimations().map(a=>a.finished));
     const b=el.getBoundingClientRect(),buttons=[...el.querySelectorAll(':scope > button')].filter(btn=>btn.offsetWidth);
     const controls=buttons.filter(btn=>{
      const rect=btn.getBoundingClientRect();
      return btn.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
     });
     const active=el.querySelector('button.active'),a=active.getBoundingClientRect(),lens=el.querySelector('.phone-nav-glass').getBoundingClientRect();
     const gear=(el.parentElement.id==='ownerPaperDialog'?el.parentElement.querySelector('#phoneSettingsButton'):document.querySelector('.app>.phone-top-settings'));
     const g=gear?.getBoundingClientRect(),frame=document.querySelector('#taskBoardDialog[open] iframe'),f=frame?.getBoundingClientRect();
     const add=frame?.contentDocument?.getElementById('add'),button=add?.getBoundingClientRect();
     const gearHit=!!g&&gear.contains(document.elementFromPoint(g.left+g.width/2,g.top+g.height/2));
     const addHit=!!button&&add.contains(frame.contentDocument.elementFromPoint(button.left+button.width/2,button.top+button.height/2));
     const addBox=f&&button&&{left:f.left+button.left,right:f.left+button.right,top:f.top+button.top,bottom:f.top+button.bottom};
     return {same:original===el,active:active.id,hit:controls.length,
      dx:lens.x+lens.width/2-a.x-a.width/2,dy:lens.y+lens.height/2-a.y-a.height/2,
      gap:innerHeight-b.bottom,x:b.x,y:b.y,width:b.width,height:b.height,
      gear:g&&{top:g.top,left:g.left,right:g.right,bottom:g.bottom,hit:gearHit},
      add:addBox&&{...addBox,hit:addHit&&document.elementFromPoint((addBox.left+addBox.right)/2,(addBox.top+addBox.bottom)/2)===frame},
      frameTop:f?.top,ownerTop:document.querySelector('#ownerPaperDialog[open]>iframe')?.getBoundingClientRect().top,
      overlap:(el.parentElement.querySelector('#taskBoardDialog[open] iframe,:scope>iframe')?.getBoundingClientRect().bottom||0)-b.top};
    },original);
    const detail=JSON.stringify({config,phase,view,at,record});
    assert.ok(record.same&&record.hit===5&&record.active==='phone'+view,detail);
    assert.ok(Math.abs(record.dx)<2&&Math.abs(record.dy)<2,detail);
    assert.ok(record.overlap<1,detail);
    const expected=phase==='before'&&view!=='Shopping'?Math.max(5,safe):Math.max(4,safe-14);
    assert.ok(Math.abs(record.gap-expected)<.5,detail);
    if(phase==='after'&&icon){
     assert.ok(record.gear?.top>=topClearance-.5, 'settings enters the system strip: '+detail);
     assert.ok(record.gear.hit,'settings is not tappable: '+detail);
     if(view==='Tasks'&&at==='open'){
      assert.ok(record.frameTop>=topClearance-.5&&record.add?.top>=topClearance, 'task action enters the system strip: '+detail);
      assert.ok(record.add.right<=record.gear.left || record.add.top>=record.gear.bottom,'task action overlaps settings: '+detail);
      assert.ok(record.add.hit,'task action is not tappable: '+detail);
     }
     if(view==='Shopping')assert.ok(record.ownerTop>=topClearance-.5,'shopping frame enters the system strip: '+detail);
    }
    if(!first)first=record;
    for(const key of ['x','width','height',...(phase==='after'?['y']:[])])assert.ok(Math.abs(first[key]-record[key])<.5,detail);
    if(out&&width===390&&icon&&at==='open')await page.screenshot({scale:'css',path:path.join(out,[config,phase,view].join('-')+'.png')});
    return record;
   }
   for(const [view,scroll] of [['Calendar','#taskList'],['Tasks','html'],['Shopping','#paperContent'],['Entries','#ideasView'],['Calendar',null]]){
    visiting=phase+':'+view;
    if(first)await page.locator('#phone'+view).tap();
    let target=page;
    if(view==='Tasks'){
     target=page.frameLocator('#taskBoardDialog iframe');
     await target.locator('.note').first().waitFor();
    }
    if(view==='Shopping'){
     await page.locator('#ownerPaperDialog iframe[data-paper-ready]').waitFor();
     target=page.frameLocator('#ownerPaperDialog iframe');
     await target.locator('#paperContent').waitFor();
    }
    if(view==='Entries')await page.locator('#ideasView .journal-row').first().waitFor();
    if(view==='Calendar')await page.locator('#dayView .phone-event').first().waitFor();
    const open=await measure(view,scroll?'open':'return');
    let moved=0;
    if(scroll){
     moved=await target.locator(scroll).evaluate(async el=>{
      const start=el.scrollTop;el.scrollTop=start>80?0:220;
      for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
      return Math.abs(el.scrollTop-start);
     });
     assert.ok(moved>60,config+' '+view+' did not scroll, delta='+moved);
     const after=await measure(view,'scroll');
     assert.ok(Math.abs(after.y-open.y)<.5,'scroll moved the dock');
    }
    rows.push({phase,view,gap:open.gap,y:open.y,height:open.height,moved});
   }
   if(phase==='after'&&width===390&&icon){
    for(let i=0;i<36;i++){
     await page.locator('#phoneCalendar').tap();
     const view=['week','month','day'][i%3];
     assert.equal(await page.locator('.app').getAttribute('data-phone-view'),view);
     await measure('Calendar',view);
    }
    const position=await bar.evaluate(async dock=>{
     const frames=async()=>{for(let i=0;i<2;i++)await new Promise(requestAnimationFrame)};
     const viewport=window.visualViewport,originalHeight=viewport.height;
     const gear=document.querySelector('.phone-top-settings');
     const start=dock.getBoundingClientRect().bottom,gearTop=gear.getBoundingClientRect().top;
     Object.defineProperty(viewport,'height',{configurable:true,value:originalHeight-52});
     try{
      viewport.dispatchEvent(new Event('resize'));await frames();
      return {delta:start-dock.getBoundingClientRect().bottom,gearDelta:gearTop-gear.getBoundingClientRect().top};
     }finally{
      delete viewport.height;viewport.dispatchEvent(new Event('resize'));await frames();
     }
    });
    assert.ok(Math.abs(position.delta-52)<1,'A shorter visible viewport must move only the dock');
    assert.ok(Math.abs(position.gearDelta)<1,'The top gear stays in place');
    await measure('Calendar','viewport-restored');
   }
   await bar.locator('.phone-add-slot').tap();
   await bar.locator('#phoneAddActions > button').first().waitFor();
   await measure('Calendar','menu');
   await bar.locator('.phone-add-slot').tap();
   assert.equal(await bar.locator('.phone-add-slot').getAttribute('aria-expanded'),'false');
  }
  assert.deepEqual(errors,[]);
  console.log(config,JSON.stringify(rows));
 }catch(error){console.error(config,errors);throw error}
 finally{await page.close()}
}
(async()=>{
 const browser=await engine.launch({executablePath:process.env['PLANNER_'+kind.toUpperCase()]||engine.executablePath()});
 try{
  for(const [w,h] of [[390,844],[320,568],[430,932]])for(const safe of [34,0])for(const icon of [true,false])await compare(browser,w,h,icon,safe);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
