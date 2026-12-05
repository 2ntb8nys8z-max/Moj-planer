import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {shoppingFixture} from './shopping-card-service-fixture.mjs';
const service=await shoppingFixture(),engine=process.env.PLANNER_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
const origin='https://okti-wspolne-zakupy.oakgait2.chatgpt.site',owner=crypto.randomUUID(),id=crypto.randomUUID(),invite=crypto.randomUUID(),actor=crypto.randomUUID();
const longName='Aleksandra Katarzyna Bardzo Długie Nazwisko Kowalska';
const other='Zofia Magdalena Również Bardzo Długie Nazwisko';
async function api(action,body={},key=owner){
 const response=await service.fetch(new Request(origin+'/shopping/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify({id,...body})}));
 const result=await response.json();assert.equal(response.status,200,JSON.stringify(result));return result;
}
try{
 await api('create',{invite,seats:3,title:'Lista wspólna świąteczna',items:[{id:crypto.randomUUID(),text:'Herbata',done:false}]});
 await api('join',{invite,actor,nick:longName},null);
 await api('join',{invite,actor:crypto.randomUUID(),nick:other},null);
 const member=(await api('owner-read')).members[1].id;
 await api('revoke',{member});
 const data=await api('read',{actor},null);
 assert.deepEqual(data.people,[{nick:longName,revoked:false},{nick:other,revoked:true}]);
 assert.ok(data.people.every(person=>Object.keys(person).sort().join(',')==='nick,revoked'),'guest roster exposes no actor, invitation or access keys');
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.fulfill({json:{}});
  const response=await service.fetch(new Request(url,{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}));
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 });
 await page.addInitScript(({id,actor,nick})=>{localStorage.setItem('okti:uczestnik:'+id,JSON.stringify({actor,nick}));localStorage.setItem('okti.shopping.animationSounds','off');},{id,actor,nick:longName});
 await page.goto(origin+'/#'+new URLSearchParams({lista:id,zaproszenie:invite}));
 await page.locator('.guest-toss').waitFor({state:'attached'});
 assert.equal(await page.locator('.people-note').isVisible(),false,
  'only the copy of the note on the flying sheet is visible until landing');
 await page.waitForFunction(()=>revision>0&&!arriving&&!document.documentElement.classList.contains('arrival-wait'));
 const artwork=await page.evaluate(async()=>{
  const sheet=document.querySelector('main'),note=sheet.querySelector('.people-note');
  const bounds=sheet.getBoundingClientRect(),r=note.getBoundingClientRect(),art=await guestPaperArt;
  const snapshot=guestPaperSnapshot(sheet,art),canvas=snapshot.texture;
  const scale=canvas.width/snapshot.width;
  const pixels=canvas.getContext('2d').getImageData(
   Math.ceil((snapshot.pad+r.left-bounds.left)*scale),Math.ceil((snapshot.pad+r.top-bounds.top)*scale),
   Math.floor(r.width*scale)-2,Math.floor(r.height*scale)-2
  ).data;
  let greenPaper=0,greenInk=0;
  for(let i=0;i<pixels.length;i+=4){
   const [red,green,blue]=pixels.subarray(i,i+3);
   if(green>red+3&&green>blue+8&&red>150)greenPaper++;
   if(green>red+10&&green>blue+3&&red<120)greenInk++;
  }
  const names=note.querySelector('.note-names'),members=[...names.children];
  names.replaceChildren();
  const closedNamesStayHidden=canvas.toDataURL()===guestPaperSnapshot(sheet,art).texture.toDataURL();
  names.append(...members);
  return {greenPaper,greenInk,closedNamesStayHidden};
 });
 assert.ok(artwork.greenPaper>1000&&artwork.greenInk>30,
  'the moving paper texture contains the green note and its ink together');
 assert.ok(artwork.closedNamesStayHidden,'the folded roster does not leak its hidden names into the moving texture');
 assert.equal(await page.locator('#incomingPlane,.flyby').count(),0,'no airplane on guest entry');
 const install=page.getByRole('button',{name:/Dodaj listę do ekranu/});
 const plus=page.getByRole('button',{name:'Dodaj produkt'});
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  const l=await install.boundingBox(),r=await plus.boundingBox();
  assert.ok(l.x+l.width<=r.x&&l.y<r.y+r.height&&l.y+l.height>r.y,'install and add sit side-by-side');
 }
 await install.tap();
 assert.equal(await page.getByRole('dialog',{name:'Dodaj listę do ekranu telefonu'}).isVisible(),true);
 assert.equal(await page.getByText('Do ekranu początkowego',{exact:true}).isVisible(),true);
 await page.getByRole('button',{name:'Gotowe'}).tap();
 assert.equal(await page.locator('#shoppingInstallGuide').isVisible(),false);
 const videoAsset='/shopping-install-guide-iphone-v2.mp4';
 const getMedia=async (range,method='GET')=>service.fetch(new Request(origin+videoAsset,{method,headers:range?{Range:range}:{}}));
 const first=await getMedia('bytes=0-31');
 assert.equal(first.status,206);
 assert.match(first.headers.get('content-range'),/^bytes 0-31\/\d+$/);
 assert.equal(first.headers.get('content-type'),'video/mp4');
 assert.equal(Buffer.from(await first.arrayBuffer()).subarray(4,8).toString(),'ftyp');
 assert.equal((await getMedia('bytes=-16')).headers.get('content-length'),'16');
 assert.equal((await getMedia('bytes=999999999-')).status,416);
 assert.equal((await getMedia(null,'HEAD')).headers.get('accept-ranges'),'bytes');
 const film=page.locator('#installMovie');
 assert.equal(await film.getAttribute('src'),null,'no video downloaded before the install button');
 await page.evaluate(()=>Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Mozilla/5.0 (iPhone) Safari/605.1.15'}));
 await install.tap();
 await page.locator('#shoppingInstallMovieDialog').waitFor({state:'visible'});
 assert.match(await film.getAttribute('src'),/mp4$/);
 assert.equal(await film.evaluate(el=>el.playsInline&&el.muted),true);
 await page.waitForFunction(()=>document.querySelector('#installMovie').videoWidth>0);
 const movieCard=await page.locator('#movieCard').boundingBox();
 const frame=await page.locator('#movieCard').evaluate(el=>({bg:getComputedStyle(el).backgroundColor,border:getComputedStyle(el).borderWidth,shadow:getComputedStyle(el).boxShadow}));
 assert.deepEqual(frame,{bg:'rgba(0, 0, 0, 0)',border:'0px',shadow:'none'},'film and controls do not sit inside a solid frame');
 assert.ok(movieCard.y>=0&&movieCard.y+movieCard.height<844&&movieCard.height>520,'video card is large and fits the phone viewport');
 await page.getByRole('button',{name:'Instrukcja tekstowa'}).tap();
 await page.locator('#shoppingInstallGuide').waitFor({state:'visible'});
 await page.getByRole('button',{name:'Gotowe'}).tap();
 await install.tap();
 await page.getByRole('button',{name:'Zamknij instrukcję'}).tap();
 await page.locator('#shoppingInstallMovieDialog').waitFor({state:'hidden'});
 assert.equal(await film.evaluate(el=>el.paused),true);
 await page.evaluate(()=>delete navigator.userAgent);

 await page.setViewportSize({width:390,height:844});
 const title=page.getByRole('heading',{name:'Lista wspólna świąteczna',exact:true});
 const people=page.locator('#noteMount');
 assert.equal(await page.getByText('Lista wspólna',{exact:true}).count(),0);
 assert.ok(Math.abs((await title.boundingBox()).y-(await people.boundingBox()).y)<=6,
  'the roster starts beside the title even when it wraps');
 const note=page.locator('.people-note'),names=note.locator('.note-names li');
 await page.locator('#people').tap();await page.waitForFunction(()=>!document.querySelector('.people-note').classList.contains('unrolling'));
 assert.deepEqual(await names.allTextContents(),[longName,other]);
 assert.equal(await names.nth(1).getAttribute('class'),'is-blocked');
 assert.equal(await note.locator('.note-settings').isVisible(),false,'guest cannot manage other participants');
 const shape=()=>page.locator('main').evaluate(el=>({width:el.offsetWidth,height:el.offsetHeight,footer:el.querySelector('footer').offsetTop}));
 const before=await shape();assert.ok(before.height>744,'a short list already occupies a large sheet');
 const noteHeight=await note.evaluate(el=>el.offsetHeight);
 for(let i=0;i<35;i++)await api('edit',{change:{type:'add',id:crypto.randomUUID(),text:'Kolejny produkt numer '+i}});
 await page.evaluate(()=>refresh());
 assert.equal(await page.locator('#pending .item').count(),36);
 assert.deepEqual(await shape(),before,'products scroll inside a sheet whose dimensions and footer do not grow');
 await api('restore-access',{member});await page.evaluate(()=>refresh());
 assert.equal(await note.evaluate(el=>el.offsetHeight),noteHeight,'restoring an attendee preserves note height');
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  const metrics=await names.evaluateAll(rows=>rows.map(el=>{const inner=el.querySelector('.guest-self-nick span')||el,s=getComputedStyle(el),t=getComputedStyle(inner);return {whiteSpace:t.whiteSpace,overflow:t.overflowX,ellipsis:t.textOverflow,clipped:inner.scrollWidth>inner.clientWidth,full:el.title===el.textContent,height:el.offsetHeight,line:parseFloat(s.lineHeight)+parseFloat(s.paddingTop)+parseFloat(s.paddingBottom)+parseFloat(s.borderBottomWidth)};}));
  assert.ok(metrics.every(m=>m.whiteSpace==='nowrap'&&m.overflow==='hidden'&&m.ellipsis==='ellipsis'&&m.clipped&&m.full),JSON.stringify(metrics));
  assert.ok(metrics.every(m=>Math.abs(m.height-m.line)<=1),'each name occupies exactly one text line, plus padding and border');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 await page.setViewportSize({width:390,height:844});
 await page.screenshot({path:'/tmp/okti-guest-445.png'});
 await page.locator('#openAddProduct').tap();await page.getByLabel('Nazwa produktu',{exact:true}).fill('Dopisane przez gościa');await page.locator('#openAddProduct').tap();
 await page.locator('#pending .item').filter({hasText:'Dopisane przez gościa'}).waitFor({state:'attached'});
 assert.deepEqual(await shape(),before,'guest additions keep the paper format');
 const add=page.getByRole('button',{name:'Dodaj produkt'});
 assert.equal(await add.evaluate(button=>getComputedStyle(button).outlineStyle),'none',
  'adding a product does not draw a frame around the button');
 // Start keyboard navigation from a keyboard-focusable control, even on
 // WebKit where touch and mouse focus can leave a button outside the tab order.
 await page.locator('#people').focus();
 await page.keyboard.press('Tab');
 await add.focus();
 assert.equal(await add.evaluate(button=>button===document.activeElement),true);
 assert.equal(await add.locator('span').evaluate(label=>getComputedStyle(label).textDecorationLine),'underline',
  'keyboard focus is still visible');

 // The guest can only edit their own nick, with the same automatic folding as the owner.
 await page.waitForFunction(()=>document.querySelector('.people-note').dataset.open==='false');
 await page.locator('#people').tap();
 await page.locator('.guest-self-nick').waitFor({state:'visible'});
 assert.equal(await page.locator('.guest-self-nick').count(),1);
 assert.ok(await page.locator('.guest-note-owner').isVisible());
 await page.waitForFunction(()=>document.querySelector('.people-note').dataset.open==='false',{},{timeout:4200});
 await page.locator('#people').tap();
 const pencil=page.getByRole('button',{name:'Zmień mój nick: '+longName});
 const nickInput=page.getByRole('textbox',{name:'Zmień nick'});
 const saveNick=page.getByRole('button',{name:'Zapisz',exact:true});
 await pencil.tap();
 assert.equal(await nickInput.evaluate(el=>el.value),longName);
 await page.waitForFunction(()=>!document.querySelector('.people-note').classList.contains('unrolling'));
 assert.equal(await note.locator('input').count(),0,'the roster keeps its usual handwritten names during editing');
 assert.equal(await pencil.textContent(),longName);
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});
  const field=await nickInput.boundingBox(),noteBox=await note.boundingBox(),save=await saveNick.boundingBox();
  assert.ok(field.width>width*.7&&field.height>=44,'the editor uses a wide touch-friendly input');
  assert.ok(field.y>=noteBox.y+noteBox.height&&save.y>=field.y+field.height&&save.height>=44,
   'the editor clears the open note and puts the save action underneath');
 }
 await page.setViewportSize({width:390,height:844});
 await nickInput.fill('Anulowana zmiana');
 await page.getByRole('button',{name:'Anuluj',exact:true}).tap();
 assert.equal(await nickInput.isHidden(),true);
 assert.equal(await note.getAttribute('data-open'),'false');
 assert.equal((await api('read',{actor},null)).selfNick,longName);
 await page.locator('#people').tap();
 await pencil.tap();
 // Let the idle delay pass; an active editor must remain open.
 await new Promise(resolve=>setTimeout(resolve,2700));
 assert.ok(await nickInput.isVisible());
 assert.equal(await note.getAttribute('data-open'),'true');
 await nickInput.fill(' ');
 await saveNick.tap();
 await page.getByText('Wpisz nick.',{exact:true}).waitFor();
 await nickInput.fill(other);
 await saveNick.tap();
 await page.getByText('Ten nick jest już zajęty.',{exact:false}).waitFor();
 assert.ok(await nickInput.isVisible());
 await nickInput.fill('Ala');
 await saveNick.tap();
 await nickInput.waitFor({state:'hidden'});
 assert.equal(await note.getAttribute('data-open'),'false');
 assert.equal(await page.locator('.note-first').textContent(),'Ala (Ty)');
 await page.locator('#people').tap();
 await page.getByRole('button',{name:'Zmień mój nick: Ala'}).waitFor();
 const later=await api('read',{actor},null);
 assert.equal(later.selfNick,'Ala');
 assert.equal(later.people[0].nick,'Ala');
 assert.equal(later.rows.find(row=>row.text==='Dopisane przez gościa').authorName,'Ala');
 const boughtKey=later.rows.find(row=>row.text==='Herbata').key;
 const bought=await api('mark',{actor,keys:[boughtKey],done:true,revision:later.revision},null);
 assert.ok(bought.rows.find(row=>row.key===boughtKey).canRestore);
 const renamed=await api('rename-self',{actor,nick:'Aleksandra'},null);
 const purchase=renamed.rows.find(row=>row.key===boughtKey);
 assert.deepEqual([purchase.done,purchase.by,purchase.canRestore],[true,'Aleksandra',true]);
 const ownerState=await api('owner-read');
 assert.equal(ownerState.rows.find(row=>row.id===boughtKey).by,'Aleksandra');
 const restored=await api('mark',{actor,keys:[boughtKey],done:false,revision:renamed.revision},null);
 assert.equal(restored.rows.find(row=>row.key===boughtKey).done,false);
 await api('revoke',{member:ownerState.members.find(person=>person.nick==='Aleksandra').id});
 const revoked=await service.fetch(new Request(origin+'/shopping/rename-self',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,actor,nick:'Bez dostępu'})}));
 assert.equal(revoked.status,403);
 const denied=await service.fetch(new Request(origin+'/shopping/rename-self',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,actor:crypto.randomUUID(),nick:'Obcy'})}));
 assert.equal(denied.status,403);
 assert.deepEqual(errors,[]);
 console.log('Guest sheet: large fixed format, internal scrolling, typed safe roster, struck/restore, narrow layout, automatic collapse, full-width nickname editor, cancel, duplicates, ownership and guest addition passed.');
}finally{await browser.close();await service.close();}
