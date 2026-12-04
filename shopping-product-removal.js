'use strict';
// The two shopping views share the bin, marker, feedback and removal animation.
const ShoppingProductRemoval=(()=>{
function pulse(ms,event){
  if(event && !event.isTrusted)return;
  if(typeof navigator.vibrate==='function'){
    try{navigator.vibrate(ms);}catch{}
  }
}
const nativeRowTouch=navigator.maxTouchPoints>0&&!navigator.vibrate&&'switch' in document.createElement('input');
const touchLabel=nativeRowTouch||(navigator.maxTouchPoints>0&&CSS.supports('-webkit-touch-callout','none'));
const holdDelay=500;
function create({root=document,artwork,isBusy,run,reducedMotion}){
const listeners=new AbortController();
let binRow=null;
function hideProductBin(){
  if(!binRow)return;
  binRow.querySelector('.paper-bin')?.remove();
  binRow.querySelector('.hold-switch')?.remove();
  binRow.style.removeProperty('--resting-row-height');
  binRow.classList.remove('has-bin');
  binRow=null;
}
function revealProductBin(row){
  if(binRow===row)return row.querySelector('.paper-bin');
  hideProductBin();
  binRow=row;
  row.style.setProperty('--resting-row-height',row.offsetHeight+'px');
  row.classList.add('has-bin');
  const button=document.createElement('button');button.className='paper-bin';
  button.type='button';
  button.setAttribute('aria-label','Usuń produkt: '+(row.dataset.productName||row.querySelector('.name').textContent));
  button.append(artwork.content.cloneNode(true));
  row.append(button);
  button.onclick=e=>{
    if(binRow!==row||isBusy())return;
    return run(()=>row.removeProduct(e));
  };
  return button;
}
root.addEventListener('pointerdown',e=>{
  if(binRow&&!isBusy()&&!e.target.closest('.paper-bin'))hideProductBin();
},{capture:true,signal:listeners.signal});
root.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&binRow&&!isBusy()){
    e.preventDefault();e.stopImmediatePropagation();
    const target=binRow.querySelector('.product-check input:enabled')||binRow;
    hideProductBin();target.focus();
  }
},{capture:true,signal:listeners.signal});
async function removeProduct(row,event,save,refresh,current=()=>true){
  const button=row.querySelector('.paper-bin');
  button.disabled=true;
  const name=row.querySelector('.name');
  let flight,collapse;
  try{
    await save();
    if(!current()||!row.isConnected)return;
    const mouth=row.querySelector('.bin-mouth');
    row.classList.add('removing');
    if(mouth && !reducedMotion.matches && name.animate){
      const from=name.getBoundingClientRect(),to=mouth.getBoundingClientRect();
      // The selected row is enlarged. Convert the distance back to its own pixels.
      const scale=row.getBoundingClientRect().width/row.offsetWidth;
      const dx=(to.left+to.width/2-from.left-from.width/2)/scale;
      const dy=(to.top+to.height/2-from.top-from.height/2)/scale;
      flight=name.animate([
        {transform:'none'},
        {offset:.48,transform:`translate(${dx*.47}px,${dy*.47-13}px) rotate(4deg) scale(.72)`,opacity:1},
        {offset:.78,transform:`translate(${dx*.84}px,${dy*.84-8}px) rotate(9deg) scale(.35)`,opacity:.95},
        {transform:`translate(${dx}px,${dy}px) rotate(12deg) scale(.08)`,opacity:0}
      ],{duration:380,easing:'cubic-bezier(.36,.06,.63,.95)',fill:'forwards'});
      await flight.finished.catch(()=>{});
    }
    if(!current()||!row.isConnected)return;
    pulse(10,event);
    if(!reducedMotion.matches && row.animate){
      row.style.overflow='hidden';
      collapse=row.animate([{height:row.offsetHeight+'px',opacity:1},{height:'0px',opacity:0}],
        {duration:300,easing:'cubic-bezier(.38,0,.28,1)',fill:'forwards'});
      await collapse.finished.catch(()=>{});
    }
    await refresh();
  }finally{
    flight?.cancel();collapse?.cancel();row.style.removeProperty('overflow');
    row.classList.remove('removing');button.disabled=false;
  }
}

 function armHold(row,surface,event){
  if(nativeRowTouch&&surface){
   const feedback=document.createElement('input');feedback.className='hold-switch';
   feedback.type='checkbox';feedback.setAttribute('switch','');feedback.tabIndex=-1;
   feedback.onchange=()=>feedback.remove();surface.append(feedback);
  }else pulse(8,event);
 }
 function bindHold(container){
  let hold=null,suppress=false;
  function clear(hide=false){clearTimeout(hold?.timer);hold=null;if(hide&&!isBusy())hideProductBin();}
  root.addEventListener('pointerdown',event=>{
   if(!event.isPrimary){clear(true);suppress=true;return;}
   const row=event.target.closest('.paper-product');
   if(!row||!container.contains(row)||isBusy()||event.button!==0||event.target.closest('.paper-bin,.pen-box'))return;
   clear();suppress=false;
   hold={id:event.pointerId,x:event.clientX,y:event.clientY,row,held:false};
   const pending=hold;
   pending.timer=setTimeout(()=>{
    if(hold!==pending||!row.isConnected||isBusy())return;
    revealProductBin(row);pending.held=true;armHold(row,event.target.closest('.row-touch'),event);
   },holdDelay);
  },{signal:listeners.signal});
  root.addEventListener('pointermove',event=>{
   if(hold?.id===event.pointerId&&Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>8){suppress=true;clear(true);}
  },{signal:listeners.signal});
  root.addEventListener('pointerup',event=>{
   if(hold?.id!==event.pointerId)return;
   suppress=hold.held;clear();
  },{signal:listeners.signal});
  root.addEventListener('pointercancel',()=>{suppress=true;clear(true);},{signal:listeners.signal});
  root.addEventListener('click',event=>{
   if(!suppress||event.detail===0)return;
   suppress=false;
   if(event.target.matches('.row-touch')&&binRow?.contains(event.target))return;
   event.preventDefault();event.stopImmediatePropagation();
  },{capture:true,signal:listeners.signal});
  container.addEventListener('contextmenu',event=>{if(event.target.closest('.paper-product'))event.preventDefault();},{signal:listeners.signal});
  root.addEventListener('visibilitychange',()=>{if(root.hidden)clear(true);},{signal:listeners.signal});
  root.defaultView.addEventListener('blur',()=>clear(true),{signal:listeners.signal});
  root.defaultView.addEventListener('pagehide',()=>{clear(true);listeners.abort();},{once:true,signal:listeners.signal});
 }
 return {get row(){return binRow;},hide:hideProductBin,reveal:revealProductBin,remove:removeProduct,armHold,bindHold};
}
return {create,pulse,nativeRowTouch,touchLabel,holdDelay};
})();
