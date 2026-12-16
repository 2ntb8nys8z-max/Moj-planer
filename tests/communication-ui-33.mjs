import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import {JSDOM} from 'jsdom';
const worker=(await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('worker.js','utf8')).toString('base64'))).default;
const env={PLANNER_ACCESS_TOKEN:'test-only-token-1234567890123456',OPENAI_API_KEY:'dummy',API_LIMITS_DB:{prepare(){return {run:async()=>{},bind(){return this},first:async()=>({})}}}};
let model,transcript,lastPayload,lastResult,modelCalls=0,requestCount=0;
const savedFetch=globalThis.fetch;globalThis.fetch=async(url)=>{if(String(url).includes('/audio/transcriptions'))return Response.json({text:transcript});modelCalls++;return Response.json({choices:[{message:{content:JSON.stringify(model)}}]})};
const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://planner.test',runScripts:'outside-only',pretendToBeVisual:true});const w=dom.window,run=s=>vm.runInContext(s,dom.getInternalVMContext()),get=id=>w.document.getElementById(id);
Object.assign(w,{structuredClone,TextEncoder,TextDecoder,AbortController,Response,Request,matchMedia:()=>({matches:true}),confirm:()=>true,alert(){},fetch:async()=>Response.json({})});w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLMediaElement.prototype.pause=function(){};w.HTMLMediaElement.prototype.load=function(){};w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};
w.testApi=async(path,options)=>{requestCount++;lastPayload=JSON.parse(options.body);const response=await worker.fetch(new Request('https://worker/',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.PLANNER_ACCESS_TOKEN},body:options.body}),env);lastResult=await response.json();assert.equal(response.status,200,JSON.stringify(lastResult));return lastResult};
run(fs.readFileSync('sync-core.js','utf8'));for(const script of w.document.querySelectorAll('script'))if(!script.src)run(script.textContent);
run("plannerApiRequest=testApi;plannerAudioPayload=async()=>({base64:'YXVkaW8=',type:'audio/mp4'});showPlannerWeather=async()=>{};loadVoiceMemo=async()=>null");
const event=fields=>({kind:'event',intent:'execute',action:'continue',reply:'Sprawdź.',operations:Object.entries(fields).map(([field,value])=>({op:'set',field,value})),focus:'',ambiguity:null,uiAction:null});
const command=fields=>({kind:'command',intent:'execute',action:'continue',reply:'Sprawdź.',operations:[],focus:'',ambiguity:null,uiAction:{type:'open_create_event',...fields}});
function begin(){run("closeEventActions();clearVoicePreview();tasks=[];saveTasks();testSession=beginVoiceDialogue('main',null,null)")}
async function turn(text,answer,audio=false){model=answer;transcript=text;w.testText=text;return run(`requestVoiceDialogue(testSession,${audio?'{}':'testText'}).then(r=>r&&applyVoiceDialogueResult(testSession,r))`)}
const options=()=>[...get('oktiDecision').querySelectorAll('button.okti-decision-option')];
const hours=()=>[...get('oktiDecision').querySelectorAll('button[data-time-choice]')];
async function settle(){await new Promise(r=>w.setTimeout(r,20))}
try{
 begin();await turn('Utwórz wizytę 4 stycznia o 7:00',command({query:'Wizyta',date:'2027-01-04',startTime:'07:00'}),true);
 assert.equal(get('oktiDecision').hidden,false);assert.equal(get('oktiDecision').querySelectorAll('[role=spinbutton]').length,0);assert.equal(run('tasks.length'),0);
 assert.deepEqual(hours().map(b=>b.textContent),['07:00','19:00'],'An ambiguous voice hour offers both exact alternatives immediately');assert.equal(get('oktiDecisionQuestion').textContent,'Wybierz godzinę');assert.equal(get('oktiDecision').querySelector('.okti-decision-options').classList.contains('is-pair'),true);
 assert.equal(get('mainConversation').querySelector('.voice-message.user').style.display,'none');assert.equal(run('testSession.history[0].role'),'user','Full internal history remains intact');
 const priorCalls=modelCalls;await hours()[1].onclick();assert.equal(modelCalls,priorCalls,'Exact button selection does not need another model guess');assert.equal(lastPayload.manualTimeChoice.time,'19:00');assert.equal(lastPayload.manualTimeChoice.field,'startTime');assert.equal(lastPayload.manualTimeChoice.revision,lastPayload.dialogueState.revision);assert.equal(lastPayload.audio,undefined,'Choosing a button requires no second recording');assert.equal(run('tasks[0].time'),'19:00');assert.equal(run('tasks[0].endTime'),'20:00');assert.equal(run('tasks[0].title'),'Wizyta');assert.equal(run('tasks[0].date'),'2027-01-04');assert.equal(get('oktiDecisionQuestion').textContent,'Dodać lokalizację?');await options().find(b=>b.textContent==='Nie — zakończ').onclick();assert.equal(get('oktiDecision').hidden,true);assert.equal(run('!!document.querySelector(".app").inert'),false);
 // Manual selection is freshness-checked on the Worker as well as in the UI.
 const stale=await worker.fetch(new Request('https://worker/',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.PLANNER_ACCESS_TOKEN},body:JSON.stringify({...lastPayload,manualTimeChoice:{...lastPayload.manualTimeChoice,revision:-1}})}),env);assert.equal(stale.status,409);assert.equal((await stale.json()).code,'stale_time_choice');
 // Both halves of the day, normalized minutes, and English labels retain exact 24-hour payloads.
 for(const [lang,text,time,labels,index,audio] of [
  ['pl','na pierwszą','01:00',['01:00','13:00'],0,false],
  ['pl','o 1:00','13:00',['01:00','13:00'],1,true],
  ['pl','o 7:35','19:35',['07:35','19:35'],1,true],
  ['en','o 1:00','13:00',['1 AM','1 PM'],1,true],
  ['en-US','o 12:00','00:00',['12 AM','12 PM'],0,true],
  ['en-GB','o 12:00','12:00',['12 AM','12 PM'],1,true],
  ['en','o 7:35','19:35',['7:35 AM','7:35 PM'],1,true]
 ]){
  begin();w.document.documentElement.lang=lang;await turn('Utwórz spotkanie 4 stycznia '+text,command({query:'Spotkanie',date:'2027-01-04',startTime:time,durationMinutes:15}),audio);
  assert.deepEqual(hours().map(b=>b.textContent),labels);assert.equal(run('tasks.length'),0,'No guessed time is saved before the choice');
  const calls=modelCalls;await hours()[index].onclick();assert.equal(modelCalls,calls);assert.equal(lastPayload.manualTimeChoice.time,time);assert.equal(run('tasks[0].time'),time);assert.equal(run('tasks[0].title'),'Spotkanie');assert.equal(run('tasks[0].date'),'2027-01-04');
 }
 w.document.documentElement.lang='pl';
 // The same buttons target the pending end time and preserve the complete event draft.
 begin();await turn('Spotkanie 4 stycznia od 13:00 do 2:00',event({title:'Spotkanie',date:'2027-01-04',startTime:'13:00',endTime:'02:00',notes:'Zabrać dokumenty'}),true);
 assert.equal(run('testSession.dialogueState.activeHourChoice.field'),'endTime');assert.deepEqual(hours().map(b=>b.textContent),['02:00','14:00']);await hours()[1].onclick();assert.equal(lastPayload.manualTimeChoice.field,'endTime');assert.equal(run('tasks[0].time'),'13:00');assert.equal(run('tasks[0].endTime'),'14:00');assert.equal(run('tasks[0].notes'),'Zabrać dokumenty');
 // Reminders keep their existing review contract after an exact hour button.
 begin();await turn('Przypomnij mi o lekarzu 4 stycznia o 1:00.',command({type:'set_entry_reminder',date:'2027-01-04',startTime:'01:00',message:'Lekarz'}),true);
 assert.deepEqual(hours().map(b=>b.textContent),['01:00','13:00']);await hours()[1].onclick();assert.equal(run('pendingVoiceItem.type'),'reminder');assert.equal(run('pendingVoiceItem.time'),'13:00');assert.equal(run('pendingVoiceItem.message'),'Lekarz');assert.equal(run('tasks.length'),0,'A reminder is still reviewed before saving');
 // An offline hour choice remains retryable; stale captured buttons cannot submit.
 begin();await turn('Utwórz spotkanie 4 stycznia o 1:00',command({query:'Spotkanie',date:'2027-01-04',startTime:'01:00'}),true);
 run("originalRequest=plannerApiRequest;plannerApiRequest=async()=>{throw Error('Test offline')}");await hours()[1].onclick();assert.match(get('oktiDecision').querySelector('.okti-decision-error').textContent,/Test offline/);assert.equal(hours()[1].disabled,false);assert.equal(run('tasks.length'),0);run('plannerApiRequest=originalRequest');
 const oldHour=hours()[0];await hours()[1].onclick();const afterChoice=requestCount;await oldHour.onclick();assert.equal(requestCount,afterChoice);assert.equal(run('tasks.length'),1);assert.equal(run('tasks[0].time'),'13:00');
 // Without an indicated hour the original manual wheels still choose arbitrary minutes.
 begin();await turn('Utwórz wizytę 4 stycznia',command({query:'Wizyta',date:'2027-01-04'}));
 assert.equal(hours().length,0);const cols=get('oktiDecision').querySelectorAll('[role=spinbutton]');assert.equal(cols.length,2);cols[0].scrollTop=19*44;cols[0].onscroll();cols[1].scrollTop=35*44;cols[1].onscroll();assert.match(options()[0].textContent,/19:35/);
 const wheelCalls=modelCalls;await options()[0].onclick();assert.equal(modelCalls,wheelCalls);assert.equal(lastPayload.manualTimeChoice.time,'19:35');assert.equal(run('tasks[0].time'),'19:35');assert.equal(run('tasks[0].endTime'),'20:35');
 // The production failure: a model may ask only a natural-language question,
 // without an action or activeHourChoice. The API must still expose the pair.
 for(const [kind,audio,index] of [['command',false,0],['command',true,1],['event',true,1]]){
  begin();const question={kind,intent:'continue',action:'continue',reply:'Czy chodzi o pierwszą w nocy czy trzynastą po południu?',operations:[],focus:'',ambiguity:kind==='event'?{field:'startTime',choices:['01:00','13:00']}:null,uiAction:null};
  await turn('Dodaj konsultację 4 stycznia na pierwszą na pół godziny.',question,audio);
  assert.deepEqual(hours().map(b=>b.textContent),['01:00','13:00']);assert.equal(run('tasks.length'),0);assert.equal(run('testSession.dialogueState.activeHourChoice.mode'),'conversation');
  assert.match(run('testSession.history[0].content'),/konsultację.*4 stycznia.*pół godziny/);
  const calls=modelCalls;model=command({query:'Konsultacja',date:'2027-01-04',startTime:'07:00',durationMinutes:30});await hours()[index].onclick();
  const time=index?'13:00':'01:00';assert.equal(modelCalls,calls+1,'The still-uninterpreted event uses the original conversation, rather than creating an empty event');assert.ok(lastPayload.dialogue.some(m=>m.role==='user'&&/konsultację.*4 stycznia.*pół godziny/.test(m.content)));assert.equal(run('tasks[0].title'),'Konsultacja');assert.equal(run('tasks[0].date'),'2027-01-04');assert.equal(run('tasks[0].time'),time);assert.equal(run('tasks[0].endTime'),index?'13:30':'01:30');assert.equal(lastResult.dialogueState.activeHourChoice,undefined);
 }
 // A previously issued structured question may have conversationAmbiguity only.
 begin();await turn('Dodaj konsultację 4 stycznia na pierwszą.',{kind:'event',intent:'continue',action:'continue',reply:'01:00 czy 13:00?',operations:[],focus:'startTime',ambiguity:{field:'startTime',choices:['01:00','13:00']},uiAction:null});
 run("delete testSession.dialogueState.activeHourChoice;testSession.dialogueState.mode='idle';testSession.dialogueState.pendingField='title';showVoiceClarification(testSession,'01:00 czy 13:00?')");assert.deepEqual(hours().map(b=>b.textContent),['01:00','13:00']);model=command({query:'Konsultacja',date:'2027-01-04',startTime:'01:00'});await hours()[1].onclick();assert.equal(run('tasks[0].time'),'13:00');assert.equal(run('tasks[0].title'),'Konsultacja');
 // Choosing a date uses the current session; completed creation remains immediate.
 begin();await turn('Utwórz wizytę o 17:00',command({query:'Wizyta',startTime:'17:00'}));assert.ok(options().some(b=>b.textContent==='Jutro'));
 model=command({date:'2027-01-04'});await options().find(b=>b.textContent==='Jutro').onclick();assert.equal(lastPayload.text,'Jutro');assert.equal(run('tasks[0].time'),'17:00');
 // General three-option clarification remains read-only until one current button is chosen.
 begin();const ask={kind:'command',intent:'continue',action:'continue',reply:'Którą odpowiedź wybierasz?',operations:[],focus:'intent',ambiguity:null,uiAction:null,clarificationChoices:[{label:'Pierwsza',detail:'Pierwszy opis',answer:'Wybieram pierwszą.'},{label:'Druga',answer:'Wybieram drugą.'},{label:'Szukaj dalej',answer:'Poszukaj innych możliwości.'}]};
 await turn('Mam pytanie',ask);assert.equal(options().length,4);assert.equal(run('tasks.length'),0);const old=options()[0],count=requestCount;
 get('oktiDecision').querySelector('[aria-label="Zamknij pytanie"]').click();await old.onclick();assert.equal(requestCount,count,'Closed decisions cannot send stale answers');assert.equal(run('voiceDialogues.main===testSession'),true,'Hiding a question preserves the conversation');
 run("showVoiceClarification(testSession,'Którą odpowiedź wybierasz?');started=null;startPlannerRecording=(channel,makeSession)=>{started={channel,session:makeSession()}};");
 options().find(b=>b.textContent==='Zmień').click();await settle();assert.equal(get('oktiDecision').hidden,true);assert.equal(run('started.channel'),'main');assert.equal(run('started.session===testSession'),true);assert.equal(run('!!document.querySelector(".app").inert'),false);
 // A turn failure keeps the question actionable for retry and never claims success.
 run("showVoiceClarification(testSession,'Którą odpowiedź wybierasz?');originalRequest=plannerApiRequest;plannerApiRequest=async()=>{throw Error('Test offline')}");
 await options()[0].onclick();assert.match(get('oktiDecision').querySelector('.okti-decision-error').textContent,/Test offline/);assert.equal(options()[0].disabled,false);assert.equal(run('tasks.length'),0);run('plannerApiRequest=originalRequest');
 // Switching or editing the source makes captured options stale without sending another request.
 const staleOption=options()[0],before=requestCount;run("pendingVoiceItem={type:'event',title:'Inny',date:'2027-01-05',startTime:'18:00',endTime:'19:00'}");await staleOption.onclick();assert.equal(requestCount,before);
 run("OktiCommunication.close();clearVoicePreview();pendingVoiceItem={type:'event',title:'Zachowany projekt',date:'2027-01-05',startTime:'18:00',endTime:'19:00'};showVoicePreview(pendingVoiceItem)");get('oktiDecision').querySelector('[aria-label="Zamknij pytanie"]').click();assert.equal(run('pendingVoiceItem.title'),'Zachowany projekt','Closing the review keeps its draft; only the explicit reject button discards it');
 assert.match(fs.readFileSync('index.html','utf8'),/min-height:82px/);assert.match(fs.readFileSync('index.html','utf8'),/okti-decision-card h2\{[^}]*clamp\(25px/);
 // The keyboard opens the bare glass preview. Exercise the retained typed Engine 3 flow explicitly.
 begin();
 const dock=w.document.querySelector('.octi-dock[data-channel=main]');
 const openComposer=async()=>{run("OktiCommunication.close();closeEventActions();showView('day')");await new Promise(r=>w.setTimeout(r,250));const add=w.document.querySelector('.phone-add-slot');if(add.getAttribute('aria-expanded')!=='true')add.click();w.document.querySelector('#phoneAddActions [data-action=keyboard]').click();assert.notEqual(w.getComputedStyle(get('oktiTextForm')).display,'none')};
 await openComposer();
 const composer=get('oktiTextComposer'),input=get('oktiTextInput'),form=get('oktiTextForm');
 assert.equal(composer.classList.contains('hidden'),false);assert.equal(w.document.activeElement,input);
 const untouched=requestCount;await form.onsubmit(new w.Event('submit'));assert.equal(requestCount,untouched);
 input.value='Utwórz wizytę 4 stycznia o 7:00';
 model=command({query:'Wizyta',date:'2027-01-04',startTime:'07:00'});
 const first=form.onsubmit(new w.Event('submit'));
 const waitFor=async predicate=>{for(let i=0;i<200&&!predicate();i++)await new Promise(r=>w.setTimeout(r,5));assert.ok(predicate(),'Expected terminal question');};
 const noBubbles=()=>{assert.equal(composer.classList.contains('hidden'),false);assert.equal(get('oktiDecision').hidden,true);assert.equal(get('mainClarification'),null);};
 const reply=async value=>{input.value=value;await form.onsubmit(new w.Event('submit'));};
 await waitFor(()=>run('tasks.length')===1&&!input.readOnly);
 assert.equal(lastPayload.text,'Utwórz wizytę 4 stycznia o 7:00');assert.equal(lastPayload.audio,undefined);assert.ok(!lastPayload.dialogue.some(m=>m.content.includes('Zachowany projekt')),'Joshua has its own history');
 noBubbles();assert.equal(run('tasks[0].time'),'07:00');assert.equal(run('voiceDialogues.main===testSession'),true,'Joshua does not take over the Okti session');
 await reply('Nie');await first;assert.equal(input.value,'');noBubbles();
 // Terminal-only structured questions and exact choices, with no visual Okti handoff.
 run("clearVoiceDialogue('joshua')");
 model=command({query:'Konsultacja',date:'2027-01-05'});await reply('Utwórz konsultację 5 stycznia');
 assert.equal(run('voiceDialogues.joshua.dialogueState.pendingField'),'startTime');noBubbles();
 model=command({query:'Konsultacja',date:'2027-01-05',startTime:'19:00'});input.value='19:00';
 const second=form.onsubmit(new w.Event('submit'));await waitFor(()=>run('tasks.length')===2&&!input.readOnly);
 // Continue in the same terminal with a real saved location, using a mocked geocoder.
 run("originalInfo=getApiInfo;getApiInfo=async()=>({conversationFeatures:['google-geocoding-v1']});originalRequest=plannerApiRequest;plannerApiRequest=async(path,options)=>path==='/locations/resolve'?{places:[{label:'Dresden, Teststraße 1',city:'Dresden',countryCode:'DE',placeId:'test-place',latitude:51.05,longitude:13.74}]}:originalRequest(path,options)");
 await reply('Tak');await waitFor(()=>!input.readOnly);
 await reply('Dresden, Teststraße 1');await waitFor(()=>!input.readOnly);
 await reply('Tak');await second;
 noBubbles();assert.equal(run('tasks[1].time'),'19:00');assert.equal(run('tasks[1].location'),'Dresden, Teststraße 1');assert.equal(run('tasks[1].googlePlace.placeId'),'test-place');
 run('getApiInfo=originalInfo;plannerApiRequest=originalRequest');
 // Overlap requires a written decision before actual persistence.
 run("clearVoiceDialogue('joshua')");
 model=command({query:'Kolizja',date:'2027-01-04',startTime:'07:15',durationMinutes:30});
 input.value='Dodaj Kolizję 4 stycznia o 07:15 na 30 minut';
 const overlap=form.onsubmit(new w.Event('submit'));await waitFor(()=>!input.readOnly);
 assert.equal(run('tasks.length'),2);noBubbles();
 await reply('Nie');await overlap;assert.equal(run('tasks.length'),2);noBubbles();
 // Written yes/no review is used for reminders, never the voice confirmation card.
 run("clearVoiceDialogue('joshua')");
 model=command({type:'set_entry_reminder',date:'2027-01-08',startTime:'14:15',message:'Dokumenty'});
 input.value='Przypomnij mi o dokumentach 8 stycznia o 14:15';
 const reminder=form.onsubmit(new w.Event('submit'));await waitFor(()=>!input.readOnly);
 noBubbles();assert.equal(run('ideas.some(i=>i.alarm?.message==="Dokumenty")'),false);
 await reply('Tak');await reminder;assert.equal(run('ideas.some(i=>i.alarm?.message==="Dokumenty")'),true);noBubbles();

 get('oktiTextComposer').querySelector('.close-x').click();
 begin();await openComposer();input.value='Zrób listę zakupów:\nMleko\nChleb';
 run("originalRequest=plannerApiRequest;plannerApiRequest=async()=>{throw Error('Test offline')}");
 await form.onsubmit(new w.Event('submit'));
 assert.equal(composer.classList.contains('hidden'),false);assert.equal(input.value,'Zrób listę zakupów:\nMleko\nChleb');assert.match(get('oktiTextStatus').textContent,/Test offline/);
 get('oktiTextComposer').querySelector('.close-x').click();await openComposer();assert.match(input.value,/Mleko/);
 get('oktiTextComposer').querySelector('.close-x').click();run('plannerApiRequest=originalRequest');
 // The same composer retains real user and assistant turns and sends context on the next typed request.
 begin();await openComposer();
 const chat=(reply)=>({kind:'command',intent:'continue',action:'continue',reply,operations:[],focus:'',ambiguity:null,uiAction:null});
 model=chat('Mogę pomóc przygotować listę. Co masz kupić?');
 input.value='Pomożesz mi zrobić listę?';await form.onsubmit(new w.Event('submit'));
 const log=get('oktiTextLog');
 assert.equal(composer.classList.contains('hidden'),false);
 assert.match(log.textContent,/TyPomożesz.*JoshuaMogę pomóc/s);
 assert.equal(get('oktiDecision').hidden,true,'Plain answers stay in the message window');
 model=chat('Rozumiem, chodzi o mleko i chleb.');
 input.value='Mleko i chleb.';await form.onsubmit(new w.Event('submit'));
 assert.ok(lastPayload.dialogue.some(m=>m.role==='user'&&m.content==='Pomożesz mi zrobić listę?'));
 assert.ok(lastPayload.dialogue.some(m=>m.role==='assistant'&&m.content.includes('Co masz kupić?')));
 assert.match(log.textContent,/Mleko i chleb.*Rozumiem/s);
 get('oktiTextComposer').querySelector('.close-x').click();await openComposer();
 assert.match(log.textContent,/Pomożesz mi zrobić listę/,'Reopening the same page retains the visible chat');
 get('oktiTextComposer').querySelector('.close-x').click();
 console.log('Communication UI: real normalized audio → Worker → two exact hour buttons → next request → durable save; PL/EN, AM/PM including midnight/noon, minutes, arbitrary manual wheels, date and 3-option answers, hidden transcript/internal history, voice handoff, stale/closed decisions, offline retry and source freshness passed; Joshua isolated session, text-only creation, exact time, Google location, overlap rejection, reminder confirmation and continued chat passed (external providers mocked).');
}finally{dom.window.close();globalThis.fetch=savedFetch}
