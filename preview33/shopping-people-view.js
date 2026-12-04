'use strict';
// The owner and invited guest share one note renderer and one fold animation.
const ShoppingPeopleNote=(()=>{
const peoplePlural=new Intl.PluralRules('pl');
function setOpen(note,open,animate=false,reset=false){
  note.dataset.open=String(open);
  const toggle=note.querySelector('.note-summary');
  const manage=open && note.dataset.manageable==='true';
  const label=note.querySelector('.note-count').textContent.trim();
  toggle.setAttribute('aria-label',manage?'Zarządzaj dostępem do listy, '+label:'Uczestnicy listy, '+label+', '+note.querySelector('.note-first').textContent);
  if(manage)toggle.setAttribute('aria-haspopup','dialog');else toggle.removeAttribute('aria-haspopup');
  if(toggle.disabled)toggle.removeAttribute('aria-expanded');
  else toggle.setAttribute('aria-expanded',String(open));
  const unfold=note.querySelector('.note-unfold');
  unfold.inert=!open;unfold.setAttribute('aria-hidden',String(!open));
  shoppingPaperRoll.set(note,open,animate,reset);
}
function render(note,c){
  const members=(c.members||[]).filter(member=>member.nick);
  const count=1+members.filter(member=>!member.revoked).length;
  const label=count+' '+({one:'osoba',few:'osoby'}[peoplePlural.select(count)]||'osób');
  const waiting=!members.length && c.waiting && !c.archived;
  const manageable=c.manageable!==false && !c.archived && !c.loading;
  const foldable=members.length>0 || !!waiting || manageable;
  const changed=note.dataset.listId!==c.id;
  const open=foldable && !changed && note.dataset.open==='true';
  note.dataset.listId=c.id;
  note.dataset.foldable=String(foldable);
  note.dataset.manageable=String(manageable);
  note.querySelector('.note-count > span').textContent=label;
  note.querySelector('.note-summary').disabled=!foldable;
  const names=note.querySelector('ul');
  names.replaceChildren(...members.map(member=>{
    const row=document.createElement('li');row.textContent=member.nick;row.title=member.nick;
    row.classList.toggle('is-blocked',!!member.revoked);
    if(member.revoked)row.setAttribute('aria-label',member.nick+', dostęp zablokowany');
    return row;
  }));
  const status=note.querySelector('.note-wait');
  status.hidden=!!members.length || (!waiting && !manageable);
  status.textContent=waiting?'Oczekujemy na dołączenie':'Tylko Robert ma dostęp';
  setOpen(note,open,false,changed || !foldable);
}
function fitText(ctx,text,width){
  if(ctx.measureText(text).width<=width)return text;
  const letters=[...new Intl.Segmenter('pl',{granularity:'grapheme'}).segment(text)].map(part=>part.segment);
  while(letters.length&&ctx.measureText(letters.join('')+'…').width>width)letters.pop();
  return letters.join('')+'…';
}
function paintBackground(ctx,note,bounds){
  const r=note.getBoundingClientRect(),x=r.left-bounds.left,y=r.top-bounds.top;
  const green=ctx.createLinearGradient(x,y,x+r.width,y+r.height);
  green.addColorStop(0,'#d1ddc2');green.addColorStop(.4,'#e1e9d2');green.addColorStop(1,'#becead');
  ctx.fillStyle=green;ctx.fillRect(x,y,r.width,r.height);
}
return {setOpen,render,fitText,paintBackground};
})();
