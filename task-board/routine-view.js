// Display order and pictures never change the facts sent to the model.
window.OktiRoutineView=(()=>{
  'use strict';
  const picture=[
    /pobud|budzik|wstaw|przebudz|obudz|wstać|wsta[wj]|wake up/i,
    /śniadan|sniadan|breakfast/i,
    /angiel|english/i,
    /tabletk|lekarstw|kapsuł|witamin|\blek(i|u|iem)?\b|medykament/i,
    /pływa|pływack|plywa|basen|swim/i,
    /czyta|książ|lektur|reading/i,
    /ćwicz|cwicz|trening|siłown|silown|hantl|workout/i,
    /kaw[ayę]|herbat|coffee/i
  ];
  const core=window.OktiRoutineCore;
  const shortDays=['Pn','Wt','Śr','Cz','Pt','So','Nd'];
  const repeatText=mask=>mask===127?'codziennie':core.weekdays.filter((_,i)=>mask&(1<<i)).join(', ');
  // Older drafts kept even exact clock times in the free-text timing field.
  // Use only an unambiguous single clock for ordering. Never overwrite the original timing.
  function displayTime(item){
    if(item.start||item.calculated)return {time:item.start||item.calculated.slice(0,5)};
    const match=item.timing?.trim().match(/^(?:(około|ok\.?|~|≈)|o|godz\.?)?\s*([01]?\d|2[0-3])(?:[:.]([0-5]\d))?$/i);
    if(!match||(!match[1]&&!match[3]))return {};
    return {time:match[2].padStart(2,'0')+':'+(match[3]||'00'),approximate:!!match[1]};
  }
  function clock(item){
    return displayTime(item).time;
  }
  function ordered(items){
    const byId=new Map(items.filter(i=>i.id).map(i=>[i.id,i]));
    function rank(item,depth=0){
      const time=clock(item);
      if(time){
        const [h,m]=time.split(':').map(Number);
        const offset=Number(item.calculated?.match(/\(\+(\d+) d\.\)/)?.[1]||item.dayOffset||0);
        return (offset*24+h)*60+m;
      }
      const prev=byId.get(item.after||item.immediateAfter);
      return prev&&depth<items.length?rank(prev,depth+1)+.001:1e6;
    }
    return [...items].sort((a,b)=>rank(a)-rank(b));
  }
  function node(tag,cls,value){
    const el=document.createElement(tag);
    el.className=cls;
    if(value!=null)el.textContent=value;
    return el;
  }
  function weekdayStrip(rule){
    const mask=core.week(rule);
    // A shift such as "po nocce" can't be expressed as a fixed weekly schedule.
    if(!mask&&rule?.trim())return node('small','r-repeat-rule',rule);
    const strip=node('span','r-weekdays');
    strip.setAttribute('role','img');
    strip.setAttribute('aria-label',mask?repeatText(mask):'Dni tygodnia do ustalenia');
    shortDays.forEach((name,i)=>{
      const selected=mask&(1<<i);
      strip.append(node('span',selected?'r-on-day':'r-free-day',selected?name:''));
    });
    return strip;
  }
  function paint(list,draft,onEdit,animate){
    const old=new Map([...list.children].map(row=>[row.dataset.id,{y:row.getBoundingClientRect().top,text:row.textContent}]));
    list.replaceChildren();
    if(!draft)return;
    const motion=animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let plan=draft;
    if(draft.format!==2&&parent.oktiRoutineVersion===2){
      try{plan=core.initial(draft)}catch{/* An unreadable older record remains view-only. */}
    }
    const questions=plan.issues||[];
    const orderedItems=ordered(plan.items);
    for(const [index,item] of orderedItems.entries()){
      const editable=plan.format===2&&!!item.id;
      const row=node(editable?'button':'article','r-item'+(item.paused?' r-paused':''));
      row.dataset.id=item.id||String(index);
      if(editable){
        row.type='button';
        row.setAttribute('aria-haspopup','dialog');
        row.onclick=()=>onEdit(item);
      }
      const {time,approximate}=displayTime(item);
      const stamp=node('span','r-hour');
      if(approximate)stamp.append(node('small','','około '));
      else if(time&&item.kind==='warunek')stamp.append(node('small','','do '));
      stamp.append(time||'—');
      const art=picture.findIndex(re=>re.test(item.name));
      const image=node('span','r-paint '+(art<0?'r-general':'r-art-'+art),art<0?[...item.name.trim()][0]?.toLocaleUpperCase('pl'):null);
      image.setAttribute('aria-hidden','true');
      const body=node('span','r-description');
      const heading=node('span','r-name-line');
      heading.append(node('strong','',item.name));
      if(item.minutes)heading.append(node('span','r-duration',item.minutes+' min'));
      body.append(heading,weekdayStrip(item.repeat||plan.repeat));
      const prev=plan.items.find(p=>p.id&&(p.id===item.immediateAfter||p.id===item.after));
      const relation=prev?(item.immediateAfter?'zaraz po ':'po ')+'„'+prev.name+'”':'';
      const nextDay=item.calculated?.match(/\(\+(\d+) d\.\)/)?.[1]||item.dayOffset;
      const duration=questions.find(q=>q.id===item.id&&q.field==='duration');
      const missing=item.kind==='blok'&&!item.minutes&&!['dismissed','deferred'].includes(duration?.status);
      const info=[(!time||item.calculated)&&item.timing,nextDay&&(Number(nextDay)===1?'następnego dnia':'+'+nextDay+' dni'),
        relation,item.details].filter(Boolean);
      if(info.length)body.append(node('small','',info.join(' · ')));
      if(item.paused)body.append(node('small','r-off','Wyłączona'));
      else if(missing)body.append(node('small','r-inferred',draft.active&&draft.active.id===item.id&&draft.active.field==='duration'?'Ile minut?':'Czas do ustalenia'));
      if(item.proposal)body.append(node('em','','Propozycja — '+item.proposal));
      const inferred=Object.entries(item.sources||{}).filter(([,v])=>v?.source==='inferred').map(([field])=>({
        start:'godzina',timing:'pora',repeat:'dni',minutes:'czas trwania',dayOffset:'dzień',name:'nazwa',
        after:'kolejność',immediateAfter:'kolejność',details:'szczegóły'
      })[field]).filter(Boolean);
      if(inferred.length)body.append(node('small','r-inferred','Z kontekstu · '+[...new Set(inferred)].join(', ')));
      for(const ex of item.exceptions||[]){
        const label=ex.skip?'pomiń':[ex.start||ex.timing,ex.minutes&&ex.minutes+' min',ex.details].filter(Boolean).join(' · ');
        body.append(node('small','r-exception',ex.date+' · '+label));
      }
      row.append(stamp,node('span','r-dot'+(time?'':' r-floating')),image,body);
      if(editable)row.append(node('span','r-chevron','›'));
      list.append(row);
    }
    if(!motion)return;
    const positions=[...list.children].map(row=>row.getBoundingClientRect().top);
    let incoming=0;
    for(const [i,row] of [...list.children].entries()){
      if(!row.animate)continue;
      const prior=old.get(row.dataset.id);
      if(!prior){
        const delay=Math.min(incoming++,6)*160;
        row.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:350,delay,fill:'backwards',easing:'ease-out'});
        row.querySelector('.r-paint').animate([{transform:'scale(.55) rotate(-6deg)'},{transform:'scale(1.07)',offset:.65},{transform:'none'}],{duration:420,delay,fill:'backwards',easing:'ease-out'});
      }else{
        const dy=prior.y-positions[i];
        if(dy&&Math.abs(dy)<list.clientHeight)row.animate([{transform:'translateY('+dy+'px)'},{transform:'none'}],{duration:360,easing:'ease-out'});
        if(prior.text!==row.textContent)row.animate([{background:'#d9ead4'},{background:'transparent'}],{duration:1350});
      }
    }
  }
  // An edit uses the same revision and issue handling as a spoken change.
  function revise(base,row,values,postpone=false){
    const plan=core.initial(JSON.parse(JSON.stringify(base)));
    const active=plan.active;
    const changed=Object.keys(values);
    const operations=row?[{action:'edit',id:row.id,date:'',changes:changed.map(field=>({field,value:String(values[field]),source:'user'}))}]:[];
    const issueUpdates=[];
    if(postpone){
      const old=plan.issues.find(q=>q.id===active.id&&q.field===active.field);
      issueUpdates.push({id:active.id,field:active.field,status:'deferred',priority:old?.priority||'useful',note:'Użytkownik chce wrócić do tej sprawy później.'});
    }
    const pausedHere=values.paused===true&&active?.id===row?.id;
    const allScheduled=active?.id==='plan'&&active.field==='repeat'&&plan.items.every(i=>
      i.id===row?.id?(values.paused??i.paused)||values.repeat||i.repeat||plan.repeat:i.paused||i.repeat||plan.repeat);
    const answered=postpone||pausedHere||allScheduled||row&&active?.id===row.id&&(
      active.field==='repeat'&&changed.includes('repeat')||
      active.field==='time'&&changed.includes('start')||active.field==='duration'&&changed.includes('minutes')||
      active.field==='activity'&&changed.includes('name')||active.field==='dependency'&&changed.includes('immediateAfter'));
    if(answered&&!postpone&&!pausedHere&&active.field!=='conflict'){
      issueUpdates.push({id:active.id,field:active.field,status:'resolved',priority:'useful',note:'Ustalono ręcznie.'});
    }
    const renameOnly=changed.length===1&&changed[0]==='name';
    const preserve=active&&!answered&&active.field!=='conflict';
    const turn={baseRevision:plan.revision,memory:plan.memory,operations,issueUpdates,
      move:{type:preserve?'respond':base.mode==='pause'?'pause':renameOnly?'respond':'review',id:'plan',field:'other',question:'',reply:'Rutyna zmieniona.'}};
    const {draft}=window.OktiRoutineCore.apply({plan},turn);
    if(preserve){
      draft.active=active;
      draft.question=active.question;
      draft.mode='ask';
      draft.reply=active.question;
    }else if(!draft.question)draft.reply=postpone?'Wrócimy do tego później.':renameOnly?'Nazwa zmieniona.':'Rutyna zmieniona.';
    return draft;
  }
  function editor(el,apply){
    let current=null;
    const dialog=el('edit');
    const days=shortDays.map((name,i)=>{
      const button=node('button','r-day',name);
      button.type='button';
      button.setAttribute('aria-label',core.weekdays[i]);
      button.onclick=()=>{
        current.mask^=1<<i;
        schedule();
      };
      return button;
    });
    el('days').replaceChildren(...days);
    function schedule(){
      const {mask,paused,rule,originalMask}=current;
      el('enabled').setAttribute('aria-checked',String(!paused));
      el('enabled').firstElementChild.textContent=paused?'Wyłączona':'Aktywna';
      days.forEach((day,i)=>{
        day.disabled=paused;
        day.setAttribute('aria-pressed',String(!!(mask&(1<<i))));
      });
      el('daily').hidden=paused||mask===127;
      el('week-info').textContent=paused?'Możesz ją włączyć ponownie.':
        mask===127?'Codziennie':mask?'Co tydzień':
        originalMask?'Wybierz dzień lub wyłącz rutynę.':rule?'Obecnie · '+rule:'Wybierz dni powtarzania';
      el('apply').disabled=!paused&&!!originalMask&&!mask;
    }
    el('enabled').onclick=()=>{
      current.paused=!current.paused;
      if(!current.mask)current.mask=current.originalMask;
      schedule();
    };
    el('daily').onclick=()=>{current.mask=127;schedule()};
    function fields(){
      const tied=el('keep').checked;
      el('clock').disabled=tied;
      el('clock-field').hidden=tied;
    }
    el('keep').onchange=fields;
    el('dismiss').onclick=()=>dialog.close();
    el('changes').onsubmit=e=>{
      e.preventDefault();
      const {item,base,originalTime,mask,originalMask,paused}=current;
      const values={},label=el('name').value.trim(),at=el('clock').value,len=el('duration').value;
      const error=msg=>{el('edit-error').textContent=msg};
      if(!paused&&originalMask&&!mask)return error('Zaznacz dzień lub wyłącz rutynę.');
      if(mask&&mask!==originalMask)values.repeat=repeatText(mask);
      if(paused!==!!item.paused)values.paused=paused;
      if(!label)return error('Podaj nazwę czynności.');
      if(label!==item.name)values.name=label;
      const detach=item.immediateAfter&&!el('keep').checked;
      if(!el('keep').checked&&(detach||at!==originalTime)){
        if(!at)return error('Wybierz godzinę lub zachowaj dotychczasową porę.');
        if(detach)values.immediateAfter='';
        values.start=at;
        if(detach&&item.calculated?.includes('(+1 d.)'))values.dayOffset=1;
      }
      if(!el('duration').disabled&&len!==String(item.minutes??'')){
        if(!len)return error('Podaj czas w minutach.');
        values.minutes=len;
      }
      if(Object.keys(values).length){
        const summary=[values.name&&'nazwa „'+label+'”',values.start&&'godzina '+at,values.minutes&&len+' min',
          values.repeat,values.paused!==undefined&&(paused?'wyłączam rutynę':'wznawiam rutynę')].filter(Boolean).join(', ');
        try{
          const draft=revise(base,item,values);
          apply(base,draft,'Zmieniam „'+item.name+'” — '+summary,{id:item.id,renameOnly:!!values.name&&Object.keys(values).length===1});
        }
        catch{return error('Nie udało się zastosować zmiany. Sprawdź dane i spróbuj ponownie.')}
        return;
      }
      dialog.close();
    };
    return (base,item)=>{
      const before=base.items.find(i=>i.id===item.immediateAfter);
      const originalTime=clock(item)||'';
      const rule=item.repeat||base.repeat||'';
      const mask=core.week(rule);
      current={base,item,originalTime,mask,originalMask:mask,rule,paused:!!item.paused};
      schedule();
      el('name').value=item.name;
      el('clock').value=originalTime;
      el('bound').hidden=!before;
      el('keep').checked=!!before;
      el('relation').textContent=before?'Zaraz po „'+before.name+'”':'';
      el('duration-field').hidden=el('duration').disabled=item.kind!=='blok'&&!item.minutes;
      el('duration').value=item.minutes??'';
      el('edit-error').textContent='';
      el('clock-hint').textContent=displayTime(item).approximate?'Godzina przybliżona':!originalTime&&item.timing?'Obecnie „'+item.timing+'”. Wybór godziny zastąpi tę porę.':'';
      fields();
      dialog.showModal();
      dialog.scrollTop=0;
    };
  }
  return {paint,editor,postpone:base=>revise(base,null,{},true)};
})();
