'use strict';
// Isolated task scheduling. The recording is transcribed once and cannot dispatch
// a calendar-event creation or a change to an unrelated entry.
window.OktiPaperVoice=(()=>{
  function plannerDuration(text){
  let t=String(text||'').toLowerCase().trim().replace(/[.!?,]+/g,' ').replace(/\s+/g,' ').trim();
  t=t.replace(/^(?:no przecież powiedziałem|przecież powiedziałem|powiedziałem|niech trwa|ma trwać|przez|na)\s+/,'');
  if(/^(?:kwadrans|kwadransik)$/.test(t))return 15;
  if(t==='pół godziny')return 30;if(t==='półtorej godziny')return 90;
  const values={'zero':0,'jeden':1,'jedną':1,'jedna':1,'dwa':2,'dwie':2,'trzy':3,'cztery':4,'pięć':5,'sześć':6,'siedem':7,'osiem':8,'dziewięć':9,'dziesięć':10,'jedenaście':11,'dwanaście':12,'trzynaście':13,'czternaście':14,'piętnaście':15,'szesnaście':16,'siedemnaście':17,'osiemnaście':18,'dziewiętnaście':19,'dwadzieścia':20,'trzydzieści':30,'czterdzieści':40,'pięćdziesiąt':50};
  const number=x=>/^\d+$/.test(x)?Number(x):x.split(' ').every(p=>p in values)?x.split(' ').reduce((a,p)=>a+values[p],0):null;
  const m=t.match(/^(?:(.+?)\s+)?(minut(?:y|ę)?|godzin(?:y|ę|a)?)(?:\s+i\s+(.+?)\s+minut(?:y|ę)?)?$/);
  if(!m)return null;const n=m[1]?number(m[1]):m[2].startsWith('godzin')?1:null,extra=m[3]?number(m[3]):0;
  const total=n===null||extra===null?null:n*(m[2].startsWith('godzin')?60:1)+extra;
  return total>0&&total<1440?total:null;
}
function plannerMinutes(time){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))return null;const [h,m]=time.split(':').map(Number);return h*60+m;}
function plannerClock(minutes){minutes=((minutes%1440)+1440)%1440;return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');}
function dialogueClockMentions(text,pending){
  let t=String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l');
  if(/notatk|nazwij|tytul|nazwa|lokalizac|adres/.test(t))return [];
  if(!/godzin|spotkani|wydarzeni|(?:^|\s)(?:od|do|o|na)\s/.test(t)&&!['start','duration','hour'].includes(pending?.kind))return [];
  t=t.split(/(?:\bnie[, .]+|\bpoprawka[, .]+|\btylko\s+)/).at(-1);
  const stems=['pierwsz','drug','trzec','czwart','piat','szost','siodm','osm','dziewiat','dziesiat','jedenast','dwunast','trzynast','czternast','pietnast','szesnast','siedemnast','osiemnast','dziewietnast','dwudziest'];
  const token='(?:dwudziest\\w*\\s+(?:pierwsz|drug|trzec)\\w*|'+stems.map(x=>x+'\\w*').join('|')+'|(?:[01]?\\d|2[0-3])(?::[0-5]\\d)?)';
  const regex=new RegExp('(?:^|\\s)(?:(od|do|o|na)\\s+)?(?:godzin\\w*\\s+)?('+token+')(?![\\w:])','g');
  const out=[];
  for(const m of t.matchAll(regex)){
    if(!m[1]&&!m[2].includes(':')&&!['start','duration','hour'].includes(pending?.kind))continue;
    if(/^\s*(?:minut\w*|min\b|godzin\w*|styczni\w*|lut\w*|marc\w*|kwietni\w*|maj\w*|czerwc\w*|lipc\w*|sierpni\w*|wrzesni\w*|pazdziernik\w*|listopad\w*|grudni\w*)\b/.test(t.slice(m.index+m[0].length)))continue;
    const raw=m[2];let hour,minute=0,explicit=raw.includes(':');
    if(/^\d/.test(raw)){const parts=raw.split(':');hour=Number(parts[0]);minute=Number(parts[1]||0)}
    else {hour=stems.findIndex(x=>raw.startsWith(x))+1;if(hour===20&&raw.includes(' '))hour+=stems.findIndex(x=>raw.split(' ')[1].startsWith(x))+1;}
    if(hour<0||hour>23)continue;
    const tail=t.slice(m.index+m[0].length).match(/^\s+((?:dwadzie[a-z]*|trzydziesci|czterdziesci|piecdziesiat|[a-z]+)(?:\s+[a-z]+)?)/);
    if(tail){const n=plannerDuration(tail[1].replace(/dwadziescia/g,'dwadzieścia').replace(/trzydziesci/g,'trzydzieści').replace(/czterdziesci/g,'czterdzieści').replace(/piecdziesiat/g,'pięćdziesiąt').replace(/piec/g,'pięć').replace(/szesc/g,'sześć').replace(/siedem/g,'siedem').replace(/dziewiec/g,'dziewięć')+' minut');if(n&&n<60)minute=n;}
    if(/po poludniu|wieczor/.test(t)){hour=hour%12+12;explicit=true}
    if(/rano|w nocy|nad ranem/.test(t)){hour=hour%12;explicit=true}
    const field=m[1]==='do'?'endTime':m[1]||pending?.kind==='start'?'startTime':pending?.kind==='duration'?'endTime':pending?.field||'startTime';
    const time=plannerClock(hour*60+minute);
    out.push({field,time,ambiguous:!explicit&&hour>=1&&hour<=12,choices:[plannerClock(hour%12*60+minute),plannerClock((hour%12+12)*60+minute)]});
  }
  return out;
}
function dialogueResolveHour(text,pending){
  const t=String(text).toLowerCase();
  if(/po południu|po poludniu|wieczor/.test(t))return pending.choices[1];
  if(/rano|w nocy|nad ranem/.test(t))return pending.choices[0];
  const mentions=dialogueClockMentions(text,{kind:'hour',field:pending.field});
  const exact=mentions.filter(m=>!m.ambiguous).map(m=>m.time);
  if(exact.length&&exact.every(x=>x===exact[0])&&pending.choices.includes(exact[0]))return exact[0];
  return null;
}
function conversationHourChoice(text,state,history){
  const choices=(state.activeHourChoice||state.conversationAmbiguity)?.choices||null;
  const t=dialoguePlain(String(text).replace(/\b([ap])\s*\.\s*m\s*\.?/gi,'$1m').replace(/:/g,'zzcolonzz')).replace(/zzcolonzz/g,':').replace(/\b([ap])\s+m\b/g,'$1m').trim();
  if(choices&&/^(?:pierwsza opcja|pierwsza z nich)$/.test(t))return choices[0];
  if(choices&&/^(?:druga opcja|druga z nich)$/.test(t))return choices[1];
  const mentions=dialogueClockMentions(/^(?:na|o|do)\s/.test(t)?t:'o '+t,{kind:'hour',field:'startTime'});
  if(mentions.length!==1)return null;
  const m=mentions[0],minutes=plannerMinutes(m.time),hour=Math.floor(minutes/60);
  const pm=/\bpm\b|po poludniu/.test(t),am=/\bam\b|rano|w nocy|nad ranem/.test(t);
  if(am&&pm)return null;
  if(pm&&hour>12)return m.time;
  if((am||pm)&&hour>=1&&hour<=12)return plannerClock((hour%12+(pm?12:0))*60+minutes%60);
  if(!choices)return null;
  // Accept only short choices, not questions or unrelated commands.
  if(!/^(?:(?:na|o|do)\s+)?(?:godzine\s+)?(?:\d{1,2}(?::\d{2})?|[a-z]+)\.?$/.test(t))return null;
  return choices.includes(m.time)?m.time:null;
}
function conversationHourMentions(text,state,inputSource='text'){
  const normalized=String(text).replace(/\b([ap])\s*\.\s*m\s*\.?/gi,'$1m');
  if(/\b[ap]\s*m\b/i.test(normalized))return [];
  if(/\?\s*$/.test(text)||/^(dlaczego|czemu|czy|wyjasnij)\b/.test(dialoguePlain(text)))return [];
  const short=/^(?:(?:na|o|do)\s+)?(?:godzin\w*\s+)?(?:[a-z]+|\d{1,2}(?::\d{2})?)(?:\s+(?:rano|w nocy|po poludniu))?\.?$/.test(dialoguePlain(text));
  const pending={kind:short?'hour':undefined,field:(state.activeHourChoice||state.conversationAmbiguity)?.field||(state.pendingField==='endTime'?'endTime':'startTime')};
  return dialogueClockMentions(normalized,pending).map(m=>inputSource==='audio'&&plannerMinutes(m.time)>=60&&plannerMinutes(m.time)<780&&!/rano|w nocy|nad ranem|po poludniu|wieczor/.test(dialoguePlain(text))?{...m,ambiguous:true,choices:[plannerClock(plannerMinutes(m.time)%720),plannerClock(plannerMinutes(m.time)%720+720)]}:m);
}
  const dialoguePlain=plannerSearchText;
  const months='stycznia lutego marca kwietnia maja czerwca lipca sierpnia wrzesnia pazdziernika listopada grudnia'.split(' ');
  const weekdays=['niedziel','poniedzial','wtor','srod','czwart','piat','sobot'];
  const pad=n=>String(n).padStart(2,'0');
  function parseDate(text,now){
    const shift=n=>iso(new Date(now.getFullYear(),now.getMonth(),now.getDate()+n,12));
    const date=(day,month,year)=>{
      const y=year?Number(year):now.getFullYear()+(Number(month)<now.getMonth()+1||(Number(month)===now.getMonth()+1&&Number(day)<now.getDate())?1:0);
      return (y<100?2000+y:y)+'-'+pad(+month)+'-'+pad(+day);
    };
    const dates=[];
    const monthPattern=new RegExp('\\b(\\d{1,2})\\.? +('+months.join('|')+')(?: +(\\d{4}))?\\b','g');
    let rest=text
      .replace(/\b(\d{4}-\d\d-\d\d)\b/g,(_,d)=>{dates.push(d);return ' ';})
      .replace(monthPattern,(_,d,m,y)=>{dates.push(date(d,months.indexOf(m)+1,y));return ' ';})
      .replace(/\b(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?\b/g,(_,d,m,y)=>{dates.push(date(d,m,y));return ' ';})
      .replace(/\b(dzisiaj|dzis|jutro|pojutrze|za (?:\d{1,3}|dwa|trzy) dni|za tydzien)\b/g,m=>{
        dates.push(shift(m.startsWith('dzis')?0:m==='jutro'?1:m==='za tydzien'?7:m==='za trzy dni'?3:parseInt(m.slice(3))||2));return ' ';
      })
      .replace(/\b(poniedzialek|poniedzialku|wtorek|wtorku|srode|sroda|czwartek|czwartku|piatek|piatku|sobote|sobota|niedziele|niedziela)\b/g,m=>{
        const target=weekdays.findIndex(w=>m.startsWith(w));
        let n=(target-now.getDay()+7)%7;
        if(!n&&/nastepn|przyszl/.test(text))n=7;
        dates.push(shift(n));return ' ';
      });
    return {rest,day:dates[0],invalid:dates.some(x=>x!==dates[0]||!isValidPlannerDate(x))};
  }
  function parse(raw,source,previous={},now=new Date()){
    const plain=dialoguePlain(raw);
    if(/^(?:nie |to |ale |mam |teraz |jednak |chodzi mi o )*(?:inna sprawa|cos innego|inne pytanie|inny temat|nie o to chodzi|nie chodzi o (?:te kartke|to zadanie))\b/.test(plain))return {mode:'other'};
    if(/^(?:anuluj|przerwij|niewazne|zrezygnuj|nic nie zmieniaj|nie dziekuje)$/.test(plain))return {mode:'cancel'};
    if(previous.mode==='review'&&/^(?:tak|zatwierdz|potwierdzam|potwierdz|przypnij|przyklej|zapisz|dobrze|zgadza sie|tak (?:przypnij|przyklej|zapisz|potwierdzam))$/.test(plain)&&!raw.includes('?'))return {...previous,mode:'save'};
    if(/^(?:nie|popraw|zmien)$/.test(plain))return {mode:'date',message:'Na jaki dzień i godzinę mam ją przypiąć?'};
    if(/\b(?:odpinaj|odepnij|odklej|usun|skasuj|kup|zadzwon|przypomnij|alarm|minutnik|pogoda|pogode|spotkanie|wydarzenie|nowe zadanie|inna kartke|inne zadanie)\b|\bnie (?:przypinaj|przyklejaj|zapisuj|planuj)/.test(plain)){
      return {mode:'help',message:'Tutaj ustalam termin tej kartki. Do innego polecenia wybierz „Inna sprawa”.'};
    }
    const normalized=String(raw).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l')
      .replace(/\b([ap])\s*\.\s*m\.?/g,'$1m').replace(/\b(o|godzin\w*)\s+(\d{1,2})\.(\d{2})\b/g,'$1 $2:$3')
      .replace(/[,!?]/g,' ').replace(/\s+/g,' ').trim();
    const {day,rest,invalid}=parseDate(normalized,now);
    if(invalid)return {mode:'date',message:'Podaj jeden poprawny dzień, na przykład „25 grudnia”.'};
    const state={date:day||previous.date,time:previous.time,choices:previous.choices};
    if(/\b(?:2[4-9]|[3-9]\d):|\b\d{1,2}:(?![0-5]\d\b)/.test(rest))
      return {date:state.date,mode:'time',message:'Podaj poprawną godzinę, na przykład „16:30”.'};
    const t=rest.trim().replace(/\.$/,'').replace(/\bwp[oó]l do\b/,'pol do');
    if(previous.choices&&!raw.includes('?')){
      const choice=conversationHourChoice(t,{activeHourChoice:previous},[])||
        (/^(?:rano|w nocy|nad ranem|am)$/.test(t)?previous.choices[0]:/^(?:po poludniu|wieczorem|pm)$/.test(t)?previous.choices[1]:null);
      if(choice && previous.choices.includes(choice)){state.time=choice;state.choices=null;return next(state);}
    }
    if(/\b(?:za|o) \d+ (?:godzin|minut)|\b(?:pol do|kwadrans|za godzine|za pol|godzine pozniej|godzine wczesniej)\b/.test(t))
      return {date:state.date,mode:'time',message:'Podaj proszę dokładną godzinę, na przykład „szesnasta trzydzieści”.'};
    const clean=t.replace(/\b(?:w poludnie|poludnie)\b/,'o 12:00 pm').replace(/\b(?:o )?polnoc(?:y)?\b/,'o 00:00')
      .replace(/\b(\d{1,2}) (\d{2})\b/,'$1:$2').replace(/\b(\d{1,2})(am|pm)\b/,'$1 $2');
    if(/\b(?:am|rano|w nocy|nad ranem)\b/.test(clean)&&/\b(?:pm|po poludniu|wieczorem)\b/.test(clean))
      return {date:state.date,mode:'time',message:'Podaj jedną godzinę wraz z porą dnia.'};
    const period=clean.match(/\b(am|pm)\b/)?.[1];
    const mentions=dialogueClockMentions(clean.replace(/\bpm\b/,'po poludniu').replace(/\bam\b/,'rano'),{kind:'hour',field:'startTime'});
    if(mentions.length>1){
      return {date:state.date,mode:'time',message:'Którą jedną godzinę wybrać?'};
    }
    const mentioned=mentions[0];
    if(mentioned){
      const h=Number(mentioned.time.slice(0,2));
      const ambiguous=mentioned.ambiguous || (source==='audio'&&h>=1&&h<=12&&!period&&!/rano|nad ranem|w nocy|po poludniu|wieczor/.test(clean));
      state.time=ambiguous?null:mentioned.time;
      state.choices=ambiguous?mentioned.choices:null;
    }else if(!day){
      return {...previous,mode:'help',message:previous.choices?'Wybierz jedną z godzin.':'Podaj dzień i godzinę, na przykład „jutro o szesnastej”.'};
    }
    return next(state);
  }
  function next(s){
    if(s.choices)return {...s,mode:'choice',message:'Którą godzinę masz na myśli?'};
    if(!s.date)return {...s,mode:'date',message:'Na który dzień przypiąć kartkę?'};
    if(!s.time)return {...s,mode:'time',message:'O której godzinie?'};
    const date=new Date(s.date+'T'+s.time);
    if(iso(date)!==s.date || date.getHours()*60+date.getMinutes()!==plannerMinutes(s.time))return {mode:'time',date:s.date,message:'Ta godzina nie istnieje w wybranym dniu. Wybierz inną.'};
    return {...s,mode:'review',message:'Przypiąć kartkę do kalendarza?'};
  }
  let live=null;
  function target(){
    const frame=document.querySelector('#calendarPaperDetail[open] iframe,#taskBoardDialog[open] iframe');
    const key=frame?.contentWindow?.oktiOpenPaperKey?.();
    if(!key)return null;
    const task=oktiTaskBoard.list().find(t=>t.id===key&&!t.done);
    return task?{frame,key,title:task.title,schedule:task.schedule&&{date:task.schedule.date,time:task.schedule.time},snapshot:JSON.stringify([task.title,task.schedule])}:null;
  }
  function valid(s){
    if(!s||s!==live||!s.modal.open)return false;
    const t=target();
    if(t?.key===s.key&&t.frame===s.frame&&t.snapshot===s.snapshot)return true;
    cancel();toast('Kartka się zmieniła. Otwórz ją ponownie.');return false;
  }
  function stop(s){
    clearTimeout(s.limit);
    if(s.recorder?.state==='recording')s.recorder.stop();
    s.stream?.getTracks().forEach(t=>t.stop());
  }
  function cancel(){
    const s=live;if(!s)return;
    live=null;s.controller.abort();stop(s);
    if(s.modal.contains($('apiAccessModal'))){
      if(!$('apiAccessModal').classList.contains('hidden'))$('apiAccessCancel').click();
      s.marker.replaceWith($('apiAccessModal'));
    }
    s.modal.close();s.modal.remove();
  }
  function other(s){
    const keyboard=s.keyboard;
    cancel();oktiTaskBoard.closeCalendar();oktiTaskBoard.close();
    if(keyboard)openOktiTextComposer();else $('voice').click();
  }
  function view(s,mode,message){
    const ui=s.ui;
    s.mode=mode;ui.status.textContent=message;
    ui.mic.disabled=mode==='sending'||mode==='opening';
    ui.mic.setAttribute('aria-label',mode==='recording'?'Zatrzymaj i wyślij':'Mów do Oktopusa');
    s.modal.dataset.mode=mode;
    ui.form.hidden=mode!=='idle';
    ui.actions.hidden=mode!=='idle';
    ui.other.disabled=mode!=='idle';
  }
  function draw(s){
    const d=s.draft,ui=s.ui;
    ui.actions.replaceChildren();
    view(s,'idle',d.message||'Kiedy przypiąć tę kartkę?');
    ui.slot.textContent=[d.date&&new Date(d.date+'T12:00:00').toLocaleDateString('pl-PL',{weekday:'long',day:'numeric',month:'long',year:'numeric'}),d.time].filter(Boolean).join(' · ');
    function option(text,action){
      const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>{if(valid(s)&&s.mode==='idle')action();};ui.actions.append(b);
    }
    if(d.choices)for(const choice of d.choices)option(choice,()=>{s.draft=next({date:d.date,time:choice});draw(s);});
    if(d.mode==='review')option('Przypnij',()=>commit(s));
  }
  function commit(s){
    if(!valid(s))return;
    const {date,time}=s.draft;
    try{oktiTaskBoard.schedule(s.key,{date,time});cancel();}
    catch(error){if(s===live){draw(s);s.ui.status.textContent=error.message;}}
  }
  function submit(s,text,source){
    if(!valid(s)||!text.trim())return;
    s.ui.heard.textContent=text.trim();
    s.draft=parse(text,source,s.draft);
    if(s.draft.mode==='cancel')return cancel();
    if(s.draft.mode==='other')return other(s);
    if(s.draft.mode==='save')return commit(s);
    draw(s);
  }
  function fail(s,error){
    if(!valid(s))return;
    stop(s);draw(s);
    s.ui.status.textContent=error.name==='NotAllowedError'?'Zezwól na dostęp do mikrofonu lub wpisz termin.':error.message||'Spróbuj ponownie.';
  }
  async function send(s,chunks){
    if(!valid(s))return;
    view(s,'sending','Rozpoznaję wypowiedź…');
    try{
      const blob=new Blob(chunks,{type:chunks[0]?.type||'audio/mp4'});
      if(!blob.size || !await plannerRecordingAudible(blob))throw Error('Nie dosłyszałem. Spróbuj ponownie.');
      if(!valid(s))return;
      const audio=await plannerAudioPayload(blob);
      if(!valid(s))return;
      const result=await plannerApiRequest('',{method:'POST',signal:s.controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:'transcribe_audio',audio})});
      if(!valid(s))return;
      if(!result.transcription?.trim())throw Error('Nie dosłyszałem. Spróbuj ponownie.');
      submit(s,result.transcription,'audio');
    }catch(error){fail(s,error);}
  }
  async function record(s){
    if(!valid(s))return;
    if(s.mode==='recording'){view(s,'sending','Rozpoznaję wypowiedź…');stop(s);return;}
    if(s.mode!=='idle')return;
    s.keyboard=false;
    view(s,'opening','Uruchamiam mikrofon…');
    try{
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('Mikrofon jest niedostępny. Możesz wpisać termin.');
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!valid(s)){stream.getTracks().forEach(t=>t.stop());return;}
      s.stream=stream;
      const mimeType=['audio/mp4','audio/webm;codecs=opus','audio/webm'].find(t=>MediaRecorder.isTypeSupported(t));
      const recorder=s.recorder=new MediaRecorder(stream,mimeType?{mimeType}:undefined),chunks=[];
      recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
      recorder.onerror=()=>{recorder.onstop=null;fail(s,Error('Nagranie zostało przerwane.'));};
      recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());if(s===live&&recorder===s.recorder)send(s,chunks);};
      recorder.start();view(s,'recording','Słucham… Stuknij Oktopusa, żeby wysłać.');
      s.limit=setTimeout(()=>{if(s===live&&s.mode==='recording')record(s);},45000);
    }catch(error){fail(s,error);}
  }
  function open(kind){
    if(live)return true;
    const paper=target();if(!paper)return false;
    if(memoSession||entryRecording||octiEventRecording||Object.values(plannerRecordings).some(Boolean)||Object.values(voiceDialogues).some(d=>d?.busy)){
      toast('Najpierw zakończ poprzednią rozmowę.');return true;
    }
    const modal=document.createElement('dialog');modal.id='paperConversation';modal.setAttribute('aria-labelledby','paperTalkTitle');
    modal.innerHTML=`<section><button type="button" data-ui="close" aria-label="Anuluj">×</button>
      <small>Okti · Otwarta kartka</small><h2 id="paperTalkTitle" data-ui="title"></h2>
      <p data-ui="heard"></p><p data-ui="status" role="status"></p><strong data-ui="slot"></strong>
      <div data-ui="actions"></div>
      <button type="button" data-ui="mic"><img alt="" src="okti-glass-symbol.svg?v=6a87dcaac4397b41"></button>
      <form data-ui="form"><input data-ui="input" placeholder="Jutro o 16:00" aria-label="Polecenie dotyczące kartki" maxlength="400" autocomplete="off"><button type="submit" aria-label="Wyślij">↑</button></form>
      <button type="button" data-ui="other">Inna sprawa</button></section>`;
    const ui=Object.fromEntries(Array.from(modal.querySelectorAll('[data-ui]'),el=>[el.dataset.ui,el]));
    const s=live={...paper,modal,ui,controller:new AbortController(),keyboard:kind==='keyboard',marker:document.createComment('access'),draft:{}};
    ui.title.textContent=s.title;
    if(paper.schedule)s.draft={...paper.schedule,mode:'initial',message:'Na kiedy przenieść tę kartkę?'};
    ui.form.onsubmit=e=>{e.preventDefault();if(s.mode!=='idle')return;s.keyboard=true;const text=ui.input.value;ui.input.value='';submit(s,text,'text');};
    ui.mic.onclick=()=>record(s);ui.close.onclick=cancel;ui.other.onclick=()=>other(s);
    modal.oncancel=e=>{e.preventDefault();cancel();};
    document.body.append(modal);
    const access=$('apiAccessModal');access.before(s.marker);modal.append(access);
    draw(s);modal.showModal();
    if(s.keyboard)ui.input.focus();else record(s);
    return true;
  }
  window.addEventListener('pagehide',cancel);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&['opening','recording'].includes(live?.mode))cancel();});
  return {open,cancel,parse};
})();
