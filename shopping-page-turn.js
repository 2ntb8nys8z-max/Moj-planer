'use strict';

function pageTravelDistance(width) {
  return (innerWidth+width)/2+48;
}

function makeSwipeTurn(paper,pose,duration,direction,curl) {
  // Keep the printed face in its own layer throughout the exit, including
  // any products already scrolled out of the top of the viewport.
  paper.classList.add('paper-turn','swipe-sheet');
  const travel=direction*pageTravelDistance(paper.offsetWidth);
  const position=(fraction,lift,angle)=>
    `translate3d(${travel*fraction}px,${-lift*curl}px,0) rotate(${direction*angle*curl}deg) ${pose}`;
  const slide=paper.animate([
    {transform:position(0,0,0)},
    {transform:position(.4,7,-.85),offset:.4},
    {transform:position(1,4,-1.45)}
  ],{duration,fill:'both',easing:'cubic-bezier(.41,.10,.57,.96)'});
  if (!curl) return [slide];
  const edge=document.createElement('div');
  edge.className='swipe-lip '+(direction>0?'right':'left');
  paper.append(edge);
  const bend=direction*curl;
  const lip=edge.animate([
    {transform:'skewY(0deg) scaleX(.12)',opacity:0},
    {transform:`skewY(${-12*bend}deg) scaleX(.72)`,opacity:.82,offset:.12},
    {transform:`skewY(${-24*bend}deg) scaleX(1)`,opacity:.95,offset:.32},
    {transform:`skewY(${-18*bend}deg) scaleX(.82)`,opacity:.65}
  ],{duration,fill:'both'});
  return [slide,lip];
}

function makePageTurn(paper,pose,duration,direction=1,{arrival=null,curl=1,swipe=false}={}) {
  if (swipe) return makeSwipeTurn(paper,pose,duration,direction,curl);
  const w=paper.offsetWidth,h=paper.offsetHeight;
  const wrap=document.createElement('div');
  wrap.className=arrival ? 'arriving paper-turn' : 'departing paper-turn';
  wrap.style.cssText='height:100%;pointer-events:none;transform:'+pose;
  if(arrival)wrap.style.zIndex=arrival.onTop?'2':'auto';
  const content=paper.querySelector('.paper-content');
  const scrollTop=content?.scrollTop || 0;
  wrap.inert=true;
  wrap.setAttribute('aria-hidden','true');
  paper.replaceWith(wrap);
  wrap.append(paper);
  if(scrollTop)content.scrollTop=scrollTop;
  paper.style.transform='none';
  // The flat body and the curved strips use the same paper and lettering.
  // Beyond a vertical tangent, the unprinted reverse becomes visible.
  const start=.72*w, count=Math.min(36,Math.max(12,Math.ceil((w-start)/6))), step=(w-start)/count;
  const strips=document.createDocumentFragment();
  const reverse=paper.cloneNode(false);
  reverse.className='paper';reverse.style.cssText='position:absolute;inset:0;width:100%;height:100%;filter:none';
  const parts=[];
  for(let i=0;i<count;i++){
    const x=direction===1 ? start+i*step : w-start-(i+1)*step;
    const strip=document.createElement('div'),front=paper.cloneNode(true),back=reverse.cloneNode(true);
    strip.style.cssText='position:absolute;top:0;left:'+x+'px;width:'+(step+1.05)+'px;height:100%;overflow:hidden;transform-origin:0 50%';
    for(const face of [front,back])Object.assign(face.style,{position:'absolute',left:-x+'px',top:'0',width:w+'px',height:h+'px',filter:'none'});
    const shade=document.createElement('div');shade.style.cssText='position:absolute;inset:0;background:#6f563f';
    strip.style.transformOrigin=direction===1?'left center':step+'px center';
    strip.style.zIndex='4';front.style.zIndex='0';back.style.zIndex='1';shade.style.zIndex='2';strip.append(front,back,shade);strips.append(strip);
    parts.push({strip,back,shade,content:front.querySelector('.paper-content')});
  }
  wrap.append(strips);
  if(scrollTop)for(const part of parts)part.content.scrollTop=scrollTop;
  const cut=(w-start-.4)+'px';
  paper.style.clipPath=direction===1?'inset(-4% '+cut+' -4% -4%)':'inset(-4% -4% -4% '+cut+')';
  const moves=[],sets=parts.map(()=>({face:[],back:[],shade:[]}));
  for(let i=0;i<=48;i++){
    const t=i/48, bend=Math.min(1,t/.43), strength=bend*bend*(3-2*bend);
    const drift=Math.max(0,(t-.13)/.87);const slide=.025*t+.975*drift*drift*drift*(4-3*drift);
    // Incoming sheets hold their leading lip up through the visible flight.
    // Ease it flat over the final half as the horizontal motion settles.
    const landing=Math.max(0,Math.min(1,(t-.40)/.60));
    const phi=arrival ? arrival.lift*(1-landing*landing*(3-2*landing)) : 2.78*curl*strength;
    if (!arrival) {
      const x=(innerWidth+w)*.64*slide;
      moves.push({transform:'translateX('+(direction*x)+'px) '+pose});
    }
    for(let j=0;j<count;j++){
      const u=j/count, a=u*phi, b=(j+1)/count*phi;
      const R=(w-start)/(phi||1);
      const X=phi?R*Math.sin(a):j*step,Z=phi?R*(1-Math.cos(a)):0;
      const dx=phi?R*(Math.sin(b)-Math.sin(a)):step,dz=phi?R*(Math.cos(a)-Math.cos(b)):0;
      const scale=1+Z/(w*3.5);
      sets[j].face.push({transform:'matrix('+[dx/step,-direction*.64*dz/step,0,scale,direction*(X-j*step),-.64*Z].join(',')+')'});
      sets[j].back.push({opacity:a<Math.PI/2?0:1});
      sets[j].shade.push({opacity:.19*Math.sin(a)**2});
    }
  }
  const opts={duration,delay:arrival?.delay || 0,fill:'both',easing:'linear'};
  const animations=[wrap.animate(arrival ? arrival.frames : moves,opts)];
  wrap.style.filter=(arrival?.tone || '')+'drop-shadow(-2px 5px 4px #47352248)';
  parts.forEach(({strip,back,shade},i)=>animations.push(strip.animate(sets[i].face,opts),back.animate(sets[i].back,opts),shade.animate(sets[i].shade,opts)));
  return animations;
}
