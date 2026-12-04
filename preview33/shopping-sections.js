'use strict';
// One visibility/count rule for the owner, guest and covered paper snapshots.
const ShoppingSections=(()=>{
 function update({pendingHeading,pendingCount,pendingRows,finished,boughtLabel},pending,bought,animate=false){
  const heads=[[pendingHeading,pending>0],[boughtLabel,bought>0]];
  pendingHeading.hidden=pending===0;
  pendingRows.hidden=pending===0&&bought>0;
  finished.hidden=bought===0;
  if(!bought)finished.open=false;
  pendingCount.textContent=pending?'('+pending+')':'';
  boughtLabel.querySelector('[data-section-count]').textContent=bought?'('+bought+')':'';
  for(const [heading,visible] of heads){
   const known=heading.dataset.sectionVisible;
   if(animate&&visible&&known==='false'&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&heading.animate){
    heading.animate([{opacity:0,transform:'translateY(-5px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'});
   }
   heading.dataset.sectionVisible=String(visible);
  }
 }
 return {update};
})();
