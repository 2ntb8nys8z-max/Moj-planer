'use strict';

const taskDetail = (() => {
  const dialog = document.querySelector('#task-detail');
  const slot = dialog.querySelector('.detail-slot');
  const paper = dialog.querySelector('.detail-paper');
  const veil = dialog.querySelector('.detail-veil');
  const compact = dialog.querySelector('.detail-compact');
  const scroll = dialog.querySelector('.detail-scroll');
  const closeButton = dialog.querySelector('.detail-close');
  const finishTrack = dialog.querySelector('#task-finished');
  const finishControl = finishTrack.parentElement;
  const finishTouch = finishControl.querySelector('.finish-touch');
  // On touch WebKit the finger can operate a real system switch beneath the visible handle.
  finishTouch.hidden = !('switch' in finishTouch && !navigator.vibrate && navigator.maxTouchPoints > 0);
  const finishLabel = dialog.querySelector('#finish-label');
  let activeId = null;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let source = null;
  let motion = [];
  let closing = false;

  let activeTask;
  let slide = null;
  let undoPointer = null;
  let blockPointerClick = false;

  function resetSlide(completed = false) {
    if (!slide) return;
    const {id, target} = slide;
    if (completed !== true) finishTouch.removeAttribute('switch');
    slide = null;
    finishTrack.classList.remove('dragging');
    finishTrack.style.removeProperty('--progress');
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
  }

  const plan=dialog.querySelector('.paper-plan'), toggle=dialog.querySelector('#plan-toggle');
  const form=dialog.querySelector('#plan-form'), date=dialog.querySelector('#plan-date'), time=dialog.querySelector('#plan-time');
  const remove=dialog.querySelector('#plan-remove');
  window.oktiOpenPaperKey=()=>dialog.open && !closing && activeTask && !activeTask.done ? activeTask.id : null;
  dialog.querySelector('#talk-paper').onclick=()=>{
    if(!parent.OktiPaperVoice?.open('voice'))reportErrorToUser(Error('Otwórz ponownie kartkę lub odśwież Okti.'));
  };
  function planState(){
    const slot=activeTask.schedule;
    plan.hidden=activeTask.done;
    form.hidden=true;toggle.setAttribute('aria-expanded','false');
    toggle.textContent=slot?'W kalendarzu · '+slot.date.split('-').reverse().join('.')+' · '+slot.time:'Zaplanuj w kalendarzu';
    remove.hidden=!slot;
    const now=new Date(Math.ceil((Date.now()+60000)/300000)*300000);
    const pad=n=>String(n).padStart(2,'0');
    date.value=slot?.date || [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');
    time.value=slot?.time || pad(now.getHours())+':'+pad(now.getMinutes());
  }
  toggle.onclick=()=>{
    form.hidden=!form.hidden;toggle.setAttribute('aria-expanded',String(!form.hidden));
    if(!form.hidden)form.scrollIntoView({block:'nearest'});
  };
  function pin(slot){
    if(!activeTask || closing)return;
    try{parent.oktiTaskBoard.schedule(activeTask.id,slot);}
    catch(error){reportErrorToUser(error);}
  }
  form.onsubmit=e=>{e.preventDefault();pin({date:date.value,time:time.value});};
  remove.onclick=()=>pin(null);
  function showCompletion() {
    planState();
    const done = activeTask.done;
    finishTrack.setAttribute('aria-pressed', String(done));
    finishTrack.setAttribute('aria-label', done ? 'Zakończone. Przywróć zadanie' : 'Zakończ zadanie');
    source.toggleAttribute('data-completed', done);
    finishLabel.textContent = done ? 'Zakończone · Cofnij' : 'Przesuń, aby zakończyć';
  }

  function toggleCompletion() {
    if (!activeTask || closing) return;
    const done = !activeTask.done;
    try {
      const clock = parent.oktiTaskBoard.complete(activeTask.id, done, Number(source.dataset.variant));
      if (clock) activeTask.clock = clock;
    } catch (error) { finishTouch.removeAttribute('switch'); reportErrorToUser(error); return; }
    if (done) taskCelebration.fire();
    else taskCelebration.clear();
    activeTask.done = done;
    dialog.querySelector('.error').textContent = '';
    taskClocks.show(activeTask);
    showCompletion();
  }

  function slideProgress(x) {
    return Math.max(0, Math.min(1, (x-slide.start) / slide.travel));
  }
  finishControl.addEventListener('pointerdown', e => {
    blockPointerClick = false;
    if (!activeTask || slide || e.button !== 0 || !e.isPrimary) return;
    if (activeTask.done) {
      undoPointer = e.pointerId;
      return;
    }
    const handle = finishTrack.querySelector('.finish-handle').getBoundingClientRect();
    const left = finishTrack.getBoundingClientRect().left + 4;
    const atStart = e.clientX <= left + handle.width + 4;
    if (!atStart && (e.clientX < handle.left - 4 || e.clientX > handle.right + 4)) return;
    // The returning handle can be caught again before it reaches its resting position.
    taskCelebration.prepareAudio();
    const start = atStart ? e.clientX : e.clientX - (handle.left-left);
    const travel = Math.max(1, finishTrack.clientWidth-handle.width-8);
    const target = e.target === finishTouch ? finishTouch : finishTrack;
    if (target === finishTouch && e.pointerType === 'touch') {
      // WebKit ticks as the finger crosses the native switch midpoint. Align that
      // midpoint with the same endpoint used by the visible slider.
      const endpoint = start - finishControl.getBoundingClientRect().left + travel * .98;
      finishTouch.style.width = (2 * endpoint) + 'px';
      finishTouch.setAttribute('switch', '');
      finishTouch.checked = false;
    }
    slide = {id:e.pointerId, start, travel, target};
    target.setPointerCapture(e.pointerId);
    finishTrack.classList.add('dragging');
    finishTrack.style.setProperty('--progress',slideProgress(e.clientX));
  });
  finishControl.addEventListener('pointermove', e => {
    if (slide?.id !== e.pointerId) return;
    const progress = slideProgress(e.clientX);
    finishTrack.style.setProperty('--progress',progress);
    if (progress >= .98) finishSlide();
  });
  function finishSlide() {
    resetSlide(true);
    blockPointerClick = true;
    toggleCompletion();
  }
  finishControl.addEventListener('pointerup', e => {
    if (undoPointer === e.pointerId) {
      undoPointer = null;
      if (finishTrack.contains(document.elementFromPoint(e.clientX,e.clientY))) {
        blockPointerClick = true;
        toggleCompletion();
      }
      return;
    }
    if (slide?.id !== e.pointerId) return;
    if (slideProgress(e.clientX) >= .94) finishSlide();
    else resetSlide();
  });
  finishTrack.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === 'Enter') taskCelebration.prepareAudio();
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    finishControl.addEventListener(type, e => {
      if (undoPointer === e.pointerId) undoPointer = null;
      if (slide?.id === e.pointerId) resetSlide();
    });
  }
  // A cancelled or short swipe must not become a native tap at touchend.
  finishTouch.addEventListener('touchend', e => {
    if (!activeTask?.done) e.preventDefault();
  }, {passive:false});
  finishTouch.addEventListener('click', e => e.preventDefault());
  window.addEventListener('blur',resetSlide);
  finishTrack.addEventListener('click', e => {
    if (e.detail === 0 || (activeTask?.done && !blockPointerClick)) toggleCompletion();
    blockPointerClick = false;
  });

  dialog.querySelector('#entry').onclick = () => {
    try { parent.oktiTaskBoard.openEntry(activeId); }
    catch (error) { reportErrorToUser(error); }
  };

  function renderTask(task) {
    taskCelebration.prepareAudio();
    finishTouch.removeAttribute('switch');
    undoPointer = null;
    activeId = task.id;
    activeTask = task;
    dialog.querySelector('.error').textContent = '';
    showCompletion();
    const symbols = [
      'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h6',
      'M7 3l3 5-2 2c1 3 3 5 6 6l2-2 5 3-1 3c-1 2-5 1-8-1-5-3-9-8-9-12 0-2 2-4 4-4z',
      'M3 5h18v14H3z M3 6l9 7 9-7',
      'M4 20h17 M6 16v-4h3v4z M11 16V8h3v8z M16 16V4h3v12z',
      'M2 5q5-2 10 1v15q-5-3-10-1z M12 6q5-3 10-1v15q-5-2-10 1',
      'M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2z M9 3v15 M15 6v15'
    ];
    dialog.querySelector('.detail-icon path').setAttribute('d', symbols[task.icon] || symbols[0]);
    paper.dataset.tone = ['plum','blue','honey','sage','honey','plum','sage','honey'][source.dataset.index] || 'honey';
    dialog.querySelector('#detail-title').textContent = task.title;
    taskClocks.show(task);
    const description = dialog.querySelector('.detail-description');
    description.textContent = task.description || '';
    description.hidden = !task.description;
    const list = dialog.querySelector('.detail-steps');
    list.replaceChildren(...(task.steps || []).map(text => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    list.hidden = !list.childElementCount;
    paper.style.setProperty('--surface', source.style.getPropertyValue('--surface'));
    paper.style.setProperty('--shade', source.style.getPropertyValue('--shade'));
    taskPaperCard.copyFace(source,compact);
  }

  // Use the resting slot to measure the full sheet, even mid-animation.
  function foldedPose() {
    const small = source.getBoundingClientRect(), full = slot.getBoundingClientRect();
    const w = source.offsetWidth, h = source.offsetHeight;
    compact.style.width = w + 'px';
    compact.style.height = h + 'px';
    compact.style.transform = 'scale(' + full.width / w + ',' + full.height / h + ')';
    const modal=window.frameElement?.closest('#calendarPaperDetail');
    if(modal){
      const x=Number(modal.dataset.x)-full.x-full.width/2, y=Number(modal.dataset.y)-full.y-full.height/2;
      return 'translate('+x+'px,'+y+'px) rotate(5deg) scale('+34/full.width+','+32/full.height+')';
    }
    const dx = small.x + small.width / 2 - full.x - full.width / 2;
    const dy = small.y + small.height / 2 - full.y - full.height / 2;
    return 'translate(' + dx + 'px,' + dy + 'px) rotate(' +
      source.style.getPropertyValue('--angle') + ') scale(' + w/full.width + ',' + h/full.height + ')';
  }

  function clearMotion() {
    for (const a of motion) { a.onfinish = null; a.cancel(); }
    motion = [];
  }

  function play(backward) {
    const duration = backward ? 285 : 390;
    const options = {
      duration, easing: 'cubic-bezier(.32,.05,.20,1)',
      direction: backward ? 'reverse' : 'normal', fill: 'both'
    };
    const detailInk = [{opacity:0,offset:0},{opacity:0,offset:.23},{opacity:1,offset:.85},{opacity:1}];
    motion = [
      paper.animate([{transform:foldedPose()},{transform:'none'}], options),
      compact.animate([{opacity:1},{opacity:0,offset:.5},{opacity:0}], options),
      scroll.animate(detailInk, options),
      closeButton.animate(detailInk, options),
      veil.animate([{opacity:0},{opacity:1}],options)
    ];
    motion[0].onfinish = backward ? finishClosing : clearMotion;
  }

  function finishClosing() {
    clearMotion();
    source.classList.remove('detail-source');
    source.querySelector('.note-open').setAttribute('aria-expanded','false');
    document.documentElement.classList.remove('reading-task');
    dialog.close();
    taskClocks.hide();
    source.querySelector('.note-open').focus({preventScroll:true});
    source = null;
    activeId = null;
    closing = false;
    activeTask = null;
    window.dispatchEvent(new Event('task-detail-closed'));
  }

  function close() {
    if (!source || closing) return;
    resetSlide();
    closing = true;
    if (reduced.matches || !paper.animate) { finishClosing(); return; }
    if (motion.length && motion[0].playState === 'running') {
      motion[0].onfinish = finishClosing;
      for (const a of motion) a.reverse();
    } else {
      clearMotion();
      play(true);
    }
  }

  // A mobile browser can suppress the click immediately following a horizontal drag.
  closeButton.addEventListener('pointerup', e => {
    if (e.pointerType === 'touch' && e.isPrimary && closeButton.contains(document.elementFromPoint(e.clientX,e.clientY))) close();
  });
  closeButton.addEventListener('click', close);
  dialog.addEventListener('click', e => {
    if (e.target === veil || e.target === dialog) close();
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  return {
    open(note, task) {
      if (source || dialog.open) return;
      source = note;
      renderTask(task);
      document.documentElement.classList.add('reading-task');
      dialog.showModal();
      scroll.scrollTop = 0;
      source.classList.add('detail-source');
      source.querySelector('.note-open').setAttribute('aria-expanded','true');
      if (!reduced.matches && paper.animate) play(false);
    }
  };
})();
