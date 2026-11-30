'use strict';

// A diagonal cylinder bends the sheet. Each strip carries the original paper,
// lettering and icon through the same projection.
const paperPeel = (() => {
  const states = new WeakMap();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sliceCount = 16;
  const slicesPerPanel = 4;
  const clamp01 = n => Math.max(0, Math.min(1, n));
  const smooth = n => { const t = clamp01(n); return t * t * (3 - 2 * t); };

  function makeSurface(note, direction) {
    const width = note.offsetWidth, height = note.offsetHeight;
    const dx = direction * .48, dy = Math.sqrt(1 - dx * dx);
    const origin = Math.min(0, dx * width);
    const length = Math.abs(dx) * width + dy * height;
    const face = document.createElement('span'), shadow = document.createElement('span');
    face.className = 'peel-face';
    shadow.className = 'peel-shadow';
    face.setAttribute('aria-hidden', 'true');
    shadow.setAttribute('aria-hidden', 'true');
    const content = [...note.children];
    const bands = [], panels = [];
    for (let i = 0; i < sliceCount; i++) {
      const start = length * i / sliceCount, end = length * (i + 1) / sliceCount;
      const around = width + height;
      const point = (s, t) => ((origin + s) * dx + t * dy).toFixed(2) + 'px ' +
                              ((origin + s) * dy - t * dx).toFixed(2) + 'px';
      // Subpixel overlap avoids hairlines on screens with fractional pixel ratios.
      const clip = 'polygon(' + [point(start - .65, -around), point(start - .65, around),
                                 point(end + .65, around), point(end + .65, -around)].join(',') + ')';
      const part = document.createElement('span');
      part.className = 'paper-strip';
      part.style.clipPath = clip;
      const silhouette = part.cloneNode(false);
      for (const child of content) part.append(child.cloneNode(true));
      if (i % slicesPerPanel === 0) {
        const panel=document.createElement('span');
        panel.className='peel-panel';
        face.append(panel);
        panels.push(panel);
      }
      panels[panels.length-1].append(part);
      shadow.append(silhouette);
      bands.push({part, silhouette});
    }
    note.append(shadow, face);
    note.style.setProperty('--peel-direction', Math.atan2(dx, -dy) + 'rad');
    note.classList.add('peeling');
    const points = Array.from({length:sliceCount+1}, (_,i)=>({distance:length*i/sliceCount}));
    const edges=points.filter((_,i)=>i%slicesPerPanel===0);
    const spring = () => ({offset:0,velocity:0,tip:0});
    return {note, face, shadow, dx, dy, origin, length, width, height, bands, points, panels, edges,
      horizontal:spring(), vertical:spring(), amount:0, bend:.96, frame:0, transition:null};
  }

  function setGrip(s, x, y, bounds) {
    // Undo the sheet's resting rotation before locating the finger on the paper.
    const elementStyle = getComputedStyle(s.note);
    const angle = parseFloat(elementStyle.getPropertyValue('--angle')) * Math.PI / 180;
    s.cos = Math.cos(angle);
    s.sin = Math.sin(angle);
    const cx = x - (bounds.left+bounds.width/2), cy = y - (bounds.top+bounds.height/2);
    const localX = s.width/2 + cx*s.cos + cy*s.sin;
    const localY = s.height/2 - cx*s.sin + cy*s.cos;
    s.shadow.style.transformOrigin=localX+'px '+localY+'px';
    const grip = clamp01((localX*s.dx + localY*s.dy - s.origin) / s.length);
    s.gripNormal=s.origin+grip*s.length;
    s.gripBand = Math.min(sliceCount-1,Math.floor(grip*sliceCount));
    s.gripMix = grip*sliceCount - s.gripBand;
    const reach = Math.max(grip,1-grip);
    for (const p of s.points) {
      // Keep both boundaries of the touched strip still. Nearby fibres flex less.
      p.reach = clamp01((Math.abs(p.distance/s.length-grip)-1/sliceCount)/(reach-1/sliceCount));
      p.weight = p.reach*p.reach;
    }
  }

  function shape(s) {
    const {note,length,dx,dy,amount,bend} = s;
    const front = length * (1 - 1.10 * amount);
    const arc = length * .47, radius = arc / bend;
    const float = smooth((amount - .64) / .36) * 12;
    for (const p of s.points) {
      const lifted = Math.max(0,p.distance-front), curved = Math.min(arc,lifted);
      const angle = curved/radius, tail = lifted-curved;
      const along = radius*Math.sin(angle) + tail*Math.cos(angle) - lifted;
      const z = float + radius*(1-Math.cos(angle)) + tail*Math.sin(angle);
      p.faceX = dx*along - .065*z;
      p.faceY = dy*along - .22*z;
      p.shadowX = dx*along + .20*z;
      p.shadowY = dy*along + .25*z;
    }
    const a = s.points[s.gripBand], b = s.points[s.gripBand+1];
    s.anchorX = a.faceX + (b.faceX-a.faceX)*s.gripMix;
    s.anchorY = a.faceY + (b.faceY-a.faceY)*s.gripMix;

    for (let i=0;i<s.bands.length;i++) {
      const band=s.bands[i], a=s.points[i], b=s.points[i+1];
      band.part.style.transform=matrix(s,s.origin+a.distance,b.distance-a.distance,
        a.faceX-s.anchorX,a.faceY-s.anchorY,b.faceX-s.anchorX,b.faceY-s.anchorY);
      band.silhouette.style.transform=matrix(s,s.origin+a.distance,b.distance-a.distance,
        a.shadowX-s.anchorX,a.shadowY-s.anchorY,b.shadowX-s.anchorX,b.shadowY-s.anchorY);
    }
    for (const p of s.edges) {
      p.normal=s.origin+p.distance+dx*(p.faceX-s.anchorX)+dy*(p.faceY-s.anchorY);
    }

    const crease = front/length*100, light = clamp01(amount*4);
    note.style.setProperty('--contact',1-smooth(amount/.85));
    note.style.setProperty('--cast',.265*smooth(amount/.5));
    note.style.setProperty('--penumbra',(1.3+7.5*smooth(amount))+'px');
    note.style.setProperty('--crease-start',crease+'%');
    note.style.setProperty('--crease-light',(crease+19)+'%');
    note.style.setProperty('--crease-end',(crease+49)+'%');
    note.style.setProperty('--glint',.21*bend*light);
    note.style.setProperty('--turn-shade',.15*bend*light);
  }

  // At full lift the sixteen curled strips are already painted. Move only four
  // cached panels; their shared boundaries meet along the projected crease lines.
  function draw(s) {
    const bounded = n => 8*Math.tanh(n/8)*s.amount;
    const x=bounded(s.horizontal.offset), y=bounded(s.vertical.offset);
    const tipX=bounded(s.horizontal.tip), tipY=bounded(s.vertical.tip);
    // Keep both the blurred shadow and the paper panels composited in WebKit.
    s.shadow.style.transform='translateZ(0) translate('+(.32*tipX)+'px,'+(.32*tipY+.08*Math.abs(tipX))+'px) skewX('+(.11*tipX)+'deg)';
    for (const p of s.edges) {
      const flexX=p.weight*(x+(tipX-x)*p.reach), flexY=p.weight*(y+(tipY-y)*p.reach);
      const rise=-.55*flexY-.4*s.dx*flexX;
      p.flexX=flexX-.065*rise;
      p.flexY=flexY-.22*rise;
    }
    const held=Math.floor(s.gripBand/slicesPerPanel);
    const lo=s.edges[held], hi=s.edges[held+1];
    const fraction=clamp01((s.gripNormal-lo.normal)/(hi.normal-lo.normal));
    const gripX=lo.flexX+(hi.flexX-lo.flexX)*fraction;
    const gripY=lo.flexY+(hi.flexY-lo.flexY)*fraction;
    for (let i=0;i<s.panels.length;i++) {
      const a=s.edges[i], b=s.edges[i+1];
      s.panels[i].style.transform='translateZ(0) '+matrix(s,a.normal,b.normal-a.normal,
        a.flexX-gripX,a.flexY-gripY,b.flexX-gripX,b.flexY-gripY);
    }
  }

  function matrix(s, at, span, ax, ay, bx, by) {
    const sx=(bx-ax)/span, sy=(by-ay)/span;
    return 'matrix('+[1+sx*s.dx,sy*s.dx,sx*s.dy,1+sy*s.dy,ax-sx*at,ay-sy*at].join(',')+')';
  }

  function advance(axis, dt) {
    // Exact damped-spring step. The free tip follows the bend slightly later.
    const x=axis.offset, v=axis.velocity;
    const decay=Math.exp(-11*dt), c=Math.cos(17*dt), k=Math.sin(17*dt)/17;
    axis.offset=decay*(x*c+(v+11*x)*k);
    axis.velocity=decay*(v*c-(11*v+410*x)*k);
    axis.tip+=(axis.offset-axis.tip)*(1-Math.exp(-22*dt));
    if (Math.abs(axis.offset)<.025 && Math.abs(axis.velocity)<.4 && Math.abs(axis.tip)<.025) {
      axis.offset=0; axis.velocity=0; axis.tip=0;
      return false;
    }
    return true;
  }

  function clear(s) {
    cancelAnimationFrame(s.frame);
    s.face.remove(); s.shadow.remove();
    s.note.classList.remove('peeling');
    states.delete(s.note);
  }
  function queue(s) {
    if (!s.frame) {
      s.frame=requestAnimationFrame(now=>tick(s,now));
    }
  }
  function tick(s,now) {
    s.frame=0;
    if (reducedMotion.matches || !s.note.isConnected) { clear(s); return; }
    const dt=Math.max(0,(now-s.lastTime)/1000);
    s.lastTime=now;
    const movingX=advance(s.horizontal,dt), movingY=advance(s.vertical,dt);
    const t=s.transition;
    if (t) {
      const progress=clamp01((now-t.start)/t.duration), eased=smooth(progress);
      s.amount=t.from+(t.target-t.from)*eased;
      const peak=1.19-.71*smooth((s.amount-.65)/.35);
      s.bend=t.fromBend+((t.lifting?peak:.74)-t.fromBend)*(t.lifting?smooth(progress/.32):eased);
      if (progress===1) {
        s.transition=null;
        if (!t.lifting) { clear(s); return; }
      }
      shape(s);
    }
    draw(s);
    if (s.transition || movingX || movingY) queue(s);
  }

  function animate(s,lifting) {
    cancelAnimationFrame(s.frame);
    const start=performance.now(), target=lifting?1:0;
    s.lastTime=start;
    s.transition={start,target,lifting,from:s.amount,fromBend:s.bend,
      duration:Math.max(100,(lifting?620:470)*Math.abs(target-s.amount))};
    tick(s,start);
  }

  reducedMotion.addEventListener('change',()=>{
    if (reducedMotion.matches) for(const note of document.querySelectorAll('.note.peeling')) {
      const s=states.get(note);
      if (s) clear(s);
    }
  });
  return {
    lift(note,x,y) {
      if (reducedMotion.matches) return;
      const bounds=note.getBoundingClientRect();
      let s=states.get(note);
      if (!s) {
        s=makeSurface(note,x<bounds.left+bounds.width/2?-1:1);
        states.set(note,s);
      }
      setGrip(s,x,y,bounds);
      animate(s,true);
    },
    move(note,dx,dy) {
      const s=states.get(note);
      if (!s || (!dx && !dy)) return;
      const impulse=(axis,delta)=>{axis.velocity=Math.max(-155,Math.min(155,axis.velocity-5.5*delta));};
      impulse(s.horizontal,dx*s.cos+dy*s.sin);
      impulse(s.vertical,-dx*s.sin+dy*s.cos);
      if (!s.frame) s.lastTime=performance.now();
      queue(s);
    },
    stick(note) {
      const s=states.get(note);
      if (s) animate(s,false);
    }
  };
})();
