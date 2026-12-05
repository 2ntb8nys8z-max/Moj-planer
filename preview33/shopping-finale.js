/* One animation controller for the installed planner and the invitation page. */
const ShoppingFinale=(()=>{
  const complete=rows=>rows.length>0&&rows.every(row=>row.done===true);
  const palette=['#ff65b6','#ffdb51','#5bffdc','#ff8a69','#8ba9ff','#bbb0ff','#ffe05a'];
  function create({scope,anchor,ready=()=>true}){
    const stampSpace=document.createElement('div');
    stampSpace.className='shopping-finale-stamp-space';
    stampSpace.hidden=true;
    const stamp=document.createElement('img');
    stamp.className='shopping-finale-stamp';
    stamp.src='shopping-finale-stamp.png?v=457';stamp.alt='CLOSED. Wszystkie produkty kupione.';
    stamp.width=206;stamp.height=206;stamp.hidden=true;
    const flight=stamp.cloneNode(false);
    flight.className='shopping-finale-flight';
    flight.alt='';flight.hidden=false;flight.src='shopping-finale-stamp-hd.png?v=457';flight.setAttribute('aria-hidden','true');
    flight.decode?.().catch(()=>{});
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const memory=new Map();
    const seen=k=>{try{return localStorage.getItem(k)??memory.get(k)}catch{return memory.get(k)}};
    function remember(k,value){
      if(value===null)memory.delete(k);else memory.set(k,value);
      try{if(value===null)localStorage.removeItem(k);else localStorage.setItem(k,value)}catch{}
    }
    let current=null,run=null,held=0,timer=0,ctx,landing,impactFrame=0,interacted=false;
    if(typeof navigator.vibrate==='function'){
      const gestures=['pointerdown','pointerup','keydown'];
      const noteGesture=event=>{
        if(!event.isTrusted)return;
        interacted=true;
        for(const type of gestures)window.removeEventListener(type,noteGesture,true);
      };
      for(const type of gestures)window.addEventListener(type,noteGesture,{capture:true,passive:true});
    }
    const popUrl='shopping-finale-pop.wav?v=457';
    const buffers=new Map();
    function prime(){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return;
      try{
        ctx??=new AC();
        ctx.resume().catch(()=>{});
        for(const url of [popUrl]){
          if(buffers.has(url))continue;
          const clip={decoded:null};buffers.set(url,clip);
          fetch(url).then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(b=>ctx.decodeAudioData(b))
            .then(decoded=>{clip.decoded=decoded;}).catch(()=>{buffers.delete(url);});
        }
      }catch{}
    }
    function primeOnGesture(event){
      if(!event.isTrusted)return;
      prime();
      window.removeEventListener('pointerup',primeOnGesture,true);
      window.removeEventListener('keydown',primeOnGesture,true);
    }
    window.addEventListener('pointerup',primeOnGesture,{capture:true,passive:true});
    window.addEventListener('keydown',primeOnGesture,{capture:true,passive:true});
    function playSound(url,volume){
      if(document.hidden)return;
      const decoded=buffers.get(url)?.decoded;
      if(ctx?.state==='running'&&decoded){
        try{
          const source=ctx.createBufferSource();source.buffer=decoded;
          const gain=ctx.createGain();gain.gain.value=volume;
          source.connect(gain).connect(ctx.destination);source.start();
          return;
        }catch{}
      }
      // A direct link may not have interacted yet; Safari may block autoplay.
      try{const sound=new Audio(url);sound.volume=volume;sound.play()?.catch(()=>{});}catch{}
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
    function stopLanding(){
      cancelAnimationFrame(impactFrame);impactFrame=0;
      if(landing){
        const motion=landing;landing=null;motion.animation.cancel();motion.proxy.remove();
      }
      stamp.style.visibility='';delete stamp.dataset.motion;
    }
    function hide(){stopLanding();stamp.hidden=true;stampSpace.hidden=true;}
    function showStamp(animate=false){
      const footer=anchor();
      if(!footer?.parentElement)return;
      if(scope==='guest'){
        if(stampSpace.parentElement!==footer)footer.append(stampSpace);
      }else if(stampSpace.nextElementSibling!==footer)footer.before(stampSpace);
      if(stamp.parentElement!==stampSpace)stampSpace.append(stamp);
      stampSpace.hidden=false;stamp.hidden=false;
      if(!animate||reduced.matches||!stamp.animate)return;
      stopLanding();
      const box=stamp.getBoundingClientRect();
      if(!box.width||!box.height||box.bottom<=0||box.top>=innerHeight)return;
      // Use the unrotated square, keeping the transformed imprint's exact center.
      const size=parseFloat(getComputedStyle(stamp).width);
      const x=box.left+(box.width-size)/2,y=box.top+(box.height-size)/2;
      if(!(size>0))return;
      // Animate one compositor layer into the original stamp box without list reflow.
      const proxy=flight;
      Object.assign(proxy.style,{left:x+'px',top:y+'px',width:size+'px',height:size+'px'});
      const scale=Math.min(innerWidth*1.07,innerHeight*.69,540)/size;
      const dx=(innerWidth-size)/2-x-Math.min(17,innerWidth*.038),dy=(innerHeight-size)/2-y;
      const center=`translate3d(${dx}px,${dy}px,0) rotate(-13deg) scale(${scale})`;
      stamp.style.visibility='hidden';
      stamp.dataset.motion='falling';
      proxy.style.transform=center;
      document.body.append(proxy);
      const animation=proxy.animate([
        {transform:`translate3d(${dx}px,${dy}px,0) rotate(-14deg) scale(${scale*1.025})`,offset:0},
        {transform:center,offset:.54,easing:'cubic-bezier(.40,.02,.30,1)'},
        {transform:'translate3d(0,0,0) rotate(-11deg) scale(1)',offset:1}
      ],{duration:485,fill:'both'});
      const motion=landing={animation,proxy};
      animation.finished.then(()=>{
        if(landing!==motion||stamp.hidden)return;
        stopLanding();
        stamp.dataset.motion='impact';
        const contact=performance.now();
        function afterPaint(){
          impactFrame=0;
          if(stamp.hidden||stamp.dataset.motion!=='impact')return;
          if(performance.now()-contact<32){impactFrame=requestAnimationFrame(afterPaint);return;}
          delete stamp.dataset.motion;
        }
        impactFrame=requestAnimationFrame(afterPaint);
      }).catch(()=>{});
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
        if(reduced.matches){remember(current.key,current.token);playSound(popUrl,1);showStamp();return;}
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
        if(t>=burst&&!fired){fired=true;remember(value.key,value.token);pulse();playSound(popUrl,1);}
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
      if(document.hidden){clearTimeout(timer);timer=0;stopLanding();if(run){stop();if(current&&seen(current.key)===current.token)showStamp();}}
      else queue();
    });
    window.addEventListener('pagehide',()=>{clearTimeout(timer);timer=0;stop();stopLanding();});
    window.addEventListener('pageshow',queue);
    return {sync,reset,prime,hold};
  }
  return {create,complete};
})();
