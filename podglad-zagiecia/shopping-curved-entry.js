'use strict';

// The left part stays live. Only the leading band is printed to a texture, so
// the moving letters, paper fibres and torn edge all follow the same surface.
const shoppingCurvedEntry=(()=>{
  const columns=44;

  function printBand(sheet,images){
    const pose=sheet.style.transform;
    sheet.style.transform='none';
    try{
      const box=sheet.getBoundingClientRect(),width=box.width,height=box.height;
      const hinge=Math.floor(width*.60),bleed=width*.03;
      const bandWidth=Math.ceil(width+bleed-hinge);
      const ratio=Math.min(2,window.devicePixelRatio||1,2048/height);
      const texture=document.createElement('canvas');
      texture.width=Math.ceil(bandWidth*ratio);texture.height=Math.ceil(height*ratio);
      const ctx=texture.getContext('2d');
      ctx.scale(texture.width/bandWidth,texture.height/height);ctx.translate(-hinge,0);
      const paperWidth=width+2*bleed;
      ctx.fillStyle='#f3ede4';
      ctx.fillRect(-bleed+paperWidth*.05,10,paperWidth*.90,height-20);
      for(const [part,y,h] of [['body',52.5,height-105],['bottom',height-66,66],['top',0,68]]){
        const art=images.get('shopping-paper-'+part+'.webp');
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
        for(const m of str.matchAll(/\S+/gu))run(m.index,m.index+m[0].length);
      }
      function paint(el){
        if(el.hidden||el.matches('input,template,svg,style,script'))return;
        const r=el.getBoundingClientRect();
        if(!r.width||!r.height||r.right<box.left+hinge-1||r.top>box.bottom||r.bottom<box.top)return;
        if(el.closest('.paper-content')&&(r.bottom<scroll.top||r.top>scroll.bottom))return;
        const style=getComputedStyle(el),x=r.left-box.left,y=r.top-box.top;
        if(style.visibility==='hidden')return;
        ctx.save();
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

  function mesh(face,angle,pad){
    const points=[];
    for(let i=0;i<=columns;i++){
      const u=i/columns,a=u*angle;
      const x=angle?face.width*Math.sin(a)/angle:face.width*u;
      const z=angle?face.width*(1-Math.cos(a))/angle:0;
      const light=1-.22*Math.sin(a)**2;
      for(const v of [0,1])points.push({u,v,x:2+x,y:pad+v*face.height-.65*z,z,light});
    }
    return {points};
  }

  // A cylindrical bend has straight vertical rulings. Each band is affine,
  // so the same projected mesh can also be painted on a single 2D canvas.
  function software(canvas,face,width,height){
    const ctx=canvas.getContext('2d');
    if(!ctx)return null;
    const rx=canvas.width/width,ry=canvas.height/height,step=face.width/columns;
    return {draw({points}){
      ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height);
      for(let i=0;i<columns;i++){
        const a=points[i*2],b=points[(i+1)*2],dx=b.x-a.x;
        if(Math.abs(dx)<.015)continue;
        const src=dx<0?face.backTexture:face.texture,sw=src.width/columns;
        ctx.setTransform(rx*dx/step,ry*(b.y-a.y)/step,0,ry,rx*a.x,ry*a.y);
        ctx.drawImage(src,i*sw,0,sw,src.height,0,0,step+.35,face.height);
        ctx.globalCompositeOperation='source-atop';ctx.fillStyle='rgba(53,38,19,'+(1-a.light)+')';
        ctx.fillRect(0,0,step+.35,face.height);ctx.globalCompositeOperation='source-over';
      }
    },dispose(){}};
  }

  // Print a short sequence once. During the entrance the compositor moves
  // a window over these frames in sync with the real stack.
  function begin(sheet,images,duration,animations){
    if(!sheet.querySelector('#noteMount').hidden)return null;
    let renderer,disposed=false;
    const wrapper=document.createElement('div'),clip=sheet.style.clipPath;
    function dispose(){
      if(disposed)return;
      disposed=true;
      window.removeEventListener('resize',dispose);
      window.removeEventListener('pagehide',dispose);
      wrapper.remove();sheet.style.clipPath=clip;renderer?.dispose();
    }
    try{
      const face=printBand(sheet,images);
      if(!face)return null;
      const pad=Math.ceil(face.width*.65)+8;
      const width=face.width+12,height=Math.ceil(face.height+pad+12);
      const across=6,down=3,count=across*down;
      const scale=Math.min(face.ratio,Math.sqrt(3200000/(width*height*count)),4092/(down*height),4092/(across*width));
      const tileWidth=Math.max(1,Math.floor(width*scale)),tileHeight=Math.max(1,Math.floor(height*scale));
      function atlas(){
        const c=document.createElement('canvas');
        c.width=tileWidth*across;c.height=tileHeight*down;
        c.style.width=(width*across)+'px';c.style.height=(height*down)+'px';
        return c;
      }
      let canvas=atlas(),paintTile;
      try{renderer=window.parent.prepareShoppingPaperGL(canvas,face,{cols:columns,rows:1},{width,height});}catch{renderer=null;}
      wrapper.dataset.renderer=renderer?'webgl':'canvas2d';
      if(renderer){
        paintTile=(shape,tile)=>renderer.draw(shape,1,tile);
      }else{
        canvas=atlas();
        const ctx=canvas.getContext('2d'),cell=document.createElement('canvas');
        cell.width=tileWidth;cell.height=tileHeight;
        renderer=software(cell,face,width,height);
        if(!ctx||!renderer)return null;
        paintTile=(shape,tile)=>{renderer.draw(shape);ctx.drawImage(cell,tile.x,tile.y);};
      }
      const frames=[];
      for(let i=0;i<count;i++){
        const step=i/(count-1),angle=2.62*(1-step*step*(3-2*step));
        const col=i%across,row=Math.floor(i/across);
        paintTile(mesh(face,angle,pad),{x:col*tileWidth,y:row*tileHeight,width:tileWidth,height:tileHeight});
        frames.push({offset:i===0?0:.36+.56*step,transform:'translate3d('+(-col*width)+'px,'+(-row*height)+'px,0)',easing:'steps(1,end)'});
      }
      frames.push({...frames[frames.length-1],offset:1});
      const view=document.createElement('div');
      Object.assign(view.style,{left:(face.hinge-2)+'px',top:-pad+'px',width:width+'px',height:height+'px'});
      wrapper.className='curved-paper-face';wrapper.setAttribute('aria-hidden','true');
      wrapper.style.transform=face.pose;
      view.append(canvas);wrapper.append(view);sheet.before(wrapper);
      const playback=canvas.animate(frames,{duration,fill:'both'});
      playback.pause();playback.currentTime=0;animations.push(playback);
      sheet.style.clipPath='inset(-20% '+(sheet.offsetWidth-face.hinge-1)+'px -20% -10%)';
      canvas.addEventListener('webglcontextlost',dispose,{once:true});
      window.addEventListener('resize',dispose,{once:true});
      window.addEventListener('pagehide',dispose,{once:true});
      return dispose;
    }catch{dispose();return null;}
  }
  return {begin};
})();
