import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {JSDOM}=createRequire(import.meta.url)('jsdom');

const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://planner.test/',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window,context=dom.getInternalVMContext(),run=source=>vm.runInContext(source,context),get=id=>w.document.getElementById(id);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const maps=[];
Object.assign(w,{structuredClone,TextEncoder,TextDecoder,AbortController,Response,Request,confirm:()=>true,alert(){},fetch:async()=>new Response('{}'),open:(...args)=>maps.push(args)});
w.HTMLElement.prototype.scrollIntoView=function(){};
w.HTMLMediaElement.prototype.pause=function(){};
w.HTMLMediaElement.prototype.load=function(){};
run(fs.readFileSync('sync-core.js','utf8'));
for(const script of w.document.querySelectorAll('script'))if(!script.src)run(script.textContent);
const realShowPlannerWeather=run('showPlannerWeather');

try{
 w.document.querySelector('.app').inert=false;
 run(`tasks=[{id:'event-sheet',title:'Spotkanie projektowe',date:'2026-10-12',time:'12:00',endTime:'13:00',location:'Rynek 1, Dresden',notes:'Szczegóły wydarzenia'}];showPlannerWeather=async()=>{};openEventActions(tasks[0]);`);
 await settle();
 const sheet=get('eventModal').querySelector('.event-sheet'),header=get('eventHeader'),main=get('eventMainRegion'),content=get('eventContent'),panel=get('eventConversationPanel'),footer=get('eventFooter');
 // A rendered video frame and animated menu hints must not rebuild controls
 // while a finger is down. Header identity is necessary for Safari click delivery.
 const timeIcon=get('eventTime').firstChild,dateText=get('eventDate').firstChild,locationText=get('eventLocationText').firstChild;
 const stage=footer.querySelector('.octi-dock .stage');
 for(let frame=0;frame<12;frame++){stage.classList.add('artwork-frame');await settle()}
 assert.equal(get('eventTime').firstChild,timeIcon,'Artwork frames do not replace the time control');
 assert.equal(get('eventDate').firstChild,dateText,'Artwork frames do not replace the date text');
 assert.equal(get('eventLocationText').firstChild,locationText,'Artwork frames do not replace location text');
 assert.ok(sheet,'the event opens as a dedicated event sheet');
 assert.equal(get('eventModal').getAttribute('role'),'dialog');
 for(const node of [header,main,panel,footer])assert.equal(node.parentElement,sheet,'header, main, conversation and communication footer are separate sheet regions');
 assert.equal(get('actionTitle').parentElement.className,'event-header-top','the event title uses the dedicated opaque top row');
 assert.equal(header.contains(get('actionTitle')),true);
 assert.equal(header.contains(get('closeEvent')),true);assert.equal(get('eventActionsMenu').contains(get('eventConversationToggle')),true,'collapsed conversation can reopen from the secondary actions menu');assert.equal(get('eventHeaderActions').querySelectorAll('button').length,3,'people, more and close remain in the event header');
 assert.equal(get('eventDate').textContent,'12 października 2026');
 assert.match(get('eventHeaderMeta').textContent,/12:00.*13:00/);
 for(const id of ['actionMeta','eventWeather','navigateBtn','eventEditBox','timerBox'])assert.equal(content.contains(get(id)),true,`${id} stays in the independently scrolling event content`);
 for(const id of ['eventVoice','eventVoiceCountdown','eventRecordCancel','eventVoiceHint'])assert.equal(footer.contains(get(id)),true,`${id} stays in the stationary communication footer`);
 assert.ok(get('eventVoiceHint').classList.contains('octi-legacy'),'legacy event recording hint remains hidden behind the glass dock');
 assert.equal(panel.contains(get('eventReplyDock')),true,'the dormant typed reply belongs to the glass conversation frame');
 assert.equal(get('eventTextForm').classList.contains('hidden'),true,'the typed event command is not permanently visible');
 assert.equal(w.getComputedStyle(content).overflowY,'auto');
 assert.equal(w.getComputedStyle(get('eventConversationBody')).overflowY,'auto');
 assert.equal(header.contains(get('eventActionsToggle')),true,'secondary event actions use the header more button instead of another plus');
 assert.equal(main.contains(get('eventActionsMenu')),true);
 assert.equal(footer.contains(get('eventActionsToggle')),false);
 assert.equal(panel.contains(get('eventActionsToggle')),false);
 assert.match(get('eventLocationText').textContent,/Rynek 1, Dresden/);
 get('navigateBtn').click();
 assert.equal(maps.length,1,'the existing navigation button handler still executes');
 assert.equal(maps[0][0],'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('Rynek 1, Dresden'));

 const originalHandlers=Object.fromEntries(['actionDone','actionEdit','actionTimer','actionDelete','eventVoice','eventRecordCancel','navigateBtn'].map(id=>[id,get(id).onclick]));
 for(const [id,handler] of Object.entries(originalHandlers))assert.equal(typeof handler,'function',`${id} retains its original actionable handler`);
 assert.equal(get('eventVoice').classList.contains('event-voice-idle'),true,'the idle microphone receives its presentation label');
 const noteCard=get('eventNotesCards').firstElementChild,noteCopy=noteCard.querySelector('button');
 const artwork=footer.querySelector('.okti-static-glass');
 noteCopy.focus();
 for(let frame=0;frame<5;frame++){artwork.classList.toggle('is-rendered',frame%2===0);await settle()}
 assert.equal(get('eventNotesCards').firstElementChild,noteCard,'Artwork updates must not replace the note during touch');
 assert.equal(w.document.activeElement,noteCopy,'Artwork updates preserve focused copy control');
 run("activeTask.notes='Zmieniona notatka';renderEventContextDetails(activeTask)");await settle();
 assert.match(get('eventNotesCards').textContent,/Zmieniona notatka/,'Real note changes still render');
 assert.notEqual(get('eventNotesCards').firstElementChild,noteCard);
 get('eventVoice').textContent='Wyślij';get('eventVoice').classList.add('recording');await settle();
 assert.equal(get('eventVoice').classList.contains('event-voice-idle'),false,'the recording send button never displays the idle microphone label');
 get('eventVoice').classList.remove('recording');await settle();
 assert.equal(get('eventVoice').classList.contains('event-voice-idle'),false,'a prepared recording keeps the plain send label');
 run(`resetRecordingUi('event');`);await settle();
 assert.equal(get('eventVoice').textContent,'🎤');
 assert.equal(get('eventVoice').classList.contains('event-voice-idle'),true,'the existing recording reset restores the idle microphone presentation');
 get('eventActionsToggle').click();
 assert.equal(get('eventActionsToggle').getAttribute('aria-expanded'),'true');
 assert.equal(get('eventActionsMenu').classList.contains('hidden'),false);
 for(const id of ['actionDone','actionEdit','actionTimer','actionDelete'])assert.equal(get('eventActionsMenu').contains(get(id)),true,`${id} remains the original actionable button`);
 get('actionEdit').click();
 assert.equal(get('eventEditBox').classList.contains('hidden'),false,'the original manual edit action still opens the editor');
 get('eventActionsToggle').click();
 get('actionTimer').click();
 assert.equal(get('timerBox').classList.contains('hidden'),false,'the original timer action still opens the timer');
 assert.equal(get('eventEditBox').classList.contains('hidden'),true);
 for(const [id,handler] of Object.entries(originalHandlers))assert.equal(get(id).onclick,handler,`${id} retains its existing handler`);

 run(`eventSheetSession=beginVoiceDialogue('event',activeTask.id,voiceDialogueCurrent('event',activeTask.id));eventSheetSession.history=[{role:'user',content:'Przesuń spotkanie'},{role:'assistant',content:'Na którą godzinę?'}];eventSheetSession.dialogueState={engine:3,draft:{title:'Spotkanie projektowe'}};showVoiceClarification(eventSheetSession,'Na którą godzinę?');`);
 const conversation=get('eventConversation'),reply=get('eventClarification'),input=reply.querySelector('input'),replyButtons=[...reply.querySelectorAll('button')],replyHandlers=replyButtons.map(button=>button.onclick),session=run('voiceDialogues.event'),history=run('voiceDialogues.event.history'),draft=run('voiceDialogues.event.dialogueState');
 input.value='O 14:30';
 await settle();
 assert.equal(get('eventConversationBody').contains(conversation),true,'the generated conversation node moves into its own scrolling panel');
 assert.equal(get('eventReplyDock').contains(reply),true,'the original clarification node stays in the reply dock');
 assert.equal(panel.classList.contains('hidden'),false,'a new conversation opens the separate conversation panel');assert.equal(panel.contains(get('eventReplyDock')),true,'reply and history share the glass frame');assert.ok(get('eventConversationTools').contains(replyButtons[0]),'original keyboard is moved inside the frame');assert.equal(get('eventConversationTools').contains(get('closeEventConversation')),true);assert.equal(panel.classList.contains('octi-chat-frame'),true);assert.equal(replyButtons[0].onclick,replyHandlers[0]);
 get('closeEventConversation').click();
 await settle();
 assert.equal(panel.classList.contains('hidden'),true,'closing the conversation only collapses its panel');
 assert.equal(run('voiceDialogues.event'),session);
 assert.equal(run('voiceDialogues.event.history'),history);
 assert.equal(run('voiceDialogues.event.dialogueState'),draft);
 assert.equal(get('eventConversation'),conversation,'closing the panel preserves the generated conversation node');
 assert.equal(get('eventClarification'),reply,'closing the panel preserves the generated reply node');
 assert.equal(input.value,'O 14:30');
 get('eventConversationToggle').click();
 await settle();
 assert.equal(panel.classList.contains('hidden'),false,'the footer can reopen the same conversation');
 assert.equal(get('eventClarification').querySelector('input'),input);
 assert.equal(input.value,'O 14:30');
 for(let index=0;index<replyButtons.length;index++)assert.equal(replyButtons[index].onclick,replyHandlers[index],'moving the clarification preserves original reply handlers');
 get('closeEventConversation').click();
 run(`eventSheetSession.history.push({role:'assistant',content:'Nowa wiadomość'});renderVoiceConversation(eventSheetSession);`);
 await settle();
 assert.equal(panel.classList.contains('hidden'),false,'new messages reveal the previously collapsed conversation');
 assert.equal(get('eventConversation'),conversation);
 assert.match(conversation.textContent,/Nowa wiadomość/);

 // The real recurrence transition temporarily replaces the event sheet with its
 // existing confirmation modal. Closing that modal must not strand an inert app.
 run(`tasks[0].endDate=tasks[0].date;clearVoiceDialogue('event');openEventActions(tasks[0]);`);await settle();
 await run(`processEventVoiceResult({item:{type:'event',changedFields:['recurrence'],recurrenceAction:'create',recurrence:{frequency:'weekly',interval:1,count:3}}},tasks[0].id)`);
 await settle();
 assert.equal(get('eventModal').classList.contains('hidden'),false,'event-scoped commands stay in the current event interface');
 assert.equal(get('eventRecurrencePreview').classList.contains('hidden'),true,'a scoped command cannot create a separate recurrence flow');
 assert.equal(run('tasks.length'),1,'only the open event remains');
 assert.match(get('eventConversation').textContent,/tylko to wydarzenie/);

 get('closeEvent').querySelector('path').dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));
 assert.equal(get('eventModal').classList.contains('hidden'),true,'the original event close action still closes the sheet');
 assert.equal(run('voiceDialogues.event'),null,'closing the whole event retains the original dialogue cleanup');
 run(`openEventActions(tasks[0]);`);await settle();
 get('eventActionsToggle').click();get('actionDone').click();
 assert.equal(run('tasks[0].done'),true,'the original completed action still persists the event');
 assert.equal(get('eventModal').classList.contains('hidden'),true);
 run(`openEventActions(tasks[0]);`);await settle();
 get('eventActionsToggle').click();get('actionDelete').click();
 await settle();
 assert.equal(run('tasks.length'),0,'the original delete action still deletes its event');

 run(`tasks=[{id:'google-readonly',title:'Zadanie Google',date:'2026-10-12',time:'12:00',endTime:'13:00',notes:'https://tasks.google.com/task/example'}];openEventActions(tasks[0]);`);await settle();
 assert.equal(footer.classList.contains('hidden'),true,'read-only Google tasks hide the communication footer');
 assert.equal(get('eventActionsToggle').classList.contains('hidden'),false,'read-only Google tasks retain the history menu');assert.equal(get('eventActionsMenu').contains(get('eventHistory')),true,'read-only history stays reachable through more actions');get('eventActionsToggle').click();assert.equal(get('eventHistory').classList.contains('hidden'),false);get('eventHistory').click();assert.equal(get('historyModal').classList.contains('hidden'),false,'the original history handler still works for a read-only Google task');
 assert.equal(panel.classList.contains('hidden'),true);
 for(const id of ['actionDone','actionEdit','actionTimer','actionDelete'])assert.equal(get(id).classList.contains('hidden'),true,`${id} remains hidden for read-only Google tasks`);
 // The flight is presentation only. Closing releases the logical event now;
 // a replacement opening cannot be hidden by an old animation's completion.
 run("closeEventActions();tasks=[{id:'flight-one',title:'Wymiana opon',date:'2026-10-12',time:'17:00',endTime:'18:00'},{id:'flight-two',title:'Drugie',date:'2026-10-12',time:'19:00',endTime:'20:00'}];selected=new Date('2026-10-12T12:00:00');showView('day')");await settle();
 const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height,x:left,y:top});
 sheet.getBoundingClientRect=()=>rect(12,12,366,170);get('taskList').getBoundingClientRect=()=>rect(0,250,390,400);
 for(const tile of get('taskList').querySelectorAll('[data-event-id]')){tile.getBoundingClientRect=()=>rect(80,400,180,67);for(const n of [...tile.querySelectorAll('.task-title,.task-time'),...(tile.nextElementSibling?.querySelectorAll('.phone-event-title-text,.phone-event-time')||[])])n.getBoundingClientRect=()=>rect(90,410,160,20)}
 get('actionTitle').getBoundingClientRect=()=>rect(28,27,240,34);get('eventTime').getBoundingClientRect=()=>rect(28,110,130,36);
 const animations=[];w.HTMLElement.prototype.animate=function(frames,options){let finish;const a={target:this,frames,options,finished:new Promise(resolve=>{finish=resolve}),cancel(){finish()},finish(){finish()}};animations.push(a);return a};
 run('openEventActions(tasks[0])');assert.equal(w.OktiEventMotion.getState().closing,false);assert.ok(animations.some(a=>a.options.duration===340));assert.ok(get('eventModal').querySelector('.okti-event-flight-label'));
 get('eventModal').querySelector('.okti-event-dim').style.opacity='.4';run('closeEventActions()');assert.equal(animations.filter(a=>a.target.classList.contains('okti-event-dim')).at(-1).frames[0].opacity,.4,'Interrupted opening fades from its current shade');get('eventModal').querySelector('.okti-event-dim').style.opacity='';assert.equal(run('activeTask'),null);assert.equal(get('eventModal').classList.contains('hidden'),true);assert.equal(get('eventModal').classList.contains('okti-event-exiting'),true);assert.equal(get('eventModal').inert,true);assert.equal(w.OktiEventMotion.getState().closing,true);
 const landing=animations.filter(a=>a.target.classList.contains('okti-event-flight-panel')).at(-1);
 assert.equal(landing.options.duration,175);
 assert.ok(!animations.some(a=>a.target.classList.contains('okti-event-return')),'no fade while the real tile is hidden');
 const surface=w.document.querySelector('.okti-event-return');
 const underlying=get('taskList').querySelector('[data-event-id="flight-one"]');
 assert.ok(surface.contains(landing.target)&&underlying.inert&&underlying.classList.contains('okti-event-held'),'only the moving face is visible during return');
 const dimming=animations.filter(a=>a.target.classList.contains('okti-event-dim')).at(-1);
 assert.equal(dimming.options.duration,240);
 assert.equal(dimming.options.duration-landing.options.duration,65,'background continues to lighten after touchdown');
 landing.finish();await settle();
 assert.equal(surface.childElementCount,0,'remove the moving copy in the same turn as restoring the original');
 assert.ok(!underlying.inert&&!underlying.classList.contains('okti-event-held'),'release interaction at touchdown');
 assert.ok(!animations.some(a=>a.target===surface),'no duplicate or fading lettering after touchdown');
 assert.ok([...get('taskList').querySelectorAll('[data-event-id]')].every(n=>n.style.visibility!=='hidden'),'tile restored before fade');
 run('openEventActions(tasks[1])');await settle();assert.equal(run('activeTask.id'),'flight-two');assert.equal(get('eventModal').classList.contains('hidden'),false);assert.equal(get('eventModal').classList.contains('okti-event-exiting'),false);assert.equal(!!get('eventModal').inert,false);
 w.OktiEventMotion.stop();assert.equal(get('eventModal').querySelector('.okti-event-flight-label'),null);assert.equal(get('actionTitle').style.visibility,'');
 // Accepted presentation contract: event identity controls the whole palette,
 // and the moving face hands off to the original nodes while the dimmer clears.
 const timing=animations.find(a=>a.target.classList.contains('okti-event-flight-band')&&a.frames.some(frame=>frame.opacity===.93));
 assert.ok(timing&&timing.options.duration===150,'the dark title backing arrives at the start of the flight');
 assert.ok(!animations.some(a=>a.target.matches('[data-event-id],.phone-event-title,.okti-event-flight-label')&&a.frames.some(f=>'opacity' in f)),'no independent fading of calendar text');
 const panelFlights=animations.filter(a=>a.target.classList.contains('okti-event-flight-panel')&&a.frames.some(frame=>frame.width));
 assert.ok(panelFlights.length>0&&panelFlights.every(a=>a.frames.every(frame=>!frame.transform)),'rounded panel geometry must not be flattened by nonuniform scaling');
 for(const title of ['Wydarzenie','Spotkanie','Planowanie projektu','Koncert']){
  const rows=Array.from({length:14},(_,i)=>({id:'repeat-'+i,time:String(i+8).padStart(2,'0')+':00',date:'2026-12-25',title}));
  w.repeatedHeaders=rows;
  const before=JSON.stringify(rows);
  run('plannerPrepareCalendarArtwork(repeatedHeaders)');
  const keys=Array.from(run('repeatedHeaders.map(plannerEventHeaderArtwork)'));
  for(let i=0;i<=6;i++)assert.equal(new Set(keys.slice(i,i+8)).size,8);
  assert.ok(!keys.includes('spotkanie'));
  if(title==='Koncert')assert.equal(keys[0],'koncert');
  else assert.ok(keys.slice(0,8).includes('tramwaj'));
  run('plannerPrepareCalendarArtwork(repeatedHeaders.slice().reverse())');
  assert.deepEqual(Array.from(run('repeatedHeaders.map(plannerEventHeaderArtwork)')),keys);
  assert.equal(JSON.stringify(rows),before);
 }
 run(`window.samples=Array.from({length:8},(_,i)=>({id:'palette-'+i,title:'Spotkanie',date:'2026-10-12',time:'12:00',endTime:'13:00'}));plannerPrepareDayColours(samples,'2026-10-12')`);
 assert.equal(new Set(w.samples.map(t=>w.plannerEventPalette(t))).size,8);
 for(const sample of w.samples){
  w.colorSample=sample;const palette=w.plannerEventPalette(sample);
  run('openEventActions(colorSample)');assert.equal(get('eventModal').dataset.eventPalette,palette,'the event sheet must retain the tile color family');
  run('closeEventActions()');assert.equal(run('activeTask'),null,'the longer exit never delays logical event cleanup');w.OktiEventMotion.stop();
 }

 run('openEventActions(tasks[1])');w.OktiEventMotion.stop();
 const calendarGlass=w.document.querySelector('.voice-area .okti-static-glass');
 const calendarDock=calendarGlass.closest('.voice-area');
 assert.notEqual(w.getComputedStyle(calendarGlass).display,'none','Keep the calendar actor mounted');
 assert.equal(w.getComputedStyle(calendarDock).opacity,'0','Hide the calendar behind the open event');
 assert.equal(w.getComputedStyle(calendarDock).pointerEvents,'none','Only the event recorder receives input');
 assert.notEqual(w.getComputedStyle(artwork).display,'none','The foreground recorder owns the visible glass');
 run("closeEventActions()");
 assert.notEqual(w.getComputedStyle(calendarDock).opacity,'0','Reveal the calendar before removing the event actor');
 assert.equal(w.getComputedStyle(calendarDock).pointerEvents,'none','Block accidental presses during handoff');
 run("OktiEventMotion.stop()");await settle();
 assert.notEqual(w.getComputedStyle(calendarGlass).display,'none','Calendar glass returns after closing the event');
 // Pin and reminder icons occupy the start of the row. The flying digits
 // must land at the number span, including that reserved horizontal space.
 run("closeEventActions();OktiEventMotion.stop();tasks=[{id:'located-flight',title:'Telefon',date:'2026-10-12',time:'12:00',endTime:'13:00',location:'Rynek 1, Dresden',reminder:{minutesBefore:5}}];selected=new Date('2026-10-12T12:00:00');showView('day')");
 const locatedTile=get('taskList').querySelector('[data-event-id="located-flight"]');
 const locatedText=w.document.createElement('span');locatedText.className='phone-event-title';
 locatedText.innerHTML='<span class="phone-event-title-text">Telefon</span><small class="phone-event-time"><span class="phone-event-reminder-icon">Bell</span><span class="phone-event-location-icon">Pin</span><span class="phone-event-time-range">12:00–13:00</span></small>';locatedTile.after(locatedText);
 locatedTile.getBoundingClientRect=()=>rect(80,400,180,67);
 locatedText.querySelector('.phone-event-title-text').getBoundingClientRect=()=>rect(90,410,150,18);
 locatedText.querySelector('.phone-event-time').getBoundingClientRect=()=>rect(90,430,120,12);
 locatedText.querySelector('.phone-event-time-range').getBoundingClientRect=()=>rect(116,430,94,12);
 const nativeRect=w.HTMLElement.prototype.getBoundingClientRect;
 w.HTMLElement.prototype.getBoundingClientRect=function(){
  if(this.parentElement?.id==='eventTime'&&this.tagName==='SPAN')return rect(60,119,90,18);
  if(this.classList.contains('okti-event-flight-label'))return rect(parseFloat(this.style.left)||0,parseFloat(this.style.top)||0,parseFloat(this.style.width)||90,parseFloat(this.style.height)||18);
  return nativeRect.call(this);
 };
 run('openEventActions(tasks[0])');
 assert.equal(get('eventLocationRow').classList.contains('hidden'),false,'the address is laid out before measuring the opening panel');
 run('closeEventActions()');
 const returningTime=animations.filter(a=>a.target.dataset.kind==='time'&&a.frames.some(frame=>frame.transform)).at(-1);
 assert.ok(returningTime,'a located event retains its time flight');
 assert.match(returningTime.frames.at(-1).transform,/^translate\(56px,311px\)/,'digits land after the icons rather than at the beginning of the row');
 w.OktiEventMotion.stop();w.HTMLElement.prototype.getBoundingClientRect=nativeRect;

 // A delayed forecast changes its contents, not the already measured frame.
 w.realWeather=realShowPlannerWeather;let resolveForecast;
 w.pendingForecast=new Promise(resolve=>{resolveForecast=resolve});
 run("tasks=[{id:'rich-flight',title:'Spotkanie',date:iso(today()),time:'12:00',endTime:'13:00',location:'Rynek 1, Dresden',notes:'Notatka',weatherPlace:{location:'Rynek 1, Dresden',name:'Dresden',latitude:51,longitude:13,timezone:'Europe/Berlin'}}];showPlannerWeather=realWeather;plannerWeatherJson=()=>pendingForecast");
 sheet.getBoundingClientRect=()=>rect(12,12,366,get('eventWeather').dataset.layout==='forecast'?500:170);
 run('openEventActions(tasks[0])');
 assert.equal(get('eventWeather').dataset.layout,'forecast','the loading forecast reserves its space synchronously');
 assert.equal(get('eventLocationRow').classList.contains('hidden'),false);
 const richFrame=animations.filter(a=>a.target.classList.contains('okti-event-flight-panel')&&a.frames.some(frame=>frame.height)).at(-1);
 assert.equal(richFrame.frames.at(-1).height,'500px','the flight targets the rich layout from its first frame');
 const forecastDate=run('tasks[0].date');
 resolveForecast({timezone:'Europe/Berlin',hourly:{time:['11:00','12:00','13:00'].map(time=>forecastDate+'T'+time),temperature_2m:[12,13,14],precipitation_probability:[0,10,20],wind_speed_10m:[5,6,7],weather_code:[0,1,3]}});
 await settle();await settle();
 assert.equal(get('eventWeather').querySelectorAll('.weather-period').length,3,'the real deferred forecast fills the reserved card');
 assert.equal(sheet.getBoundingClientRect().height,500);assert.equal(richFrame.frames.at(-1).height,'500px');
 run('closeEventActions();OktiEventMotion.stop();showPlannerWeather=async()=>{}');
 w.matchMedia=()=>({matches:true});run('closeEventActions();openEventActions(tasks[0]);closeEventActions()');assert.equal(w.OktiEventMotion.getState(),null);assert.equal(get('eventModal').classList.contains('okti-event-exiting'),false);assert.equal(w.document.body.classList.contains('okti-event-transitioning'),false);
 console.log('Event sheet: preserved controls/dialogue, artwork mutation isolation, notes, navigation, recorder lifecycle, foreground artwork ownership, flight/close/reopen interruption cleanup and reduced motion passed (animation geometry and graphics simulated).');
}finally{dom.window.close()}
