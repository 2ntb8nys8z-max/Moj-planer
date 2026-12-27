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
Object.assign(b,{Blob,AbortController,MediaRecorder:class{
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
}finally{
  globalThis.fetch=original;
  b.close();
  w.close();
}
