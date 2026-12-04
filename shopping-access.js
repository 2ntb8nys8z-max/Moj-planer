let phoneSettingsPanel=null;
function shoppingAccessIsOpen(){return !!phoneSettingsPanel?.isShoppingOpen();}
let pendingShoppingAccess=null;
let shoppingHighlightKey=null,shoppingAlertKey=null,shoppingTone=null;
let shoppingPushDevice=null,shoppingPushBusy=false,shoppingPushGeneration=0;
function armShoppingTone(){
  if(!shoppingOwner||!shoppingCreated||shoppingTone?.state==='running')return;
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(Audio){shoppingTone ||= new Audio();shoppingTone.resume().catch(()=>{})}
  }catch{}
}
function announceShoppingJoins(data){
  const id=shoppingStore('id');if(!id||!Array.isArray(data.joinEvents))return;
  const storageKey='seen-joins:'+id,previous=shoppingStore(storageKey);
  if(previous!==null && Number(previous)>=data.revision)return;
  saveShopping(storageKey,String(data.revision));
  if(previous===null)return;
  const news=data.joinEvents.filter(event=>event.revision>Number(previous));
  if(!news.length)return;
  shoppingAlertKey=news.at(-1).key;
  const alert=$('shoppingJoinAlert');
  alert.textContent='Do zakupów '+(news.length===1?'dołącza ':'dołączają ')+news.map(e=>e.nick).join(', ')+'. Zobacz uczestników';
  if(shoppingAccessIsOpen()&&!shoppingCardAccess){
    shoppingHighlightKey=shoppingAlertKey;$('shoppingAccessStatus').textContent=alert.textContent.split('. Zobacz')[0]+'.';
  }else{
    alert.hidden=false;
    if(!$('shoppingInviteDialog').hidden)$('shoppingInviteStatus').textContent=alert.textContent;
  }
  if(document.hidden||shoppingTone?.state!=='running')return;
  try{
    const tone=shoppingTone.createOscillator(),gain=shoppingTone.createGain(),t=shoppingTone.currentTime;
    tone.frequency.setValueAtTime(710,t);tone.frequency.exponentialRampToValueAtTime(510,t+.16);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.045,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+.21);
    tone.connect(gain);gain.connect(shoppingTone.destination);tone.start(t);tone.stop(t+.22);
    tone.onended=()=>{tone.disconnect();gain.disconnect()};
  }catch{}
}
function updateShoppingInvitations(data){
  if(!Array.isArray(data.invitations)||data.revision<shoppingInviteState.revision)return;
  const label=$('shoppingSharedLabel');
  if(data.shoppersLabel && label.textContent!==data.shoppersLabel)label.textContent=data.shoppersLabel;
  announceShoppingJoins(data);
  const removed=data.removedParticipants || [];
  const changed=JSON.stringify(shoppingInviteState.invitations)!==JSON.stringify(data.invitations) ||
    JSON.stringify(shoppingInviteState.removedParticipants)!==JSON.stringify(removed);
  shoppingInviteState={revision:data.revision,generation:data.inviteGeneration||0,inviteOnly:data.inviteOnly,invitations:data.invitations,joiningOpen:data.joiningOpen,removedParticipants:removed};
  if(!$('shoppingInviteDialog').hidden)setShoppingInviteCount(shoppingInviteCount);
  $('shoppingInviteMigration').hidden=data.inviteOnly;
  $('shoppingLegacyAccess').hidden=data.inviteOnly;
  $('shoppingCloseJoining').hidden=!data.joiningOpen;
  if(changed || !$('shoppingInviteMembers').querySelector('li'))renderShoppingMembers();
}
// Keep each owner operation bound to the list and member that opened the sheet.
let shoppingCardAccess=null,shoppingLockBusy=false;
const drawShoppingLock=(()=>{
const clamp = t => Math.max(0, Math.min(1, t));
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };

// The hinge is the right socket. The free tip travels a half-circle around it.
const wire = [[0, 0], [0, -13]];
for (let i = 0; i <= 28; i++) {
  const a = i / 28 * Math.PI;
  wire.push([9.5 * (1 - Math.cos(a)), -13 - 9.5 * Math.sin(a)]);
}
wire.push([19, -4.5], [19, -.3]);

function lockPose(closure) {
  const rotation = Math.PI * smooth(closure / .76);
  const lift = 5 * (1 - smooth((closure - .76) / .24));
  const bow = [], shade = [];
  for (const [radius, height] of wire) {
    const z = radius * Math.sin(rotation);
    const x = 42 + Math.cos(rotation) * radius;
    const y = 33 + height - lift * Math.min(1, radius / 19 + Math.abs(height) / 8) + z * .29;
    const depth = 1 + z / 200;
    const px = 42 + (x - 42) * depth;
    const py = 33 + (y - 33) * depth;
    bow.push([px, py]);
    // The bow sits above the face. Its projected shadow moves across the paper.
    shade.push([px + 3.2 + z * .28 + (33 - py) * .17, py + 4.2 + z * .18 + (33 - py) * .16]);
  }
  const path = coords => coords.map(([x,y],i) => (i ? 'L' : 'M') + x.toFixed(2) + ',' + y.toFixed(2)).join(' ');
  return { bow: path(bow), shade: path(shade) };
}

let sequence = 0;
function drawLock(button, blocked) {
  const id = 'access-padlock-' + ++sequence;
  button.innerHTML = `<svg viewBox="0 0 78 68" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-metal" x1="0" x2=".8" y1="0" y2="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(70 56)">
        <stop stop-color="#f8f2e7"/><stop offset=".38" stop-color="#e2ddd3"/><stop offset=".74" stop-color="#c5c1ba"/><stop offset="1" stop-color="#adafae"/>
      </linearGradient>
      <linearGradient data-body-color id="${id}-gold" x2="1" y2=".25" gradientUnits="userSpaceOnUse" gradientTransform="translate(15 31) scale(36 28)">
        <stop stop-color="#f3c572"/><stop offset=".52" stop-color="#e6b25e"/><stop offset="1" stop-color="#d9a051"/>
      </linearGradient>
    </defs>
    <g fill="#4a6b75" opacity=".29">
      <path d="M17 33 Q17 30 20 30 H45 L58 42 V62 Q58 65 54 65 H30 L16 55Z"/>
      <path data-shadow fill="none" stroke="#4a6b75" stroke-linecap="round" stroke-linejoin="round" stroke-width="5.6"/>
    </g>
    <path data-bow fill="none" stroke="#8c908e" stroke-width="5.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path data-metal fill="none" stroke="url(#${id}-metal)" stroke-width="4.65" stroke-linecap="round" stroke-linejoin="round"/>
    <path data-shine transform="translate(-.65 -.6)" fill="none" stroke="#fff9ee" opacity=".69" stroke-width="1" stroke-linecap="round"/>
    <rect data-body-edge x="15.3" y="30" width="35.2" height="28.4" rx="3" fill="#bf8d46"/>
    <rect x="15" y="29.5" width="33.6" height="27.8" rx="2.7" fill="url(#${id}-gold)"/>
    <path data-body-shine d="M18 31.7H45" stroke="#f5d894" stroke-width="1.2" stroke-linecap="round"/>
    <path data-keyhole d="M28.5 41.3a3.35 3.35 0 1 1 4.8 3.02l.65 5.2h-4.1l.67-5.22a3.35 3.35 0 0 1-2.02-3Z" fill="#704822"/>
  </svg>`;
  const shadow = button.querySelector('[data-shadow]');
  const metal = ['bow', 'metal', 'shine'].map(part => button.querySelector('[data-' + part + ']'));
  const surfaces=[...button.querySelectorAll('[data-body-color] stop'),
    button.querySelector('[data-body-edge]'),button.querySelector('[data-body-shine]'),button.querySelector('[data-keyhole]')];
  const colors=[['#f3c572','#df9e90'],['#e6b25e','#bf7466'],['#d9a051','#a85f54'],
    ['#bf8d46','#924e47'],['#f5d894','#edb8a9'],['#704822','#60372f']];
  const attributes=['stop-color','stop-color','stop-color','fill','stroke','fill'];
  const channel=(hex,i)=>parseInt(hex.slice(1+i*2,3+i*2),16);
  function paint(value) {
    const mix=smooth((value-.54)/.46);
    surfaces.forEach((surface,k)=>{
      const [from,to]=colors[k];
      surface.setAttribute(attributes[k],'rgb('+[0,1,2].map(i=>Math.round(channel(from,i)+(channel(to,i)-channel(from,i))*mix)).join(',')+')');
    });
    const pose=lockPose(value);
    shadow.setAttribute('d',pose.shade);
    metal.forEach(part=>part.setAttribute('d',pose.bow));
  }
  paint(Number(blocked));
  return function turn(next) {
    if (!window.requestAnimationFrame || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      paint(Number(next));return Promise.resolve();
    }
    const start=performance.now(),from=next?0:1,to=Number(next);
    return new Promise(resolve=>{
      function frame(now) {
        const t=clamp((now-start)/590);
        paint(from+(to-from)*t);
        if(t<1 && button.isConnected && !document.hidden)requestAnimationFrame(frame);else resolve();
      }
      requestAnimationFrame(frame);
    });
  };
}
return drawLock;
})();
function accessElement(tag,text,cls){
  const n=document.createElement(tag);
  if(text!==undefined)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function shoppingAccessPeople(card=null){
  return card?(card.share?.members||[]).map(m=>({key:m.id,nick:m.nick,blocked:!!m.revoked})):
    [...shoppingInviteState.invitations.filter(s=>s.nick),...(shoppingInviteState.removedParticipants||[]).map(p=>({...p,blocked:true}))]
      .sort((a,b)=>(a.position??Infinity)-(b.position??Infinity));
}
function renderShoppingMembers(opening=false){
  if(shoppingLockBusy&&!opening)return;
  const ul=$('shoppingInviteMembers').querySelector('ul');
  const current=shoppingCardAccess;
  const people=shoppingAccessPeople(current?.card);
  const pending=shoppingInviteState.invitations.filter(s=>!s.nick);
  const oldFocus=document.activeElement?.dataset?.memberRow;
  ul.replaceChildren();
  people.forEach((person,index)=>{
    const row=accessElement('li',undefined,'access-person');
    row.classList.toggle('is-new',!current && person.key===shoppingHighlightKey);
    const info=accessElement('div');info.append(accessElement('strong',person.nick));
    const native=navigator.maxTouchPoints>0 && !navigator.vibrate && 'switch' in document.createElement('input');
    const lock=accessElement(native?'label':'button',undefined,'access-lock');
    const control=native?accessElement('input'):lock;
    const turn=drawShoppingLock(lock,!!person.blocked);
    if(native){
      control.type='checkbox';control.setAttribute('switch','');control.checked=!!person.blocked;
      control.setAttribute('role','button');lock.append(control);
    }else control.type='button';
    const memberRow=String(person.position??person.key);
    control.dataset.memberRow=memberRow;
    control.dataset.memberKey=person.key;
    control.setAttribute('aria-label',(person.blocked?'Przywróć dostęp: ':'Zablokuj dostęp: ')+person.nick);
    control.onclick=async event=>{
      if(shoppingLockBusy)return;
      if(event?.isTrusted)navigator.vibrate?.(16);
      shoppingLockBusy=true;
      $('shoppingInviteMore').disabled=true;
      const status=$('shoppingAccessStatus');status.textContent='';
      try{
        const blocked=!person.blocked;
        await Promise.all([turn(blocked), current?current.change(person.key,blocked):changeShoppingAccess(blocked?'revoke':'restore-access',false,person.key)]);
        if(current===shoppingCardAccess)status.textContent='';
      }catch(error){if(current===shoppingCardAccess)status.textContent=error.message||'Nie udało się zmienić dostępu.';}
      finally{
        shoppingLockBusy=false;$('shoppingInviteMore').disabled=false;renderShoppingMembers();
        if(shoppingAccessIsOpen() && current===shoppingCardAccess && document.activeElement===document.body){
          const buttons=ul.querySelectorAll('.access-lock button,button.access-lock,.access-lock input');
          (Array.from(buttons).find(n=>n.dataset.memberRow===memberRow)||buttons[index])?.focus({preventScroll:true});
        }
      }
    };
    row.append(info,lock);ul.append(row);
    if(oldFocus===memberRow)control.focus({preventScroll:true});
  });
  const history=$('shoppingInviteHistory');
  history.replaceChildren();
  const groups=new Map();
  for(const seat of shoppingInviteState.invitations){
    if(!seat.group)continue;
    const batch=groups.get(seat.group)||{used:0,total:0};
    batch.total++;if(seat.nick)batch.used++;
    groups.set(seat.group,batch);
  }
  if(pending.length||groups.size){
    const li=accessElement('li'),details=accessElement('details');
    const label=pending.length?'Oczekujące zaproszenia ('+pending.length+')':'Wysłane zaproszenia';
    details.append(accessElement('summary',label));
    for(const {used,total} of groups.values()){
      details.append(accessElement('p','Wspólny link · zajęte miejsca '+used+'/'+total,'access-places'));
    }
    for(const seat of pending){
      const row=accessElement('div',undefined,'access-pending'),cancel=accessElement('button','Anuluj');
      cancel.type='button';cancel.setAttribute('aria-label','Anuluj oczekujące zaproszenie');
      cancel.onclick=async()=>{
        if(shoppingLockBusy||!window.confirm('Anulować to zaproszenie?'))return;
        cancel.disabled=true;
        try{await changeShoppingAccess('revoke',false,seat.key);}catch(e){$('shoppingInviteStatus').textContent=e.message;cancel.disabled=false;}
      };
      row.append(accessElement('span','Oczekujące zaproszenie'),cancel);details.append(row);
    }
    li.append(details);history.append(li);
  }
}
async function changeShoppingAccess(action,closeJoining=false,key){
  const id=shoppingStore('id');
  const data=await shoppingRequest(action,{id,key,closeJoining},shoppingStore('owner'));
  if(id!==shoppingStore('id'))return;
  updateShoppingInvitations(data);resetPreparedInvite();
  await syncSharedShopping();
}
// Every settings entry uses the same modal and the bottom-left settings anchor.
function closeShoppingAccessSheet(){phoneSettingsPanel?.close();}
function showShoppingAccessSheet(origin,general=false){
  $('shoppingAccessStatus').textContent='';
  renderShoppingMembers(true);
  phoneSettingsPanel?.openShopping(origin,general);
}
function openShoppingAccess(key,origin,general=false){
  if(!shoppingOwner||!shoppingStore('id'))return;
  if(!legacyShoppingActive&&!showingLegacyPaper()){
    openStoredSharedPaper();
    if(!showingLegacyPaper())return;
  }
  if(!$('shoppingInviteDialog').hidden)closeShoppingInvitations();
  shoppingCardAccess=null;
  shoppingHighlightKey=key||null;$('shoppingLegacyAccess').hidden=shoppingInviteState.inviteOnly;
  $('shoppingJoinAlert').hidden=true;showShoppingAccessSheet(origin,general);syncSharedShopping();

}
function openShoppingAccessFromLink(){
  if(pendingShoppingAccess){
    const requested=pendingShoppingAccess;pendingShoppingAccess=null;
    if(requested.id===shoppingStore('id'))openShoppingAccess(requested.key);
  }
  const hash=new URLSearchParams(location.hash.slice(1));
  if(hash.get('uczestnicy')!==shoppingStore('id')||!hash.has('uczestnicy'))return;
  history.replaceState(null,'',location.pathname+location.search);
  openShoppingAccess(hash.get('osoba'));
}
function applicationKey(value){
  const bytes=atob(value.replace(/-/g,'+').replace(/_/g,'/'));
  return Uint8Array.from(bytes,c=>c.charCodeAt(0));
}
async function prepareShoppingPush(){
  if(shoppingPushBusy)return;
  const toggle=$('shoppingPushToggle'),generation=++shoppingPushGeneration,id=shoppingStore('id');
  shoppingPushDevice=null;toggle.hidden=false;toggle.disabled=true;
  if(!('serviceWorker' in navigator)||!window.PushManager||!window.Notification){
    toggle.textContent='Powiadomienia systemowe niedostępne w tym widoku';return;
  }
  if(Notification.permission==='denied'){
    toggle.textContent='Powiadomienia zablokowane w ustawieniach urządzenia';return;
  }
  toggle.textContent='Przygotowywanie powiadomień…';
  try{
    await navigator.serviceWorker.register('./shopping-access-sw.js');
    const reg=await navigator.serviceWorker.ready;
    const [sub,keys]=await Promise.all([reg.pushManager.getSubscription(),shoppingRequest('push-key',{id},shoppingStore('owner'))]);
    if(generation!==shoppingPushGeneration)return;
    const enabled=!!sub&&shoppingStore('push:'+id)==='on';
    if(enabled)await shoppingRequest('push-on',{id,subscription:sub.toJSON()},shoppingStore('owner'));
    shoppingPushDevice={reg,key:applicationKey(keys.publicKey),sub,id,enabled};
    toggle.textContent=enabled?'Wyłącz powiadomienia na tym urządzeniu':'Włącz powiadomienia na tym urządzeniu';
  }catch{toggle.textContent='Ponów przygotowanie powiadomień'}
  finally{if(generation===shoppingPushGeneration)toggle.disabled=false}
}
async function toggleShoppingPush(){
  const d=shoppingPushDevice;
  if(!d){await prepareShoppingPush();return}
  const toggle=$('shoppingPushToggle');if(shoppingPushBusy)return;
  shoppingPushBusy=toggle.disabled=true;
  try{
    if(d.enabled){
      await shoppingRequest('push-off',{id:d.id,subscription:{endpoint:d.sub.endpoint}},shoppingStore('owner'));
      saveShopping('push:'+d.id,'off');
    }else{
      // Subscribe directly from the button gesture (required for Home Screen web apps).
      const sub=d.sub||await d.reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:d.key});
      await shoppingRequest('push-on',{id:d.id,subscription:sub.toJSON()},shoppingStore('owner'));
      saveShopping('push:'+d.id,'on');
    }
    $('shoppingInviteStatus').textContent=d.enabled?'Powiadomienia wyłączone.':'Powiadomienia włączone.';
  }catch{$('shoppingInviteStatus').textContent='Nie udało się zmienić powiadomień. Sprawdź zgodę w ustawieniach urządzenia.'}
  finally{shoppingPushBusy=false;await prepareShoppingPush()}
}
function initializeShoppingAccess(){
  $('shoppingAccess').onclick=()=>openShoppingAccess();
  $('shoppingManageAccess').onclick=()=>openShoppingAccess();
  $('shoppingJoinAlert').onclick=()=>openShoppingAccess(shoppingAlertKey);
  $('shoppingInviteMore').onclick=()=>{
    if(shoppingLockBusy)return;
    openShoppingInvitations(true);
  };
  $('shoppingCloseJoining').onclick=async()=>{
    const button=$('shoppingCloseJoining');
    if(button.disabled || !confirm('Wyłączyć link dla nowych osób? Osoby na liście zachowają dostęp.'))return;
    button.disabled=true;
    try{await changeShoppingAccess('close-joining');$('shoppingInviteStatus').textContent='Link dla nowych osób został wyłączony.';}
    catch(e){$('shoppingInviteStatus').textContent=e.message;}finally{button.disabled=false;}
  };
  $('shoppingInviteSettings').ontoggle=()=>{
    if($('shoppingInviteSettings').open)prepareShoppingPush();
  };
  $('shoppingPushToggle').onclick=toggleShoppingPush;
  document.addEventListener('pointerdown',armShoppingTone,{passive:true});
  navigator.serviceWorker?.addEventListener('message',e=>{
    if(e.data?.type!=='shopping-participants' || e.data.id!==shoppingStore('id'))return;
    if(shoppingOwner)openShoppingAccess(e.data.key);
    else pendingShoppingAccess=e.data;
  });
}
