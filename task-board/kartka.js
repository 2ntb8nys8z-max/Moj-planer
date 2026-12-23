'use strict';

const taskPaperCard = (() => {
  const template = document.querySelector('#task-paper-card');
  const agedFaces = [
    {index:5, angle:-.6, surface:'sheet-light.webp?v=33-513', shade:'shade-light.webp?v=33-513'},
    {index:4, angle:1.45, surface:'sheet-medium.webp?v=33-513', shade:'shade-medium.webp?v=33-513'},
    {index:2, angle:-.8, surface:'sheet-peach-worn.webp?v=33-511', shade:'corner-shadow-crumpled.webp?v=33-511'}
  ];
  const lightVariantB = {...agedFaces[0], surface:'sheet-light-alternate.webp?v=33-519', shade:'shade-light-alternate.webp?v=33-514'};

  const lightFaces = [
    lightVariantB, agedFaces[0],
    {angle:-1.1, surface:'sheet-light-d.webp?v=33-539', shade:'shade-light-d.webp?v=33-539'},
    {angle:.65, surface:'sheet-light-f.webp?v=33-539', shade:'shade-light-f.webp?v=33-539'}
  ];

  function extraWear(name, angle) {
    return {angle, surface:'sheet-'+name+'.webp?v=33-540',
      shade:'shade-'+name+'.webp?v=33-540', ink:'ink-'+name+'.webp?v=33-540'};
  }
  const wearByLevel = {
    2: lightFaces,
    3: [agedFaces[1], extraWear('medium-b',-.9), extraWear('medium-d',.6), extraWear('medium-f',-1.3)],
    4: [agedFaces[2], extraWear('worn-b',1.2), extraWear('worn-d',-1.35), extraWear('worn-f',.5)]
  };

  const originalFaces = [-1.25, 1.15, -.8, -1.5, 1.45, -.6, 1.1, -.95].map((angle, index) => ({
    index,
    angle,
    surface: 'sheet-' + index + '.webp',
    shade: 'shade-' + index + '.webp'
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

  function faceFor(task, counts = {}) {
    const frozen = task.done && task.finishedPaper;
    const days = frozen ? frozen.days : (task.ageDays ?? daysSince(task.createdAt));
    const level = days === 0 ? 1 : days <= 3 ? 2 : days <= 7 ? 3 : 4;

    // The saved surface is the paper's permanent colour. Age selects only
    // the photographed wear and matching physical shadow.
    const original = originalFaces[task.surface] ?? originalFaces[0];
    const choices = wearByLevel[level];
    let face = original, variant = 0;
    if (choices) {
      const used = counts[level] || 0;
      variant = frozen ? frozen.variant : (task.wearVariant ?? used % choices.length);
      face = choices[variant] || choices[0];
      counts[level] = used + 1;
    }
    return {frozen,days,level,face,variant,original,alternate:level===2 && face!==agedFaces[0]};
  }
  function create(task,counts={}){
    const {frozen,days,level,face,variant,original,alternate}=faceFor(task,counts);
    const {angle, surface, shade} = face;
    const index = original.index, wearIndex = face.index;
    const note = template.content.firstElementChild.cloneNode(true);
    if (face.ink) note.style.setProperty('--wear-mask', 'url(' + face.ink + ')');
    note.dataset.variant = String(variant);
    note.dataset.id = task.id;
    note.dataset.index = String(index);
    note.dataset.ageLevel = String(level);
    note.toggleAttribute('data-alternate-paper', alternate);
    note.toggleAttribute('data-completed', task.done);
    note.style.setProperty('--angle', angle + 'deg');
    note.style.setProperty('--surface', 'url(' + surface + ')');
    note.style.setProperty('--shade', 'url(' + shade + ')');
    note.style.setProperty('--cast-position', (wearIndex%4)*100/3+'% '+Math.floor(wearIndex/4)*100+'%');
    note.querySelector('.title').textContent = task.title.replace(/\p{L}/u, letter => letter.toLocaleUpperCase('pl-PL'));
    note.querySelector('.note-open').setAttribute('aria-label', task.title);
    const age = note.querySelector('.paper-age');
    age.hidden = !task.done && days === 0;
    age.textContent = days ? days + (days === 1 ? ' dzień' : ' dni') : '';
    if (task.done) {
      age.textContent = !frozen?.known ? 'Zrobione' : days === 0 ? 'Zrobione tego samego dnia'
        : days === 1 ? 'Zrobione po 1 dniu' : 'Zrobione po ' + days + ' dniach';
    }
    return note;
  }

  function copyFace(source, target) {
    target.style.setProperty('--wear-mask', source.style.getPropertyValue('--wear-mask'));
    target.dataset.index = source.dataset.index;
    target.dataset.clock = source.dataset.clock;
    target.dataset.ageLevel = source.dataset.ageLevel;
    target.toggleAttribute('data-alternate-paper', source.hasAttribute('data-alternate-paper'));
    target.replaceChildren(...Array.from(source.children)
      .filter(el => el.hasAttribute('data-paper-part'))
      .map(el => el.cloneNode(true)));
  }

  return {create, copyFace, microphone, faceFor};
})();
