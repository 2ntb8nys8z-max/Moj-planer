'use strict';

// Project one cross-section of the paper along its lower edge. The bend travels
// down the sheet while its free end unwinds. The paper at the tape stays put.
const shoppingPaperRoll = (() => {
  const ns = 'http://www.w3.org/2000/svg';
  const width = 116, bottom = 48, closedDepth = 22;
  const fullTurn = 5.35, slices = 40, step = fullTurn / slices;
  const tilt = .32;
  const motions = new WeakMap();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const smooth = t => t*t*(3-2*t);
  const number = n => Number(n.toFixed(2));
  function svg(tag, attributes = {}) {
    const el = document.createElementNS(ns, tag);
    for (const [name,value] of Object.entries(attributes)) el.setAttribute(name,value);
    return el;
  }

  // Distances are in the curl's viewBox. A deeper bend at the right exposes
  // its open profile. The last part of the free edge turns slightly inward.
  function profile(angle) {
    const inside = Math.max(0,(angle-Math.PI)/(fullTurn-Math.PI));
    const radius = 1-.34*smooth(inside);
    const depth = 1-radius*Math.cos(angle);
    return {down:radius*Math.sin(angle)-tilt*depth, depth};
  }
  const bottomAngle = Math.atan2(1,tilt); // lowest point in the projected arc
  const leftRadius = 9.5, rightRadius = 18;
  function crossSection(angle, crest, radiusScale) {
    const {down,depth} = profile(angle);
    return {
      left:number(-2.2*depth*radiusScale)+','+number(bottom+leftRadius*radiusScale*(down-crest)),
      right:number(width-8.3*depth*radiusScale)+','+number(bottom+rightRadius*radiusScale*(down-crest))
    };
  }
  const tones = [
    [0,[195,211,179]], [.78,[164,185,149]], [1.32,[141,163,127]],
    [2.05,[179,199,160]], [2.85,[230,237,211]], [3.36,[224,235,202]],
    [4.1,[196,213,177]], [4.72,[162,183,146]], [fullTurn,[135,158,121]]
  ];
  function shade(angle) {
    const stop = tones.findIndex(([end]) => end>=angle);
    const [a,from] = tones[Math.max(0,stop-1)], [b,to] = tones[stop];
    const mix = b>a ? (angle-a)/(b-a) : 0;
    return 'rgb('+from.map((v,i)=>Math.round(v+(to[i]-v)*mix)).join(',')+')';
  }
  // Painter's order stays fixed while the exposed angular span shrinks.
  const bands = Array.from({length:slices},(_,i)=>({
    start:i*step, end:(i+1)*step, depth:profile((i+.5)*step).depth, color:shade((i+.5)*step)
  })).sort((a,b)=>a.depth-b.depth);
  function mesh() {
    const group=svg('g');
    const faces=bands.map(band=>{
      const face=svg('path',{fill:band.color,stroke:band.color,'stroke-width':.55,'stroke-linejoin':'round'});
      const rim=svg('path',{fill:'none',stroke:'#e1e9d1','stroke-width':.6});
      group.append(face);
      // The portion deep inside the curl receives less light from the open side.
      const inner=band.start<1.45 || band.start>4.4 ? svg('path',{fill:'url(#peopleCurlInterior)'}) : null;
      if(inner)group.append(inner);
      group.append(rim);
      return {band,face,rim,inner};
    });
    return {group,faces};
  }
  function draw(model, sweep, crest, radiusScale) {
    for(const {band,face,rim,inner} of model.faces){
      if(band.start>=sweep){
        face.removeAttribute('d');rim.removeAttribute('d');inner?.removeAttribute('d');continue;
      }
      const a=crossSection(band.start,crest,radiusScale);
      const b=crossSection(Math.min(sweep,band.end),crest,radiusScale);
      const patch='M'+a.left+'L'+a.right+' '+b.right+' '+b.left+'Z';
      face.setAttribute('d',patch);
      if(inner){
        inner.setAttribute('d',patch);
        inner.setAttribute('opacity',Math.min(1,sweep/3));
      }
      const freeEdge=sweep<=band.end?'L'+b.left:'';
      rim.setAttribute('d','M'+a.right+'L'+b.right+freeEdge);
    }
  }
  const resting=mesh();
  draw(resting,fullTurn,profile(bottomAngle).down,1);
  document.getElementById('restingPeopleCurl').append(resting.group);

  function settle(note,open){
    motions.delete(note);
    note.classList.remove('unrolling');
    note.style.removeProperty('--revealed');note.style.removeProperty('--ink-end');note.style.removeProperty('--curl-shadow');
    note.style.removeProperty('--crease-left');note.style.removeProperty('--crease-right');
    note.querySelector('.note-flap').replaceChildren(svg('use',{href:'#restingPeopleCurl'}));
    if(!open)note.querySelector('ul').scrollTop=0;
  }
  function set(note,open,animate,reset){
    let motion=motions.get(note);
    if(!animate && motion && motion.open===open && !reset && !reduced.matches)return;
    if(!animate || reduced.matches){
      if(motion){cancelAnimationFrame(motion.frame);settle(note,open);}
      else if(!open)note.querySelector('ul').scrollTop=0;
      return;
    }
    if(motion){motion.open=open;return;}
    const model=mesh();
    const face=note.querySelector('.note-face');
    motion={open,phase:open?0:1,previous:performance.now(),frame:0};
    motions.set(note,motion);
    note.classList.add('unrolling');
    note.querySelector('.note-flap').replaceChildren(model.group);
    const duration=Math.min(860,455+face.offsetHeight*1.35);
    function paint(){
      const progress=smooth(motion.phase);
      const length=face.offsetHeight;
      const remaining=length*(1-progress);
      const finalTurn=smooth(Math.min(1,remaining/Math.min(Math.max(1,length),80)));
      const sweep=fullTurn*(.22*(1-progress)+.78*finalTurn);
      const radiusScale=1-.28*progress;
      const crest=profile(Math.min(bottomAngle,sweep)).down;
      note.style.setProperty('--revealed',number(closedDepth+(length-closedDepth)*progress)+'px');
      note.style.setProperty('--ink-end',number(length*progress)+'px');
      note.style.setProperty('--crease-left',number(leftRadius*radiusScale*crest)+'px');
      note.style.setProperty('--crease-right',number(rightRadius*radiusScale*crest)+'px');
      note.style.setProperty('--curl-shadow',number(35*radiusScale*Math.min(1,sweep/2))+'px');
      draw(model,sweep,crest,radiusScale);
    }
    function frame(time){
      const dt=Math.max(0,time-motion.previous);
      motion.previous=time;
      motion.phase=Math.max(0,Math.min(1,motion.phase+(motion.open?1:-1)*dt/duration));
      if(reduced.matches || motion.phase===(motion.open?1:0) || !note.isConnected){
        settle(note,motion.open);return;
      }
      paint();motion.frame=requestAnimationFrame(frame);
    }
    paint();motion.frame=requestAnimationFrame(frame);
  }
  return {set};
})();
