'use strict';

// The left part stays live. Only the leading band is printed to a texture, so
// the moving letters, paper fibres and torn edge all follow the same surface.
const shoppingCurvedEntry=(()=>{
  const columns=12;

  function printBand(sheet,images,full=false){
    const pose=sheet.style.transform;
    sheet.style.transform='none';
    try{
      const box=sheet.getBoundingClientRect(),width=box.width,height=box.height;
      const hinge=full?0:Math.floor(width*.60),bleed=full?0:width*.03;
      const bandWidth=Math.ceil(width+bleed-hinge);
      const ratio=Math.min(2,window.devicePixelRatio||1,2048/height);
      const texture=document.createElement('canvas');
      texture.width=Math.ceil(bandWidth*ratio);texture.height=Math.ceil(height*ratio);
      const ctx=texture.getContext('2d');
      ctx.scale(texture.width/bandWidth,texture.height/height);ctx.translate(-hinge,0);
      const paperWidth=width+2*bleed;
      const isMain=sheet.classList.contains('private-main-paper');
      ctx.fillStyle=isMain?'#e8bfcb':'#f3ede4';
      ctx.fillRect(-bleed+paperWidth*.05,10,paperWidth*.90,height-20);
      for(const [part,y,h] of [['body',52.5,height-105],['bottom',height-66,66],['top',0,68]]){
        const art=images.get('shopping-paper-'+(isMain?'rose-':'')+part+'.webp');
        if(!art?.naturalWidth)return null;
        ctx.drawImage(art,-bleed,y,paperWidth,h);
      }
      const backTexture=document.createElement('canvas');
      backTexture.width=texture.width;backTexture.height=texture.height;
      backTexture.getContext('2d').drawImage(texture,0,0);

      const scroll=sheet.querySelector('.paper-content').getBoundingClientRect();
      function text(node,style){
        const range=document.createRange(),str=node.textContent;
        const ink=style.color;
        ctx.font=style.fontStyle+' '+style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
        ctx.fillStyle=ink;
        // A word normally has one range rectangle. Split only a word that
        // actually wraps, and retain the real DOM positions for each line.
        function run(from,to){
          range.setStart(node,from);range.setEnd(node,to);
          const rects=range.getClientRects();
          if(rects.length>1&&to-from>1){
            const mid=from+Math.floor((to-from)/2);run(from,mid);run(mid,to);return;
          }
          const r=rects[0];
          if(!r||r.right<box.left+hinge)return;
          const word=str.slice(from,to),metrics=ctx.measureText(word);
          const ascent=metrics.fontBoundingBoxAscent??parseFloat(style.fontSize)*.9;
          const descent=metrics.fontBoundingBoxDescent??parseFloat(style.fontSize)*.25;
          const baseline=r.top-box.top+(r.height+ascent-descent)/2;
          ctx.fillText(word,r.left-box.left,baseline);
          if(style.textDecorationLine.includes('line-through')){
            ctx.fillRect(r.left-box.left,baseline-ascent*.32,r.width,1);
          }
        }
        if(style.textOverflow==='ellipsis'){
          const el=node.parentElement,r=el.getBoundingClientRect(),ascent=parseFloat(style.fontSize)*.9;
          const left=parseFloat(style.paddingLeft)||0,right=parseFloat(style.paddingRight)||0;
          const value=ShoppingPeopleNote.fitText(ctx,str,el.clientWidth-left-right);
          ctx.fillText(value,r.left-box.left+left,r.top-box.top+(parseFloat(style.paddingTop)||0)+ascent);
          if(style.textDecorationLine.includes('line-through'))ctx.fillRect(r.left-box.left+left,r.top-box.top+ascent*.7,ctx.measureText(value).width,1);
          return;
        }
        for(const m of str.matchAll(/\S+/gu))run(m.index,m.index+m[0].length);
      }
      function paint(el){
        if(el.hidden||(!full&&el.id==='noteMount')||el.matches('input,template,svg:not(.shopping-buyer-cart),style,script'))return;
        const r=el.getBoundingClientRect();
        if(!r.width||!r.height||r.right<box.left+hinge-1||r.top>box.bottom||r.bottom<box.top)return;
        if(el.closest('.paper-content')&&(r.bottom<scroll.top||r.top>scroll.bottom))return;
        const style=getComputedStyle(el),x=r.left-box.left,y=r.top-box.top;
        if(style.visibility==='hidden')return;
        if((full||el.classList.contains('create-list'))&&style.backgroundColor!=='rgba(0, 0, 0, 0)'){
          ctx.fillStyle=style.backgroundColor;
          if(el.classList.contains('create-list')){
            ctx.beginPath();ctx.roundRect(x,y,r.width,r.height,Math.min(parseFloat(style.borderTopLeftRadius)||25,r.height/2));ctx.fill();
          }else ctx.fillRect(x,y,r.width,r.height);
        }
        if(full&&el.classList.contains('people-note'))ShoppingPeopleNote.paintBackground(ctx,el,box);
        ctx.save();
        if(el.classList.contains('shopping-buyer-cart')){
          ctx.translate(x,y);ctx.scale(r.width/24,r.height/24);ctx.strokeStyle=style.color;ctx.lineWidth=1.4;ctx.lineCap=ctx.lineJoin='round';
          for(const path of el.querySelectorAll('path'))ctx.stroke(new Path2D(path.getAttribute('d')));
          ctx.restore();return;
        }
        if(el.classList.contains('paper-content')){
          ctx.beginPath();ctx.rect(x,y,r.width,r.height);ctx.clip();
        }
        for(const [size,color,lineY] of [[style.borderTopWidth,style.borderTopColor,y],
          [style.borderBottomWidth,style.borderBottomColor,y+r.height-parseFloat(style.borderBottomWidth)]]){
          const h=parseFloat(size);
          if(h){ctx.fillStyle=color;ctx.fillRect(x,lineY,r.width,h);}
        }
        if(el instanceof HTMLImageElement && el.complete && el.naturalWidth){
          const scale=Math.min(r.width/el.naturalWidth,r.height/el.naturalHeight);
          const w=el.naturalWidth*scale,h=el.naturalHeight*scale;
          ctx.drawImage(el,x+(r.width-w)/2,y+(r.height-h)/2,w,h);
        }
        for(const child of el.childNodes){
          if(child.nodeType===Node.ELEMENT_NODE)paint(child);
          else if(child.nodeType===Node.TEXT_NODE&&child.textContent.trim())text(child,style);
        }
        ctx.restore();
      }
      paint(sheet);
      return {texture,backTexture,hinge,width:bandWidth,height,ratio,pose};
    }finally{sheet.style.transform=pose;}
  }

  // Paint once, then let the compositor interpolate the cylindrical bend.
  // Each narrow surface contains pixels, rather than another copy of the list.
  function begin(sheet,images,duration,animations){
    const wrapper=document.createElement('div');
    const clip=sheet.style.clipPath,note=sheet.querySelector('#noteMount');
    const noteVisibility=note.style.visibility;
    let noteOverlay,disposed=false;
    function dispose(){
      if(disposed)return;disposed=true;
      note.style.visibility=noteVisibility;
      noteOverlay?.remove();wrapper.remove();sheet.style.clipPath=clip;
      window.removeEventListener('resize',dispose);window.removeEventListener('pagehide',dispose);
    }
    try{
      const face=printBand(sheet,images);
      if(!face)return null;
      wrapper.className='curved-paper-face';wrapper.setAttribute('aria-hidden','true');
      wrapper.style.transform=face.pose;
      const step=face.width/columns;
      if(!note.hidden){
        let left=0,top=-sheet.querySelector('.paper-content').scrollTop;
        for(let node=note;node&&node!==sheet;node=node.offsetParent){left+=node.offsetLeft;top+=node.offsetTop;}
        const width=note.offsetWidth,height=note.offsetHeight;
        const printedNote=note.cloneNode(true);
        printedNote.removeAttribute('id');
        for(const element of printedNote.querySelectorAll('[id]'))element.removeAttribute('id');
        note.style.visibility='hidden';
        noteOverlay=document.createElement('div');
        noteOverlay.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:4;transform:'+face.pose;
        const position=document.createElement('div');
        position.style.cssText='position:absolute;left:'+left+'px;top:'+top+'px;width:'+width+'px;height:'+height+'px';
        position.append(printedNote);noteOverlay.append(position);sheet.before(noteOverlay);
      }
      function pixels(source,index){
        const canvas=document.createElement('canvas'),sourceWidth=source.width/columns;
        canvas.width=Math.ceil(sourceWidth);canvas.height=source.height;
        canvas.style.width=(step+.6)+'px';canvas.style.height=face.height+'px';
        canvas.getContext('2d').drawImage(source,index*sourceWidth,0,sourceWidth,source.height,0,0,canvas.width,canvas.height);
        return canvas;
      }
      for(let i=0;i<columns;i++){
        const strip=document.createElement('div');
        strip.style.cssText='left:'+(face.hinge+i*step)+'px;top:0;width:'+(step+.6)+'px;height:'+face.height+'px;overflow:visible;transform-origin:0 0;will-change:transform';
        const front=pixels(face.texture,i),back=pixels(face.backTexture,i);
        for(const canvas of [front,back])canvas.style.cssText+=';position:absolute;inset:0;will-change:auto';
        strip.append(front,back);wrapper.append(strip);
        const frames=[],frontFrames=[],backFrames=[];
        for(let k=0;k<=60;k++){
          const t=k/60,landing=Math.max(0,Math.min(1,(t-.36)/.56));
          const angle=2.62*(1-landing*landing*(3-2*landing));
          const a=i/columns*angle,b=(i+1)/columns*angle;
          const radius=angle?face.width/angle:0;
          const x=angle?radius*Math.sin(a):i*step,z=angle?radius*(1-Math.cos(a)):0;
          const dx=angle?radius*(Math.sin(b)-Math.sin(a)):step;
          const dy=angle?-.65*radius*(Math.cos(a)-Math.cos(b)):0;
          frames.push({offset:t,transform:'matrix('+[dx/step,dy/step,0,1,x-i*step,-.65*z].join(',')+')'});
          frontFrames.push({offset:t,opacity:dx>=0?1:0,easing:'steps(1,end)'});
          backFrames.push({offset:t,opacity:dx<0?1:0,easing:'steps(1,end)'});
        }
        for(const [element,keyframes] of [[strip,frames],[front,frontFrames],[back,backFrames]]){
          const animation=element.animate(keyframes,{duration,fill:'both',easing:'linear'});
          animation.pause();animation.currentTime=0;animations.push(animation);
        }
      }
      sheet.before(wrapper);
      sheet.style.clipPath='inset(-20% '+(sheet.offsetWidth-face.hinge-1)+'px -20% -10%)';
      window.addEventListener('resize',dispose,{once:true});window.addEventListener('pagehide',dispose,{once:true});
      return dispose;
    }catch{dispose();return null;}
  }
  return {begin,snapshot:(sheet,images)=>printBand(sheet,images,true)};
})();
