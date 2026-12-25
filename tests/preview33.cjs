const fs=require('node:fs');
const assert=require('node:assert/strict');

const root=fs.readFileSync('index.html','utf8');
const preview=fs.readFileSync('preview33/index.html','utf8');
const worker=fs.readFileSync('worker.js','utf8');
const rootWorkerText=fs.readFileSync('worker.txt','utf8');
const previewWorkerText=fs.readFileSync('preview33/worker.txt','utf8');
const release=JSON.parse(fs.readFileSync('preview33/release.json','utf8'));
for(const file of ['fonts/nunito-latin-variable.woff2','fonts/OFL-Nunito.txt','fonts/kalam-regular.ttf','fonts/OFL-Kalam.txt','fonts/okti-terminal-raster-33-491.woff','okti-terminal-ticks-33-491.wav'])assert.ok(fs.readFileSync('preview33/'+file).equals(fs.readFileSync(file)),'Preview must include its locally served terminal assets');
for(const file of ['header-sailboat.webp','okti-glass-symbol.svg','octi-water-depth-332.png','octi-glass-33-184.png','octi-caustic-33-196.svg','shopping-paper-top.webp','shopping-paper-body.webp','shopping-paper-bottom.webp','shopping-update-button.webp','shopping-close-x-v2.webp','shopping-purchased-note-v3.webp']){
  const bytes=fs.readFileSync(file),hash=require('node:crypto').createHash('sha256').update(bytes).digest('hex').slice(0,16);
  assert.ok(fs.readFileSync('preview33/'+file).equals(bytes),'Preview must contain the exact visual asset');
  assert.ok(preview.includes(file+'?v='+hash),'The rendered artwork must reference the current asset hash');
}

for(const page of [root,preview]){
  assert.doesNotMatch(page, /<img[^>]+src=["']octi-water-glass\.webp/, 'Invisible retired texture must not be fetched');
  assert.match(page, /<section id="shoppingAccessDialog"[^>]+hidden>/);
  assert.match(page, /settingsSheet\.append\(settings,accessView,listOptions\)/);
  assert.match(page, /\.phone-nav-glass\{/);
  assert.match(page, /data-settings-view="shopping"[^}]+width: min\(226px/);
  assert.doesNotMatch(page, /class="access-tape"|qa-shared|previewFetch/);
}
assert.ok(fs.readFileSync('preview33/shopping-top-tape-v2.webp').equals(fs.readFileSync('shopping-top-tape-v2.webp')));
assert.equal(fs.existsSync('preview33/shopping-pencil.webp'),false,'the removed pencil must not be published');
assert.match(root,/Aplikacja: 2026\.12\.25\.33\.559-integration/);
assert.match(preview,/Aplikacja: 2026\.12\.25\.33\.559-test/);
for(const page of [root,preview]){
  assert.doesNotMatch(page, /<img[^>]+src=["']octi-water-glass\.webp/, 'Invisible retired texture must not be fetched');
  assert.match(page,/\.phone-layout \.app\{padding-bottom:0\}/,'the scrolling views must continue through the full height of the glass navigation');
  assert.doesNotMatch(page,/\.phone-layout \.app\{padding-bottom:calc\(88px \+ max\(0px,var\(--phone-bottom-inset\)\)\)\}/,'the app must not insert an opaque bar-height layer above the navigation');
  assert.match(page,/\.phone-bottom-bar\{[^}]*background:#f4faff24[^}]*backdrop-filter:blur\(10px\)/,'the dock uses the approved translucent glass');
  assert.match(page,/bottom:max\(4px,calc\(env\(safe-area-inset-bottom\) - 14px\)\)/,'the glass bar should use the previously wasted lower safe-area space');
  assert.match(page,/\.phone-bottom-bar:after\{[^}]*z-index:0[^}]*background:linear-gradient\(135deg,#ffffff38,#e8f1f51c\)/,'the lower glass surface retains a light reflection');
  assert.doesNotMatch(page,/\.phone-bottom-bar \.phone-nav-icon svg\{[^}]*filter:drop-shadow/,'navigation pictograms retain a crisp vector edge');
  assert.match(page,/phone-week-digit\.roll-forward/,'week numbers need a forward mechanical drum animation');
  assert.match(page,/phone-week-digit\.roll-back/,'week numbers need a reverse mechanical drum animation');
  assert.match(page,/slot\.setAttribute\('aria-hidden','true'\)/,'animated week digits must not duplicate the accessible week label');
  assert.match(page,/function announcePhoneDayWeather\(\)\{[^}]*toast\(/,'the weather button must use the app notification');
  assert.match(page,/grid-template-columns:44px minmax\(0,1fr\) 44px/,'the weather control must reserve more width for long weekday names');
  assert.match(page,/\.phone-day-weekday\{[^}]*font-size:clamp\(19px,6\.15vw,24px\)/,'every weekday must use the size chosen for Monday');
  assert.doesNotMatch(page,/phone-day-weekday\.long/,'weekday typography must not resize when the selected day changes');
  assert.match(page,/\.phone-layout \.daybar h2\{[^}]*background:#b8d4e404[^}]*backdrop-filter:blur\(1\.5px\)/,'the weather button must keep the sky visible through its clear center');
  assert.match(page,/\.phone-layout \.daybar h2:before\{[^}]*padding:3px[^}]*backdrop-filter:blur\(7px\)/,'the weather button must concentrate refraction in its glass rim');
  assert.match(page,/calendarMonth=document\.createElement\('span'\)/,'the month label must be plain text rather than a button');
  assert.match(page,/\.phone-layout \.phone-calendar-month\{[^}]*top:59px[^}]*border:0[^}]*background:none[^}]*font:750 21px/,'the larger plain month label must sit under the week bubble');
  assert.match(page,/dateButton.id='phoneDateButton'/,'the left header half independently selects a date');
  assert.match(page,/weatherButton.id='phoneWeatherButton'/,'the right header half independently opens weather');
  assert.doesNotMatch(page,/className='phone-day-speaker'/,'the redundant speaker is removed from the header');
  assert.match(page,/\.phone-day-weather \.weather-icon\{width:52px;height:52px\}/,'the selected-day weather symbol must remain large and legible');
  assert.match(page,/#dayTitle \.phone-day-weekday\{[^}]*font-size:clamp\(20px,6vw,27px\)/,'the sliding weekday must keep its original large type');
  assert.match(page,/#dayTitle \.phone-day-weather \.weather-icon\{width:52px;height:52px/,'the sliding weather artwork must keep its original 52px size');
  assert.match(page,/#dayTitle \.phone-day-temperature\{font-size:27px;min-width:42px/,'the sliding temperature must keep its original size');
  assert.match(page,/function plannerWeatherArtwork\(kind,day=true\)\{return oktiWeatherArtwork\(kind,day\)\}/,'event and header weather share the approved icon family');
  assert.match(page,/function oktiWeatherArtwork\(kind,day=true\)/,'shaded icon renderer must be published in both builds');
  assert.match(page,/background:linear-gradient\(145deg,#fffdfa,#e8ecef\);color:#17366b/,'the nested speaker must use pearl silver with a restrained navy glyph');
  assert.match(page,/#dayView \.daybar>\.navbutton:not\(#todayBtn\)\{display:none\}/,'the redundant day arrows must stay hidden');
  assert.match(page,/\.phone-layout \.app\{background:#fbfaf8\}/,'the planning area must use the calm warm-white production surface');
}
assert.match(preview,/generowany automatycznie z kanonicznego frontendu/);
assert.match(preview,/const PREVIEW33_PREFIX='planner-preview-33:'/);
assert.match(preview,/e\.key===PREVIEW33_STORE\.key\(KEY\)/,'storage events must use the preview-prefixed key');
assert.doesNotMatch(preview,/e\.key===KEY/);
for(const file of ['sync-core.js','google-calendar.js']){
  const content=fs.readFileSync(file,'utf8');
  const buildId=require('node:crypto').createHash('sha256').update(content).digest('hex').slice(0,16);
  assert.ok(preview.includes('src="'+file+'?v='+buildId+'"'));
  assert.equal(fs.readFileSync('preview33/'+file,'utf8'),content,'Preview must publish the exact tested module');
}
assert.match(preview,/delete session\.weatherContext;delete session\.onWeatherAction;delete session\.pendingLocationResult/);
assert.doesNotMatch(preview,/apiInfoCache=\{requiresAccess:true\}/);
assert.match(root,/function applyVoiceUiAction\(session,action,reply=''/);
assert.match(root,/open_create_event/);
assert.match(root,/open_event/);
assert.match(root,/find_entry/);
assert.match(root,/id="tabEntries"/);
assert.doesNotMatch(root,/id="entryTypeFilters"/,'entry subtypes stay in one combined list');
assert.match(root,/id="recordMemo"/);
assert.doesNotMatch(root,/plannerIdeaType/);
assert.match(root,/function plannerSearchScore/);
assert.match(root,/function startEventCreationConversation/);
assert.match(root,/function eventEndFromDuration/);
assert.match(root,/durationMinutes=action\.durationMinutes/);
assert.match(root,/\['list_entries','find_entry','open_event','find_free_time'\]/);
assert.match(root,/shopping-list/);
assert.match(root,/historyModal/);
assert.equal(rootWorkerText,worker,'root worker.txt must exactly match canonical worker.js');
assert.equal(previewWorkerText,worker,'published test Worker must exactly match canonical worker.js');
assert.match(worker,/^\/\/ MÓJ PLANER — WORKER 33\.71-TEST — CONVERSATION 33/);
assert.match(worker,/apiVersion:"2026\.12\.04\.33\.71-test"/);
assert.match(worker,new RegExp(`const BUILD_ID="${release.workerBuildId}"`));
assert.equal(release.version,'2026.12.25.33.559-test');
assert.equal(release.workerVersion,'2026.12.04.33.71-test');
assert.ok(preview.includes("EXPECTED_WORKER_VERSION='"+release.workerVersion+"'"));
assert.ok(preview.includes("EXPECTED_WORKER_BUILD_ID='"+release.workerBuildId+"'"));
assert.equal(release.source,'integration/conversation33/index.html');

const listenCode=fs.readFileSync('okti-slucha.js','utf8');
for(const file of ['okti-slucha.js',...[0,1,2,3].map(i=>'assets/okti-slucha-a/ruch-'+i+'.webp')]){
  const bytes=fs.readFileSync(file),hash=require('node:crypto').createHash('sha256').update(bytes).digest('hex').slice(0,16);
  assert.ok(fs.readFileSync('preview33/'+file).equals(bytes),'Listening artwork must be identical in both builds');
  for(const page of file.endsWith('.js')?[root,preview]:[listenCode])assert.ok(page.includes(file+'?v='+hash));
}
for(const page of [root,preview])assert.doesNotMatch(page,/macki-powrot\.webp/);
for(const file of ['octi-listening.js','octi-listening-body.mp4','octi-listening-head.webp','octi-listening-background.webp','octi-listening-fallback.webp','octi-listening-poster.webp'])assert.ok(fs.readFileSync('preview33/'+file).equals(fs.readFileSync(file)),'Listening artwork and controller must be published together');
assert.doesNotMatch(preview,/src="octi-(?:listening|pressure)\.js\?v=[a-f0-9]{16}"/);
assert.ok(fs.readFileSync('preview33/octi-liquid-sphere-33-182.png').equals(fs.readFileSync('octi-liquid-sphere-33-182.png')),'The smooth transparent liquid sphere must be published with the UI');
assert.ok(fs.readFileSync('preview33/octi-glass-33-184.png').equals(fs.readFileSync('octi-glass-33-184.png')),'The approved pale-blue glass sphere must be published with the UI');
assert.ok(fs.readFileSync('preview33/octi-glass-key-33-309.webp').equals(fs.readFileSync('octi-glass-key-33-309.webp')),'The transparent glass key must be published with the matching UI');
assert.ok(fs.readFileSync('preview33/octi-caustic-33-196.svg').equals(fs.readFileSync('octi-caustic-33-196.svg')),'The bright lens caustic must be published with the UI');
assert.match(root,/GREETINGS PROFESSOR FALKEN/);
assert.match(root,/Dzień dobry, Robercie\./);
assert.match(root,/function typeOktiTerminalText/);
assert.match(root,/okti-terminal-block-cursor/);
assert.match(root,/span\.classList\.add\('is-visible'\)/,'each terminal character must be revealed by the same timer that drives its sound');
assert.match(root,/#oktiTextComposer\.is-glass-preview #oktiTextForm\{font-family:[^}]*color:#003f45/,'terminal copy starts at the top and keeps the darker ink');
assert.match(root,/#oktiTextComposer \.action-card\{[^}]*backdrop-filter:blur\(11px\) saturate\(88%\) brightness\(104%\)/,'the whole pane uniformly obscures the page below');
assert.match(root,/#oktiTextComposer\.is-glass-preview:not\(\.hidden\)\{background:none\}/,'the terminal no longer dims or blurs the area outside its pane');
assert.match(root,/--okti-top-clearance:max\(calc\(env\(safe-area-inset-top,0px\) \+ 22px\),72px\)/,'the pane and installed shell share an independently reserved top safe area');
assert.match(root,/#oktiTextComposer\.is-glass-preview\{[^}]*padding-top:var\(--okti-top-clearance\)/,'Joshua uses the shared clearance without changing its placement');
assert.match(root,/navigator\.standalone===true\|\|window\.matchMedia\('\(display-mode: standalone\)'\)\.matches/,'installed iPhone PWA is detected independently of its URL');
assert.match(root,/\.phone-layout\.okti-standalone \.app\{--phone-top-inset:var\(--okti-top-clearance\)\}/,'calendar and entries reserve the same top band');
assert.match(root,/\.phone-layout\.okti-standalone \.app>#taskBoardDialog\[open\],\s*\.phone-layout\.okti-standalone #ownerPaperDialog\[open\]\{padding-top:var\(--okti-top-clearance\)\}/,'embedded tasks and shopping inherit the parent top clearance through their host');
assert.match(root,/\.phone-layout \.app>\.okti-glass-nav\{bottom:var\(--phone-nav-bottom\)\}/,'the bottom navigation remains independent of the top clearance');
assert.match(fs.readFileSync('task-board/board.css','utf8'),/\.heading\{padding-right:44px\}/,'reserve the settings touch target beside Add task');
assert.match(root,/height:min\(410px,calc\(var\(--okti-text-height,100dvh\) - 84px\)\)/,'the lowered pane still fits above the keyboard');
assert.doesNotMatch(root,/\.action-card::after\{/,'there is no separate patch behind the text');
console.log('Preview 33.559: clear system strip and lowered terminal pane preserved.');


assert.equal(fs.readFileSync('preview33/event-weather.js','utf8'),fs.readFileSync('event-weather.js','utf8'),'Event weather is published with its matching frontend');

assert.equal(fs.readFileSync('preview33/event-delete.js','utf8'),fs.readFileSync('event-delete.js','utf8'),'Event deletion is published with its matching frontend');
assert.match(root,/event-delete\.js\?v=[a-f0-9]{16}/);

for(const file of ['brief-inspiration-data.js','brief-guidance-data.js','brief-guidance.js','brief-inspiration.js'])assert.equal(fs.readFileSync('preview33/'+file,'utf8'),fs.readFileSync(file,'utf8'),'Source and test inspiration assets match');
