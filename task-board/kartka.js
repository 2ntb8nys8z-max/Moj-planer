'use strict';

const taskPaperCard = (() => {
  const template = document.querySelector('#task-paper-card');
  const faces = [
    {index:6, angle:1.1},
    {index:5, angle:-.6, surface:'sheet-light.webp?v=33-513', shade:'shade-light.webp?v=33-513'},
    {index:4, angle:1.45, surface:'sheet-medium.webp?v=33-513', shade:'shade-medium.webp?v=33-513'},
    {index:2, angle:-.8, surface:'sheet-peach-worn.webp?v=33-511', shade:'corner-shadow-crumpled.webp?v=33-511'}
  ];
  const lightVariantB = {...faces[1], surface:'sheet-light-alternate.webp?v=33-514', shade:'shade-light-alternate.webp?v=33-514'};

  const freshFaces = ['a', 'b', 'e'].map(variant => ({
    ...faces[0],
    surface: 'sheet-fresh-photo-' + variant + '.webp',
    shade: 'shade-fresh-photo-' + variant + '.webp?v=33-516'
  }));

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

  function create(task, useLightVariantB, freshIndex) {
    const days = daysSince(task.createdAt);
    const level = days === 0 ? 1 : days <= 3 ? 2 : days <= 7 ? 3 : 4;
    const alternate = level === 2 && useLightVariantB;
    const face = level === 1 ? freshFaces[freshIndex % freshFaces.length] : faces[level - 1];
    const {index, angle, surface, shade} = alternate ? lightVariantB : face;
    const note = template.content.firstElementChild.cloneNode(true);
    note.dataset.id = task.id;
    note.dataset.index = String(index);
    note.dataset.ageLevel = String(level);
    note.toggleAttribute('data-alternate-paper', alternate);
    note.toggleAttribute('data-completed', task.done);
    note.style.setProperty('--angle', angle + 'deg');
    note.style.setProperty('--surface', 'url(' + surface + ')');
    note.style.setProperty('--shade', 'url(' + shade + ')');
    note.style.setProperty('--cast-position', (index%4)*100/3+'% '+Math.floor(index/4)*100+'%');
    note.querySelector('.title').textContent = task.title.replace(/\p{L}/u, letter => letter.toLocaleUpperCase('pl-PL'));
    note.querySelector('.note-open').setAttribute('aria-label', task.title);
    const age = note.querySelector('.paper-age');
    age.hidden = days === 0;
    age.textContent = days ? days + (days === 1 ? ' dzień' : ' dni') : '';
    return note;
  }

  function copyFace(source, target) {
    target.dataset.index = source.dataset.index;
    target.dataset.clock = source.dataset.clock;
    target.dataset.ageLevel = source.dataset.ageLevel;
    target.toggleAttribute('data-alternate-paper', source.hasAttribute('data-alternate-paper'));
    target.replaceChildren(...Array.from(source.children)
      .filter(el => el.hasAttribute('data-paper-part'))
      .map(el => el.cloneNode(true)));
  }

  return {create, copyFace, microphone};
})();
