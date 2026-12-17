'use strict';

const board = document.querySelector('#board');
const compose = document.querySelector('#compose');
const empty = document.querySelector('#empty');
const api = parent.oktiTaskBoard;
const cards = new Map();
const rowOffsets = [0,.055,.12,.02,.08,.14];
const columnOffsets = [0,-.018,.034,.014,-.027,.023];
let completed = false;
let drag = null;
let suppressClick = false;
let topLayer = 1;
let lastWidth = 0, lastHeight = 0;
let lastDoneCount = 0;

function reportErrorToUser(error) {
  const target = document.querySelector('dialog[open] .error') || document.querySelector('#feedback');
  target.textContent = error.message || 'Nie udało się zapisać zmiany. Spróbuj ponownie.';
}

function render() {
  finish(true);
  const all = api.list();
  const active = all.filter(task => !task.done);
  lastDoneCount = all.length - active.length;
  const candidates = active.length ? active : all;
  const created = task => task.createdAt ? Date.parse(task.createdAt) : NaN;
  const oldest = candidates.reduce((choice,task) => {
    if (!choice) return task;
    const date = created(task), previous = created(choice);
    return Number.isFinite(date) && (!Number.isFinite(previous) || date < previous) ? task : choice;
  }, null);
  const visible = all.filter(task => task.done === completed);
  cards.clear();
  board.replaceChildren();
  visible.forEach((task, i) => {
    const card = {task, note:taskPaperCard.create(task, task === oldest), index:i, position:task.position};
    cards.set(task.id, card);
    board.append(card.note);
  });
  empty.hidden = visible.length > 0;
  document.querySelector('#first-note').hidden = completed;
  document.querySelector('#empty-text').textContent = completed ? 'Nie masz jeszcze wykonanych zadań.' : '';
  document.querySelector('#todo').setAttribute('aria-pressed', String(!completed));
  document.querySelector('#done').setAttribute('aria-pressed', String(completed));
  taskClocks.attach(visible, [...cards.values()].map(card => card.note));
  taskClocks.refresh();
  layout();
}

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
function geometry(card) {
  const width = card.note.offsetWidth, height = card.note.offsetHeight;
  const columns = board.clientWidth >= 520 ? 3 : 2;
  const row = Math.floor(card.index / columns);
  // The saved row coordinate uses a common pitch, independent of each sheet's proportions.
  const stride = Math.round(Math.min(158,board.clientWidth*.43)*154/158) + 15;
  const offset = card.index % rowOffsets.length;
  return {width, height, stride, rangeX: Math.max(1, board.clientWidth-width-12),
    rangeY: Math.max(1, board.clientHeight-height-16),
    home: {x:.045 + .91 * (card.index % columns) / (columns-1) + columnOffsets[offset], row:row + rowOffsets[offset], z:0}};
}
function translateCard(card, x, y) {
  const dpr = window.devicePixelRatio || 1;
  card.note.style.translate = Math.round(x*dpr)/dpr + 'px ' + Math.round(y*dpr)/dpr + 'px';
}
function place(card, position, g = geometry(card)) {
  const p = position || g.home;
  const x = 6 + clamp(p.x, 0, 1) * g.rangeX;
  const y = 8 + clamp(p.row * g.stride, 0, g.rangeY);
  translateCard(card,x,y);
  card.note.style.zIndex = p.z || 0;
  card.box = {x,y,right:x+g.width,bottom:y+g.height,z:p.z || 0};
  return {x,y};
}
// Update the resting shadows at layout or drop, outside the pointer-move loop.
function updateStacks() {
  const ordered = [...cards.values()].sort((a,b)=>a.box.y-b.box.y);
  const stacked = new Set();
  for (let i=0; i<ordered.length; i++) {
    const card = ordered[i], a = card.box;
    for (let j=i+1; j<ordered.length; j++) {
      const other = ordered[j], b = other.box;
      if (b.y >= a.bottom-3) break;
      if (b.x >= a.right-3 || a.x >= b.right-3) continue;
      const above = a.z === b.z ? card.index > other.index : a.z > b.z;
      stacked.add(above ? card : other);
    }
  }
  for (const card of ordered) card.note.toggleAttribute('data-stacked',stacked.has(card));
}
function layout() {
  const first = cards.values().next().value;
  if (!first) { board.style.height = ''; return; }
  const {stride} = geometry(first);
  const columns = board.clientWidth >= 520 ? 3 : 2;
  let rows = Math.ceil(cards.size / columns);
  for (const card of cards.values()) rows = Math.max(rows,(card.position?.row || 0)+1);
  board.style.height = Math.max(innerHeight - (board.getBoundingClientRect().top + scrollY) - 22, rows * stride + 36) + 'px';
  topLayer = 1;
  for (const card of cards.values()) {
    topLayer = Math.max(topLayer, card.position?.z || 0);
    place(card,card.position);
  }
  updateStacks();
}
function moved(g,x,y) {
  return {x:clamp((x-6)/g.rangeX,0,1),row:clamp(y-8,0,g.rangeY)/g.stride,z:topLayer};
}
function savePosition(card, p, bounds) {
  try { api.savePaper(card.task.id,'position',p); card.position = p; }
  catch (error) { reportErrorToUser(error); }
  place(card,card.position,bounds);
  updateStacks();
}
// Keep the initial grab point under the finger throughout the lift and carry.
function followFinger(g, scroll) {
  const x = clamp(g.start.x + g.cx - g.x, 6, 6 + g.bounds.rangeX);
  const y = clamp(g.start.y + g.cy - g.y + scroll - g.scroll, 8, 8 + g.bounds.rangeY);
  if (x !== g.lastX || y !== g.lastY) {
    translateCard(g.card,x,y);
    g.lastX = x;
    g.lastY = y;
  }
}
function scheduleCarry(g) {
  if (!g.frame) g.frame = requestAnimationFrame(now => carryFrame(g,now));
}
function carryFrame(g, now) {
  g.frame = 0;
  if (drag !== g || !g.active) return;
  const scroll = window.scrollY, edge = 56;
  const bottom = clamp((g.cy - g.viewHeight + edge) / edge, 0, 1);
  const top = clamp((edge - g.cy) / edge, 0, 1);
  const speed = 420 * (bottom * bottom - top * top); // CSS pixels per second
  const canScroll = speed < 0 && scroll > 0 || speed > 0 && scroll < g.maxScroll;
  if (canScroll) {
    const elapsed = g.lastFrame === null ? 16.67 : Math.min(32,now-g.lastFrame);
    const distance = speed * elapsed / 1000 + g.remainder;
    const pixels = Math.trunc(distance);
    g.remainder = distance - pixels;
    g.lastFrame = now;
    if (pixels) window.scrollTo(0,clamp(scroll+pixels,0,g.maxScroll));
    scheduleCarry(g);
  } else {
    g.lastFrame = null;
    g.remainder = 0;
  }
  followFinger(g,canScroll ? window.scrollY : scroll);
  paperPeel.move(g.card.note,g.cx-g.lastPointerX,g.cy-g.lastPointerY);
  g.lastPointerX=g.cx;
  g.lastPointerY=g.cy;
}
function finish(cancelled) {
  if (!drag) return;
  const g = drag;
  drag = null;
  clearTimeout(g.timer);
  cancelAnimationFrame(g.frame);
  suppressClick = g.active || g.moving || cancelled;
  if (!g.active) return;
  const n = g.card.note;
  if (n.hasPointerCapture(g.id)) n.releasePointerCapture(g.id);
  if (cancelled) {
    place(g.card,g.card.position,g.bounds);
  } else {
    // A fast release may arrive before the queued frame. Commit its exact coordinates.
    followFinger(g,window.scrollY);
    savePosition(g.card,moved(g.bounds,g.lastX,g.lastY),g.bounds);
  }
  n.classList.remove('lift');
  paperPeel.stick(n);
}
board.addEventListener('pointerdown', e => {
  const note = e.target.closest('.note');
  if (!note || e.target.closest('.task-mic') || e.button !== 0 || !e.isPrimary || drag) return;
  suppressClick = false;
  const card = cards.get(note.dataset.id);
  const g = {card,id:e.pointerId,x:e.clientX,y:e.clientY,cx:e.clientX,cy:e.clientY,scroll:scrollY,frame:0};
  drag = g;
  g.timer = setTimeout(() => {
    if (drag !== g || !note.isConnected) return;
    g.active = true;
    g.bounds = geometry(card);
    g.start = place(card,card.position,g.bounds);
    g.lastX = g.start.x;
    g.lastY = g.start.y;
    g.lastFrame = null;
    g.remainder = 0;
    g.viewHeight = innerHeight;
    g.maxScroll = Math.max(0,document.scrollingElement.scrollHeight-g.viewHeight);
    note.style.zIndex = ++topLayer;
    note.setPointerCapture(g.id);
    note.classList.add('lift');
    g.lastPointerX=g.x;
    g.lastPointerY=g.y;
    paperPeel.lift(note,g.x,g.y);
    scheduleCarry(g);
  },400);
});
window.addEventListener('pointermove', e => {
  const g = drag;
  if (!g || e.pointerId !== g.id) return;
  g.cx = e.clientX; g.cy = e.clientY;
  if (g.active) { scheduleCarry(g); return; }
  if (Math.hypot(g.cx-g.x,g.cy-g.y)>8) { clearTimeout(g.timer); g.moving = true; }
  if (g.moving && e.pointerType === 'touch') window.scrollTo(0,g.scroll+g.y-g.cy);
});
window.addEventListener('pointerup', e => {
  if (drag?.id !== e.pointerId) return;
  drag.cx = e.clientX; drag.cy = e.clientY;
  finish(false);
});
window.addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) finish(true); });
board.addEventListener('lostpointercapture', e => {
  if (drag?.active && drag.id === e.pointerId && e.target === drag.card.note &&
      !e.target.hasPointerCapture(e.pointerId)) finish(true);
});
window.addEventListener('scroll', () => { if (drag?.active) scheduleCarry(drag); },{passive:true});
window.addEventListener('blur', () => finish(true));
board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('click', e => {
  const note = e.target.closest('.note');
  if (!note) return;
  if (e.target.closest('.task-mic')) {
    try { api.editByVoice(note.dataset.id, false); }
    catch (error) { reportErrorToUser(error); }
    return;
  }
  if (e.detail && suppressClick) return;
  taskDetail.open(note,cards.get(note.dataset.id).task);
});
board.addEventListener('keydown', e => {
  const step = {ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  const note = e.target.closest('.note');
  if (e.key === 'Escape' && drag) { e.preventDefault(); finish(true); }
  if (!step || !note || e.target.closest('.task-mic')) return;
  e.preventDefault();
  const card = cards.get(note.dataset.id), bounds = geometry(card), start = place(card,card.position,bounds);
  topLayer++;
  const p = moved(bounds,start.x + step[0]*20,start.y + step[1]*20);
  savePosition(card,p,bounds);
});
document.querySelector('#todo').onclick = () => { completed = false; render(); };
document.querySelector('#done').onclick = () => { completed = true; render(); };
document.querySelector('#add').onclick = () => { compose.querySelector('.error').textContent = ''; compose.showModal(); };
document.querySelector('#first-note').onclick = () => document.querySelector('#add').click();
document.querySelector('#cancel-add').onclick = () => compose.close();
document.querySelector('#back').onclick = () => api.close();
compose.querySelector('form').onsubmit = e => {
  e.preventDefault();
  const title = document.querySelector('#name'), body = document.querySelector('#body');
  if (!title.value.trim()) { title.focus(); return; }
  try {
    const id = api.add(title.value.trim(),body.value.trim());
    compose.close(); e.target.reset(); completed = false; render();
    const note = cards.get(id)?.note;
    note?.querySelector('.note-open').focus({preventScroll:true}); note?.scrollIntoView({block:'nearest'});
  } catch (error) { reportErrorToUser(error); }
};
window.addEventListener('task-detail-closed', () => {
  if (api.list().filter(task => task.done).length !== lastDoneCount) {
    render();
    document.querySelector(completed ? '#done' : '#todo').focus({preventScroll:true});
  }
});
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !e.defaultPrevented) api.close();
});
function fitBoard() {
  const width = board.clientWidth, height = innerHeight;
  if (width === lastWidth && height === lastHeight) return;
  lastWidth = width;
  lastHeight = height;
  finish(true);
  layout();
}
new ResizeObserver(fitBoard).observe(board);
window.addEventListener('resize',fitBoard);
if (api) {
  const key = decodeURIComponent(location.hash.slice(1));
  completed = api.list().find(task => task.id === key)?.done === true;
  render();
  const card = cards.get(key);
  if (card) {
    if (new URLSearchParams(location.search).has('focusMic')) {
      card.note.scrollIntoView({block:'nearest'});
      (card.note.querySelector('.task-mic') || card.note.querySelector('.note-open')).focus({preventScroll:true});
    } else taskDetail.open(card.note,card.task);
  }
}
else { empty.hidden = false; empty.textContent = 'Otwórz tablicę w aplikacji Okti.'; }
