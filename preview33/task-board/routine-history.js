// Text and diagnostics stay in the local archive. Never append them to a Worker draft.
window.OktiRoutineHistory=(()=>{
  'use strict';
  const prefix=(location.pathname.includes('/preview33/')?'planner-preview-33:':'')+'okti-routines-v1';
  const key=prefix+':conversation:',activeKey=prefix+':current';
  const date=ms=>new Date(ms).toLocaleString('pl-PL');
  const id=()=>crypto.randomUUID();
  const validId=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);
  function empty(initial=''){
    return {id:id(),initial,turns:[],stamp:null};
  }
  function read(name){
    if(!validId(name))return null;
    const record=JSON.parse(localStorage.getItem(key+name));
    if(record===null)return null;
    if(record.id!==name||!Array.isArray(record.turns)||!record.turns.every(t=>typeof t.user==='string'&&typeof t.reply==='string')
       ||!Array.isArray(record.draft?.items))throw Error('Nieczytelna rozmowa');
    return record;
  }
  function all(){
    const list=[];
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(!k?.startsWith(key))continue;
      try{
        const entry=read(k.slice(key.length));
        if(entry)list.push(entry);
      }catch{list.push({damaged:true,updated:0})}
    }
    return list.sort((a,b)=>b.updated-a.updated);
  }
  function select(name){
    parent.PlannerData.assertWritable();
    localStorage.setItem(activeKey,name||'new');
  }
  function active(){return localStorage.getItem(activeKey)}
  function write(book,draft,activate=true){
    parent.PlannerData.assertWritable();
    const previous=read(book.id);
    // Keep a separate copy if another window continued or removed this one.
    if(!activate||(previous?.stamp??null)!==book.stamp)book.id=id();
    const stamp=id(),updated=Date.now();
    localStorage.setItem(key+book.id,JSON.stringify({...book,draft,stamp,updated}));
    Object.assign(book,{stamp,updated});
    if(activate)select(book.id);
  }
  function remove(book){
    parent.PlannerData.assertWritable();
    if((read(book.id)?.stamp??null)!==book.stamp)throw Error('Rozmowa zmieniona');
    if(active()===book.id)localStorage.removeItem(activeKey);
    localStorage.removeItem(key+book.id);
  }
  function recent(turns){
    const result=[];
    for(let n=turns.length-1;n>=0&&result.length<4;n--){
      const {user,reply,undone}=turns[n];
      if(undone)continue;
      result.unshift({user,reply});
      if(JSON.stringify(result).length>12000){result.shift();break}
    }
    return result;
  }
  function format(book,draft){
    const {turns}=book;
    const rows=['Okti · Rutyny','Rozmowa z '+date(turns[0].at),'Liczba wymian · '+turns.length,''];
    if(book.initial)rows.push('Kontynuacja wcześniejszej listy rutyn. Wcześniejsza rozmowa jest niedostępna.','Okti — '+book.initial,'');
    for(const [i,t] of turns.entries()){
      rows.push((i+1)+'. '+date(t.at)+' · '+(t.local?'edycja ręczna':t.voice?'głos po transkrypcji':'tekst')+(t.undone?' · zmiana cofnięta':''),
        'Ty — '+t.user,'Okti — '+t.reply,'');
    }
    rows.push('PLAN PO ROZMOWIE',draft.repeat||'');
    for(const item of draft.items){
      const prev=draft.items.find(p=>p.id&&(p.id===item.after||p.id===item.immediateAfter));
      const relation=prev?(item.immediateAfter?'zaraz po ':'po ')+prev.name:'';
      rows.push('• '+[item.name,item.start||item.timing||item.calculated,item.dayOffset?'następnego dnia':'',
        item.minutes&&item.minutes+' min',relation,item.repeat||draft.repeat,item.paused&&'Wyłączona',item.details,item.proposal&&'propozycja '+item.proposal].filter(Boolean).join(' · '));
      for(const ex of item.exceptions||[])rows.push('  '+ex.date+' · '+(ex.skip?'pomiń':[ex.start||ex.timing,ex.minutes&&ex.minutes+' min',ex.details].filter(Boolean).join(' · ')));
    }
    for(const item of draft.issues||[]){
      if(item.status==='open'||item.status==='deferred')rows.push((item.status==='open'?'Otwarte':'Odłożone')+' · '+(draft.items.find(i=>i.id===item.id)?.name||'Plan')+' · '+(item.note||item.field));
    }
    rows.push('','STATYSTYKI','Czasy w ms. Tokeny z pamięci podręcznej mieszczą się w wejściu, a tokeny rozumowania w wyjściu.',
      'Brak pomiaru oznaczono kreską. Transkrypcja jest liczona osobno.','');
    const sum=(arr,key)=>arr.length&&arr.every(m=>Number.isFinite(m?.[key]))?arr.reduce((s,m)=>s+m[key],0):'–';
    const usage=arr=>'wejście '+sum(arr,'input')+' · wyjście '+sum(arr,'output');
    const stt=turns.filter(t=>t.voice).map(t=>t.metrics?.transcription);
    rows.push('Model łącznie · '+usage(turns.filter(t=>!t.local).map(t=>t.metrics)));
    if(stt.length)rows.push('Transkrypcja łącznie · '+usage(stt));
    for(const [i,t] of turns.entries()){
      if(t.local){rows.push('','Tura '+(i+1)+' · lokalnie, bez wywołania API');continue}
      const m=t.metrics||{},s=m.transcription;
      const source=({model:'model',guard:'reguła aplikacji',none:'brak pytania'})[m.source]||'–';
      rows.push('','Tura '+(i+1)+' · '+[m.model,m.effort,m.build,m.move].filter(Boolean).join(' · '),
        'Pytanie · '+source+' · oczekiwanie '+(m.clientMs??'–')+' · model '+(m.modelMs??'–'),
        usage([m])+' · z pamięci '+(m.cached??'–')+' · rozumowanie '+(m.reasoning??'–'));
      if(s)rows.push('Transkrypcja · '+[s.model,s.ms,usage([s]),'w tym audio '+(s.audio??'–')].join(' · '));
    }
    return rows.join('\n')+'\n';
  }
  function exporter(el){
    const output=el('output'),area=el('transcript'),note=el('export-note');
    let filename;
    el('done').onclick=()=>output.close();
    output.onclose=()=>{area.value=''};
    el('copy').onclick=async()=>{
      try{await navigator.clipboard.writeText(area.value);note.textContent='Skopiowano całą rozmowę.'}
      catch{area.focus();area.select();area.setSelectionRange(0,area.value.length);note.textContent='Wybierz „Kopiuj” w menu zaznaczonego tekstu.'}
    };
    el('download').onclick=()=>{
      try{
        const url=URL.createObjectURL(new Blob([area.value],{type:'text/plain;charset=utf-8'}));
        const link=document.createElement('a');
        link.href=url;link.download=filename;output.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      }catch{note.textContent='Nie można pobrać pliku. Skopiuj tekst rozmowy.'}
    };
    return async (book,draft)=>{
      if(!book.turns.length)return;
      const text=format(book,draft);
      filename='Okti-Rutyny-'+new Date(book.turns[0].at).toISOString().slice(0,19).replaceAll(':','-')+'.txt';
      try{
        const files=[new File([text],filename,{type:'text/plain'})];
        if(navigator.share&&navigator.canShare?.({files})){
          await navigator.share({files,title:'Okti · Rutyny'});
          return;
        }
      }catch(e){if(e.name==='AbortError')return}
      note.textContent='Plik zawiera rozmowę, rutyny i statystyki. Udostępnij go tylko wybranej osobie.';
      area.value=text;
      if(!output.open)output.showModal();
      area.scrollTop=0;
    };
  }
  return {prefix,empty,read,active,select,all,write,remove,recent,exporter,format,date};
})();
