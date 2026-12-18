'use strict';

// The timer's elapsed time remains authoritative. This controller only animates
// the light, with cached sprites for the changing tail and the paused point.
function createTimerComet(glint, reducedMotion) {
  const N=480, orbitDuration=6000, tailTravel=orbitDuration*1.30/(2*Math.PI);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=N;
  canvas.setAttribute('aria-hidden','true');
  canvas.hidden=true;
  glint.append(canvas);
  const ctx=canvas.getContext('2d');
  const tailImage=new Image(),headImage=new Image();
  tailImage.src='timer-comet-tail-33-527.png';
  headImage.src='timer-comet-head-33-527.png';
  let motion=null,raf=null,paintKey='';
  const active=mode=>mode==='running'||mode==='paused';
  function stopFrame() {
    if(raf!==null)cancelAnimationFrame(raf);
    raf=null;
  }
  function staticTexture() {
    canvas.hidden=true;
    glint.classList.remove('comet-dynamic');
    paintKey='';
  }
  function reset() {
    stopFrame();
    motion=null;
    staticTexture();
  }
  const elapsedAt=(m,wall)=>m.total-Math.max(0,Math.min(m.total,m.deadline-wall));
  // Integrate a linear acceleration ramp, then continue at the old six-second orbit rate.
  function travel(dt,ramp) {
    return ramp&&dt<ramp ? dt*dt/(2*ramp) : dt-ramp/2;
  }
  function sample(now,wall,explicitElapsed) {
    const m=motion;
    if(m.mode==='running') {
      const dt=Math.max(0,(explicitElapsed??elapsedAt(m,wall))-m.elapsed);
      const advance=travel(dt,m.ramp);
      return {
        phase:m.phase+advance,
        tail:clamp(m.tail+advance/tailTravel),
        growth:m.growth*Math.pow(1-clamp((now-m.started)/780),2)
      };
    }
    const p=1-Math.pow(1-clamp((now-m.started)/m.catchTime),1.36);
    return {phase:m.phase,tail:m.tail*(1-p),growth:m.growth+(1-m.growth)*p};
  }
  function paint(v,now) {
    glint.style.transform='rotate('+((v.phase%orbitDuration)*-360/orbitDuration)+'deg)';
    // Keep an inexpensive static PNG during full-speed operation. Only the
    // short transitions and paused shimmer need the composited sprite canvas.
    const tail=Math.round(clamp(v.tail)*40),growth=clamp(v.growth);
    glint.dataset.tail=String(tail/40);
    glint.dataset.growth=growth.toFixed(3);
    if((tail===40&&growth<.002)||!ctx||!tailImage.naturalWidth||!headImage.naturalWidth){
      if(!canvas.hidden)staticTexture();
      return;
    }
    const head=Math.floor((now%2400)/2400*72),g=Math.round(growth*100)/100;
    const k=tail+'/'+g+'/'+(g?head:0);
    if(k===paintKey)return;
    paintKey=k;
    canvas.hidden=false;
    glint.classList.add('comet-dynamic');
    ctx.clearRect(0,0,N,N);
    // The tail shrinks toward the stationary point. At full capture the round
    // point is drawn alone, avoiding a light seam or doubled halo.
    ctx.globalAlpha=1-g*(1-clamp(tail/3.2));
    ctx.drawImage(tailImage,(tail%6)*352,Math.floor(tail/6)*285,352,285,128,0,352,285);
    if(g>0){
      const scale=(1+.68*g)/1.68,cx=N/2,cy=N*(.5-.403);
      ctx.globalAlpha=Math.min(1,g*1.6);
      ctx.drawImage(headImage,(head%9)*240,Math.floor(head/9)*168,240,168,
        cx+(120-cx)*scale,cy+(0-cy)*scale,240*scale,168*scale);
    }
    ctx.globalAlpha=1;
  }
  function draw(now) {
    raf=null;
    if(!motion||reducedMotion.matches||document.hidden)return;
    paint(sample(now,Date.now()),now);
    raf=requestAnimationFrame(draw);
  }
  function update(mode,total,remaining,deadline) {
    const elapsed=total-remaining,now=performance.now(),wall=Date.now();
    if(!active(mode)||reducedMotion.matches||document.hidden){
      reset();
      glint.style.transform='rotate('+((reducedMotion.matches?0:elapsed%orbitDuration)*-360/orbitDuration)+'deg)';
      return;
    }
    if(!motion){
      // A reopened running or paused timer can recover its position from the clock.
      motion={mode,total,deadline,elapsed,phase:elapsed,started:now,ramp:0,
        tail:mode==='running'?1:0,growth:mode==='running'?0:1,catchTime:1};
    }else if(motion.mode!==mode||mode==='running'&&motion.deadline!==deadline){
      const previous=motion;
      // Use the newly stored remaining time for a pause so the freeze is accurate
      // even when a click falls between two animation frames.
      const v=sample(now,wall,previous.mode==='running'&&mode==='paused'&&previous.total===total?elapsed:undefined);
      const resumed=previous.mode==='paused'&&mode==='running';
      motion={mode,total,deadline,elapsed,phase:v.phase,started:now,
        tail:v.tail,growth:v.growth,ramp:resumed?550:0,
        catchTime:Math.max(220,950*v.tail)};
    }
    if(raf===null)draw(now);
  }
  return {update,reset};
}
