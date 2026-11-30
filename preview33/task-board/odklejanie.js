'use strict';

// A diagonal cylinder bends the sheet. Each strip carries the original paper,
// lettering and icon through the same projection.
const paperPeel = (() => {
  const states = new WeakMap();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sliceCount = 16;
  const clamp01 = n => Math.max(0, Math.min(1, n));
  const smooth = n => { const t = clamp01(n); return t * t * (3 - 2 * t); };

  function makeSurface(note, direction) {
    const width = note.offsetWidth, height = note.offsetHeight;
    const dx = direction * .48, dy = Math.sqrt(1 - dx * dx);
    const origin = Math.min(0, dx * width);
    const length = Math.abs(dx) * width + dy * height;
    const face = document.createElement('span'), shadow = document.createElement('span');
    face.className = 'peel-face';
    shadow.className = 'peel-shadow';
    face.setAttribute('aria-hidden', 'true');
    shadow.setAttribute('aria-hidden', 'true');
    const content = [...note.children];
    const bands = [];
    for (let i = 0; i < sliceCount; i++) {
      const start = length * i / sliceCount, end = length * (i + 1) / sliceCount;
      const around = width + height;
      const point = (s, t) => ((origin + s) * dx + t * dy).toFixed(2) + 'px ' +
                              ((origin + s) * dy - t * dx).toFixed(2) + 'px';
      // Subpixel overlap avoids hairlines on screens with fractional pixel ratios.
      const clip = 'polygon(' + [point(start - .65, -around), point(start - .65, around),
                                 point(end + .65, around), point(end + .65, -around)].join(',') + ')';
      const part = document.createElement('span');
      part.className = 'paper-strip';
      part.style.clipPath = clip;
      const silhouette = part.cloneNode(false);
      for (const child of content) part.append(child.cloneNode(true));
      face.append(part);
      shadow.append(silhouette);
      bands.push({start, end, part, silhouette});
    }
    note.append(shadow, face);
    note.style.setProperty('--peel-direction', Math.atan2(dx, -dy) + 'rad');
    note.classList.add('peeling');
    return {note, face, shadow, dx, dy, origin, length, bands, amount:0, bend:.96, frame:0};
  }

  function paint(s) {
    const {note, length, origin, dx, dy, amount, bend} = s;
    const front = length * (1 - 1.10 * amount);
    const arc = length * .47;
    const radius = arc / bend;
    const float = smooth((amount - .64) / .36) * 7;
    function crossSection(distance) {
      const lifted = Math.max(0, distance - front);
      const curved = Math.min(arc, lifted);
      const angle = curved / radius;
      const tail = lifted - curved;
      return {along: radius * Math.sin(angle) + tail * Math.cos(angle) - lifted,
              z: float + radius * (1 - Math.cos(angle)) + tail * Math.sin(angle)};
    }
    // The in-plane displacement varies only along the peel direction. Between
    // two sections that displacement is an affine map of the original face.
    function project(band, a, b, vx, vy) {
      const ax = dx * a.along + vx * a.z, ay = dy * a.along + vy * a.z;
      const bx = dx * b.along + vx * b.z, by = dy * b.along + vy * b.z;
      const sx = (bx - ax) / (band.end - band.start);
      const sy = (by - ay) / (band.end - band.start);
      const at = origin + band.start;
      return 'matrix(' + [1 + sx*dx, sy*dx, sx*dy, 1 + sy*dy, ax - sx*at, ay - sy*at].join(',') + ')';
    }
    let a = crossSection(0);
    for (const band of s.bands) {
      const b = crossSection(band.end);
      band.part.style.transform = project(band, a, b, -.065, -.22);
      band.silhouette.style.transform = project(band, a, b, .24, .32);
      a = b;
    }
    const crease = front / length * 100;
    const light = clamp01(amount * 4);
    note.style.setProperty('--contact', 1 - smooth(amount / .85));
    note.style.setProperty('--cast', .27 * smooth(amount / .36));
    note.style.setProperty('--penumbra', (1.3 + 3.2 * amount) + 'px');
    note.style.setProperty('--crease-start', crease + '%');
    note.style.setProperty('--crease-light', (crease + 19) + '%');
    note.style.setProperty('--crease-end', (crease + 49) + '%');
    note.style.setProperty('--glint', .21 * bend * light);
    note.style.setProperty('--turn-shade', .15 * bend * light);
  }

  function animate(s, lifting) {
    cancelAnimationFrame(s.frame);
    const start = performance.now(), from = s.amount, fromBend = s.bend;
    const target = lifting ? 1 : 0;
    const duration = Math.max(100, (lifting ? 620 : 470) * Math.abs(target - from));
    function tick(now) {
      const t = clamp01((now - start) / duration), eased = smooth(t);
      s.amount = from + (target - from) * eased;
      if (lifting) {
        const peak = 1.19 - .71 * smooth((s.amount - .65) / .35);
        s.bend = fromBend + (peak - fromBend) * smooth(t / .32);
      } else {
        s.bend = fromBend + (.74 - fromBend) * eased;
      }
      paint(s);
      if (t < 1) s.frame = requestAnimationFrame(tick);
      else if (!lifting) {
        s.face.remove();
        s.shadow.remove();
        s.note.classList.remove('peeling');
        states.delete(s.note);
      }
    }
    tick(start);
  }
  return {
    lift(note, x) {
      if (reducedMotion.matches) return;
      const bounds = note.getBoundingClientRect();
      const direction = x < bounds.left + bounds.width / 2 ? -1 : 1;
      let s = states.get(note);
      if (!s) { s = makeSurface(note, direction); states.set(note, s); }
      animate(s, true);
    },
    stick(note) {
      const s = states.get(note);
      if (s) animate(s, false);
    }
  };
})();
