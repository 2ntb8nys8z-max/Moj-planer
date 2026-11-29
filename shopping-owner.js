'use strict';
const $ = id=>document.getElementById(id);
const data = window.parent.ownerPaperData;
const box='<svg class="box" viewBox="0 0 28 28" aria-hidden="true"><path stroke-width="1.4" d="M4 5.4 21.8 5l.3 18-18.6.5Z"/><path class="tick" pathLength="1" stroke-width="2.7" d="M6.8 14.6Q9 15.6 12.3 20.2Q15.3 14.8 18.7 10.7T25.2 4.1"/></svg>';
let lists=[], active=0, busy=false, refreshing=false, changeVersion=0, toastTimer;
const card=()=>lists[active];
const node=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
function notice(txt){$('notice').textContent=txt;$('notice').className='on';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').className='',4800);}
function close(){if($('panel').open)$('panel').close();}
function panel(title){$('body').onchange=null;$('dialogTitle').textContent=title;$('body').replaceChildren();if(!$('panel').open)$('panel').showModal();return $('body');}
function action(label,fn,{sub='',tail='',danger=false}={}){
  const b=node('button',undefined,'choice'+(danger?' danger':'')),t=node('span',label);
  if(sub)t.append(node('small',sub));b.append(t);if(tail)b.append(node('span',tail));b.onclick=fn;$('body').append(b);return b;
}
function peopleLabel(c){
  if(c.private)return 'Lista prywatna';
  const names=(c.members||[]).filter(p=>!p.revoked).map(p=>p.nick);
  return names.length?'Razem kupują: '+new Intl.ListFormat('pl').format(['Robert',...names]):'Lista wspólna · Robert';
}
async function run(fn){
  if(busy)return;
  changeVersion++;busy=true;document.body.setAttribute('aria-busy','true');
  try{await fn();}catch(error){notice(error.message||'Nie udało się zapisać zmiany.');}
  finally{busy=false;document.body.removeAttribute('aria-busy');}
}
function update(next){
  const id=card()?.id,order=stackOrder.map(i=>lists[i]?.id);
  const tilt=new Map(lists.filter(c=>c.tilt!==undefined).map(c=>[c.id,c.tilt]));
  lists=next;
  for(const c of lists)if(tilt.has(c.id))c.tilt=tilt.get(c.id);
  active=Math.max(0,lists.findIndex(c=>c.id===id));
  const indices=order.map(key=>lists.findIndex(c=>c.id===key)).filter(i=>i>=0);
  stackOrder=[...new Set([...indices,...lists.map((_,i)=>i)])];
}
async function reload(){
  update(await data.list());render();layers();
}
async function mutate(change){
  const id=card().id;
  await data.change(id,change);
  close();await reload();
}
// Use paper coordinates so scrolling or the sheet's resting angle does not
// change the distance that neighboring rows have to travel.
function paperPositions() {
  const positions = new Map();
  for (const el of document.querySelectorAll('#rows .row, #bought .row, #boughtLabel')) {
    if (!el.getClientRects().length) continue;
    let top = 0;
    for (let ancestor = el; ancestor; ancestor = ancestor.offsetParent) top += ancestor.offsetTop;
    positions.set(el.dataset.rowId ?? el.id, {el, top});
  }
  return positions;
}

function moveNeighbors(previous, destination, duration) {
  const animations = [];
  for (const [id, {el, top}] of paperPositions()) {
    const before = previous.get(id);
    if (!before || el === destination || top === before.top) continue;
    animations.push(el.animate([
      {transform: 'translateY(' + (before.top - top) + 'px)'},
      {transform: 'translateY(0)'}
    ], {duration, easing: 'cubic-bezier(.42, 0, .58, 1)'}).finished.catch(() => {}));
  }
  return Promise.all(animations);
}

async function markItem(c,item,button){
  const restoring=item.done;
  const ink=shoppingInk.draw(button,restoring);
  try{
    const targetId=await data.change(c.id,{type:'mark',id:item.id,done:!restoring,fingerprint:item.fingerprint});
    await ink;
    if(card().id!==c.id||!button.isConnected)return;
    const start=shoppingInk.capture(button.querySelector('.name'));
    const previous=reducedMotion.matches ? null : paperPositions();
    await reload();
    if(card().id!==c.id)return;
    const rows=$(restoring?'rows':'bought');
    const dest=[...rows.children].find(row=>row.dataset.rowId===(targetId||item.id));
    if(!dest)return;
    const folded=!restoring&&!$('finished').open;
    const target=folded?$('boughtLabel'):dest.querySelector('.name');
    const duration=restoring?470:780;
    await Promise.all([
      previous && moveNeighbors(previous,dest,duration),
      shoppingInk.fly(start,target,folded?target:dest,restoring,$('paperContent'),duration)
    ]);
  }finally{
    button.classList.remove('is-marking','is-unmarking');
  }
}
function render(){
  data.activate(card().id);
  paintList(card(),$,true);
}
function paintList(c,field,interactive){
  const rows=field('rows'),bought=field('bought');
  // Covered sheets only need ink for the visible portion of each section.
  const visibleRows=Math.ceil(innerHeight/44)+1;
  const hadPurchases=bought.childElementCount>0;
  const hadPending=!!rows.querySelector('.row');
  field('title').textContent=c.title;field('people').textContent=peopleLabel(c);field('people').disabled=!!(c.private||c.archived||c.loading);
  field('add').disabled=field('share').disabled=!!c.loading;
  rows.replaceChildren();bought.replaceChildren();let count=0;
  for(const item of c.items){
    const destination=item.done?bought:rows;
    if(item.done)count++;
    if(!interactive && destination.childElementCount>=visibleRows)continue;
    const b=node('button',undefined,'row'+(item.done?' done':''));
    b.innerHTML=box;b.append(node('span',item.text,'name'));b.setAttribute('aria-pressed',String(item.done));
    b.disabled=c.archived||(item.done&&item.canUndo===false);
    if(!c.private){
      const author=item.authorName||(!c.shared?'Robert':'');
      if(author){
        const sig=node('span','('+author+')','sig');sig.title='Dodaje '+author;b.append(sig);
      }
      if(item.done){
        const buyer=item.by||(!c.shared?'Robert':'');
        if(buyer){const sig=node('span','('+buyer+')','sig buyer');sig.title='Kupuje '+buyer;b.append(sig);}
      }
    }
    b.dataset.rowId=item.id;
    if(interactive)b.onclick=()=>run(()=>markItem(c,item,b));
    destination.append(b);
  }
  if(c.error || !c.items.length)rows.append(node('p',c.error||(c.loading?'Wczytywanie listy…':'Lista jest pusta.'),'blank'));
  // Rows to buy come first in the same scroll area. Purchases use the space
  // below them, including when the title or an individual row wraps.
  const finished=field('finished');
  if(!count)finished.open=false;
  else if(!hadPurchases || (hadPending && count===c.items.length))finished.open=true;
  field('boughtLabel').textContent='Kupione ('+count+')';field('foot').hidden=!!c.archived;field('closed').hidden=!c.archived;
}
const deck = $('deck');
const sheet = $('sheet');
const emptyPaper = sheet.cloneNode(true);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let motion = [];
let transitionNumber = 0;
let stackOrder = lists.map((_, index) => index);
// Each list keeps its own resting angle when it changes position in the pile.
const restingAngles = [-0.7, 1.6, -1.9, 0.95, -1.35, 1.85];
function restingAngle(index) {
  return lists[index].tilt ?? restingAngles[index % restingAngles.length];
}

function paperPose(index, depth = 0) {
  const x = 7 * depth + [0, -2, 2, -1, 1][index % 5];
  const y = 9 * depth + [0, 1, -1][index % 3];
  return `translate(${x}px,${y}px) rotate(${restingAngle(index)}deg)`;
}

function settle() {
  ++transitionNumber;
  for (const animation of motion) animation.cancel();
  motion = [];
  for(const surface of deck.querySelectorAll('.arriving,.departing'))surface.remove();
  deck.inert = false;
  if(card()?.legacy)queueMicrotask(refresh);
}

function layers() {
  // An archived sheet is read on its own, outside the stack of active cards.
  stackOrder = [active, ...stackOrder.filter(index => index !== active)];
  const underneath = card().archived ? [] : stackOrder.slice(1).filter(index => !lists[index].archived);
  const count = underneath.length;
  const fan = count ? Math.min(1, 2 / count) : 0;
  sheet.style.transform = paperPose(active);
  sheet.classList.toggle('turnable',count>0);
  $('cornerGrip').hidden = count === 0;
  $('rightCornerGrip').hidden = count === 0;
  $('underlays').replaceChildren();
  for (let depth=count; depth>0; depth--) {
    const distance = depth * fan;
    const index = underneath[depth-1];
    const layer = takeSnapshot(emptyPaper);
    layer.classList.replace('departing','underlay');
    paintList(lists[index],id=>layer.querySelector('.snapshot-'+id),false);
    layer.dataset.listIndex = index;
    layer.style.transform = paperPose(index, distance);
    layer.style.setProperty('--paper-shade', Math.max(.81, .97-.037*distance));
    $('underlays').append(layer);
  }
  $('choose').setAttribute('aria-label','Wybierz listę. Otwarte listy: '+lists.filter(c => !c.archived).length);
}

function move(element, frames, duration, delay=0) {
  const animation = element.animate(frames, {duration,delay,fill:'both',easing:'cubic-bezier(.23,.74,.24,1)'});
  motion.push(animation);
  return animation;
}

async function whenSettled(number) {
  await Promise.allSettled(motion.map(a => a.finished));
  if (number === transitionNumber) settle();
}

const arrivalDuration=860;

function arrivalPath(element,target='translate(0px,0px)') {
  const distance=pageTravelDistance(element.offsetWidth);
  return [
    {transform:'translate('+(-distance)+'px,-14px) rotate(-3deg) '+target,easing:'cubic-bezier(.24,.50,.48,.91)'},
    {transform:'translate(-16px,-4px) rotate(-.8deg) '+target,offset:.62,easing:'ease-out'},
    {transform:'translate(3px,0) rotate(.18deg) '+target,offset:.84,easing:'ease-in-out'},
    {transform:target}
  ];
}

function liftIncomingEdge(layer,lift,frames) {
  const onTop=layer===sheet;
  const target=layer.style.transform;
  // On opening, the deck supplies all travel. Only a newly created list flies on its own.
  frames ??= [{transform:target},{transform:target}];
  const paper=takeSnapshot(layer);
  layer.before(paper);
  if(onTop)paper.querySelector('.paper-content').scrollTop=$('paperContent').scrollTop;
  const tone=onTop ? '' : 'brightness('+layer.style.getPropertyValue('--paper-shade')+') ';
  motion.push(...makePageTurn(paper,target,arrivalDuration,1,{arrival:{frames,lift,onTop,tone}}));
  motion.push(layer.animate(frames.map(frame=>({...frame,opacity:0})),{duration:arrivalDuration,fill:'both'}));
}

function arrive() {
  layers();
  if (reducedMotion.matches || typeof sheet.animate !== 'function') return;
  motion.push(deck.animate(arrivalPath(deck),{duration:arrivalDuration,fill:'both'}));
  const lower=$('underlays').children;
  if(lower.length>=2)liftIncomingEdge(lower[lower.length-2],1.76);
  liftIncomingEdge(sheet,2.16);
  whenSettled(transitionNumber);
}

function takeSnapshot(source=sheet) {
  const copy = source.cloneNode(true);
  copy.classList.remove('underlay');
  copy.removeAttribute('id');
  copy.classList.add('departing');
  copy.setAttribute('aria-hidden','true');
  copy.inert = true;
  for (const child of copy.querySelectorAll('[id]')) {
    child.classList.add('snapshot-'+child.id);
    child.removeAttribute('id');
  }
  return copy;
}

function select(index, placingNew=false, interactive=false, direction=1) {
  close();
  if (index === active) return;
  settle();
  const number = transitionNumber;
  const animate = !reducedMotion.matches && typeof sheet.animate === 'function';
  const oldIndex = active;
  const startingPose = sheet.style.transform;
  const raisedFrom = $('underlays').querySelector('[data-list-index="'+index+'"]')?.style.transform;
  if (placingNew && Math.sign(restingAngle(index)) === Math.sign(restingAngle(active))) {
    lists[index].tilt = -restingAngle(index);
  }
  const previous = animate ? takeSnapshot() : null;
  if(interactive)previous?.classList.remove('held-corner');
  sheet.classList.remove('held-corner');
  const content = $('paperContent');
  const previousScroll = content.scrollTop;
  const wasExpanded = $('finished').open;
  const previousOrder = stackOrder;
  active = index;
  $('finished').open = true;
  render();
  layers();
  content.scrollTop = 0;
  window.scrollTo(0,0);
  if (!animate) return;
  deck.append(previous);
  previous.querySelector('.paper-content').scrollTop = previousScroll;
  deck.inert = true;
  const target = sheet.style.transform;
  if (placingNew) {
    const tucked = $('underlays').querySelector('[data-list-index="'+oldIndex+'"]')?.style.transform || startingPose;
    previous.classList.add('under-new');
    move(previous,[{transform:startingPose},{transform:tucked}],510);
    liftIncomingEdge(sheet,2.16,arrivalPath(sheet,target));
  } else {
    const duration = 1470;
    const landing=move(sheet,[{transform:raisedFrom || target},{transform:target}],duration);
    const [slide,...curl]=makePageTurn(previous,startingPose,duration,direction,{swipe:interactive});
    motion.push(slide,...curl);
    if (interactive) {
      const travel=[landing,slide];
      for (const animation of motion) {
        animation.pause();
        animation.currentTime=0;
      }
      return {
        drag(progress) {
          for(const animation of travel)animation.currentTime=progress*duration;
        },
        bend(amount) {
          for(const animation of curl)animation.currentTime=amount*duration;
        },
        async release(commit,speed=0) {
          // Retain the last bend on the way out. On cancellation flatten it as the paper returns.
          if (commit || slide.currentTime>0) {
            const rate=commit ? 1.65+Math.min(1.6,speed) : -2.2;
            if(!commit && curl[0].currentTime>0){
              const returnTime=Math.max(1,slide.currentTime/Math.abs(rate));
              const flattenRate=-curl[0].currentTime/returnTime;
              for(const animation of curl){animation.playbackRate=flattenRate;animation.play();}
            }
            for(const animation of travel){animation.playbackRate=rate;animation.play();}
            await Promise.allSettled(travel.map(animation=>animation.finished));
          }
          if (number !== transitionNumber) return;
          if (!commit) {
            active = oldIndex;
            stackOrder = previousOrder;
            render();
            layers();
            $('finished').open = wasExpanded;
            content.scrollTop = previousScroll;
          }
          settle();
        }
      };
    }
  }
  whenSettled(number);
}

const holdDelay=350;
const holdSlop=9;
let pull=null;
let suppressTap=false;

function finishPull(commit=false) {
  const ending=pull;
  if (!ending) return;
  pull=null;
  clearTimeout(ending.timer);
  cancelAnimationFrame(ending.frame);
  sheet.classList.remove('held-corner');
  if (document.body.hasPointerCapture(ending.id)) document.body.releasePointerCapture(ending.id);
  if (ending.turn) ending.turn.release(commit,Math.abs(recentSpeed(ending)));
  else if (commit) select(ending.next);
}

function startPull(event) {
  if (pull || deck.inert || !event.isPrimary || event.button!==0) return;
  if (event.target.closest('nav,footer,summary,button:not(.row),a,input,textarea,select')) return;
  const openLists=lists.filter(list=>!list.archived);
  const current=openLists.indexOf(card());
  if (current<0 || openLists.length<2) return;

  const grip=event.target.closest('.corner-grip');
  const direction=grip?.id==='rightCornerGrip' ? -1 : 1;
  const neighbor=offset=>lists.indexOf(openLists[(current+offset+openLists.length)%openLists.length]);
  const gesture={id:event.pointerId,x:event.clientX,y:event.clientY,mode:grip?'corner':'waiting',
    direction:grip?direction:0,neighbor,next:neighbor(direction),distance:pageTravelDistance(sheet.offsetWidth),
    threshold:Math.min(86,Math.max(48,sheet.clientWidth*.17)),progress:0,turn:null,
    lastX:event.clientX,lastTime:event.timeStamp,movedAt:performance.now(),velocity:0,frame:0};
  pull=gesture;
  if(grip){
    event.preventDefault();
    document.body.setPointerCapture(gesture.id);
  }
  gesture.timer=setTimeout(()=>{
    if(pull!==gesture || gesture.turn || deck.inert)return;
    armSwipe(gesture);
    sheet.classList.add('held-corner');
  },holdDelay);
}

function armSwipe(gesture){
  gesture.mode='swipe';
  gesture.direction=0;
  suppressTap=true;
  document.body.setPointerCapture(gesture.id);
}

function sampleSpeed(gesture,event){
  const dx=event.clientX-gesture.lastX;
  if(!dx)return;
  const dt=Math.max(1,event.timeStamp-gesture.lastTime);
  // px/ms, smoothed over time so the response is similar on 60 and 120 Hz screens.
  const sample=Math.max(-3,Math.min(3,dx/Math.max(8,dt)));
  gesture.velocity+=(sample-gesture.velocity)*(1-Math.exp(-dt/38));
  gesture.lastX=event.clientX;
  gesture.lastTime=event.timeStamp;
  gesture.movedAt=performance.now();
}

function recentSpeed(gesture){
  const idle=Math.max(0,performance.now()-gesture.movedAt-45);
  return gesture.velocity*Math.exp(-idle/65);
}

function updateBend(gesture){
  cancelAnimationFrame(gesture.frame);
  const speed=Math.abs(recentSpeed(gesture));
  const u=Math.max(0,Math.min(1,(speed-.16)/.95));
  const start=Math.min(1,gesture.progress*gesture.distance/30);
  gesture.turn.bend(start*u*u*(3-2*u));
  if(u>0)gesture.frame=requestAnimationFrame(()=>updateBend(gesture));
}

function trackPull(event) {
  const gesture=pull;
  if(!gesture || event.pointerId!==gesture.id)return;
  const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
  const horizontal=Math.abs(dx),vertical=Math.abs(dy);
  for(const sample of event.getCoalescedEvents?.() || [])sampleSpeed(gesture,sample);
  sampleSpeed(gesture,event);
  if(Math.hypot(dx,dy)>holdSlop){
    clearTimeout(gesture.timer);
    if(gesture.mode==='waiting'){
      if(horizontal<vertical*1.35){suppressTap=true;finishPull();return;}
      armSwipe(gesture);
    }
  }
  if(gesture.mode==='waiting')return;
  if(gesture.mode==='swipe'){
    if(!gesture.direction && (horizontal<5 || horizontal<vertical*.9))return;
    const direction=Math.sign(dx);
    if(direction!==gesture.direction && horizontal>5){
      // Crossing the starting point exposes the neighbor on the other side.
      if(gesture.turn){
        cancelAnimationFrame(gesture.frame);
        gesture.turn.drag(0);
        gesture.turn.release(false);
        gesture.turn=null;
      }
      gesture.direction=direction;
      gesture.next=gesture.neighbor(direction);
    }
  }
  const travel=gesture.mode==='corner' ? .82*gesture.direction*dx-.57*dy : gesture.direction*dx;
  gesture.progress=Math.max(0,Math.min(.99,travel/gesture.distance));
  if(!gesture.turn && travel>5 && !reducedMotion.matches && typeof sheet.animate==='function'){
    gesture.turn=select(gesture.next,false,true,gesture.direction);
  }
  if(gesture.turn){
    gesture.turn.drag(gesture.progress);
    updateBend(gesture);
  }
}

sheet.addEventListener('pointerdown',startPull);
window.addEventListener('pointermove',trackPull);
window.addEventListener('pointerup',event=>{
  if (pull?.id!==event.pointerId) return;
  trackPull(event);
  if(pull){
    const distance=pull.progress*pull.distance;
    const flick=distance>=38 && recentSpeed(pull)*pull.direction>.85;
    finishPull(distance>=pull.threshold || flick);
  }
});
window.addEventListener('pointercancel',event=>{if(pull?.id===event.pointerId)finishPull()});
document.body.addEventListener('lostpointercapture',event=>{
  if(event.target===document.body && pull?.id===event.pointerId)finishPull();
});
window.addEventListener('blur',()=>finishPull());
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishPull()});
document.addEventListener('pointerdown',event=>{
  if(event.isPrimary)suppressTap=false;
  else finishPull();
},true);
document.addEventListener('click',event=>{
  if (suppressTap && event.detail!==0) {
    suppressTap=false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
},true);
document.addEventListener('contextmenu',event=>{
  if(pull && (pull.mode==='swipe' || sheet.contains(event.target)))event.preventDefault();
});
sheet.addEventListener('touchmove',event=>{
  if(pull?.mode==='swipe' && event.touches.length===1 && event.cancelable)event.preventDefault();
},{passive:false});

function choose(archived=false){
  panel(archived?'Archiwum':'Wybierz listę');
  if(archived&&!lists.some(c=>c.archived))$('body').append(node('p','Archiwum jest puste.','note'));
  lists.forEach((c,i)=>{
    if(!!c.archived!==archived)return;
    action(c.title,()=>select(i),{sub:c.private?'Prywatna':c.archived?'Zamknięta':c.legacy&&c.title!=='Dotychczasowa lista wspólna'?'Dotychczasowa lista wspólna':peopleLabel(c),tail:i===active?'✓':''});
  });
  if(archived){action('Wybierz listę',()=>choose());return;}
  action('＋ Nowa lista wspólna',create);
  action('Archiwum',()=>choose(true));
}
function form(title,label,initial,accept,max,onSubmit){
  panel(title);
  const f=node('form'),wrap=node('div',undefined,'formline'),input=node('input');
  input.placeholder=label;input.setAttribute('aria-label',label);input.value=initial;input.required=true;input.maxLength=max;
  wrap.append(input);f.append(wrap);const ok=node('button',accept,'choice');ok.type='submit';f.append(ok);$('body').append(f);
  f.onsubmit=e=>{e.preventDefault();const value=input.value.trim();if(value)run(()=>onSubmit(value));};input.focus();
}
function create(){
  form('Nowa lista wspólna','Nazwa listy','','Dalej',80,title=>{
    const choices=data.choices(),selected=new Set();
    panel('Skopiować produkty?');
    for(const item of choices){
      const label=node('label',undefined,'check'),cb=node('input');cb.type='checkbox';
      cb.onchange=()=>cb.checked?selected.add(item):selected.delete(item);
      label.append(cb,node('span',item.text+(item.source?' · '+item.source:'')+(item.done?' · kupione':'')));$('body').append(label);
    }
    async function finish(items){
      const id=await data.create(title,items);
      update(await data.list());select(lists.findIndex(c=>c.id===id),true);
    }
    if(choices.length){
      const copy=action('Utwórz z zaznaczonymi',()=>run(()=>finish([...selected])));copy.disabled=true;
      $('body').onchange=()=>{copy.disabled=!selected.size;};
    }
    action('Utwórz pustą listę',()=>run(()=>finish([])));
  });
}
function share(){
  if(!card().private){run(()=>data.controls(card().id,'share'));return;}
  panel('Udostępnij zakupy');
  $('body').append(node('p','Utwórz wspólną kartkę i wybierz, które produkty chcesz skopiować.','note'));
  action('Utwórz listę wspólną',create);
}
function members(){
  const c=card();
  if(c.shared){run(()=>data.controls(c.id,'members'));return;}
  panel('Uczestnicy');$('body').append(node('p','Robert · właściciel','note'));action('Zaproś osoby',share);
}
function more(){
  const c=card();panel('Opcje listy');
  if(c.archived){action('Wybierz listę',()=>choose());return;}
  action('Zmień nazwę',()=>form('Zmień nazwę','Nazwa listy',c.title,'Zapisz',80,title=>mutate({type:'rename',title})));
  if(!c.private)action('Uczestnicy',members);
  action('Usuń produkt',()=>{
    panel('Usuń produkt');if(!c.items.length)$('body').append(node('p','Lista jest pusta.','note'));
    for(const item of c.items)action(item.text,()=>run(()=>mutate({type:'remove',id:item.id,fingerprint:item.fingerprint})));
  });
  if(c.private)action('Zestawienie list źródłowych',()=>data.source());
  else if(!c.legacy)action('Zamknij listę',()=>{
    panel('Zamknąć listę?');
    $('body').append(node('p','Zakupy i podpisy trafią do archiwum. Zaproszenia wygasną, a uczestnicy zakończą zakupy na tej liście.','note'));
    action('Zamknij i przenieś do archiwum',()=>run(async()=>{
      await data.change(c.id,{type:'archive'});update(await data.list());select(0);notice('Kartka przeniesiona do archiwum.');
    }));
    action('Wróć do kartki',close);
  },{danger:true});
}
async function refresh(){
  if(refreshing||busy||!card()||document.hidden||deck.inert||pull||$('panel').open)return;
  const before=JSON.stringify(lists,(key,value)=>key==='tilt'?undefined:value);
  const id=card().id,version=changeVersion;
  refreshing=true;
  try{
    if(card().shared&&!card().legacy&&!card().archived)await data.refresh(id);
    const fresh=await data.list();
    if(version===changeVersion&&!busy&&!pull&&!deck.inert&&!$('panel').open&&card().id===id&&JSON.stringify(fresh)!==before){
      const old=card().members||[];
      update(fresh);render();layers();
      const joined=(card().members||[]).find(m=>!old.some(prior=>prior.id===m.id));
      if(joined)notice(joined.nick+' dołącza do zakupów.');
    }
  }catch{if(card()?.shared)notice('Brak połączenia. Spróbuję ponownie.');}
  finally{refreshing=false;}
}
window.addEventListener('legacy-shopping-updated',()=>{if(card()?.legacy)refresh();});
$('choose').onclick=()=>choose();$('more').onclick=more;$('people').onclick=members;
$('share').onclick=share;$('exit').onclick=()=>data.close();$('add').onclick=()=>form('Dodaj produkt','Nazwa produktu','','Dodaj',160,text=>mutate({type:'add',id:crypto.randomUUID(),text}));
$('dismiss').onclick=close;$('panel').addEventListener('click',e=>{if(e.target===$('panel'))close();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('panel').open){e.preventDefault();data.close();}});
async function start(){
  try{
    update(await data.list());
    active=Math.max(0,lists.findIndex(c=>c.id===window.frameElement.dataset.initialId));
    render();arrive();sheet.focus({preventScroll:true});
    setInterval(refresh,4000);if(card().shared)refresh();
  } catch {
    panel('Nie udało się wczytać kartek');
    action('Spróbuj ponownie',()=>{close();start();});
    if(data)action('Otwórz zestawienie zakupów',()=>data.source());
  }
}
start();
