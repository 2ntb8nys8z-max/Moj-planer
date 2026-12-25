'use strict';
// A single small surface is shared by all calendar sheets. Pointer capture
// and the five-minute grid stay on the original timeline button.
window.OktiPaperLift=(()=>{
function renderer(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=312;
  canvas.style.cssText='position:absolute;top:-60px;left:-60px;width:120px;height:120px;pointer-events:none';
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:true});
  if(!gl)return null;
  const program=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,`
    attribute vec3 p;
    attribute vec3 normal;
    attribute vec2 uv;
    varying vec2 coord;
    varying vec3 n;
    void main(){
      float w=1.0-p.z/290.0;
      gl_Position=vec4(p.x/60.0,-p.y/60.0,-p.z/120.0,w);
      coord=uv;
      n=normal;
    }`],[gl.FRAGMENT_SHADER,`
    precision mediump float;
    varying vec2 coord;
    varying vec3 n;
    uniform sampler2D face;
    void main(){
      vec4 c=texture2D(face,coord);
      vec3 N=normalize(n);
      vec3 L=normalize(vec3(-.44,-.70,.92));
      float shape=dot(N,L)-L.z;
      float factor=1.0+shape*.325;
      float glint=.026*pow(max(0.0,dot(N,normalize(L+vec3(0.,0.,1.)))),15.0);
      gl_FragColor=vec4((c.rgb*factor+glint)*c.a,c.a);
    }`]]){
    const sh=gl.createShader(kind);gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);gl.deleteShader(sh);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const texture=gl.createTexture();
  const surface=document.createElement('canvas');surface.width=350;surface.height=360;
  const g=surface.getContext('2d');
  gl.bindTexture(gl.TEXTURE_2D,texture);
  for(const direction of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,direction,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  const C=38,R=48,N=C+1;
  const a=new Float32Array(8*N*(R+1)),tri=[];
  for(let j=0;j<=R;j++)for(let i=0;i<=C;i++){
    const v=j*N+i;
    a[8*v+6]=i/C;a[8*v+7]=j/R;
    if(j&&i)tri.push(v-N-1,v-N,v,v-N-1,v,v-1);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(tri),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  for(const [id,n,offset] of [['p',3,0],['normal',3,12],['uv',2,24]]){
    const j=gl.getAttribLocation(program,id);gl.enableVertexAttribArray(j);
    gl.vertexAttribPointer(j,n,gl.FLOAT,false,32,offset);
  }
  gl.enable(gl.DEPTH_TEST);
  const {sin,cos,hypot,max,min,PI}=Math;
  function attach(img,note,host){
    if(gl.isContextLost())return null;
    const pigment=getComputedStyle(note,'::before').filter;
    g.clearRect(0,0,350,360);
    g.save();
    if('filter' in g)g.filter=pigment;
    g.drawImage(img,0,30,350,330);
    g.restore();
    // Some mobile engines support CSS filters only.
    canvas.style.filter='filter' in g?'':pigment;
    const text=note.querySelector('span'),style=getComputedStyle(text);
    g.fillStyle=style.color;g.font='650 29.25px '+style.fontFamily;
    const words=text.textContent.trim().split(/\s+/);
    let line='',y=116;
    for(const word of words){
      const next=line?line+' '+word:word;
      if(line && g.measureText(next).width>283 && y<184){
        g.fillText(line,30,y,283);y+=34;line=word;
      }else line=next;
      if(line.length>110)break;
    }
    while(line.length>1 && g.measureText(line).width>283)line=line.slice(0,-2)+'…';
    g.fillText(line,30,y,283);
    g.save();g.translate(175,30);g.rotate(-.05236);
    g.fillStyle='rgba(203,187,139,.53)';g.fillRect(-65,-20,130,40);g.restore();
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,surface);
    host.append(canvas);
    let speed=0,along=0,across=0,phase=.42,lastX,lastY,pickup=0,oldLift=0;
    return function draw(lift,x,y,dt){
      if(gl.isContextLost())throw Error('Paper surface lost');
      if(lastX===undefined){lastX=x;lastY=y;}
      // Wake up quickly after a pause, but count the full elapsed time
      // when damping the sheet, even if the device has missed frames.
      if(x!==lastX || y!==lastY)dt=min(.06,dt);
      const vx=(x-lastX)/dt,vy=(y-lastY)/dt;
      lastX=x;lastY=y;
      const flow=hypot(vx,vy),target=Math.tanh(flow/98);
      const smooth=1-Math.exp(-dt/.087);
      speed+=(target-speed)*smooth;
      across+=(Math.tanh(vx/100)-across)*smooth;
      along+=(Math.tanh(vy/110)-along)*smooth;
      pickup=pickup*Math.exp(-dt/.104)+max(0,lift-oldLift)*.66;
      oldLift=lift;
      if(speed<.008)speed=across=along=0;
      if(pickup<.008)pickup=0;
      phase+=dt*(1.15+.66*speed)*2*PI;
      const strength=lift*min(1,speed+pickup);
      const k=1+1.2*lift, w=35*k,h=33*k;
      const roll=(5-9*lift-3.8*across+strength*1.35*sin(phase-.45))*PI/180;
      const ax=(-.21*along-.08*strength+.082*strength*sin(phase+.6)-pickup*.25)*lift;
      const ay=(.175*across+.060*strength*cos(phase))*lift;
      const S=sin(roll),A=cos(roll),E=sin(ax),F=cos(ax),H=sin(ay),I=cos(ay);
      // Integrate unit tangents along the page. A loose edge can curl without stretching the sheet.
      for(let i=0;i<=C;i++){
        const u=i/C*2-1;
        let Y=-.5*h-3*k,Z=0;
        for(let j=0;j<=R;j++){
          const t=max(0,(j*36/R-3)/33);
          const mid=max(0,((j-.5)*36/R-3)/33);
          const bend=phase-5.7*mid-1.6*u+.28*sin(.55*phase+u);
          const theta=strength*(.10+mid*(.44+.66*mid))*
            (.69*sin(bend)+.28*sin(phase*1.32-3.7*mid+2.35*u+.7)+.15)
            +lift*.25*across*mid*u;
          if(j){Y+=cos(theta)*36*k/R;Z+=sin(theta)*36*k/R;}
          const curl=strength*(.8+3.1*t)*u*u*(.57+.43*sin(phase-3.5*t+1.2*u));
          const X=.5*w*u - strength*u*u*u*(.18+1.05*t);
          const z=Z+curl;
          const ry=Y*F-z*E,rz=Y*E+z*F;
          const rx=X*I+H*rz,depth=rz*I-X*H;
          const p=8*(j*N+i);
          a[p]=rx*A-ry*S;a[p+1]=rx*S+ry*A;a[p+2]=depth;
        }
      }
      for(let j=0;j<=R;j++)for(let i=0;i<=C;i++){
        const p=8*(j*N+i),l=i?p-8:p,r=i<C?p+8:p,b=j<R?p+8*N:p,t=j?p-8*N:p;
        const ux=a[r]-a[l],uy=a[r+1]-a[l+1],uz=a[r+2]-a[l+2];
        const vx=a[b]-a[t],vy=a[b+1]-a[t+1],vz=a[b+2]-a[t+2];
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,inv=1/hypot(nx,ny,nz);
        a[p+3]=nx*inv;a[p+4]=ny*inv;a[p+5]=nz*inv;
      }
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER,a,gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES,tri.length,gl.UNSIGNED_SHORT,0);
      host.style.filter='drop-shadow(2px '+(2+lift*6.6+strength*1.3*sin(phase-.5)).toFixed(2)+'px '+(1.5+lift*4.0+strength*.65).toFixed(2)+'px rgba(48,38,16,.27))';
      host.classList.add('has-mesh');
      return speed>0 || pickup>0;
    };
  }
  canvas.addEventListener('webglcontextlost',()=>{
    canvas.parentElement?.classList.remove('has-mesh');
    canvas.remove();shared=null;
  });
  return {attach};
}

let shared,queued=false,clear;
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function prepare(){
  if(queued || shared!==undefined || reduced())return;
  queued=true;
  const init=()=>{
    queued=false;
    try{shared=renderer();}catch{shared=null;}
  };
  if(window.requestIdleCallback)window.requestIdleCallback(init,{timeout:1000});
  else setTimeout(init,250);
}
function start(row,note,drag){
  clear?.();
  const host=document.createElement('div'),flat=note.cloneNode(true);
  host.className='cal-paper-lift';
  host.setAttribute('aria-hidden','true');
  const css=getComputedStyle(note);
  host.style.setProperty('--sheet',css.getPropertyValue('--sheet'));
  host.style.setProperty('--pigment',getComputedStyle(note,'::before').filter);
  const box=note.parentElement.getBoundingClientRect();
  const left=box.left+box.width/2-drag.center,top=box.top+box.height/2-drag.origin;
  const still=reduced();
  if(!still)prepare();
  const img=new Image();
  if(!still){
    const src=getComputedStyle(note,'::before').backgroundImage.match(/^url\(["']?([^"']+?)["']?\)$/);
    if(src)img.src=src[1];
  }
  const began=performance.now();
  let time=began,level=0,x=0,y=0,draw,ending=0,closed=false;
  host.append(flat);
  document.body.append(host);
  row.classList.add('is-lifted');
  let landingRow;
  function remove(){
    if(closed)return;
    closed=true;
    cancelAnimationFrame(ending);
    host.remove();host.replaceChildren();
    row.classList.remove('is-lifted');
    landingRow?.classList.remove('is-lifted');
    if(clear===remove)clear=null;
  }
  clear=remove;
  function show(px,py,lift,now){
    const dt=Math.max(.001,(now-time)/1000);
    time=now;x=px;y=py;level=lift;
    host.style.transform='translate3d('+x+'px,'+y+'px,0)';
    flat.style.transform='rotate('+(5-9*level)+'deg) scale('+(1+1.2*level)+')';
    if(still)return false;
    try{
      if(draw===undefined && shared && img.complete && img.naturalWidth)draw=shared.attach(img,note,host);
      if(draw)return draw(lift,drag.x+drag.dx,drag.y+drag.dy,dt);
    }catch{
      // Texture decoding, context loss or GPU failure must never block a drag.
      host.querySelector('canvas')?.remove();
      host.classList.remove('has-mesh');host.style.filter='';draw=null;
    }
    return false;
  }
  function move(cx,cy,now){
    if(closed)return false;
    if(!row.isConnected){remove();return false;}
    const t=still?1:Math.max(0,Math.min(1,(now-began)/200));
    const lift=1-(1-t)**3;
    const aimX=left+cx,aimY=top+cy;
    const targetX=left+Math.min(drag.width-48,Math.max(96,cx));
    const targetY=Math.max(50,Math.min(aimY,drag.y+drag.dy)-78);
    const waving=show(aimX+(targetX-aimX)*lift,aimY+(targetY-aimY)*lift,lift,now);
    return t<1 || waving;
  }
  function drop(button){
    if(closed || still || !button.isConnected || level===0){remove();return;}
    landingRow=button.closest('.cal-paper');
    landingRow?.classList.add('is-lifted');
    // Read the final position after snapping and resolving adjacent notes.
    const dest=button.getBoundingClientRect(),toX=dest.left+dest.width/2,toY=dest.top+dest.height/2;
    const startX=x,startY=y,startLift=level,release=performance.now();
    function settle(now){
      if(closed || !button.isConnected || now-release>=200){remove();return;}
      const t=Math.max(0,(now-release)/200),p=t*t*(3-2*t);
      show(startX+(toX-startX)*p,startY+(toY-startY)*p,startLift*(1-p),now);
      ending=requestAnimationFrame(settle);
    }
    ending=requestAnimationFrame(settle);
  }
  move(drag.center,drag.origin,began);
  return {move,drop,remove};
}
return {prepare,start,clear:()=>clear?.()};
})();
