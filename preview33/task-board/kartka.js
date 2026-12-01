'use strict';

const taskPaperCard = (() => {
  const template = document.querySelector('#task-paper-card');
  const angles = [-1.25, 1.15, -.8, -1.5, 1.45, -.6, 1.1, -.95];

  function microphone() {
    return document.querySelector('#task-mic-control').content.firstElementChild.cloneNode(true);
  }

  function create(task) {
    const variant = task.surface;
    const note = template.content.firstElementChild.cloneNode(true);
    note.dataset.id = task.id;
    note.dataset.index = String(variant);
    note.toggleAttribute('data-completed', task.done);
    note.style.setProperty('--angle', angles[variant] + 'deg');
    note.style.setProperty('--surface', 'url(sheet-' + variant + '.webp)');
    note.style.setProperty('--shade', 'url(shade-' + variant + '.webp)');
    note.style.setProperty('--cast-position', (variant%4)*100/3+'% '+Math.floor(variant/4)*100+'%');
    note.querySelector('.title').textContent = task.title;
    note.querySelector('.note-open').setAttribute('aria-label', task.title);
    const mic = microphone();
    mic.setAttribute('aria-label', 'Edytuj głosem: ' + task.title);
    note.append(mic);
    return note;
  }

  function copyFace(source, target) {
    target.dataset.index = source.dataset.index;
    target.dataset.clock = source.dataset.clock;
    target.replaceChildren(...Array.from(source.children)
      .filter(el => el.hasAttribute('data-paper-part'))
      .map(el => el.cloneNode(true)));
  }

  return {create, copyFace, microphone};
})();
