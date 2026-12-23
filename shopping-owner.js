'use strict';
const $ = id=>document.getElementById(id);
const data = window.parent.ownerPaperData;
const box='<svg class="box" viewBox="0 0 28 28" aria-hidden="true"><path stroke-width="1.4" d="M4 5.4 21.8 5l.3 18-18.6.5Z"/><path class="tick" pathLength="1" stroke-width="2.7" d="M6.8 14.6Q9 15.6 12.3 20.2Q15.3 14.8 18.7 10.7T25.2 4.1"/></svg>';
let lists=[], active=0, busy=false, changeVersion=0, toastTimer;
const card=()=>lists[active];
let noteCloseTimer, renderedListId, purchaseMode='empty';
let bulkCardId=null,bulkPurchasedWasOpen=false;const bulkChosen=new Set();
const purchasedSection=$('finished'), purchasedHeading=$('boughtLabel');
let purchasedMotion=null,purchasedTarget=purchasedSection.open;
function setPurchasedOpen(open,animate=true){
  const content=$('bought');
  const style=getComputedStyle(content);
  const height=purchasedSection.open?(parseFloat(style.height)||content.offsetHeight):0;
  const opacity=purchasedSection.open?Number(style.opacity):0;
  purchasedTarget=open;
  purchasedHeading.setAttribute('aria-expanded',String(open));
  if(!open&&content.contains(document.activeElement))purchasedHeading.focus({preventScroll:true});
  if(purchasedMotion){purchasedMotion.cancel();purchasedMotion=null;}
  const clean=()=>{
    content.style.removeProperty('overflow');
    content.inert=!open;
  };
  if(!animate||matchMedia('(prefers-reduced-motion: reduce)').matches||!content.animate||purchasedSection.hidden){
    purchasedSection.open=open;clean();return;
  }
  purchasedSection.open=true;
  content.style.overflow='hidden';
  content.inert=!open;
  const motion=content.animate([
    {height:height+'px',opacity},
    {height:(open?content.scrollHeight:0)+'px',opacity:open?1:0}
  ],{duration:300,easing:'cubic-bezier(.22,.61,.36,1)',fill:'both'});
  purchasedMotion=motion;
  motion.finished.then(()=>{
    if(purchasedMotion!==motion)return;
    purchasedSection.open=open;
    motion.cancel();purchasedMotion=null;clean();
  }).catch(()=>{});
}
function syncPurchaseMode(c){
  const count=c.items.filter(item=>item.done).length;
  const mode=!count?'empty':count===c.items.length?'complete':'mixed';
  if(renderedListId===c.id&&purchaseMode===mode)return;
  const sameList=renderedListId===c.id;
  renderedListId=c.id;
  purchaseMode=mode;
  purchasedHeading.toggleAttribute('data-always-open',mode==='complete');
  if(mode==='complete')purchasedHeading.setAttribute('aria-disabled','true');
  else purchasedHeading.removeAttribute('aria-disabled');
  setPurchasedOpen(mode!=='empty',sameList);
}
purchasedHeading.addEventListener('click',event=>{
  event.preventDefault();
  if(purchaseMode!=='complete')setPurchasedOpen(!purchasedTarget);
});
const node=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
function notice(txt,duration=4800){$('notice').textContent=txt;$('notice').className='on';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').className='',duration);}
function close(){if($('panel').open)$('panel').close();}
function panel(title){closeNotePreview();$('body').onchange=null;$('dialogTitle').textContent=title;$('body').replaceChildren();if(!$('panel').open)$('panel').showModal();return $('body');}
function action(label,fn,{sub='',tail='',danger=false}={}){
  const b=node('button',undefined,'choice'+(danger?' danger':'')),t=node('span',label);
  if(sub)t.append(node('small',sub));b.append(t);if(tail)b.append(node('span',tail));b.onclick=fn;$('body').append(b);return b;
}
function setNoteOpen(...args){return ShoppingPeopleNote.setOpen(...args);}
function closeNotePreview(animate=false){
  clearTimeout(noteCloseTimer);
  const note=$('noteMount').firstElementChild;
  if(note.dataset.open==='true')setNoteOpen(note,false,animate);
}
function scheduleNoteClose(){
  clearTimeout(noteCloseTimer);
  noteCloseTimer=setTimeout(()=>closeNotePreview(true),2500);
}
function paintPeople(c,field){
  const mount=field('noteMount'),note=mount.firstElementChild;
  const shared=!!c.shared;
  // A delivered invitation establishes this layout before participant data
  // arrives, including on covered sheets. Prepared or cancelled shares do not.
  const showNote=shared && (c.hadGuests || c.members?.length>0 || (!c.archived && (c.waiting || c.invitationShared || c.legacy)));
  if(field===$ && (!showNote || note.dataset.listId!==c.id))clearTimeout(noteCloseTimer);
  mount.hidden=!showNote;
  mount.closest('header').classList.toggle('is-shared',!!showNote);
  field('pendingHeading').hidden=!shared;
  if(!showNote){delete note.dataset.listId;setNoteOpen(note,false,false,true);return;}
  ShoppingPeopleNote.render(note,c);
}
async function run(fn,reportError=notice){
  if(busy)return false;
  changeVersion++;busy=true;document.body.setAttribute('aria-busy','true');
  try{await fn();return true;}catch(error){reportError(error.message||'Nie udało się zapisać zmiany.');return false;}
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

// Repaint replaces every input. Queue identities and desired states, never old DOM nodes.
const marks=[];
async function queueMark(c,item,check){
  if(card()?.id!==c.id || (busy&&!marks.length)){check.checked=item.done;return;}
  if(marks.some(m=>m.list===c.id&&m.id===item.id&&m.from===item.done)){
    check.checked=!item.done;
    return;
  }
  marks.push({list:c.id,id:item.id,from:item.done});
  if(marks.length>1)return;
  try{
    while(marks.length){
      const op=marks[0],current=card();
      if(current?.id===op.list&&!current.archived&&!current.loading){
        const fresh=current.items.find(i=>i.id===op.id);
        const row=[...$(op.from?'bought':'rows').querySelectorAll('.row')].find(el=>el.dataset.rowId===op.id);
        if(row&&fresh&&fresh.done===op.from&&(!op.from||fresh.canUndo!==false)){
          const input=row.querySelector('input');
          input.checked=!op.from;
          if(!await run(()=>markItem(current,fresh,row)))input.checked=op.from;
        }
      }
      marks.shift();
    }
  }finally{marks.length=0;}
}
async function markItem(c,item,row){
  const restoring=item.done;
  if(!restoring&&c.items.filter(item=>!item.done).length===1)finale?.prime();
  const ink=shoppingInk.draw(row,restoring);
  try{
    const targetId=await data.change(c.id,{type:'mark',id:item.id,done:!restoring,fingerprint:item.fingerprint});
    await ink;
    if(card().id!==c.id||!row.isConnected)return;
    const start=shoppingInk.capture(row.querySelector('.name'));
    const previous=reducedMotion.matches ? null : paperPositions();
    finale?.hold(830);
    await reload();
    if(card().id!==c.id)return;
    const rows=$(restoring?'rows':'bought');
    const dest=[...rows.querySelectorAll('.row')].find(row=>row.dataset.rowId===(targetId||item.id));
    if(!dest)return;
    const folded=!restoring&&!$('finished').open;
    const target=folded?$('boughtLabel'):dest.querySelector('.name');
    const duration=restoring?470:780;
    await Promise.all([
      previous && moveNeighbors(previous,dest,duration),
      shoppingInk.fly(start,target,folded?target:dest,restoring,$('paperContent'),duration)
    ]);
  }finally{
    row.classList.remove('is-marking','is-unmarking');
  }
}
// The actual tapped switch supplies native feedback in WebKit. Other browsers
// can vibrate immediately when the hold is recognised or the action confirmed.
function pulse(...args){return ShoppingProductRemoval.pulse(...args);}
const {nativeRowTouch,touchLabel}=ShoppingProductRemoval;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const productRemoval=ShoppingProductRemoval.create({artwork:$('trashArtwork'),isBusy:()=>busy,run:fn=>run(fn),reducedMotion});
function hideProductBin(){productRemoval.hide();}
function revealProductBin(row){return productRemoval.reveal(row);}
function removeProduct(c,item,row,event){
 return productRemoval.remove(row,event,()=>data.change(c.id,{type:'remove',id:item.id,fingerprint:item.fingerprint}),reload,()=>card()?.id===c.id);
}
const finale=typeof ShoppingFinale==='undefined'?null:ShoppingFinale.create({
  scope:'owner',anchor:()=>$('foot'),
  ready:()=>!deck.inert&&!motion.length&&!swipe&&!$('panel').open
});
function render(){
  if(purchasedMotion)setPurchasedOpen(purchasedTarget,false);
  hideProductBin();
  data.activate(card().id);
  const c=card();
  if(bulkCardId!==c.id||c.archived||c.loading||c.error){bulkCardId=null;bulkChosen.clear();}
  for(const id of bulkChosen)if(!c.items.some(item=>item.id===id))bulkChosen.delete(id);
  $('sheet').classList.toggle('owner-bulk-mode',bulkCardId===c.id);
  paintList(c,$,true);
  syncPurchaseMode(c);
  if(bulkCardId===c.id&&c.items.some(item=>item.done))setPurchasedOpen(true,false);
  paintBulkControl(c,$,true);
  finale?.sync({id:c.id,rows:c.items,completion:c.completion,enabled:!c.loading&&!c.archived&&!c.error&&(!c.shared||c.legacy||c.completion!==undefined)});
}
function paintList(c,field,interactive){
  const rows=field('rows'),bought=field('bought'),selecting=interactive&&bulkCardId===c.id;
  // Covered sheets only need ink for the visible portion of each section.
  const visibleRows=Math.ceil(innerHeight/44)+1;
  field('editTitle').disabled=!!(c.archived||c.loading);
  // Drop the generic prefix of shared-list names on the paper only.
  const title=c.private ? c.title : c.title.replace(/^lista\s+(wspólna)\b/iu,(_,word)=>
    word[0].toLocaleUpperCase('pl')+word.slice(1));
  const paper=field('title').closest('.paper'),isMain=!!c.private,foot=field('foot'),bin=field('ownerBulkBin'),bulkPanel=field('ownerBulkPanel');
  paper.classList.toggle('private-main-paper',isMain);
  const logo=field('wordmark'),branded=isMain&&title==='Główna lista'&&(!logo.complete||!!logo.naturalWidth);
  logo.hidden=!branded;
  field('title').classList.toggle('is-wordmark-label',branded);
  field('createList').hidden=!isMain;
  field('createList').disabled=!!c.loading;
  field('share').hidden=isMain;
  const binMount=isMain?foot:field('pendingHeading').parentElement;
  if(bin.parentElement!==binMount){
    if(isMain)binMount.prepend(bin);else binMount.append(bin);
  }
  if(isMain&&bulkPanel.parentElement!==foot)foot.append(bulkPanel);
  else if(!isMain&&bulkPanel.parentElement===foot)binMount.after(bulkPanel);
  field('dateHeading').hidden=!(isMain&&c.items.some(item=>!item.done));
  field('title').textContent=title;
  paintPeople(c,field);
  field('add').disabled=field('share').disabled=!!c.loading;
  rows.replaceChildren();bought.replaceChildren();let count=0;
  for(const item of c.items){
    const destination=item.done?bought:rows;
    if(item.done)count++;
    if(!interactive && destination.childElementCount>=visibleRows)continue;
    const row=node('div',undefined,'row'+(item.done?' done':''));
    row.dataset.rowId=item.id;
    const square=node('span',undefined,'product-check');
    square.innerHTML=box;
    const check=node('input',undefined,'paper-action-touch');
    check.type='checkbox';check.setAttribute('switch','');check.setAttribute('role','checkbox');
    check.setAttribute('aria-label',item.text);check.checked=item.done;
    check.disabled=!interactive||c.archived||c.loading||(item.done&&item.canUndo===false);
    if(selecting){
      check.disabled=false;check.removeAttribute('switch');check.checked=bulkChosen.has(item.id);
      check.setAttribute('aria-label','Zaznacz do usunięcia: '+item.text);
      row.classList.toggle('bulk-picked',check.checked);
      check.onchange=()=>{
        if(busy){check.checked=bulkChosen.has(item.id);return;}
        check.checked?bulkChosen.add(item.id):bulkChosen.delete(item.id);
        row.classList.toggle('bulk-picked',check.checked);paintBulkControl(c,$,true);
      };
      row.onclick=e=>{if(!e.target.closest('.product-check')&&!busy)check.click();};
    }else if(interactive){
      check.onclick=e=>{if(busy&&!marks.length)e.preventDefault();};
      check.onchange=e=>{
        pulse(10,e);
        queueMark(c,item,check);
      };
    }
    square.append(check);
    const label=node('span',undefined,'product-label');
    label.append(node('span',item.text,'name'));row.append(square,label);
    if(isMain&&!item.done){
      const date=node(item.addedDate?'time':'span',item.addedDate?item.addedDate.slice(8,10)+'.'+item.addedDate.slice(5,7):'–','added-date');
      if(item.addedDate)date.dateTime=item.addedDate;
      else date.setAttribute('aria-label','Brak daty dodania');
      row.append(date);
    }
    if(!c.private){
      const buyer=ShoppingAttribution.buyerName(item,c.shared?'':'Robert');
      if(buyer){
        const signature=node('span',buyer,'sig buyer');
        signature.prepend(ShoppingAttribution.buyerIcon());
        signature.title='Zakup: '+buyer;row.append(signature);
      }
    }
    if(interactive && !c.archived && !c.loading){
      const wrap=node('div',undefined,'paper-product');
      if(check.disabled)wrap.tabIndex=0;
      wrap.append(row);destination.append(wrap);
      if(touchLabel&&!selecting){
        // Keep the finger on an empty label, away from selectable ink and form inputs.
        const surface=node('label',undefined,'paper-action-touch row-touch');
        surface.setAttribute('aria-hidden','true');
        wrap.append(surface);
      }
      wrap.onkeydown=e=>{
        if(!selecting&&!busy&&(e.key==='Delete'||(e.key==='F10'&&e.shiftKey))){
          e.preventDefault();revealProductBin(wrap).focus();
        }
      };
      wrap.removeProduct=event=>removeProduct(c,item,wrap,event);
    }else destination.append(row);
  }
  if(c.error || !c.items.length)rows.append(node('p',c.error||(c.loading?'Wczytywanie listy…':'Lista jest pusta.'),'blank'));
  // Rows to buy come first in the same scroll area. Purchases use the space
  // below them, including when the title or an individual row wraps.
  const finished=field('finished');
  if(!interactive)finished.open=count>0&&count===c.items.length;
  ShoppingSections.update({pendingHeading:field('pendingHeading'),pendingCount:field('pendingCount'),pendingRows:rows,finished,boughtLabel:field('boughtLabel')},c.items.length-count,count,interactive);field('foot').hidden=!!c.archived;field('closed').hidden=!c.archived;
  paintBulkControl(c,field,interactive);
}
function paintBulkControl(c,field,interactive){
  const button=field('ownerBulkBin'),panel=field('ownerBulkPanel'),badge=field('ownerBulkBadge');
  const opened=interactive&&bulkCardId===c.id;
  button.hidden=!!(c.archived||c.loading||c.error);
  button.setAttribute('aria-expanded',String(opened));
  button.setAttribute('aria-label',opened&&bulkChosen.size?'Usuń zaznaczone ('+bulkChosen.size+')':'Usuń produkty');
  badge.hidden=!opened||!bulkChosen.size;badge.textContent=opened?bulkChosen.size:'';
  panel.hidden=!opened;
  field('ownerBulkHint').textContent=opened&&bulkChosen.size?'Zaznaczone: '+bulkChosen.size+'. Stuknij kosz, żeby usunąć.':'Zaznacz produkty i stuknij kosz ponownie.';
}
function closeBulkSelect(){
  bulkCardId=null;bulkChosen.clear();
  render();setPurchasedOpen(bulkPurchasedWasOpen&&!!$('bought').childElementCount);
}
async function ownerNamesToBin(ids){
  if(reducedMotion.matches||typeof Element.prototype.animate!=='function')return;
  const bin=$('ownerBulkBin');
  const mouth=(bin.querySelector('[data-bin-mouth]')||bin).getBoundingClientRect();
  const scroll=$('paperContent').getBoundingClientRect();
  if(!mouth.width||!mouth.height)return;
  const flights=[];
  for(const row of document.querySelectorAll('#sheet .row[data-row-id]')){
    if(!ids.has(row.dataset.rowId))continue;
    const name=row.querySelector('.name'),r=name.getBoundingClientRect();
    if(!r.height||r.bottom<=scroll.top||r.top>=scroll.bottom)continue;
    const g=node('span',name.textContent,'owner-bulk-flight');const cs=getComputedStyle(name);
    g.setAttribute('aria-hidden','true');
    Object.assign(g.style,{top:r.top+'px',left:r.left+'px',width:r.width+'px',font:cs.font,color:cs.color});
    document.body.append(g);name.classList.add('owner-bulk-flight-source');
    const dx=mouth.x+mouth.width/2-r.x-r.width/2,dy=mouth.y+mouth.height/2-r.y-r.height/2;
    const flight=g.animate([
      {transform:'none'},
      {offset:.48,transform:`translate(${dx*.47}px,${dy*.47-13}px) rotate(4deg) scale(.72)`,opacity:1},
      {offset:.78,transform:`translate(${dx*.84}px,${dy*.84-8}px) rotate(9deg) scale(.35)`,opacity:.95},
      {transform:`translate(${dx}px,${dy}px) rotate(12deg) scale(.08)`,opacity:0}
    ],{duration:380,easing:'cubic-bezier(.36,.06,.63,.95)',fill:'forwards'});
    flights.push(flight.finished.catch(()=>{}).finally(()=>g.remove()));
  }
  await Promise.all(flights);
}
$('ownerBulkCancel').onclick=()=>{if(!busy){closeBulkSelect();$('ownerBulkBin').focus({preventScroll:true});}};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&bulkCardId&&!busy&&!$('panel').open){e.preventDefault();e.stopPropagation();$('ownerBulkCancel').click();}},true);
$('ownerBulkBin').onclick=event=>{
  const c=card();if(!c||busy||deck.inert||c.archived||c.loading||c.error)return;
  if(!c.items.length){notice('Lista jest pusta.');return;}
  if(bulkCardId!==c.id){bulkPurchasedWasOpen=purchasedSection.open;bulkCardId=c.id;bulkChosen.clear();render();return;}
  if(!bulkChosen.size){$('ownerBulkHint').textContent='Najpierw wybierz produkt do usunięcia.';return;}
  const chosen=c.items.filter(i=>bulkChosen.has(i.id)).map(({id,fingerprint})=>({id,fingerprint}));
  return run(async()=>{
    const removed=new Set();
    let failure;
    try{
      if(c.private||c.legacy){
        await data.change(c.id,{type:'remove-many',items:chosen});
        for(const item of chosen)removed.add(item.id);
      }else for(const item of chosen){
        await data.change(c.id,{type:'remove',...item});removed.add(item.id);
      }
    }catch(error){failure=error;}
    try{
      if(removed.size&&card()?.id===c.id){
        // A visual effect must not turn a saved deletion into a reported failure.
        try{await ownerNamesToBin(removed);pulse(10,event);}catch{}
      }
    }finally{
      bulkCardId=null;bulkChosen.clear();await reload();
      if(c.id===card()?.id){setPurchasedOpen(bulkPurchasedWasOpen&&!!$('bought').childElementCount);$('ownerBulkBin').focus({preventScroll:true});}
    }
    if(failure){
      if(!removed.size)throw failure;
      notice('Usunięto '+removed.size+' z '+chosen.length+'. '+failure.message);
    }else notice(chosen.length===1?'Usunięto 1 produkt.':'Usunięto produkty: '+chosen.length+'.');
  });
};
const deck = $('deck');
const sheet = $('sheet');
const emptyPaper = sheet.cloneNode(true);

let motion = [];
let clearCurvedEntry=null;
const entryPaperImages=new Map();
let transitionNumber = 0;
const queuedSwipes = [];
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
  clearCurvedEntry?.();clearCurvedEntry=null;
  ++transitionNumber;
  for (const animation of motion) animation.cancel();
  motion = [];
  for(const surface of deck.querySelectorAll('.arriving,.departing,.stack-fold'))surface.remove();
  deck.inert = false;
  deck.style.removeProperty('will-change');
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
}

function move(element, frames, duration, delay=0) {
  const animation = element.animate(frames, {duration,delay,fill:'both',easing:'cubic-bezier(.23,.74,.24,1)'});
  motion.push(animation);
  return animation;
}

function playPaperFlight(duration) {
  const flight = motion;
  for (const animation of flight) {
    animation.pause();
    animation.currentTime = 0;
  }
  // Start with a painted sheet. A late mobile frame must not skip the
  // entire reveal while the browser rasterizes the newly exposed paper.
  let lastFrame, elapsed = 0;
  function step(now) {
    if (motion !== flight) return;
    if (lastFrame !== undefined) {
      elapsed += Math.min(72,(now-lastFrame)*flight[0].playbackRate);
    }
    lastFrame = now;
    if (elapsed >= duration) {
      for (const animation of flight) animation.finish();
      return;
    }
    for (const animation of flight) animation.currentTime = elapsed;
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

async function whenSettled(number) {
  await Promise.allSettled(motion.map(a => a.finished));
  if (number !== transitionNumber) return;
  settle();
  const next = queuedSwipes.shift();
  if (next) turnBySwipe(next.direction,next.speed);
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
  frames ??= [{transform:target},{transform:target}];
  const paper=takeSnapshot(layer);
  const scrollTop=onTop ? $('paperContent').scrollTop : 0;
  if (!scrollTop) {
    // The flying face only shows the viewport. Avoid copying offscreen ink into every curved strip.
    const limit=Math.ceil(innerHeight/44)+1;
    for (const rows of paper.querySelectorAll('.snapshot-rows,.snapshot-bought')) {
      while (rows.childElementCount>limit) rows.lastElementChild.remove();
    }
  }
  layer.before(paper);
  if(scrollTop)paper.querySelector('.paper-content').scrollTop=scrollTop;
  const tone=onTop ? '' : 'brightness('+layer.style.getPropertyValue('--paper-shade')+') ';
  motion.push(...makePageTurn(paper,target,arrivalDuration,1,{arrival:{frames,lift,onTop,tone}}));
  motion.push(layer.animate(frames.map(frame=>({...frame,opacity:0})),{duration:arrivalDuration,fill:'both'}));
}

function curlStackEdge(layer){
  const fold=document.createElement('span');
  fold.className='stack-fold';
  fold.setAttribute('aria-hidden','true');
  layer.append(fold);
  const raised='translate3d(-2px,-3px,0) skewY(-19deg) scaleX(1)';
  motion.push(fold.animate([
    {transform:raised,opacity:1},
    {transform:raised,opacity:1,offset:.4,easing:'ease-in-out'},
    {transform:'translate3d(0,0,0) skewY(0deg) scaleX(.04)',opacity:0}
  ],{duration:arrivalDuration,fill:'both'}));
}

async function arrive() {
  layers();
  const frame=window.frameElement;
  if (reducedMotion.matches || typeof sheet.animate !== 'function') {
    frame.dataset.paperReady='';return;
  }
  deck.style.willChange='transform';
  clearCurvedEntry=shoppingCurvedEntry.begin(sheet,entryPaperImages,arrivalDuration,motion);
  const lower=$('underlays').children;
  if(lower.length>=2)curlStackEdge(lower[lower.length-2]);
  if(!clearCurvedEntry)curlStackEdge(sheet);
  const flight=motion;
  for(const animation of flight){animation.pause();animation.currentTime=0;}
  // Rasterize the real surfaces while they intersect the viewport. An entirely
  // offscreen first pose can defer that work until after the flight has begun.
  frame.dataset.paperWarming='';
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(motion!==flight || !frame.isConnected){
    if(frame.isConnected){frame.dataset.paperReady='';delete frame.dataset.paperWarming;}
    return;
  }
  const travel=deck.animate(arrivalPath(deck,'translateZ(0)'),{duration:arrivalDuration,fill:'both'});
  travel.pause();travel.currentTime=0;motion.push(travel);
  frame.dataset.paperReady='';delete frame.dataset.paperWarming;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(motion===flight)for(const animation of flight)animation.play();
  }));
  return whenSettled(transitionNumber);
}

function takeSnapshot(source=sheet) {
  const copy = source.cloneNode(true);
  copy.querySelector('.shopping-finale-stamp')?.remove();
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

function select(index, placingNew=false, direction=1, swipeSpeed=null) {
  hideProductBin();
  closeNotePreview();
  close();
  if (swipeSpeed === null) queuedSwipes.length = 0;
  if (index === active) return;
  settle();
  const number = transitionNumber;
  const animate = typeof sheet.animate === 'function' && (swipeSpeed !== null || !reducedMotion.matches);
  const oldIndex = active;
  const startingPose = sheet.style.transform;
  const raisedFrom = $('underlays').querySelector('[data-list-index="'+index+'"]')?.style.transform;
  if (placingNew && Math.sign(restingAngle(index)) === Math.sign(restingAngle(active))) {
    lists[index].tilt = -restingAngle(index);
  }
  const previous = animate ? takeSnapshot() : null;
  const content = $('paperContent');
  if (previous) {
    // Cover the stack before changing the title, rows and order underneath.
    deck.append(previous);
    previous.querySelector('.paper-content').scrollTop = content.scrollTop;
  }
  active = index;
  render();
  layers();
  content.scrollTop = 0;
  window.scrollTo(0,0);
  if (!animate) {if(card().shared)refresh();return;}
  deck.inert = true;
  const target = sheet.style.transform;
  if (reducedMotion.matches) {
    motion.push(previous.animate([{opacity:1},{opacity:0}],{duration:170,fill:'both'}));
  } else if (placingNew) {
    const tucked = $('underlays').querySelector('[data-list-index="'+oldIndex+'"]')?.style.transform || startingPose;
    previous.classList.add('under-new');
    move(previous,[{transform:startingPose},{transform:tucked}],510);
    liftIncomingEdge(sheet,2.16,arrivalPath(sheet,target));
  } else {
    const duration = swipeSpeed === null ? 1470 : 680;
    const curl = swipeSpeed === null ? 1 : Math.max(0,Math.min(1,(swipeSpeed-.16)/.95));
    move(sheet,[{transform:raisedFrom || target},{transform:target}],duration);
    motion.push(...makePageTurn(previous,startingPose,duration,direction,{curl,swipe:swipeSpeed !== null}));
    if (swipeSpeed !== null) playPaperFlight(duration);
  }
  const landed=whenSettled(number);
  if(card().shared)refresh(landed);
}

let swipe = null;
let suppressTap = false;

function clearSwipe() {
  const previous = swipe;
  clearTimeout(previous?.holdTimer);
  swipe = null;
  previous?.listeners?.abort();
  delete sheet.dataset.swipeEdge;
  delete sheet.dataset.swipeReady;
  if (previous?.source === 'pointer' && document.body.hasPointerCapture(previous.id)) {
    document.body.releasePointerCapture(previous.id);
  }
}

function cancelSwipe(){
  if(swipe?.held && !busy)hideProductBin();
  clearSwipe();
}

// Within a check square allow a small shift of the fingertip without
// starting a page turn. Once outside this radius, never convert a drag back to a tap.
const checkSlop=16;
function startSwipe(source,id,point,event) {
  if (!card() || card().archived || $('panel').open) return;
  if (event.target.closest('.paper-bin,.people-note,.owner-bulk-bin,.owner-bulk-panel')) return;
  if (event.target.closest('input:not(.paper-action-touch),textarea,select,[contenteditable="true"]')) return;
  if (swipe) clearSwipe();
  swipe = {source,id,onCheck:!!event.target.closest('.product-check'),x:point.clientX,y:point.clientY,time:event.timeStamp,horizontal:false,farthest:0,
    scrollTop:$('paperContent').scrollTop,threshold:(window.visualViewport?.width || window.innerWidth)/2};
  if(swipe.onCheck){
    const input=event.target.closest('.product-check').querySelector('input');
    if(input&&!input.disabled&&!bulkCardId&&!deck.inert)swipe.check=input;
  }
  const row=event.target.closest('.paper-product');
  if(row && !bulkCardId && !busy && !event.target.closest('.product-check')){
    swipe.holdTimer=setTimeout(()=>{
      if(!row.isConnected||busy||deck.inert)return;
      revealProductBin(row);
      swipe.held=true;
      productRemoval.armHold(row,event.target.closest('.row-touch'),event);
    },ShoppingProductRemoval.holdDelay);
  }
}

function readyToTurn(distance,vertical,time) {
  if (distance <= vertical) return false;
  if (distance > swipe.threshold) return true;
  // A deliberate flick can start in the middle of a row, where a half-screen
  // drag would run into the bezel. Slow drags and retractions keep their old boundary.
  return !swipe.crossedHalf && distance >= 72 && distance >= vertical*1.5 &&
    swipe.farthest-distance <= 12 && time-swipe.time <= 260;
}

function trackSwipe(point,time) {
  const dx = point.clientX - swipe.x;
  const distance = Math.abs(dx);
  const dy = Math.abs(point.clientY - swipe.y);
  if(swipe.check){
    if(Math.hypot(distance,dy)<=checkSlop && Math.abs($('paperContent').scrollTop-swipe.scrollTop)<=5)return;
    swipe.check=null;
    suppressTap=true;
  }
  if (Math.max(distance,dy)>8){clearTimeout(swipe.holdTimer);if(!busy)hideProductBin();}
  if (!swipe.horizontal) {
    if (Math.abs($('paperContent').scrollTop-swipe.scrollTop)>5 && dy>distance) {
      suppressTap = true;
      clearSwipe();
      return;
    }
    if (distance < 7 || distance <= dy) return;
    swipe.horizontal = true;
    suppressTap = true;
    if (swipe.source === 'pointer') document.body.setPointerCapture(swipe.id);
  }
  if (!sheet.classList.contains('turnable')) return;
  if (distance < 7) {
    delete sheet.dataset.swipeEdge;
    delete sheet.dataset.swipeReady;
    return;
  }
  const edge = dx > 0 ? 'right' : 'left';
  if (sheet.dataset.swipeEdge !== edge) sheet.dataset.swipeEdge = edge;
  swipe.farthest = Math.max(swipe.farthest,distance);
  if (distance > swipe.threshold && distance > dy) swipe.crossedHalf = true;
  const ready = readyToTurn(distance,dy,time);
  sheet.toggleAttribute('data-swipe-ready',ready);
}

function turnBySwipe(direction,speed) {
  const open = lists.filter(list => !list.archived);
  const current = open.indexOf(card());
  if (current < 0 || open.length < 2) return;
  if (deck.inert) {
    queuedSwipes.push({direction,speed});
    for (const animation of motion) animation.playbackRate = 1.35;
    return;
  }
  const next = open[(current + direction + open.length) % open.length];
  select(lists.indexOf(next),false,direction,speed);
}

function finishSwipe(point,event) {
  const {x,y,time,held,onCheck} = swipe;
  const dx = point.clientX - x;
  const dy = Math.abs(point.clientY - y);
  const distance = Math.abs(dx);
  const elapsed = event.timeStamp - time;
  if(swipe.check && Math.hypot(distance,dy)<=checkSlop &&
      Math.abs($('paperContent').scrollTop-swipe.scrollTop)<=5){
    const input=swipe.check;
    clearSwipe();
    if(event.type==='touchend' && event.cancelable && !suppressTap){
      // A native switch may treat a short sideways movement as a drag.
      // Route this gesture through exactly one checkbox activation.
      event.preventDefault();
      if(input.isConnected&&!input.disabled&&!deck.inert)input.click();
    }
    return;
  }
  const ready = readyToTurn(distance,dy,event.timeStamp);
  clearSwipe();
  if (Math.max(distance,dy) > 8 || (!onCheck && elapsed >= 350) || held) suppressTap = true;
  if (distance <= dy) return;
  if (!sheet.classList.contains('turnable')) {
    if (distance > 45) notice('Masz jedną otwartą listę zakupów.');
    return;
  }
  if (ready) {
    turnBySwipe(Math.sign(dx),distance/Math.max(1,elapsed));
  }
}

// A finger stays attached to the element it first touched. A row replaced
// by a purchase update stops bubbling to the document before touchend.
const touchEvents = ['touchmove','touchend','touchcancel'];
function handleTouch(event) {
  if (swipe?.source !== 'touch') return;
  if (event.type === 'touchcancel' || event.touches.length > 1) {
    suppressTap = true;
    cancelSwipe();
    return;
  }
  const finger = event.changedTouches[0];
  if (finger?.identifier !== swipe.id) return;
  if (event.type === 'touchmove') {
    trackSwipe(finger,event.timeStamp);
    if (swipe?.horizontal && event.cancelable) event.preventDefault();
  } else {
    const heldNativeSwitch=swipe.held && finger.target.matches('.row-touch') && productRemoval.row?.contains(finger.target);
    finishSwipe(finger,event);
    if (suppressTap && !heldNativeSwitch && event.cancelable) event.preventDefault();
  }
}
function handleDetachedTouch(event) {
  if (!event.currentTarget.isConnected) handleTouch(event);
}

document.addEventListener('touchstart',event=>{
  suppressTap = event.touches.length > 1;
  if (suppressTap) {
    cancelSwipe();
    return;
  }
  const finger = event.touches[0];
  if (!finger) return;
  startSwipe('touch',finger.identifier,finger,event);
  if (swipe?.source !== 'touch') return;
  swipe.listeners = new AbortController();
  for (const type of touchEvents) {
    finger.target.addEventListener(type,handleDetachedTouch,{passive:false,signal:swipe.listeners.signal});
  }
},{capture:true,passive:true});
for (const type of touchEvents) {
  document.addEventListener(type,handleTouch,{capture:true,passive:false});
}

document.addEventListener('pointerdown',event=>{
  if (event.isPrimary && event.button === 0 && swipe?.source !== 'touch') {
    startSwipe('pointer',event.pointerId,event,event);
  }
});
function ownsPointer(event) {
  return swipe?.source === 'pointer' && swipe.id === event.pointerId;
}
window.addEventListener('pointermove',event=>{ if (ownsPointer(event)) trackSwipe(event,event.timeStamp); });
window.addEventListener('pointerup',event=>{ if (ownsPointer(event)) finishSwipe(event,event); });
window.addEventListener('pointercancel',event=>{ if (ownsPointer(event)) cancelSwipe(); });
document.body.addEventListener('lostpointercapture',event=>{
  if (event.target === document.body && ownsPointer(event)) cancelSwipe();
});
document.addEventListener('pointerdown',event=>{
  suppressTap = !event.isPrimary;
  if (suppressTap) cancelSwipe();
},true);
window.addEventListener('blur',cancelSwipe);
document.addEventListener('visibilitychange',()=>{ if (document.hidden) cancelSwipe(); });
document.addEventListener('click',event=>{
  if (suppressTap && (event.detail !== 0 || event.pointerType === 'touch')) {
    suppressTap = false;
    // Only the label under the finger may finish the native hold. A newly revealed
    // bin under the finger must wait for a separate tap.
    if(event.target.matches('.row-touch') && productRemoval.row?.contains(event.target))return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
},true);
sheet.addEventListener('selectstart',event=>{
  if(event.composedPath().some(node=>node.classList?.contains('paper-product')))event.preventDefault();
});
sheet.addEventListener('contextmenu',event=>{
  if(swipe || event.target.closest('.paper-product'))event.preventDefault();
});

let archiveOriginId;
function listSettings(){
  const current=card();
  if(!current||current.archived||busy||deck.inert)return;
  closeNotePreview();
  data.listSettings({
    title:current.title,
    products:current.private?null:ShoppingAttribution.guestProducts(current.items),
    anchor:$('settings'),
    canArchive:!current.private && !current.legacy && !current.loading,
    onArchive:openArchive,
    onCloseList:()=>{if(card()?.id===current.id)confirmArchive(current);}
  });
}
function openArchive(){
  archiveOriginId=card().id;
  panel('Archiwum');
  const archived=lists.filter(entry=>entry.archived);
  if(!archived.length)$('body').append(node('p','Archiwum jest puste.','note'));
  for(const entry of archived)action(entry.title,()=>{
    const index=lists.findIndex(c=>c.id===entry.id);
    if(index>=0)select(index);
  });
}
function backToActive(){
  const original=lists.findIndex(entry=>entry.id===archiveOriginId&&!entry.archived);
  const next=original>=0?original:lists.findIndex(entry=>!entry.archived);
  if(next>=0)select(next);
}
function form(title,label,initial,accept,max,onSubmit){
  panel(title);
  const f=node('form'),wrap=node('div',undefined,'formline'),input=node('input');
  input.placeholder=label;input.setAttribute('aria-label',label);input.value=initial;input.required=true;input.maxLength=max;
  wrap.append(input);f.append(wrap);const ok=node('button',accept,'choice');ok.type='submit';f.append(ok);$('body').append(f);
  f.onsubmit=e=>{e.preventDefault();const value=input.value.trim();if(value)run(()=>onSubmit(value));};input.focus();if(initial)input.select();
}
function create(){
  form('Utwórz nową listę','Nazwa listy','','Dalej',80,title=>{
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
  if(!card().private)run(()=>data.controls(card().id,'share'));
}
function confirmArchive(c){
  panel('Zamknąć listę „'+c.title+'”?');
  $('body').append(node('p','Zakupy i podpisy trafią do archiwum. Zaproszenia wygasną, a uczestnicy zakończą zakupy na tej liście.','note'));
  action('Zamknij i przenieś do archiwum',()=>run(async()=>{
    await data.change(c.id,{type:'archive'});update(await data.list());select(0);notice('Kartka przeniesiona do archiwum.');
  }));
  action('Wróć do kartki',close);
}
const refreshing=new Set();
async function refresh(landing){
  if(busy||!card()||refreshing.has(card().id)||document.hidden||(!landing&&(motion.length||deck.inert||swipe))||$('panel').open)return;
  const before=JSON.stringify(lists,(key,value)=>key==='tilt'?undefined:value);
  const id=card().id,version=changeVersion;
  refreshing.add(id);
  try{
    if(card().shared&&!card().legacy&&!card().archived)await data.refresh(id);
    // Fetch during the flight, but never replace a checkbox under a finger.
    if(landing)await landing;
    while(swipe&&version===changeVersion&&card()?.id===id&&!document.hidden)
      await new Promise(resolve=>setTimeout(resolve,50));
    if(version!==changeVersion||card()?.id!==id)return;
    const fresh=await data.list();
    if(version===changeVersion&&!busy&&!swipe&&!motion.length&&!deck.inert&&!$('panel').open&&card().id===id&&JSON.stringify(fresh)!==before){
      const old=card().members||[];
      update(fresh);render();layers();
      const joined=(card().members||[]).find(m=>!old.some(prior=>prior.id===m.id));
      if(joined)notice(joined.nick+' dołącza do zakupów.');
    }
  }catch{if(card()?.shared)notice('Brak połączenia. Spróbuję ponownie.');}
  finally{refreshing.delete(id);}
}
window.addEventListener('legacy-shopping-updated',()=>{if(card()?.legacy)refresh();});
$('editTitle').onchange=e=>{
  const c=card();
  if(!c||c.loading||c.archived||busy)return;
  pulse(10,e);
  const container=panel('Zmień nazwę');
  window.parent.editShoppingTitle(container,c.title,(title,reportError)=>run(async()=>{
    await data.change(c.id,{type:'rename',title});
    await reload();
  },reportError),close);
};
$('settings').onclick=listSettings;
$('backToActive').onclick=backToActive;
sheet.addEventListener('keydown',event=>{
  if(busy || deck.inert || $('panel').open || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest('input,textarea,select,button,summary,[contenteditable="true"]'))return;
  if(event.key!=='ArrowLeft' && event.key!=='ArrowRight')return;
  event.preventDefault();
  turnBySwipe(event.key==='ArrowRight' ? 1 : -1,null);
});
const noteMount=$('noteMount');
noteMount.addEventListener('pointerdown',()=>{
  if(noteMount.firstElementChild.dataset.open==='true')scheduleNoteClose();
});
noteMount.onclick=async event=>{
  const note=event.target.closest('.people-note[data-foldable="true"]');
  if(!note || noteMount.hidden || busy || deck.inert)return;
  if(note.dataset.open!=='true'){
    pulse(8,event);
    setNoteOpen(note,true,true);
    scheduleNoteClose();
    return;
  }
  if(note.dataset.manageable!=='true')return;
  clearTimeout(noteCloseTimer);
  pulse(8,event);
  const id=card().id;
  $('people').focus({preventScroll:true});
  await run(()=>data.controls(id,'members',note));
  if(card()?.id===id && !note.hasAttribute('data-settings-source'))closeNotePreview();
};
noteMount.addEventListener('shopping-access-return',event=>{
  if(noteMount.firstElementChild===event.target)closeNotePreview(true);
});
// Give someone scrolling a long list time to read the next names.
noteMount.addEventListener('scroll',event=>{
  if(event.target.matches('.note-names') && noteMount.firstElementChild.dataset.open==='true')scheduleNoteClose();
},true);
noteMount.addEventListener('keydown',event=>{
  if(event.key==='Escape' && noteMount.firstElementChild.dataset.open==='true'){
    event.preventDefault();event.stopPropagation();closeNotePreview(true);$('people').focus();
  }
});
window.addEventListener('pagehide',()=>closeNotePreview());
$('wordmark').addEventListener('error',()=>{
  $('wordmark').hidden=true;
  $('title').classList.remove('is-wordmark-label');
});
$('createList').onclick=create;$('share').onclick=share;$('exit').onclick=()=>data.close();$('add').onclick=()=>form('Dodaj produkt','Nazwa produktu','','Dodaj',160,text=>mutate({type:'add',id:crypto.randomUUID(),text}));
$('dismiss').onclick=close;$('panel').addEventListener('click',e=>{if(e.target===$('panel'))close();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('panel').open){e.preventDefault();data.close();}});
// Decode the paper and warm the handwriting while local lists are read. A
// slow or missing asset must never keep the shopping sheet from opening.
window.shoppingPlaneSnapshot=()=>{
  const bounds=sheet.getBoundingClientRect(),face=shoppingCurvedEntry.snapshot(sheet,entryPaperImages);
  return face&&{...face,pad:0,width:sheet.offsetWidth,height:sheet.offsetHeight,
    center:{x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2},angle:0,includesData:true};
};
async function preparePaperFace(){
  const textures=Array.from(document.querySelectorAll('link[rel="preload"][as="image"]'),link=>{
    const image=new Image();
    image.src=link.href;
    entryPaperImages.set(new URL(link.href).pathname.split('/').pop(),image);
    return image.decode?.();
  });
  const pen=$('add').querySelector('img');
  let timer;
  try{
    await Promise.race([
      Promise.allSettled([...textures,pen?.decode?.(),document.fonts?.load('18px Kalam')]),
      new Promise(resolve=>{timer=setTimeout(resolve,1500);})
    ]);
  }finally{clearTimeout(timer);}
}
async function start(){
  try{
    const [available]=await Promise.all([data.list(),preparePaperFace()]);
    update(available);
    active=Math.max(0,lists.findIndex(c=>c.id===window.frameElement.dataset.initialId));
    deck.hidden=false;
    finale?.hold(200);
    render();
    const landed=arrive();
    sheet.focus({preventScroll:true});
    setInterval(refresh,4000);
    if(card().shared)refresh(landed);
    await landed;
  } catch {
    if(window.frameElement)window.frameElement.dataset.paperReady='';
    deck.hidden=true;
    panel('Nie udało się wczytać kartek');
    action('Spróbuj ponownie',()=>{close();start();});
    if(data)action('Otwórz zestawienie zakupów',()=>data.source());
  }
}
start();
