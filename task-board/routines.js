(()=>{
  'use strict';
  const el=id=>document.getElementById('r-'+id);
  const panel=el('panel'), input=el('text'), mic=el('mic'), status=el('status');
  const key='okti-routines-v1';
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
    input.disabled=el('save').disabled=el('reset').disabled=busy;
    el('send').disabled=busy||!input.value.trim();
    mic.disabled=!!pending||!!input.value.trim()||!!(recording&&!recording.recorder);
    mic.textContent=recording?'Zakończ i wyślij':'Nagraj';
    mic.setAttribute('aria-pressed',String(!!recording));
    el('cancel').hidden=!busy;
    el('send').hidden=busy;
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
    for(const i of draft?.items||[]){
      const row=line(list,'article','');
      line(row,'strong',i.name);
      line(row,'span',[i.kind,i.timing,i.minutes&&i.minutes+' min',i.repeat,i.details].filter(Boolean).join(' · '));
      if(i.proposal)line(row,'em','Propozycja — '+i.proposal);
    }
    el('save').hidden=!draft?.items.length||state.saved;
    el('preview').querySelector('h2').textContent=state.saved?'Zapisany szkic':'Szkic dnia';
    controls();
    if(chat.lastElementChild)chat.lastElementChild.scrollIntoView({block:'start'});
  }
  el('open').onclick=()=>{
    panel.showModal();
    status.textContent='';
    if(!state.draft)try{
      const data=JSON.parse(localStorage.getItem(key));
      if(data&&Array.isArray(data.items)){state.draft=data;state.saved=true}
    }catch{status.textContent='Nie udało się odczytać zapisu.'}
    render();
  };
  el('save').onclick=()=>{
    try{
      parent.PlannerData.assertWritable();
      localStorage.setItem(key,JSON.stringify(state.draft));
      state.saved=true;
      render();
      status.textContent='Szkic zapisany na tym urządzeniu.';
    }catch{status.textContent='Nie udało się zapisać szkicu.'}
  };
  el('reset').onclick=()=>{
    if(!confirm('Usunąć rozmowę i zapisany na tym urządzeniu szkic rutyn?'))return;
    try{
      parent.PlannerData.assertWritable();
      localStorage.removeItem(key);
      Object.assign(state,{draft:null,recent:[],saved:false});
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
      const {draft,transcription}=await parent.oktiRoutineTurn({draft:state.draft,recent:state.recent,text,blob,signal:job.signal});
      if(job!==pending)return;
      state.draft=draft;
      state.saved=false;
      state.recent.push({user:transcription,reply:draft.reply});
      while(state.recent.length>4||JSON.stringify(state.recent).length>12000)state.recent.shift();
      input.value=status.textContent='';
      render();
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
