'use strict';

const taskPaperCard = (() => {
  const template = document.querySelector('#task-paper-card');
  const wornTemplate = document.querySelector('#task-worn-paper-card');
  const angles = [-1.25, 1.15, -.8, -1.5, 1.45, -.6, 1.1, -.95];

  function daysSince(createdAt) {
    if (!createdAt) return 0;
    const date = new Date(createdAt);
    if (!Number.isFinite(date.getTime())) return 0;
    const now = new Date();
    const day = value => Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
    const start = /^\d{4}-\d{2}-\d{2}$/.test(createdAt) ? date.getTime() : day(date);
    return Math.max(0, (day(now) - start) / 86400000);
  }

  function microphone() {
    return document.querySelector('#task-mic-control').content.firstElementChild.cloneNode(true);
  }

  function create(task, worn) {
    const variant = worn ? 2 : task.surface;
    const note = (worn ? wornTemplate : template).content.firstElementChild.cloneNode(true);
    note.dataset.id = task.id;
    note.dataset.index = String(variant);
    note.toggleAttribute('data-completed', task.done);
    note.style.setProperty('--angle', angles[variant] + 'deg');
    note.style.setProperty('--surface', worn ? 'url(sheet-peach-worn.webp?v=33-511)' : 'url(sheet-' + variant + '.webp)');
    note.style.setProperty('--shade', worn ? 'url(corner-shadow-crumpled.webp?v=33-511)' : 'url(shade-' + variant + '.webp)');
    note.style.setProperty('--cast-position', (variant%4)*100/3+'% '+Math.floor(variant/4)*100+'%');
    note.querySelector('.title').textContent = worn ? task.title.replace(/\p{L}/u, letter => letter.toLocaleUpperCase('pl-PL')) : task.title;
    note.querySelector('.note-open').setAttribute('aria-label', task.title);
    if (worn) {
      const days = daysSince(task.createdAt), age = note.querySelector('.paper-age');
      age.hidden = days === 0;
      age.textContent = days ? days + (days === 1 ? ' dzień' : ' dni') : '';
    }
    else {
      const mic = microphone();
      mic.setAttribute('aria-label', 'Edytuj głosem: ' + task.title);
      note.append(mic);
    }
    return note;
  }

  function copyFace(source, target) {
    target.dataset.index = source.dataset.index;
    target.dataset.clock = source.dataset.clock;
    target.toggleAttribute('data-worn', source.hasAttribute('data-worn'));
    target.replaceChildren(...Array.from(source.children)
      .filter(el => el.hasAttribute('data-paper-part'))
      .map(el => el.cloneNode(true)));
  }

  return {create, copyFace, microphone};
})();
