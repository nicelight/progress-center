import { lightGlints } from './glints.js';

// The original glint positions divide the toy into regions so that narrow arch
// legs and small cube faces receive the same attention as the larger surfaces.
function glintRegions(element) {
  const surfaces = [...element.querySelector('.sculpture-shape').children]
    .filter(surface => !surface.hasAttribute('transform'));
  const anchors = [...element.querySelectorAll('.piece-glints use')].map(star =>
    new DOMPoint(star.x.baseVal.value, star.y.baseVal.value));
  return anchors.map(anchor => {
    const neighbours = anchors.filter(other => other !== anchor);
    const spacing = Math.min(...neighbours.map(other => Math.hypot(other.x - anchor.x, other.y - anchor.y)));
    return { anchor, radius: spacing * 0.7, surface: surfaces.find(face => face.isPointInFill(anchor)) };
  });
}

function placeGlint(star, { anchor, radius, surface }) {
  let x = anchor.x;
  let y = anchor.y;
  if (surface) {
    for (let attempt = 0; attempt < 32; attempt++) {
      const px = anchor.x + (Math.random() * 2 - 1) * radius;
      const py = anchor.y + (Math.random() * 2 - 1) * radius;
      // Keep the entire six-unit-high ray, including its outline, on the face.
      if ([-6, 6].every(dx => [-7, 7].every(dy => surface.isPointInFill(new DOMPoint(px + dx, py + dy))))) {
        x = px;
        y = py;
        break;
      }
    }
  }
  star.setAttribute('x', x);
  star.setAttribute('y', y);
}

// Each piece keeps its place in the paint order, even when it captures the pointer.
export function setupSculpture(scene) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const backdrop = scene.querySelector('.art-backdrop');
  const pieces = new Map(Array.from(scene.querySelectorAll('[data-piece]'), element => [
    element, { element, glints: element.querySelector('.piece-glints'), x: 0, y: 0, returning: null },
  ]));
  let drag = null;
  let fadeDistance = 1;
  let frame = 0;

  function opacityAtDistance(distance) {
    if (!distance) return '';
    return String(0.16 + 0.84 * Math.exp(-distance / fadeDistance));
  }

  function paint(now) {
    frame = 0;
    let strongest = 0;
    let nextStrongest = 0;
    let leadingPiece;
    let animating = false;
    for (const piece of pieces.values()) {
      if (piece.returning) {
        const { start, x, y, duration } = piece.returning;
        const progress = Math.min(1, Math.max(0, (now - start) / duration));
        // Smoothstep comes to rest with zero velocity and no overshoot.
        const remaining = 1 - progress * progress * (3 - 2 * progress);
        piece.x = x * remaining;
        piece.y = y * remaining;
        if (progress === 1) piece.returning = null;
        else animating = true;
      }
      const distance = Math.hypot(piece.x, piece.y);
      if (distance > strongest) {
        nextStrongest = strongest;
        strongest = distance;
        leadingPiece = piece;
      } else {
        nextStrongest = Math.max(nextStrongest, distance);
      }
      piece.element.style.translate = distance ? `${piece.x}px ${piece.y}px` : '';
    }

    for (const piece of pieces.values()) {
      // A second toy can be picked up while the first one is settling.
      const distance = piece === leadingPiece ? nextStrongest : strongest;
      piece.element.style.opacity = piece === drag?.piece ? '' : opacityAtDistance(distance);
    }
    backdrop.style.opacity = opacityAtDistance(strongest);
    if (animating) schedule();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  scene.addEventListener('pointerdown', event => {
    const element = event.target.closest('[data-piece]');
    if (!element || drag || !event.isPrimary || event.button !== 0) return;
    const piece = pieces.get(element);
    piece.returning = null;
    piece.regions ??= glintRegions(element);
    const extinguish = lightGlints(element, piece.glints.cloneNode(true), (star, index) => {
      placeGlint(star, piece.regions[index]);
    });
    fadeDistance = Math.max(1, scene.clientWidth * 0.38);
    drag = {
      piece, pointerId: event.pointerId, extinguish,
      originX: event.clientX - piece.x, originY: event.clientY - piece.y,
    };
    element.setAttribute('data-held', '');
    scene.setPointerCapture(event.pointerId);
    schedule();
  });

  scene.addEventListener('pointermove', event => {
    if (drag?.pointerId !== event.pointerId) return;
    drag.piece.x = event.clientX - drag.originX;
    drag.piece.y = event.clientY - drag.originY;
    schedule();
  });

  function release() {
    if (!drag) return;
    const { piece, pointerId, extinguish } = drag;
    drag = null;
    piece.element.removeAttribute('data-held');
    extinguish();
    if (scene.hasPointerCapture(pointerId)) scene.releasePointerCapture(pointerId);
    piece.returning = {
      x: piece.x, y: piece.y, start: performance.now(), duration: reducedMotion.matches ? 120 : 480,
    };
    schedule();
  }

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    scene.addEventListener(type, event => {
      if (event.pointerId === drag?.pointerId) release();
    });
  }
  window.addEventListener('blur', release);
}
