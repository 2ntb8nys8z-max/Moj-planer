'use strict';

const taskCelebration = (() => {
  // "Cork pop", Andre_Desartistes, Freesound 335357 (CC0), trimmed to the attack.
  const media = new Audio();
  media.preload = 'auto';
  // The board iframe is recreated on every visit. Keep bytes in the same-origin
  // host and feed both playback paths from a single HTTP request.
  const host = window.parent;
  const soundBytes = host.oktiCorkPopBytes ||= fetch(new URL('cork-pop.wav', location.href), {cache:'force-cache'})
    .then(r => { if (!r.ok) throw Error('Cork Pop HTTP '+r.status); return r.arrayBuffer(); })
    .catch(() => { delete host.oktiCorkPopBytes; return null; });
  let mediaUrl;
  soundBytes.then(bytes => {
    if (bytes) media.src = mediaUrl = URL.createObjectURL(new Blob([bytes], {type:'audio/wav'}));
  });
  window.addEventListener('pagehide', event => { if (!event.persisted && mediaUrl) URL.revokeObjectURL(mediaUrl); });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let audio, sample, decoding, stopBurst;

  function prepareAudio() {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      audio ||= new Context({latencyHint:'interactive'});
      if (!decoding) decoding = soundBytes.then(bytes => bytes && audio.decodeAudioData(bytes.slice(0)))
        .then(buffer => { sample = buffer; }).catch(() => {});
      if (audio.state !== 'running') audio.resume().catch(() => {});
    } catch { /* The preloaded media element is the fallback. */ }
  }

  function playPop() {
    if (sample && audio?.state === 'running') {
      const source = audio.createBufferSource();
      source.buffer = sample;
      source.connect(audio.destination);
      source.onended = () => source.disconnect();
      source.start();
    } else {
      media.currentTime = 0;
      media.play().catch(() => {});
    }
  }

  // Precalculate the shades once; lighting changes as each face turns towards the light.
  const papers = [[221,75,102],[226,164,50],[55,163,143],[62,119,197],[160,85,157],[238,211,148]];
  const shades = papers.map(rgb => Array.from({length:64}, (_, level) => {
    const light = level / 63;
    const highlight = Math.max(0, (light - .69) / .31);
    const channels = rgb.map(channel => {
      const pigment = channel * (.48 + .52 * Math.min(1, light / .69));
      return Math.round(pigment + (255 - pigment) * highlight * .9);
    });
    return 'rgb(' + channels.join(',') + ')';
  }));

  // Pairs of vertices across a strip. A paper chip has a crease, a streamer curls along its length.
  function makePaper(width, height, ribbon) {
    const segments = ribbon ? 8 : 3;
    const points = [], faces = [];
    const bend = .7 + Math.random() * .45;
    for (let i=0; i<=segments; i++) {
      const u = i/segments, angle = (u - .5) * 5.4;
      const twist = ribbon ? angle * .58 : .2 * (u - .5);
      const x = ribbon ? width * .85 * Math.sin(angle) : width * .09 * (u - .5);
      const z = ribbon ? width * bend * Math.cos(angle) : height * bend * (.27 - Math.abs(u - .63) * .62);
      for (const side of [-.5,.5]) {
        points.push({x:x + side*width*Math.cos(twist), y:(u-.5)*height,
          z:z + side*width*Math.sin(twist), screenX:0, screenY:0});
      }
      if (!i) continue;
      const a = points[2*i-2], b = points[2*i-1], c = points[2*i];
      const ex=b.x-a.x, ez=b.z-a.z, dx=c.x-a.x, dy=c.y-a.y, dz=c.z-a.z;
      const nx=-ez*dy, ny=ez*dx-ex*dz, nz=ex*dy, norm=Math.hypot(nx,ny,nz);
      faces.push({index:2*i-2, nx:nx/norm, ny:ny/norm, nz:nz/norm, depth:0});
    }
    return {points,faces};
  }

  function drawPaper(ctx, p, x, y, t, shadow) {
    const pitch = p.phase + p.tumble*t, yaw = p.phase*.7 + p.spin*t;
    const roll = p.phase + p.roll*t + .25*Math.sin(t*5+p.phase);
    const cp=Math.cos(pitch), sp=Math.sin(pitch), cy=Math.cos(yaw), sy=Math.sin(yaw);
    const cr=Math.cos(roll), sr=Math.sin(roll);
    // Rotate in three axes. The same matrix moves the vertices and their surface normals.
    const xx=cr*cy, xy=cr*sy*sp-sr*cp, xz=cr*sy*cp+sr*sp;
    const yx=sr*cy, yy=sr*sy*sp+cr*cp, yz=sr*sy*cp-cr*sp;
    const zx=-sy, zy=cy*sp, zz=cy*cp;
    let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;
    for (const v of p.points) {
      v.screenX = xx*v.x + xy*v.y + xz*v.z;
      v.screenY = yx*v.x + yy*v.y + yz*v.z;
      left=Math.min(left,v.screenX); right=Math.max(right,v.screenX);
      top=Math.min(top,v.screenY); bottom=Math.max(bottom,v.screenY);
    }
    const blur = 2 + 3*p.depth;
    ctx.drawImage(shadow, x+left+1+p.depth*4-blur, y+top+3+p.depth*5-blur,
      right-left+2*blur, bottom-top+2*blur);
    for (const f of p.faces) {
      const a=p.points[f.index], d=p.points[f.index+3];
      f.depth=zx*(a.x+d.x) + zy*(a.y+d.y) + zz*(a.z+d.z);
    }
    p.faces.sort((a,b)=>a.depth-b.depth);
    for (const f of p.faces) {
      const a=p.points[f.index], b=p.points[f.index+1], c=p.points[f.index+2], d=p.points[f.index+3];
      const nx=xx*f.nx+xy*f.ny+xz*f.nz, ny=yx*f.nx+yy*f.ny+yz*f.nz, nz=zx*f.nx+zy*f.ny+zz*f.nz;
      const side = nz<0 ? -1 : 1;
      const diffuse = Math.max(0,side*(-.42*nx-.57*ny+.706*nz));
      const glint = Math.max(0,side*(-.23*nx-.31*ny+.922*nz)) ** 16;
      const brightness = (side>0 ? .19 : .10) + .57*diffuse + .3*glint;
      const level = Math.min(63, Math.round(brightness*63));
      const pigment = p.shades[level];
      ctx.fillStyle = pigment;
      if (p.foil && diffuse > .22) {
        const sheen = ctx.createLinearGradient(x+a.screenX,y+a.screenY,x+b.screenX,y+b.screenY);
        sheen.addColorStop(0, p.shades[Math.max(0,level-7)]);
        sheen.addColorStop(.28, p.shades[Math.min(63,level+9)]);
        sheen.addColorStop(1, pigment);
        ctx.fillStyle = sheen;
      }
      ctx.beginPath();
      ctx.moveTo(x+a.screenX,y+a.screenY); ctx.lineTo(x+b.screenX,y+b.screenY);
      ctx.lineTo(x+d.screenX,y+d.screenY); ctx.lineTo(x+c.screenX,y+c.screenY);
      ctx.closePath(); ctx.fill();
      // Cover subpixel seams between adjoining facets of the same piece of paper.
      ctx.strokeStyle = pigment; ctx.stroke();
    }
  }

  function paperShadow(host) {
    const stamp = host.createElement('canvas');
    stamp.width = stamp.height = 32;
    const ctx = stamp.getContext('2d');
    const ink = ctx.createRadialGradient(16,16,0,16,16,16);
    ink.addColorStop(0,'rgba(49,33,45,.27)');
    ink.addColorStop(.55,'rgba(49,33,45,.17)');
    ink.addColorStop(1,'rgba(49,33,45,0)');
    ctx.fillStyle=ink;
    ctx.fillRect(0,0,32,32);
    return stamp;
  }

  function fire() {
    stopBurst?.();
    navigator.vibrate?.(30);
    playPop();
    if (reduced.matches) return;
    // The board iframe stops above the mobile toolbar. The canvas belongs to the outer viewport.
    const host = parent.document;
    const canvas = host.createElement('canvas');
    canvas.className = 'task-confetti';
    canvas.setAttribute('aria-hidden','true');
    Object.assign(canvas.style, {
      position:'fixed', inset:'0', width:'100%', height:'100%', maxWidth:'none', maxHeight:'none',
      margin:'0', padding:'0', border:'0', background:'transparent', pointerEvents:'none', zIndex:'2147483647'
    });
    const modal = host.querySelector('#taskBoardDialog:modal');
    (modal || host.body).append(canvas);
    if (canvas.showPopover) {
      canvas.popover = 'manual';
      canvas.showPopover();
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }
    const {width:w, height:h} = canvas.getBoundingClientRect();
    const scale = Math.min(parent.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w*scale);
    canvas.height = Math.round(h*scale);
    ctx.scale(scale,scale);
    ctx.lineWidth = .4;
    ctx.lineJoin = 'round';
    const shadow = paperShadow(host);
    const paperSize = Math.max(14, Math.min(24, Math.min(w,h)*.044));
    const particles = [];
    // Each piece follows a ballistic arc from its own corner, up to and across the screen.
    for (const side of [-1,1]) {
      for (let i=0; i<48; i++) {
        const apex = h*(.44 + Math.random()*.62);
        const rise = .48 + Math.random()*.30;
        const depth = Math.random(), size = paperSize*(.88 + depth*.52);
        const ribbon = i%4 === 0;
        const width = size*(ribbon ? .43 : .82+Math.random()*.42);
        const height = size*(ribbon ? 2.95 : 1.2+Math.random()*.53);
        particles.push({
          ...makePaper(width,height,ribbon), depth, shades:shades[i%shades.length],
          foil:i%shades.length===1 || i%shades.length===5,
          x:side < 0 ? 0 : w, vx:-side*w*(.13+Math.random()*.85)/rise,
          vy:-2*apex/rise, gravity:2*apex/(rise*rise),
          spin:(2+Math.random()*3)*side, tumble:3+Math.random()*4, roll:side*(.6+Math.random()*2.2),
          phase:Math.random()*Math.PI*2
        });
      }
    }
    particles.sort((a,b)=>a.depth-b.depth);
    let frame = 0;
    const start = performance.now();
    function stop() {
      cancelAnimationFrame(frame);
      canvas.remove();
      stopBurst = null;
    }
    function draw(now) {
      const t = (now-start)/1000;
      if (t >= 2.25 || !canvas.isConnected || reduced.matches) { stop(); return; }
      ctx.clearRect(0,0,w,h);
      ctx.globalAlpha = Math.min(1,(2.25-t)/.35);
      // Air resistance slows the sideways flight and the fall after the initial burst.
      for (const p of particles) {
        const peakTime = -p.vy/p.gravity;
        const up = Math.min(t,peakTime), down = Math.max(0,t-peakTime);
        const y = h*.985 + p.vy*up + p.gravity*up*up/2 + h*.37*down*down;
        const x = p.x + p.vx*(1-Math.exp(-1.5*t))/1.5 + down*8*Math.sin(6*t+p.phase);
        if (x > -65 && x < w+65 && y > -65 && y < h+65) drawPaper(ctx,p,x,y,t,shadow);
      }
      frame = requestAnimationFrame(draw);
    }
    stopBurst = stop;
    draw(start);
  }

  window.addEventListener('pagehide', () => { stopBurst?.(); if (audio) audio.close().catch(()=>{}); });
  return {prepareAudio, fire, clear:() => stopBurst?.()};
})();
