function createOctiMotion(actor) {
 const idle = 'macki-spoczynek.png?v=0915a4d0253d10fc';
 const asset = typeof fetch !== 'function' ? Promise.resolve(null) : fetch('macki-powrot.webp?v=e4b925ce3a1ae428').then(r => r.ok ? r.blob() : null).catch(() => null);
 let active = false, queued = false, generation = 0, url = '', timer;
 function show(src) { actor.src = src; }
 function reset() {
  generation++;
  actor.onload = actor.onerror = null;
  clearTimeout(timer);
  active = queued = false;
  show(idle);
  if (url) URL.revokeObjectURL(url);
  url = '';
 }
 async function start() {
  if (document.hidden || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  if (active) { queued = true; return; }
  active = true;
  const token = generation, data = await asset;
  if (token !== generation) return;
  if (!data) { reset(); return; }
  url = URL.createObjectURL(data);
  actor.onerror = reset;
  actor.onload = () => {
   actor.onload = null;
   timer = setTimeout(() => {
    const replay = queued;
    reset();
    if (replay) start();
   }, 5209);
  };
  show(url);
 }
 reset();
 return {start, reset};
}
