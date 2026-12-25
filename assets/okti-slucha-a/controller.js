import { OktiListener } from './actor.js';

// The visualiser only reads a short moving window of samples. There is no
// speaker connection, recording buffer, MediaRecorder or network sink.
function makeMeter(context,stream) {
  const input = context.createMediaStreamSource(stream);
  const scope = context.createAnalyser();
  scope.fftSize = 1024;
  input.connect(scope);
  const data = new Float32Array(scope.fftSize);
  const levels = [0,0,0];
  return {
    read(dt) {
      scope.getFloatTimeDomainData(data);
      let power = 0;
      for (let i=0; i<data.length; ++i) power += data[i] * data[i];
      const db = 10 * Math.log10(power / data.length + 1e-12);
      const target = Math.min(1, Math.max(0, (db + 57) / 39));
      const smooth = (from, to, tau) => from + (to-from)*(1-Math.exp(-dt/tau));
      // Small attack and a slightly longer decay make the syllables readable.
      levels[0] = smooth(levels[0], target, target > levels[0] ? .024 : .084);
      levels[1] = smooth(levels[1], levels[0], .039);
      levels[2] = smooth(levels[2], levels[1], .044);
      return levels;
    },
    close() { input.disconnect(); scope.disconnect(); }
  };
}

// Only the existing main recorder owns the stream, permission prompt and upload.
function install(button, idle, current) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'okti-slucha';
  canvas.width = canvas.height = 384;
  canvas.setAttribute('aria-hidden','true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(3,0,0,3,192,192);
  let sheets, actor, recording, context, meter, raf = 0, last = 0, serial = 0;
  let preparedFor = null, releaseTimer = 0;
  // Release decoded pages after a quiet interval. Keep the four compressed
  // responses in the browser cache for the next recording.
  function releaseLater() {
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => {
      if (!recording && !raf && !preparedFor) actor = sheets = null;
    },30000);
  }
  const enabled = () => !document.hidden && !reduced.matches;
  const active = s => s && current() === s && !s.cancelled && s.recorder?.state === 'recording';

  function load() {
    if (!sheets) {
      releaseLater();
      sheets = Promise.all(OKTI_LISTENER_SHEETS.map(async url => {
        const image = new Image();
        image.fetchPriority = 'low';
        image.src = url;
        await image.decode();
        return image;
      })).catch(() => { sheets = null; return null; });
    }
    return sheets;
  }

  function closeMeter() {
    try { meter?.close(); } catch {}
    try { context?.close().catch(()=>{}); } catch {}
    context = meter = preparedFor = null;
    releaseLater();
  }

  // Safari needs the audio context unlocked in the same gesture as the microphone.
  function prepare() {
    const s = current();
    if (!enabled() || !s || s === preparedFor || (s.mode !== 'opening' && !active(s))) return;
    closeMeter();
    preparedFor = s;
    load();
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      context.resume().catch(()=>{});
    } catch { closeMeter(); }
  }

  function stop(s) {
    if (preparedFor === s) closeMeter();
    if (!s || recording !== s) return;
    serial++;
    recording = null;
    actor?.stop(performance.now()/1000);
  }

  function reset() {
    serial++;
    cancelAnimationFrame(raf);
    raf = 0;
    recording = actor = null;
    closeMeter();
    canvas.remove();
    clearTimeout(releaseTimer);
    sheets = null;
  }

  function draw(stamp) {
    raf = 0;
    if (!enabled()) return reset();
    if (recording && !active(recording)) stop(recording);
    const now = stamp / 1000;
    let levels;
    try { levels = meter?.read(Math.max(1/240,Math.min(.09,now-last))); }
    catch { closeMeter(); }
    last = now;
    try {
      ctx.clearRect(-64,-64,128,128);
      if (!actor.draw(now,levels)) { canvas.remove(); releaseLater(); return; }
      // Never hide the poster until there is a complete first frame.
      if (!canvas.isConnected) idle.after(canvas);
      raf = requestAnimationFrame(draw);
    } catch { reset(); }
  }

  async function start() {
    const s = current();
    if (!enabled() || !active(s) || s === recording) return;
    prepare();
    const token = ++serial;
    recording = s;
    const finish = () => stop(s);
    s.recorder.addEventListener?.('stop',finish,{once:true});
    s.recorder.addEventListener?.('error',finish,{once:true});
    try {
      if (context) {
        if (context.state !== 'running') context.resume().catch(()=>{});
        meter = makeMeter(context,s.stream);
      }
    } catch { closeMeter(); }
    const [images] = await Promise.all([load(),idle.decode().catch(()=>null)]);
    if (token !== serial) return;
    if (!images || !active(s) || !enabled() || !idle.naturalWidth) return reset();
    actor ??= OktiListener(ctx,{idle,sheets:images},reduced);
    last = performance.now()/1000;
    actor.start(last);
    if (!raf) raf = requestAnimationFrame(draw);
  }

  function sync() {
    if (!enabled()) return reset();
    if (active(current())) start();
  }

  // The recorder also starts via corrections and the compact navigation control.
  button.addEventListener('click',prepare);
  document.getElementById('correctVoice')?.addEventListener('click',prepare);
  button.addEventListener('okti-recording-start',start);
  // A cancelled or denied permission request has no MediaRecorder stop event.
  new MutationObserver(() => {
    if (preparedFor && (preparedFor !== current() || preparedFor.cancelled)) closeMeter();
    if (recording && !active(recording)) stop(recording);
  }).observe(document.getElementById('recordCancel'),{attributes:true,attributeFilter:['class']});
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',reset);
  window.addEventListener('pageshow',sync);
  sync();
  if (enabled()) load();
}

const button = document.getElementById('voice');
const idle = button?.parentElement.querySelector('.okti-static-glass');
if (idle) install(button,idle,()=>plannerRecordings.main);
