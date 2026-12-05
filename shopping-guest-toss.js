// The recipient uses the same tessellation, draw functions and timing as the planner.
// Only the texture comes from the recipient's live layout.
const guestPaperArt=Promise.all(['shopping-paper-top.webp','shopping-paper-body.webp','shopping-paper-bottom.webp',$('addProductIcon').src,'shopping-top-tape-v2.webp'].map(async src=>{
  const image=new Image();
  image.src=src;
  await image.decode();
  return image;
})).catch(()=>null);
function guestPaperSnapshot(sheet,art){
  const bounds=sheet.getBoundingClientRect(),pad=24,w=bounds.width;
  // Keep the moving texture within mobile GPU limits even for a very long shopping list.
  const h=Math.min(bounds.height,innerHeight+w);
  if(!w||!h)return null;
  const texture=document.createElement('canvas'),ratio=shoppingPaperPixelRatio(w+2*pad,h+2*pad);
  texture.width=Math.ceil((w+2*pad)*ratio);texture.height=Math.ceil((h+2*pad)*ratio);
  const ctx=texture.getContext('2d');if(!ctx)return null;
  ctx.scale(ratio,ratio);ctx.translate(pad,pad);
  ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
  const [top,body,bottom,addIcon,tape]=art;
  ctx.drawImage(body,0,52,w,Math.max(1,bounds.height-104));
  ctx.drawImage(bottom,0,bounds.height-66,w,66);ctx.drawImage(top,0,0,w,68);
  const backTexture=document.createElement('canvas');
  backTexture.width=texture.width;backTexture.height=texture.height;
  backTexture.getContext('2d').drawImage(texture,0,0);
  // Closed details can retain layout rectangles in Safari. Use the same visibility
  // decision for every layer of the handwritten page, including checkboxes.
  function visibleRect(el){
    if(el.closest('[hidden], details:not([open]) #bought, .note-unfold[aria-hidden=true]'))return null;
    const rect=el.getBoundingClientRect();
    return rect.width&&rect.height&&rect.bottom>bounds.top&&rect.top<bounds.top+h?rect:null;
  }
  // Capture the note face before drawing its ink. CSS backgrounds and the
  // curl referenced by <use> would otherwise first appear on the live sheet.
  const note=sheet.querySelector('.people-note'),noteRect=visibleRect(note);
  if(noteRect){
    ShoppingPeopleNote.paintBackground(ctx,note,bounds);
    const tapeStyle=getComputedStyle(note,'::after');
    const tapeWidth=parseFloat(tapeStyle.width),tapeHeight=parseFloat(tapeStyle.height);
    ctx.save();
    ctx.translate(noteRect.left-bounds.left+noteRect.width*.48,noteRect.top-bounds.top+parseFloat(tapeStyle.top)+tapeHeight/2);
    ctx.rotate(-7*Math.PI/180);
    const scale=Math.min(tapeWidth/tape.naturalWidth,tapeHeight/tape.naturalHeight);
    const width=tape.naturalWidth*scale,height=tape.naturalHeight*scale;
    ctx.drawImage(tape,-width/2,-height/2,width,height);
    ctx.restore();
  }
  for(const row of sheet.querySelectorAll('.item')){
    const rect=visibleRect(row);
    if(!rect)continue;
    const style=getComputedStyle(row),line=parseFloat(style.borderBottomWidth);
    if(line){
      ctx.fillStyle=style.borderBottomColor;
      ctx.fillRect(rect.left-bounds.left,rect.bottom-bounds.top-line,rect.width,line);
    }
  }
  const walker=document.createTreeWalker(sheet,NodeFilter.SHOW_TEXT),range=document.createRange();
  let node;
  while((node=walker.nextNode())){
    const el=node.parentElement;
    if(!node.textContent.trim()||el.closest('svg, #shoppingInstall')||!visibleRect(el))continue;
    const st=getComputedStyle(el);
    ctx.font=[st.fontStyle,st.fontWeight,st.fontSize,st.fontFamily].join(' ');ctx.fillStyle=st.color;
    const metrics=ctx.measureText('Mg'),ascent=metrics.fontBoundingBoxAscent||parseFloat(st.fontSize)*.8,descent=metrics.fontBoundingBoxDescent||0;
    for(let i=0;i<node.length;i++){
      range.setStart(node,i);range.setEnd(node,i+1);
      const r=range.getBoundingClientRect();if(!r.width)continue;
      const x=r.left-bounds.left,y=r.top-bounds.top+(r.height-ascent-descent)/2+ascent;
      ctx.fillText(node.data[i],x,y);
      if(st.textDecorationLine.includes('line-through'))ctx.fillRect(x,y-ascent*.35,r.width,.9);
    }
  }
  const iconRect=visibleRect($('addProductIcon'));
  if(iconRect)ctx.drawImage(addIcon,iconRect.left-bounds.left,iconRect.top-bounds.top,iconRect.width,iconRect.height);
  for(const svg of sheet.querySelectorAll('svg')){
    if(svg.closest('#shoppingInstall'))continue;
    const r=visibleRect(svg),vb=svg.viewBox.baseVal;
    if(!r||!vb.width)continue;
    ctx.save();ctx.translate(r.left-bounds.left,r.top-bounds.top);ctx.scale(r.width/vb.width,r.height/vb.height);
    const restingCurl=svg.classList.contains('note-flap')&&svg.querySelector('use');
    const shapes=(restingCurl?$('restingPeopleCurl'):svg).querySelectorAll('path[d],circle');
    for(const shape of shapes){
      if(shape.classList.contains('ink')&&!svg.closest('[aria-pressed=true]'))continue;
      const st=getComputedStyle(shape);if(st.display==='none')continue;
      ctx.lineWidth=parseFloat(st.strokeWidth);
      ctx.globalAlpha=Number(st.opacity);ctx.lineCap='round';ctx.lineJoin='round';
      const path=new Path2D(shape.getAttribute('d')||'');
      if(shape.localName==='circle')path.arc(shape.cx.baseVal.value,shape.cy.baseVal.value,shape.r.baseVal.value,0,Math.PI*2);
      if(st.fill!=='none'&&!st.fill.startsWith('url(')){ctx.fillStyle=st.fill;ctx.fill(path)}
      if(st.stroke!=='none'){ctx.strokeStyle=st.stroke;ctx.stroke(path)}
    }
    ctx.restore();
  }
  ctx.restore();
  return {texture,backTexture,pad,width:w+2*pad,height:h+2*pad,center:{x:bounds.left+w/2,y:bounds.top+h/2},angle:0};
}
async function tossGuestPaper(sheet,art){
  const snapshot=guestPaperSnapshot(sheet,art);
  if(!snapshot)return;
  const canvas=document.createElement('canvas'),dpr=shoppingPaperPixelRatio(innerWidth,innerHeight);
  canvas.className='guest-toss';canvas.setAttribute('aria-hidden','true');
  canvas.width=Math.ceil(innerWidth*dpr);canvas.height=Math.ceil(innerHeight*dpr);
  const motion={canvas,snapshot,dpr,closing:false,plane:false};
  try{
    try{motion.gpu=prepareShoppingPaperGL(canvas,snapshot)}catch{motion.canvas=canvas.cloneNode()}
    snapshot.fallback=!motion.gpu;
    if(!motion.gpu&&!motion.canvas.getContext('2d'))return;
    document.body.append(motion.canvas);
    const width=innerWidth,height=innerHeight,begin=performance.now();
    await new Promise((resolve,reject)=>{
      function frame(now){
        if(document.hidden||reducedMotion()||innerWidth!==width||innerHeight!==height){resolve();return}
        try{
          const t=Math.min(1,(now-begin)/shoppingTossDuration);drawShoppingPaper(motion,t);
          if(t<1)requestAnimationFrame(frame);else resolve();
        }catch(error){reject(error)}
      }
      frame(begin);
    });
  }finally{motion.gpu?.dispose();motion.canvas.remove()}
}
