// Route controls belong to the destination event; only the inspected pair is connected.
(()=>{
 const style=document.createElement('style');style.textContent=`
 .phone-travel-animation{display:none!important}
 .phone-event-title.has-inline-route:not([data-card-layout=rows])[data-route-layout=wide]{padding-right:112px}
 .okti-route-controls{position:absolute;z-index:26;display:flex;flex-direction:row-reverse;align-items:center;gap:3px;box-sizing:border-box;color:#526477;touch-action:pan-y;pointer-events:none}
 #taskList .okti-route-controls button{pointer-events:auto}
 .okti-route-controls button{-webkit-tap-highlight-color:transparent;touch-action:pan-y;font-family:var(--okti-font,sans-serif)}
 .okti-route-badge{position:relative;display:grid;place-items:center;flex:none;width:44px;min-width:44px;height:44px;padding:0;border:0;border-radius:9px;background:transparent;color:#465f70!important;box-shadow:none}
 .okti-route-badge:before{content:'';position:absolute;inset:5px;border:1.5px solid #9eafb7;border-top-color:#e8f0f4;border-left-color:#d2dfe5;border-radius:7px;background:linear-gradient(145deg,#fff 12%,#f7fafb 62%,#e5edf0);box-shadow:inset 0 1px 2px #fff,inset 0 -2px 1px #a9b8c359,0 5px 3px -3px #344d5d55,1px 8px 8px -3px #344d5d38;transition:transform 160ms ease,box-shadow 160ms ease}
 .okti-route-badge:active:before{transform:translateY(2px);box-shadow:inset 0 1px 2px #263a4d15,0 1px 2px #263a4d19}
 .okti-route-badge>svg{position:relative;width:26px;height:26px}
 .okti-route-duration{min-width:0;min-height:44px;padding:0 2px;border:0;border-radius:4px;box-shadow:none;background:transparent!important;color:#526477;font-size:13px;line-height:17px;font-weight:700;text-align:right;white-space:normal}
 .okti-route-controls[data-risk=late] .okti-route-duration{color:#913e36}.okti-route-controls[data-risk=tight] .okti-route-duration{color:#78531e}
 .okti-route-controls[data-layout=compact]{flex-direction:column;gap:0}.okti-route-controls[data-layout=compact] .okti-route-duration{min-height:30px;font-size:12px;line-height:15px;text-align:center}
 .okti-route-controls[data-layout=narrow] .okti-route-duration{font-size:12px;line-height:16px}.okti-route-controls button:focus-visible{outline:2px solid #bd882a;outline-offset:1px}
 .okti-route-focus{position:fixed;inset:0;z-index:24990;pointer-events:none}
 .okti-route-scrim{position:absolute;inset:0;pointer-events:auto;background:#29323e00;backdrop-filter:blur(0);-webkit-backdrop-filter:blur(0);transition:background-color 520ms cubic-bezier(.4,0,.2,1),backdrop-filter 520ms cubic-bezier(.4,0,.2,1),-webkit-backdrop-filter 520ms cubic-bezier(.4,0,.2,1)}
 .okti-route-focus[data-state=closing] .okti-route-scrim{pointer-events:none}
 .okti-route-focus[data-state=open] .okti-route-scrim{background:#29323e24;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
 .okti-route-focus-copy{position:absolute;pointer-events:none!important;margin:0!important;transform:none!important;transition:none!important;animation:none!important}
 .okti-route-focus-copy.phone-event-title{color:#173b5b}.okti-route-focus-copy.okti-calendar-card{outline:1px solid #c58e2733;outline-offset:0}
 .okti-route-focus-lines{position:absolute;inset:0;overflow:visible;z-index:5;pointer-events:none;transition:opacity 420ms ease}
 .okti-route-focus-lines{color:var(--okti-route-accent,#4d95c3)}
 .okti-route-person{position:absolute;width:32px;height:40px;overflow:hidden;z-index:6;pointer-events:none;visibility:hidden}
 .okti-route-person img{display:block;width:1568px;height:40px;max-width:none;transform:translateX(-1536px)}
 .okti-route-person.is-ready{visibility:visible}
 @media(prefers-reduced-motion:no-preference){
  .okti-route-person.is-ready{animation:okti-person-approach 800ms linear both}
  .okti-route-person.is-ready img{animation:okti-person-poses 1.6s steps(48,end) both}
  .okti-route-focus[data-state=closing] .okti-route-person.is-ready{scale:-1 1;animation:okti-person-retreat var(--okti-retreat-time) linear both}
  .okti-route-focus[data-state=closing] .okti-route-person.is-ready img{animation:okti-person-steps var(--okti-retreat-time) steps(24,end) both}
 }
 @keyframes okti-person-approach{from{transform:translateX(var(--okti-approach-start,-26px))}to{transform:none}}
 @keyframes okti-person-poses{from{transform:translateX(0)}to{transform:translateX(-1536px)}}
 @keyframes okti-person-retreat{
  from{transform:var(--okti-retreat-start);opacity:1}
  75%{opacity:1}
  to{transform:var(--okti-retreat-start) translateX(var(--okti-approach-start));opacity:0}
 }
 @keyframes okti-person-steps{from{transform:translateX(0)}to{transform:translateX(-768px)}}
 .okti-route-solid{fill:none;stroke:currentColor;stroke-width:6.6;stroke-linecap:round}
 .okti-route-particle,.okti-route-dot{fill:currentColor}
 .okti-route-ring{fill:#fbfcfe;stroke:currentColor;stroke-width:2.2}
 .okti-route-halo{fill:none;stroke:currentColor;stroke-width:1.5}
 /* 1.5 s travel, then 3 s from arrival to the next departure. */
 .okti-route-streak,.okti-route-arrival-light{opacity:0}
 @media(prefers-reduced-motion:no-preference){
  .okti-route-focus-lines[data-state=complete] .okti-route-streak{animation:okti-route-glide 4.5s linear infinite}
  .okti-route-focus-lines[data-state=complete] .okti-route-arrival-light{animation:okti-route-arrival 4.5s linear infinite}
 }
 @keyframes okti-route-glide{
  0%{transform:translateY(0);opacity:0}
  4%{opacity:1}
  33.3333%{transform:translateY(var(--okti-route-length));opacity:1}
  36%,100%{transform:translateY(var(--okti-route-length));opacity:0}
 }
 @keyframes okti-route-arrival{
  0%,33.3333%,52%,100%{opacity:0}
  36%,39%{opacity:1}
 }
 .okti-route-focus[data-state=closing] .okti-route-focus-lines{opacity:0}.okti-route-focus[data-state=closing] .okti-route-focus-copy{opacity:0;transition:opacity 520ms ease!important}
 .okti-route-menu{position:fixed;z-index:25000;box-sizing:border-box;max-width:calc(100vw - 20px);display:flex;border:1px solid #dadddf;border-top-color:#fff;color:#193b5c;font-family:var(--okti-font,sans-serif);box-shadow:inset 0 1px 1px #fff,0 14px 32px -12px #1f30435c,0 3px 8px #26394b20;align-items:center;gap:6px;padding:8px;border-radius:13px;background:linear-gradient(150deg,#fff,#f8fbfd)}
 .okti-route-detail{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
 .okti-route-close{flex:none;width:46px;height:44px;padding:0 0 0 5px;border:0;border-left:1px solid #d6e0e6;border-radius:0;background:transparent;color:#46627a;font-size:24px;line-height:1;box-shadow:none}
 .okti-route-options{display:flex;gap:6px;flex:1}
 .okti-route-options button{display:grid;place-items:center;flex:1;min-width:0;height:44px;padding:0;border:1px solid transparent;border-radius:9px;background:transparent;color:#193b5c;box-shadow:none;touch-action:manipulation}
 .okti-route-options button[aria-checked=true]{border-color:var(--okti-route-accent,#4d95c3);background:color-mix(in srgb,var(--okti-route-accent,#4d95c3) 10%,#fff);color:var(--okti-route-accent,#4d95c3)}
 .okti-route-options svg{width:34px;height:34px}
 .okti-route-options [data-mode=walk] svg{width:23px;height:23px}
 .okti-route-options [data-mode=bicycle] svg{width:30px;height:30px}
 .okti-route-menu button:focus-visible{outline:2px solid var(--okti-route-accent,#4d95c3);outline-offset:1px}
 .okti-route-window{position:absolute;overflow:auto;overscroll-behavior:contain;pointer-events:auto;scrollbar-width:none}
 .okti-route-focus[data-state=closing] .okti-route-window{pointer-events:none;opacity:0;transition:opacity 420ms ease}
 .okti-route-pair{position:relative;margin:12px auto 10px;font-family:var(--okti-font,sans-serif);color:#173b5b}
 .okti-route-stop{position:relative;box-sizing:border-box;padding:15px 15px 20px 19px;min-height:86px}
 .okti-route-stop+.okti-route-stop{margin-top:56px}
 .okti-route-stop:last-child{padding-bottom:50px;min-height:114px}
 .okti-route-stop header{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:16px;line-height:1.28;font-weight:800;overflow-wrap:anywhere}
 .okti-route-stop time{white-space:nowrap;flex:none;color:#46627a;font-size:12px;font-weight:650}
 .okti-route-address{display:flex;gap:5px;margin-top:8px;font-size:14px;line-height:1.35;color:#395872;font-weight:600;overflow-wrap:anywhere}
 .okti-route-address[data-expanded]{cursor:pointer;pointer-events:auto;padding-block:5px;margin-block:3px -5px}
 .okti-route-address[data-expanded]::after{content:'';flex:none;width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;margin:4px 3px 0;transform:rotate(45deg)}
 .okti-route-address[data-expanded=true]::after{transform:rotate(225deg);margin-top:8px}
 .okti-route-address svg{flex:none;margin-top:2px;color:var(--okti-route-accent)}
 .okti-route-stop header,.okti-route-address{position:relative;z-index:6}
 .okti-route-origin{height:44px;display:grid;place-items:start center;font-size:14px;font-weight:700;margin-bottom:58px}
 @media(prefers-reduced-motion:reduce){.okti-route-scrim,.okti-route-focus-lines,.okti-route-focus-copy{transition:none!important}}
 `;document.head.append(style);
 const icons={
  drive:'<path d="m5 8 1.5-4h11L19 8"/><rect x="3" y="8" width="18" height="11" rx="3"/><path d="M6 19v2m12-2v2M7 15h.01M17 15h.01M10 16h4"/>',
  walk:'<g fill="currentColor" stroke="none"><g transform="rotate(-10 6 15)"><g transform="translate(1.5 6)"><circle cx="6.7" cy="1.8" r="1.4"/><circle cx="4.1" cy="1.5" r="1"/><circle cx="2.1" cy="2.3" r=".9"/><circle cx=".9" cy="3.8" r=".75"/><circle cx=".6" cy="5.6" r=".6"/><path d="M4.7 4.3C2.6 4.4 1.2 6.1 1.5 8.2c.2 1.8 1.4 2.6 1.7 4.4.2 1.3-.3 2.4.2 3.6.4 1 1.1 1.4 2.1 1.3 1.3-.1 1.9-.9 1.7-2.1-.1-1.6-1-2.4-.7-4 .3-1.6 1.6-2.6 1.5-4.4-.1-1.8-1.4-2.9-3.3-2.7Z"/></g></g><g transform="rotate(10 18 8)"><g transform="translate(22 0) scale(-1 1)"><circle cx="6.7" cy="1.8" r="1.4"/><circle cx="4.1" cy="1.5" r="1"/><circle cx="2.1" cy="2.3" r=".9"/><circle cx=".9" cy="3.8" r=".75"/><circle cx=".6" cy="5.6" r=".6"/><path d="M4.7 4.3C2.6 4.4 1.2 6.1 1.5 8.2c.2 1.8 1.4 2.6 1.7 4.4.2 1.3-.3 2.4.2 3.6.4 1 1.1 1.4 2.1 1.3 1.3-.1 1.9-.9 1.7-2.1-.1-1.6-1-2.4-.7-4 .3-1.6 1.6-2.6 1.5-4.4-.1-1.8-1.4-2.9-3.3-2.7Z"/></g></g></g>',
  bicycle:'<circle cx="5" cy="17" r="4"/><circle cx="19" cy="17" r="4"/><path d="m5 17 5-9 5 9H5m5-9h7l2 9M8 5h4m4-2h3l1 4"/>',
  transit:'<rect x="5" y="2" width="14" height="18" rx="3"/><path d="M5 12h14M8 5h8M8 20l-2 2m10-2 2 2M9 16h.01M15 16h.01"/>'};
 const names={drive:'Samochód',walk:'Pieszo',bicycle:'Rower',transit:'Komunikacja'};
 const iconBase=new URL('.',document.currentScript?.src||location.href),iconAssets={drive:'porsche',bicycle:'road-bike',transit:'bus'};
 const iconImages=new Map();let iconSerial=0;
 const svg=mode=>{
  const fallback='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" data-transport="'+mode+'" aria-hidden="true">'+icons[mode]+'</svg>';
  if(!iconAssets[mode])return fallback;
  if(!iconImages.has(mode)){
   const image=new Image();iconImages.set(mode,image);
   image.onload=queue;
   image.src=new URL('assets/transport/'+iconAssets[mode]+'-33-314.webp',iconBase).href;
  }
  const image=iconImages.get(mode);
  if(!image.complete||!image.naturalWidth)return fallback;
  const id='okti-route-icon-'+(++iconSerial);
  return `<svg viewBox="0 0 24 24" data-transport="${mode}" aria-hidden="true"><defs><mask id="${id}" x="0" y="0" width="24" height="24" maskUnits="userSpaceOnUse" style="mask-type:alpha"><image href="${image.src}" width="24" height="24" preserveAspectRatio="xMidYMid meet"/></mask></defs><rect width="24" height="24" fill="currentColor" mask="url(#${id})"/></svg>`;
 };
 const modeKey='okti-route-modes-v1';let saved={};try{saved=JSON.parse(localStorage.getItem(modeKey)||'{}');if(!saved||typeof saved!=='object'||Array.isArray(saved))saved={}}catch(_){}
 const routes=new Map(),inflight=new Map(),closing=new Set();let frame=0,activeMenu=null,menuSerial=0;
 const pairKey=(from,to)=>String(from.id)+'→'+String(to.id),cacheKey=(key,mode,from,to)=>JSON.stringify([key,mode,...[from,to].map(task=>[plannerLocationKey(plannerLocation(task)),task.googlePlace?.placeId||''])]);
 const motionEnabled=()=>!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const taskCard=id=>[...document.querySelectorAll('#taskList .phone-event')].find(node=>node.dataset.eventId===String(id));
 function durationLabel(minutes){const hours=Math.floor(minutes/60),rest=minutes%60;return hours?hours+' h'+(rest?' '+rest+' min':''):minutes+' min'}
 function stopConnection(menu){cancelAnimationFrame(menu.routeFrame);menu.routeFrame=0}
 function cleanup(menu){stopConnection(menu);clearTimeout(menu.closeTimer);menu.focusLayer?.remove();menu.remove();closing.delete(menu)}
 function closeMenu(restoreFocus=false,immediate=false){
  if(immediate)for(const menu of [...closing])cleanup(menu);
  const menu=activeMenu;if(!menu)return;activeMenu=null;stopConnection(menu);
  for(const node of menu.background||[])node.element.inert=node.inert;
  for(const button of menu.routeControls?.querySelectorAll('button')||[])button.setAttribute('aria-expanded','false');
  if(restoreFocus&&menu.routeTrigger?.isConnected)menu.routeTrigger.focus({preventScroll:true});
  menu.inert=true;menu.dataset.state='closing';menu.setAttribute('aria-hidden','true');menu.style.pointerEvents='none';
  for(const animation of menu.getAnimations?.()||[])animation.cancel();
  if(immediate||!motionEnabled()){cleanup(menu);return}
  const person=menu.routePerson,retreatTime=person?.classList.contains('is-ready')?800:0;
  if(retreatTime){
   const transform=getComputedStyle(person).transform;
   person.style.setProperty('--okti-retreat-start',transform==='none'?'translateX(0px)':transform);
   person.style.setProperty('--okti-retreat-time',retreatTime+'ms');
  }
  closing.add(menu);menu.focusLayer.dataset.state='closing';
  if(menu.animate)menu.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(5px)'}],{duration:240,easing:'ease-out',fill:'both'});
  menu.closeTimer=setTimeout(()=>cleanup(menu),Math.max(540,retreatTime+32));
 }
 function readRoute(from,to,mode){const value=routes.get(cacheKey(pairKey(from,to),mode,from,to));return value&&Number.isFinite(value.minutes)&&Date.now()-value.at<15*60000?{...value}:null}
 async function calculate(key,from,to,mode,origin){
  const cache=cacheKey(key,mode,from,to);if(inflight.has(cache))return inflight.get(cache);routes.set(cache,{pending:true});queue();
  const work=(async()=>{
   try{const result=await plannerApiRequest('/routes/compute',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({origin:origin||from.deviceOrigin||plannerLocation(from),destination:plannerLocation(to),mode:mode.toUpperCase()})});routes.set(cache,result.route?.available?{minutes:result.route.durationMinutes,distanceMeters:result.route.distanceMeters,at:Date.now()}:from.deviceOrigin?{error:'Brak trasy',at:Date.now()}:{hidden:true})}
   catch(error){routes.set(cache,{error:error.message||'Błąd trasy',at:Date.now()})}
   finally{inflight.delete(cache);queue()}return routes.get(cache);
  })();inflight.set(cache,work);return work;
 }
 function availableGap(from,to,events){let cursor=phoneMinutes(from.endTime||from.time),best=0;const end=phoneMinutes(to.time);for(const task of events){if(task===from||task===to||phoneMinutes(task.time)>=end||phoneMinutes(task.endTime||task.time)<=cursor)continue;const start=phoneMinutes(task.time);best=Math.max(best,start-cursor);cursor=Math.max(cursor,phoneMinutes(task.endTime||task.time))}return Math.max(0,best,end-cursor)}
 function cloneSurface(node,layer,z){
  if(!node)return;const box=node.getBoundingClientRect(),copy=node.cloneNode(true),prefix='route-focus-'+menuSerial+'-'+layer.children.length+'-';
  const ids=new Map();for(const element of [copy,...copy.querySelectorAll('*')]){if(element.id){ids.set(element.id,prefix+element.id);element.id=prefix+element.id}element.removeAttribute('data-event-id');element.removeAttribute('aria-controls');element.removeAttribute('aria-expanded');element.removeAttribute('tabindex')}
  for(const element of [copy,...copy.querySelectorAll('*')])for(const attribute of [...element.attributes]){let value=attribute.value;for(const [old,id] of ids)value=value.replaceAll('url(#'+old+')','url(#'+id+')').replaceAll('"#'+old+'"','"#'+id+'"');if(attribute.name==='href'&&ids.has(value.slice(1)))value='#'+ids.get(value.slice(1));if(value!==attribute.value)element.setAttribute(attribute.name,value)}
  copy.classList.remove('okti-key-pressed','okti-key-moving','okti-event-created');copy.classList.add('okti-route-focus-copy');copy.inert=true;
  Object.assign(copy.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px',maxHeight:'none',right:'auto',bottom:'auto',zIndex:String(z)});layer.append(copy);return copy;
 }
 const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,value));
 const smooth=value=>{const t=clamp(value);return t*t*(3-2*t)};
 function settleConnection(menu){
  const drawing=menu.routeDrawing;if(!drawing)return;
  drawing.svg.dataset.state='complete';drawing.line.style.strokeDasharray='none';drawing.line.style.strokeDashoffset='0';drawing.line.style.opacity='.9';
  for(const point of drawing.points){point.dot.style.opacity='1';point.dot.setAttribute('r','4.5');point.ring.style.opacity='1';point.ring.style.strokeDasharray='none';point.ring.style.strokeDashoffset='0';point.halo.setAttribute('opacity','0')}
  for(const particle of drawing.particles)particle.setAttribute('opacity','0');
 }
 const flowStart=650,flowDuration=1600;
 function paintConnection(menu,elapsed){
  const drawing=menu.routeDrawing,geometry=menu.routeGeometry;if(!drawing||!geometry)return;
  const arrivalTime=flowStart+flowDuration/1.36,progress=clamp((elapsed-flowStart)/flowDuration)*1.36;
  const front=clamp(progress-.36);drawing.line.style.strokeDasharray='1';drawing.line.style.strokeDashoffset=String(1-front);drawing.line.style.opacity=front>0?'.9':'0';
  drawing.points.forEach((point,index)=>{
   const ringProgress=index?clamp((elapsed-arrivalTime-50)/430):clamp((elapsed-216)/432);
   point.ring.style.opacity=String(clamp(ringProgress*4));point.ring.style.strokeDasharray='1';point.ring.style.strokeDashoffset=String(1-ringProgress);
   point.dot.style.opacity=String(index?smooth((progress-.98)/.035):clamp(elapsed/216));point.dot.setAttribute('r',String(index?3.3+1.2*smooth((progress-1)/.06):4.5));
   const haloTime=index?(elapsed-flowStart-flowDuration)/500:(elapsed-96)/768,p=clamp(haloTime);
   point.halo.setAttribute('r',String(11+p*12));point.halo.setAttribute('opacity',haloTime>=0&&haloTime<=1?String((1-p)*.45):'0');
  });
  drawing.particles.forEach((particle,index)=>{
   const position=progress-index*.09,visible=position>0&&position<1;particle.setAttribute('opacity',visible?'.9':'0');if(!visible)return;
   const x=geometry.x1+(geometry.x2-geometry.x1)*position,y=geometry.y1+(geometry.y2-geometry.y1)*position;
   particle.setAttribute('transform',`translate(${x} ${y}) rotate(${geometry.angle})`);
   const rear=index/(drawing.particles.length-1),stretch=Math.max(3.3,Math.min(11,.09*geometry.length*.5));particle.setAttribute('ry',String(3.3+(stretch-3.3)*rear*rear));
  });
 }
 function startConnection(menu){
  stopConnection(menu);if(!motionEnabled()){settleConnection(menu);return}
  menu.routeStarted=performance.now()+(menu.routePerson?1600:0);menu.routeDrawing.svg.dataset.state='drawing';paintConnection(menu,0);
  const tick=now=>{if(activeMenu!==menu)return;const elapsed=now-menu.routeStarted;paintConnection(menu,elapsed);if(elapsed<flowStart+flowDuration+550)menu.routeFrame=requestAnimationFrame(tick);else{menu.routeFrame=0;settleConnection(menu)}};
  menu.routeFrame=requestAnimationFrame(tick);
 }
 function refreshFocus(menu,animate=false){
  const from=taskCard(menu.routeFrom.id),to=taskCard(menu.routeTo.id);if((!from&&!menu.routeFrom.deviceOrigin)||!to)return false;
  const layer=menu.focusLayer,pair=menu.pair,scroll=pair.parentElement.scrollTop;
  pair.querySelectorAll('.okti-route-stop,.okti-route-origin').forEach(n=>n.remove());
  function stop(task,card){
   const item=document.createElement('div');pair.append(item);
   if(!card){item.className='okti-route-origin';item.textContent=task.title;return item}
   item.className='okti-route-stop';
   const surface=cloneSurface(card,item,2);
   surface.replaceChildren();surface.removeAttribute('data-card-layout');
   Object.assign(surface.style,{left:'0',top:'0',width:'100%',height:'100%',minHeight:'0'});
   const title=document.createElement('header'),time=document.createElement('time'),address=document.createElement('div');
   time.textContent=[task.time,task.endTime].filter(Boolean).join('–');
   title.append(task.title||'Wydarzenie',time);
   address.className='okti-route-address';
   address.innerHTML='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 22S4 13 4 9a8 8 0 1116 0c0 4-8 13-8 13Z"/><circle cx="12" cy="9" r="3"/></svg>';
   const full=plannerLocation(task),origin=menu.routeFrom;
   const city=origin.deviceOrigin?window.OktiLocalWeather?.snapshot?.()?.place?.city:window.plannerAddressParts?.(origin).city;
   const short=window.plannerAddressLabel?.(task,card===to?city:null)||full;
   const key=card===to?'destination':'source';
   address.append(menu.expanded[key]?full:short);
   if(short!==full){
    address.dataset.expanded=String(!!menu.expanded[key]);
    address.onclick=()=>{menu.expanded[key]=!menu.expanded[key];refreshFocus(menu)};
   }
   item.append(title,address);
   if(card===to){
    const controls=cloneSurface(menu.routeControls,item,6);
    controls.dataset.layout='wide';
    Object.assign(controls.style,{left:'auto',top:'auto',right:'10px',bottom:'4px',width:'calc(100% - 24px)',height:'44px'});
    controls.querySelector('.okti-route-duration').textContent=menu.routeTrigger.dataset.routeDuration;
   }
   return item;
  }
  const start=stop(menu.routeFrom,from),end=stop(menu.routeTo,to);
  positionMenu(menu);
  // Rebuilding the two stops briefly collapses the scrollable content.
  pair.parentElement.scrollTop=scroll;
  const x1=pair.clientWidth/2,x2=x1,y1=start.offsetHeight,y2=end.offsetTop;
  if(menu.routePerson){menu.routePerson.style.left=(x1-46)+'px';menu.routePerson.style.top=(y1-20)+'px'}
  menu.routeGeometry={x1,y1,x2,y2,length:Math.hypot(x2-x1,y2-y1),angle:Math.atan2(y2-y1,x2-x1)*180/Math.PI-90};
  const accent=getComputedStyle(to).getPropertyValue('--key-rim-deep').trim()||getComputedStyle(to).getPropertyValue('--key-rim').trim()||'#4d95c3';
  menu.style.setProperty('--okti-route-accent',accent);layer.style.setProperty('--okti-route-accent',accent);
  const drawing=menu.routeDrawing;drawing.line.setAttribute('d',`M ${x1} ${y1} L ${x2} ${y2}`);
  drawing.points[0].group.setAttribute('transform',`translate(${x1} ${y1})`);drawing.points[1].group.setAttribute('transform',`translate(${x2} ${y2})`);
  drawing.beam.setAttribute('transform',`translate(${x1} ${y1}) rotate(${menu.routeGeometry.angle})`);
  drawing.beam.style.setProperty('--okti-route-length',menu.routeGeometry.length+'px');
  if(menu.waitForPerson)return true;
  if(animate)startConnection(menu);else if(menu.routeFrame)paintConnection(menu,performance.now()-menu.routeStarted);else settleConnection(menu);
  return true;
 }
 let nextActor=0;
 function makeFocus(menu){
  const layer=document.createElement('div');layer.className='okti-route-focus';layer.dataset.state='opening';layer.setAttribute('aria-hidden','true');
  const scrim=document.createElement('div');scrim.className='okti-route-scrim';scrim.onpointerdown=event=>{event.preventDefault();closeMenu(true)};layer.append(scrim);
  const drawing=document.createElementNS('http://www.w3.org/2000/svg','svg');drawing.classList.add('okti-route-focus-lines');drawing.setAttribute('width','100%');drawing.setAttribute('height','100%');
  const node=(name,className,attributes={})=>{const element=document.createElementNS(drawing.namespaceURI,name);element.setAttribute('class',className);for(const [key,value] of Object.entries(attributes))element.setAttribute(key,String(value));return element};
  const line=node('path','okti-route-solid',{pathLength:1});drawing.append(line);
  const particles=Array.from({length:5},()=>{const particle=node('ellipse','okti-route-particle',{rx:3.3,ry:3.3,opacity:0});drawing.append(particle);return particle});
  const points=Array.from({length:2},()=>{const group=node('g','okti-route-point'),halo=node('circle','okti-route-halo',{r:11,opacity:0}),ring=node('circle','okti-route-ring',{r:11,pathLength:1}),dot=node('circle','okti-route-dot',{r:4.5});group.append(halo,ring,dot);drawing.append(group);return {group,halo,ring,dot}});
  const glowId='okti-route-light-'+menuSerial;
  const defs=node('defs',''),glow=node('radialGradient','',{id:glowId});
  for(const [offset,colour,opacity] of [['0%','#fffef2',1],['32%','#fff4c9',.96],['67%','#ffd687',.62],['100%','#ffd687',0]]){
   glow.append(node('stop','',{offset,'stop-color':colour,'stop-opacity':opacity}));
  }
  defs.append(glow);drawing.prepend(defs);
  const light='url(#'+glowId+')',beam=node('g',''),streak=node('g','okti-route-streak');
  streak.append(node('ellipse','',{cy:-5.5,rx:4.6,ry:10,fill:light}),node('ellipse','',{rx:3.3,ry:3.8,fill:light}));
  beam.append(streak);drawing.append(beam);
  const arrival=node('g','okti-route-arrival-light');
  arrival.append(node('circle','',{r:16,fill:light}),node('circle','',{r:11,fill:'none',stroke:'#ffe2a5','stroke-width':2.2}),node('circle','',{r:4.5,fill:'#fff4cd'}));
  points[1].group.append(arrival);
  const viewport=document.createElement('div'),pair=document.createElement('div');
  viewport.className='okti-route-window';pair.className='okti-route-pair';
  layer.append(viewport);viewport.append(pair);menu.pair=pair;
  menu.routeDrawing={svg:drawing,line,particles,points,beam};pair.append(drawing);
  menu.focusLayer=layer;
  if(menu.routeFrom.deviceOrigin){
   const person=document.createElement('div'),image=new Image();person.className='okti-route-person';
   image.alt='';menu.routePerson=person;menu.waitForPerson=true;drawing.style.visibility='hidden';
   person.append(image);pair.append(person);
   const reveal=loaded=>{
    if(activeMenu!==menu)return;
    menu.waitForPerson=false;drawing.style.visibility='';
    if(loaded)person.classList.add('is-ready');else{person.remove();menu.routePerson=null}
    refreshFocus(menu,true);
   };
   image.onload=()=>reveal(true);image.onerror=()=>reveal(false);
   const preference=window.PlannerData?.storage.getItem('okti-route-actor');
   const actor=preference==='hiker'||preference==='dancer'?preference:['hiker','dancer'][nextActor++%2];
   // Match the sprite's two grounded steps to its travel distance.
   person.style.setProperty('--okti-approach-start',actor==='hiker'?'-26px':'-22px');
   image.src=new URL('assets/transport/'+actor+'-walk-v3.webp',iconBase).href;
  }
  document.body.append(layer);refreshFocus(menu,true);
  requestAnimationFrame(()=>{if(activeMenu===menu)layer.dataset.state='open'});
 }
 function showModes(key,from,to,button){
  if(activeMenu?.dataset.routeKey===key){closeMenu(true);return}closeMenu(false,true);
  const menu=document.createElement('div');menu.className='okti-route-menu';menu.id='okti-route-menu-'+(++menuSerial);menu.dataset.routeKey=key;menu.dataset.state='open';menu.routeFrom=from;menu.routeTo=to;menu.expanded={};
  menu.setAttribute('role','dialog');menu.setAttribute('aria-modal','true');menu.setAttribute('aria-label','Dojazd z '+from.title+' do '+to.title);menu.setAttribute('aria-describedby',menu.id+'-summary');
  const summary=document.createElement('div');summary.className='okti-route-detail';summary.id=menu.id+'-summary';summary.setAttribute('aria-live','polite');summary.innerHTML='<strong class="okti-route-detail-duration"></strong>';
  const close=document.createElement('button');close.type='button';close.className='okti-route-close';close.textContent='×';close.setAttribute('aria-label','Zamknij dojazd');close.onclick=()=>closeMenu(true);menu.append(summary);
  const options=document.createElement('div');options.className='okti-route-options';options.setAttribute('role','radiogroup');options.setAttribute('aria-label','Wybierz środek transportu');menu.append(options,close);
  for(const mode of Object.keys(icons)){const option=document.createElement('button');option.type='button';option.dataset.mode=mode;option.setAttribute('role','radio');option.setAttribute('aria-label',names[mode]);option.innerHTML=svg(mode);option.onclick=event=>{event.stopPropagation();if(mode===(saved[key]||'drive'))return;saved[key]=mode;try{localStorage.setItem(modeKey,JSON.stringify(saved))}catch(_){}calculate(key,menu.routeFrom,menu.routeTo,mode)};options.append(option)}
  options.onkeydown=event=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;const buttons=[...options.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);if(index<0)return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;buttons[next].focus({preventScroll:true});buttons[next].click()};
  menu.onkeydown=event=>{if(event.key!=='Tab')return;const buttons=[close,...options.querySelectorAll('[aria-checked=true]')];if(event.shiftKey&&document.activeElement===buttons[0]){event.preventDefault();buttons.at(-1).focus()}else if(!event.shiftKey&&document.activeElement===buttons.at(-1)){event.preventDefault();close.focus()}};
  document.body.append(menu);activeMenu=menu;menu.background=[document.querySelector('.app')||$('taskList')].filter(Boolean).map(element=>({element,inert:element.inert}));for(const node of menu.background)node.element.inert=true;
  updateMenu(menu,button);makeFocus(menu);
  if(motionEnabled()&&menu.animate)menu.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:360,delay:60,easing:'cubic-bezier(.2,.8,.25,1)',fill:'both'});
  menu.querySelector('[aria-checked=true]')?.focus({preventScroll:true});
 }
 function updateMenu(menu,button){
  menu.setAttribute('aria-label','Dojazd z '+menu.routeFrom.title+' '+(menu.routeFrom.deviceOrigin?'':plannerLocation(menu.routeFrom))+' do '+menu.routeTo.title+' '+plannerLocation(menu.routeTo));
  menu.routeTrigger=button;menu.routeControls=button.closest('.okti-route-controls');menu.dataset.risk=button.dataset.risk;
  for(const trigger of menu.routeControls?.querySelectorAll('button')||[]){trigger.setAttribute('aria-expanded','true');trigger.setAttribute('aria-controls',menu.id)}
  const mode=button.dataset.routeMode||'drive',label=button.dataset.routeDuration||'Liczymy…';menu.querySelector('.okti-route-detail-duration').textContent=label;
  for(const option of menu.querySelectorAll('[role=radio]')){const selected=option.dataset.mode===mode;option.setAttribute('aria-checked',String(selected));option.tabIndex=selected?0:-1}
 }
 function positionMenu(menu){
  const view=window.visualViewport,width=view?.width||window.innerWidth,height=view?.height||window.innerHeight;
  const pair=menu.pair,viewport=pair.parentElement,w=Math.min(360,width-32);
  menu.style.width=pair.style.width=w+'px';
  const room=Math.max(0,height-menu.offsetHeight-32),h=Math.min(room,pair.offsetHeight+22);
  const top=(view?.offsetTop||0)+Math.max(12,(height-menu.offsetHeight-h)/2-18);
  const left=(view?.offsetLeft||0)+(width-w)/2;
  Object.assign(viewport.style,{left:(left-14)+'px',top:top+'px',width:(w+28)+'px',height:h+'px'});
  menu.style.left=left+'px';menu.style.top=(top+h)+'px';
  const scroller=$('taskList');
  menu.anchorScroll={element:scroller,top:scroller.scrollTop,left:scroller.scrollLeft};
 }

 function draw(){
  const timeline=document.querySelector('#taskList .phone-timeline');if(!timeline||!timeline.clientWidth){closeMenu(false,true);return}
  timeline.querySelectorAll('.okti-route-lines,.okti-route-nodes,.okti-route-controls,.okti-route-badge').forEach(node=>node.remove());
  const cards=[...timeline.querySelectorAll('.phone-event')].map(node=>({node,task:tasks.find(task=>String(task.id)===node.dataset.eventId)})).filter(item=>item.task).sort((a,b)=>phoneMinutes(a.task.time)-phoneMinutes(b.task.time));
  for(const card of cards){const copy=card.node.nextElementSibling;copy?.classList.remove('has-inline-route');copy?.removeAttribute('data-route-layout');const clock=copy?.querySelector?.('.phone-event-time');if(clock)clock.style.maxWidth=''}
  const located=cards.filter(card=>plannerLocation(card.task)),bounds=timeline.getBoundingClientRect();let menuTrigger=null;
  const now=new Date(),upcoming=located.find(card=>new Date(card.task.date+'T'+card.task.time)>now);
  const weather=upcoming&&window.OktiLocalWeather?.snapshot(),fix=weather?.place;
  const fresh=weather?.enabled && Number.isFinite(fix?.latitude) && Number.isFinite(fix?.longitude) && Date.now()-fix.checkedAt<900000;
  const device={task:{id:'@device',title:'Moja lokalizacja',location:fresh?fix.latitude+','+fix.longitude:'',deviceOrigin:fresh?{latitude:fix.latitude,longitude:fix.longitude}:null}};
  if(upcoming && weather?.enabled && !fresh && !weather.busy && !weather.error)window.OktiLocalWeather.refresh();
  for(let i=0;i<located.length;i++){
   const b=located[i],firstTrip=b===upcoming,a=firstTrip?device:located[i-1];
   if(!a || (!firstTrip && plannerLocationKey(plannerLocation(a.task))===plannerLocationKey(plannerLocation(b.task))))continue;
   const needsFix=firstTrip&&!fresh,key=pairKey(a.task,b.task),mode=saved[key] in icons?saved[key]:'drive',state=routes.get(cacheKey(key,mode,a.task,b.task));
   if(state?.hidden)continue;
   const rect=b.node.getBoundingClientRect();if(rect.width<44)continue;const layout=rect.width>=220?'wide':rect.width>=105?'narrow':'compact',gap=firstTrip?(new Date(b.task.date+'T'+b.task.time)-now)/60000:availableGap(a.task,b.task,cards.map(card=>card.task)),ready=Number.isFinite(state?.minutes),busy=needsFix?!!weather?.busy:!state||state.pending,label=needsFix?(weather?.busy?'Ustalam…':weather?.enabled?'Odśwież GPS':'Włącz GPS'):ready?durationLabel(state.minutes):state?.error?'Brak trasy':'Liczymy…',risk=ready?(state.minutes>gap?'late':state.minutes+10>gap?'tight':'safe'):state?.error?'error':'tight';
   const controls=document.createElement('div');controls.className='okti-route-controls';controls.dataset.layout=layout;controls.dataset.destinationEventId=String(b.task.id);controls.dataset.risk=risk;
   const inset=Math.min(8,Math.max(0,(rect.width-44)/2)),controlWidth=layout==='wide'?Math.min(needsFix?132:112,Math.max(96,rect.width-134)):layout==='compact'?Math.min(76,rect.width-inset*2):Math.min(104,rect.width-inset*2),controlHeight=layout==='compact'?74:44;
   controls.style.width=controlWidth+'px';controls.style.height=controlHeight+'px';controls.style.left=(rect.right-bounds.left-controlWidth-inset)+'px';controls.style.top=(rect.bottom-bounds.top-controlHeight-6)+'px';
   const caption=b.node.nextElementSibling,clock=caption?.querySelector?.('.phone-event-time');if(caption?.dataset.cardLayout==='rows'&&clock){clock.style.maxWidth=Math.max(44,rect.width-17-controlWidth-inset-6)+'px';const line=clock.getBoundingClientRect();controls.style.top=(line.top-bounds.top+(line.height-controlHeight)/2)+'px';}
   const modeButton=document.createElement('button');modeButton.type='button';modeButton.className='okti-route-badge';modeButton.innerHTML=svg(mode);
   const displayMinutes=ready?Math.round(state.minutes):0,duration=document.createElement('button');duration.type='button';duration.className='okti-route-duration';duration.textContent=layout==='compact'&&ready&&displayMinutes>=60?Math.floor(displayMinutes/60)+':'+String(displayMinutes%60).padStart(2,'0'):label;
   for(const button of [modeButton,duration]){button.dataset.destinationEventId=String(b.task.id);button.dataset.risk=risk;button.dataset.routeMode=mode;button.dataset.routeDuration=label;button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-expanded','false');button.setAttribute('aria-label',names[mode]+', '+label+'. Dojazd z '+a.task.title+' do '+b.task.title+'. '+(button===modeButton?'Zmień środek transportu':'Pokaż szczegóły dojazdu'));button.disabled=!!busy;button.onclick=event=>{event.stopPropagation();showModes(key,a.task,b.task,button)}}
   if(needsFix){
    const action=weather?.enabled?'Odśwież położenie telefonu':'Udostępnij położenie';
    for(const button of [modeButton,duration]){
     button.setAttribute('aria-label',action+'. Dojazd do '+b.task.title);
     button.onclick=event=>{event.stopPropagation();if(weather?.enabled)window.OktiLocalWeather.refresh(true,{freshGPS:true});else window.OktiPermissions?.open()};
    }
   }
   duration.setAttribute('aria-busy',String(busy));duration.title=state?.error?state.error:risk==='late'?'Za mało czasu na dojazd':risk==='tight'?'Mały zapas czasu':(a.task.deviceOrigin?'Dojazd z mojej lokalizacji':'Dojazd z poprzedniego wydarzenia');controls.append(modeButton,duration);timeline.append(controls);
   const copy=b.node.nextElementSibling;if(copy?.matches('.phone-event-title')){copy.classList.add('has-inline-route');copy.dataset.routeLayout=layout}
   if(!needsFix&&activeMenu?.dataset.routeKey===key){menuTrigger=activeMenu.routeTrigger?.classList.contains('okti-route-duration')?duration:modeButton;activeMenu.routeFrom=a.task;activeMenu.routeTo=b.task}if(!needsFix&&!state)setTimeout(()=>calculate(key,a.task,b.task,mode),0);
  }
  if(activeMenu){if(menuTrigger){updateMenu(activeMenu,menuTrigger);refreshFocus(activeMenu)}else closeMenu(false,true)}
 }
 window.renderPlannerRouteControls=draw;
 window.flushPlannerRouteLayout=()=>{closeMenu(false,true);draw()};
 window.OktiTravelRoutes={
  get:readRoute,
  mode(from,to){if(!from)from=tasks.filter(t=>t!==to&&t.date===to.date&&t.time&&t.time<to.time&&plannerLocation(t)).sort((a,b)=>a.time.localeCompare(b.time)).at(-1);const value=from?saved[pairKey(from,to)]:null;return value in icons?value:'drive'},
  async ensure(from,to,{mode='drive',origin}={}){if(!(mode in icons))mode='drive';return readRoute(from,to,mode)||calculate(pairKey(from,to),from,to,mode,origin)}
 };
 function queue(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&activeMenu){event.preventDefault();event.stopPropagation();closeMenu(true)}},true);
 document.addEventListener('scroll',event=>{if(!activeMenu||activeMenu.contains(event.target)||activeMenu.focusLayer?.contains(event.target))return;const own=activeMenu.anchorScroll;if(event.target===own?.element&&Math.abs(own.element.scrollTop-own.top)<1&&Math.abs(own.element.scrollLeft-own.left)<1)return;closeMenu()},true);
 document.addEventListener('pointerdown',event=>{if(activeMenu&&!activeMenu.contains(event.target)&&!activeMenu.routeControls?.contains(event.target)&&!event.target.closest?.('.okti-route-focus'))closeMenu(true)},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)closeMenu(false,true)});
 window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>{if(activeMenu&&!motionEnabled()){stopConnection(activeMenu);settleConnection(activeMenu)}});
 const observer=new MutationObserver(records=>{if(records.some(record=>record.target===$('taskList')||[...record.addedNodes].some(node=>node.classList?.contains('phone-timeline-scroll'))))queue()});observer.observe($('taskList'),{childList:true,subtree:true});
 window.addEventListener('okti-local-weather',queue);
 window.addEventListener('resize',()=>{closeMenu(false,true);queue()});window.visualViewport?.addEventListener('resize',()=>{closeMenu(false,true);queue()});if(typeof ResizeObserver==='function')new ResizeObserver(queue).observe($('taskList'));queue();
})();
