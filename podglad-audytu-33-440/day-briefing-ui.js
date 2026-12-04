// Read-only report: all mutations remain in the existing, explicit event editor.
window.OktiDayBriefUI=(()=>{
 const core=window.OktiDayBriefing,narrator=window.OktiBriefNarrative,modal=document.getElementById('entryResultsModal'),list=document.getElementById('entryResults');
 let current=null,serial=0;
 const prefix=typeof PREVIEW33_PREFIX==='string'?PREVIEW33_PREFIX:'',historyKey=prefix+'okti-brief-history-v2',voiceKey=prefix+'okti-brief-voice-v2';
 const readSaved=key=>{try{return JSON.parse(localStorage.getItem(key)||'{}')||{}}catch(_){return {}}};
 const yagaPreferenceKey='okti-brief-yaga-v1',preferenceStore=()=>window.PlannerData?.storage||localStorage;
 const travelBufferKey='okti-travel-buffer-v1';
 function getTravelBuffer(){try{const value=Number(preferenceStore().getItem(travelBufferKey));return [5,10,15].includes(value)?value:10}catch(_){return 10}}
 let observedTravelBuffer=getTravelBuffer();
 function syncTravelSetting(value=getTravelBuffer()){const input=document.getElementById('travelBufferMinutes'),output=document.getElementById('travelBufferValue');if(input){input.value=value;input.setAttribute('aria-valuetext',value+' minut')}if(output)output.textContent=value+' min'}
 function applyTravelBuffer(){
  const value=getTravelBuffer(),changed=value!==observedTravelBuffer;observedTravelBuffer=value;syncTravelSetting();
  if(!changed||!current||!['brief','events'].includes(current.view))return;
  const state=current;cancel();modal.classList.add('hidden');show(state.action,state.session,{speak:false,refreshWeather:false,gpsFixId:state.model?.gpsUpdated?state.model.place?.fixId:null});
 }
 function setTravelBuffer(value){value=Number(value);if(![5,10,15].includes(value))throw Error('Wybierz 5, 10 lub 15 minut.');preferenceStore().setItem(travelBufferKey,String(value));applyTravelBuffer();return getTravelBuffer()}
 function isYagaEnabled(){try{return preferenceStore().getItem(yagaPreferenceKey)==='true'}catch(_){return false}}
 let observedYagaPreference=isYagaEnabled();
 function syncYagaSetting(){const input=document.getElementById('briefYagaEnabled'),status=document.getElementById('briefYagaStatus'),enabled=isYagaEnabled();if(input)input.checked=enabled;if(status)status.textContent=enabled?'Włączone w podsumowaniu i odczycie głosowym.':'Wyłączone w podsumowaniu i odczycie głosowym.'}
 function applyYagaPreference(){
  const enabled=isYagaEnabled(),changed=enabled!==observedYagaPreference;observedYagaPreference=enabled;syncYagaSetting();if(!changed||!current)return;
  const state=current;if(state.view==='day-card'){if(enabled)state.yagaOrnamentShown=false;renderDayCard(state);const focus=list.querySelector(enabled?'.yaga-title':'[data-brief-enable-yaga]');if(focus){if(enabled)focus.tabIndex=-1;focus.focus({preventScroll:true})}return}cancel();modal.classList.add('hidden');
  if(state.view==='brief')show({...state.action,...(enabled?{briefDetail:'full'}:{})},state.session,{speak:false,refreshWeather:false,gpsFixId:state.model?.gpsUpdated?state.model.place?.fixId:null});
 }
 function setYagaEnabled(value){preferenceStore().setItem(yagaPreferenceKey,String(value===true));applyYagaPreference();return isYagaEnabled()}
 const historyFor=date=>readSaved(historyKey)[date]||{};
 function rememberReport(model){try{const all=readSaved(historyKey),old=all[model.date]||{},sameDay=old.lastAt&&core.dayKey(new Date(old.lastAt))===core.dayKey(model.now);all[model.date]={count:Math.min(1000,(sameDay?old.count||0:0)+1),lastAt:+model.now};const kept=Object.fromEntries(Object.entries(all).sort((a,b)=>(b[1].lastAt||0)-(a[1].lastAt||0)).slice(0,40));localStorage.setItem(historyKey,JSON.stringify(kept))}catch(_){}}
 function voiceBudget(){const rate=Number(readSaved(voiceKey).wordsPerMinute)||120;return Math.max(50,Math.min(105,Math.floor(rate*.72)))}
 function learnVoice(words,seconds){if(seconds<5||seconds>150||words<8)return;const old=Number(readSaved(voiceKey).wordsPerMinute)||120,rate=Math.max(70,Math.min(190,words*60/seconds));try{localStorage.setItem(voiceKey,JSON.stringify({wordsPerMinute:Math.min(old,old*.35+rate*.65)}))}catch(_){}}

 const style=document.createElement('style');style.textContent=`
 #entryResultsModal.is-day-brief{padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));align-items:center;justify-content:center;background:#14202e65}
 #entryResultsModal.is-day-brief .action-card{position:relative;box-sizing:border-box;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;width:min(100%,680px);max-width:680px;height:calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));max-height:980px;overflow:hidden;padding:0;border:1px solid #e1e4e7;border-radius:24px;background:#fff;box-shadow:0 22px 65px #16202c30;color:#23323e}
 #entryResultsModal.is-day-brief h2{margin:0;padding:26px 68px 10px 24px;font-size:27px;line-height:1.2;letter-spacing:-.025em;color:#243540}
 #entryResultsModal.is-day-brief #entryResults{display:flex;flex-direction:column;gap:24px;min-height:0;max-height:none;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:22px 24px;margin:0;border:0}
 #entryResultsModal.is-day-brief #entryResultsCount{font-size:18px;line-height:1.5;color:#52636f;padding:0 24px 18px;margin:0;border-bottom:1px solid #e7eaec;white-space:normal}.day-brief-date,.day-brief-year{display:block}.day-brief-year{margin-top:9px;font-size:17px;line-height:1.5;color:#445b68}
 #entryResultsModal.is-day-brief #closeEntryResults{position:absolute;z-index:2;left:auto;bottom:auto;width:44px;height:44px;right:12px;top:12px;font-size:28px;color:#4f5a64;background:#f3f4f5;border:1px solid #e6e8eb;border-radius:12px;box-shadow:none}
 .brief-calendar-info{border-bottom:1px solid #e6eae8;padding-bottom:18px!important}.brief-calendar-info p{font-size:16px!important;line-height:1.55!important;margin:0!important}.brief-calendar-info ul{padding-left:22px;margin:12px 0 0}.brief-calendar-info li{font-size:16px;line-height:1.6;margin:6px 0}.brief-weather-sky{display:flex;align-items:center;gap:10px;margin:10px 0}.brief-weather-sky p{margin:0!important}.brief-weather-sky .okti-weather-icon{width:42px;height:42px}.brief-calendar-info+p{margin-top:0}
 .day-brief-section{padding:0;color:#263743;overflow-wrap:anywhere}
 .day-brief-section h3{margin:0 0 9px;font-size:21px;line-height:1.35}.day-brief-section p{margin:8px 0 0;font-size:19px;line-height:1.6}
 .day-brief-warning{padding:16px 18px;border-left:4px solid #ac6545;border-radius:0 14px 14px 0;background:#fffcf9}.day-brief-intro{margin:0;font-size:22px;line-height:1.55;font-weight:500;color:#293e4b;overflow-wrap:anywhere}
 #entryResultsModal.is-day-brief .day-brief-count{margin:0;padding:15px 18px;color:#233b4b;font-size:22px;font-weight:650;line-height:1.4;background:#f7f8f8;border:1px solid #e8eaec;border-radius:16px}
 button.day-brief-count{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;text-align:left;touch-action:manipulation;cursor:pointer}button.day-brief-count:active{background:#eceff1}.day-brief-count-arrow{flex:none;font-size:30px;line-height:1;color:#627783}
 .day-brief-read{box-sizing:border-box;min-height:52px;width:100%;margin:0;padding:13px 15px;font-size:17px;font-weight:700;line-height:1.4;border-radius:15px;white-space:normal;touch-action:manipulation}
 #entryResultsModal.is-day-brief .day-brief-primary{background:#274b5d!important;color:#fff!important;border:1px solid #274b5d;box-shadow:0 4px 10px #16202c12}
 #entryResultsModal.is-day-brief .day-brief-read::before,#entryResultsModal.is-day-brief .day-brief-read::after{display:none}.day-brief-footer{padding:14px 24px 18px;border-top:1px solid #e7eaec;background:#fff}.day-brief-footer .day-brief-status:empty{display:none}.day-brief-footer .day-brief-status{margin-top:8px}
 #entryResultsModal.is-day-brief .entry-result{min-height:52px;font-size:17px}.is-day-brief .entry-result-meta{white-space:normal}
 .day-card-footer{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}.day-card-footer .day-brief-read{font-size:15px;padding:12px 10px}.day-card-footer .day-brief-read:only-child{grid-column:1/-1}
 .day-brief-status{margin:0;font-size:14px;line-height:1.5;color:#64717c}.day-brief-sources{font-size:14px;line-height:1.5;color:#64717c}.day-brief-sources summary{min-height:36px;cursor:pointer}.day-brief-sources p{margin:7px 0}.day-brief-sources a{color:#375a6c;text-decoration:underline}
 #entryResultsModal.is-day-brief button:focus-visible,#entryResultsModal.is-day-brief summary:focus-visible{outline:3px solid #567889;outline-offset:3px}
 @media(max-width:360px){#entryResultsModal.is-day-brief .action-card{border-radius:20px}#entryResultsModal.is-day-brief h2{padding-left:18px}#entryResultsModal.is-day-brief #entryResultsCount{padding-left:18px;padding-right:18px}#entryResultsModal.is-day-brief #entryResults{padding:20px 18px}.day-brief-footer{padding:12px 18px 14px}}
 `;document.head.append(style);
 const layoutStyle=document.createElement('style');layoutStyle.textContent=`
 #entryResultsModal.is-day-brief[data-brief-layout=day]{padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));color-scheme:light}
 #entryResultsModal.is-day-brief[data-brief-layout=day] .action-card{grid-template-rows:auto minmax(0,1fr) auto;height:calc(100dvh - 16px - env(safe-area-inset-top) - env(safe-area-inset-bottom));padding-top:0;color:#182e3c;background:#fff;touch-action:pan-y pinch-zoom}
 #entryResultsModal.is-day-brief[data-brief-layout=day] #entryResultsTitle,#entryResultsModal.is-day-brief[data-brief-layout=day] #entryResultsCount{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
 #entryResultsModal.is-day-brief[data-brief-layout=day] #entryResults{padding:15px 22px 24px;gap:24px}
 .brief-date-header{box-sizing:border-box;color:#182e3c;background:#fff;padding:16px 22px 13px;border-bottom:1px solid #d0dae3;box-shadow:0 3px 12px #183c5806;-webkit-user-select:none;user-select:none}.brief-date-header h3{padding-right:48px;margin:0 0 3px;font-size:25px;line-height:1.2;letter-spacing:-.4px;color:#075caa;font-weight:750}.brief-date-header>p{margin:0;padding-right:48px;font-size:16px;line-height:1.45;font-weight:650;letter-spacing:0}
 #entryResultsModal.is-day-brief button.brief-date-picker{display:block;width:auto;max-width:calc(100% - 48px);min-height:28px;margin:0;padding:0;border:0;border-radius:6px;background:transparent;box-shadow:none;color:#182e3c;font-family:inherit;font-size:16px;font-weight:650;line-height:1.45;letter-spacing:0;text-align:left;white-space:normal;touch-action:manipulation}.brief-date-picker:before,.brief-date-picker:after{display:none!important}
 .brief-year-counters{display:flex;justify-content:flex-end;align-items:baseline;flex-wrap:wrap;gap:7px;margin-top:10px;padding:0;border:0;font-size:14px;line-height:1.45;font-weight:400;color:#52616e;font-variant-numeric:tabular-nums}.brief-year-counter{display:inline;min-width:0;white-space:nowrap}.brief-year-counter strong{display:inline;font-size:inherit;line-height:inherit;font-weight:650;color:#203340}.brief-icon{display:inline-flex;flex:none;width:20px;height:20px}.brief-icon svg{display:block;width:100%;height:100%}
 #entryResultsModal.is-day-brief .day-card-footer{grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;padding:11px 16px 13px}
 #entryResultsModal.is-day-brief button.day-card-arrow{display:grid;place-items:center;width:44px;min-height:46px;height:46px;margin:0;padding:5px;border:1px solid #d7dfe6;border-radius:14px;background:#fff;color:#075caa;box-shadow:none;font-family:inherit;font-size:28px;line-height:1;touch-action:manipulation}.day-card-arrow:before,.day-card-arrow:after{display:none!important}
 .brief-day-announcement{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 #entryResultsModal.is-day-brief .brief-yaga-choice button{margin:0;border:1px solid #b6c9d9;background:#f5f9fd;color:#075caa;font-size:16px}.brief-yaga-choice .day-brief-status{margin-top:8px}
 #entryResultsModal.is-day-brief .brief-calendar-info{padding:16px!important;border:1px solid #ccd8e1;border-radius:13px;background:#fafcfe;color:#182e3c}.brief-calendar-info h3{margin:14px 0 10px;font-size:16px;line-height:1.4;font-weight:750}.brief-calendar-info ul{list-style:none;padding:0;margin:0}.brief-calendar-info li{position:relative;padding-left:18px;margin:0 0 10px;font-size:15px;line-height:1.45;font-weight:750}.brief-calendar-info li:last-child{margin-bottom:0}.brief-calendar-info li:before{content:'';position:absolute;left:0;top:8px;width:7px;height:7px;border-radius:50%;background:#075caa}
 .brief-plan{padding-bottom:23px;border-bottom:1px solid #d0d8de;color:#182e3c}.brief-plan-heading{display:flex;align-items:baseline;justify-content:space-between;gap:12px}.brief-plan-heading h3{margin:0;font-size:20px;font-weight:750;line-height:1.4}
 #entryResultsModal.is-day-brief button.brief-plan-count{display:inline-flex;align-items:center;gap:7px;width:auto;min-height:44px;margin:-10px 0;padding:0;border:0;border-radius:0;box-shadow:none;background:transparent;color:#344956;font-size:16px;font-weight:650;text-align:right;white-space:nowrap}.brief-plan-count .day-brief-count-arrow{font-size:22px}.brief-plan-count:before,.brief-plan-count:after{display:none!important}
 .brief-event-list{margin-top:22px}.brief-event-row{position:relative}.brief-event-row:before{content:'';position:absolute;left:58px;top:0;height:11px;width:2px;background:#b38329}.brief-event-row.has-transfer:before{top:11px;bottom:0;height:auto}.brief-event-row:last-child:first-child:before{display:none}.brief-event-row:after{content:'';position:absolute;left:55px;top:9px;width:7px;height:7px;border-radius:50%;background:#627482}
 #entryResultsModal.is-day-brief button.brief-event{display:grid;grid-template-columns:50px minmax(0,1fr);gap:18px;width:100%;min-height:44px;margin:0;padding:0;border:0;border-radius:0;background:transparent!important;box-shadow:none;color:#182e3c;font-family:inherit;text-align:left;line-height:1.4;white-space:normal;touch-action:manipulation}.brief-event:before,.brief-event:after{display:none!important}.brief-event-time{font-size:18px;font-weight:750;font-variant-numeric:tabular-nums}.brief-event-time.is-all-day{font-size:12px;line-height:1.4}.brief-event-content{display:block;min-width:0}.brief-event-line{display:flex;align-items:baseline;justify-content:flex-start;gap:8px}.brief-event-name{min-width:0;flex:0 1 auto;font-size:17px;font-weight:750;overflow-wrap:anywhere}.brief-duration{display:inline-flex;align-items:center;gap:4px;flex:none;color:#3f5260;font-size:14px;font-weight:650;white-space:nowrap}.brief-duration .brief-icon{width:14px;height:14px}.brief-event-place{display:block;margin-top:5px;color:#182e3c;font-size:15px;font-weight:400;line-height:1.5}.brief-empty{margin:14px 0 0;font-size:22px;font-weight:650;line-height:1.4}
 .brief-transfer{margin-left:58px;padding:17px 0 19px 12px;border-left:2px solid #b38329}.brief-transfer.is-current{margin-top:0}.brief-travel-card{padding:10px;border:1.5px solid #b38329;border-radius:11px;background:#fffbf2;color:#182e3c}.brief-travel-card p{margin:4px 0 0;font-size:14px;line-height:1.5;white-space:nowrap}.brief-travel-card p:first-child{margin-top:0;color:#78500b;font-weight:750}.brief-travel-card.is-cross-day p{white-space:normal}.brief-travel-note{margin:9px 0 0;font-size:13px;line-height:1.5;color:#3b4f5e}
 .brief-weather-card{border:1px solid #96b8d5;border-radius:13px;overflow:hidden;background:#f2f7fd;color:#182e3c}.brief-weather-heading{padding:10px 14px;background:#075caa;color:#fff}.brief-weather-heading h3{margin:0;font-size:18px;line-height:1.4;color:#fff}.brief-weather-body{padding:14px}.brief-weather-main{display:flex;align-items:center;gap:13px}.brief-weather-main .okti-weather-icon{width:64px;height:64px;flex:none}.brief-weather-main .brief-weather-value{margin:0;font-size:32px;line-height:1.1;letter-spacing:-.9px;color:#064a8a;font-weight:750}.brief-weather-condition{margin:3px 0 0;font-size:15px;line-height:1.5;font-weight:600}.brief-weather-apparent{margin:10px 0 0;font-size:15px;line-height:1.5}.brief-weather-rain{padding-top:10px;margin-top:10px;border-top:1px solid #b9cfe0}.brief-weather-rain-row{display:flex;align-items:center;gap:10px}.brief-weather-rain-row+.brief-weather-rain-row{margin-top:12px}.brief-weather-rain-row .okti-weather-icon{width:36px;height:36px;flex:none}.brief-weather-rain-row p{margin:0;font-size:15px;line-height:1.5}.brief-weather-trend{margin:8px 0 0;font-size:14px;line-height:1.5}
 #entryResultsModal.is-day-brief[data-brief-layout=day] .day-brief-intro{font-size:17px;line-height:1.55}.brief-plan-limit{margin:16px 0 0}.brief-plan-limit h3{font-size:16px}.brief-plan-limit p{font-size:15px;line-height:1.5}.brief-plan-limit .day-brief-read{font-size:14px;min-height:44px;margin-top:10px}
 @media(max-width:360px){#entryResultsModal.is-day-brief[data-brief-layout=day] #entryResults{padding:15px 18px 24px}.brief-date-header{padding-left:18px;padding-right:18px}.brief-year-counters{gap:6px;font-size:14px}.brief-travel-card{padding:8px}.brief-travel-card p{font-size:13px}}
 `;document.head.append(layoutStyle);
 const ongoingStyle=document.createElement('style');ongoingStyle.textContent=`
 #entryResultsModal.is-day-brief .brief-event-name{color:#182e3c!important;-webkit-text-fill-color:#182e3c!important}
 #entryResultsModal.is-day-brief .brief-event-time{color:#182e3c;-webkit-text-fill-color:#182e3c}
 #entryResultsModal.is-day-brief .brief-event-row.is-ongoing button.brief-event{position:relative;padding-top:34px}
 #entryResultsModal.is-day-brief .brief-event-row.is-ongoing .brief-event-time{color:#066535;-webkit-text-fill-color:#066535}
 #entryResultsModal.is-day-brief .brief-ongoing-label{position:absolute;top:0;left:68px;display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:16px;background:#066535;color:#fff;-webkit-text-fill-color:#fff;font-size:12px;font-weight:800;line-height:1.4;letter-spacing:.2px;white-space:nowrap}
 #entryResultsModal.is-day-brief .brief-ongoing-label[hidden]{display:none}.brief-ongoing-label .brief-icon{width:14px;height:14px}
 .brief-event-row.is-ongoing:before{height:45px}.brief-event-row.is-ongoing.has-transfer:before{top:45px;height:auto}
 .brief-transfer+.brief-event-row.is-ongoing:before{display:block;top:0;height:45px}.brief-transfer+.brief-event-row.is-ongoing.has-transfer:before{height:auto;bottom:0}
 .brief-event-row.is-ongoing:after{left:53px;top:41px;width:11px;height:11px;z-index:2;background:radial-gradient(circle at 35% 28%,#16ae5a,#078644 65%,#05612f);box-shadow:0 0 0 4px #20ad5930;animation:brief-ongoing-shimmer 2.8s ease-in-out infinite}
 .brief-event-pulse{display:none;position:absolute;z-index:1;top:39px;left:51px;width:15px;height:15px;box-sizing:border-box;border:1.5px solid #0d9f52;border-radius:50%;box-shadow:0 0 7px #23b56838;opacity:0;pointer-events:none;animation:brief-ongoing-ring 2.8s cubic-bezier(.2,.55,.35,1) infinite}
 .brief-event-row.is-ongoing .brief-event-pulse{display:block}.brief-event-pulse.is-second{animation-delay:1.4s}
 .brief-motion-paused .brief-event-pulse,.brief-motion-paused .brief-event-row.is-ongoing:after{animation-play-state:paused}
 @keyframes brief-ongoing-ring{0%{transform:scale(.65);opacity:0}15%{opacity:.5}75%,100%{transform:scale(1.9);opacity:0}}
 @keyframes brief-ongoing-shimmer{0%,100%{filter:brightness(1);box-shadow:0 0 0 4px #20ad5930}50%{filter:brightness(1.16);box-shadow:0 0 0 5px #20ad5938,0 0 9px #20ad5920}}
 @media(prefers-reduced-motion:reduce){.brief-event-row.is-ongoing:after{animation:none}.brief-event-row.is-ongoing .brief-event-pulse{display:none;animation:none}}
 `;document.head.append(ongoingStyle);
 const settingStyle=document.createElement('style');settingStyle.textContent=`
 #briefSummarySettings p{font-size:14px;line-height:1.55;color:var(--okti-muted-ink,#455664)}#briefSummarySettings .brief-yaga-toggle{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:16px 0;margin:12px 0;border-top:1px solid #e2e8e6;border-bottom:1px solid #e2e8e6;color:#2d454b;cursor:pointer;-webkit-tap-highlight-color:transparent}#briefSummarySettings .brief-yaga-label{display:block;font-size:16px;line-height:1.45;font-weight:650}#briefSummarySettings .brief-yaga-description{display:block;font-size:13px;line-height:1.5;color:var(--okti-muted-ink,#455664);font-weight:400;margin-top:5px}#briefYagaEnabled{appearance:none;-webkit-appearance:none;position:relative;flex:none;width:50px;height:30px;min-height:30px;margin:0;padding:0;border:1px solid #aab9b5;border-radius:18px;background:#d7dfdc;box-shadow:none;cursor:pointer;transition:background .18s,border-color .18s}#briefYagaEnabled:before{content:'';position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 4px #27443630;transition:transform .18s}#briefYagaEnabled:checked{background:#4c7e6e;border-color:#4c7e6e}#briefYagaEnabled:checked:before{transform:translateX(20px)}#briefYagaEnabled:focus-visible{outline:3px solid #76a798;outline-offset:4px}#briefSummarySettings #briefYagaStatus{font-size:13px;min-height:20px;margin:0 0 16px}@media(prefers-reduced-motion:reduce){#briefYagaEnabled,#briefYagaEnabled:before{transition:none}}
 `;document.head.append(settingStyle);
 const travelSettingStyle=document.createElement('style');travelSettingStyle.textContent=`
 #travelSettings p{font-size:14px;line-height:1.55;color:#4a606d}#travelSettings .travel-buffer-label{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:16px;font-weight:700;color:#182e3c}#travelBufferValue{color:#075caa;white-space:nowrap}#travelBufferMinutes{display:block;width:100%;height:44px;min-height:44px;padding:0;margin:8px 0 0;border:0;border-radius:0;background:transparent;box-shadow:none;accent-color:#075caa;cursor:pointer}#travelBufferMinutes:focus-visible{outline:3px solid #075caa;outline-offset:3px}#travelSettings .travel-buffer-ticks{display:flex;justify-content:space-between;font-size:14px;color:#182e3c;padding:0 4px}#travelBufferStatus:empty{display:none}
 `;document.head.append(travelSettingStyle);
 function installTravelSetting(){
  const host=document.querySelector('#phoneSettingsModal .phone-settings');if(!host)return;
  const box=document.createElement('section');box.id='travelSettings';box.className='card';box.innerHTML='<h2>Dojazdy</h2><label class="travel-buffer-label" for="travelBufferMinutes"><span id="travelBufferLabel">Zapas na dojazd</span><output id="travelBufferValue" for="travelBufferMinutes">10 min</output></label><input id="travelBufferMinutes" type="range" min="5" max="15" step="5" value="10" aria-labelledby="travelBufferLabel" aria-describedby="travelBufferDescription travelBufferStatus"><div class="travel-buffer-ticks" aria-hidden="true"><span>5 min</span><span>10 min</span><span>15 min</span></div><p id="travelBufferDescription">Dodajemy ten zapas do szacowanego czasu przejazdu. Godzina wyjazdu na karcie i w głosie uwzględnia ten sam zapas.</p><p id="travelBufferStatus" role="status"></p>';
  host.prepend(box);syncTravelSetting();const input=document.getElementById('travelBufferMinutes'),status=document.getElementById('travelBufferStatus');
  input.oninput=()=>syncTravelSetting(Number(input.value));input.onchange=()=>{try{setTravelBuffer(input.value);status.textContent=''}catch(_){syncTravelSetting();status.textContent='Nie udało się zapisać zapasu. Spróbuj ponownie.'}};
 }
 function installYagaSetting(){
  const host=document.querySelector('#phoneSettingsModal .phone-settings');if(!host)return;
  const box=document.createElement('section');box.id='briefSummarySettings';box.className='card';box.innerHTML='<h2>Podsumowanie dnia</h2><p>Plan dnia i dojazdy są zawsze częścią podsumowania.</p><label class="brief-yaga-toggle" for="briefYagaEnabled"><span><span class="brief-yaga-label" id="briefYagaLabel">Inspiracje z Księgi Yagi</span><span class="brief-yaga-description" id="briefYagaDescription">Astrologia, dni biodynamiczne, tradycje i wskazówki autorki.</span></span><input id="briefYagaEnabled" type="checkbox" role="switch" aria-labelledby="briefYagaLabel" aria-describedby="briefYagaDescription briefYagaStatus"></label><p id="briefYagaStatus" role="status"></p>';
  host.prepend(box);syncYagaSetting();
  document.getElementById('briefYagaEnabled').onchange=event=>{try{setYagaEnabled(event.target.checked)}catch(_){syncYagaSetting();document.getElementById('briefYagaStatus').textContent='Nie udało się zapisać ustawienia. Spróbuj ponownie.'}};
 }
 window.addEventListener('storage',event=>{if(event.key===prefix+yagaPreferenceKey||event.key===null)applyYagaPreference();if(event.key===prefix+travelBufferKey||event.key===null)applyTravelBuffer()});
 const fingerprint=()=>JSON.stringify(tasks);
 const owned=state=>current===state&&state.serial===serial&&!modal.classList.contains('hidden')&&(!state.session||voiceDialogues[state.session.channel]===state.session);
 function updateOngoing(state){
  clearTimeout(state.ongoingTimer);state.ongoingTimer=null;if(!owned(state)||state.view!=='brief'||!state.model)return;
  modal.classList.toggle('brief-motion-paused',document.hidden);if(document.hidden)return;
  const now=Date.now(),boundaries=[];
  for(const row of list.querySelectorAll('[data-brief-event]')){
   const start=Number(row.dataset.briefStart),end=Number(row.dataset.briefEnd),timed=state.model.mode!=='review'&&Number.isFinite(start)&&Number.isFinite(end)&&end>start;
   const ongoing=timed&&start<=now&&now<end;row.classList.toggle('is-ongoing',ongoing);row.querySelector('[data-brief-ongoing]').hidden=!ongoing;
   if(timed)for(const boundary of [start,end])if(boundary>now)boundaries.push(boundary);
  }
  if(boundaries.length)state.ongoingTimer=setTimeout(()=>updateOngoing(state),Math.min(60000,Math.max(25,Math.min(...boundaries)-now+25)));
 }
 function stop(state){if(!state)return;const active=state.speechToken;state.speechToken=null;clearTimeout(state.speechStartTimer);clearTimeout(state.speechEndTimer);if(active)try{window.speechSynthesis?.cancel()}catch(_){}state.speaking=false;if(state.readButton){state.readButton.textContent=state.readLabel||'Odczytaj podsumowanie';state.readButton.setAttribute('aria-pressed','false');state.readButton.setAttribute('aria-busy','false')}}
 function removeDayFrame(){modal.querySelector('[data-brief-pinned-header]')?.remove();modal.querySelector('[data-brief-day-status]')?.remove()}
 function cancel({keepFooter=false}={}){serial++;if(current){clearTimeout(current.ongoingTimer);current.ongoingTimer=null;current.dayMotion?.cancel();current.gesture=null;stop(current);current.controller.abort();if(current.view==='day-card')document.getElementById('phoneDateButton')?.setAttribute('aria-expanded','false')}current=null;if(!keepFooter){modal.querySelector('[data-brief-footer]')?.remove();removeDayFrame();delete modal.dataset.briefLayout}modal.classList.remove('is-day-brief');modal.removeAttribute('role');modal.removeAttribute('aria-modal');modal.removeAttribute('aria-labelledby');modal.removeAttribute('aria-describedby')}
 function close(){const state=current,card=modal.querySelector('.action-card');cancel({keepFooter:true});const finish=()=>{if(!current){modal.classList.add('hidden');modal.classList.remove('is-day-brief');modal.querySelector('[data-brief-footer]')?.remove();removeDayFrame();delete modal.dataset.briefLayout;state?.returnFocus?.focus?.({preventScroll:true})}};if(card.animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){modal.classList.add('is-day-brief');const motion=card.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(12px)'}],{duration:150,easing:'ease-in'});motion.onfinish=finish}else finish()}
 function speak(state){
  if(!owned(state)||!state.model||fingerprint()!==state.version||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;
  if(state.speechToken){stop(state);return}
  const text=state.speechText||state.model.narrative?.speech;if(!text){if(state.statusNode)state.statusNode.textContent='Najpierw przygotuj skrót do odczytu.';return;}
  const token=state.speechToken={},finish=message=>{if(state.speechToken!==token)return;stop(state);if(message&&owned(state)&&state.statusNode)state.statusNode.textContent=message};
  try{
   window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='pl-PL';u.rate=1;
   try{const voice=speechSynthesis.getVoices().find(v=>v.lang?.toLowerCase().startsWith('pl'));if(voice)u.voice=voice}catch(_){}
   if(state.readButton){state.readButton.textContent='Zatrzymaj odczyt';state.readButton.setAttribute('aria-busy','true')}
   u.onstart=()=>{if(state.speechToken!==token)return;state.speaking=true;state.voiceStartedAt=Date.now();clearTimeout(state.speechStartTimer);state.readButton?.setAttribute('aria-busy','false');state.readButton?.setAttribute('aria-pressed','true')};
   u.onend=()=>{if(state.speechToken===token&&state.voiceStartedAt)learnVoice(text.trim().split(/\s+/).length,(Date.now()-state.voiceStartedAt)/1000);finish('')};u.onerror=()=>finish('Czytanie nie wystartowało. Dotknij „'+(state.readLabel||'Odczytaj podsumowanie')+'”, aby spróbować ponownie.');
   state.speechStartTimer=setTimeout(()=>finish('Dotknij „'+(state.readLabel||'Odczytaj podsumowanie')+'”, aby uruchomić głos.'),6000);state.speechEndTimer=setTimeout(()=>finish(''),180000);
   // Stay in the native button callback: Safari requires the tap for manual TTS.
   if(speechSynthesis.paused)speechSynthesis.resume?.();speechSynthesis.speak(u);
  }catch(_){finish('Nie udało się uruchomić odczytu. Spróbuj ponownie.')}
 }
 function section(title,lines,warning=false){
  const box=document.createElement('section');box.className='day-brief-section'+(warning?' day-brief-warning':'');const h=document.createElement('h3');h.textContent=title;box.append(h);
  for(const line of lines){const p=document.createElement('p');p.textContent=line;box.append(p)}return box;
 }
 function button(text,handler,primary=false){const b=document.createElement('button');b.type='button';b.className='secondary day-brief-read'+(primary?' day-brief-primary':'');b.textContent=text;b.onclick=handler;return b}
 function icon(kind){
  const paths={clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-14 4h2m4 0h2"/>',hourglass:'<path d="M5 3h14M5 21h14M7 3v4l5 5-5 5v4m10-18v4l-5 5 5 5v4"/>'};
  const span=document.createElement('span');span.className='brief-icon';span.setAttribute('aria-hidden','true');span.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[kind]+'</svg>';return span;
 }
 function dayHeader(model,{chooseDay=null}={}){
  const value=new Date(model.date+'T12:00:00'),calendar=model.calendar||core.calendarContext(model.date),box=document.createElement('header');box.className='brief-date-header';box.dataset.briefDateHeader='';
  box.dataset.briefDate=model.date;const weekday=document.createElement('h3'),date=document.createElement(chooseDay?'button':'p');const day=value.toLocaleDateString('pl-PL',{weekday:'long'});weekday.textContent=day[0].toLocaleUpperCase('pl-PL')+day.slice(1);date.textContent=value.toLocaleDateString('pl-PL',{day:'numeric',month:'long',year:'numeric'});if(chooseDay){date.type='button';date.className='brief-date-picker';date.setAttribute('aria-label','Wybierz inny dzień');date.setAttribute('aria-haspopup','dialog');date.setAttribute('aria-controls','phoneDateModal');date.onclick=chooseDay}box.append(weekday,date);
  const counters=document.createElement('div');counters.className='brief-year-counters';counters.dataset.briefYearCounters='';
  const ordinal=document.createElement('span'),number=document.createElement('strong'),separator=document.createElement('span'),remaining=document.createElement('span');ordinal.className=remaining.className='brief-year-counter';number.textContent=calendar.dayOfYear+'.';ordinal.append(number,document.createTextNode(' dzień roku'));separator.textContent='·';separator.setAttribute('aria-hidden','true');const days=document.createElement('strong');days.textContent=String(calendar.daysRemaining);remaining.append(days,document.createTextNode(' '+(calendar.daysRemaining===1?'dzień':'dni')+' do końca'));counters.append(ordinal,separator,remaining);box.append(counters);return box;
 }
 function mountDayHeader(model,options){modal.querySelector('[data-brief-pinned-header]')?.remove();const header=dayHeader(model,options);header.dataset.briefPinnedHeader='';modal.querySelector('.action-card').insertBefore(header,list);return header}
 function calendarInfo(value){
  const box=document.createElement('section');box.className='day-brief-section brief-calendar-info';box.dataset.briefCalendarInfo='';
  const p=document.createElement('p'),names=document.createElement('strong');names.textContent=value?.namedays||'brak danych dla tej daty';p.dataset.briefNamedays='';p.append(document.createTextNode('Imieniny: '),names);box.append(p);
  if(value?.items?.length){const heading=document.createElement('h3');heading.textContent='Święta i obchody';const ul=document.createElement('ul');ul.dataset.briefHoliday='';for(const item of value.items){const li=document.createElement('li');li.textContent=item.name+(item.country&&item.country!=='PL'?' ('+item.country+')':'');ul.append(li)}box.append(heading,ul)}return box;
 }
 function weatherInfo(model){
  const w=model.weather,box=document.createElement('section');box.className='brief-weather-card';box.dataset.briefWeather='';const heading=document.createElement('div'),title=document.createElement('h3'),body=document.createElement('div');heading.className='brief-weather-heading';title.textContent='Pogoda';heading.append(title);body.className='brief-weather-body';box.append(heading,body);
  if(!Array.isArray(w.rainPeriods)){const p=document.createElement('p');p.textContent=w.text;body.append(p);return box}
  const range=(a,b)=>a===b?a+'°C':a+'–'+b+'°C',art=(kind,day)=>{const a=document.createElement('span');a.className='okti-weather-icon';a.setAttribute('aria-hidden','true');if(typeof plannerWeatherArtwork==='function')a.innerHTML=plannerWeatherArtwork(kind,day);return a};
  const main=document.createElement('div'),values=document.createElement('div'),temperature=document.createElement('p');main.className='brief-weather-main';main.dataset.briefWeatherSky='';temperature.className='brief-weather-value';temperature.dataset.briefWeatherTemperature='';temperature.textContent=range(w.temperatureMin,w.temperatureMax);temperature.setAttribute('aria-label',(w.period==='day'?'W ciągu dnia: ':w.period==='night'?'W nocy: ':'Wieczorem: ')+temperature.textContent);values.append(temperature);
  if(w.condition){main.append(art(w.condition.kind,w.period==='day'));const p=document.createElement('p');p.className='brief-weather-condition';p.textContent=w.condition.label;values.append(p)}main.append(values);body.append(main);
  const apparent=document.createElement('p');apparent.className='brief-weather-apparent';apparent.dataset.briefWeatherApparent='';apparent.textContent='Odczuwalna: '+(Number.isFinite(w.apparentMin)&&Number.isFinite(w.apparentMax)?range(w.apparentMin,w.apparentMax):'brak danych');body.append(apparent);
  if(w.trendText){const p=document.createElement('p');p.className='brief-weather-trend';p.textContent=w.trendText;body.append(p)}
  if(w.rainPeriods.length||!w.precipitationKnown){const rain=document.createElement('div');rain.className='brief-weather-rain';rain.dataset.briefWeatherRain='';for(const period of w.rainPeriods){const row=document.createElement('div'),p=document.createElement('p');row.className='brief-weather-rain-row';p.textContent=period.label;row.append(art(({snow:'snow',sleet:'sleet',storm:'storm',drizzle:'drizzle'})[period.kind]||'rain',true),p);rain.append(row)}if(!w.precipitationKnown&&!w.rainPeriods.length){const p=document.createElement('p');p.textContent='Brak danych o opadach.';rain.append(p)}body.append(rain)}
  if(w.wind){const p=document.createElement('p');p.className='brief-weather-trend';p.textContent='Wiatr do '+w.wind.kph+' km/h.';body.append(p)}return box;
 }
 function unavailableWeather(state){
  const model=state.model,box=section('Pogoda',[model.weatherIssue||(model.weatherEnabled?'Nie mam aktualnej prognozy dla tego dnia.':'Pogoda jest wyłączona. Możesz ją włączyć, aby dodać prognozę do podsumowania.')]);box.dataset.briefWeatherUnavailable='';
  const label=model.weatherEnabled?'Odśwież pogodę':'Włącz pogodę',retry=button(label,async()=>{
   if(!owned(state)||fingerprint()!==state.version)return;retry.disabled=true;retry.textContent='Sprawdzam pogodę…';
   const beforeFix=OktiLocalWeather.snapshot().place?.fixId;
   try{if(OktiLocalWeather.snapshot().enabled)await OktiLocalWeather.refresh(true,{freshGPS:true});else await OktiLocalWeather.enable();const afterFix=OktiLocalWeather.snapshot().place?.fixId;if(owned(state)&&fingerprint()===state.version)return show(state.action,state.session,{speak:false,refreshWeather:false,gpsFixId:afterFix!==beforeFix?afterFix:null});}
   catch(_){if(owned(state)){box.querySelector('p').textContent='Nie udało się odświeżyć pogody. Spróbuj ponownie.';retry.disabled=false;retry.textContent=label}}
  });retry.dataset.briefWeatherRetry='';box.append(retry);return box;
 }
 function decorate(layout='default'){modal.classList.add('is-day-brief');modal.dataset.briefLayout=layout;modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','entryResultsTitle')}
 function meetings(state){
  if(!owned(state)||fingerprint()!==state.version)return;
  if(state.model.records.length===1)return openBriefRecord(state,state.model.records[0]);
  showEntryResults(state.model.records,'Spotkania · '+new Date(state.model.date+'T12:00:00').toLocaleDateString('pl-PL'));
  state.serial=serial;state.controller=new AbortController();state.view='events';current=state;decorate();
  list.prepend(button('Wróć do podsumowania',()=>{if(owned(state))render(state)}));
 }
 async function freshDevicePosition(){
  return new Promise((resolve,reject)=>{if(!navigator.geolocation)return reject(Error('Przeglądarka nie udostępnia lokalizacji.'));navigator.geolocation.getCurrentPosition(p=>resolve({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy,checkedAt:Date.now(),fixId:'brief-'+Date.now()+'-'+serial}),e=>reject(Error(e.code===1?'Telefon nie udostępnił lokalizacji. Sprawdź zgodę dla Okti w ustawieniach przeglądarki.':'Nie udało się odświeżyć lokalizacji. Spróbuj ponownie.')),{enableHighAccuracy:true,maximumAge:0,timeout:12000})});
 }
 async function locationAlreadyAllowed(){
  const status=window.OktiPermissions?.getState().location;if(['skipped','denied'].includes(status))return false;if(status==='ready')return true;
  try{return (await navigator.permissions?.query({name:'geolocation'}))?.state==='granted'}catch(_){return false}
 }
 function openBriefRecord(state,record){
  if(!owned(state)||fingerprint()!==state.version)return;
  const matches=tasks.filter(item=>item.id===record.item.id);if(matches.length!==1||JSON.stringify(matches[0])!==JSON.stringify(record.item))return;
  cancel();modal.classList.add('hidden');if(activeIdea)closeIdeaActions();showView('day');selected=new Date(record.item.date+'T12:00:00');document.getElementById('date').value=record.item.date;renderAll();openEventActions(matches[0]);
 }
 function routeCard(leg,model){
  const wrap=document.createElement('div');wrap.className='brief-transfer'+(leg.current?' is-current':'');wrap.dataset.briefRoute='';if(leg.current)wrap.dataset.briefTravel='';const card=document.createElement('div');card.className='brief-travel-card';const title=document.createElement('p');
  const known=Number.isFinite(leg.route?.minutes)&&leg.route.minutes>=0,mins=known?Math.ceil(leg.route.minutes):null;title.textContent=known?'Dojazd · ok. '+mins+' min':'Dojazd · czas nieustalony';card.append(title);
  const unknownEnd=!leg.current&&!core.interval(leg.from)?.hasEnd;
  if(known&&!unknownEnd&&Number.isFinite(leg.leaveAt)){const at=leg.leaveAt,day=core.dayKey(new Date(at)),p=document.createElement('p');p.dataset.briefDeparture='';p.textContent='Wyjazd o '+core.clock(new Date(at))+(day!==model.date?' ('+new Date(at).toLocaleDateString('pl-PL',{day:'numeric',month:'numeric'})+')':'');if(day!==model.date)card.classList.add('is-cross-day');card.append(p)}
  wrap.append(card);if(leg.current&&model.mode==='plan'){const note=document.createElement('p');note.className='brief-travel-note';note.textContent='Szacunek z obecnego miejsca — jeśli stąd będziesz ruszać tego dnia.';wrap.append(note)}return wrap;
 }
 function planInfo(state,brief){
  const model=state.model,records=model.records,n=records.length,box=document.createElement('section');box.className='brief-plan';box.dataset.briefPlan='';const heading=document.createElement('div'),title=document.createElement('h3');heading.className='brief-plan-heading';title.textContent=model.mode==='review'?'Zapisany plan':'Plan dnia';heading.append(title);box.append(heading);
  if(!n){const p=document.createElement('p');p.className='brief-empty';p.dataset.briefEmpty='';p.textContent=brief.countText;box.append(p);return box}
  const count=document.createElement('button');count.type='button';count.className='brief-plan-count';count.dataset.briefCount='';count.dataset.briefEvents='';count.textContent=n+' '+(n===1?'spotkanie':n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?'spotkania':'spotkań');count.setAttribute('aria-label',brief.countText+(n===1?' Przejdź do spotkania.':' Zobacz spotkania.'));count.onclick=()=>meetings(state);const arrow=document.createElement('span');arrow.className='day-brief-count-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='›';count.append(arrow);heading.append(count);
  const flow=document.createElement('div');flow.className='brief-event-list';const legs=model.travel?.legs||[];
  for(const record of records){
   const currentLeg=legs.find(l=>l.current&&l.to.id===record.item.id),between=legs.find(l=>!l.current&&l.to.id===record.item.id),leg=currentLeg||between;
   if(leg&&(!leg.current||Number.isFinite(leg.route?.minutes)))flow.append(routeCard(leg,model));
   const row=document.createElement('div');row.className='brief-event-row';row.dataset.briefEvent='';if(n===1)row.dataset.briefSingle='';if(!record.allDay&&record.hasEnd){row.dataset.briefStart=record.start;row.dataset.briefEnd=record.end}const b=document.createElement('button');b.type='button';b.className='brief-event';b.onclick=()=>openBriefRecord(state,record);
   const label=document.createElement('span');label.className='brief-ongoing-label';label.dataset.briefOngoing='';label.hidden=true;label.append(icon('clock'),document.createTextNode('TRWA TERAZ'));b.append(label);
   for(const second of [false,true]){const pulse=document.createElement('span');pulse.className='brief-event-pulse'+(second?' is-second':'');pulse.setAttribute('aria-hidden','true');row.append(pulse)}
   const time=document.createElement('span');time.className='brief-event-time'+(record.allDay?' is-all-day':'');time.textContent=record.allDay?'Cały dzień':core.clock(new Date(record.start));
   const content=document.createElement('span'),line=document.createElement('span'),name=document.createElement('span');content.className='brief-event-content';line.className='brief-event-line';name.className='brief-event-name';name.textContent=record.title;line.append(name);
   if(!record.allDay&&record.hasEnd){const duration=document.createElement('span');duration.className='brief-duration';const minutes=Math.round((record.end-record.start)/60000);duration.setAttribute('aria-label','Czas trwania: '+minutes+' minut');duration.append(icon('clock'),document.createTextNode(minutes+' min'));line.append(duration)}content.append(line);
   const place=core.location(record.item),meta=[!record.allDay&&core.dayKey(new Date(record.start))!==model.date?'Od '+new Date(record.start).toLocaleDateString('pl-PL',{day:'numeric',month:'long'}):null,place].filter(Boolean);if(meta.length){const p=document.createElement('span');p.className='brief-event-place';p.textContent=meta.join(' · ');content.append(p)}
   b.append(time,content);row.append(b);flow.append(row);
  }
  for(const row of flow.querySelectorAll('.brief-event-row'))if(row.nextElementSibling?.classList.contains('brief-transfer'))row.classList.add('has-transfer');box.append(flow);
  const currentRoute=legs.find(l=>l.current);if(!Number.isFinite(currentRoute?.route?.minutes)){const missing=travelStatus(state);if(missing){missing.classList.add('brief-plan-limit');box.append(missing)}}
  return box;
 }
 function travelStatus(state){
  const model=state.model,next=model.records.find(r=>!r.allDay&&r.status==='upcoming'&&r.start>+model.now);if(!next||model.mode==='review')return null;
  const currentRoute=model.travel?.legs?.find(l=>l.current),known=Number.isFinite(currentRoute?.route?.minutes),box=section('Dojazd do najbliższego spotkania',[]);box.dataset.briefTravel='';
  if(model.gpsUpdated){const p=document.createElement('p');p.dataset.briefGPS='';p.className='day-brief-status';p.textContent='Pozycja GPS odświeżona · '+new Date(model.place.checkedAt).toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'});box.append(p)}
  if(known){const p=document.createElement('p');p.textContent=next.title+' · około '+Math.ceil(currentRoute.route.minutes)+' min '+({drive:'samochodem',walk:'pieszo',bicycle:'rowerem',transit:'komunikacją'}[currentRoute.mode]||'');box.append(p);if(currentRoute.leaveAt){const leave=document.createElement('p');leave.className='day-brief-status';leave.textContent='Wyjazd o '+new Date(currentRoute.leaveAt).toLocaleTimeString('pl-PL',{hour:'2-digit',minute:'2-digit'})+(currentRoute.bufferMinutes?' · '+currentRoute.bufferMinutes+' min zapasu':'');box.append(leave)}if(model.mode==='plan'){const assumption=document.createElement('p');assumption.className='day-brief-status';assumption.textContent='Szacunek z obecnego miejsca — jeśli stąd będziesz ruszać tego dnia.';box.append(assumption)}}
  else{const p=document.createElement('p');p.textContent=!core.location(next.item)?'Dodaj adres spotkania „'+next.title+'”, aby sprawdzić dojazd.':model.gpsUpdated?'Nie udało się ustalić czasu dojazdu do „'+next.title+'”.':model.gpsIssue||'Udostępnij aktualne położenie, aby sprawdzić dojazd do „'+next.title+'”.';box.append(p);if(core.location(next.item))box.append(button(model.gpsUpdated?'Sprawdź dojazd ponownie':'Sprawdź położenie i dojazd',()=>owned(state)?show(state.action,state.session,{speak:false,requestLocation:true}):null))}
  return box;
 }
 function render(state,{focus=false}={}){
  const model=state.model,brief=core.summary(model,{allWarnings:state.showAllWarnings}),scroll=list.scrollTop;model.displayWarnings=brief.visibleWarnings;state.view='brief';
  showEntryResults([],model.title,'',true);decorate('day');list.replaceChildren();
  const meta=document.getElementById('entryResultsCount'),date=document.createElement('span'),year=document.createElement('span'),calendar=model.calendar||core.calendarContext(model.date);date.className='day-brief-date';date.textContent=new Date(model.date+'T12:00:00').toLocaleDateString('pl-PL',{weekday:'long',day:'numeric',month:'long',year:'numeric'});year.className='day-brief-year';year.dataset.briefCalendar='';year.textContent=calendar.dayOfYear+'. dzień roku. Do końca roku '+(calendar.daysRemaining===1?'został 1 dzień.':'zostało '+calendar.daysRemaining+' dni.');meta.replaceChildren(date,year);
  mountDayHeader(model);list.append(calendarInfo(model.dayInfo||window.OktiCalendarDay?.get(model.date,model.holidays,tasks)),planInfo(state,brief));
  if(model.weather?.available&&!model.weather.stale)list.append(weatherInfo(model));
  else if(model.mode!=='review')list.append(unavailableWeather(state));
  if(brief.visibleWarnings.length){const lines=[...new Set(brief.visibleWarnings.map(w=>{const id='warning-'+brief.warnings.indexOf(w);return model.narrative?.insights?.find(s=>s.factIds.includes(id))?.text||w.text}).filter(Boolean))];if(lines.length){const box=section('Zwróć uwagę',lines,true);box.dataset.briefWarnings='';list.append(box)}}
  if(brief.moreCount){const more=button('Pokaż pozostałe ostrzeżenia ('+brief.moreCount+')',()=>{if(owned(state)){state.showAllWarnings=true;render(state);window.OktiBriefLinks?.remember(model,state.session)}});more.dataset.briefMore='';list.append(more)}
  if(model.presentation?.includeYaga&&model.inspiration?.date===model.date){const box=window.OktiYagaCard?OktiYagaCard.render(model.inspiration,{expanded:!!state.yagaExpanded,onToggle:open=>{state.yagaExpanded=open},animateOrnament:!state.yagaOrnamentShown}):section('Z Księgi Yagi',[]);state.yagaOrnamentShown=true;box.dataset.briefInspiration='';box.dataset.briefInspirationDate=model.date;list.append(box)}
  modal.querySelector('[data-brief-footer]')?.remove();const footer=document.createElement('div');footer.className='day-brief-footer';footer.dataset.briefFooter='';
  state.readButton=button(state.speechToken?'Zatrzymaj odczyt':model.narrative?.speech?'Odczytaj podsumowanie':'Ponów analizę',async()=>{if(model.narrative?.speech)return speak(state);if(!owned(state)||state.analyzing)return;state.analyzing=true;render(state);try{await analyze(state);state.aiError=''}catch(_){state.aiError='Nie udało się przygotować opisu AI. Spróbuj ponownie.'}finally{state.analyzing=false;if(owned(state))render(state)}},true);state.readButton.disabled=state.analyzing&&!model.narrative?.speech;state.readButton.setAttribute('aria-pressed',String(!!state.speaking));state.readButton.setAttribute('aria-busy',String(!!state.speechToken&&!state.speaking));footer.append(state.readButton);
  const status=state.statusNode=document.createElement('p');status.className='day-brief-status';status.dataset.briefStatus='';status.setAttribute('role','status');status.textContent=state.analyzing?'Chwilę, układam podsumowanie…':state.aiError?'Opis AI jest chwilowo niedostępny. Możesz ponowić analizę.':'';footer.append(status);modal.querySelector('.action-card').append(footer);
  const sources=document.createElement('details');sources.className='day-brief-sources';const summary=document.createElement('summary');summary.textContent='Źródła i dostępność danych';sources.append(summary);
  const notes=[...(model.travel?.notes||[])];if(state.aiError)notes.push(state.aiError);
  if(!model.place)notes.push('Brak aktualnej lokalizacji.');
  if(model.mode!=='review'&&!model.weather?.available)notes.push('Brak aktualnej prognozy dla tego dnia.');
  if(model.weather?.stale)notes.push('Zapisana prognoza jest nieaktualna.');
  if(!model.holidays?.available)notes.push('Nie potwierdzono lokalnych świąt.');
  if(model.holidays?.regionalUnknown)notes.push('Nie ustalono regionu: uwzględniono tylko święta ogólnokrajowe.');
  if(model.mode==='plan'&&model.place)notes.push('Pogoda i święta dotyczą ostatniej znanej lokalizacji, bez potwierdzenia miejsca pobytu tego dnia.');
  for(const text of [...new Set(notes)]){const p=document.createElement('p');p.textContent=text;sources.append(p)}
  for(const [label,url,show] of [['Pogoda: Open-Meteo','https://open-meteo.com/',model.weather?.available],['Święta: Nager.Date',model.holidays?.source,model.holidays?.available],['Trasy: Google Maps','https://maps.google.com/',model.travel?.legs?.some(l=>l.route)]])if(show){const p=document.createElement('p'),a=document.createElement('a');a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';p.append(a);sources.append(p)}
  for(const url of model.dayInfo?.sources||[])if(/^https:\/\//.test(url)){const p=document.createElement('p'),a=document.createElement('a');a.href=url;a.textContent='Kalendarz: '+new URL(url).hostname;a.target='_blank';a.rel='noopener noreferrer';p.append(a);sources.append(p)}
  list.append(sources);updateOngoing(state);list.scrollTop=focus?0:scroll;
  if(focus){modal.querySelector('h2').tabIndex=-1;modal.querySelector('h2').focus({preventScroll:true})}
 }
 async function analyze(state){
  const model=state.model,context=narrator.context(model,core.summary(model));
  const info=await getApiInfo();if(!owned(state))return;
  if(!info.conversationFeatures?.includes('day-brief-narrative-v1')){state.aiError='Podsumowanie na podstawie danych · serwer AI czeka na aktualizację.';return}
  const timer=setTimeout(()=>state.controller.abort(),22000);
  try{const result=await plannerApiRequest('/briefing',{method:'POST',headers:{'Content-Type':'application/json'},signal:state.controller.signal,body:JSON.stringify({context})});if(!owned(state))return;model.narrative=narrator.validate(result.narrative,context);model.narrativeEventIds=[...new Set([...model.narrative.spoken,...model.narrative.insights,...(model.narrative.intro?[model.narrative.intro]:[])].flatMap(s=>s.factIds).filter(id=>/^event-\d+$/.test(id)).map(id=>model.records[Number(id.slice(6))]?.item.id).filter(id=>id!=null))]}
  finally{clearTimeout(timer)}
 }
 async function show(action,session=null,{speak:read=!!session&&session.inputSource==='audio',refreshWeather=true,gpsFixId=null,requestLocation=false}={}){
  const spec=core.target(action,new Date()),returnFocus=document.activeElement;
  if(session){if(JSON.stringify(voiceDialogueCurrent(session.channel,session.id))!==session.snapshot)return null;if(voiceDialogues[session.channel]&&voiceDialogues[session.channel]!==session)return null;voiceDialogues[session.channel]=session}
  cancel();showEntryResults([],spec.title,'Sprawdzam plan i dojazdy…',true);decorate();
  const state=current={serial,session,action,speaking:false,model:null,controller:new AbortController(),version:fingerprint(),returnFocus,view:'brief'};
  const card=modal.querySelector('.action-card');if(card.animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)card.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:230,easing:'cubic-bezier(.2,.7,.2,1)'});
  const routeAdapter=window.OktiTravelRoutes,started=new Date(),initialRecords=core.events(tasks,spec.date,started,spec.mode),firstFuture=initialRecords.find(r=>!r.allDay&&r.status==='upcoming'&&r.start>+started),needsGPS=spec.mode!=='review'&&!!firstFuture&&!!core.location(firstFuture.item),fixBefore=OktiLocalWeather.snapshot().place?.fixId;
  try{
   if(refreshWeather&&spec.mode!=='review'&&OktiLocalWeather.snapshot().enabled)await OktiLocalWeather.refresh(needsGPS,{freshGPS:needsGPS});
   if(!owned(state))return null;let deviceFix=null,gpsIssue='';if(needsGPS&&!OktiLocalWeather.snapshot().enabled){if(requestLocation||await locationAlreadyAllowed()){try{deviceFix=await freshDevicePosition()}catch(error){gpsIssue=error.message}}}
   if(!owned(state))return null;
   if(fingerprint()!==state.version)throw Error('Plan zmienił się podczas sprawdzania. Poproś o podsumowanie ponownie.');
   let now=new Date();if(spec.mode==='remaining'&&core.dayKey(now)!==spec.date)throw Error('Zmienił się dzień. Poproś o aktualne podsumowanie.');
   let records=core.events(tasks,spec.date,now,spec.mode),journey=null;
   const saved=OktiLocalWeather.snapshot(),fresh=saved.enabled&&saved.place&&Number.isFinite(saved.place.checkedAt)&&+now-saved.place.checkedAt>=0&&+now-saved.place.checkedAt<15*60000;
   const place=deviceFix||(spec.mode!=='review'&&fresh?saved.place:null),gpsUpdated=!!needsGPS&&place?.fixId!=null&&(place.fixId!==fixBefore||place.fixId===gpsFixId);
   const requestedRoutes=new Map(),routeKey=(a,b,mode)=>JSON.stringify([a.id,a.location,b.id,core.location(b),mode]);
   const travelOptions={now,mode:spec.mode,bufferMinutes:getTravelBuffer(),origin:gpsUpdated?place:null,route:async(a,b,options)=>{const value=await routeAdapter?.ensure(a,b,options);if(value)requestedRoutes.set(routeKey(a,b,options.mode),value);return value},cached:(a,b,mode)=>requestedRoutes.get(routeKey(a,b,mode))||routeAdapter?.get(a,b,mode),getMode:(a,b)=>routeAdapter?.mode(a,b)||'drive'};
   const holidayPromise=window.OktiBriefHolidays?OktiBriefHolidays.get(spec.date,place||{countryCode:'PL'},{signal:state.controller.signal}):Promise.resolve(null);
   const results=await Promise.all([spec.mode!=='review'?core.travel(records,tasks,travelOptions):null,holidayPromise]);journey=results[0];
   if(!owned(state))return null;
   if(fingerprint()!==state.version)throw Error('Plan zmienił się podczas sprawdzania. Poproś o podsumowanie ponownie.');
   now=new Date();if(spec.mode==='remaining'&&core.dayKey(now)!==spec.date)throw Error('Zmienił się dzień. Poproś o aktualne podsumowanie.');
   records=core.events(tasks,spec.date,now,spec.mode);if(spec.mode!=='review')journey=await core.travel(records,tasks,{...travelOptions,now,maxRequests:0});
   if(!owned(state)||fingerprint()!==state.version)return null;
   const weather=spec.mode!=='review'&&place?core.weather(OktiLocalWeather.details(new Date(spec.date+'T12:00:00')),spec.date,now,spec.mode):null;
   const yagaEnabled=isYagaEnabled(),model=state.model={...spec,now,records,travel:journey,place,weather,weatherEnabled:!!saved.enabled,weatherIssue:saved.error||'',gpsIssue:gpsIssue||saved.error||'',holidays:results[1],dayInfo:window.OktiCalendarDay?.get(spec.date,results[1],tasks),calendar:core.calendarContext(spec.date),overview:core.dayOverview({...spec,now,records,travel:journey}),yagaEnabled,inspiration:yagaEnabled&&spec.mode!=='review'?window.OktiDayInspiration?.day(spec.date)||null:null,gpsUpdated,speechBudget:voiceBudget()};model.presentation=narrator.presentation(model,historyFor(spec.date),action.briefDetail||'auto',core.events(tasks,spec.date,now,'plan'));state.analyzing=!!narrator;render(state,{focus:true});window.OktiBriefLinks?.remember(model,session);
   try{if(narrator)await analyze(state)}catch(_){state.aiError='Analiza AI jest chwilowo niedostępna. Pokazuję sprawdzone dane kalendarza.'}finally{state.analyzing=false}
   if(!owned(state))return null;
   if(fingerprint()!==state.version)throw Error('Plan zmienił się podczas analizy. Poproś o podsumowanie ponownie.');
   const finished=new Date();if(spec.mode==='remaining'&&(core.dayKey(finished)!==spec.date||JSON.stringify(core.events(tasks,spec.date,finished,spec.mode).map(r=>[r.item.id,r.status]))!==JSON.stringify(model.records.map(r=>[r.item.id,r.status]))))throw Error('Plan w międzyczasie się zmienił. Sprawdź aktualne podsumowanie.');
   model.text=model.narrative?.speech||'Podsumowanie planu dla '+model.date;rememberReport(model);
   if(session){session.history.push({role:'assistant',content:model.text});session.lastOperation={status:'day_brief_complete',date:model.date,briefMode:model.mode};if(session.dialogueState)session.dialogueState.lastOperation=session.lastOperation}
   if(state.view==='brief')render(state);window.OktiBriefLinks?.remember(model,session);if(read&&state.view==='brief'&&!state.speechToken)speak(state);return model;
  }catch(error){
   if(owned(state)){stop(state);state.model=null;list.replaceChildren(section('Sprawdź aktualny plan',[error.message||'Nie udało się zakończyć podsumowania. Spróbuj ponownie.']),button('Sprawdź ponownie',()=>show(action,session,{speak:read})))}return null;
  }
 }
 async function showInspiration(action,session=null){
  const source=window.OktiDayInspiration;if(!source)throw Error('Odśwież aplikację, aby wczytać inspiracje dnia.');
  if(session){if(JSON.stringify(voiceDialogueCurrent(session.channel,session.id))!==session.snapshot)return null;if(voiceDialogues[session.channel]&&voiceDialogues[session.channel]!==session)return null;voiceDialogues[session.channel]=session}
  const returnFocus=document.activeElement;cancel();showEntryResults([],'Dobry moment na '+({work:'pracę',rest:'odpoczynek',relax:'relaks'}[action.topic]||'Twój plan'),'',true);decorate();list.replaceChildren();
  const card=modal.querySelector('.action-card');if(card.animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)card.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:230,easing:'cubic-bezier(.2,.7,.2,1)'});
  const now=new Date(),state=current={serial,session,action,version:fingerprint(),controller:new AbortController(),returnFocus,view:'inspiration-search',model:{date:core.dayKey(now),mode:'plan',now,records:[]}};
  if(!isYagaEnabled()){state.speechText='Inspiracje z Księgi Yagi są wyłączone. Możesz je włączyć w Ustawieniach, w sekcji Podsumowanie dnia.';state.model.text=state.speechText;list.append(section('Inspiracje są wyłączone',[state.speechText]));if(session)session.history.push({role:'assistant',content:state.speechText});if(session?.inputSource==='audio')speak(state);return {status:'disabled'}}
  try{
   const result=source.search(action,tasks,now);state.result=result;state.speechText=source.message(result);state.model.text=state.speechText;
   const meta=document.getElementById('entryResultsCount'),origin=document.createElement('span'),period=document.createElement('span');origin.className='day-brief-date';origin.textContent='Według astrologii · Księga Yagi';period.className='day-brief-year';period.textContent=source.dateLabel(result.from)+' – '+source.dateLabel(result.to);meta.replaceChildren(origin,period);
   if(result.status!=='found')list.append(section('Sprawdzony zakres',[state.speechText]));
   for(const candidate of result.candidates){
    const reason=action.topic==='relax'&&candidate.inspiration.theme!=='rest'?'Wpis astrologiczny na ten dzień wymienia relaksujące aktywności.':'Motyw astrologiczny: '+candidate.inspiration.label+'.';
    const box=section(source.dateLabel(candidate.date),[reason,source.calendarText(candidate.calendar)]);box.dataset.inspirationDate=candidate.date;box.append(button('Zobacz plan tego dnia',()=>{if(owned(state)&&fingerprint()===state.version)show({date:candidate.date,briefMode:candidate.date===core.dayKey(new Date())?'remaining':'plan'},session,{speak:false})}));list.append(box);
   }
   if(result.missing)list.append(section('Dostępność danych',['W bazie są dane dla '+result.checked+' dni tego zakresu. Pozostałe daty pomijam.']));
   const details=document.createElement('details');details.className='day-brief-sources';const summary=document.createElement('summary');summary.textContent='Jak powstała propozycja';details.append(summary);
   for(const text of ['Motyw pochodzi z astrologicznej Księgi Yagi autorstwa Zofii Rende. To symboliczna inspiracja, nie prognoza Twojej energii ani powodzenia.','Spośród pasujących dni pierwszeństwo ma dzień z dłuższą przerwą między spotkaniami. Przerwy liczone są od 08:00 do 22:00, dla dzisiaj od bieżącej chwili. Nie potwierdzają czasu wolnego od innych obowiązków i nie uwzględniają nieznanych dojazdów.','Nic nie jest zapisywane ani przesuwane.']){const p=document.createElement('p');p.textContent=text;details.append(p)}list.append(details);
   const footer=document.createElement('div');footer.className='day-brief-footer';footer.dataset.briefFooter='';state.readLabel='Odczytaj propozycję';state.readButton=button(state.readLabel,()=>speak(state),true);state.readButton.setAttribute('aria-pressed','false');footer.append(state.readButton);state.statusNode=document.createElement('p');state.statusNode.className='day-brief-status';state.statusNode.setAttribute('role','status');footer.append(state.statusNode);modal.querySelector('.action-card').append(footer);list.scrollTop=0;
   if(session){session.history.push({role:'assistant',content:state.speechText});session.lastOperation={status:'inspiration_days_complete',topic:action.topic,...(action.fromDate?{fromDate:result.from,toDate:result.to}:{period:action.period||'this_week'})};if(session.dialogueState)session.dialogueState.lastOperation=session.lastOperation;}
   const heading=modal.querySelector('h2');heading.tabIndex=-1;heading.focus({preventScroll:true});if(session?.inputSource==='audio')speak(state);return result;
  }catch(error){state.model=null;list.replaceChildren(section('Sprawdź zakres',[error.message||'Nie udało się sprawdzić inspiracji.']));return null;}
 }
 function chooseCardDay(state){if(!owned(state)||!state.dayOptions.chooseDay)return;const date=state.model.date,choose=state.dayOptions.chooseDay;cancel();modal.classList.add('hidden');choose(date)}
 function renderDayCard(state,{focus=false,direction=0,focusArrow=false}={}){
  if(!owned(state))return;const date=state.model.date,yagaEnabled=isYagaEnabled(),source=yagaEnabled?window.OktiDayInspiration?.day(date):null,card=modal.querySelector('.action-card');
  const label=new Date(date+'T12:00:00').toLocaleDateString('pl-PL',{weekday:'long',day:'numeric',month:'long',year:'numeric'});document.getElementById('entryResultsCount').textContent=label;modal.setAttribute('aria-describedby','entryResultsCount');
  mountDayHeader(state.model,{chooseDay:state.dayOptions.chooseDay?()=>chooseCardDay(state):null});list.replaceChildren(calendarInfo(window.OktiCalendarDay?.get(date,null,tasks)));
  if(yagaEnabled){if(source&&window.OktiYagaCard){list.append(OktiYagaCard.render(source,{animateOrnament:!state.yagaOrnamentShown}));state.yagaOrnamentShown=true}else list.append(section('Księga Yagi',['Brak danych dla tego dnia w przekazanej księdze.']))}
  else{const choice=document.createElement('div'),status=document.createElement('p');choice.className='brief-yaga-choice';status.className='day-brief-status';status.setAttribute('role','status');status.hidden=true;const enable=button('Włącz Księgę Yagi',()=>{if(!owned(state))return;try{setYagaEnabled(true)}catch(_){status.hidden=false;status.textContent='Nie udało się zapisać ustawienia. Spróbuj ponownie.'}});enable.dataset.briefEnableYaga='';choice.append(enable,status);list.append(choice)}
  modal.querySelector('[data-brief-footer]')?.remove();const footer=document.createElement('div');footer.className='day-brief-footer day-card-footer';footer.dataset.briefFooter='';footer.setAttribute('role','group');footer.setAttribute('aria-label','Nawigacja karty dnia');
  const arrow=step=>{const b=button(step<0?'‹':'›',()=>moveCardDay(state,step,{focusArrow:true}));b.className='secondary day-card-arrow';b.dataset.briefDayStep=String(step);b.setAttribute('aria-label',step<0?'Poprzedni dzień':'Następny dzień');return b};
  const plan=button('Plan dnia',()=>{if(!owned(state))return;const target=state.model.date;if(state.dayOptions.openCalendar){cancel();modal.classList.add('hidden');state.dayOptions.openCalendar(target)}else show({date:target},null,{speak:false})},true);plan.setAttribute('aria-label','Zobacz plan tego dnia');footer.append(arrow(-1),plan,arrow(1));card.append(footer);
  let status=card.querySelector('[data-brief-day-status]');if(!status){status=document.createElement('span');status.dataset.briefDayStatus='';status.className='brief-day-announcement';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');card.append(status)}status.textContent=label;
  list.scrollTop=0;state.dayMotion?.cancel();state.dayMotion=null;
  if(direction&&list.animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)state.dayMotion=list.animate([{transform:'translateX('+(direction<0?-16:16)+'px)',opacity:.7},{transform:'translateX(0)',opacity:1}],{duration:200,easing:'ease-out'});
  if(focusArrow)footer.querySelector('[data-brief-day-step="'+direction+'"]')?.focus({preventScroll:true});else if(focus){const heading=modal.querySelector('h2');heading.tabIndex=-1;heading.focus({preventScroll:true})}
 }
 function moveCardDay(state,direction,{focusArrow=false}={}){
  if(!owned(state)||state.view!=='day-card'||![-1,1].includes(direction))return;
  const date=new Date(state.model.date+'T12:00:00');date.setDate(date.getDate()+direction);const next=core.dayKey(date);if(!/^\d{4}-\d{2}-\d{2}$/.test(next))return;
  state.gesture=null;state.model={...core.target({date:next},new Date()),now:new Date(),records:[]};state.version=fingerprint();renderDayCard(state,{direction,focusArrow});
 }
 function showDay(date,{chooseDay=null,openCalendar=null}={}){
  const spec=core.target({date},new Date()),returnFocus=document.activeElement;
  cancel();showEntryResults([],'Karta dnia','',true);decorate('day');list.replaceChildren();document.getElementById('phoneDateButton')?.setAttribute('aria-expanded','true');
  const state=current={serial,session:null,controller:new AbortController(),version:fingerprint(),returnFocus,view:'day-card',dayOptions:{chooseDay,openCalendar},model:{...spec,now:new Date(),records:[]}};renderDayCard(state,{focus:true});return state;
 }
 modal.addEventListener('pointerdown',event=>{const state=current;if(!state||state.view!=='day-card'||!owned(state))return;state.gesture=null;if(event.isPrimary===false||event.button!=null&&event.button!==0||!event.target.closest('.action-card')||event.target.closest('button,a,input,select,textarea,summary,[contenteditable="true"]'))return;state.gesture={id:event.pointerId,x:event.clientX,y:event.clientY,scroll:list.scrollTop,at:performance.now()}});
 modal.addEventListener('pointercancel',()=>{if(current)current.gesture=null});
 modal.addEventListener('pointerup',event=>{const state=current,start=state?.gesture;if(!start||start.id!==event.pointerId||!owned(state)||state.view!=='day-card')return;state.gesture=null;const dx=event.clientX-start.x,dy=event.clientY-start.y;if(Math.abs(dx)>=64&&Math.abs(dx)>Math.abs(dy)*1.4&&Math.abs(list.scrollTop-start.scroll)<12&&performance.now()-start.at<1000&&!window.getSelection?.()?.toString())moveCardDay(state,dx<0?1:-1)});
 modal.addEventListener('click',event=>{if(!current)return;if(event.target===modal||event.target.closest('#closeEntryResults')){event.preventDefault();event.stopImmediatePropagation();close()}else if(event.target.closest('.entry-result'))cancel()},true);
 document.addEventListener('keydown',event=>{
  if(!current||modal.classList.contains('hidden'))return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close()}
  if(event.key==='Tab'){const focusable=[...modal.querySelectorAll('button,a[href],summary')].filter(n=>!n.disabled),first=focusable[0],last=focusable.at(-1);if(event.shiftKey&&(document.activeElement===first||!focusable.includes(document.activeElement))){event.preventDefault();last?.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}}
 },true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&current)stop(current);if(current?.view==='brief')updateOngoing(current)});
 installTravelSetting();installYagaSetting();
 return {show,showDay,showInspiration,cancel,isYagaEnabled,setYagaEnabled,getTravelBuffer,setTravelBuffer,getState:()=>current};
})();
