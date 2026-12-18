// Pre-render the accepted light geometry so the live timer only composites small sprites.
import fs from 'node:fs';
import {chromium} from 'playwright';
const browser=await chromium.launch(process.env.PLANNER_CHROMIUM ? {executablePath:process.env.PLANNER_CHROMIUM} : {});
try {
  const page=await browser.newPage();
  const images=await page.evaluate(()=>{
    const N=480,R=.403,L0=1.30,clamp=x=>Math.max(0,Math.min(1,x));
    const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
    const gauss=(x,s)=>Math.exp(-.5*(x/s)**2);
    function atlas({x,y,w,h,cols,count},alpha){
      const c=document.createElement('canvas');c.width=w*cols;c.height=h*Math.ceil(count/cols);
      const ctx=c.getContext('2d'),im=ctx.createImageData(w,h);
      const d=im.data,pixels=[];
      for(let py=0;py<h;py++)for(let px=0;px<w;px++){
        const X=(x+px+.5)/N-.5,Y=(y+py+.5)/N-.5;
        pixels.push({X,Y,r:Math.hypot(X,Y),theta:Math.atan2(X,-Y),
          headDist:Math.hypot(X,Y+R),phi:Math.atan2(Y+R,X),j:(py*w+px)*4});
      }
      for(let frame=0;frame<count;frame++){
        d.fill(0);
        const sample=alpha(frame);
        for(const p of pixels){
          const a=sample(p);
          if(a<.002)continue;
          d[p.j]=d[p.j+1]=d[p.j+2]=255;d[p.j+3]=Math.round(255*clamp(a));
        }
        ctx.putImageData(im,(frame%cols)*w,Math.floor(frame/cols)*h);
      }
      return c.toDataURL('image/png').split(',')[1];
    }
    const tail=atlas({x:128,y:0,w:352,h:285,cols:6,count:41},frame=>{
      const length=L0*frame/40;
      return ({theta,r,headDist})=>{
        let a=0;
        if(length>.006&&theta>=0&&theta<=length*1.05){
          const t=clamp(theta/length),w=.039*Math.pow(1-t,1.42)+.0015;
          const fade=1-smooth(.78,1.045,theta/length);
          const dist=Math.abs(r-R);
          const halo=.42*gauss(dist,w*.8+.015)*Math.pow(1-t,.52)*fade;
          const body=.98*(1-smooth(w*.50,w*1.12,dist))*Math.pow(1-t,.15)*fade;
          a=1-(1-clamp(halo))*(1-clamp(body));
        }
        if(theta<0||length<.22){
          const w=.0405,halo=.42*gauss(headDist,w*.8+.015);
          const body=.98*(1-smooth(w*.50,w*1.12,headDist));
          a=Math.max(a,1-(1-clamp(halo))*(1-clamp(body)));
        }
        return a;
      };
    });
    const head=atlas({x:120,y:0,w:240,h:168,cols:9,count:72},frame=>{
      const a=frame/72*2*Math.PI,pulse=.5+.5*Math.sin(a);
      const width=.0405*1.68*(1+.055*Math.sin(a));
      const sx=Math.sin(2*a)*width*.81,sy=-R-Math.cos(2*a)*width*.81;
      const sx2=Math.sin(-a+2.2)*width*.90,sy2=-R-Math.cos(-a+2.2)*width*.90;
      return ({X,Y,headDist,phi})=>{
        const irregular=1+.112*Math.sin(3*phi+2*a)+.062*Math.sin(5*phi-3*a)+.036*Math.sin(2*phi+a);
        const radius=width*irregular;
        const halo=(.54+.10*pulse)*gauss(headDist,radius*.76+.020);
        const body=.98*(1-smooth(radius*.53,radius*1.12,headDist));
        const sparkle=(.37+.11*pulse)*gauss(Math.hypot(X-sx,Y-sy),.014);
        const sparkle2=.28*gauss(Math.hypot(X-sx2,Y-sy2),.016);
        return 1-(1-clamp(halo))*(1-clamp(body))*(1-clamp(sparkle))*(1-clamp(sparkle2));
      };
    });
    return {tail,head};
  });
  for(const [name,data] of Object.entries(images))
    fs.writeFileSync(new URL('../task-board/timer-comet-'+name+'-33-527.png',import.meta.url),Buffer.from(data,'base64'));
} finally { await browser.close(); }
