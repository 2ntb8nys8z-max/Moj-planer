'use strict';

const taskCelebration = (() => {
  // "Cork pop", Andre_Desartistes, Freesound 335357 (CC0), trimmed to the attack.
  const media = new Audio('cork-pop.wav');
  media.preload = 'auto';
  const soundBytes = fetch(media.src).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let audio, sample, decoding, stopBurst;

  function prepareAudio() {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      audio ||= new Context({latencyHint:'interactive'});
      if (!decoding) decoding = soundBytes.then(bytes => bytes && audio.decodeAudioData(bytes))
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
    const colors = ['#da586c','#f5bd46','#41af9c','#5c8ecc','#b567aa','#fbecbc'];
    const paperSize = Math.max(14, Math.min(24, Math.min(w,h)*.044));
    const particles = [];
    // Each piece follows a ballistic arc from its own corner, up to and across the screen.
    for (const side of [-1,1]) {
      for (let i=0; i<58; i++) {
        const apex = h*(.44 + Math.random()*.62);
        const rise = .48 + Math.random()*.30;
        particles.push({
          x:side < 0 ? 0 : w, vx:-side*w*(.13+Math.random()*.85)/rise,
          vy:-2*apex/rise, gravity:2*apex/(rise*rise),
          spin:Math.random()*9-4.5, phase:Math.random()*Math.PI*2,
          width:paperSize*(.8+Math.random()*.55), height:paperSize*(1.15+Math.random()*.7),
          color:colors[i%colors.length]
        });
      }
    }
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
      // Air resistance slows the sideways flight and the fall after the initial burst.
      for (const p of particles) {
        const peakTime = -p.vy/p.gravity;
        const up = Math.min(t,peakTime), down = Math.max(0,t-peakTime);
        const y = h*.985 + p.vy*up + p.gravity*up*up/2 + h*.37*down*down;
        const x = p.x + p.vx*(1-Math.exp(-1.5*t))/1.5 + down*8*Math.sin(6*t+p.phase);
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(p.phase+p.spin*t);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.min(1,(2.25-t)/.35);
        ctx.fillRect(-p.width/2,-p.height/2,p.width*Math.max(.38,Math.abs(Math.cos(t*7+p.phase))),p.height);
        ctx.restore();
      }
      frame = requestAnimationFrame(draw);
    }
    stopBurst = stop;
    draw(start);
  }

  window.addEventListener('pagehide', () => { stopBurst?.(); if (audio) audio.close().catch(()=>{}); });
  return {prepareAudio, fire, clear:() => stopBurst?.()};
})();
