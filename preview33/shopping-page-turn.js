'use strict';

function makePageTurn(paper,pose,duration) {
  const w=paper.offsetWidth,h=paper.offsetHeight;
  const wrap=document.createElement('div');
  wrap.className='departing paper-turn';
  wrap.style.cssText='height:100%;pointer-events:none;transform:'+pose;
  const scrollTop=paper.querySelector('.paper-content').scrollTop;
  wrap.inert=true;
  wrap.setAttribute('aria-hidden','true');
  paper.replaceWith(wrap);
  wrap.append(paper);
  paper.querySelector('.paper-content').scrollTop=scrollTop;
  paper.style.transform='none';
  // Keep signatures and lettering on the flat part. The right quarter bends
  // along a cylindrical arc; once its tangent passes vertical we see its back.
  const start=.72*w, count=36, step=(w-start)/count;
  const reverse=paper.cloneNode(false);
  reverse.className='paper';reverse.style.cssText='position:absolute;inset:0;width:100%;height:100%;filter:none';
  const parts=[];
  for(let i=0;i<count;i++){
    const x=start+i*step;
    const strip=document.createElement('div'),front=paper.cloneNode(true),back=reverse.cloneNode(true);
    strip.style.cssText='position:absolute;top:0;left:'+x+'px;width:'+(step+1.05)+'px;height:100%;overflow:hidden;transform-origin:0 50%';
    for(const face of [front,back])Object.assign(face.style,{position:'absolute',left:-x+'px',top:'0',width:w+'px',height:h+'px',filter:'none'});
    const shade=document.createElement('div');shade.style.cssText='position:absolute;inset:0;background:#6f563f';
    strip.style.zIndex='4';front.style.zIndex='0';back.style.zIndex='1';shade.style.zIndex='2';strip.append(front,back,shade);wrap.append(strip);
    front.querySelector('.paper-content').scrollTop=scrollTop;
    parts.push({strip,back,shade});
  }
  paper.style.clipPath='inset(-4% '+(w-start-.4)+'px -4% -4%)';
  const moves=[],sets=parts.map(()=>({face:[],back:[],shade:[]}));
  for(let i=0;i<=48;i++){
    const t=i/48, bend=Math.min(1,t/.43), strength=bend*bend*(3-2*bend);
    const drift=Math.max(0,(t-.13)/.87);const slide=.025*t+.975*drift*drift*drift*(4-3*drift);
    const phi=2.78*strength;
    moves.push({transform:'translateX('+((innerWidth+w)*.64*slide)+'px) '+pose});
    for(let j=0;j<count;j++){
      const u=j/count, a=u*phi, b=(j+1)/count*phi;
      const R=(w-start)/(phi||1);
      const X=phi?R*Math.sin(a):j*step,Z=phi?R*(1-Math.cos(a)):0;
      const dx=phi?R*(Math.sin(b)-Math.sin(a)):step,dz=phi?R*(Math.cos(a)-Math.cos(b)):0;
      const scale=1+Z/(w*3.5);
      sets[j].face.push({transform:'matrix('+[dx/step,-.64*dz/step,0,scale,X-j*step,-.64*Z].join(',')+')'});
      sets[j].back.push({opacity:a<Math.PI/2?0:1});
      sets[j].shade.push({opacity:.19*Math.sin(a)**2});
    }
  }
  const opts={duration,fill:'both',easing:'linear'};
  const animations=[wrap.animate(moves,opts)];
  wrap.style.filter='drop-shadow(-2px 5px 4px #47352248)';
  parts.forEach(({strip,back,shade},i)=>animations.push(strip.animate(sets[i].face,opts),back.animate(sets[i].back,opts),shade.animate(sets[i].shade,opts)));
  return animations;
}
