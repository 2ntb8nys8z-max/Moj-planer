import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
const worker=(await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('worker.js','utf8')).toString('base64'))).default;
const env={PLANNER_ACCESS_TOKEN:'test-only-token-1234567890123456',OPENAI_API_KEY:'dummy',API_LIMITS_DB:{prepare(){return {run:async()=>{},bind(){return this},first:async()=>({})}}}};
const calls=[];
const original=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
  if(url.endsWith('/audio/transcriptions'))return Response.json({text:'Spacer o 08:00'});
  assert(url.endsWith('/responses'));
  const request=JSON.parse(options.body);
  calls.push(request);
  const item={kind:'blok',name:'Spacer',timing:calls.length===1?'':'20:00',repeat:'',details:'',proposal:'',skipTiming:false,skipDuration:calls.length===3,minutes:calls.length===4?30:null};
  const draft={mode:calls.length===5?'pauza':'rozmowa',reply:calls.length===1?'':'Spacer jest w szkicu.',
    question:calls.length===1?'Rano czy wieczorem?':'',memory:'',items:[item]};
  if(calls.length===6)Object.assign(item,{kind:'punkt',name:'Budzik',timing:''});
  if(calls.length===7)Object.assign(item,{kind:'punkt',name:'Budzik',timing:'',skipTiming:true});
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(draft)}]}]});
};
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://planner.test',runScripts:'outside-only',pretendToBeVisual:true}),w=dom.window,ctx=dom.getInternalVMContext(),run=s=>vm.runInContext(s,ctx);
Object.assign(w,{structuredClone,TextEncoder,TextDecoder,AbortController,Response,Request,alert(){},fetch:async()=>new Response('{}')});
w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLMediaElement.prototype.pause=function(){};w.HTMLMediaElement.prototype.load=function(){};
w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};
for(const script of w.document.querySelectorAll('script'))if(!script.src)run(script.textContent);
const board=new JSDOM(fs.readFileSync('task-board/index.html','utf8'),{url:'https://planner.test/task-board/',runScripts:'outside-only'});
const b=board.window,el=id=>b.document.getElementById('r-'+id);
const wait=async()=>{for(let n=0;n<100&&el('text').disabled;n++)await new Promise(r=>setTimeout(r,10));assert.equal(el('text').disabled,false)};
let stopped=0;
Object.defineProperty(b,'parent',{value:w});
b.HTMLElement.prototype.scrollIntoView=()=>{};
b.HTMLDialogElement.prototype.showModal=function(){this.open=true};
b.HTMLDialogElement.prototype.close=function(){this.open=false};
b.navigator.mediaDevices={getUserMedia:async()=>({getTracks:()=>[{stop(){stopped++}}]})};
Object.assign(b,{structuredClone,Blob,AbortController,MediaRecorder:class{
  start(){this.state='recording'}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob(['mock'],{type:'audio/mp4'})});this.onstop()}
}});
w.fetch=(url,options)=>worker.fetch(new Request(url,options),env);
try{
  const origin='https://planner.test';
  const denied=await worker.fetch(new Request(origin+'/routines',{method:'POST'}),env);
  assert.equal(denied.status,401);
  const bad=await worker.fetch(new Request(origin+'/routines',{method:'POST',headers:{Authorization:'Bearer '+env.PLANNER_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({text:'Test',operation:'search_entries'})}),env);
  assert.equal(bad.status,400);
  w.saveApiAccess(env.PLANNER_ACCESS_TOKEN);
  assert.equal(w.oktiRoutineVersion,2);
  // The original wire contract must still work for earlier clients.
  w.oktiRoutineVersion=1;
  b.eval(fs.readFileSync('task-board/routine-history.js','utf8'));
  b.eval(fs.readFileSync('task-board/routine-core.js','utf8'));
  b.eval(fs.readFileSync('task-board/routine-view.js','utf8'));
  b.eval(fs.readFileSync('task-board/routines.js','utf8'));
  el('open').click();
  await el('mic').onclick();
  el('cancel').click();
  assert.equal(calls.length,0);
  assert.equal(stopped,1);
  await el('mic').onclick();
  await el('mic').onclick();
  await wait();
  assert.match(el('chat').textContent,/Rano czy wieczorem/,el('status').textContent);
  el('text').value='Wieczorem';
  el('text').oninput();
  el('send').click();
  await wait();
  assert.equal(calls.length,2,el('status').textContent);
  assert.equal(calls[0].model,'gpt-6.2-sol');
  assert.equal(calls[0].reasoning.effort,'medium');
  assert.equal(JSON.parse(calls[0].input).source,'audio');
  const next=JSON.parse(calls[1].input);
  assert.equal(next.text,'Wieczorem');
  assert.equal(next.source,'text');
  assert.equal(next.draft.items[0].name,'Spacer');
  assert.equal(next.recent[0].user,'Spacer o 08:00');
  assert.equal(next.draft.reply,'Rano czy wieczorem?');
  assert.match(el('list').textContent,/20:00/);
  const saved=()=>b.localStorage.getItem('okti-routines-v1');
  assert.equal(saved(),null);
  el('save').click();
  assert.equal(JSON.parse(saved()).items[0].timing,'20:00');
  const question=()=>el('chat').querySelector('.r-question')?.textContent;
  assert.equal(question(),'Ile czasu chcesz przeznaczyć na „Spacer”?');
  assert.equal((el('chat').lastElementChild.textContent.match(/\?/g)||[]).length,1);
  assert(calls[0].text.format.schema.required.includes('question'));
  assert(calls[0].text.format.schema.properties.items.items.required.includes('skipDuration'));
  async function answer(text){
    el('text').value=text;
    el('text').oninput();
    el('send').click();
    await wait();
    assert.equal(el('status').textContent,'');
  }
  await answer('Na razie nie wiem');
  assert.equal(question(),undefined);
  assert.match(JSON.parse(calls[2].input).draft.reply,/Ile czasu/);
  await answer('Jednak pół godziny');
  assert.match(el('list').textContent,/30 min/);
  assert.equal(question(),undefined);
  await answer('Usuń czas i pokaż tylko szkic');
  assert.equal(question(),undefined);
  await answer('Zamiast spaceru chcę budzik');
  assert.match(question(),/Budzik/);
  await answer('Godzinę ustalę później');
  assert.equal(question(),undefined);
  el('close').click();
  console.log('OK: routines, auth, cancellation, audio → Worker → UI → text, explicit save. Mocked OpenAI & recorder.');
  // Worker → page → board → next turn. All upstream services are deterministic test doubles.
  w.oktiRoutineVersion=2;
  b.confirm=()=>true;
  el('open').click();
  el('reset').click();
  let nextTurn,spoken='Pobudka o 08:00, śniadanie o 09:00, potem angielski, o 12:00 ćwiczenia i później czytanie około trzeciej.';
  const requests=[];
  globalThis.fetch=async(url,options)=>{
    if(url.endsWith('/audio/transcriptions'))return Response.json({text:spoken,usage:{input_tokens:40,output_tokens:25}});
    assert(url.endsWith('/responses'));
    const req=JSON.parse(options.body),input=JSON.parse(req.input);
    requests.push({req,input});
    const turn={baseRevision:input.plan.revision,memory:'',operations:[],issueUpdates:[],move:review,...nextTurn};
    return Response.json({status:'completed',model:'gpt-6.2-sol',usage:{input_tokens:100,output_tokens:60,output_tokens_details:{reasoning_tokens:15}},
      output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(turn)}]}]});
  };
  const op=(action,id,data={},date='')=>({action,id,date,changes:Object.entries(data).map(([field,v])=>({field,value:String(Array.isArray(v)?v[0]:v),source:Array.isArray(v)?v[1]:'user'}))});
  const issue=(id,field,status='open',priority='useful')=>({id,field,status,priority,note:''});
  const ask=(id,field,question)=>({type:'ask',id,field,question,reply:''});
  const review={type:'review',id:'plan',field:'other',question:'',reply:'Możesz sprawdzić plan.'};
  const turn=async(text,operations=[],issueUpdates=[],move=review)=>{
    nextTurn={operations,issueUpdates,move};
    await answer(text);
  };
  const state=w.oktiRoutineSession;
  const row=id=>state.draft.items.find(i=>i.id===id);
  nextTurn={operations:[
      op('add','r1',{name:'Pobudka',kind:'punkt',start:'08:00'}),
      op('add','r2',{name:'Śniadanie',kind:'blok',start:'09:00'}),
      op('add','r3',{name:'Tabletka',kind:'punkt',start:'10:00'}),
      op('add','r4',{name:'Angielski',kind:'blok',minutes:30,after:'r2'}),
      op('add','r5',{name:'Ćwiczenia',kind:'blok',minutes:30,start:'12:00'}),
      op('add','r6',{name:'Czytanie',kind:'blok',minutes:30,timing:['około 15:00','inferred']})],
      issueUpdates:[issue('r2','duration'),issue('plan','repeat')],move:ask('r2','duration','Ile czasu zajmuje przygotowanie i zjedzenie śniadania?')};
  await el('mic').onclick();await el('mic').onclick();await wait();
  assert.equal(el('status').textContent,'');
  assert.equal(requests[0].req.model,'gpt-6.2-sol');
  assert.equal(requests[0].req.reasoning.effort,'medium');
  assert.equal(requests[0].req.store,false);
  assert.equal(requests[0].req.text.format.name,'routine_plan_turn');
  assert(requests[0].req.text.format.strict);
  assert.match(requests[0].req.instructions,/Dygresja/);
  assert.doesNotMatch(requests[0].req.instructions,/wymaga rozstrzygnięcia/);
  assert.equal(requests[0].input.source,'audio');
  assert.match(requests[0].input.text,/08:00/);
  assert(requests[0].input.timeZone);
  assert.equal(requests[0].input.plan.revision,0);
  assert.equal(state.metrics.at(-1).transcription.input,40);
  assert.equal(state.metrics.at(-1).reasoning,15);
  assert.equal(state.metrics.at(-1).source,'model');
  assert(!JSON.stringify(state.metrics).includes('śniadania'));
  assert.equal(state.draft.items.length,6);
  assert.match(question(),/śniadania/);
  assert.match(el('list').textContent,/około 15:00/);
  assert.match(el('list').textContent,/Z kontekstu/);
  assert.equal(row('r4').calculated,undefined);
  assert(el('approve').hidden);
  assert.equal(saved(),null);
  await turn('Jeszcze dodaj spacer',[op('add','r7',{name:'Spacer',kind:'blok'})],[issue('r7','duration','deferred'),issue('r7','time','dismissed')],{...review,type:'respond',reply:'Spacer jest w szkicu.'});
  assert.equal(requests.at(-1).input.plan.active.id,'r2');
  assert.equal((JSON.stringify(requests.at(-1).input).match(/zjedzenie śniadania/g)||[]).length,1);
  assert(state.draft.issues.some(x=>x.id==='r2'&&x.status==='open'));
  await turn('Śniadanie kwadrans, zaraz potem angielski',[op('edit','r2',{minutes:15}),op('edit','r4',{immediateAfter:'r2'})]);
  assert.match(question(),/dni/);
  assert.equal(row('r4').calculated,'09:15');
  assert.equal(row('r5').start,'12:00');
  assert.equal(state.metrics.at(-1).source,'guard');
  await turn('Tylko w dni wolne',[op('edit','plan',{repeat:'Dni wolne'})],[issue('plan','repeat','resolved')]);
  assert.equal(question(),undefined);
  assert.match(el('repeat').textContent,/Dni wolne/);
  assert(!el('approve').hidden);
  el('approve').click();
  assert.equal(JSON.parse(saved()).approvedRevision,state.draft.revision);
  assert(!JSON.parse(saved()).recent);
  assert.match(el('preview').textContent,/Zatwierdzony wzorzec/);
  const approved=saved();
  el('fresh').click();
  assert.equal(state.draft,null);
  assert.equal(saved(),approved);
  assert(el('reset').hidden);
  await turn('Inna próba',[op('add','r1',{name:'Rower',kind:'blok',minutes:15,repeat:'Sobota'})]);
  b.confirm=()=>false;
  el('save').click();
  assert.equal(saved(),approved);
  b.confirm=()=>true;
  el('fresh').click();
  assert.equal(row('r2').name,'Śniadanie');
  assert(state.approved);
  assert.equal(saved(),approved);
  await turn('Pomyłka, śniadanie jednak 40 minut',[op('edit','r2',{minutes:40})]);
  assert.equal(row('r4').calculated,'09:40');
  assert.equal(row('r3').start,'10:00');
  assert.equal(state.draft.conflicts.length,0);
  assert.equal(saved(),approved);
  assert(!state.approved);
  el('undo').click();
  assert.equal(row('r2').minutes,15);
  assert(state.approved);
  await turn('W ten jeden dzień tylko godzina 11',[op('exception','r2',{start:'11:00'},'2027-01-03')]);
  assert.equal(row('r2').start,'09:00');
  assert.match(el('list').textContent,/2027-01-03 · 11:00/);
  await turn('Bez angielskiego',[op('remove','r4')]);
  assert(!row('r4'));
  for(let n=0;n<6;n++)await turn('Zostawmy tak.');
  assert(!row('r4'));
  assert.equal(state.recent.length,4);
  assert(requests.at(-1).input.plan.issues.some(x=>x.id==='r7'&&x.status==='deferred'));
  assert.equal(row('r6').timing,'około 15:00');
  await turn('Zostaw na później',[],[],{...review,type:'pause',question:'Niechciane pytanie?'});
  assert.equal(question(),undefined);
  const before=state.draft;
  for(const invalid of [{baseRevision:0},{operations:[op('edit','r2',{after:'r2'})]},{operations:[op('edit','r1',{start:'25:00'})]},
    {operations:[op('edit','r1',{minutes:-1})]},{operations:[op('edit','r1',{after:'r999'})]},{operations:[op('skipDate','r2',{},'2027-02-31')]}]){
    nextTurn=invalid;
    el('text').value='Niepoprawne dane';
    el('text').oninput();el('send').click();await wait();
    assert.match(el('status').textContent,/bezpiecznie/);
    assert.equal(state.draft,before);
    assert.equal(saved(),approved);
  }
  await turn('Odpowiem na pytanie o spacer',[],[issue('r7','duration')],ask('r7','duration','Ile czasu chcesz spacerować?'));
  el('save').click();
  el('close').click();
  Object.assign(state,{draft:null,recent:[],stored:null,saved:false});
  el('open').click();
  assert.match(question(),/spacerować/);
  await turn('Kwadrans',[op('edit','r7',{minutes:15})],[issue('r7','duration','resolved')]);
  assert.equal(requests.at(-1).input.plan.active.id,'r7');
  assert.equal(row('r7').minutes,15);
  el('reset').click();
  await turn('Po nocce',[
    op('add','r1',{name:'Lektura',kind:'blok',minutes:15,start:'03:00',dayOffset:1,repeat:'Nocki'}),
    op('add','r2',{name:'Ćwiczenia',kind:'blok',start:'06:45',minutes:30,repeat:'Ranna zmiana'}),
    op('add','r3',{name:'Wyjście',kind:'warunek',start:'07:00',repeat:'Ranna zmiana'})]);
  assert.match(el('list').textContent,/następnego dnia/);
  assert.match(question(),/15 min/);
  assert.equal(state.draft.conflicts.length,1);
  assert(el('approve').hidden);
  await turn('Zmień czas ćwiczeń',[op('edit','r2',{minutes:15})]);
  assert.equal(state.draft.conflicts.length,0);
  assert.equal(question(),undefined);
  assert(!el('approve').hidden);
  await turn('Zmieniam na 30 minut i wyjście na czytanie',[op('edit','r2',{minutes:30}),op('edit','r3',{kind:'blok',name:'Czytanie',minutes:20})]);
  assert.match(question(),/15 min/);
  await turn('Mogą się nakładać',[],[issue('r3','conflict','dismissed')]);
  assert(!el('approve').hidden);
  assert.equal(state.draft.conflicts.length,0);
  await turn('Czytanie o 6:55',[op('edit','r3',{start:'06:55'})]);
  assert.equal(state.draft.conflicts.length,1);
  el('reset').click();
  // A stated duration is sufficient. Even a redundant duration question must not reach the user.
  spoken='W soboty o 14:00 zaczynam pływać. Pływam 45 minut. Po wyjściu z basenu dzwonię do brata.';
  nextTurn={operations:[
    op('edit','plan',{repeat:'Soboty'}),
    op('add','r1',{name:'Basen',kind:'blok',minutes:45,start:'14:00'}),
    op('add','r2',{name:'Telefon do brata',kind:'punkt',after:'r1'})],
    issueUpdates:[issue('r1','duration')],move:ask('r1','duration','Ile czasu mija od początku pływania do wyjścia z basenu?')};
  await el('mic').onclick();await el('mic').onclick();await wait();
  const pool=requests.at(-1);
  assert.equal(pool.input.source,'audio');
  assert.equal(pool.input.text,spoken);
  assert.match(pool.req.instructions,/Podany czas trwania czynności wystarcza/);
  assert.match(pool.req.instructions,/Nie dopytuj o dojazdy, przebieranie się/);
  assert.doesNotMatch(pool.req.instructions,/posiłk|śniadan|basen|field=other/i);
  assert.equal(question(),undefined);
  assert.equal(state.draft.items.length,2);
  assert.equal(row('r1').minutes,45);
  assert.equal(row('r2').calculated,undefined);
  assert(!state.draft.issues.some(x=>x.status==='open'));
  assert(!el('approve').hidden);
  await turn('Telefon zaraz po pływaniu.',[op('edit','r2',{immediateAfter:'r1'})]);
  assert.equal(requests.at(-1).input.plan.active,null);
  assert.equal(row('r2').calculated,'14:45');
  assert.equal(question(),undefined);
  // Only an explicit user correction changes the allocated time.
  await turn('Na basen przeznaczę jednak w sumie godzinę z przebieraniem. Samo pływanie nadal 45 minut.',[
    op('edit','r1',{minutes:60,details:'45 minut pływania'})]);
  assert.equal(row('r1').start,'14:00');
  assert.equal(row('r1').minutes,60);
  assert.equal(row('r1').details,'45 minut pływania');
  assert.equal(row('r2').calculated,'15:00');
  assert.equal(question(),undefined);
  assert(!el('approve').hidden);
  el('reset').click();
  // Missing duration really does matter here, so one general question is still needed.
  await turn('W dni wolne o 10:00 próba, zaraz po niej pół godziny lektury.',[
    op('edit','plan',{repeat:'Dni wolne'}),
    op('add','r1',{name:'Próba',kind:'blok',start:'10:00'}),
    op('add','r2',{name:'Lektura',kind:'blok',minutes:30,immediateAfter:'r1'})]);
  assert.equal(state.draft.active.field,'duration');
  assert.equal(state.draft.active.id,'r1');
  assert.match(question(),/Próba/);
  await turn('Godzinę',[op('edit','r1',{minutes:60})]);
  assert.equal(row('r2').calculated,'11:00');
  assert.equal(question(),undefined);
  el('reset').click();
  const legacy={reply:'Zostawiamy otwarte.',memory:'',items:[{name:'Spacer',kind:'blok',timing:'',repeat:'',minutes:null,details:'',proposal:'',skipDuration:true}]};
  b.localStorage.setItem('okti-routines-v1',JSON.stringify(legacy));
  el('close').click();el('open').click();
  await turn('Spacer codziennie',[op('edit','plan',{repeat:'Codziennie'})]);
  assert.equal(row('r1').name,'Spacer');
  assert.equal(state.draft.issues[0].status,'deferred');
  assert.deepEqual(JSON.parse(saved()),legacy);
  el('close').click();
  // Archive is local, durable and independent of both the explicit plan and the 4-turn context.
  el('open').click();
  el('reset').click();
  const previousChats=b.OktiRoutineHistory.all();
  assert(previousChats.some(c=>c.turns[0].user==='Inna próba'));
  for(const chat of previousChats)b.OktiRoutineHistory.remove(chat);
  spoken='Od wtorku 07:00. <b>Pierwsza</b> wypowiedź 🎧';
  nextTurn={operations:[op('add','r1',{kind:'blok',name:'Dziennik',minutes:15,start:'07:00',repeat:'Wtorki'})],move:review};
  await el('mic').onclick();await el('mic').onclick();await wait();
  const startRequests=requests.length;
  for(let n=2;n<=35;n++)await turn('Wymiana numer '+n,[op('edit','r1',{minutes:n})]);
  assert.equal(el('chat').querySelectorAll('p.mine').length,35);
  assert(!el('chat').querySelector('b'));
  assert.equal(state.book.turns.length,35);
  assert.equal(state.recent.length,4);
  assert.equal(saved(),null);
  const last=requests.at(-1);
  assert.deepEqual(last.input.recent.map(x=>x.user),[31,32,33,34].map(n=>'Wymiana numer '+n));
  assert(!JSON.stringify(last.input).includes('Pierwsza'));
  assert(!JSON.stringify(last.input).includes('metrics'));
  const apiCalls=requests.length;
  assert.equal(apiCalls,startRequests+34);
  el('export').click();
  const report=el('transcript').value;
  assert(report.includes(spoken));
  assert(report.includes('Wymiana numer 35'));
  assert(report.includes('wejście 3500 · wyjście 2100'));
  assert(report.includes('Transkrypcja łącznie · wejście 40 · wyjście 25'));
  assert.equal((report.match(/^Ty — /gm)||[]).length,35);
  assert.equal((report.match(/^Okti — /gm)||[]).length,35);
  assert(!report.includes(env.PLANNER_ACCESS_TOKEN));
  el('done').click();
  // Exercise native file sharing and cancellation separately from download.
  let shared;
  b.navigator.canShare=payload=>payload.files?.length===1;
  b.navigator.share=async payload=>{shared=payload.files[0]};
  await el('export').onclick();
  assert.equal(shared.type,'text/plain');
  assert.match(shared.name,/^Okti-Rutyny-.*[.]txt$/);
  const sharedText=await new Promise((resolve,reject)=>{
    const reader=new b.FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsText(shared);
  });
  assert.equal(sharedText,report);
  b.navigator.share=async()=>{throw new b.DOMException('Cancel','AbortError')};
  await el('export').onclick();
  assert(!el('output').open);
  b.navigator.share=async()=>{throw new b.DOMException('No files','NotAllowedError')};
  await el('export').onclick();
  assert(el('output').open);
  assert.equal(el('transcript').value,report);
  el('done').click();
  delete b.navigator.share;
  delete b.navigator.canShare;
  const reload=()=>{
    el('close').click();
    delete w.oktiRoutineSession;
    b.eval(fs.readFileSync('task-board/routines.js','utf8'));
    el('open').click();
    return w.oktiRoutineSession;
  };
  const again=reload();
  assert.equal(again.book.turns.length,35);
  assert.equal(again.recent.length,4);
  assert.equal(again.draft.items[0].minutes,35);
  assert.equal(el('chat').querySelectorAll('p.mine').length,35);
  el('export').click();
  assert.equal(el('transcript').value,report);
  el('done').click();
  assert.equal(requests.length,apiCalls);
  await turn('poprawka cofnięta',[op('edit','r1',{minutes:60})]);
  el('undo').click();
  assert.equal(again.book.turns.length,36);
  assert(again.book.turns.at(-1).undone);
  assert.equal(again.draft.items[0].minutes,35);
  assert.match(el('chat').textContent,/Cofnięto tę zmianę/);
  await turn('Kontynuuję');
  assert(!JSON.stringify(requests.at(-1).input.recent).includes('poprawka cofnięta'));
  el('save').click();
  assert(!saved().includes('Pierwsza'));
  const longId=again.book.id;
  el('fresh').click();
  assert.equal(reload().draft,null);
  await turn('Zupełnie nowa rozmowa',[op('add','r1',{kind:'blok',name:'Spacer',minutes:30,start:'08:15',repeat:'Rano'})]);
  assert.deepEqual(requests.at(-1).input.recent,[]);
  assert.equal(requests.at(-1).input.plan.items.length,0);
  assert(!JSON.stringify(requests.at(-1).input).includes(longId));
  el('history').click();
  assert.equal(el('records').children.length,2);
  el('records').lastElementChild.querySelector('button').click();
  assert.equal(w.oktiRoutineSession.book.id,longId);
  assert.equal(w.oktiRoutineSession.book.turns.length,37);
  assert.equal(w.oktiRoutineSession.draft.items[0].name,'Dziennik');
  el('history').click();
  el('records').lastElementChild.querySelector('.r-remove').click();
  assert.equal(el('records').children.length,1);
  el('back').click();
  const write=b.Storage.prototype.setItem;
  b.Storage.prototype.setItem=function(k,v){
    if(k.includes(':conversation:'))throw new b.DOMException('Full','QuotaExceededError');
    return write.call(this,k,v);
  };
  await turn('Tylko w pamięci');
  assert(!el('warning').hidden);
  assert(!el('export').hidden);
  el('export').click();
  assert(el('transcript').value.includes('Tylko w pamięci'));
  el('done').click();
  b.Storage.prototype.setItem=write;
  await turn('Znowu można zapisać');
  assert(el('warning').hidden);
  const final=reload();
  assert.equal(final.book.turns.length,39);
  assert.equal(final.book.turns.at(-2).user,'Tylko w pamięci');
  el('history').click();
  el('records').querySelector('.r-remove').click();
  assert.equal(b.OktiRoutineHistory.all().length,0);
  assert(saved());
  assert.equal(final.book.turns.length,0);
  el('history').click();el('new').click();
  el('keyboard').click();
  assert(!el('compose').hidden);
  el('keyboard').click();
  nextTurn={operations:[
    op('add','r1',{name:'Śniadanie',kind:'blok',start:'09:00'}),
    op('add','r2',{name:'Angielski',kind:'blok',minutes:30,immediateAfter:'r1'})],
    issueUpdates:[issue('r1','duration')],move:ask('r1','duration','Ile czasu zajmuje śniadanie?')};
  spoken='Śniadanie o 9, zaraz potem angielski przez pół godziny.';
  await el('mic').onclick();await el('mic').onclick();await wait();
  const amount=requests.length;
  assert(el('list').querySelector('.r-art-1'));
  el('later').click();
  assert(final.draft.issues.some(x=>x.status==='deferred'));
  el('undo').click();
  assert.equal(final.draft.active.id,'r1');
  el('list').querySelector('[data-id="r1"]').click();
  el('duration').value='20';
  el('apply').click();
  assert.equal(el('edit-error').textContent,'');
  assert.equal(final.draft.active.field,'repeat');
  assert.equal(final.draft.items[1].calculated,'09:20');
  assert.equal(requests.length,amount);
  assert(final.book.turns.at(-1).local);
  await turn('Dni wolne',[op('edit','plan',{repeat:'Dni wolne'})]);
  assert.equal(requests.at(-1).input.plan.items[0].minutes,20);
  assert.equal(final.draft.repeat,'Dni wolne');
  assert.equal(reload().draft.items[1].calculated,'09:20');
  console.log('OK: voice → illustrated plan → defer and undo → local edit → next turn → reload.');
  console.log('OK: full device history, text export, per-turn metrics, audio, undo, old drafts, quota failure, restore and clean sessions.');
  console.log('OK: routines v2, audio and text, issue memory, shifts, dependencies, revision, undo, approval, migration. Mocked OpenAI & recorder.');
}finally{
  globalThis.fetch=original;
  b.close();
  w.close();
}
