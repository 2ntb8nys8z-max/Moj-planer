'use strict';

const taskDetail = (() => {
  const dialog = document.querySelector('#task-detail');
  const slot = dialog.querySelector('.detail-slot');
  const paper = dialog.querySelector('.detail-paper');
  const veil = dialog.querySelector('.detail-veil');
  const compact = dialog.querySelector('.detail-compact');
  const scroll = dialog.querySelector('.detail-scroll');
  const closeButton = dialog.querySelector('.detail-close');
  const checkbox = dialog.querySelector('#task-finished');
  const finishLabel = dialog.querySelector('#finish-label');
  let activeId = null;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let source = null;
  let motion = [];
  let closing = false;

  let activeTask;
  function showCompletion() {
    checkbox.checked = activeTask.done;
    source.toggleAttribute('data-completed', activeTask.done);
    finishLabel.textContent = activeTask.done ? 'Zadanie wykonane' : 'Oznacz jako wykonane';
  }

  checkbox.addEventListener('change', () => {
    if (!activeTask) return;
    try {
      parent.oktiTaskBoard.complete(activeTask.id, checkbox.checked);
      activeTask.done = checkbox.checked;
    } catch (error) { reportErrorToUser(error); }
    showCompletion();
  });

  dialog.querySelector('#entry').onclick = () => {
    try { parent.oktiTaskBoard.openEntry(activeId); }
    catch (error) { reportErrorToUser(error); }
  };

  function renderTask(task) {
    activeId = task.id;
    activeTask = task;
    dialog.querySelector('.error').textContent = '';
    showCompletion();
    dialog.querySelector('.detail-icon').src = 'icon-' + task.icon + '.png';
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
    compact.dataset.index = source.dataset.index;
    compact.replaceChildren(...['img','.title','.minutes'].map(selector =>
      source.querySelector(':scope > ' + selector).cloneNode(true)));
  }

  // Use the resting slot to measure the full sheet, even mid-animation.
  function foldedPose() {
    const small = source.getBoundingClientRect(), full = slot.getBoundingClientRect();
    const w = source.offsetWidth, h = source.offsetHeight;
    compact.style.width = w + 'px';
    compact.style.height = h + 'px';
    compact.style.transform = 'scale(' + full.width / w + ',' + full.height / h + ')';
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
    source.setAttribute('aria-expanded','false');
    document.documentElement.classList.remove('reading-task');
    dialog.close();
    taskClocks.hide();
    source.focus({preventScroll:true});
    source = null;
    activeId = null;
    closing = false;
    activeTask = null;
    window.dispatchEvent(new Event('task-detail-closed'));
  }

  function close() {
    if (!source || closing) return;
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
      source.setAttribute('aria-expanded','true');
      if (!reduced.matches && paper.animate) play(false);
    }
  };
})();
