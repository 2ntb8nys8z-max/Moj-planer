import { motion as anchors } from './motion.js';

const clamp = t => Math.max(0, Math.min(1, t));
const smooth = t => (t = clamp(t), t*t*(3 - 2*t));
const lerp = (a,b,f) => a + (b-a)*f;
const tau = Math.PI*2;
const rest = [190.35,152.6,0];
const entry = .91, cycle = 8.6, release = .87;
const raised = 60, holdEnd = 146, lower = 147, lowerEnd = 203;

// The actor is painted on a transparent canvas, separate from the glass.
export function OktiListener(ctx, images, reduced) {
  let live = false, previous = 0, age = 0, since = 0, held = 0, reverse = 0;
  let changed = 0;
  let lastFrame = 0, lastBars = [10.22,18.4,10.22], fromFrame = 0, fromBars = [0,0,0];

  function pose(age) {
    if (reduced.matches) return raised;
    if (age < entry) {
      const t = clamp(age / entry);
      return Math.round(raised*(t+.075*Math.sin(Math.PI*t)));
    }
    const travel = .5-.5*Math.cos(tau*(age-entry)/cycle);
    return Math.round(lerp(raised,holdEnd,travel));
  }

  // Keep the last displayed position across a quick cancellation and restart.
  // A partial lift resumes in place. A full return runs backwards to the
  // listening pose before the regular breathing cycle continues.
  function start(now) {
    if (live) return;
    live=true;
    previous=changed=now;
    if (reverse) since=reverse=0;
    fromBars=lastBars;
  }

  function stop(now) {
    if (!live) return;
    live=false;
    previous=changed=now;
    fromBars=lastBars;
    if (since>0) return;
    fromFrame=lastFrame;
    held=age;
    reverse=held<entry ? Math.min(.60,Math.max(.09,.8*held)) : 0;
  }

  function body(ctx,index,target) {
    const source=anchors[index];
    const page=Math.min(3,Math.floor(index/48));
    const sheet=images.sheets[page], cell=index-page*48;
    ctx.save();
    ctx.translate((target[0]-192)/3,(target[1]-192)/3);
    ctx.rotate(target[2]-source[2]);
    ctx.shadowColor='rgba(8,40,68,.4)';
    ctx.shadowOffsetX=3;
    ctx.shadowOffsetY=10;
    ctx.shadowBlur=6.2;
    ctx.drawImage(sheet,(cell%6)*256,Math.floor(cell/6)*224,256,224,
      (28-source[0])/3,(76-source[1])/3,304/3,266/3);
    ctx.restore();
  }

  function bars(ctx,position,heights,glow) {
    ctx.save();
    ctx.translate((position[0]-192)/3,(position[1]-192)/3);
    ctx.rotate(position[2]);
    ctx.lineWidth=3.48;
    ctx.lineCap='round';
    ctx.strokeStyle='#fff';
    ctx.shadowColor='rgba(255,228,151,'+.88*glow+')';
    ctx.shadowBlur=9*glow;
    for(let i=0;i<3;i++) {
      const x=(i-1)*6.92;
      const half=(heights[i]-3.48)/2;
      ctx.beginPath();
      ctx.moveTo(x,-half);
      ctx.lineTo(x,half);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Composite the complete silhouette, bars and shadow as one layer.
  // Neither the shadow nor the head is painted twice at full strength.
  let buffer;
  function layer(weight,add,paint) {
    if(weight<=0) return;
    if(weight>=1) { paint(ctx); return; }
    if(!buffer) {
      const surface=document.createElement('canvas');
      surface.width=ctx.canvas.width;
      surface.height=ctx.canvas.height;
      buffer=surface.getContext('2d');
      const scale=surface.width/128;
      buffer.setTransform(scale,0,0,scale,64*scale,64*scale);
    }
    buffer.clearRect(-64,-64,128,128);
    paint(buffer);
    ctx.save();
    ctx.globalAlpha=weight;
    if(add) ctx.globalCompositeOperation='lighter';
    ctx.drawImage(buffer.canvas,-64,-64,128,128);
    ctx.restore();
  }

  function resting() {
    ctx.drawImage(images.idle,-64,-64,128,128);
  }

  function draw(now,levels=[0,0,0]) {
    const dt=Math.max(0,now-previous);
    previous=now;
    const duration=reverse||release;
    if (live) {
      age+=Math.max(0,dt-since);
      since=Math.max(0,since-dt);
    } else {
      since+=dt;
      if (since>=duration || reduced.matches) {
        age=since=reverse=0;
        lastBars=[10.22,18.4,10.22];
        resting();
        return false;
      }
      if (reverse) age=held*(1-smooth(since/duration));
    }

    const fraction=clamp(since/duration);
    let id,position,baseWeight=0;
    if (!since || reverse) {
      const t=age;
      id=pose(t);
      const aligned=reduced.matches ? 1 : smooth(t/.24);
      position=anchors[id].map((p,i)=>p+(rest[i]-anchors[0][i])*(1-aligned));
    } else {
      // The clip has a small camera drift. Keep the face on one continuous
      // path from the last displayed listening pose all the way to rest.
      const p=fraction+.011*Math.sin(tau*fraction);
      id=Math.round(lerp(lower,lowerEnd,p));
      position=anchors[fromFrame].map((p,i)=>lerp(p,rest[i],smooth(fraction)));
      baseWeight=1-smooth(since/.127);
    }
    if(!since || reverse) lastFrame=id;

    const breathing=reduced.matches ? 0 : .5+.5*Math.sin(tau*age*.66);
    const elapsed=Math.max(0,now-changed);
    const visible=live ? smooth(elapsed/.135) : 1-smooth(elapsed/.24);
    const heights=[10.22,18.4,10.22].map((idle,i)=>{
      const h=(i===1?11+1.6*breathing:5.7+.9*breathing)+clamp(levels[i])*(i===1?13.9:14.5);
      if (live) return lerp(fromBars[i],h,visible);
      return lerp(fromBars[i],idle,smooth(elapsed/Math.min(.24,duration)));
    });
    lastBars=heights;

    const mix=Math.max(1-smooth(age/.10),smooth((fraction-.80)/.20));
    const renderFrame=index=>target=>{
      body(target,index,position);
      bars(target,position,heights,visible);
    };
    layer((1-mix)*(1-baseWeight),false,renderFrame(id));
    if(baseWeight>0) layer((1-mix)*baseWeight,true,renderFrame(fromFrame));
    if(mix>0) {
      ctx.save();
      ctx.globalAlpha=mix;
      ctx.globalCompositeOperation='lighter';
      resting();
      ctx.restore();
    }
    return true;
  }
  return {start,stop,draw};
}
