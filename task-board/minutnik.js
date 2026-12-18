'use strict';

const taskClocks = (() => {
  const SECOND = 1000, MINUTE = 60000, LIMIT = 1440;
  const entries = new Map();
  const ring = document.querySelector('.timer-ring');
  const button = document.querySelector('.timer-button');
  const glint = document.querySelector('.timer-glint');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const comet = createTimerComet(glint, reducedMotion);
  const digits = document.querySelector('.timer-value');
  const action = document.querySelector('.timer-action');
  const notice = document.querySelector('.timer-notice');
  let current = null, turn = null, tick;
  // Logical sweep and displayed sweep are separate. No animation may delay
  // the saved duration, accessibility value, or deadline-based countdown.
  const dial = ring.parentElement;
  let sweepFrame = 0, sweepTarget = null, sweepShown = 0, sweepAt = null;
  let sweepReveal = null, sweepBand = null, sweepGlide = null;
  const boundSweep = value => Math.max(0, Math.min(360, value));
  const REVEAL_MS = 160, GLIDE_MS = 140;
  function paintSweep(value) {
    sweepShown = boundSweep(value);
    dial.style.setProperty('--visual-sweep', Number(sweepShown.toFixed(3)) + 'deg');
  }
  function clearReveal() {
    sweepReveal = null;
    dial.style.removeProperty('--reveal-from');
    dial.style.removeProperty('--sweep-reveal');
  }
  function resetSweep() {
    cancelAnimationFrame(sweepFrame);
    sweepFrame = 0; sweepTarget = null; sweepAt = null; sweepBand = null; sweepGlide = null;
    clearReveal();
    dial.style.removeProperty('--visual-sweep');
  }
  function beginReveal(next) {
    // At every scale/lap discontinuity crossfade in place instead of
    // interpolating a long arc in the opposite direction. If the gesture
    // immediately reverses, swap the layers at their current opacity.
    sweepGlide = null;
    let from = sweepShown, initial = 0;
    if (sweepReveal) {
      if (Math.abs(next - sweepReveal.from) < 180) {
        initial = 1 - sweepReveal.progress;
      } else if (sweepReveal.progress < .5) {
        from = sweepReveal.from;
      }
    }
    sweepReveal = {from, initial, progress:initial, at:performance.now()};
    dial.style.setProperty('--reveal-from', from + 'deg');
    dial.style.setProperty('--sweep-reveal', String(initial));
    paintSweep(next);
  }
  function sweepStep(now) {
    sweepFrame = 0;
    if (sweepTarget === null) return;
    if (sweepReveal) {
      const p = Math.max(0, Math.min(1, (now - sweepReveal.at) / (REVEAL_MS * (1 - sweepReveal.initial) || 1)));
      const eased = p * p * (3 - 2 * p);
      sweepReveal.progress = sweepReveal.initial + (1 - sweepReveal.initial) * eased;
      dial.style.setProperty('--sweep-reveal', String(sweepReveal.progress));
      if (p === 1) clearReveal();
    }
    if (sweepGlide) {
      // A large jump within one scale still needs visible angular travel,
      // not a crossfade. A short eased glide covers the actual arc.
      const p = Math.max(0, Math.min(1, (now - sweepGlide.at) / GLIDE_MS));
      const eased = p * p * (3 - 2 * p);
      paintSweep(sweepGlide.from + (sweepTarget - sweepGlide.from) * eased);
      if (p === 1) sweepGlide = null;
    } else {
      const dt = sweepAt === null ? 16.7 : Math.min(40, Math.max(0, now - sweepAt));
      // Short tracking lag lets the ring follow sub-tick finger movement.
      paintSweep(sweepShown + (sweepTarget - sweepShown) * (1 - Math.exp(-dt / 25)));
    }
    sweepAt = now;
    if (!sweepReveal && !sweepGlide && Math.abs(sweepTarget - sweepShown) < .15) {
      paintSweep(sweepTarget); sweepAt = null;
    } else sweepFrame = requestAnimationFrame(sweepStep);
  }
  function aimSweep(value, seconds) {
    const next = boundSweep(value);
    // Seconds occupy their own scale; each full hour is a separate minute lap.
    const band = seconds < 60 ? -1 : Math.floor((seconds - 1) / 3600);
    const previousBand = sweepBand;
    sweepBand = band;
    if (sweepTarget === null || reducedMotion.matches || document.hidden) {
      resetSweep(); sweepBand = band; sweepTarget = next; paintSweep(next); return;
    }
    if (next === sweepTarget) return;
    if (band !== previousBand) beginReveal(next);
    else if (Math.abs(next - sweepTarget) >= 60) {
      // Retarget from the currently visible angle, including a fast reversal.
      sweepGlide = {from:sweepShown, at:performance.now()};
    }
    sweepTarget = next;
    if (!sweepFrame) sweepFrame = requestAnimationFrame(sweepStep);
  }
  function pointerSweep(turn) {
    // Match the rounded value's unit/lap, but retain the fractional angle
    // inside it. Thus the digits remain exact while the ring moves freely.
    if (turn.ticks < 60) return boundSweep(turn.raw * 6);
    const minutes = turn.ticks - 59;
    const lap = Math.floor((minutes - 1) / 60) * 60;
    return boundSweep((turn.raw - 59 - lap) * 6);
  }

  const hoursPart = digits.querySelector('.hours');
  const minutesPart = digits.querySelector('.minutes-part');
  const secondsPart = digits.querySelector('.seconds');
  const duration = state => state.seconds === undefined ? state.minutes * MINUTE : state.seconds * SECOND;
  const configured = (entry, mode) => Boolean(entry.state.configured) ||
    entry.state.minutes !== entry.task.minutes || mode !== 'idle';
  // The first 60 ticks represent seconds. Tick 61 is two minutes.
  const toTicks = seconds => seconds <= 60 ? seconds : 59 + Math.ceil(seconds / 60);
  const fromTicks = ticks => ticks <= 60 ? ticks : (ticks - 59) * 60;
  const maxTicks = toTicks(LIMIT * 60);
  const fresh = minutes => ({minutes, deadline: null, left: null});
  function read(entry) {
    try {
      const s = entry.task.clock;
      if (s && Number.isInteger(s.minutes) && s.minutes >= 1 && s.minutes <= LIMIT &&
          (s.seconds === undefined || (s.minutes === 1 && Number.isInteger(s.seconds) && s.seconds > 0 && s.seconds < 60)) &&
          (s.deadline === null || (Number.isFinite(s.deadline) && s.deadline > 0)) &&
          (s.left === null || (Number.isFinite(s.left) && s.left >= 0 && s.left <= duration(s))) &&
          (s.deadline === null || s.left === null)) return s;
      return fresh(entry.task.minutes);
    } catch { return entry.state; }
  }
  function save(entry, state, isConfigured = true) {
    try {
      const saved = {...state, configured:isConfigured};
      parent.oktiTaskBoard.savePaper(entry.task.id, 'clock', saved);
      entry.state = entry.task.clock = saved;
    } catch (error) { reportErrorToUser(error); }
    refresh();
  }
  function snapshot(s, now) {
    const total = duration(s);
    if (s.deadline !== null) {
      const ms = Math.max(0, Math.min(total, s.deadline - now));
      return {ms, mode: ms ? 'running' : 'done'};
    }
    if (s.left !== null) return {ms: s.left, mode: s.left ? 'paused' : 'done'};
    return {ms: total, mode: 'idle'};
  }
  const pad = number => String(number).padStart(2, '0');
  function spokenTime(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    return [hours && hours + ' godz.', minutes && minutes + ' min', seconds % 60 && seconds % 60 + ' sek'].filter(Boolean).join(' ') || '0 sek';
  }
  function compactTime(seconds) {
    if (seconds < 60) return spokenTime(seconds);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    if (seconds % 60 === 0 && !hours) return minutes + ' min';
    const prefix = hours ? hours + ':' + pad(minutes) : String(minutes);
    return prefix + ':' + pad(seconds % 60);
  }
  function showDigits(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const format = hours ? 'hours' : minutes ? 'minutes' : 'seconds';
    if (digits.dataset.format !== format) digits.dataset.format = format;
    if (hours) setText(hoursPart, String(hours));
    if (hours || minutes) setText(minutesPart, hours ? pad(minutes) : String(minutes));
    setText(secondsPart, seconds >= 60 ? pad(seconds % 60) : String(seconds));
    digits.setAttribute('aria-label', spokenTime(seconds));
  }
  function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

  const modes = {
    idle: ['Start', 'Uruchom odliczanie'],
    running: ['Pauza', 'Wstrzymaj odliczanie'],
    paused: ['Wznów', 'Wznów odliczanie'],
    done: ['Od nowa', 'Uruchom minutnik od nowa']
  };
  function renderOrbit(state, mode, remainingMs) {
    comet.update(mode, duration(state), remainingMs, state.deadline);
  }
  function renderDial(remaining, mode, remainingMs) {
    const displayed = configured(current, mode) ? remaining : 0;
    const seconds = turn ? fromTicks(turn.ticks) : displayed;
    const units = seconds < 60 ? seconds : seconds / 60;
    const sweep = seconds ? (units % 60 || 60) * 6 : 0;
    ring.parentElement.style.setProperty('--sweep', sweep + 'deg');
    aimSweep(turn ? pointerSweep(turn) : sweep, seconds);
    ring.setAttribute('aria-valuenow', String(seconds));
    ring.setAttribute('aria-valuetext', mode === 'done' && !turn ? 'Czas minął' : spokenTime(seconds));
    showDigits(seconds);
    const dial = ring.parentElement;
    const finished = current.task.done;
    dial.dataset.mode = finished ? 'finished' : mode;
    renderOrbit(current.state, dial.dataset.mode, remainingMs);
    button.disabled = finished || (!seconds && mode !== 'done');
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
      const seconds = Math.ceil(ms / SECOND);
      const context = {idle:'',running:', odliczanie trwa',paused:', minutnik wstrzymany',done:', czas minął'};
      const visible = configured(e, mode);
      const label = seconds ? spokenTime(seconds) : 'Czas minął';
      if (e.note.dataset.clock !== mode || e.lastSecond !== seconds || e.caption.hidden === visible) {
        e.caption.hidden = !visible;
        setText(e.value, visible && seconds ? compactTime(seconds) : visible ? label : '');
        const title = e.note.querySelector('.title').textContent;
        const age = e.note.querySelector('.paper-age').textContent;
        const description = [title, visible ? label + (seconds ? context[mode] : '') : '', age].filter(Boolean).join(', ');
        e.note.querySelector('.note-open').setAttribute('aria-label', description);
        e.note.setAttribute('aria-label', description);
        e.note.dataset.clock = mode;
        e.lastSecond = seconds;
      }
      if (e === current) renderDial(seconds, mode, ms);
      if (mode === 'running') delay = Math.min(delay, ms % SECOND || SECOND);
    }
    // The timestamp, rather than the number of callbacks, measures elapsed time.
    if (Number.isFinite(delay) && !document.hidden) tick = setTimeout(refresh, delay + 8);
  }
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
    else save(current, {...s, deadline: now + (mode === 'done' ? duration(s) : ms), left: null});
  });
  function applyTicks(ticks) {
    // Zero is a valid user selection, not an expired countdown. Restore
    // the existing unconfigured clock shape (no stored deadline or pause).
    if (ticks === 0) {
      save(current, fresh(current.task.minutes), false);
      return;
    }
    const s = current.state, now = Date.now();
    const {mode} = snapshot(s, now);
    const seconds = fromTicks(ticks);
    const next = fresh(Math.ceil(seconds / 60));
    if (seconds < 60) next.seconds = seconds;
    if (mode === 'running') next.deadline = now + duration(next);
    if (mode === 'paused') next.left = duration(next);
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
    const seconds = configured(current, mode) ? Math.ceil(ms / SECOND) : 0;
    const initial = toTicks(seconds);
    const nearby = distance(angle, seconds < 60 ? seconds : seconds / 60 % 60);
    const base = seconds < 60 ? 0 : 59 + Math.floor((seconds - 1) / 3600) * 60;
    const raw = Math.abs(nearby) <= 2 ? initial : base + (angle < .5 ? 60 : angle);
    e.preventDefault();
    ring.focus({preventScroll:true});
    ring.setPointerCapture(e.pointerId);
    turn = {id:e.pointerId, center, last:angle, raw, initial, ticks:Math.max(0, Math.round(raw))};
    refresh();
  });
  function followPointer(e) {
    if (!turn || turn.id !== e.pointerId) return;
    const angle = angleAt(e, turn.center);
    if (angle === null) return;
    turn.raw = Math.max(0, Math.min(maxTicks, turn.raw + distance(angle, turn.last)));
    turn.last = angle;
    turn.ticks = Math.round(turn.raw);
    refresh();
  }
  function endTurn(commit) {
    if (!turn) return;
    const {id, ticks, initial} = turn;
    turn = null;
    if (ring.hasPointerCapture(id)) ring.releasePointerCapture(id);
    if (commit && current && ticks !== initial) applyTicks(ticks);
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
    const {ms, mode} = snapshot(current.state, Date.now());
    const value = configured(current, mode) ? toTicks(Math.ceil(ms / SECOND)) : 0;
    const values = {ArrowRight:value+1, ArrowUp:value+1, ArrowLeft:value-1, ArrowDown:value-1,
                    PageUp:value+5, PageDown:value-5, Home:1, End:maxTicks};
    if (!Object.hasOwn(values,e.key)) return;
    e.preventDefault();
    applyTicks(Math.max(0, Math.min(maxTicks, values[e.key])));
  });

  document.addEventListener('visibilitychange', () => { resetSweep(); comet.reset(); refresh(); });
  reducedMotion.addEventListener('change', () => { resetSweep(); comet.reset(); refresh(); });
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
    show(task) {
      endTurn(false);
      digits.classList.remove('animated');
      current = entries.get(task.id);
      current.state = read(current);
      resetSweep();
      refresh();
      requestAnimationFrame(() => digits.classList.add('animated'));
    },
    hide() { clearPress(); endTurn(false); resetSweep(); comet.reset(); current = null; },
    refresh
  };
})();
