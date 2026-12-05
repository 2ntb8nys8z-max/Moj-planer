/* One animation controller for the installed planner and the invitation page. */
const ShoppingFinale=(()=>{
  const complete=rows=>rows.length>0&&rows.every(row=>row.done===true);
  const palette=['#ff65b6','#ffdb51','#5bffdc','#ff8a69','#8ba9ff','#bbb0ff','#ffe05a'];
  function create({scope,anchor,ready=()=>true,sounds=()=>true}){
    const stamp=document.createElement('img');
    stamp.className='shopping-finale-stamp';
    stamp.src='shopping-finale-stamp.png?v=456';stamp.alt='CLOSED. Wszystkie produkty kupione.';
    stamp.width=206;stamp.height=206;stamp.hidden=true;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const memory=new Map();
    const seen=k=>{try{return localStorage.getItem(k)??memory.get(k)}catch{return memory.get(k)}};
    function remember(k,value){
      if(value===null)memory.delete(k);else memory.set(k,value);
      try{if(value===null)localStorage.removeItem(k);else localStorage.setItem(k,value)}catch{}
    }
    let current=null,run=null,held=0,timer=0,ctx,buffer,interacted=false;
    if(typeof navigator.vibrate==='function'){
      const gestures=['pointerdown','pointerup','keydown'];
      const noteGesture=event=>{
        if(!event.isTrusted)return;
        interacted=true;
        for(const type of gestures)window.removeEventListener(type,noteGesture,true);
      };
      for(const type of gestures)window.addEventListener(type,noteGesture,{capture:true,passive:true});
    }
    const soundUrl='shopping-finale-pop.wav?v=451';
    function prime(){
      if(!sounds()||reduced.matches)return;
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return;
      try{
        ctx??=new AC();
        ctx.resume().catch(()=>{});
        buffer??=fetch(soundUrl).then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(b=>ctx.decodeAudioData(b)).catch(()=>null);
      }catch{}
    }
    function pop(active){
      if(!sounds())return;
      if(ctx?.state==='running'&&buffer){
        buffer.then(decoded=>{
          if(!decoded||run!==active||!sounds())return;
          const source=ctx.createBufferSource();source.buffer=decoded;
          const volume=ctx.createGain();volume.gain.value=.85;
          source.connect(volume).connect(ctx.destination);source.start();
        }).catch(()=>{});
      }else{
        // A direct link may not have interacted yet; Safari may block autoplay.
        try{new Audio(soundUrl).play()?.catch(()=>{})}catch{}
      }
    }
    function pulse(){
      // Browsers require a previous user gesture; Safari does not expose vibrate.
      const activation=navigator.userActivation;
      if(!interacted||reduced.matches||(activation&&!activation.hasBeenActive))return;
      try{navigator.vibrate?.(30);}catch{}
    }
    function stop(){
      if(!run)return;
      cancelAnimationFrame(run.frame);run.layer.remove();run=null;
    }
    function hide(){stamp.hidden=true;stamp.classList.remove('is-landing');}
    function showStamp(landing=false){
      const header=anchor();
      header.classList.add('shopping-finale-anchor');
      if(stamp.parentElement!==header)header.append(stamp);
      stamp.hidden=false;stamp.classList.toggle('is-landing',landing);
    }
    function sync({id,rows,completion,enabled=true}){
      if(!id||!enabled){reset();return;}
      const key='okti.shopping.finale.v1:'+scope+':'+id;
      if(!complete(rows)){
        if(current?.key===key)reset();
        else {stop();current=null;hide();}
        // Legacy/local lists can start a new round when this browser sees an open list.
        remember(key,null);return;
      }
      const token=Number.isSafeInteger(completion)?'r'+completion:'local';
      if(current?.key!==key||current?.token!==token){
        stop();current={key,token,count:rows.length};
        hide();
      }
      if(!run&&seen(key)===token)showStamp();
      else queue();
    }
    function reset(){
      clearTimeout(timer);timer=0;stop();current=null;hide();
    }
    function hold(ms){held=Math.max(held,performance.now()+ms);}
    function queue(){
      if(timer||!current||run||document.hidden||seen(current.key)===current.token)return;
      timer=setTimeout(()=>{
        timer=0;
        if(!current||run||document.hidden||seen(current.key)===current.token)return;
        if(!ready()||performance.now()<held){queue();return;}
        if(reduced.matches){remember(current.key,current.token);showStamp();return;}
        play(current);
      },120);
    }
    function play(value){
      const layer=document.createElement('div'),digit=document.createElement('div'),canvas=document.createElement('canvas');
      layer.className='shopping-finale';layer.setAttribute('aria-hidden','true');
      digit.className='shopping-finale-number';
      const count=Math.max(1,value.count);
      const counter=document.createElement('div'),slash=document.createElement('span'),denominator=document.createElement('span');
      counter.className='shopping-finale-counter';
      counter.style.setProperty('--finale-columns',String(count).length);
      counter.style.setProperty('--finale-size',Math.min(24,93/(1.32*String(count).length+.46))+'vw');
      slash.className='shopping-finale-slash';slash.textContent='/';
      denominator.className='shopping-finale-denominator';denominator.textContent=String(count);
      counter.append(digit,slash,denominator);layer.append(canvas,counter);document.body.append(layer);
      const paint=canvas.getContext('2d');
      const width=layer.clientWidth||innerWidth,height=layer.clientHeight||innerHeight;
      const dpr=Math.min(devicePixelRatio||1,2);
      if(paint){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);paint.scale(dpr,dpr);}
      const frames=Math.min(count,9),interval=count<=9?175:120;
      const burst=(frames-1)*interval+170,total=burst+2065;
      const colours=['#f82d99','#e9a100','#10c7a2','#fa6545','#417cfc','#9c56e7','#f5bd12'];
      const pieces=Array.from({length:width<600?255:315},(_,i)=>{
        const positions=[[.04,.59],[.96,.6],[.5,.51],[.25,.78],[.75,.78],[.08,.31],[.92,.31],[.14,.98],[.86,.98]];
        const [x,y]=positions[i%positions.length];
        return {x:x*width,y:y*height,a:-.14-Math.random()*2.85,v:(.27+Math.random()*.55)*Math.max(width,height),
          l:10+Math.random()*17,w:5+Math.random()*7,color:colours[i%colours.length],
          spin:Math.random()*15-7,delay:Math.random()*.22,dot:i%8===0};
      });
      const active=run={layer,frame:0};let start,shown=-1,fired=false;
      function step(now){
        if(run!==active)return;
        if(document.hidden||!ready()){
          stop();if(seen(value.key)===value.token)showStamp();else queue();return;
        }
        start??=now;
        const t=now-start,part=Math.min(frames-1,Math.floor(t/interval));
        if(part!==shown){
          shown=part;
          const n=frames===1?count:Math.round(1+(count-1)*part/(frames-1));
          digit.textContent=String(n);
          digit.style.setProperty('--finale-ink',palette[part===frames-1?6:part%palette.length]);
          digit.getAnimations?.().forEach(a=>a.cancel());
          digit.animate?.([{transform:'translateY(25px) scale(.75)',opacity:.35},{transform:'translateY(0) scale(1)',opacity:1}],
            {duration:part===frames-1?175:interval,easing:'cubic-bezier(.15,.80,.30,1)'});
        }
        if(t>=burst&&!fired){fired=true;remember(value.key,value.token);pulse();pop(active);}
        if(paint&&fired){
          paint.clearRect(0,0,width,height);
          for(const p of pieces){
            const elapsed=(t-burst)/1000-p.delay;
            if(elapsed<0||elapsed>2.1)continue;
            const glide=(1-Math.exp(-1.1*elapsed))/1.1;
            const x=p.x+Math.cos(p.a)*p.v*glide;
            const y=p.y+Math.sin(p.a)*p.v*glide+height*.145*elapsed*elapsed;
            if(x<-20||x>width+20||y<-20||y>height+20)continue;
            paint.save();paint.translate(x,y);paint.rotate(p.a+p.spin*elapsed);
            paint.globalAlpha=Math.max(0,Math.min(1,(2.05-elapsed)/.65));
            paint.fillStyle=p.color;
            if(p.dot){paint.beginPath();paint.arc(0,0,p.w*.5,0,Math.PI*2);paint.fill();}
            else paint.fillRect(-p.l*.5,-p.w*.5,p.l,p.w*(.35+.65*Math.abs(Math.cos(p.spin*elapsed))));
            paint.restore();
          }
        }
        counter.style.opacity=String(Math.max(0,Math.min(1,(total-t)/340)));
        if(t<total){active.frame=requestAnimationFrame(step);return;}
        stop();showStamp(true);
      }
      active.frame=requestAnimationFrame(step);
    }
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){clearTimeout(timer);timer=0;if(run){stop();if(current&&seen(current.key)===current.token)showStamp();}}
      else queue();
    });
    window.addEventListener('pagehide',()=>{clearTimeout(timer);timer=0;stop();});
    window.addEventListener('pageshow',queue);
    return {sync,reset,prime,hold};
  }
  return {create,complete};
})();
