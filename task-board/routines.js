(()=>{
  'use strict';
  const el=id=>document.getElementById('r-'+id);
  const panel=el('panel'), input=el('text'), mic=el('mic'), status=el('status');
  const key=(location.pathname.includes('/preview33/')?'planner-preview-33:':'')+'okti-routines-v1';
  const state=parent.oktiRoutineSession??={draft:null,recent:[],saved:false};
  let pending=null, recording=null;
  function line(container,tag,text,cls=''){
    const node=document.createElement(tag);
    node.textContent=text;
    node.className=cls;
    container.append(node);
    return node;
  }
  function controls(){
    const busy=!!(pending||recording);
    el('fresh').disabled=input.disabled=el('save').disabled=el('reset').disabled=el('approve').disabled=el('undo').disabled=busy;
    el('send').disabled=busy||!input.value.trim();
    mic.disabled=!!pending||!!input.value.trim()||!!(recording&&!recording.recorder);
    mic.textContent=recording?'Zakończ i wyślij':'Nagraj';
    mic.setAttribute('aria-pressed',String(!!recording));
    el('cancel').hidden=!busy;
    el('send').hidden=busy;
  }
  function showItem(item,items,list,repeat){
    const row=line(list,'article','');
    line(row,'strong',item.name);
    const previous=items.find(r=>r.id&&(r.id===item.after||r.id===item.immediateAfter));
    const at=item.start?(item.kind==='warunek'?'do ':'')+item.start:item.timing||item.calculated;
    const when=previous?(item.immediateAfter?'zaraz po':'po')+' „'+previous.name+'”':'';
    const meta=[at,item.dayOffset&&!item.calculated?'następnego dnia':'',item.minutes&&item.minutes+' min',when,
      item.repeat!==repeat&&item.repeat,item.details].filter(Boolean);
    if(meta.length)line(row,'span',meta.join(' · '));
    if(item.proposal)line(row,'em','Propozycja — '+item.proposal);
    const inferred=Object.entries(item.sources||{}).filter(([,v])=>v?.source==='inferred').map(([field])=>({
      start:'godzina',timing:'pora',repeat:'dni',minutes:'czas trwania',dayOffset:'dzień',name:'nazwa',
      after:'kolejność',immediateAfter:'kolejność',details:'szczegóły'
    })[field]).filter(Boolean);
    if(inferred.length)line(row,'span','Z kontekstu · '+[...new Set(inferred)].join(', '),'r-inferred');
    for(const ex of item.exceptions||[]){
      const label=ex.skip?'pomiń':[ex.start||ex.timing,ex.minutes&&ex.minutes+' min',ex.details].filter(Boolean).join(' · ');
      line(row,'span',ex.date+' · '+label,'r-exception');
    }
  }
  function render(){
    const {recent,draft}=state,chat=el('chat'),list=el('list');
    chat.replaceChildren();
    if(!draft)line(chat,'p','Jak chciałbyś, żeby wyglądał Twój dzień? Opowiedz po swojemu, nawet jeśli nie znasz jeszcze godzin.');
    for(const t of recent){
      line(chat,'p',t.user,'mine');
      line(chat,'p',t.reply);
    }
    if(draft&&!recent.length)line(chat,'p',draft.reply);
    const question=draft?.question;
    const latest=chat.lastElementChild;
    if(question && latest?.textContent.endsWith(question)){
      latest.textContent=latest.textContent.slice(0,-question.length).trim();
      line(latest,'strong',question,'r-question');
    }
    input.placeholder=question?'Twoja odpowiedź…':'Opowiedz o swoim dniu…';
    list.replaceChildren();
    el('preview').hidden=!draft;
    const hasPlan=!!draft?.items?.length,approved=state.approved&&state.saved;
    const conflicts=draft?.conflicts||[];
    el('repeat').hidden=!draft?.repeat;
    el('repeat').textContent=(draft?.sources?.repeat?.source==='inferred'?'Z kontekstu · ':'')+(draft?.repeat||'');
    for(const i of draft?.items||[])showItem(i,draft.items,list,draft.repeat);
    const review=el('review');
    review.textContent='';
    const warnings=[];
    for(const x of conflicts.slice(0,3)){
      const name=id=>draft.items.find(i=>i.id===id)?.name;
      warnings.push('Sprawdź godziny · '+name(x.other)+' i '+name(x.id)+' ('+x.minutes+' min).');
    }
    if(hasPlan&&!question&&!approved&&draft.format===2&&!draft.repeat&&!draft.items.some(i=>i.repeat))warnings.push('Dni pozostają otwarte.');
    review.hidden=!warnings.length;
    review.textContent=warnings.join(' ');
    el('undo').hidden=!state.previous;
    el('fresh').hidden=!state.stored;
    el('fresh').textContent=state.fresh?'Wróć do zapisu':'Nowa rozmowa';
    el('reset').hidden=!!state.fresh;
    el('save').hidden=!draft||state.saved||(!hasPlan&&(!state.stored||state.fresh));
    el('approve').hidden=!hasPlan||!!approved||draft.format!==2||!!question||!!conflicts.length||
      (draft.issues||[]).some(x=>x.priority==='required'&&x.status==='open')||draft.items.some(i=>i.proposal);
    el('preview').querySelector('h2').textContent=approved?'Zatwierdzony wzorzec':state.saved?'Zapisany szkic':!hasPlan?'Rozmowa':draft.mode==='review'?'Sprawdź swój plan':'Szkic dnia';
    controls();
    if(chat.lastElementChild)chat.lastElementChild.scrollIntoView({block:'start'});
    if(!draft)el('scroll').scrollTop=0;
  }
  el('open').onclick=()=>{
    panel.showModal();
    status.textContent='';
    if(!state.fresh&&(!state.draft||state.saved))try{
      const stored=localStorage.getItem(key);
      const data=JSON.parse(stored);
      if(stored!==state.stored){
        if(data&&!Array.isArray(data.items))throw Error();
        const {approvedRevision,...draft}=data||{};
        Object.assign(state,{draft:data?draft:null,saved:!!data,recent:[],stored,previous:null,
          approved:data?.format===2&&Number.isInteger(approvedRevision)&&approvedRevision===data.revision});
      }
    }catch{status.textContent='Nie udało się odczytać zapisu.'}
    render();
  };
  el('fresh').onclick=()=>{
    if(pending||recording||!state.stored)return;
    if((state.draft&&!state.saved||input.value.trim())&&!confirm('Opuścić rozmowę bez zapisywania ostatnich zmian?'))return;
    const fresh=!state.fresh;
    const {approvedRevision,...saved}=JSON.parse(state.stored);
    Object.assign(state,{draft:fresh?null:saved,fresh,recent:[],previous:null,saved:!fresh,
      approved:!fresh&&saved.format===2&&approvedRevision===saved.revision,metrics:[]});
    input.value='';
    status.textContent=fresh?'Poprzedni zapis zostaje na urządzeniu.':'Przywrócono zapis.';
    render();
  };
  function writable(){
    parent.PlannerData.assertWritable();
    if(localStorage.getItem(key)!==(state.stored??null)){
      status.textContent='Szkic zmienił się w innym oknie. Otwórz ponownie Okti przed zapisem.';
      return false;
    }
    return true;
  }
  function save(approve){
    if(!state.draft||recording||pending||(approve&&el('approve').hidden))return;
    try{
      if(!writable())return;
      if(state.fresh&&!confirm('Zastąpić poprzedni zapis nowym planem?'))return;
      const data=approve?{...state.draft,approvedRevision:state.draft.revision}:state.draft;
      const stored=JSON.stringify(data);
      localStorage.setItem(key,stored);
      Object.assign(state,{saved:true,stored,approved:approve,fresh:false});
      render();
      status.textContent=approve?'Wzorzec zatwierdzony na tym urządzeniu. Kalendarz bez zmian.':'Szkic zapisany na tym urządzeniu.';
    }catch{status.textContent='Nie udało się zapisać szkicu.'}
  }
  el('save').onclick=()=>save(false);
  el('approve').onclick=()=>save(true);
  el('undo').onclick=()=>{
    if(!state.previous||pending||recording)return;
    const old=state.previous;
    Object.assign(state,{draft:old.draft,recent:old.recent,previous:null,saved:old.stored===state.stored&&old.saved,
      approved:old.stored===state.stored&&old.approved});
    render();
    status.textContent='Cofnięto ostatnią zmianę w rozmowie.';
  };
  el('reset').onclick=()=>{
    if(state.fresh)return;
    if(!confirm('Usunąć rozmowę i zapisany na tym urządzeniu szkic rutyn?'))return;
    try{
      if(!writable())return;
      localStorage.removeItem(key);
      Object.assign(state,{draft:null,recent:[],saved:false,previous:null,stored:null,approved:false,metrics:[]});
      input.value=status.textContent='';
      render();
    }catch{status.textContent='Nie udało się usunąć szkicu.'}
  };
  async function send(blob){
    const text=input.value.trim();
    if(pending||recording||(!text&&!blob))return;
    const job=pending=new AbortController();
    controls();
    status.textContent='Okti analizuje wypowiedź…';
    try{
      const base=state.draft,started=Date.now();
      const routineVersion=parent.oktiRoutineVersion;
      if(base?.format===2&&routineVersion!==2)throw Error('Odśwież Okti, aby kontynuować rozmowę.');
      const {draft,transcription,metrics}=await parent.oktiRoutineTurn({draft:base,recent:state.recent,text,blob,signal:job.signal,routineVersion});
      if(job!==pending||state.draft!==base)return;
      if(routineVersion===2&&(draft?.format!==2||draft.revision!==(base?.revision||0)+1||!Array.isArray(draft.items)||!Array.isArray(draft.issues))){
        if(blob)input.value=transcription||'';
        throw Error('Odpowiedź nie pasuje do tej wersji szkicu. Spróbuj ponownie.');
      }
      state.previous=base?{draft:base,recent:state.recent.slice(),saved:state.saved,stored:state.stored,approved:state.approved}:null;
      state.draft=draft;
      state.saved=state.approved=false;
      state.recent.push({user:transcription,reply:draft.reply});
      while(state.recent.length>4||JSON.stringify(state.recent).length>12000)state.recent.shift();
      input.value=status.textContent='';
      render();
      if(metrics){
        state.metrics=[...(state.metrics||[]),{...metrics,clientMs:Date.now()-started}].slice(-30);
      }
    }catch(e){
      if(job!==pending)return;
      if(blob&&e.transcription)input.value=e.transcription;
      status.textContent=e.message||'Nie udało się uzyskać odpowiedzi.';
    }finally{if(job===pending){pending=null;controls()}}
  }
  function release(r){
    clearTimeout(r.timer);
    r.stream?.getTracks().forEach(t=>t.stop());
  }
  function cancel(){
    pending?.abort();
    pending=null;
    const r=recording;
    recording=null;
    if(r)release(r);
    status.textContent='';
    controls();
  }
  mic.onclick=async()=>{
    if(recording){
      if(recording.recorder?.state==='recording')recording.recorder.stop();
      return;
    }
    if(pending)return;
    const r=recording={};
    controls();
    try{
      r.stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(recording!==r){release(r);return}
      const recorder=r.recorder=new MediaRecorder(r.stream,{audioBitsPerSecond:64000}),parts=[];
      recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
      recorder.onerror=()=>{if(recording===r){cancel();status.textContent='Błąd nagrywania. Spróbuj ponownie.'}};
      recorder.onstop=()=>{
        release(r);
        if(recording!==r)return;
        recording=null;
        controls();
        const blob=new Blob(parts,{type:parts[0]?.type||recorder.mimeType});
        if(!blob.size||blob.size>4194304){status.textContent='Nagranie puste lub za duże. Spróbuj krócej.';return}
        send(blob);
      };
      recorder.start();
      status.textContent='Nagrywam. Po 3 minutach wyślę nagranie.';
      r.timer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},180000);
      controls();
    }catch{if(recording===r){cancel();status.textContent='Mikrofon niedostępny. Sprawdź uprawnienia lub wpisz wiadomość.'}}
  };
  el('form').onsubmit=e=>{e.preventDefault();send()};
  input.oninput=controls;
  el('cancel').onclick=cancel;
  el('close').onclick=()=>{cancel();panel.close()};
  panel.oncancel=cancel;
  window.addEventListener('pagehide',cancel);
})();
