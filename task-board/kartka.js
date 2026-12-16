'use strict';

const taskPaperCard = (() => {
  const template = document.querySelector('#task-paper-card');
  const filters = document.querySelector('#paper-filters');
  const svgNS = 'http://www.w3.org/2000/svg';
  const effects = new Map();
  const dayLength = 86400000;
  const folds = [
    [],
    [[-4,56,35,59,103,49], [21,104,35,59,52,-4]],
    [[-4,46,36,51,103,37], [18,-4,36,51,22,104], [36,51,61,72,102,62],
     [61,72,60,103,83,103], [61,72,73,28,91,-4]],
    [[-4,32,28,35,103,47], [19,-4,28,35,14,103], [28,35,48,57,79,64],
     [-4,63,48,57,75,25], [48,57,40,82,42,103], [40,82,77,85,103,78],
     [79,64,77,85,91,103], [75,25,79,64,104,49], [76,-4,75,25,104,16],
     [7,20,28,35,44,12], [-4,93,11,80,40,82]]
  ];
  const wash = [0, .08, .20, .34];
  const displacement = [0, .6, .95, 1.45];

  function dayNumber(date) {
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayLength;
  }

  function age(createdAt, now = new Date()) {
    // ISO date-only legacy values already describe a calendar day. Zoned timestamps use local dates.
    const dateOnly = typeof createdAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(createdAt);
    const date = createdAt == null || createdAt === '' ? null : new Date(createdAt);
    const start = dateOnly ? date.getTime() / dayLength : date ? dayNumber(date) : NaN;
    const daysOld = Number.isFinite(start) ? Math.max(0, dayNumber(now) - start) : 0;
    const ageLevel = daysOld === 0 ? 0 : daysOld <= 3 ? 1 : daysOld <= 7 ? 2 : 3;
    return {daysOld, ageLevel};
  }

  function seed(id) {
    let value = 2166136261;
    for (const char of String(id)) value = Math.imul(value ^ char.codePointAt(0), 16777619);
    return value >>> 0;
  }

  function titleFor(title) {
    const text = String(title ?? '').trim();
    return text.replace(/\p{L}/u, letter => letter.toLocaleUpperCase('pl-PL'));
  }

  function svgData(content) {
    return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="' + svgNS +
      '" viewBox="0 0 100 100" preserveAspectRatio="none">' + content + '</svg>');
  }

  function buildEffect(level, mirror) {
    const key = level + '-' + Number(mirror);
    if (effects.has(key)) return effects.get(key);
    const transform = mirror ? 'translate(100 0) scale(-1 1)' : '';
    const opacity = [0, .14, .21, .29][level];
    const creasePaths = folds[level].map(([x,y,a,b,u,v], index) => {
      const curve = 'M'+x+' '+y+' Q'+(a-3)+' '+(b+1)+' '+a+' '+b+' T'+u+' '+v;
      const weight = level === 1 ? .75 : index%3 === 0 ? 1.45 : .8;
      const normal = (px,py,width) => {
        const length = Math.hypot(px,py) || 1;
        return [-py*width/length,px*width/length];
      };
      const [m,n] = normal(u-x,v-y,weight);
      const shadow = curve + ' Q'+(a+m)+' '+(b+n)+' '+x+' '+y+'Z';
      const ridge = 'M'+x+' '+y+' Q'+(a-m*.55)+' '+(b-n*.55)+' '+u+' '+v+
        ' Q'+(a-m*1.35)+' '+(b-n*1.35)+' '+x+' '+y+'Z';
      return {curve,weight,shadow,ridge};
    });
    const facets = folds[level].map(([x,y,a,b,u,v], index) =>
      '<path d="M'+x+' '+y+' L'+a+' '+b+' '+u+' '+v+' '+(a+7)+' '+(b+8)+' Z" '+
      'fill="url(#facet'+(index%2)+')" opacity="'+opacity*(index%3===0 ? .9 : .65)+'"/>'
    ).join('');
    const light = svgData('<defs><filter id="soft"><feGaussianBlur stdDeviation=".55"/></filter>'+
      '<linearGradient id="facet0" x2="0%" y2="100%"><stop stop-color="#fef5d8"/><stop offset="1" stop-color="#fef5d8" stop-opacity="0"/></linearGradient>'+
      '<linearGradient id="facet1" x2="100%" y2="100%"><stop stop-color="#725035"/><stop offset="1" stop-color="#725035" stop-opacity="0"/></linearGradient></defs>'+
      '<g transform="'+transform+'">'+facets+
      '<g fill="#4b2f1e" opacity="'+opacity+'" filter="url(#soft)">'+creasePaths.map(p=>'<path d="'+p.shadow+'"/>').join('')+'</g>'+
      '<g fill="#fff9e7" opacity="'+(opacity*.92)+'" filter="url(#soft)">'+creasePaths.map(p=>'<path d="'+p.ridge+'"/>').join('')+'</g></g>');
    const strokes = creasePaths.map(p=>'<path d="'+p.curve+'" stroke-width="'+p.weight+'"/>').join('');
    const map = svgData('<defs><filter id="roll"><feGaussianBlur stdDeviation="1.25"/></filter></defs>'+
      '<rect width="100" height="100" fill="#808080"/>'+
      '<g transform="'+transform+'" filter="url(#roll)" fill="none">'+
      '<g stroke="#16e580" transform="translate(0 -1.3)">'+strokes+'</g>'+
      '<g stroke="#e51680" transform="translate(0 1.3)">'+strokes+'</g></g>');
    const filter = document.createElementNS(svgNS,'filter');
    filter.id = 'paper-ink-'+key;
    filter.setAttribute('x','-4%');
    filter.setAttribute('y','-4%');
    filter.setAttribute('width','108%');
    filter.setAttribute('height','108%');
    filter.setAttribute('primitiveUnits','objectBoundingBox');
    filter.setAttribute('color-interpolation-filters','sRGB');
    const heightMap = document.createElementNS(svgNS,'feImage');
    for (const [name,value] of Object.entries({x:0,y:0,width:1,height:1,result:'height'}))
      heightMap.setAttribute(name,value);
    heightMap.setAttribute('href',map);
    const bend = document.createElementNS(svgNS,'feDisplacementMap');
    for (const [name,value] of Object.entries({in:'SourceGraphic',in2:'height',scale:displacement[level]/100,xChannelSelector:'R',yChannelSelector:'G'}))
      bend.setAttribute(name,value);
    filter.append(heightMap,bend);
    filters.append(filter);
    const effect = {light:'url("'+light+'")', filter:'url(#'+filter.id+')'};
    effects.set(key,effect);
    return effect;
  }

  function microphone() {
    return document.querySelector('#task-mic-control').content.firstElementChild.cloneNode(true);
  }

  function setAge(note, task, now) {
    const {daysOld, ageLevel} = age(task.createdAt, now);
    const label = note.querySelector('.paper-age');
    label.hidden = !daysOld;
    label.textContent = daysOld ? daysOld + (daysOld === 1 ? ' dzień' : ' dni') : '';
    if (note.dataset.ageLevel !== String(ageLevel)) {
      note.dataset.ageLevel = String(ageLevel);
      note.style.setProperty('--paper-wash', wash[ageLevel]);
      if (ageLevel) {
        const effect = buildEffect(ageLevel, Boolean(seed(task.id) & 1));
        note.style.setProperty('--paper-folds',effect.light);
        note.style.setProperty('--paper-bend',effect.filter);
      } else {
        note.style.removeProperty('--paper-folds');
        note.style.removeProperty('--paper-bend');
      }
    }
  }

  function create(task) {
    const variant = task.surface, identity = seed(task.id);
    const note = template.content.firstElementChild.cloneNode(true);
    note.dataset.id = task.id;
    note.dataset.index = String(variant);
    note.toggleAttribute('data-completed', task.done);
    note.style.setProperty('--angle', ((identity%25-12)/9) + 'deg');
    note.style.setProperty('--tape-tilt', (((identity>>>6)%43-21)/8) + 'deg');
    note.style.setProperty('--tape-left', (27 + (identity>>>12)%10) + '%');
    note.style.setProperty('--surface', 'url(sheet-' + variant + '.webp)');
    note.style.setProperty('--shade', 'url(shade-' + variant + '.webp)');
    note.style.setProperty('--cast-position', (variant%4)*100/3+'% '+Math.floor(variant/4)*100+'%');
    const title = titleFor(task.title);
    note.querySelector('.title').textContent = title;
    note.querySelector('.note-open').setAttribute('aria-label', title);
    setAge(note,task);
    return note;
  }

  function copyFace(source, target) {
    target.dataset.index = source.dataset.index;
    target.dataset.clock = source.dataset.clock;
    target.dataset.ageLevel = source.dataset.ageLevel;
    for (const name of ['--paper-wash','--paper-folds','--paper-bend','--tape-tilt','--tape-left'])
      target.style.setProperty(name,source.style.getPropertyValue(name));
    target.replaceChildren(...Array.from(source.children)
      .filter(el => el.hasAttribute('data-paper-part'))
      .map(el => el.cloneNode(true)));
  }

  return {create, copyFace, microphone, setAge};
})();
