import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,devices} from 'playwright';
import permissions from './permission-fixture.cjs';

const origin='https://2ntb8nys8z-max.github.io',prefix='/Moj-planer/';
const browser=await chromium.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
try {
  const page=await browser.newPage({...devices['iPhone 13'],serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Europe/Warsaw'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(['blob:','data:'].includes(u.protocol))return r.continue();
    if(u.origin!==origin||!u.pathname.startsWith(prefix)||r.request().method()!=='GET')return r.abort();
    return r.fulfill({path:path.resolve(u.pathname.slice(prefix.length)||'index.html')});
  });
  const date=days=>new Date(Date.UTC(2026,2,20+days,12));
  await page.clock.setFixedTime(date(0));
  await page.goto(origin+prefix);await permissions.dismissInitialPermissions(page);
  await page.evaluate(()=>{
    for(let i=0;i<8;i++){
      const taskPaper=makeTaskPaper(null,'Kolor '+i);
      taskPaper.surface=i;
      addIdea({text:'Kolor '+i,createdAt:'2026-03-20',taskPaper});
    }
  });
  const stored=()=>page.evaluate(()=>oktiTaskBoard.list().map(({id,surface,createdAt,position,clock})=>({id,surface,createdAt,position,clock})));
  const before=await stored();
  const board=page.frameLocator('#taskBoardDialog iframe'),notes=board.locator('.note');
  const tones=['plum','blue','honey','sage','honey','plum','sage','honey'];
  let palette;
  for(const [days,level] of [[0,1],[2,2],[5,3],[11,4]]){
    if(days){
      await page.clock.setFixedTime(date(days));
      await page.reload();await permissions.dismissInitialPermissions(page);
    }
    await page.locator('#phoneTasks').tap();
    await notes.first().waitFor();
    assert.equal(await notes.count(),8);
    const colors=await notes.evaluateAll(async entries=>{
      const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
      return Promise.all(entries.map(async el=>{
        const art=getComputedStyle(el,'::after').backgroundImage;
        const pigment=getComputedStyle(el).getPropertyValue('--pigment').trim();
        const img=new Image();
        img.src=new URL(art.slice(5,-2),document.baseURI).href;await img.decode();
        const canvas=document.createElement('canvas');canvas.width=canvas.height=120;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.filter=pigment;
        assertFilter(ctx.filter);
        ctx.drawImage(img,0,0,120,120);
        const {data}=ctx.getImageData(36,36,48,48);
        const rgb=[[],[],[]],luma=[];
        for(let i=0;i<data.length;i+=4) if(data[i+3]>240){
          for(let c=0;c<3;c++)rgb[c].push(data[i+c]);
          luma.push(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]);
        }
        const med=rgb.map(median),lo=luma.sort((a,b)=>a-b)[Math.floor(luma.length*.10)],hi=luma[Math.floor(luma.length*.90)];
        function assertFilter(value){if(value==='none')throw Error('Browser did not apply paper pigment: '+pigment);}
        return {id:el.dataset.id,index:Number(el.dataset.index),age:Number(el.dataset.ageLevel),art,pigment,rgb:med,contrast:hi-lo};
      }));
    });
    assert.ok(colors.every(c=>c.age===level));
    for(const c of colors){
      assert.equal(c.index,before.find(t=>t.id===c.id).surface,'age never changes stored colour index');
      assert.ok(c.contrast>1,'photographic tonal detail retained');
      if(level===1)assert.match(c.art,new RegExp('sheet-'+c.index+'\\.webp'));
      else {
        const original=palette.find(p=>p.index===c.index);
        const diff=c.rgb.map((v,i)=>Math.abs(v-original.rgb[i]));
        console.log('Age',days,'colour',c.index,'RGB',c.rgb,'original',original.rgb,'delta',diff);
        assert.ok(Math.max(...diff)<=10,'aged paper retains original base colour: '+JSON.stringify(c));
        assert.match(c.art,level===2?/sheet-light(?:-alternate|-d|-f)?\.webp/:level===3?/sheet-medium(?:-[bdf])?\.webp/:/sheet-(?:peach-worn|worn-[bdf])\.webp/);
      }
    }
    if(level===1)palette=colors;
    if(process.env.OKTI_COLOR_SCREENSHOTS){
      await page.screenshot({path:process.env.OKTI_COLOR_SCREENSHOTS+'-'+level+'.png'});
    }
    if(level>=3){
      const first=level===3?'medium':'peach-worn', group=level===3?'medium':'worn';
      const cycle=[first,group+'-b',group+'-d',group+'-f'];
      assert.deepEqual(colors.map(c=>c.art.match(/sheet-([a-z-]+)[.]webp/)[1]),[...cycle,...cycle]);
    }
    if(level===2){
      const cycle=['sheet-light-alternate.webp','sheet-light.webp','sheet-light-d.webp','sheet-light-f.webp'];
      assert.deepEqual(colors.map(c=>c.art.match(/sheet-light[^?]*[.]webp/)[0]),[...cycle,...cycle]);
      assert.equal(await notes.locator('xpath=self::*[@data-alternate-paper]').count(),6);
    }
    // The timer theme also comes from the permanent colour, not the wear image.
    const selected=notes.first(),index=Number(await selected.getAttribute('data-index'));
    await selected.locator('.note-open').tap();
    assert.equal(await board.locator('.detail-paper').getAttribute('data-tone'),tones[index]);
    await board.locator('.detail-close').tap();
    assert.deepEqual(await stored(),before,'aging does not write or migrate stored tasks');
  }
  // The same calibrated pigment must also be used by the bending paper.
  await page.emulateMedia({reducedMotion:'no-preference'});
  const worn=notes.first();
  const rest=await worn.evaluate(el=>({filter:getComputedStyle(el,'::after').filter,art:getComputedStyle(el,'::after').backgroundImage}));
  const box=await worn.boundingBox();
  await page.mouse.move(box.x+box.width*.7,box.y+box.height*.5);await page.mouse.down();
  const peeling=worn.locator('.peel-face');
  await peeling.waitFor();
  const lifted=await peeling.evaluate(el=>({filter:getComputedStyle(el).filter,art:getComputedStyle(el.querySelector('.paper-strip')).backgroundImage}));
  assert.ok(rest.filter.startsWith(lifted.filter),'paper colour stays the same while it bends');
  assert.equal(lifted.art,rest.art);
  await page.mouse.up();
  await peeling.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('All eight saved paper colours survived all four real age levels; distinct photographed wear, timer palette and stored tasks preserved.');
}finally{await browser.close();}
