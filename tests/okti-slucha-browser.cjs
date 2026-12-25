const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {dismissInitialPermissions}=require('./permission-fixture.cjs');
const base=process.cwd();
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLANNER_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const version of ['','preview33/']){
   const page=await browser.newPage({...devices['iPhone 13'],serviceWorkers:'block',reducedMotion:'no-preference'});
   const errors=[],requested=[];
   page.on('pageerror',err=>errors.push(err.message));
   let dropSheet=false;
   await page.route('**/*',r=>{
    const url=new URL(r.request().url()),file=path.resolve(base,'.'+url.pathname);
    if(url.origin==='https://planner.test' && file.startsWith(base+'/') && fs.statSync(file,{throwIfNoEntry:false})?.isFile()){
     if(dropSheet && url.pathname.endsWith('/ruch-1.webp'))return r.abort();
     requested.push(url.pathname);
     return r.fulfill({path:file});
    }
    return r.fulfill(r.request().resourceType()==='script'?{body:'',contentType:'application/javascript'}:{json:{}});
   });
   await page.goto('https://planner.test/'+version+'index.html');
   await dismissInitialPermissions(page);
   // Feed a controlled signal to a real MediaRecorder and AnalyserNode. No
   // physical microphone, external voice requests or speaker connection.
   await page.evaluate(()=>{
    window.qa={opens:0,levels:[],contexts:[],delay:false,deny:false,frames:[],sent:0};
    requestVoiceDialogue=async()=>{qa.sent++;return null};
    const draw=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(image,x,y){
     const m=image.src?.match(/ruch-(\d)\.webp/);
     if(m)qa.frames.push(48*Number(m[1])+6*y/224+x/256);
     return draw.apply(this,arguments);
    };
    const Original=window.AudioContext;
    window.AudioContext=class extends Original{
     createMediaStreamSource(stream){qa.contexts.push(this);return super.createMediaStreamSource(stream)}
    };
    const stroke=CanvasRenderingContext2D.prototype.stroke,line=CanvasRenderingContext2D.prototype.lineTo;
    CanvasRenderingContext2D.prototype.lineTo=function(x,y){this._end=y;return line.apply(this,arguments)};
    CanvasRenderingContext2D.prototype.stroke=function(){
     if(this.canvas.matches('.okti-slucha')&&this.strokeStyle==='#ffffff')qa.levels.push(2*this._end+this.lineWidth);
     return stroke.apply(this,arguments);
    };
    navigator.mediaDevices.getUserMedia=async()=>{
     qa.opens++;
     if(qa.deny)throw new DOMException('Permission denied','NotAllowedError');
     const c=new Original(),source=c.createOscillator(),gain=c.createGain(),out=c.createMediaStreamDestination();
     qa.gain=gain;gain.gain.value=0;source.connect(gain);gain.connect(out);source.start();
     qa.source=c;qa.stream=out.stream;
     if(qa.delay) await new Promise(resolve=>{qa.release=resolve});
     return out.stream;
    };
   });
   const voice=page.locator('#voice'),idle=page.locator('.voice-area .okti-static-glass');
   const art=page.locator('.voice-area .stage>.okti-slucha'),cancel=page.locator('#recordCancel');
   const stop=async(send=false)=>{
    if(send)await voice.tap();
    else await cancel.tap();
    await page.waitForFunction(()=>!plannerRecordings.main);
    await art.waitFor({state:'detached',timeout:3500});
    assert.equal(await idle.evaluate(i=>getComputedStyle(i).opacity),'1');
    assert.equal(await page.evaluate(()=>qa.stream.getTracks()[0].readyState),'ended');
    await page.waitForFunction(()=>qa.contexts.every(c=>c.state==='closed'));
    await page.evaluate(()=>qa.source.close());
   };
   await idle.evaluate(i=>i.decode());
   await voice.tap();
   await art.waitFor({timeout:5000});
   await page.waitForFunction(()=>qa.levels.length>18);
   assert.equal(await idle.evaluate(i=>getComputedStyle(i).opacity),'0');
   const center=await art.evaluate(c=>{
    const {data}=c.getContext('2d').getImageData(0,0,384,384);
    let blue=0,white=0;
    for(let i=0;i<data.length;i+=4){
     if(data[i+3]<165)continue;
     if(data[i+2]-data[i]>70)blue++;
     if(data[i]>235&&data[i+1]>235&&data[i+2]>235)white++;
    }
    const a=c.getBoundingClientRect(),b=c.previousElementSibling.getBoundingClientRect();
    return {blue,white,aligned:a.x===b.x&&a.width===b.width&&a.y===b.y,hit:document.elementFromPoint(a.x+a.width/2,a.y+a.height/2).id};
   });
   assert.ok(center.blue>8000 && center.white>130 && center.aligned,JSON.stringify(center));
   assert.equal(center.hit,'voice');
   await page.waitForTimeout(1000);
   const maxHeight=()=>page.evaluate(()=>Math.max(...qa.levels.slice(-6)));
   assert.ok(await maxHeight()<15,'quiet bars');
   await page.evaluate(()=>qa.gain.gain.value=.45);
   await page.waitForFunction(()=>Math.min(...qa.levels.slice(-6))>18);
   await page.evaluate(()=>qa.gain.gain.value=0);
   await page.waitForFunction(()=>Math.max(...qa.levels.slice(-6))<15);
   if(!version) {
    await page.waitForTimeout(5300);
    assert.ok(await art.isVisible(),'Longer than the old loop');
    assert.equal(await page.evaluate(()=>plannerRecordings.main.recorder.state),'recording');
   }
   assert.equal(await page.evaluate(()=>qa.opens),1);
   await stop();
   await voice.tap();
   await art.waitFor();
   await stop();
   // An opening request that is cancelled must not start a later animation.
   await page.evaluate(()=>qa.delay=true);
   await voice.tap();
   await page.waitForFunction(()=>qa.release);
   await cancel.tap();
   await page.evaluate(()=>qa.release());
   await page.waitForFunction(()=>qa.stream.getTracks()[0].readyState==='ended');
   await page.evaluate(()=>{qa.source.close();qa.delay=false;qa.deny=true});
   await voice.tap();
   await page.waitForFunction(()=>qa.opens===4&&!plannerRecordings.main);
   assert.equal(await art.count(),0);
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.evaluate(()=>qa.deny=false);
   await voice.tap();
   await page.waitForFunction(()=>plannerRecordings.main?.mode==='recording');
   assert.equal(await art.count(),0);
   await stop();
   assert.equal(await page.evaluate(()=>qa.opens),5);
   assert.equal(await page.evaluate(()=>qa.sent),0);
   await page.emulateMedia({reducedMotion:'no-preference'});
   await voice.tap();
   await art.waitFor();
   await page.waitForFunction(()=>qa.frames.at(-1)>=61 && qa.frames.at(-1)<147);
   await cancel.tap();
   await page.waitForFunction(()=>qa.frames.at(-1)>157);
   await page.evaluate(()=>{qa.source.close();qa.frames.length=0});
   await voice.tap();
   await page.waitForFunction(()=>plannerRecordings.main?.mode==='recording' && qa.frames.length>3);
   assert.ok(await page.evaluate(()=>qa.frames.every(i=>i>=60)),'A quick restart must reverse the visible retreat, never jump back to rest');
   await page.evaluate(()=>qa.gain.gain.value=.45);
   await page.waitForTimeout(500);
   await stop(true);
   assert.equal(await page.evaluate(()=>qa.sent),1,'Exactly one confirmed send');
   if (!version) {
    // Drop image cache via reduced motion and refuse one page on the next attempt.
    dropSheet=true;
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForTimeout(120);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await voice.tap();
    await page.waitForFunction(()=>plannerRecordings.main?.mode==='recording');
    await page.waitForTimeout(400);
    assert.equal(await art.count(),0);
    assert.equal(await idle.evaluate(i=>getComputedStyle(i).opacity),'1');
    await stop();
    dropSheet=false;
    await voice.tap();
    await art.waitFor({timeout:4000});
    await stop();
   }
   assert.ok(!requested.some(f=>f.includes('macki-powrot.webp')));
   assert.deepEqual(errors,[]);
   console.log(version||'main','Actual recorder, level response, aligned artwork, short recording, denial, late permission, reduced motion, restart, send and stream cleanup passed.',center);
   await page.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
