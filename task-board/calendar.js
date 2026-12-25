'use strict';
window.OktiCalendarPaper = (() => {
  const tones=[
    ['#f5e5fc','#b289c7','#563568'],['#e4f2ff','#78a9d8','#204c74'],
    ['#ffeddf','#d79160','#793a1e'],['#e1f4df','#77ae79','#275c37'],
    ['#fff3ce','#d69f34','#754609'],['#ffe6ee','#d7859f','#7a2948'],
    ['#f0f7d8','#9eb45b','#40511d'],['#ffebda','#d69966','#774222']
  ];
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  const label=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  // The day view compresses free periods and expands crowded intervals.
  function invert(y, position, from, to){
    let lo=from,hi=Math.min(to,1439);
    for(let i=0;i<18;i++){
      const mid=(lo+hi)/2;
      if(position(mid)<y)lo=mid;else hi=mid;
    }
    return (lo+hi)/2;
  }
  function face(task, row, counts){
    const {face,level,original,alternate}=taskPaperCard.faceFor(task,counts);
    row.dataset.color=original.index;
    const [bg,edge,ink]=tones[original.index];
    row.style.setProperty('--pale',bg);
    row.style.setProperty('--edge',edge);
    row.style.setProperty('--ink',ink);
    row.style.setProperty('--sheet','url("'+face.surface+'")');
    if(level>1){
      row.classList.add('worn');
      row.style.setProperty('--light',level===3?'.5249':level===2 && !alternate?'.6423':alternate?'.5855':'.5859');
    }
  }
  function hapticPulse(state,lift){
    if(!state.touch || document.hidden)return;
    const now=performance.now();
    // A fast sweep may cross many slots in one frame. Do not replay skipped slots.
    if(!lift && now-state.lastPulse<48)return;
    state.lastPulse=now;
    try{window.OktiEventKey?.hapticTap?.(state.touch,lift?18:7);}catch{}
  }
  // Keep the pointer capture chain connected while replacing the day around it.
  let carry=null;
  function retain(list){
    if(!carry||carry.scroll.parentNode!==list)return null;
    const {scroll,timeline,r}=carry;
    carry.observer.disconnect();
    for(const node of [...list.children])if(node!==scroll)node.remove();
    for(const node of [...timeline.children])if(node!==r.row)node.remove();
    return carry;
  }
  function render({timeline,papers,position,from,to,hourLabels,alarms,api,notify,showDate,carried}){
    window.OktiPaperLift?.prepare();
    const rows=[],counts={},alarmTimes=alarms.map(a=>minutes(a.alarm.time||a.alarm.startTime));
    // Only a matching time replaces an axis label, regardless of spacing.
    function updateHours(){
      const shown=new Set();
      if(active?.drag)shown.add(active.minute);
      for(const r of rows){
        const alarm=alarmTimes.includes(r.minute);
        const hidden=!r.drag && (alarm || shown.has(r.minute));
        if(r.time.hidden!==hidden)r.time.hidden=hidden;
        r.time.style.left=alarm?'57px':'';
        if(!hidden)shown.add(r.minute);
      }
      for(const [minute,el] of hourLabels){
        el.classList.toggle('cal-paper-covered',shown.has(minute));
      }
    }
    function paint(){
      if(active)return;
      const width=timeline.clientWidth || 320;
      const left=79,right=width-24,occupied=[];
      for(const r of rows){
        const y=position(r.minute);
        let x=left+r.fraction*(right-left);
        const nearby=occupied.filter(p=>Math.abs(p.y-y)<44);
        const free=v=>nearby.every(p=>Math.abs(p.x-v)>=44);
        if(!free(x)){
          for(let offset=1;offset<=width;offset++){
            if(x-offset>=left && free(x-offset)){x-=offset;break;}
            if(x+offset<=right && free(x+offset)){x+=offset;break;}
          }
        }
        r.row.style.top=y+'px';
        r.row.style.setProperty('--x',x+'px');
        r.time.textContent=label(r.minute);
        r.button.setAttribute('aria-label',r.task.title+', '+r.time.textContent+'. Otwórz kartkę z minutnikiem');
        r.x=x;occupied.push({x,y});
      }
      updateHours();
    }
    let active=null;
    for(const task of papers){
      if(task.id===carried?.r.task.id)continue;
      const row=document.createElement('div'),button=document.createElement('button'),time=document.createElement('time');
      row.className='cal-paper';face(task,row,counts);
      const paper=document.createElement('i'),text=document.createElement('span');
      text.textContent=task.title;paper.append(text);button.append(paper);
      button.type='button';button.dataset.paperKey=task.id;
      button.setAttribute('aria-haspopup','dialog');time.setAttribute('aria-hidden','true');
      row.append(time,button);timeline.append(row);
      const slot=task.schedule;
      const r={row,button,time,task,minute:minutes(slot.time),fraction:Number.isFinite(slot.x)?clamp(slot.x,0,1):.89};
      rows.push(r);
      let drag=null,block=false;
      function turn(){
        if(!drag?.edge||!drag.held)return;
        if(!timeline.isConnected||document.hidden){abort();return;}
        cancelAnimationFrame(drag.frame);frame();
        if(!carry)carry={r,timeline,scroll:timeline.parentNode,observer,date:slot.date,
          scrollTop:timeline.parentNode.parentNode.scrollTop,bind(axis){
            cancelAnimationFrame(drag.frame);
            drag.axis=axis;
            drag.baseY=drag.dy;
            drag.baseMinute=r.minute;
            drag.lastY=undefined;
            frame();
            const list=timeline.parentNode.parentNode;
            list.scrollTop+=button.getBoundingClientRect().top+button.offsetHeight/2-(drag.y+drag.dy);
            drag.frame=requestAnimationFrame(frame);
          }};
        const next=new Date(carry.date+'T12:00:00');
        next.setDate(next.getDate()+drag.edge);
        carry.date=[next.getFullYear(),String(next.getMonth()+1).padStart(2,'0'),String(next.getDate()).padStart(2,'0')].join('-');
        showDate(carry.date);
        if(drag?.edge)drag.repeat=setTimeout(turn,1000);
      }
      function edgeAt(x){
        const edge=x<=drag.left+22?-1:x>=drag.right-22?1:0;
        // A vertical lift of a sheet already near the rim is not a day swipe.
        if(edge===drag.edge||(!carry&&edge&&Math.abs(drag.dx)<8))return;
        clearTimeout(drag.repeat);
        drag.edge=edge;
        if(edge)drag.repeat=setTimeout(turn,350);
      }
      function raise(){
        if(!drag||drag.held)return;
        block=drag.held=r.drag=true;
        hapticPulse(drag,true);
        const bounds=timeline.getBoundingClientRect();
        drag.left=bounds.left;drag.right=bounds.right;
        drag.lift=window.OktiPaperLift?.start(row,paper,drag);
        row.classList.add('moving');
        drag.frame=requestAnimationFrame(frame);
        updateHours();
      }
      // During a gesture only the lifted note and its time guide move.
      // Keep subpixel movement independent of the five-minute time grid.
      function frame(now){
        if(!drag)return;
        drag.frame=0;
        const {dx,dy,center,width,origin,minute}=drag;
        const x=clamp(center+dx,79,width-24);
        const axis=drag.axis,scale=axis?.position||position,lo=axis?.from??from,hi=axis?.to??to;
        const delta=dy-(drag.baseY??0),base=drag.baseMinute??minute;
        const horizontal=Math.abs(delta)<Math.max(1,Math.min(8,Math.abs(dx)*.16));
        const y=clamp(scale(base)+delta,scale(lo),scale(Math.min(hi,1439)));
        // The extra frames animate only the floating sheet as the wave dies out.
        if(now!==undefined && drag.lift?.move(x,axis?origin+dy:y,now))drag.frame=requestAnimationFrame(frame);
        if(drag.lastX===dx && drag.lastY===dy)return;
        const vertical=dy!==(drag.lastY??0);
        drag.lastX=dx;drag.lastY=dy;
        const raw=invert(y,scale,lo,hi);
        if(horizontal)r.minute=base;
        else if(Math.abs(raw-r.minute)>=3.4)r.minute=clamp(Math.round(raw/5)*5,lo,Math.min(1435,hi));
        r.fraction=(x-79)/Math.max(1,width-103);
        row.style.transform='translate3d(0,'+(y-origin)+'px,0)';
        button.style.transform='translate(-50%,-50%) translate3d('+(x-center)+'px,0,0)';
        const stamp=label(r.minute);
        if(time.textContent!==stamp){
          if(now!==undefined && vertical)hapticPulse(drag,false);
          time.textContent=stamp;
          (axis?.updateHours||updateHours)();
        }
      }
      function move(e){
        if(!drag||e.pointerId!==drag.id)return;
        drag.dx=e.clientX-drag.x;drag.dy=e.clientY-drag.y;
        if(!drag.held && Math.hypot(drag.dx,drag.dy)>6)raise();
        if(drag.held&&showDate)edgeAt(e.clientX);
        if(drag.held&&!drag.frame)drag.frame=requestAnimationFrame(frame);
      }
      function finish(cancel){
        if(!drag)return;
        const state=drag;
        clearTimeout(state.timer);clearTimeout(state.repeat);cancelAnimationFrame(state.frame);
        if(state.held&&!cancel)frame();
        drag=null;active=null;r.drag=false;
        if(button.hasPointerCapture(state.id))button.releasePointerCapture(state.id);
        window.removeEventListener('blur',abort);
        document.removeEventListener('visibilitychange',onVisibility);
        if(!state.held)return;
        row.classList.remove('moving');
        row.style.transform=button.style.transform='';
        if(carry?.r===r){
          const trip=carry,list=trip.scroll.parentNode;
          carry=null;
          trip.observer.disconnect();
          if(!timeline.isConnected){state.lift?.remove();return;}
          if(!cancel){
            try{api.schedule(task.id,{date:trip.date,time:label(r.minute),x:r.fraction},true);}
            catch(error){cancel=true;notify(error.message);}
          }
          showDate(cancel?slot.date:trip.date);
          if(cancel){list.scrollTop=trip.scrollTop;state.lift?.remove();}
          else{
            const target=find(task.id);
            if(target){target.scrollIntoView({block:'nearest',behavior:'instant'});state.lift?.drop(target);}
            else state.lift?.remove();
          }
          return;
        }
        const changed=state.minute!==r.minute||Math.abs(state.fraction-r.fraction)>.00001;
        if(cancel||!timeline.isConnected||!changed){
          r.minute=state.minute;r.fraction=state.fraction;paint();
          if(cancel)state.lift?.remove();else state.lift?.drop(button);
          return;
        }
        try{
          api.schedule(task.id,{date:slot.date,time:label(r.minute),x:r.fraction},true);
        }catch(error){r.minute=state.minute;r.fraction=state.fraction;paint();state.lift?.remove();notify(error.message);return;}
        // The timeline is independent of paper placement, including in gaps.
        paint();
        state.lift?.drop(button);
      }
      function abort(){finish(true);}
      function onVisibility(){if(document.hidden)abort();}
      r.abort=abort;
      button.onpointerdown=e=>{
        if(!e.isPrimary || e.button!==0 || active || carry)return;
        window.OktiPaperLift?.clear();
        active=r;
        e.stopPropagation();block=false;
        button.getAnimations().forEach(a=>a.cancel());
        drag={dx:0,dy:0,frame:0,width:timeline.clientWidth,origin:position(r.minute),id:e.pointerId,x:e.clientX,y:e.clientY,minute:r.minute,center:r.x,fraction:r.fraction,timer:setTimeout(raise,285)};
        if(e.isTrusted && (e.pointerType==='touch'||e.pointerType==='pen')){
          drag.touch=e;
        }
        button.setPointerCapture(e.pointerId);
        window.addEventListener('blur',abort);
        document.addEventListener('visibilitychange',onVisibility);
      };
      button.onpointermove=move;
      button.onpointerup=e=>{if(e.pointerId===drag?.id){move(e);finish(false);}};
      button.onkeydown=e=>{if(e.key==='Escape')abort();};
      button.onpointercancel=button.onlostpointercapture=e=>{if(e.pointerId===drag?.id)abort();};
      button.oncontextmenu=e=>e.preventDefault();
      button.onclick=e=>{
        e.stopPropagation();
        if(!block || (!e.detail&&!e.pointerType))api.inspect(task.id,button);
        block=false;
      };
    }
    paint();
    const observer=new ResizeObserver(()=>{if(!timeline.isConnected){active?.abort();observer.disconnect();}else paint();});
    observer.observe(timeline);
    if(carried){
      active=carried.r;rows.unshift(active);
      carried.observer=observer;
      carried.bind({position,from,to,updateHours});
      updateHours();
    }
  }
  function find(key){return Array.from(document.querySelectorAll('.cal-paper button')).find(b=>b.dataset.paperKey===key);}
  function reveal(key){
    requestAnimationFrame(()=>{
      const button=find(key);
      if(!button)return;
      button.scrollIntoView({block:'center',behavior:'instant'});
      if(matchMedia('(prefers-reduced-motion: reduce)').matches||!button.animate)return;
      const box=button.getBoundingClientRect(),list=document.getElementById('taskList').getBoundingClientRect();
      const dx=list.left+list.width/2-box.left-box.width/2,dy=list.top+list.height*.4-box.top-box.height/2;
      const frames=[[0,dx,dy,6.1,-7,4],[.17,dx-19,dy-26,6.3,-13,15],[.48,.6*dx,.64*dy-30,4.2,2,-16],[.73,0,-1,1.05,1,29],[.88,0,0,1.02,0,-7],[1,0,0,1,0,0]];
      button.animate(frames.map(([offset,x,y,s,a,b])=>({offset,transform:'translate(-50%,-50%) translate('+x+'px,'+y+'px) perspective(600px) rotateZ('+a+'deg) rotateX('+b+'deg) scale('+s+')'})),{duration:1440,easing:'cubic-bezier(.36,.1,.36,1)'});
    });
  }
  return {render,reveal,retain};
})();
