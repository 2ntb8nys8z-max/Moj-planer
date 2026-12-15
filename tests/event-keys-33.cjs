const fs=require('node:fs'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync('index.html','utf8'),source=fs.readFileSync('event-keys.js','utf8');
const css=html.match(/<style id="okti-calendar-art-33-247">([\s\S]*?)<\/style>/)[1];
const dom=new JSDOM('<style>'+css+'</style><div id="dayView"><div id="taskList"><button class="phone-event okti-calendar-card" data-event-id="one" data-event-palette="blue">Spacer</button><span class="phone-event-title"><span class="phone-event-title-text">Spacer</span></span><div class="task okti-calendar-card" data-event-id="two"><input type="checkbox"><button class="delete">Menu</button></div></div></div>',{runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window,tile=w.document.querySelector('.phone-event'),copy=tile.nextElementSibling;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),animations=[],opened=[];
const pulses=[];
Object.defineProperty(w.navigator,'vibrate',{configurable:true,value:ms=>{pulses.push(ms);return true}});
// jsdom cannot emit trusted events. Capture the real release listener and
// drive it with a trusted-event fixture, while leaving normal DOM tests intact.
let pointerRelease;
const add=w.document.addEventListener;
w.document.addEventListener=function(type,handler,options){
 if(type==='pointerup')pointerRelease=handler;
 return add.call(this,type,handler,options);
};
const trustedRelease=(overrides={})=>pointerRelease({isTrusted:true,pointerType:'touch',pointerId:1,clientX:80,clientY:30,...overrides});
w.tasks=[{id:'one',title:'Spacer'},{id:'two',title:'Drugie'}];
w.openEventActions=task=>opened.push(task.id);
w.matchMedia=()=>({matches:false});
w.Element.prototype.animate=function(frames,options){
 let resolve,finished=new Promise(done=>resolve=done);
 const timer=setTimeout(resolve,options.duration),animation={frames,options,finished,cancel(){clearTimeout(timer);resolve()}};
 animations.push(animation);return animation;
};
tile.getBoundingClientRect=()=>({left:0,top:0,right:240,bottom:80,width:240,height:80});
const pointer=(type,values={})=>{
 const e=new w.MouseEvent(type,{bubbles:true,cancelable:true,clientX:80,clientY:30,...values});
 Object.defineProperties(e,{pointerId:{value:1},pointerType:{value:'touch'},isPrimary:{value:true}});tile.dispatchEvent(e);
};
w.eval(source);
(async()=>{try{
 const before=JSON.stringify(w.tasks);
 pointer('pointerdown');assert(tile.classList.contains('okti-key-pressed'));assert(copy.classList.contains('okti-key-pressed'));
 assert.equal(w.getComputedStyle(tile).userSelect,'none','Long press on a calendar tile must not select text');
 assert.equal(w.getComputedStyle(copy.querySelector('.phone-event-title-text')).userSelect,'none','Overlaid event captions must not select text either');
 assert.match(css,/#dayView #taskList \.okti-calendar-card:not\(\.done\):active\{filter:none\}/);
 assert.match(css,/#dayView #taskList \.okti-calendar-card\.done:active\{filter:saturate\(\.55\)\}/);
 assert.match(css,/-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent/);
 assert.match(w.getComputedStyle(tile).boxShadow,/inset 0 1px 2px #fff,inset 0 -1px 1px #ffffffd9/,'Pressed glass retains the same light inner shadows');
 const contextMenu=new w.MouseEvent('contextmenu',{bubbles:true,cancelable:true});
 tile.dispatchEvent(contextMenu);assert.equal(contextMenu.defaultPrevented,true,'Long press cannot show the system context menu');
 await wait(185);assert.equal(opened.length,0,'Holding never opens the event');
 trustedRelease();trustedRelease();tile.click();await wait(25);
 assert.deepEqual(pulses,[12],'A completed touch produces one pulse, even with a duplicate release/click');
 assert.equal(w.OktiEventKey.getState().phase,'releasing');assert(!tile.classList.contains('okti-key-pressed'));
 assert.equal(opened.length,0,'Release returns the key before opening');
 await wait(280);assert.equal(opened.length,0,'The complete rebound is visible before the settling pause');
 await wait(100);assert.deepEqual(opened,['one']);assert.equal(w.OktiEventKey.getState(),null);
 assert(!tile.classList.contains('okti-key-moving'));assert(!copy.classList.contains('okti-key-copy'));
 assert.equal(animations[0].options.duration,280);assert.equal(animations[0].frames.at(-1).transform,'translateY(0)');
 opened.length=0;pointer('pointerdown');pointer('pointermove',{clientY:65});trustedRelease({clientY:65});tile.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));await wait(560);
 assert.equal(opened.length,0,'Dragging/scrolling cannot open an event');
 assert.deepEqual(pulses,[12],'Scrolling does not vibrate');
 pointer('pointerdown');pointer('pointercancel');trustedRelease();await wait(200);assert.equal(w.OktiEventKey.getState(),null);
 assert.deepEqual(pulses,[12],'Cancellation does not vibrate');
 const input=w.document.querySelector('input');input.click();assert.equal(w.OktiEventKey.getState(),null,'Checkboxes retain their normal action');
 let menu=0;w.document.querySelector('.delete').onclick=()=>menu++;w.document.querySelector('.delete').click();assert.equal(menu,1);
 tile.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 assert(tile.classList.contains('okti-key-pressed'));await wait(170);
 tile.dispatchEvent(new w.KeyboardEvent('keyup',{key:'Enter',bubbles:true,cancelable:true}));await wait(410);assert.deepEqual(opened,['one']);
 opened.length=0;pointer('pointerdown');await wait(180);pointer('pointerup');
 w.document.dispatchEvent(new w.Event('scroll'));await wait(400);assert.equal(opened.length,0,'Scrolling during release cancels delayed opening');
 w.matchMedia=()=>({matches:true});tile.click();await wait(30);assert.deepEqual(opened,['one'],'Reduced motion skips the visible spring and pause');
 assert.deepEqual(pulses,[12],'Keyboard and synthetic clicks never vibrate');
 // A failed/unavailable haptic path must never prevent opening a card.
 opened.length=0;Object.defineProperty(w.navigator,'vibrate',{configurable:true,value:()=>{throw Error('Unsupported')}});
 pointer('pointerdown');trustedRelease();await wait(30);assert.deepEqual(opened,['one']);
 // Fixture covers the non-overlay WebKit fallback, NOT physical iPhone feedback.
 opened.length=0;Object.defineProperty(w.navigator,'vibrate',{configurable:true,value:undefined});
 Object.defineProperty(w.navigator,'maxTouchPoints',{configurable:true,value:5});
 Object.defineProperty(w.navigator,'userAgent',{configurable:true,value:'iPhone'});
 Object.defineProperty(w.HTMLInputElement.prototype,'switch',{configurable:true,value:false});
 pointer('pointerdown');trustedRelease();await wait(30);assert.deepEqual(opened,['one']);
 const native=w.document.getElementById('okti-event-tap-feedback');
 assert(native?.checked);assert.equal(native.style.pointerEvents,'none');assert.equal(native.closest('#taskList'),null);
 assert.match(css,/border:1px solid rgba\(47,64,76,\.62\);border-top-color:transparent/);
 assert.match(css,/radial-gradient\(ellipse 15% 2px at 27% \.5px,#fff 0%,#f5ffff 18%,#dbeef0 38%,#a9c3c6a6 65%,transparent 100%\)/,'Only a localized top rim reflection');
 assert.match(css,/linear-gradient\(180deg,rgba\(47,64,76,\.62\) 0px,rgba\(47,64,76,\.62\) 4px,transparent 6px\)/,'The unlit upper rim keeps Joshua graphite');
 assert.match(css,/background-clip:padding-box,padding-box,padding-box,padding-box,border-box,border-box!important/,'Reflection and graphite reach the outer rim, not the entire face');
 assert.equal(JSON.stringify(w.tasks),before,'Presentation never changes stored event data');
 console.log('Event keys: held press, 280ms rebound then pause, duplicate click, drag/pointer cancellation, scroll, keyboard, nested controls and reduced motion passed; single completed-touch pulse and non-blocking WebKit fallback verified with fixtures, not physical haptics.');
}finally{dom.window.close()}})().catch(error=>{console.error(error);process.exitCode=1});
