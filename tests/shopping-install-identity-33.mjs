import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {shoppingFixture} from './shopping-card-service-fixture.mjs';

const origin='https://okti-wspolne-zakupy.oakgait2.chatgpt.site';
const owner=crypto.randomUUID(),id=crypto.randomUUID(),other=crypto.randomUUID(),invite=crypto.randomUUID(),p=crypto.randomUUID(),i=crypto.randomUUID();
const fixture=await shoppingFixture();
const engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
async function post(action, data, {cookie,source=origin,ownerKey}={}){
 const headers={'Content-Type':'application/json',Origin:source};
 if(cookie)headers.Cookie=cookie;
 if(ownerKey)headers.Authorization='Bearer '+ownerKey;
 return fixture.fetch(new Request(origin+'/shopping/'+action,{method:'POST',headers,body:JSON.stringify({id,...data})}));
}
async function ownerView(){
 const r=await post('owner-read',{}, {ownerKey:owner});assert.equal(r.status,200);return r.json();
}
const errors=[];const serverCookies=[];
async function device(installed,cookies=[]){
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce',
  userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile Safari/604.1'});
 if(cookies.length)await ctx.addCookies(cookies);
 await ctx.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.fulfill({json:{}});
  const response=await fixture.fetch(new Request(url,{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}));
  if(response.headers.has('set-cookie'))serverCookies.push(response.headers.get('set-cookie'));
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(installed=>{Object.defineProperty(navigator,'standalone',{value:installed,configurable:true});},installed);
 return {ctx,page};
}
const link=origin+'/#'+new URLSearchParams({lista:id,zaproszenie:invite});
try{
 for(const [list,code] of [[id,invite],[other,crypto.randomUUID()]]){
  assert.equal((await post('create',{id:list,invite:code,seats:3,title:'Test instalacji',items:[{id:i,text:'Chleb',done:false}]},{ownerKey:owner})).status,200);
 }
 const safari=await device(false);
 const cookieName='__Host-okti-install-'+id;
 const prepareResponse=safari.page.waitForResponse(r=>r.url().endsWith('/prepare-install')&&r.status()===200);
 await safari.page.goto(link);
 await safari.page.locator('#joinNick').fill('Zosia');
 await safari.page.locator('#joinForm [type=submit]').tap();
 const prepare=await prepareResponse;
 assert.match(serverCookies.find(c=>c.startsWith(cookieName+'='))??'',/Max-Age=1800; Path=\/; Secure; HttpOnly; SameSite=Strict/);
 await safari.page.waitForFunction(()=>document.querySelector('#guestGate').hidden && revision>=0);
 const actor=await safari.page.evaluate(id=>JSON.parse(localStorage.getItem('okti:uczestnik:'+id)).actor,id);
 const cookies=(await safari.ctx.cookies(origin)).filter(c=>c.name===cookieName);
 assert.equal(cookies.length,1);assert.equal(cookies[0].httpOnly,true);assert.equal(cookies[0].value,actor);
 assert.equal(await safari.page.evaluate(n=>document.cookie.includes(n),cookieName),false);
 const cookie=cookieName+'='+actor;
 const forbidden=await post('prepare-install',{actor:p});
 assert.equal(forbidden.status,403);
 assert.equal((await post('restore-install',{actor})).status,200);
 assert.equal((await (await post('restore-install',{actor})).json()).restored,false,'body cannot substitute for authorization cookie');
 assert.equal((await post('restore-install',{}, {cookie,source:'https://2ntb8nys8z-max.github.io'})).status,403);
 assert.equal((await (await post('restore-install',{id:other}, {cookie})).json()).restored,false,'cookie is bound to the correct list');
 assert.equal((await post('mark',{actor,keys:[i],done:true,revision:(await ownerView()).revision})).status,200);
 assert.deepEqual((await ownerView()).members.map(x=>x.nick),['Zosia']);
 // Model Apple's copy-on-install: a separate app storage jar with only the browser cookies.
 const installed=await device(true,cookies);
 const restore=installed.page.waitForResponse(r=>r.url().endsWith('/restore-install')&&r.status()===200);
 await installed.page.goto(link);
 assert.equal((await ((await restore).json())).restored,true);
 await installed.page.waitForFunction(()=>document.querySelector('#guestGate').hidden && revision>=0);
 const current=await installed.page.evaluate(id=>JSON.parse(localStorage.getItem('okti:uczestnik:'+id)),id);
 assert.deepEqual(current,{actor,nick:'Zosia'});
 assert.equal((await installed.ctx.cookies(origin)).some(c=>c.name===cookieName),false,'the destination consumes its copy');
 assert.equal((await (await post('read',{actor:current.actor})).json()).rows[0].canRestore,true);
 assert.equal((await post('mark',{actor:current.actor,keys:[i],done:false,revision:(await ownerView()).revision})).status,200);
 assert.deepEqual((await ownerView()).members.map(x=>x.nick),['Zosia']);
 await installed.page.reload();
 await installed.page.waitForFunction(()=>document.querySelector('#guestGate').hidden && revision>=0);
 assert.equal((await installed.page.evaluate(id=>JSON.parse(localStorage.getItem('okti:uczestnik:'+id)).actor,id)),actor);
 const empty=await device(true);
 await empty.page.goto(link);
 await empty.page.locator('#installRestoreHint').waitFor({state:'visible'});
 assert.equal((await ownerView()).members.length,1,'no empty app creates a second identity');
 const old=await device(true,cookies);
 const alt=crypto.randomUUID();
 assert.equal((await post('join',{actor:alt,invite,nick:'Drugi gość'})).status,200);
 await old.page.addInitScript(({id,alt})=>localStorage.setItem('okti:uczestnik:'+id,JSON.stringify({actor:alt,nick:'Drugi gość'})),{id,alt});
 let existingRestore=false;
 old.page.on('request',r=>{if(r.url().endsWith('/restore-install'))existingRestore=true});
 await old.page.goto(link);
 await old.page.waitForFunction(()=>document.querySelector('#guestGate').hidden && revision>=0);
 assert.equal(existingRestore,false,'never replace an already signed-in app participant');
 assert.equal((await old.page.evaluate(id=>JSON.parse(localStorage.getItem('okti:uczestnik:'+id)).actor,id)),alt);
 const view=await ownerView();
 assert.equal((await post('revoke',{member:view.members[0].id},{ownerKey:owner})).status,200);
 assert.equal((await (await post('restore-install',{}, {cookie})).json()).restored,false,'revoked member cannot restore access');
 assert.deepEqual(errors,[]);
 console.log('Home Screen handoff: Safari preparation, isolated storage restore, same nick and own marks, no extra member, existing member untouched, list separation, access revocation and wrong-origin checks passed.');
}finally{
 await browser.close();await fixture.close();
}
