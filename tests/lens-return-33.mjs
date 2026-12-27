import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {chromium, webkit, devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const useWebKit=process.env.OKTI_BROWSER==='webkit';
const executablePath=useWebKit ? process.env.PLANNER_WEBKIT : process.env.PLANNER_CHROMIUM;
const browser=await (useWebKit ? webkit : chromium).launch(executablePath ? {executablePath} : {});
const origin = 'https://2ntb8nys8z-max.github.io';
try {
  const context = await browser.newContext({...devices['iPhone 13'], serviceWorkers:'block'});
  const page = await context.newPage();
  // Keep the sign-in SDK out of the offline fixture before the parser runs.
  const html=readFileSync('index.html','utf8').replace(/<script\b[^>]*\bsrc="https?:\/\/[^"]+"[^>]*><\/script>/gi,'');
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.protocol==='blob:' || url.protocol==='data:') return route.continue();
    if (url.origin !== origin || !url.pathname.startsWith('/Moj-planer/') || route.request().method() !== 'GET') return route.abort();
    if(url.pathname==='/Moj-planer/')return route.fulfill({body:html,contentType:'text/html; charset=utf-8'});
    return route.fulfill({path:path.resolve(url.pathname.slice('/Moj-planer/'.length) || 'index.html')});
  });
  await page.addInitScript(()=>{
    const attach=Element.prototype.attachShadow;
    Element.prototype.attachShadow=function(init){
      const root=attach.call(this,init);
      if(this.parentElement?.matches('.okti-day-lens'))window.testLens=root;
      return root;
    };
  });
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(30000);
  await page.goto(origin+'/Moj-planer/');
  await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>{
    tasks=Array.from({length:10},(_,i)=>({id:'lens'+i,title:'Spotkanie '+i,date:iso(today()),time:(10+i)+':00',endTime:(11+i)+':00'}));
    renderAll();
    window.lensState=()=>{
      const clip=document.querySelector('.app > .okti-day-lens');
      const cap=document.querySelector('.voice-area .okti-glass-optics').getBoundingClientRect();
      const box=clip?.getBoundingClientRect();
      return !!box && !clip.hidden && box.width>0 && clip.firstElementChild===testLens.host &&
        ['x','y','width','height'].every(key=>Math.abs(cap[key]-box[key])<.6) &&
        !!testLens.querySelector('.phone-timeline > *,.okti-lens-outgoing > *') &&
        getComputedStyle(testLens.host).filter.includes('okti-lens-source');
    };
  });
  await page.waitForFunction(()=>lensState()&&testLens.querySelector('.phone-event'));
  // Drive the real key and day swipe handlers. Pause the underlying animations
  // so both the sampled position and the visible content can be compared.
  const checkMotion=await page.evaluate(async()=>{
    const rect=n=>n.getBoundingClientRect();
    const frame=()=>new Promise(requestAnimationFrame);
    const paint=async()=>{await frame();await frame()};
    const lens=rect(document.querySelector('.voice-area .okti-glass-optics'));
    const tile=[...document.querySelectorAll('#taskList .phone-event')].find(n=>rect(n).top<lens.bottom-4&&rect(n).bottom>lens.top+4);
    const id=tile.dataset.eventId,selector='.phone-event[data-event-id="'+id+'"]';
    const original=rect(tile).top;
    const send=(type,n)=>n.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,pointerType:'touch',pointerId:45,button:0,clientX:rect(tile).left+10,clientY:rect(tile).top+10}));
    send('pointerdown',tile);
    const animations=[tile,tile.nextElementSibling].flatMap(n=>n.getAnimations()).filter(a=>a.transitionProperty==='transform');
    if(!animations.length)throw Error('Missing press transition');
    for(const animation of animations){animation.pause();animation.currentTime=110}
    await paint();
    const mirror=testLens.querySelector(selector);
    const press={ready:lensState(),travel:rect(tile).top-original,delta:mirror?Math.abs(rect(mirror).top-rect(tile).top):1000};
    send('pointercancel',document);
    for(const animation of animations)if(animation.playState==='paused')animation.play();
    await Promise.all(tile.getAnimations().map(a=>a.finished.catch(()=>{})));
    await paint();
    const slides=[];
    for(const dx of [-130,130]){
      const list=$('taskList');
      for(const [type,x] of [['touchstart',180],['touchend',180+dx]]){
        const e=new Event(type,{bubbles:true});
        Object.defineProperty(e,type==='touchstart'?'touches':'changedTouches',{value:[{clientX:x,clientY:340}]});
        list.dispatchEvent(e);
      }
      const ghost=document.querySelector('.okti-day-slide-ghost');
      if(!ghost)throw Error('Day did not slide');
      const movements=[...ghost.getAnimations(),...list.getAnimations()];
      for(const a of movements){a.pause();a.currentTime=dx<0?25:160}
      await paint();
      const source=(dx<0?ghost:list).querySelector(selector);
      const sample=testLens.querySelector((dx<0?'.okti-lens-outgoing ':'.phone-timeline ')+selector);
      slides.push({ready:lensState(),delta:sample?Math.max(Math.abs(rect(sample).left-rect(source).left),Math.abs(rect(sample).top-rect(source).top)):1000});
      for(const a of movements)a.finish();
      const deadline=performance.now()+5000;
      while(ghost.isConnected){
        if(performance.now()>deadline)throw Error('Day slide did not finish');
        await frame();
      }
      await paint();
    }
    return {press,slides,settled:lensState()&&!testLens.querySelector('.okti-lens-outgoing')};
  });
  const {press,slides,settled}=checkMotion;
  assert.ok(press.ready&&press.travel>0&&press.travel<4&&press.delta<1,JSON.stringify(checkMotion));
  assert.ok(settled&&slides.every(s=>s.ready&&s.delta<1),JSON.stringify(checkMotion));
  console.log('Pressed key and both swipe directions aligned',checkMotion);
  // A mounted filter can still refract an empty patch while the real tile is
  // hidden. Compare the actual letters above the actor before and after landing.
  const clip=await page.evaluate(async()=>{
    tasks[5].title='Wydarzenie u dentysty';
    renderAll();
    const lens=document.querySelector('.voice-area .okti-glass-optics').getBoundingClientRect();
    const tile=$('taskList').querySelector('[data-event-id="lens5"]');
    $('taskList').scrollTop+=tile.getBoundingClientRect().top-lens.top-12;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return {x:lens.x+lens.width*.24,y:lens.y+lens.height*.09,width:lens.width*.52,height:lens.height*.13};
  });
  const letters=async()=>{
    const pixels=await page.screenshot({clip,scale:'css'});
    return page.evaluate(async data=>{
      const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
      const canvas=document.createElement('canvas');
      canvas.width=img.width;canvas.height=img.height;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
      return Array.from(ctx.getImageData(0,0,img.width,img.height).data).filter((_,i)=>i%4===0);
    },pixels.toString('base64'));
  };
  const before=await letters();
  await page.evaluate(()=>openEventActions(tasks[5]));
  await page.waitForFunction(()=>!OktiEventMotion.getState());
  await page.evaluate(()=>{
    closeEventActions();
    const surface=document.querySelector('.app > .okti-event-return');
    const nodes=[$('eventModal'),surface,document.querySelector('.app > .okti-event-dim'),document.querySelector('.okti-lens-shade')];
    window.returnMotion=nodes.flatMap(n=>n.getAnimations({subtree:true})).filter(a=>Number.isFinite(a.effect.getTiming().duration));
    for(const a of returnMotion)a.pause();
  });
  // The return paints one moving face across both sides of the rim. Sample
  // its opaque edge independently of the shadow and the static SVG layer.
  const sampleReturn=ms=>page.evaluate(async ms=>{
    for(const a of returnMotion)a.currentTime=ms;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const surface=document.querySelector('.app > .okti-event-return');
    const label=surface.querySelector('.okti-event-flight-label[data-kind="title"]');
    const face=surface.querySelector('.okti-event-flight-panel').getBoundingClientRect();
    const tile=$('taskList').querySelector('[data-event-id="lens5"]');
    const replica=testLens.querySelector('[data-event-id="lens5"]');
    const canvas=document.querySelector('canvas[data-return-optics]');
    if(!canvas)throw Error('Missing refracted return canvas at '+ms+' ms');
    const bounds=canvas.getBoundingClientRect(),ctx=canvas.getContext('2d');
    const cap=document.querySelector('.voice-area .okti-glass-optics').getBoundingClientRect();
    const cx=cap.x+cap.width/2,cy=cap.y+cap.height/2;
    const sx=canvas.width/bounds.width,sy=canvas.height/bounds.height;
    function bottom(x){
      const column=ctx.getImageData(Math.floor((x-bounds.x)*sx),0,1,canvas.height).data;
      for(let y=canvas.height-1;y>=0;y--)if(column[4*y+3]>230)return bounds.top+(y+1)/sy;
      throw Error('Empty column in moving panel');
    }
    const mid=bottom(cx),left=bottom(cx-cap.width*.65),right=bottom(cx+cap.width*.65);
    const hide=n=>n&&getComputedStyle(n).clipPath.includes('inset(50%');
    const title=label.getBoundingClientRect(),target=tile.nextElementSibling.querySelector('.phone-event-title-text').getBoundingClientRect();
    return {ms,ready:lensState(),masked:tile.inert&&hide(tile)&&hide(replica),
      canvasVisible:getComputedStyle(canvas).opacity==='1'&&getComputedStyle(canvas).visibility==='visible'&&getComputedStyle(surface).opacity==='0',
      titleY:title.top,targetY:target.top,face:face.bottom,center:cy,radius:cap.height/2,mid,left,right};
  },ms);
  const frames=[];
  for(const ms of [40,70,174]){
    const f=await sampleReturn(ms);
    frames.push({...f,pixels:await letters()});
    const note=JSON.stringify(f);
    assert.ok(f.ready&&f.masked&&f.canvasVisible,note);
    assert.ok(Math.abs(f.left-f.face)<1.5&&Math.abs(f.right-f.face)<1.5,note);
    // At the optical centre a straight line is correct. Everywhere else
    // the inverse +30% profile must map the observed edge back to its source.
    const v=(f.mid-f.center)/f.radius,r2=v*v;
    const a=(1-r2)**2*(1+1.5*r2);
    const sourceY=f.mid-(f.mid-f.center)*a/(3*(a+.3355*(1-a)));
    assert.ok(Math.abs(v)<1&&Math.abs(sourceY-f.face)<1.6,note);
    console.log('Refracted moving edge',f);
  }
  const [entering,early,late]=frames;
  assert.ok(entering.mid<entering.face-2&&late.mid>late.face+2,'Edge must bow on both sides of the optical centre');
  assert.ok(late.face>early.face+3&&late.mid>early.mid+3,'The refracted edge must travel with the card');
  assert.ok(Math.abs(early.titleY-late.titleY)>3&&Math.abs(late.titleY-late.targetY)<1,'Title must move and land at the tile');
  await page.evaluate(()=>{for(const a of returnMotion)a.play()});
  await page.waitForFunction(()=>!OktiEventMotion.getState());
  const landed=await letters();
  const ink=before.map((red,i)=>red<180?i:-1).filter(i=>i>=0);
  assert.ok(ink.length>20,'The reference must contain readable title ink');
  for(const [name,sample] of [['174 ms',late.pixels],['landing',landed]]){
    const match=ink.filter(i=>Math.abs(before[i]-sample[i])<45).length;
    console.log('Refracted title at',name,match,'of',ink.length,'pixels aligned');
    assert.ok(match>ink.length*.7,'The refracted title must settle without disappearing at '+name);
  }
  assert.ok(ink.some(i=>Math.abs(early.pixels[i]-late.pixels[i])>45),'Title pixels must move during return');
  assert.equal(await page.locator('canvas[data-return-optics],.okti-event-optics[data-canvas-owner],.okti-lens-flight > *').count(),0);
  assert.ok(await page.evaluate(()=>lensState()&&getComputedStyle(testLens.querySelector('[data-event-id="lens5"]')).clipPath==='none'));
  assert.equal(await page.locator('#taskList .okti-event-held').count(),0);
  assert.equal(await page.locator('#taskList [data-event-id="lens5"]').evaluate(n=>n.inert),false);
  assert.equal(await page.locator('.okti-event-return').count(),0);
  for(const motion of ['no-preference','reduce']){
    await page.emulateMedia({reducedMotion:motion});
    // Exercise both the remote tile and the tile under the glass in real time.
    for(const index of [1,5]){
      await page.evaluate(i=>openEventActions(tasks[i]),index);
      await page.waitForFunction(()=>!OktiEventMotion.getState());
      assert.ok(await page.evaluate(()=>lensState()),'The calendar lens stays ready under the event');
      const continuity=await page.evaluate(()=>new Promise(resolve=>{
        const samples=[],deadline=performance.now()+5000;
        function check(){
          samples.push(lensState());
          if(!OktiEventMotion.getState()||performance.now()>deadline){
            resolve({samples,complete:!OktiEventMotion.getState()});
          }else requestAnimationFrame(check);
        }
        // Register before closing to catch updates postponed until a later frame.
        requestAnimationFrame(check);
        closeEventActions();
      }));
      assert.ok(continuity.complete&&continuity.samples.every(Boolean),
        'Event return must finish without exposing an empty lens '+JSON.stringify({motion,index,continuity}));
      assert.equal(await page.locator('#taskList .okti-event-held,canvas[data-return-optics],.okti-event-return').count(),0);
    }
    for(const target of ['phoneEntries','phoneCalendar']){
      await page.evaluate(()=>$('phoneTasks').click());
      await page.waitForFunction(()=>$('taskBoardDialog').open&&!document.querySelector('.okti-nav-flight'));
      await page.evaluate(id=>$(id).click(),target);
      if(motion==='no-preference'){
        await page.waitForFunction(id=>{
          const cap=document.querySelector('.voice-area.okti-nav-returning .okti-glass-optics');
          return cap&&cap.getBoundingClientRect().width>60&&lensState()&&
            !!testLens.querySelector(id==='phoneCalendar'?'.phone-event':'canvas');
        },target);
      }
      await page.waitForFunction(()=>!document.querySelector('.okti-nav-flight,.okti-nav-returning')&&!$('taskBoardDialog').open);
      assert.ok(await page.evaluate(id=>{
        const clip=document.querySelector('.app > .okti-day-lens');
        return lensState()&&getComputedStyle(clip).opacity==='1'&&!clip.getAnimations().length&&
          !!testLens.querySelector(id==='phoneCalendar'?'.phone-event':'canvas');
      },target),target+' should have a stable, correctly sourced lens');
    }
    console.log(motion+': event, tasks, entries and calendar lens returns passed');
  }
  // The return canvas must keep the same line breaks as the live route button.
  const durations=await page.evaluate(async()=>{
    await document.fonts.ready;
    const route=document.createElement('div');
    route.className='okti-route-controls';
    route.style.cssText='width:104px;top:0;left:0';
    route.innerHTML='<button class="okti-route-badge"></button><button class="okti-route-duration"></button>';
    document.body.append(route);
    try{
      const duration=route.lastElementChild;
      return ['25 min','1 h 25 min'].map(text=>{
        duration.textContent=text;
        const range=document.createRange();
        range.selectNodeContents(duration);
        const expected=Array.from(range.getClientRects(),r=>({right:r.right,y:r.top+r.height/2}));
        const ctx=document.createElement('canvas').getContext('2d'),painted=[];
        ctx.fillText=(label,right,y)=>painted.push({label,right,y});
        const rect=route.getBoundingClientRect();
        OktiLensDetails.prepare({rect,route}).paint(ctx,{x:rect.x,y:rect.y,w:rect.width,h:rect.height},0,1);
        return {text,expected,painted};
      });
    }finally{route.remove()}
  });
  assert.equal(durations[0].expected.length,1);
  assert.ok(durations[1].expected.length>1);
  for(const {text,expected,painted} of durations){
    assert.equal(painted.map(row=>row.label).join(' '),text);
    assert.equal(painted.length,expected.length,text);
    painted.forEach((row,i)=>assert.ok(Math.abs(row.right-expected[i].right)<1&&Math.abs(row.y-expected[i].y)<1,text));
  }
  console.log('Single-line and wrapped route durations aligned with the calendar');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
