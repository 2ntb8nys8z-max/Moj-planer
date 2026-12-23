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
  function render({timeline,papers,position,from,to,hourLabels,alarms,api,redraw,notify}){
    const list=document.getElementById('taskList');
    const rows=[],counts={},alarmTimes=alarms.map(a=>minutes(a.alarm.time||a.alarm.startTime));
    function paint(){
      const width=timeline.clientWidth || 320;
      const left=79,right=width-24,occupied=[];
      const blocks=Array.from(timeline.querySelectorAll('.phone-event-title')).map(el=>{
        const top=parseFloat(el.style.top),bottom=top+el.offsetHeight;
        let edge=el.offsetLeft;
        const range=document.createRange();range.selectNodeContents(el);
        const origin=timeline.getBoundingClientRect().left;
        for(const rect of range.getClientRects())edge=Math.max(edge,rect.right-origin);
        return {top,bottom,edge:Math.min(edge,el.offsetLeft+el.offsetWidth)};
      });
      const marks=rows.map(r=>position(r.minute));
      for(const [m,el] of hourLabels)el.classList.toggle('cal-paper-covered',marks.some(y=>Math.abs(position(m)-y)<20));
      for(const r of rows){
        const y=position(r.minute);
        let x=left+r.fraction*(right-left);
        let gap=56;
        for(const b of blocks){
          if(y>=b.top-18 && y<=b.bottom+18 && x<b.edge+22)x=Math.min(right,b.edge+22);
          if(y>=b.top && y<=b.bottom)gap=Math.max(gap,b.edge+4);
        }
        const nearby=occupied.filter(p=>Math.abs(p.y-y)<44);
        const free=v=>nearby.every(p=>Math.abs(p.x-v)>=44);
        if(!free(x)){
          for(let offset=1;offset<=width;offset++){
            if(x-offset>=left && free(x-offset)){x-=offset;break;}
            if(x+offset<=right && free(x+offset)){x+=offset;break;}
          }
        }
        const alarm=alarmTimes.includes(r.minute);
        r.time.hidden=!r.drag && (alarm || nearby.some(p=>p.y===y));
        r.time.style.left=alarm?'57px':'';
        r.row.style.top=y+'px';
        r.row.style.setProperty('--gap',gap+'px');
        r.row.style.setProperty('--x',x+'px');
        r.time.textContent=label(r.minute);
        r.button.setAttribute('aria-label',r.task.title+', '+r.time.textContent+'. Otwórz kartkę z minutnikiem');
        r.x=x;occupied.push({x,y});
      }
    }
    let active=null;
    for(const task of papers){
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
      function raise(){
        if(!drag||drag.held)return;
        block=drag.held=r.drag=true;row.classList.add('moving');paint();
      }
      function move(e){
        if(!drag||e.pointerId!==drag.id)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!drag.held && Math.hypot(dx,dy)>6)raise();
        if(!drag.held)return;
        const raw=invert(position(drag.minute)+dy,position,from,to);
        if(Math.abs(dy)<Math.max(1,Math.min(8,Math.abs(dx)*.16)))r.minute=drag.minute;
        else if(Math.abs(raw-r.minute)>=3.4)r.minute=clamp(Math.round(raw/5)*5,from,Math.min(1435,to));
        if(dx)r.fraction=clamp((drag.center+dx-79)/Math.max(1,timeline.clientWidth-103),0,1);
        else r.fraction=drag.fraction;
        paint();
      }
      function finish(cancel){
        if(!drag)return;
        const state=drag;drag=null;active=null;clearTimeout(state.timer);r.drag=false;
        row.classList.remove('moving');
        if(button.hasPointerCapture(state.id))button.releasePointerCapture(state.id);
        window.removeEventListener('blur',abort);
        if(!state.held)return;
        if(!cancel && timeline.isConnected && (state.minute!==r.minute||state.fraction!==r.fraction)){
          const before=button.getBoundingClientRect().top;
          try{
            api.schedule(task.id,{date:slot.date,time:label(r.minute),x:r.fraction},true);
          }catch(error){r.minute=state.minute;r.fraction=state.fraction;paint();notify(error.message);return;}
          redraw();
          const next=find(task.id);
          if(next){
            list.scrollTop+=next.getBoundingClientRect().top-before;
            next.focus({preventScroll:true});
          }
          return;
        }
        r.minute=state.minute;r.fraction=state.fraction;paint();
      }
      function abort(){finish(true);}
      button.onpointerdown=e=>{
        if(!e.isPrimary || e.button!==0 || active)return;
        active=r;
        e.stopPropagation();block=false;
        button.getAnimations().forEach(a=>a.cancel());
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,minute:r.minute,center:r.x,fraction:r.fraction,timer:setTimeout(raise,285)};
        button.setPointerCapture(e.pointerId);
        window.addEventListener('blur',abort);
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
    const observer=new ResizeObserver(()=>{if(!timeline.isConnected)observer.disconnect();else paint();});
    observer.observe(timeline);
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
  return {render,reveal};
})();
