import fs from 'node:fs';
import {buildSync} from 'esbuild';
import {createHash} from 'node:crypto';

const CHECK=process.argv.includes('--check');
const APP_VERSION='2027.01.02.33.594-integration';
const PREVIEW_VERSION='2027.01.02.33.594-test';
const PREVIEW_LABEL=PREVIEW_VERSION.split('.').slice(3).join('.').replace('-test','');
const WORKER_VERSION='2027.01.02.33.77-test';
const WORKER_LABEL='Worker 33.77-test';

function replaceOnce(text,from,to,label){
  const first=text.indexOf(from);
  if(first<0||text.indexOf(from,first+from.length)>=0)throw Error(`Expected exactly one ${label}`);
  return text.slice(0,first)+to+text.slice(first+from.length);
}
function output(path,content,normalize=true){
  if(normalize)content=content.replace(/\n+$/,'\n');
  if(CHECK){
    if(!fs.existsSync(path))throw Error(`Generated file is stale: ${path}. Run npm run build.`);
    const current=fs.readFileSync(path,Buffer.isBuffer(content)?undefined:'utf8');
    if(Buffer.isBuffer(content)?!current.equals(content):current!==content)throw Error(`Generated file is stale: ${path}. Run npm run build.`);
    return;
  }
  fs.mkdirSync(path.slice(0,path.lastIndexOf('/'))||'.',{recursive:true});
  fs.writeFileSync(path,content);
}

function inlineAttribution(html,view){
  const start='// BEGIN '+view+' ATTRIBUTION SCRIPT',end='// END '+view+' ATTRIBUTION SCRIPT';
  const from=html.indexOf(start),to=html.indexOf(end,from);
  if(from<0||to<from)throw Error('Missing attribution block in '+view);
  return html.slice(0,from)+start+'\n'+fs.readFileSync('shopping-attribution.js','utf8')+'\n'+html.slice(to);
}

let worker=fs.readFileSync('worker.js','utf8');
const pushLib=buildSync({stdin:{contents:"export {buildPushPayload} from '@block65/webcrypto-web-push'",resolveDir:process.cwd()},bundle:true,write:false,format:'iife',globalName:'ShoppingWebPush',target:'es2022'}).outputFiles[0].text;
const pushLicenses=['@block65/webcrypto-web-push/LICENSE.md','uint8array-extras/license'].map(file=>fs.readFileSync('node_modules/'+file,'utf8')).join('\n');
worker=worker.replace(/(\/\/ BEGIN SHOPPING PUSH LIB\n)[\s\S]*?(\/\/ END SHOPPING PUSH LIB)/,(_,a,b)=>a+'/*\n'+pushLicenses+'\n*/\nlet cachedShoppingPushLib;\nfunction shoppingPushLib(){\n  if(cachedShoppingPushLib)return cachedShoppingPushLib;\n'+pushLib+'  return cachedShoppingPushLib=ShoppingWebPush;\n}\n'+b);
for(const [name,file] of [['DIALOGUE CORE','dialogue-core.js'],['PROMPTS','prompts.js'],['SHOPPING PUSH SERVER','shopping-push-server.js'],['BRIEF NARRATIVE','brief-narrative.js'],['ROUTINE ENGINE','routine-engine.js']]){
  const start=worker.indexOf('// BEGIN '+name),end=worker.indexOf('// END '+name,start);
  if(start<0||end<0)throw Error('Missing generated block '+name);
  worker=worker.slice(0,start)+'// BEGIN '+name+'\n'+fs.readFileSync(file,'utf8')+'\n'+worker.slice(end);
}
worker=worker.replace(/^\/\/ MÓJ PLANER — WORKER .*$/m,'// MÓJ PLANER — WORKER 33.77-TEST — CONVERSATION 33');
worker=worker.replace(/apiVersion:"[^"]*"/,`apiVersion:"${WORKER_VERSION}"`);
worker=worker.replace(/const BUILD_ID="[^"]*";/,'const BUILD_ID="development";');
const workerBuildId=createHash('sha256').update(worker).digest('hex').slice(0,16);
worker=worker.replace('const BUILD_ID="development";',`const BUILD_ID="${workerBuildId}";`);

function inlineShoppingInk(html,guest=false){
  const block=/(\/\/ BEGIN SHOPPING INK\n)[\s\S]*?(\/\/ END SHOPPING INK)/;
  if(!block.test(html))throw Error('Missing shopping ink block');
  let ink=fs.readFileSync('shopping-ink.js','utf8');
  if(guest){const a=ink.indexOf('// Put product options');if(a<0)throw Error('Missing legacy shopping menu');ink=ink.slice(0,a);}
  return html.replace(block,(_,start,end)=>start+ink+end);
}
let canonical=inlineShoppingInk(inlineAttribution(fs.readFileSync('index.html','utf8'),'OWNER')).replace(/(\/\/ BEGIN SHOPPING ACCESS PANEL\n)[\s\S]*?(\/\/ END SHOPPING ACCESS PANEL)/,(_,a,b)=>a+fs.readFileSync('shopping-access.js','utf8')+b);
canonical=canonical.replace(/(\/\/ BEGIN OWNER SHOPPING CARDS\n)[\s\S]*?(\/\/ END OWNER SHOPPING CARDS)/,(_,a,b)=>a+fs.readFileSync('shopping-cards.js','utf8')+b);
// Reuse the exact opening mesh and renderers used by the installed planner.
const slicePaper=(from,to)=>{const a=canonical.indexOf(from),b=canonical.indexOf(to,a);if(a<0||b<=a)throw Error('Missing paper renderer '+from);return canonical.slice(a,b)};
const toss=slicePaper('const shoppingPaperEase=','function shoppingPaperAnchor')+
  slicePaper('const shoppingTossDuration=','const shoppingPlaneDuration=')+
  slicePaper('function shoppingPaperMesh(','function startShoppingPaper(')+
  fs.readFileSync('shopping-guest-toss.js','utf8');
const ownerPaper=fs.readFileSync('shopping-owner.html','utf8');
const noteStart=ownerPaper.indexOf('<div class="note-mount"'),noteEnd=ownerPaper.indexOf('</header>',noteStart);
const noteMarkup=ownerPaper.slice(noteStart,noteEnd).replace(' hidden><aside','><aside');
const trashMarkup=ownerPaper.slice(ownerPaper.indexOf('<template id="trashArtwork"'),ownerPaper.indexOf('</template>',ownerPaper.indexOf('<template id="trashArtwork"'))+11);
const noteDefs=ownerPaper.slice(ownerPaper.indexOf('<svg width="0"'),ownerPaper.indexOf('<div id="deck"'));
let guestSource=fs.readFileSync('wspolne-zakupy.html','utf8');
for(const [label,body] of [['DEFS',noteDefs],['MARKUP',noteMarkup]]){
  const pattern=new RegExp('(<!-- BEGIN GUEST PEOPLE '+label+' -->)[\\s\\S]*?(<!-- END GUEST PEOPLE '+label+' -->)');
  guestSource=guestSource.replace(pattern,(_,a,b)=>a+body+b);
}
guestSource=guestSource.replace(/(\/\* BEGIN GUEST PEOPLE CSS \*\/)[\s\S]*?(\/\* END GUEST PEOPLE CSS \*\/)/,(_,a,b)=>a+'\n'+fs.readFileSync('shopping-people.css','utf8')+b);
guestSource=guestSource.replace(/(\/\/ BEGIN GUEST PEOPLE SCRIPT\n)[\s\S]*?(\/\/ END GUEST PEOPLE SCRIPT)/,(_,a,b)=>a+fs.readFileSync('shopping-people-note.js','utf8')+'\n'+fs.readFileSync('shopping-people-view.js','utf8')+'\n'+b);
guestSource=guestSource.replace(/(<!-- BEGIN GUEST TRASH MARKUP -->)[\s\S]*?(<!-- END GUEST TRASH MARKUP -->)/,(_,a,b)=>a+trashMarkup+b);
guestSource=guestSource.replace(/(\/\* BEGIN GUEST REMOVAL CSS \*\/)[\s\S]*?(\/\* END GUEST REMOVAL CSS \*\/)/,(_,a,b)=>a+'\n'+fs.readFileSync('shopping-product-removal.css','utf8')+b);
guestSource=guestSource.replace(/(\/\/ BEGIN GUEST REMOVAL SCRIPT\n)[\s\S]*?(\/\/ END GUEST REMOVAL SCRIPT)/,(_,a,b)=>a+fs.readFileSync('shopping-product-removal.js','utf8')+'\n'+b);
const pendingHeading=ownerPaper.slice(ownerPaper.indexOf('<h2 class="section-heading pending-heading"'),ownerPaper.indexOf('</h2>',ownerPaper.indexOf('<h2 class="section-heading pending-heading"'))+5);
const boughtHeading=ownerPaper.slice(ownerPaper.indexOf('<summary class="section-heading bought-heading"'),ownerPaper.indexOf('</summary>',ownerPaper.indexOf('<summary class="section-heading bought-heading"'))+10);
for(const [label,body] of [['PENDING',pendingHeading],['BOUGHT',boughtHeading]]){
 const pattern=new RegExp('(<!-- BEGIN GUEST '+label+' HEADING -->)[\\s\\S]*?(<!-- END GUEST '+label+' HEADING -->)');
 guestSource=guestSource.replace(pattern,(_,a,b)=>a+body+b);
}
guestSource=guestSource.replace(/(\/\* BEGIN GUEST SECTIONS CSS \*\/)[\s\S]*?(\/\* END GUEST SECTIONS CSS \*\/)/,(_,a,b)=>a+'\n'+fs.readFileSync('shopping-sections.css','utf8')+b);
guestSource=guestSource.replace(/(\/\/ BEGIN GUEST SECTIONS SCRIPT\n)[\s\S]*?(\/\/ END GUEST SECTIONS SCRIPT)/,(_,a,b)=>a+fs.readFileSync('shopping-sections.js','utf8')+'\n'+b);
guestSource=guestSource.replace(/(\/\* BEGIN GUEST FINALE CSS \*\/)[\s\S]*?(\/\* END GUEST FINALE CSS \*\/)/,(_,a,b)=>a+'\n'+fs.readFileSync('shopping-finale.css','utf8')+b);
guestSource=guestSource.replace(/(\/\/ BEGIN GUEST FINALE SCRIPT\n)[\s\S]*?(\/\/ END GUEST FINALE SCRIPT)/,(_,a,b)=>a+fs.readFileSync('shopping-finale.js','utf8')+b);
const guest=inlineShoppingInk(inlineAttribution(guestSource,'GUEST'),true).replace(/(\/\/ BEGIN GUEST TOSS\n)[\s\S]*?(\/\/ END GUEST TOSS)/,(_,a,b)=>a+toss+b);
output('wspolne-zakupy.html',guest);
canonical=canonical.replace(/Aplikacja: \d{4}\.\d{2}\.\d{2}\.\d+(?:\.[^ ·<]+)?/,'Aplikacja: '+APP_VERSION);
canonical=canonical.replace(/appVersion:'\d{4}\.\d{2}\.\d{2}\.\d+(?:\.[^']+)?'/,`appVersion:'${APP_VERSION}'`);
canonical=canonical.replace(/EXPECTED_WORKER_VERSION='[^']*'/,`EXPECTED_WORKER_VERSION='${WORKER_VERSION}'`).replace(/EXPECTED_WORKER_BUILD_ID='[^']*'/,`EXPECTED_WORKER_BUILD_ID='${workerBuildId}'`);

const skyBuildId=createHash('sha256').update(fs.readFileSync('header-sky.webp')).digest('hex').slice(0,16);
canonical=canonical.replace(/header-sky\.webp(?:\?v=[a-z0-9]+)?/g,'header-sky.webp?v='+skyBuildId);
const sailboatBuildId=createHash('sha256').update(fs.readFileSync('header-sailboat.webp')).digest('hex').slice(0,16);
canonical=canonical.replace(/header-sailboat\.webp(?:\?v=[a-z0-9]+)?/g,'header-sailboat.webp?v='+sailboatBuildId);
const calendarArtDir='assets/calendar-art';
const calendarArtCatalog=JSON.parse(fs.readFileSync(calendarArtDir+'/catalog.json','utf8'));
for(const item of calendarArtCatalog.backgrounds){
  const file=calendarArtDir+'/'+item.file,content=fs.readFileSync(file),hash=createHash('sha256').update(content).digest('hex');
  if(hash!==item.sha256)throw Error('Calendar artwork and catalog differ: '+file);
  canonical=canonical.replace(new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:\\?v=[a-z0-9]+)?','g'),file+'?v='+hash.slice(0,16));
  output('preview33/'+file,content,false);
}
output('preview33/'+calendarArtDir+'/catalog.json',fs.readFileSync(calendarArtDir+'/catalog.json'),false);
// One immutable blue material; pressure moves compositor layers only.
const pressureTexture='octi-water-shell-332.png';
output('preview33/'+pressureTexture,fs.readFileSync(pressureTexture),false);
const pressureTextureHash=createHash('sha256').update(fs.readFileSync(pressureTexture)).digest('hex').slice(0,16);
let pressure=fs.readFileSync('octi-pressure.js','utf8');
pressure=pressure.replace(/octi-water-shell-332\.png(?:\?v=[a-z0-9]+)?/g,pressureTexture+'?v='+pressureTextureHash);
const depthFile='octi-water-depth-332.png',depth=fs.readFileSync(depthFile);
output('preview33/'+depthFile,depth,false);
canonical=canonical.replace(/octi-water-depth-332\.png(?:\?v=[a-z0-9]+)?/g,depthFile+'?v='+createHash('sha256').update(depth).digest('hex').slice(0,16));
const faceFile='octi-water-face-332.png',face=fs.readFileSync(faceFile);
output('preview33/'+faceFile,face,false);
canonical=canonical.replace(/octi-water-face-332\.png(?:\?v=[a-z0-9]+)?/g,faceFile+'?v='+createHash('sha256').update(face).digest('hex').slice(0,16));
const pressureLights='octi-pressure-lights-33-319.webp';
const pressureLightsHash=createHash('sha256').update(fs.readFileSync(pressureLights)).digest('hex').slice(0,16);
pressure=pressure.replace(/octi-pressure-lights-33-319\.webp(?:\?v=[a-z0-9]+)?/g,pressureLights+'?v='+pressureLightsHash);
output('preview33/'+pressureLights,fs.readFileSync(pressureLights),false);
output('octi-pressure.js',pressure,false);
const pressureBuildId=createHash('sha256').update(pressure).digest('hex').slice(0,16);
canonical=canonical.replace(/octi-pressure\.js(?:\?v=[a-z0-9]+)?/g,'octi-pressure.js?v='+pressureBuildId);
output('preview33/octi-pressure.js',pressure,false);
// The main recorder uses the four transparent sheets of the approved listening gesture.
const listenerDir='assets/okti-slucha-a';
const listenerSheets=[0,1,2,3].map(page=>{
  const file=listenerDir+'/ruch-'+page+'.webp',bytes=fs.readFileSync(file);
  output('preview33/'+file,bytes,false);
  return file+'?v='+createHash('sha256').update(bytes).digest('hex').slice(0,16);
});
const listener=buildSync({entryPoints:[listenerDir+'/controller.js'],bundle:true,format:'iife',target:'es2022',
  define:{OKTI_LISTENER_SHEETS:JSON.stringify(listenerSheets)},write:false}).outputFiles[0].text;
const listenerId=createHash('sha256').update(listener).digest('hex').slice(0,16);
for(const file of ['okti-slucha.js','preview33/okti-slucha.js'])output(file,listener,false);
canonical=canonical.replace(/okti-slucha\.js(?:\?v=[a-z0-9]+)?/g,'okti-slucha.js?v='+listenerId);

const listeningAssets=['octi-water-head-332.webp','octi-water-idle-332.webp','octi-water-poster-332.webp','octi-listening-body.mp4','octi-listening-head.webp','octi-listening-background.webp','octi-listening-fallback.webp','octi-listening-poster.webp','octi-actor-poster.webp','octi-actor-idle.webp'];
let listening=fs.readFileSync('octi-listening.js','utf8');
for(const file of listeningAssets){const hash=createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,16);listening=listening.replace(new RegExp(file.replace('.','\\.')+'(?:\\?v=[a-z0-9]+)?','g'),file+'?v='+hash);}
output('octi-listening.js',listening,false);
const listeningBuildId=createHash('sha256').update(listening).digest('hex').slice(0,16);
canonical=canonical.replace(/octi-listening\.js(?:\?v=[a-z0-9]+)?/g,'octi-listening.js?v='+listeningBuildId);
for(const file of ['macki-powrot.webp','macki-spoczynek.png','okti-glass-symbol.svg','octi-glass-key-33-309.webp','octi-water-poster-332.webp','octi-actor-poster.webp','octi-liquid-rim-33-181.png','octi-liquid-sphere-33-182.png','octi-glass-33-184.png','octi-caustic-33-196.svg','octi-water-glass.webp','octi-water-mascot.webp','octi-water-motion.mp4','octi-water-motion.webp','octi-water-motion-poster.webp','shopping-paper-top.webp','shopping-paper-body.webp','shopping-paper-bottom.webp','shopping-paper-main-top.webp','shopping-paper-main-body.webp','shopping-paper-main-bottom.webp','shopping-update-button.webp','shopping-close-x-v2.webp','shopping-purchased-note-v3.webp','weather-moon-33-219.webp','weather-icons-33-221.webp','header-autumn.webp','header-glass-lens-33-262.webp','header-glass-lens-33-263.webp','header-glass-lens-33-264.webp']){
  const hash=createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,16);
  canonical=canonical.replace(new RegExp(file.replace('.','\\.')+'(?:\\?v=[a-z0-9]+)?','g'),file+'?v='+hash);
}

let preview=canonical;
preview=replaceOnce(preview,'<title>Mój Planer</title>',`<title>Mój Planer — test integracji ${PREVIEW_LABEL}</title>`,'document title');
preview=replaceOnce(preview,'<h1>Mój Planer</h1>',`<h1>Mój Planer — test ${PREVIEW_LABEL}</h1><div class="card" style="margin-top:14px;border:2px solid #246bfd" role="note"><strong>Test integracji ${PREVIEW_LABEL}</strong><p>Pełny Planer generowany automatycznie z kanonicznego frontendu gałęzi integration/conversation33. Dane tej strony są odseparowane od zwykłego Planera. Google Calendar nie jest izolowany — do testów używaj konta lub kalendarza testowego.</p><a href="../">Wróć do zwykłego planera</a> · <a href="../preview32/">Wróć do testu 32.4</a></div>`,'main heading');
preview=preview.replaceAll(APP_VERSION,PREVIEW_VERSION);
preview=replaceOnce(preview,'// Durable planner state: one atomic record, one previous good snapshot.',"// Durable planner state: one atomic record, one previous good snapshot.\nconst PREVIEW33_PREFIX='planner-preview-33:';\nconst PREVIEW33_STORE={key:key=>PREVIEW33_PREFIX+key,getItem:key=>window.localStorage.getItem(PREVIEW33_PREFIX+key),setItem:(key,value)=>window.localStorage.setItem(PREVIEW33_PREFIX+key,value),removeItem:key=>window.localStorage.removeItem(PREVIEW33_PREFIX+key)};",'storage adapter insertion');
const plannerStart=preview.indexOf('const PlannerData=(()=>{');
const plannerEnd=preview.indexOf('window.PlannerData=PlannerData;',plannerStart);
if(plannerStart<0||plannerEnd<0)throw Error('Cannot locate PlannerData block');
let planner=preview.slice(plannerStart,plannerEnd);
planner=planner.replaceAll('localStorage.getItem(','PREVIEW33_STORE.getItem(').replaceAll('localStorage.setItem(','PREVIEW33_STORE.setItem(').replaceAll('localStorage.removeItem(','PREVIEW33_STORE.removeItem(').replace('e.key===KEY','e.key===PREVIEW33_STORE.key(KEY)');
preview=preview.slice(0,plannerStart)+planner+preview.slice(plannerEnd);
for(const file of ['sync-core.js','google-calendar.js']){
  const content=fs.readFileSync(file,'utf8'),buildId=createHash('sha256').update(content).digest('hex').slice(0,16);
  canonical=canonical.replace(new RegExp('src="'+file.replace('.',String.fromCharCode(92)+'.')+'[^" ]*"'),'src="'+file+'?v='+buildId+'"');
  preview=preview.replace(new RegExp('src="'+file.replace('.',String.fromCharCode(92)+'.')+'[^" ]*"'),'src="'+file+'?v='+buildId+'"');
  output('preview33/'+file,content,false);
}
let travelRoutes=fs.readFileSync('travel-routes.js','utf8');
for(const actor of ['hiker','dancer']){
  const path='assets/transport/'+actor+'-walk-v3.webp';
  output('preview33/'+path,fs.readFileSync(path),false);
}
const vehicleMasks=Object.entries({drive:'porsche',bicycle:'road-bike',transit:'bus'}).map(([mode,file])=>{
  const path='assets/transport/'+file+'-33-314.webp',bytes=fs.readFileSync(path);
  output('preview33/'+path,bytes,false);
  return ` .okti-vehicle[data-transport="${mode}"]{--okti-vehicle:url("data:image/webp;base64,${bytes.toString('base64')}")}`;
});
const maskStart=' /* BEGIN GENERATED VEHICLE MASKS */',maskEnd=' /* END GENERATED VEHICLE MASKS */';
const startMask=travelRoutes.indexOf(maskStart),endMask=travelRoutes.indexOf(maskEnd);
if(startMask<0||endMask<startMask)throw Error('Missing transport masks block');
travelRoutes=travelRoutes.slice(0,startMask)+[maskStart,...vehicleMasks,''].join('\n')+travelRoutes.slice(endMask);
output('travel-routes.js',travelRoutes,false);
const travelRoutesBuildId=createHash('sha256').update(travelRoutes).digest('hex').slice(0,16);
canonical=canonical.replace(/travel-routes\.js(?:\?v=[a-z0-9]+)?/g,'travel-routes.js?v='+travelRoutesBuildId);
preview=preview.replace(/travel-routes\.js(?:\?v=[a-z0-9]+)?/g,'travel-routes.js?v='+travelRoutesBuildId);
output('preview33/travel-routes.js',travelRoutes,false);
const eventKeys=fs.readFileSync('event-keys.js','utf8');
const eventKeysBuildId=createHash('sha256').update(eventKeys).digest('hex').slice(0,16);
canonical=canonical.replace(/event-keys\.js(?:\?v=[a-z0-9]+)?/g,'event-keys.js?v='+eventKeysBuildId);
preview=preview.replace(/event-keys\.js(?:\?v=[a-z0-9]+)?/g,'event-keys.js?v='+eventKeysBuildId);
output('preview33/event-keys.js',eventKeys,false);
const eventWeather=fs.readFileSync('event-weather.js','utf8');
const eventWeatherBuildId=createHash('sha256').update(eventWeather).digest('hex').slice(0,16);
canonical=canonical.replace(/event-weather\.js(?:\?v=[a-z0-9]+)?/g,'event-weather.js?v='+eventWeatherBuildId);
preview=preview.replace(/event-weather\.js(?:\?v=[a-z0-9]+)?/g,'event-weather.js?v='+eventWeatherBuildId);
output('preview33/event-weather.js',eventWeather,false);
const eventDelete=fs.readFileSync('event-delete.js','utf8');
const eventDeleteBuildId=createHash('sha256').update(eventDelete).digest('hex').slice(0,16);
canonical=canonical.replace(/event-delete\.js(?:\?v=[a-z0-9]+)?/g,'event-delete.js?v='+eventDeleteBuildId);
preview=preview.replace(/event-delete\.js(?:\?v=[a-z0-9]+)?/g,'event-delete.js?v='+eventDeleteBuildId);
output('preview33/event-delete.js',eventDelete,false);


for(const file of ['yaga-review.html','day-briefing.js','brief-inspiration-data.js','brief-guidance-data.js','brief-guidance.js','brief-inspiration.js','brief-narrative.js','brief-holidays.js','brief-calendar-data.js','brief-calendar.js','brief-day-card.js','day-briefing-ui.js','brief-event-links.js','device-permissions.js']){
  const content=fs.readFileSync(file,'utf8'),hash=createHash('sha256').update(content).digest('hex').slice(0,16);
  canonical=canonical.replace(new RegExp(file.replace('.','\\.')+'(?:\\?v=[a-z0-9]+)?','g'),file+'?v='+hash);
  preview=preview.replace(new RegExp(file.replace('.','\\.')+'(?:\\?v=[a-z0-9]+)?','g'),file+'?v='+hash);
  output('preview33/'+file,content,false);
}

// Approved background collection: keep the integration preview byte-identical.
for(const file of fs.readdirSync('assets/okti-art'))output('preview33/assets/okti-art/'+file,fs.readFileSync('assets/okti-art/'+file),false);
const eventBackgroundDir='assets/event-backgrounds';
const eventBackgroundCatalog=JSON.parse(fs.readFileSync(eventBackgroundDir+'/catalog.json','utf8'));
for(const item of eventBackgroundCatalog.backgrounds){
  const content=fs.readFileSync(eventBackgroundDir+'/'+item.file);
  if(createHash('sha256').update(content).digest('hex')!==item.sha256)throw Error('Event background and catalog differ: '+item.file);
  const file=eventBackgroundDir+'/'+item.file;
  canonical=canonical.replace(new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:\\?v=[a-z0-9]+)?','g'),file+'?v='+item.sha256.slice(0,16));
  preview=preview.replace(new RegExp(file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?:\\?v=[a-z0-9]+)?','g'),file+'?v='+item.sha256.slice(0,16));
  output('preview33/'+eventBackgroundDir+'/'+item.file,content,false);
}
for(const file of ['catalog.json','index.html'])output('preview33/'+eventBackgroundDir+'/'+file,fs.readFileSync(eventBackgroundDir+'/'+file),false);

const frontendBuildId=createHash('sha256').update(preview).digest('hex').slice(0,16);
const release=JSON.stringify({version:PREVIEW_VERSION,source:'integration/conversation33/index.html',frontendBuildId,workerVersion:WORKER_VERSION,workerBuildId,protocolVersion:2},null,2)+'\n';
const workerPage=fs.readFileSync('worker-code.html','utf8').replace(/<title>Worker .*? —/,`<title>${WORKER_LABEL} —`).replace(/<h1>Worker .*?<\/h1>/,`<h1>${WORKER_LABEL}</h1>`).replace(/worker\.txt\?v=[^"']+/g,'worker.txt?v=20270102-33.77-test').replace(/download="[^"]+"/,`download="${WORKER_LABEL.replace(' ','-')}.txt"`).replace(/Pobierz Worker-[^<]+\.txt/,`Pobierz ${WORKER_LABEL.replace(' ','-')}.txt`).replace(/text\.includes\('[^']+'\)/,`text.includes('${WORKER_VERSION}')`);

output('worker.js',worker);
output('worker.txt',worker);
output('preview33/worker.txt',worker);
output('index.html',canonical);
output('preview33/index.html',preview);
output('preview33/wspolne-zakupy.html',fs.readFileSync('wspolne-zakupy.html','utf8'));
output('release.json',release);
output('preview33/release.json',release);
for(const file of ['macki-powrot.webp','macki-spoczynek.png','okti-glass-symbol.svg','octi-glass-key-33-309.webp','fonts/nunito-latin-variable.woff2','fonts/OFL-Nunito.txt','fonts/kalam-regular.ttf','fonts/OFL-Kalam.txt','fonts/okti-terminal-raster-33-491.woff','okti-terminal-ticks-33-491.wav','manifest.webmanifest','app-icon-180.png','app-icon-512.png','header-sky.webp','header-sailboat.webp','octi-liquid-rim-33-181.png','octi-liquid-sphere-33-182.png','octi-glass-33-184.png','octi-caustic-33-196.svg','octi-water-glass.webp','octi-water-mascot.webp','octi-water-motion.mp4','octi-water-motion.webp','octi-water-motion-poster.webp','shopping-paper-top.webp','shopping-paper-body.webp','shopping-paper-bottom.webp','shopping-paper-main-top.webp','shopping-paper-main-body.webp','shopping-paper-main-bottom.webp','shopping-update-button.webp','shopping-close-x-v2.webp','shopping-purchased-note-v3.webp','weather-moon-33-219.webp','weather-icons-33-221.webp','header-autumn.webp','header-glass-lens-33-262.webp','header-glass-lens-33-263.webp','header-glass-lens-33-264.webp'])output('preview33/'+file,fs.readFileSync(file),false);
for(const file of ['shopping-finale.js','shopping-finale.css','shopping-finale-stamp.png','shopping-finale-stamp-hd.png','shopping-finale-pop.wav','shopping-attribution.js','shopping-sections.js','shopping-sections.css','shopping-product-removal.js','shopping-product-removal.css','shopping-people.css','shopping-people-view.js','shopping-people-note.js','shopping-people-fold.svg','shopping-top-tape-v2.webp','shopping-ink.js','shopping-main-wordmark.svg','shopping-main-list-icon.svg','shopping-paper-rose-top.webp','shopping-paper-rose-body.webp','shopping-paper-rose-bottom.webp','shopping-owner.html','shopping-owner.css','shopping-owner.js','shopping-curved-entry.js','shopping-page-turn.js','shopping-access-sw.js','shopping-add-blue-pen.webp','shopping-install-icon.webp','shopping-install-icon.png','shopping-install-guide-iphone-v1.mp4','shopping-install-guide-iphone-v2.mp4','shopping-install-guide-iphone-v1.webp','shopping-plane-arrival.webp','shopping-paper-turn.m4a','shopping-wood-table.webp'])output('preview33/'+file,fs.readFileSync(file),false);
for(const file of ['octi-listening.js',...listeningAssets])output('preview33/'+file,fs.readFileSync(file),false);
// The card uses the same Polish clock vocabulary and audio ambiguity rules as the Worker.
const paperClockHelpers=[
  ['plannerDuration','plannerCleanDraft'],['plannerMinutes','plannerCompleteEditTime'],
  ['dialogueClockMentions','dialogueHourQuestion'],['conversationHourChoice','conversationHourWait']
].map(([first,next])=>{
  const a=worker.indexOf('function '+first+'('), b=worker.indexOf('function '+next+'(',a);
  if(a<0 || b<=a)throw Error('Missing clock helper '+first);
  return worker.slice(a,b).trim();
});
const paperSource=fs.readFileSync('paper-voice.js','utf8');
output('task-board/voice.js',replaceOnce(paperSource,'// CLOCK HELPERS',paperClockHelpers.join('\n'),'paper clock helpers'));
// Share the Worker's pure validation, dependency and conflict rules with touch edits.
const engine=fs.readFileSync('routine-engine.js','utf8');
function routinePart(begin,end){
  const a=engine.indexOf(begin),b=engine.indexOf(end,a);
  if(a<0||b<=a)throw Error('Missing routine helper '+begin);
  return engine.slice(a,b).trim();
}
const dateHelper=worker.match(/^function conversationDate\(v\).*$/m)?.[0];
if(!dateHelper)throw Error('Missing conversationDate');
output('task-board/routine-core.js',[
  '// Generated by scripts/build.mjs from routine-engine.js and the shared date validator.',
  "(()=>{ 'use strict';",dateHelper,
  routinePart('const routineFields=', 'const routineEnum='),
  routinePart('function validRoutine(', 'function routineContext('),
  routinePart('const routineId=', 'function routinePlanContext('),
  routinePart('function routineSet(', 'async function routineTurn('),
  'window.OktiRoutineCore={apply:routineApply,initial:routineInitial,week:routineWeek,weekdays:routineWeekdays};','})();',''
].join('\n'));
for(const file of fs.readdirSync('task-board'))output('preview33/task-board/'+file,fs.readFileSync('task-board/'+file),false);
output('worker-code.html',workerPage);
console.log(`${CHECK?'Checked':'Built'} ${PREVIEW_VERSION}; frontend ${frontendBuildId}; Worker ${workerBuildId}`);

