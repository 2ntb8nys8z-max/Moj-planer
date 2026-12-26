const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const dom=new JSDOM('<div id="taskList"><div class="phone-timeline"><button class="phone-event" data-event-id="a"></button><button class="phone-event" data-event-id="b"></button></div></div>',{url:'https://planner.test',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window,document=w.document,calls=[];let baseY=100;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(test,attempts=100){for(let i=0;i<attempts;i++){if(test())return;await wait(20)}throw Error('Timed out waiting for compact route state')}
w.tasks=[{id:'a',title:'Pierwsze',time:'10:00',endTime:'11:00',location:'Berlin'},{id:'b',title:'Drugie',time:'13:00',endTime:'14:00',location:'Dresden'}];
w.$=id=>document.getElementById(id);w.matchMedia=()=>({matches:true});
w.plannerLocation=task=>task.location||'';w.plannerLocationKey=value=>value.trim().toLowerCase();w.phoneMinutes=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
w.plannerApiRequest=async(path,options)=>{const body=JSON.parse(options.body);calls.push(body);await wait(35);return{route:{available:true,durationMinutes:{DRIVE:26,WALK:6327,BICYCLE:618,TRANSIT:60}[body.mode]}}};
Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{get(){return this.classList.contains('phone-timeline')?350:244}});
Object.defineProperty(w.HTMLElement.prototype,'scrollHeight',{get(){return 900}});
Object.defineProperty(w.HTMLElement.prototype,'offsetWidth',{get(){return this.classList.contains('okti-route-badge')?44:this.classList.contains('okti-route-menu')?244:350}});
Object.defineProperty(w.HTMLElement.prototype,'offsetHeight',{get(){return this.classList.contains('okti-route-menu')?123:44}});
// JSDOM does not position the two location markers.
w.SVGElement.prototype.getBoundingClientRect=function(){
 if(this.matches('.okti-route-address svg'))return {top:this.closest('.okti-route-stop').previousElementSibling.matches('.okti-route-stop')?190:50};
 return w.Element.prototype.getBoundingClientRect.call(this);
};
w.HTMLElement.prototype.getBoundingClientRect=function(){
 const index=[...document.querySelectorAll('.phone-event')].indexOf(this),x=this.classList.contains('okti-route-badge')?Number.parseFloat(this.style.left):0,y=index>=0?baseY+index*150-document.getElementById('taskList').scrollTop:Number.parseFloat(this.style.top)||0,width=this.classList.contains('phone-event')?294:this.offsetWidth,height=index>=0?60:this.offsetHeight;
 return{x,y,left:x,top:y,right:x+width,bottom:y+height,width,height};
};
w.eval(fs.readFileSync('travel-routes.js','utf8'));
const badge=()=>document.querySelector('.okti-route-badge:not(:disabled)'),menu=()=>document.querySelector('.okti-route-menu[data-state=open]');
(async()=>{try{
 const data=JSON.stringify(w.tasks);await until(()=>badge()?.dataset.routeDuration==='26 min');
 assert.equal(document.querySelector('.okti-route-duration').textContent,'26 min');assert.equal(document.querySelector('.okti-route-focus-lines'),null);
 const controls=badge().closest('.okti-route-controls');assert.equal(controls.dataset.destinationEventId,'b');assert.equal(controls.dataset.layout,'wide');assert(Number.parseFloat(controls.style.left)>=0&&Number.parseFloat(controls.style.left)+Number.parseFloat(controls.style.width)<=294,'Controls fit inside destination card');
 assert.equal(badge().textContent,'');assert.equal(badge().querySelectorAll('svg').length,1);assert.equal(badge().offsetWidth,44);assert.equal(badge().querySelector('.okti-route-clock'),null);
 assert.match(badge().getAttribute('aria-label'),/Samochód, 26 min/);
 badge().click();const panel=menu();assert(panel);assert.equal(document.getElementById('taskList').inert,true);assert.equal(document.querySelectorAll('.okti-route-focus-copy.phone-event').length,2);assert.equal(document.querySelectorAll('.okti-route-point').length,2);assert.equal(document.querySelectorAll('.okti-route-ring').length,2);assert.equal(panel.parentElement,document.body);assert.equal(panel.querySelectorAll('[role=radio]').length,4);
 assert.deepEqual([...panel.querySelectorAll('[role=radio]')].map(n=>n.textContent),['','','','']);
 assert.equal(document.querySelector('.okti-route-focus-lines').dataset.state,'complete','Reduced motion immediately shows the finished connector');
 assert.equal(panel.querySelector('.okti-route-detail-duration').textContent,'26 min');
 const walk=panel.querySelector('[data-mode=walk]');walk.click();
 await until(()=>panel.querySelector('.okti-route-detail-duration').textContent==='Liczymy…');
 assert.equal(menu(),panel,'The same popup stays open through recalculation');
 await until(()=>panel.querySelector('.okti-route-detail-duration').textContent==='105 h 27 min');
 assert.equal(panel.querySelector('[data-mode=walk]'),walk,'Options are not rebuilt under the finger');
 assert.equal(walk.getAttribute('aria-checked'),'true');assert.equal(walk.getAttribute('aria-label'),'Pieszo');
 assert.equal(JSON.parse(w.localStorage.getItem('okti-route-modes-v1'))['a→b'],'walk');assert.equal(JSON.stringify(w.tasks),data);
 w.tasks=w.tasks.map(task=>({...task,...(task.id==='a'?{location:'Poznań'}:{})}));document.getElementById('taskList').append(document.createElement('span'));
 await until(()=>calls.some(call=>call.origin==='Poznań'&&call.mode==='WALK'));
 panel.querySelector('[data-mode=bicycle]').click();await until(()=>calls.some(call=>call.origin==='Poznań'&&call.mode==='BICYCLE'));
 await until(()=>panel.querySelector('.okti-route-detail-duration').textContent==='10 h 18 min');
 panel.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));assert.equal(menu(),null);assert.equal(document.activeElement,badge());assert.equal(!!document.getElementById('taskList').inert,false);assert.equal(document.querySelector('.okti-route-focus'),null);
 badge().click();assert(menu());await wait(110);document.dispatchEvent(new w.Event('scroll'));assert.equal(menu(),null,'Scroll dismisses a fixed popup');
 badge().click();assert(menu());document.body.dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true}));assert.equal(menu(),null);
 w.matchMedia=()=>({matches:false});document.querySelector('[data-event-id=b]').style.setProperty('--key-rim-deep','#466751');badge().click();
 const drawing=document.querySelector('.okti-route-focus-lines'),line=drawing.querySelector('.okti-route-solid'),arrival=drawing.querySelectorAll('.okti-route-dot')[1];
 assert.equal(drawing.dataset.state,'drawing');assert.equal(drawing.querySelectorAll('.okti-route-streak,.okti-route-arrival-light,.okti-route-halo').length,0);assert.equal(document.querySelector('.okti-route-focus').style.getPropertyValue('--okti-route-accent'),'#466751');
 await until(()=>Number(line.style.strokeDashoffset)<.95&&[...drawing.querySelectorAll('.okti-route-tip')].some(n=>Number(n.getAttribute('opacity'))>0));
 assert.equal(Number(arrival.style.opacity),0,'The lower point appears only when the packet arrives');assert.ok(Number(line.style.strokeDashoffset)>0,'The moving packet progressively becomes a line');
 await until(()=>drawing.dataset.state==='complete',250);assert.equal(Number(arrival.style.opacity),1);assert.equal(line.style.strokeDasharray,'none');assert.deepEqual([...drawing.querySelectorAll('.okti-route-tip')].map(n=>Number(n.getAttribute('opacity'))),[0]);
 menu().querySelector('.okti-route-close').click();await until(()=>!document.querySelector('.okti-route-focus'));w.matchMedia=()=>({matches:true});
 baseY=550;w.flushPlannerRouteLayout();badge().click();assert(menu());const frame=document.querySelector('.okti-route-window');assert.equal(parseFloat(menu().style.top),parseFloat(frame.style.top)+parseFloat(frame.style.height),'The panel stays below the expanded pair');assert.equal(document.getElementById('taskList').scrollTop,0,'Opening the pair preserves timeline scroll');assert.ok(Number.parseFloat(menu().style.top)+menu().offsetHeight<=w.innerHeight-10,'Menu fits below the enlarged cards');await wait(250);const scroller=document.getElementById('taskList');scroller.dispatchEvent(new w.Event('scroll'));assert(menu(),'A delayed event from our own scroll must not close the menu');scroller.scrollTop+=10;scroller.dispatchEvent(new w.Event('scroll'));assert.equal(menu(),null,'An actual scroll away still dismisses the menu');document.body.dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true}));
 w.tasks[1].location='  POZNAŃ ';w.dispatchEvent(new w.Event('resize'));await until(()=>!document.querySelector('.okti-route-badge'));assert.equal(document.querySelectorAll('.okti-route-lines').length,0);
 console.log('Compact routes: inline icon and separate visible time, soft focus pair, accessible duration, persistent live popup, four choices, stable controls, latest locations, dismissal and same-place hiding passed (DOM geometry/routes simulated).');
}finally{dom.window.close()}})().catch(error=>{console.error(error);process.exitCode=1});
