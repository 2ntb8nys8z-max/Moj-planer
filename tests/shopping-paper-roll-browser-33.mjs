import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium} from 'playwright';

const browser=await chromium.launch(process.env.PLANNER_CHROMIUM?{executablePath:process.env.PLANNER_CHROMIUM}:{});
async function checkRoll(count,width,reduce=false){
  const page=await browser.newPage({viewport:{width,height:800},hasTouch:true,reducedMotion:'reduce'});
  try{
    const members=Array.from({length:count-1},(_,id)=>({id:String(id),nick:id<2?'Zosia':'Osoba '+id}));
    const lists=[{id:'one',shared:true,title:'Zakupy',members,hadGuests:true,items:[{id:'a',text:'Chleb'}]}];
    await page.route('https://paper.test/**',route=>{
      const {pathname}=new URL(route.request().url());
      if(pathname==='/')return route.fulfill({contentType:'text/html',body:
        '<script>window.ownerPaperData={list:async()=>'+JSON.stringify(lists)+',activate(){},refresh(){},controls(id,mode){window.opened.push([id,mode])}};window.opened=[]</script>'+
        '<iframe data-initial-id="one" style="position:fixed;inset:0;border:0;width:100%;height:100%" src="/shopping-owner.html"></iframe>'});
      return route.fulfill({path:path.resolve(pathname.slice(1))});
    });
    await page.goto('https://paper.test/');
    const frame=page.frameLocator('iframe'),note=frame.locator('#noteMount aside');
    const toggle=frame.locator('#people'),rows=frame.locator('#rows');
    await toggle.waitFor();
    const rowsBefore=await rows.boundingBox();
    const closed=await note.boundingBox();
    await page.emulateMedia({reducedMotion:reduce?'reduce':'no-preference'});
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now()+250));
    const tap=()=>toggle.evaluate(button=>button.click());
    const height=async()=>(await note.boundingBox()).height;
    await tap();
    if(!reduce){
      await page.clock.runFor(90);
      const profile=frame.locator('.note-flap g path[d]').first();
      const earlyCurve=await profile.getAttribute('d');
      await page.clock.runFor(160);
      assert.notEqual(await profile.getAttribute('d'),earlyCurve,'the moving edge changes curvature');
      const halfway=await height();
      assert.ok(halfway>closed.height);
      await toggle.evaluate(b=>b.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
      assert.equal(await height(),halfway,'dismissing mid-roll preserves the current shape');
      await page.clock.runFor(48);
      assert.ok(await height()<halfway,'Escape reverses the roll immediately');
      await tap();await page.clock.runFor(950);
    }
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    const open=await note.boundingBox();
    assert.ok(open.height>closed.height);
    assert.deepEqual(await rows.boundingBox(),rowsBefore);
    const names=frame.locator('#peopleNames ul');
    assert.equal(await names.locator('li').count(),count-1);
    assert.equal(await names.evaluate(list=>list.scrollHeight>list.clientHeight),count>5);
    // The preview stays open until the idle timeout and never opens access by itself.
    await page.clock.runFor(reduce?2400:1450);
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    await page.clock.runFor(101);
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    if(!reduce)await page.clock.runFor(950);
    assert.deepEqual(await note.boundingBox(),closed);
    assert.deepEqual(await page.evaluate(()=>window.opened),[]);
    await tap();await tap();
    assert.deepEqual(await page.evaluate(()=>window.opened),[['one','members']]);
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    return open.height;
  }finally{await page.close();}
}
try{
  const short=await checkRoll(2,320);
  const five=await checkRoll(5,390);
  assert.ok(five>short+50,'a five-person note unrolls further');
  await checkRoll(11,390);
  await checkRoll(1,390,true);
  await checkRoll(5,390,true);
  console.log('Participants note: continuous curl, mid-roll reversal, measured list height, overflow, fixed products and reduced motion passed.');
}finally{await browser.close();}
