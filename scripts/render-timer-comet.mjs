// Reproduce the approved static light texture. The timer rotates it using its existing clock.
import fs from 'node:fs';
import {chromium} from 'playwright';
const browser=await chromium.launch(process.env.PLANNER_CHROMIUM ? {executablePath:process.env.PLANNER_CHROMIUM} : {});
try {
 const page=await browser.newPage();
 const data=await page.evaluate(()=>{
  const n=720,c=document.createElement('canvas');c.width=c.height=n;
  const ctx=c.getContext('2d'),im=ctx.createImageData(n,n),d=im.data;
  const R=.403,L=1.30,clamp=x=>Math.max(0,Math.min(1,x)),
        smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)},
        gauss=(x,s)=>Math.exp(-.5*(x/s)**2);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const X=(x+.5)/n-.5,Y=(y+.5)/n-.5,r=Math.hypot(X,Y),theta=Math.atan2(X,-Y);
    if(theta < -.26 || theta>L+.25)continue;
    const t=clamp(theta/L),behind=Math.max(0,theta),front=theta<0;
    const width=.039*Math.pow(1-t,1.42)+.0015,
          fade=1-smooth(.78,1.045,behind/L);
    const dist=front?Math.hypot(X,Y+R):Math.abs(r-R);
    const halo=.42*gauss(dist,width*.8+.015)*Math.pow(1-t,.52)*fade;
    const body=.98*(1-smooth(width*.50,width*1.12,dist))*Math.pow(1-t,.15)*fade;
    // Both the solid body and edge glow are neutral white, with no central line.
    const A=1-(1-clamp(halo))*(1-clamp(body));
    if(A<.002)continue;
    const j=(y*n+x)*4;
    d[j]=255;d[j+1]=255;d[j+2]=255;
    d[j+3]=Math.round(255*A);
  }
  ctx.putImageData(im,0,0);
  return c.toDataURL('image/png').split(',')[1];
 });
 fs.writeFileSync(new URL('../task-board/timer-comet-33-526.png',import.meta.url),Buffer.from(data,'base64'));
} finally { await browser.close(); }
