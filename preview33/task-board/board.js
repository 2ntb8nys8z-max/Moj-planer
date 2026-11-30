'use strict';

const board = document.querySelector('#board');
const compose = document.querySelector('#compose');
const empty = document.querySelector('#empty');
const api = parent.oktiTaskBoard;
const cards = new Map();
const angles = [-3, 2.3, 1.35, -2.1, 3.4, -.8, -3.5, 1.9];
let completed = false;
let drag = null;
let suppressClick = false;
let scrollFrame = 0;
let topLayer = 1;
let lastWidth = 0;
let lastDoneCount = 0;

function reportErrorToUser(error) {
  const target = document.querySelector('dialog[open] .error') || document.querySelector('#feedback');
  target.textContent = error.message || 'Nie udało się zapisać zmiany. Spróbuj ponownie.';
}

function iconFor(title) {
  const categories = [/dzwon|telefon|przychodni/i,/mail|wiadomoś|wysłać/i,/cen[aę]|budżet|faktur|rachun|koszt/i,/czyta|książ|nauk|lekcj|angiel/i,/tras[ęa]|dojazd|map[ęa]|podróż/i];
  return categories.findIndex(pattern => pattern.test(title)) + 1;
}

function makeCard(task, variant) {
  const note = document.createElement('button');
  note.type = 'button';
  note.className = 'note';
  note.dataset.id = task.id;
  note.setAttribute('aria-haspopup', 'dialog');
  note.setAttribute('aria-controls', 'task-detail');
  note.setAttribute('aria-expanded', 'false');
  note.toggleAttribute('data-completed', task.done);
  note.style.setProperty('--angle', angles[variant] + 'deg');
  note.style.setProperty('--surface', 'url(sheet-' + variant + '.webp)');
  note.style.setProperty('--shade', 'url(shade-' + variant + '.webp)');
  task.icon = iconFor(task.title);
  const icon = new Image();
  icon.src = 'icon-' + task.icon + '.png';
  icon.alt = '';
  icon.draggable = false;
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = task.title;
  const time = document.createElement('span');
  time.className = 'minutes';
  note.append(icon, title, time);
  return {task, note, position: task.position};
}

function render() {
  const all = api.list();
  lastDoneCount = all.filter(task => task.done).length;
  const visible = all.filter(task => task.done === completed);
  cards.clear();
  board.replaceChildren();
  visible.forEach((task, i) => {
    const card = makeCard(task, task.surface);
    card.index = i;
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
  const stride = height + 15;
  return {stride, rangeX: Math.max(1, board.clientWidth-width-12),
    rangeY: Math.max(1, board.clientHeight-height-16),
    home: {x:.045 + .91 * (card.index % columns) / (columns-1), row:row + (card.index % 3) * .026, z:0}};
}
function place(card, position) {
  const g = geometry(card), p = position || g.home;
  const x = 6 + clamp(p.x, 0, 1) * g.rangeX;
  const y = 8 + clamp(p.row * g.stride, 0, g.rangeY);
  card.note.style.setProperty('--x', x + 'px');
  card.note.style.setProperty('--y', y + 'px');
  card.note.style.zIndex = p.z || 0;
  return {x,y};
}
function layout() {
  const first = cards.values().next().value;
  if (!first) { board.style.height = ''; return; }
  const {stride} = geometry(first);
  const columns = board.clientWidth >= 520 ? 3 : 2;
  let rows = Math.ceil(cards.size / columns);
  for (const card of cards.values()) rows = Math.max(rows,(card.position?.row || 0)+1);
  board.style.height = Math.max(innerHeight - board.offsetTop - 22, rows * stride + 36) + 'px';
  topLayer = 1;
  for (const card of cards.values()) {
    topLayer = Math.max(topLayer, card.position?.z || 0);
    place(card,card.position);
  }
}
function moved(card,x,y) {
  const g = geometry(card);
  return {x:clamp((x-6)/g.rangeX,0,1),row:clamp(y-8,0,g.rangeY)/g.stride,z:topLayer};
}
function savePosition(card, p) {
  try { api.savePaper(card.task.id,'position',p); card.position = p; }
  catch (error) { reportErrorToUser(error); place(card,card.position); }
}
function track(g) {
  const p = moved(g.card, g.start.x + g.cx-g.x, g.start.y + g.cy-g.y + scrollY-g.scroll);
  place(g.card,p);
  return p;
}
function edgeScroll() {
  if (!drag?.active) return;
  const y = drag.cy, edge = 56;
  const delta = y < edge ? -Math.ceil((edge-y)/8) : y > innerHeight-edge ? Math.ceil((y-innerHeight+edge)/8) : 0;
  if (delta) { window.scrollBy(0,delta); track(drag); }
  scrollFrame = requestAnimationFrame(edgeScroll);
}
function finish(cancelled) {
  if (!drag) return;
  const g = drag;
  drag = null;
  clearTimeout(g.timer);
  cancelAnimationFrame(scrollFrame);
  suppressClick = g.active || g.moving || cancelled;
  if (!g.active) return;
  const n = g.card.note;
  if (n.hasPointerCapture(g.id)) n.releasePointerCapture(g.id);
  n.classList.remove('lift');
  paperPeel.stick(n);
  if (cancelled) place(g.card,g.card.position);
  else savePosition(g.card,track(g));
}
board.addEventListener('pointerdown', e => {
  const note = e.target.closest('.note');
  if (!note || e.button !== 0 || !e.isPrimary || drag) return;
  suppressClick = false;
  const card = cards.get(note.dataset.id);
  const g = {card,id:e.pointerId,x:e.clientX,y:e.clientY,cx:e.clientX,cy:e.clientY,scroll:scrollY,start:place(card,card.position)};
  drag = g;
  g.timer = setTimeout(() => {
    if (drag !== g || !note.isConnected) return;
    g.active = true;
    topLayer++;
    note.setPointerCapture(g.id);
    note.classList.add('lift');
    paperPeel.lift(note,g.x);
    track(g);
    edgeScroll();
  },400);
});
window.addEventListener('pointermove', e => {
  const g = drag;
  if (!g || e.pointerId !== g.id) return;
  g.cx = e.clientX; g.cy = e.clientY;
  if (g.active) { track(g); return; }
  if (Math.hypot(g.cx-g.x,g.cy-g.y)>8) { clearTimeout(g.timer); g.moving = true; }
  if (g.moving && e.pointerType === 'touch') window.scrollTo(0,g.scroll+g.y-g.cy);
});
window.addEventListener('pointerup', e => {
  if (drag?.id !== e.pointerId) return;
  drag.cx = e.clientX; drag.cy = e.clientY;
  finish(false);
});
window.addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) finish(true); });
window.addEventListener('blur', () => finish(true));
board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('click', e => {
  const note = e.target.closest('.note');
  if (!note || (e.detail && suppressClick)) return;
  taskDetail.open(note,cards.get(note.dataset.id).task);
});
board.addEventListener('keydown', e => {
  const step = {ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  const note = e.target.closest('.note');
  if (e.key === 'Escape' && drag) { e.preventDefault(); finish(true); }
  if (!step || !note) return;
  e.preventDefault();
  const card = cards.get(note.dataset.id), start = place(card,card.position);
  topLayer++;
  const p = moved(card,start.x + step[0]*20,start.y + step[1]*20);
  place(card,p); savePosition(card,p);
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
    note?.focus({preventScroll:true}); note?.scrollIntoView({block:'nearest'});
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
new ResizeObserver(() => {
  if (board.clientWidth !== lastWidth) { lastWidth = board.clientWidth; finish(true); layout(); }
}).observe(board);
if (api) render();
else { empty.hidden = false; empty.textContent = 'Otwórz tablicę w aplikacji Okti.'; }
