'use strict';

const taskClocks = (() => {
  const MINUTE = 60000, LIMIT = 1440;
  const entries = new Map();
  const ring = document.querySelector('.timer-ring');
  const button = document.querySelector('.timer-button');
  const glint = document.querySelector('.timer-glint');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const orbitDuration = 6000;
  let orbitFrame, orbitDeadline;
  const digits = document.querySelector('.timer-value');
  const action = document.querySelector('.timer-action');
  const notice = document.querySelector('.timer-notice');
  let current = null, turn = null, tick;

  const wholeMinutes = n => Math.max(1, Math.min(LIMIT, Math.round(n)));
  const fresh = minutes => ({minutes, deadline: null, left: null});
  function read(entry) {
    try {
      const s = entry.task.clock;
      if (s && Number.isInteger(s.minutes) && s.minutes >= 1 && s.minutes <= LIMIT &&
          (s.deadline === null || (Number.isFinite(s.deadline) && s.deadline > 0)) &&
          (s.left === null || (Number.isFinite(s.left) && s.left >= 0 && s.left <= s.minutes * MINUTE)) &&
          (s.deadline === null || s.left === null)) return s;
      return fresh(entry.task.minutes);
    } catch { return entry.state; }
  }
  function save(entry, state) {
    try {
      const saved = entry.value ? {...state, configured:true} : state;
      parent.oktiTaskBoard.savePaper(entry.task.id, 'clock', saved);
      entry.state = entry.task.clock = saved;
    } catch (error) { reportErrorToUser(error); }
    refresh();
  }
  function snapshot(s, now) {
    const total = s.minutes * MINUTE;
    if (s.deadline !== null) {
      const ms = Math.max(0, Math.min(total, s.deadline - now));
      return {ms, mode: ms ? 'running' : 'done'};
    }
    if (s.left !== null) return {ms: s.left, mode: s.left ? 'paused' : 'done'};
    return {ms: total, mode: 'idle'};
  }
  function format(minutes) {
    const hours = Math.floor(minutes / 60);
    return String(hours).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
  }
  function spokenTime(minutes) {
    const hours = Math.floor(minutes / 60), remainder = minutes % 60;
    if (!hours) return remainder + ' min';
    return hours + ' godz.' + (remainder ? ' ' + remainder + ' min' : '');
  }
  function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

  const modes = {
    idle: ['Start', 'Uruchom odliczanie'],
    running: ['Pauza', 'Wstrzymaj odliczanie'],
    paused: ['Wznów', 'Wznów odliczanie'],
    done: ['Od nowa', 'Uruchom minutnik od nowa']
  };
  function stopOrbit() {
    cancelAnimationFrame(orbitFrame);
    orbitFrame = null;
  }
  function paintOrbit(elapsed) {
    glint.style.transform = 'rotate(' + (elapsed % orbitDuration) * -360 / orbitDuration + 'deg)';
  }
  function renderOrbit(state, mode, remainingMs) {
    const total = state.minutes * MINUTE;
    if (mode !== 'running' || reducedMotion.matches || document.hidden) {
      stopOrbit();
      paintOrbit(reducedMotion.matches ? 0 : total - remainingMs);
      return;
    }
    if (orbitFrame && orbitDeadline === state.deadline) return;
    stopOrbit();
    orbitDeadline = state.deadline;
    // The stored clock fixes the angle at pause and supplies the same origin after reopening.
    function draw() {
      const remaining = Math.max(0, Math.min(total, state.deadline - Date.now()));
      paintOrbit(total - remaining);
      orbitFrame = remaining ? requestAnimationFrame(draw) : null;
    }
    draw();
  }
  function renderDial(remaining, mode, remainingMs) {
    const minutes = turn ? turn.minutes : remaining;
    const inTurn = minutes % 60;
    const sweep = inTurn === 0 && minutes > 0 ? 360 : inTurn * 6;
    ring.parentElement.style.setProperty('--sweep', sweep + 'deg');
    ring.setAttribute('aria-valuenow', String(Math.max(1, minutes)));
    ring.setAttribute('aria-valuetext', minutes ? spokenTime(minutes) : 'Czas minął');
    digits.setAttribute('aria-label', spokenTime(minutes));
    setText(digits, format(minutes));
    const dial = ring.parentElement;
    const finished = current.task.done;
    dial.dataset.mode = finished ? 'finished' : mode;
    renderOrbit(current.state, dial.dataset.mode, remainingMs);
    button.disabled = finished;
    button.checked = !finished && mode === 'running';
    ring.tabIndex = finished ? -1 : 0;
    ring.setAttribute('aria-disabled', String(finished));
    setText(action, modes[mode][0]);
    button.title = finished ? 'Zadanie zakończone' : modes[mode][1];
    setText(notice, !turn && mode === 'done' ? 'Czas minął.' : '');
  }
  function refresh() {
    clearTimeout(tick);
    const now = Date.now();
    let delay = Infinity;
    for (const e of entries.values()) {
      const {ms, mode} = snapshot(e.state, now);
      const minutes = Math.ceil(ms / MINUTE);
      const context = {idle:'',running:', odliczanie trwa',paused:', minutnik wstrzymany',done:', czas minął'};
      if (e.value) {
        const visible = e.state.configured || e.state.minutes !== e.task.minutes || mode !== 'idle';
        e.caption.hidden = !visible;
        const label = minutes ? spokenTime(minutes) : 'Czas minął';
        setText(e.value, visible ? label : '');
        const title = e.note.querySelector('.title').textContent;
        const age = e.note.querySelector('.paper-age').textContent;
        e.note.querySelector('.note-open').setAttribute('aria-label', [title, visible ? label + (minutes ? context[mode] : '') : '', age].filter(Boolean).join(', '));
      } else setText(e.caption, format(minutes));
      if (e.note.dataset.clock !== mode || e.lastMinute !== minutes) {
        e.note.dataset.clock = mode;
        e.lastMinute = minutes;
        e.note.setAttribute('aria-label', e.task.title + ', ' + spokenTime(minutes) + context[mode]);
      }
      if (e === current) renderDial(minutes, mode, ms);
      if (mode === 'running') delay = Math.min(delay, ms % MINUTE || MINUTE);
    }
    // The timestamp, rather than the number of callbacks, measures elapsed time.
    if (Number.isFinite(delay) && !document.hidden) tick = setTimeout(refresh, delay + 8);
  }
  const dial = ring.parentElement;
  let rebound;
  function clearPress() {
    clearTimeout(rebound);
    dial.classList.remove('pressing','tap-depth');
  }
  button.addEventListener('pointerdown', e => {
    if (!button.disabled && e.isPrimary && e.button === 0) dial.classList.add('pressing');
  });
  const lift = () => dial.classList.remove('pressing');
  window.addEventListener('pointerup',lift);
  window.addEventListener('pointercancel',clearPress);
  window.addEventListener('blur',clearPress);
  button.addEventListener('keydown', e => { if (e.key === ' ') dial.classList.add('pressing'); });
  button.addEventListener('keyup',lift);
  button.addEventListener('blur',clearPress);
  button.addEventListener('change', e => {
    if (!current || current.task.done || turn) { refresh(); return; }
    // A real switch toggle supplies the native iPhone tap. Other touch browsers may expose vibration.
    if (e.isTrusted && !('switch' in button) && navigator.vibrate) navigator.vibrate(12);
    clearPress();
    dial.classList.add('tap-depth');
    rebound = setTimeout(() => dial.classList.remove('tap-depth'),110);
    const s = current.state, now = Date.now();
    const {ms, mode} = snapshot(s, now);
    if (mode === 'running') save(current, {...s, deadline: null, left: ms});
    else save(current, {...s, deadline: now + (mode === 'done' ? s.minutes * MINUTE : ms), left: null});
  });
  function applyMinutes(minutes) {
    const s = current.state, now = Date.now();
    const {mode} = snapshot(s, now);
    const next = fresh(minutes);
    if (mode === 'running') next.deadline = now + minutes * MINUTE;
    if (mode === 'paused') next.left = minutes * MINUTE;
    save(current, next);
  }

  function angleAt(e, center) {
    const x = e.clientX - center.x, y = e.clientY - center.y;
    if (Math.hypot(x, y) < center.radius * .35) return null;
    return (Math.atan2(x, -y) * 30 / Math.PI + 60) % 60;
  }
  const distance = (to, from) => ((to - from + 90) % 60) - 30;
  ring.addEventListener('pointerdown', e => {
    if (!current || current.task.done || turn || !e.isPrimary || e.button !== 0) return;
    const box = ring.getBoundingClientRect();
    const center = {x: box.left + box.width / 2, y: box.top + box.height / 2, radius: box.width / 2};
    const angle = angleAt(e, center);
    if (angle === null) return;
    const {ms, mode} = snapshot(current.state, Date.now());
    const initial = Math.ceil(ms / MINUTE);
    const nearby = distance(angle, initial % 60);
    const base = mode === 'done' ? 0 : Math.floor((initial - 1) / 60) * 60;
    // Grab the existing handle without a jump, or pick a new point on the dial.
    const raw = Math.abs(nearby) <= 2 ? initial + nearby :
      base + (angle >= 59.5 || angle < .5 ? 60 : angle);
    e.preventDefault();
    ring.focus({preventScroll:true});
    ring.setPointerCapture(e.pointerId);
    turn = {id:e.pointerId, center, last:angle, raw, initial, minutes:wholeMinutes(raw)};
    refresh();
  });
  function followPointer(e) {
    if (!turn || turn.id !== e.pointerId) return;
    const angle = angleAt(e, turn.center);
    if (angle === null) return;
    turn.raw = Math.max(1, Math.min(LIMIT, turn.raw + distance(angle, turn.last)));
    turn.last = angle;
    turn.minutes = wholeMinutes(turn.raw);
    refresh();
  }
  function endTurn(commit) {
    if (!turn) return;
    const {id, minutes, initial} = turn;
    turn = null;
    if (ring.hasPointerCapture(id)) ring.releasePointerCapture(id);
    if (commit && current && minutes !== initial) applyMinutes(minutes);
    else refresh();
  }
  ring.addEventListener('pointermove', followPointer);
  ring.addEventListener('pointerup', e => {
    if (turn?.id !== e.pointerId) return;
    followPointer(e);
    endTurn(true);
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    ring.addEventListener(type, e => { if (turn?.id === e.pointerId) endTurn(false); });
  }
  ring.addEventListener('keydown', e => {
    if (!current || current.task.done || turn) return;
    const value = Math.ceil(snapshot(current.state, Date.now()).ms / MINUTE);
    const values = {ArrowRight:value+1, ArrowUp:value+1, ArrowLeft:value-1, ArrowDown:value-1,
                    PageUp:value+5, PageDown:value-5, Home:1, End:LIMIT};
    if (!Object.hasOwn(values,e.key)) return;
    e.preventDefault();
    applyMinutes(wholeMinutes(values[e.key]));
  });

  document.addEventListener('visibilitychange', () => { orbitDeadline = null; refresh(); });
  reducedMotion.addEventListener('change', refresh);
  return {
    attach(tasks, nodes) {
      entries.clear();
      tasks.forEach((task, i) => {
        const note = nodes[i];
        const item = {task, note, caption:note.querySelector('.minutes'), value:note.querySelector('.minutes-value'), state:fresh(task.minutes)};
        item.state = read(item);
        entries.set(task.id, item);
      });
    },
    show(task) { endTurn(false); current = entries.get(task.id); current.state = read(current); refresh(); },
    hide() { clearPress(); endTurn(false); stopOrbit(); current = null; },
    refresh
  };
})();
