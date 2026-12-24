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
Object.assign(w.HTMLDialogElement.prototype,{showModal(){this.open=true},close(){this.open=false}});
w.Blob=Blob;
w.MediaRecorder=class{
  static isTypeSupported(){return true}
  start(){this.state='recording'}
  stop(){this.state='inactive';this.ondataavailable({data:new Blob(['mock'],{type:'audio/mp4'})});queueMicrotask(()=>this.onstop?.())}
};
Object.defineProperty(w.navigator,'mediaDevices',{value:{getUserMedia:async()=>({getTracks:()=>[{stop(){}}]})}});
run('plannerRecordingAudible=async()=>true');
run(fs.readFileSync('task-board/voice.js','utf8'));
const api=w.OktiPaperVoice;
const parse=(text,draft={},source='audio')=>api.parse(text,source,draft,new Date(2026,11,24,12));
const start=parse('Przypnij tę kartkę na jutro o siódmej.');
assert.equal(start.date,'2026-12-25');
assert.deepEqual([...start.choices],['07:00','19:00']);
assert.equal(parse('druga opcja',start).time,'19:00');
assert.equal(parse('Jutro o 07:00',{},'text').time,'07:00');
assert.equal(parse('Za dwa dni o szesnastej trzydzieści').time,'16:30');
assert.equal(parse('12 stycznia o 16:30').date,'2027-01-12');
assert.equal(parse('w piątek o 7 rano').time,'07:00');
assert.equal(parse('o 16:00',parse('jutro')).mode,'review');
assert.equal(parse('jednak w sobotę',parse('jutro o 16:30')).date,'2026-12-26');
assert.equal(parse('31 lutego o 14:30').mode,'date');
assert.equal(parse('coś innego').mode,'other');
assert.equal(parse('anuluj').mode,'cancel');
assert.notEqual(parse('tak',start).mode,'save');
assert.equal(parse('jutro o 12 am').time,'00:00');
assert.equal(parse('jutro o 12 pm').time,'12:00');
assert.equal(parse('jutro o 25:05',parse('dziś o 13:15')).mode,'time');
assert.equal(parse('jednak o 14:30',parse('jutro o 16:00')).time,'14:30');
const key=run("oktiTaskBoard.add('Kartka testowa','')");
const board=get('taskBoardDialog'),frame=w.document.createElement('iframe');
board.open=true;board.append(frame);frame.contentWindow.oktiOpenPaperKey=()=>key;
const read=()=>run('oktiTaskBoard.list()[0].schedule');
const mode=()=>get('paperConversation')?.dataset.mode;
const mic=()=>get('paperConversation').querySelector('[data-ui=mic]').click();
const wait=async expected=>{
  for(let i=0;i<100&&mode()!==expected;i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(mode(),expected,get('paperConversation')?.textContent);
};
async function speak(text,expected){
  transcript=text;
  if(mode()==='idle')mic();
  await wait('recording');mic();await wait(expected);
}
try{
  assert.ok(api.open('keyboard'));
  const input=get('paperConversation').querySelector('[data-ui=input]');
  input.value='jutro o 16:00';
  input.form.requestSubmit();
  const confirm=get('paperConversation').querySelector('[data-ui=actions] button');
  frame.contentWindow.oktiOpenPaperKey=()=>null;
  confirm.click();
  assert.ok(!read());
  assert.equal(mode(),undefined);
  frame.contentWindow.oktiOpenPaperKey=()=>key;
  assert.ok(api.open('voice'));
  await speak('Przypnij na jutro o 07:00.','idle');
  assert.deepEqual(Object.keys(lastPayload).sort(),['audio','operation']);
  assert.deepEqual([...get('paperConversation').querySelectorAll('[data-ui=actions] button')].map(b=>b.textContent),['07:00','19:00']);
  await speak('Po południu.','idle');
  assert.match(get('paperConversation').textContent,/19:00/);
  assert.ok(!read());
  await speak('Tak.',undefined);
  assert.equal(read().time,'19:00');
  assert.equal(read().date,run('iso(new Date(new Date().setDate(new Date().getDate()+1)))'));
  assert.equal(run('tasks.length'),0);
  assert.equal(modelCalls,0);
  assert.equal(requestCount,3);
  console.log('Paper voice: Worker transcription with mocked ASR, clarification, confirmation and same-paper save OK');
}finally{globalThis.fetch=savedFetch;w.close()}
