(()=>{
  'use strict';
  const el=id=>document.getElementById('r-'+id);
  const panel=el('panel'), input=el('text'), mic=el('mic'), status=el('status');
  const history=window.OktiRoutineHistory, key=history.prefix,exportChat=history.exporter(el);
  const state=parent.oktiRoutineSession??={draft:null,recent:[],saved:false};
  state.book??=history.empty();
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
    el('export').hidden=!state.book.turns.length||!!busy;
    el('history').disabled=el('fresh').disabled=input.disabled=el('reset').disabled=el('undo').disabled=busy;
    el('send').disabled=busy||!input.value.trim();
    mic.disabled=!!pending||!!input.value.trim()||!!(recording&&!recording.recorder);
    el('mic-label').textContent=recording?'Zakończ i wyślij':state.draft?'Odpowiedz':'Dotknij i mów';
    el('keyboard').hidden=busy;
    el('later').disabled=busy;
    panel.classList.toggle('r-busy',busy);
    for(const row of el('list').querySelectorAll('button'))row.disabled=busy;
    mic.setAttribute('aria-pressed',String(!!recording));
    el('cancel').hidden=!busy;
    el('send').hidden=busy;
  }
  const view=window.OktiRoutineView;
  const edit=view.editor(el,applyTouch);
  function compose(open){
    el('compose').hidden=!open;
    el('keyboard').setAttribute('aria-expanded',String(open));
    panel.classList.toggle('typing',open);
    if(!open)input.blur();
  }
  el('keyboard').onclick=()=>{
    compose(el('compose').hidden);
    if(!el('compose').hidden)input.focus();
  };
  function remember(){
    return state.draft?{draft:state.draft,recent:state.recent.slice(),approved:state.approved}:null;
  }
  function applyTouch(base,draft,user,edit=null){
    if(state.draft!==base||pending||recording)throw Error('Lista rutyn uległa zmianie');
    state.previous=remember();
    state.book.turns.push({at:Date.now(),user,reply:draft.reply,local:true});
    Object.assign(state,{draft,recent:history.recent(state.book.turns)});
    status.textContent='';
    persist(edit?.renameOnly&&state.previous.approved);
    if(!edit)return render(true);
    // Let the browser return focus to the existing opener before replacing the list.
    el('edit').close();
    el('log').open=false;
    compose(false);
    render(false,edit.id);
  }
  el('later').onclick=()=>{
    try{applyTouch(state.draft,view.postpone(state.draft),'Ustalę później.')}
    catch{status.textContent='Nie udało się odłożyć pytania. Spróbuj odpowiedzieć głosowo.'}
  };
  function render(animate=false,editedId=null){
    const {book,draft}=state,chat=el('chat'),list=el('list');
    const scroll=el('scroll'),oldTop=scroll.scrollTop;
    chat.replaceChildren();
    el('count').textContent=book.turns.length?'Liczba wymian · '+book.turns.length:'Rozmowa z Okti';
    panel.classList.toggle('r-welcome',!draft);
    el('intro').hidden=!!draft;
    el('local').hidden=!!draft;
    el('response').hidden=!draft;
    el('log').hidden=!draft&&!state.stored;
    if(!draft)el('log').open=false;
    el('later').hidden=!draft?.active||!draft.question||draft.active.field==='conflict';
    const last=book.turns.at(-1),reply=draft?.reply||'';
    // Keep the original transcript intact, including old messages about retired controls.
    const obsolete=/\b(?:szkic\w*|wzorzec|wzorc\w*)\b/i.test(reply);
    el('say').textContent=draft?.question||((last?.local&&!last.undone)||obsolete?'':reply);
    if(!draft)line(chat,'p','Jak chciałbyś, żeby wyglądał Twój dzień? Opowiedz po swojemu, nawet jeśli nie znasz jeszcze godzin.');
    if(book.initial)line(chat,'p',book.initial);
    for(const t of book.turns){
      line(chat,'p',(t.local?'Ręcznie · ':'')+t.user,t.undone?'mine r-reverted':'mine');
      line(chat,'p',t.reply,t.undone?'r-reverted':'');
      if(t.undone)line(chat,'p','Cofnięto tę zmianę','r-event');
    }
    if(draft&&(!chat.lastElementChild||book.turns.at(-1)?.undone))line(chat,'p',draft.reply);
    const question=draft?.question;
    const latest=chat.lastElementChild;
    if(question && latest?.textContent.endsWith(question)){
      latest.textContent=latest.textContent.slice(0,-question.length).trim();
      line(latest,'strong',question,'r-question');
    }
    input.placeholder=question?'Twoja odpowiedź…':'Opowiedz o swoim dniu…';

    el('preview').hidden=!draft;
    const hasPlan=!!draft?.items?.length;
    const conflicts=draft?.conflicts||[];
    el('repeat').hidden=!draft?.repeat;
    el('repeat').textContent=(draft?.sources?.repeat?.source==='inferred'?'Z kontekstu · ':'')+(draft?.repeat||'');
    view.paint(list,draft,item=>{
      if(!pending&&!recording&&draft===state.draft)edit(draft,item);
    },animate);
    const review=el('review');
    review.textContent='';
    const warnings=[];
    for(const x of conflicts.slice(0,3)){
      const name=id=>draft.items.find(i=>i.id===id)?.name;
      warnings.push('Sprawdź godziny · '+name(x.other)+' i '+name(x.id)+' ('+x.minutes+' min).');
    }
    if(hasPlan&&!question&&draft.format===2&&!draft.repeat&&draft.items.some(i=>!i.paused&&!i.repeat))warnings.push('Dotknij czynności, aby wybrać dni tygodnia.');
    review.hidden=!warnings.length;
    review.textContent=warnings.join(' ');
    el('undo').hidden=!state.previous;
    el('fresh').hidden=!state.stored&&!book.turns.length;
    el('fresh').textContent=state.fresh?'Wróć do moich rutyn':'Nowa rozmowa';
    el('reset').hidden=!!state.fresh||!draft;
    controls();
    if(editedId){
      scroll.scrollTop=oldTop;
      const row=[...list.children].find(r=>r.dataset.id===editedId);
      if(row){
        row.focus({preventScroll:true});
        const reveal=()=>{
          if(!row.isConnected||!panel.open||document.activeElement!==row)return;
          const box=row.getBoundingClientRect(),clip=scroll.getBoundingClientRect();
          if(box.top<clip.top||box.height>=clip.height)scroll.scrollTop+=box.top-clip.top;
          else if(box.bottom>clip.bottom)scroll.scrollTop+=box.bottom-clip.bottom;
        };
        window.requestAnimationFrame?.(reveal);
      }
    }else if(!draft||!animate||!state.previous)scroll.scrollTop=0;
  }
  function warning(text=''){
    el('warning').textContent=text;
    el('warning').hidden=!text;
  }
  function storeList(keepLegacyApproval=false){
    const data={...state.draft};
    // Keep an existing approval only for clients still on the previous release.
    if(keepLegacyApproval)data.approvedRevision=data.revision;
    if(state.book.stamp&&!state.atRisk)data.historyId=state.book.id;
    const stored=JSON.stringify(data);
    localStorage.setItem(key,stored);
    Object.assign(state,{saved:true,stored,approved:keepLegacyApproval});
  }
  function persist(keepLegacyApproval=false){
    // An explicitly separate conversation lives in its own history entry. Opening it or
    // starting a new one must never silently replace the user's existing routine list.
    const updateList=!state.fresh&&(state.draft.items.length>0||!!state.stored);
    state.saved=state.approved=false;
    let current=false;
    try{
      current=writable();
      history.write(state.book,state.draft,current);
      state.atRisk=false;
      warning();
    }catch{
      state.atRisk=true;
      warning('Nie udało się zapisać historii. Wyeksportuj rozmowę przed zamknięciem.');
    }
    if(!current||!updateList)return;
    try{
      storeList(keepLegacyApproval);
    }catch{
      status.textContent=state.atRisk?'Nie udało się zapisać rutyn. Wyeksportuj rozmowę przed zamknięciem.':'Zmiana jest tylko w historii rozmowy. Sprawdź wolne miejsce na urządzeniu.';
      return;
    }
    // If only the smaller list fits, don't re-open a stale transcript next time.
    if(state.atRisk)try{history.select('saved')}catch{
      warning('Lista zapisana. Nie udało się zapamiętać ostatniej rozmowy. Wyeksportuj ją przed zamknięciem.');
    }
  }
  function use(book,draft,saved=false,approved=false,fresh=false){
    Object.assign(state,{book,draft,saved,approved,fresh,previous:null,atRisk:false,
      recent:history.recent(book.turns),metrics:book.turns.map(t=>t.metrics).filter(Boolean).slice(-30)});
    input.value=status.textContent='';
    compose(false);el('log').open=false;
    warning();
  }
  function savedDraft(){
    const data=JSON.parse(state.stored||'null');
    if(data&&!Array.isArray(data.items))throw Error();
    const {approvedRevision,historyId,...draft}=data||{};
    return {draft:data?draft:null,historyId,approved:data?.format===2&&Number.isInteger(approvedRevision)&&approvedRevision===data.revision};
  }
  function resume(record){
    const {draft,...book}=record;
    const saved=savedDraft();
    const same=saved.historyId===book.id;
    const exact=(same||!saved.historyId)&&JSON.stringify(saved.draft)===JSON.stringify(draft);
    use(book,draft,exact,exact&&saved.approved,!!state.stored&&!same&&!exact);
  }
  function restore(){
    const {draft,historyId,approved}=savedDraft();
    const record=history.read(historyId);
    if(record&&JSON.stringify(record.draft)===JSON.stringify(draft))resume(record);
    else use(history.empty(draft?.reply),draft,!!draft,approved);
  }
  function choose(){
    try{history.select(state.book.stamp?state.book.id:state.fresh?'new':'saved')}
    catch{warning('Nie udało się zapamiętać wyboru rozmowy.')}
  }
  el('open').onclick=()=>{
    panel.showModal();
    status.textContent='';
    if(!state.initialized||(!state.fresh&&(!state.draft||state.saved)))try{
      const stored=localStorage.getItem(key);
      if(!state.initialized||stored!==state.stored){
        state.stored=stored;
        const active=history.active(),record=history.read(active);
        if(record)resume(record);
        else if(active==='new'&&stored)use(history.empty(),null,false,false,true);
        else restore();
        state.initialized=true;
      }
    }catch{warning('Nie udało się odczytać ostatniej rozmowy. Sprawdź Historię.')}
    render();
  };
  function canLeave(){
    return !pending&&!recording&&(!state.atRisk||confirm('Rozmowa nie jest zapisana. Opuścić ją bez eksportu?'))&&
      (!input.value.trim()||confirm('Pominąć niewysłaną wiadomość?'));
  }
  function newChat(){
    if(!canLeave())return;
    use(history.empty(),null,false,false,!!state.stored);
    choose();
    if(el('archive').open)el('archive').close();
    if(!state.atRisk)status.textContent=state.stored?'Twoje dotychczasowe rutyny pozostają bez zmian.':'Nowa rozmowa.';
    render();
  }
  el('new').onclick=newChat;
  el('fresh').onclick=()=>{
    if(!state.fresh)return newChat();
    if(!canLeave())return;
    try{
      if(!writable())return;
      restore();
      choose();
      status.textContent='';
      render();
    }catch{status.textContent='Nie udało się wczytać rutyn.'}
  };
  el('export').onclick=()=>exportChat(state.book,state.draft);
  el('back').onclick=()=>el('archive').close();
  function showArchive(){
    const archive=el('archive'),records=el('records');
    records.replaceChildren();
    function button(container,text,action,cls=''){
      const b=line(container,'button',text,cls);
      b.type='button';
      b.onclick=action;
    }
    try{
      const logs=history.all().filter(r=>r.id!==state.book.id);
      if(state.book.turns.length)logs.unshift({...state.book,draft:state.draft});
      if(!logs.length)line(records,'p','Nie masz jeszcze rozmów.');
      for(const record of logs){
        if(record.damaged){line(records,'p','Nie można odczytać jednej z rozmów.');continue}
        const active=record.id===state.book.id,card=line(records,'article','');
        line(card,'strong',(active?'Teraz · ':'')+history.date(record.updated||Date.now()));
        const first=record.turns[0]?.user||'';
        line(card,'p',first.slice(0,84)+(first.length>84?'…':''));
        line(card,'span','Liczba wymian · '+record.turns.length,'r-label');
        const actions=line(card,'div','','r-actions');
        button(actions,active?'Wróć':'Otwórz',()=>{
          if(active){archive.close();return}
          if(!canLeave())return;
          try{
            if(!writable())return;
            const current=history.read(record.id);
            if(!current){showArchive();return}
            resume(current);
            choose();
            archive.close();
            render();
          }catch{line(card,'p','Nie udało się otworzyć rozmowy.')}
        });
        button(actions,'Eksportuj',()=>exportChat(record,record.draft));
        button(actions,'Usuń',()=>{
          const mine=active&&!state.fresh;
          if(!confirm(mine?'Usunąć rozmowę i statystyki? Twoje rutyny zostaną.':'Usunąć z historii tę rozmowę wraz z jej listą rutyn i statystykami?'))return;
          try{
            // Older versions could keep the only up-to-date list inside the conversation.
            if(mine&&!state.saved&&state.draft?.items.length){
              if(!writable()){line(card,'p',status.textContent);return}
              storeList();
            }
            history.remove(record);
            if(active){
              restore();
              choose();
              render();
            }
            showArchive();
          }catch{line(card,'p','Nie udało się usunąć rozmowy. Odśwież historię.')}
        },'r-remove');
      }
    }catch{line(records,'p','Nie udało się odczytać historii na tym urządzeniu.')}
    if(!archive.open)archive.showModal();
    archive.scrollTop=0;
  }
  el('history').onclick=showArchive;
  function writable(){
    parent.PlannerData.assertWritable();
    if(localStorage.getItem(key)!==(state.stored??null)){
      status.textContent='Rutyny zmieniły się w innym oknie. Otwórz ponownie Okti, aby zobaczyć aktualną listę.';
      return false;
    }
    return true;
  }
  el('undo').onclick=()=>{
    if(!state.previous||pending||recording)return;
    const old=state.previous;
    Object.assign(state,{draft:old.draft,recent:old.recent,previous:null});
    state.book.turns.at(-1).undone=true;
    status.textContent='';
    persist(old.approved);
    render();
    if(!status.textContent&&!state.atRisk)status.textContent='Cofnięto ostatnią zmianę.';
  };
  el('reset').onclick=()=>{
    if(state.fresh)return;
    if(!confirm('Usunąć wszystkie rutyny i bieżącą rozmowę z tego urządzenia?'))return;
    try{
      if(!writable())return;
      history.remove(state.book);
      localStorage.removeItem(key);
      state.stored=null;
      use(history.empty(),null);
      input.value=status.textContent='';
      render();
    }catch{status.textContent='Nie udało się usunąć rutyn.'}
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
        throw Error('Odpowiedź nie pasuje do obecnej listy rutyn. Spróbuj ponownie.');
      }
      state.previous=remember();
      state.draft=draft;
      const timing=metrics?{...metrics,clientMs:Date.now()-started}:null;
      state.book.turns.push({at:Date.now(),user:transcription,reply:draft.reply,voice:!!blob,metrics:timing});
      // This bounded context is the only conversation text sent back to the model.
      state.recent=history.recent(state.book.turns);
      if(timing)state.metrics=[...(state.metrics||[]),timing].slice(-30);
      input.value=status.textContent='';
      persist();
      compose(false);el('log').open=false;
      render(true);
    }catch(e){
      if(job!==pending)return;
      if(blob&&e.transcription)input.value=e.transcription;
      if(input.value)compose(true);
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
    compose(false);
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
