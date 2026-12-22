const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');

const dom=new JSDOM(fs.readFileSync('shopping-owner.html','utf8'),{
 url:'https://paper.test/',runScripts:'outside-only',pretendToBeVisual:true
});
const w=dom.window,context=dom.getInternalVMContext(),get=id=>w.document.getElementById(id);
let reduced=false,nextTimer=0;
const timers=new Map(),motions=[];
w.matchMedia=()=>({matches:reduced});
w.setTimeout=(fn,delay)=>{timers.set(++nextTimer,{fn,delay});return nextTimer;};
w.clearTimeout=id=>timers.delete(id);
const content=get('bought'),heading=get('boughtLabel'),section=get('finished');
content.innerHTML='<button id="product">Kupiony produkt</button>';
Object.defineProperty(content,'scrollHeight',{value:176});
Object.defineProperty(content,'offsetHeight',{get:()=>section.open?176:0});
content.animate=frames=>{
 let resolve,reject;
 const motion={
  frames,finished:new Promise((a,b)=>{resolve=a;reject=b;}),
  cancel(){reject(new Error('cancelled'));},
  finish(){resolve();}
 };
 motions.push(motion);return motion;
};
const source=fs.readFileSync('shopping-owner.js','utf8');
vm.runInContext(source.slice(0,source.indexOf('const node=')),context);
const run=code=>vm.runInContext(code,context);
const flush=()=>new Promise(resolve=>setImmediate(resolve));

(async()=>{
 try{
  run("syncPurchaseMode({id:'one',items:[{done:false},{done:true}]})");
  assert.equal(section.open,true);
  assert.equal(motions.length,0,'initial rendering is immediate');
  get('product').focus();
  heading.click();
  assert.equal(section.open,true,'purchased rows remain rendered while fading out');
  assert.equal(heading.getAttribute('aria-expanded'),'false');
  assert.equal(content.inert,true);
  assert.equal(w.document.activeElement,heading,'focus leaves the closing content');
  const closing=motions.at(-1);
  heading.click();
  assert.equal(heading.getAttribute('aria-expanded'),'true');
  closing.finish();await flush();
  assert.equal(section.open,true,'a superseded close cannot hide the reopened section');
  motions.at(-1).finish();await flush();
  assert.equal(content.inert,false);
  assert.equal(content.style.overflow,'');
  section.dispatchEvent(new w.Event('toggle'));
  assert.equal([...timers.values()].some(t=>t.delay===5000),false,'no idle collapse timer');
  for(const t of [...timers.values()])t.fn();
  await flush();
  assert.equal(section.open,true);
  assert.equal(heading.getAttribute('aria-expanded'),'true');
  assert.equal(content.inert,false);
  heading.click();
  assert.equal(motions.at(-1).frames[1].height,'0px');
  motions.at(-1).finish();await flush();
  assert.equal(section.open,false);
  heading.click();
  assert.equal(motions.at(-1).frames[0].height,'0px');
  motions.at(-1).finish();await flush();
  run("syncPurchaseMode({id:'one',items:[{done:true}]})");
  motions.at(-1).finish();await flush();
  heading.click();
  assert.equal(heading.getAttribute('aria-expanded'),'true','a completed list stays open');
  reduced=true;
  run("syncPurchaseMode({id:'two',items:[{done:false},{done:true}]})");
  const count=motions.length;
  heading.click();assert.equal(section.open,false);
  heading.click();assert.equal(section.open,true);
  assert.equal(motions.length,count,'reduced motion uses immediate transitions');
  console.log('Purchased section: reversible collapse, focus, stale animation cleanup, stays open until tapped, completed lists and reduced motion passed (DOM animation fixtures).');
 }finally{w.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
