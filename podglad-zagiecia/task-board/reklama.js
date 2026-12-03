'use strict';

const sampleAd = (() => {
  const field = document.querySelector('#paper-field');
  const note = document.querySelector('#sample-ad');
  const restore = document.querySelector('#restore-sample');
  const firstNote = document.querySelector('#first-note');
  let position = 1;
  let dismissed = false;
  let pointer = null;

  function bounds() {
    const min = 14;
    return {min, max:Math.max(min, field.clientWidth - note.offsetWidth - min)};
  }
  function restX() {
    const {min,max} = bounds();
    return min + position * (max - min);
  }
  function paint(x) {
    note.style.setProperty('--sample-x', Math.round(x) + 'px');
  }
  function cancel() {
    const id = pointer?.id;
    pointer = null;
    if (id !== undefined && note.hasPointerCapture(id)) note.releasePointerCapture(id);
    note.classList.remove('dragging');
    if (!note.hidden) paint(restX());
  }
  function showOnBoard(active) {
    cancel();
    note.hidden = !active || dismissed;
    restore.hidden = !active || !dismissed;
    if (note.hidden) field.classList.remove('sample-row');
  }
  function layout() {
    if (note.hidden) return;
    const x = restX();
    paint(x);
    // Compare with the normal first row, even when a separate row is already reserved.
    const rect = field.getBoundingClientRect();
    const inset = parseFloat(getComputedStyle(field).paddingTop);
    const top = rect.top + inset + note.offsetTop;
    const left = rect.left + x;
    function overlaps(el) {
      const box = el.getBoundingClientRect();
      return box.bottom > top - 8 && box.top < top + note.offsetHeight + 8 &&
        box.right > left - 8 && box.left < left + note.offsetWidth + 8;
    }
    const occupied = (firstNote.getClientRects().length > 0 && overlaps(firstNote)) ||
      Array.from(field.querySelectorAll('#board .note')).some(overlaps);
    field.style.setProperty('--sample-row-height', (note.offsetHeight + 20) + 'px');
    field.classList.toggle('sample-row', Boolean(occupied));
  }
  function drop(x) {
    const {min,max} = bounds();
    position = max === min ? 1 : Math.max(0, Math.min(1, (x - min) / (max - min)));
    cancel();
    layout();
  }
  function dismiss() {
    dismissed = true;
    showOnBoard(true);
    restore.focus({preventScroll:true});
  }
  note.addEventListener('pointerdown', e => {
    if (pointer || !e.isPrimary || e.button !== 0) return;
    pointer = {id:e.pointerId, x:e.clientX, y:e.clientY, start:restX(), horizontal:false};
    note.setPointerCapture(e.pointerId);
  });
  note.addEventListener('pointermove', e => {
    if (pointer?.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x;
    if (!pointer.horizontal) {
      if (Math.abs(dx) < 5 || Math.abs(dx) < Math.abs(e.clientY - pointer.y)) return;
      pointer.horizontal = true;
      note.classList.add('dragging');
    }
    paint(pointer.start + dx);
  });
  note.addEventListener('pointerup', e => {
    if (pointer?.id !== e.pointerId) return;
    if (!pointer.horizontal) { cancel(); return; }
    const x = pointer.start + e.clientX - pointer.x;
    const {min,max} = bounds();
    if (x < min - 48 || x > max + 48) dismiss();
    else drop(x);
  });
  for (const event of ['pointercancel','lostpointercapture']) {
    note.addEventListener(event, e => { if (pointer?.id === e.pointerId) cancel(); });
  }
  note.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    if (e.shiftKey) dismiss();
    else drop(restX() + (e.key === 'ArrowLeft' ? -24 : 24));
  });
  restore.addEventListener('click', () => {
    position = 1;
    dismissed = false;
    showOnBoard(true);
    layout();
    note.focus({preventScroll:true});
  });
  window.addEventListener('blur',cancel);
  return {showOnBoard,layout};
})();
