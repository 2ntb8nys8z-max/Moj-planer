const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {JSDOM} = require('jsdom');
const {idea, command} = require('./model-fixtures.cjs');
const source = fs.readFileSync('worker.js', 'utf8');
const env = {PLANNER_ACCESS_TOKEN:'test-only-token-1234567890123456', OPENAI_API_KEY:'dummy',
  API_LIMITS_DB:{prepare(){return {run:async()=>{},bind(){return this},first:async()=>({})}}}};
const envelope = 'moj-planer-data-v1';
const legacy = [
  {id:0, text:'Archiwalny wpis', done:true, history:[{kind:'manual',at:'2025-05-01T10:00:00Z',summary:'Wcześniejsza zmiana'}],
    attachments:[{id:'audio-ref',type:'audio',transcript:'Dyktowane'}], voiceMemoId:'audio-ref',
    additions:[{text:'Dopisek'}], custom:{keep:true}},
  {id:'n', text:'Zadzwonić jutro', status:'todo'},
  {id:'list', entryType:'task', text:'Zakupy', list:{type:'shopping',items:[]}},
  {id:'old', entryType:'task', text:'Niepotwierdzony stary typ'},
  {id:'future', text:'Nowszy zapis', taskPaper:{version:6,extended:true}}
];
const event = {id:'cal',title:'Konferencja',date:'2026-12-01',startTime:'10:00'};
const seed = {'moj-planer-ideas':JSON.stringify(legacy),'moj-planer-tasks':JSON.stringify([event])};
let model, transcript;
function boot(storage) {
  const dom = new JSDOM(fs.readFileSync('index.html','utf8'), {url:'https://planner.test/', runScripts:'outside-only',pretendToBeVisual:true});
  const w = dom.window, run = code => vm.runInContext(code,dom.getInternalVMContext());
  Object.assign(w,{structuredClone,TextEncoder,TextDecoder,AbortController,Response,Request,
    confirm:()=>true,alert(){},fetch:async()=>new Response('{}')});
  // jsdom omits the native dialog methods. The browser test exercises real dialogs.
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.HTMLElement.prototype.scrollIntoView = function(){};
  w.HTMLMediaElement.prototype.pause = function(){};
  w.HTMLMediaElement.prototype.load = function(){};
  for (const [k,v] of Object.entries(storage)) w.localStorage.setItem(k,v);
  for (const script of w.document.scripts) if (!script.src) run(script.textContent);
  const read = code => JSON.parse(run('JSON.stringify('+code+')'));
  return {dom,w,run,read};
}
(async()=>{
  const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
  const original=globalThis.fetch;
  globalThis.fetch=async url => new Response(JSON.stringify(String(url).includes('/audio/transcriptions')?
    {text:transcript}:{choices:[{message:{content:JSON.stringify(model)}}]}));
  const {dom,w,run,read}=boot(seed);
  try {
    w.previousRelease={apiVersion:'2026.11.25.33.69-test',buildId:'4e08ea01abdbd09c',protocolVersion:2};
    assert.equal(run('plannerWorkerCompatible(previousRelease)'),true);
    assert.equal(run('plannerWorkerCompatible({...previousRelease,protocolVersion:1})'),false);
    assert.equal(run('plannerWorkerCompatible({...previousRelease,buildId:"unrecognized"})'),false);
    w.api=async(path,options)=>{
      const response=await worker.fetch(new Request('https://worker/',{...options,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.PLANNER_ACCESS_TOKEN}}),env);
      assert.equal(response.status,200);return response.json();
    };
    run("plannerApiRequest=api; loadVoiceMemo=async()=>null");
    async function turn(audioText, reply) {
      transcript=audioText; model=reply;
      w.clip=new Blob(['fixture audio'],{type:'audio/mp4'});
      await run("(async()=>{const s=voiceDialogues.main||beginVoiceDialogue('main',null,null);const r=await requestVoiceDialogue(s,clip);if(r)await applyVoiceDialogueResult(s,r)})()");
    }
    const empty={reply:'Jak nazwać zadanie?',kind:'idea',intent:'continue',action:'continue',operations:[],focus:'nazwa',ambiguity:null};
    const title='Zadzwonić do Ani';
    assert.deepEqual(read('oktiTaskBoard.list()'),[]);
    assert.deepEqual(read('ideas'),legacy);
    await turn('Dodaj zadanie poza kalendarzem',{...empty,entryDestination:'tasks',iconKey:'phone'});
    await turn(title,{...idea(title),intent:'propose'});
    assert.deepEqual(read('ideas'),legacy);
    const proposalId=run('voiceDialogues.main.dialogueState.pendingProposal.id');
    await turn('Tak',{...empty,reply:'Dobrze.',intent:'accept',proposalId,entryDestination:'journal'});
    assert.equal(run('oktiTaskBoard.list().length'),1);
    assert.equal(run('ideas.length'),legacy.length+1);
    assert.equal(run('ideas[0].taskPaper.iconKey'),'phone');
    assert.equal(run('ideas[0].type'),'idea');
    const card=read('oktiTaskBoard.list()[0]');
    w.key=card.id;
    assert.equal(JSON.parse(card.id),run('ideas[0].id'));
    assert.equal(w.document.getElementById('taskBoardDialog').open,true);
    assert.equal(run('ideas[0].taskPaper.proposalId'),proposalId);
    w.replay={...idea(title).idea,entryDestination:'tasks',approvedProposalId:proposalId};
    run('oktiTaskBoard.close();saveNewEntry(replay);oktiTaskBoard.close()');
    assert.equal(run('ideas.length'),legacy.length+1);
    // Equal titles with different intent stay different after serialization and restore.
    await turn('Zapisz notatkę o tytule '+title,{...idea(title),entryDestination:'journal'});
    assert.equal(run('ideas[0].taskPaper'),undefined);
    assert.equal(run('oktiTaskBoard.list().length'),1);
    run("journal.kind='note'");
    assert.ok(read('journalFiltered().map(x=>x.id)').includes(run('ideas[0].id')));
    assert.ok(!read('journalFiltered().map(x=>x.id)').includes(JSON.parse(card.id)));
    await turn('Dodaj zadanie',{...empty,entryDestination:'tasks'});
    await turn('Jednak notatka',{...empty,entryDestination:'journal'});
    await turn('Telefon po pracy',idea('Telefon po pracy'));
    assert.equal(run('ideas[0].taskPaper'),undefined);
    await turn('Zaproponuj zadanie',{...idea('Odrzucone'),intent:'propose',entryDestination:'tasks'});
    const rejected=run('voiceDialogues.main.dialogueState.pendingProposal.id');
    await turn('Nie',{...empty,intent:'reject',proposalId:rejected});
    assert.equal(run("ideas.some(x=>x.text==='Odrzucone')"),false);
    run("clearVoiceDialogue('main')");
    const snapshot=JSON.stringify(read('({ideas,tasks})'));
    await turn('Pokaż wpisy',command({type:'list_entries',scope:'entries'}));
    assert.equal(JSON.stringify(read('({ideas,tasks})')),snapshot);
    run("oktiTaskBoard.savePaper(key,'position',{x:.7,row:1.5,z:2});oktiTaskBoard.savePaper(key,'clock',{minutes:90,deadline:null,left:71234})");
    const persisted=w.localStorage.getItem(envelope);
    assert.throws(()=>run("oktiTaskBoard.savePaper(key,'position',{x:5,row:0,z:1})"));
    assert.throws(()=>run("oktiTaskBoard.savePaper(key,'clock',{minutes:1,deadline:1700000000000,left:5})"));
    assert.equal(w.localStorage.getItem(envelope),persisted);
    const reloaded=boot({[envelope]:persisted});
    try {
      assert.deepEqual(reloaded.read('tasks'),[event]);
      assert.deepEqual(reloaded.read('ideas.slice(-5)'),legacy);
      assert.equal(reloaded.read('oktiTaskBoard.list()')[0].clock.left,71234);
      // An old numeric ID (including zero) can be explicitly pinned from full details.
      reloaded.run("loadVoiceMemo=async()=>null;openIdeaActions(ideas.find(i=>i.id===0));$('pinAsTask').click()");
      const adopted=reloaded.read("ideas.find(i=>i.id===0)");
      assert.equal(adopted.createdAt,undefined);
      assert.equal(adopted.history.length,legacy[0].history.length+1);
      const {taskPaper,history,...rest}=adopted;
      assert.deepEqual({...rest,history:history.slice(0,-1)},legacy[0]);
      const oldKey=reloaded.read('oktiTaskBoard.list()').find(t=>JSON.parse(t.id)===0).id;
      reloaded.w.oldKey=oldKey;
      reloaded.run('oktiTaskBoard.complete(oldKey,false);oktiTaskBoard.complete(oldKey,false)');
      assert.equal(reloaded.run('ideas.find(x=>x.id===0).history.length'),3);
    } finally {reloaded.dom.window.close();}
    const manual=boot({});
    try {
      manual.run("oktiTaskBoard.add('Zadzwonić do taty','Omówić wyjazd')");
      assert.equal(manual.run('ideas[0].taskPaper.iconKey'),'phone');
      manual.run("entryLocalUpdate(ideas[0],entry=>{entry.title='Budżet na wyjazd'},'Zmiana tytułu')");
      assert.equal(manual.run('ideas[0].taskPaper.iconKey'),'phone');
    } finally {manual.dom.window.close();}
    const prototype=boot({'moj-planer-ideas':JSON.stringify([{id:'p',text:'Była na tablicy',entryType:'task',taskPaper:{surface:3,clock:{minutes:8,deadline:null,left:60001},extra:'keep'}}])});
    try {
      const old=prototype.read('oktiTaskBoard.list()')[0];
      assert.equal(old.clock.left,60001);
      assert.equal(prototype.run('ideas[0].taskPaper.version'),undefined);
      prototype.w.boardKey=old.id;
      prototype.run("oktiTaskBoard.savePaper(boardKey,'position',{x:.1,row:2,z:3})");
      assert.equal(prototype.run('ideas[0].taskPaper.version'),1);
      assert.equal(prototype.run('ideas[0].taskPaper.extra'),'keep');
    } finally {prototype.dom.window.close();}
    const before=read('ideas');
    run("PlannerData.storage.setItem=()=>{throw Error('brak miejsca')}");
    assert.throws(()=>run("oktiTaskBoard.savePaper(key,'position',{x:.1,row:0,z:9})"));
    assert.throws(()=>run("oktiTaskBoard.complete(key,true)"));
    assert.throws(()=>run("oktiTaskBoard.add('Nowe','')"));
    assert.deepEqual(read('ideas'),before);
    assert.equal(w.localStorage.getItem(envelope),persisted);
    assert.deepEqual(read('tasks'),[event]);
    console.log('Task paper: multi-turn audio, destination correction, proposal rejection, search, typed/numeric IDs, attachments, legacy data, retry, reload and rollback passed (ASR and model mocked).');
  } finally {dom.window.close();globalThis.fetch=original;}
})().catch(error=>{console.error(error);process.exitCode=1;});
