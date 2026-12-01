import { lightGlints } from './glints.js';

function lightFace(face) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const layer = document.createElementNS(svgNS, 'svg');
  layer.setAttribute('viewBox', '0 0 360 360');
  layer.setAttribute('aria-hidden', 'true');
  layer.classList.add('piece-glints', 'face-glints');
  for (let i = 0; i < 9; i++) {
    const star = document.createElementNS(svgNS, 'use');
    star.setAttribute('href', '#toy-glint');
    layer.append(star);
  }
  return lightGlints(face, layer, (star, index) => {
    // A random point in each ninth of the face keeps the sparkle evenly spread.
    star.setAttribute('x', index % 3 * 120 + 10 + Math.random() * 100);
    star.setAttribute('y', Math.floor(index / 3) * 120 + 10 + Math.random() * 100);
  });
}

export function setupDirectionCube(root) {
  const stage = root.querySelector('.cube-stage');
  const cube = stage.querySelector('.direction-cube');
  const cubeFaces = [...cube.querySelectorAll('.cube-face')];
  const faces = [...cube.querySelectorAll('[data-direction]')];
  const deck = root.querySelector('.direction-deck');
  const panels = [...deck.querySelectorAll('.direction-card')];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let selected = null;
  let revealTimer;
  const fades = new Map();

  function fade(panel, opening) {
    const opacity = Number(getComputedStyle(panel).opacity);
    fades.get(panel)?.cancel();
    panel.classList.add('showing');
    const animation = panel.animate(
      [{ opacity }, { opacity: opening ? 1 : 0 }],
      { duration: reduceMotion.matches ? 0 : (opening ? 260 : 180), easing: 'ease-out' }
    );
    fades.set(panel, animation);
    animation.onfinish = () => {
      if (fades.get(panel) !== animation) return;
      fades.delete(panel);
      if (opening && selected === panel) {
        revealTimer = setTimeout(() => {
          panel.classList.add('expanded');
          panel.querySelector('.direction-more').inert = false;
        }, 1000);
      } else {
        panel.classList.remove('showing', 'expanded');
      }
    };
  }

  function toggle(face) {
    clearTimeout(revealTimer);
    const previous = selected;
    const panel = document.getElementById(face.getAttribute('aria-controls'));
    selected = previous === panel ? null : panel;
    if (previous) {
      previous.inert = true;
      previous.querySelector('.direction-more').inert = true;
      fade(previous, false);
    }
    if (selected) {
      selected.classList.remove('expanded');
      selected.inert = false;
      selected.querySelector('.direction-more').inert = true;
      fade(selected, true);
    }
    deck.classList.toggle('has-selection', Boolean(selected));
    for (const button of faces) {
      button.setAttribute('aria-expanded', String(button === face && Boolean(selected)));
    }
  }

  const summarySizes = new ResizeObserver(entries => {
    for (const { target } of entries) {
      target.parentElement.style.setProperty('--summary-height', target.offsetHeight + 'px');
    }
  });
  for (const panel of panels) {
    panel.inert = true;
    summarySizes.observe(panel.querySelector('.direction-summary'));
  }

  let yaw = -33;
  let pitch = -30;
  let silhouetteEdge = 0;
  let turnFrame = 0;
  let gesture = null;
  let dragged = false;

  function orient() {
    cube.style.setProperty('--yaw', yaw + 'deg');
    cube.style.setProperty('--pitch', pitch + 'deg');
    const y = yaw * Math.PI / 180;
    const x = pitch * Math.PI / 180;
    const front = Math.cos(y) * Math.cos(x);
    const facing = [front, -Math.sin(y) * Math.cos(x), -Math.sin(x), -front];
    faces.forEach((face, index) => {
      // Behind the silhouette, a face is also outside the keyboard tab order.
      face.inert = facing[index] <= silhouetteEdge;
    });
  }

  function rotateTo(targetYaw, targetPitch, duration) {
    cancelAnimationFrame(turnFrame);
    const startYaw = yaw;
    const startPitch = pitch;
    const start = performance.now();
    function step(now) {
      const t = reduceMotion.matches ? 1 : Math.max(0, Math.min(1, (now - start) / duration));
      const eased = 1 - (1 - t) ** 3;
      yaw = startYaw + (targetYaw - startYaw) * eased;
      pitch = startPitch + (targetPitch - startPitch) * eased;
      orient();
      if (t < 1) turnFrame = requestAnimationFrame(step);
    }
    turnFrame = requestAnimationFrame(step);
  }

  function lightRemainingFaces() {
    if (!gesture || gesture.glints.length > 1) return;
    clearTimeout(gesture.holdTimer);
    for (const face of cubeFaces) {
      if (face !== gesture.face) gesture.glints.push(lightFace(face));
    }
  }

  cube.addEventListener('pointerdown', event => {
    const face = event.target.closest('.cube-face');
    if (!face || gesture || !event.isPrimary || event.button !== 0) return;
    cancelAnimationFrame(turnFrame);
    dragged = false;
    gesture = {
      id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch,
      lastMove: event.timeStamp, yawSpeed: 0, pitchSpeed: 0,
      face, glints: [lightFace(face)], holdTimer: setTimeout(lightRemainingFaces, 200),
    };
    face.setPointerCapture(event.pointerId);
  });

  cube.addEventListener('pointermove', event => {
    if (event.pointerId !== gesture?.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    if (!dragged) lightRemainingFaces();
    dragged = true;
    cube.classList.add('dragging');
    const degreesPerPixel = 100 / cube.offsetWidth;
    const previousYaw = yaw;
    const previousPitch = pitch;
    yaw = gesture.yaw + dx * degreesPerPixel;
    pitch = Math.max(-80, Math.min(80, gesture.pitch - dy * degreesPerPixel));
    const elapsed = Math.max(1, event.timeStamp - gesture.lastMove);
    const weight = 1 - Math.exp(-elapsed / 32);
    gesture.yawSpeed += weight * ((yaw - previousYaw) / elapsed - gesture.yawSpeed);
    gesture.pitchSpeed += weight * ((pitch - previousPitch) / elapsed - gesture.pitchSpeed);
    gesture.lastMove = event.timeStamp;
    orient();
  });

  function endGesture(event) {
    if (event.pointerId !== gesture?.id) return;
    if (dragged && event.type === 'pointerup' && !reduceMotion.matches) {
      const idle = Math.max(0, event.timeStamp - gesture.lastMove);
      const speed = Math.hypot(gesture.yawSpeed, gesture.pitchSpeed);
      // Cubic ease-out starts at the release speed, up to 14 degrees of travel.
      const duration = 480;
      const coast = speed ? Math.min(duration / 3, 14 / speed) * Math.exp(-idle / 36) : 0;
      if (speed * coast > 0.15) {
        rotateTo(yaw + gesture.yawSpeed * coast,
          Math.max(-80, Math.min(80, pitch + gesture.pitchSpeed * coast)), duration);
      }
    }
    clearTimeout(gesture.holdTimer);
    for (const extinguish of gesture.glints) extinguish();
    gesture = null;
    cube.classList.remove('dragging');
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    cube.addEventListener(name, endGesture);
  }
  window.addEventListener('blur', () => {
    if (gesture) endGesture({ pointerId: gesture.id, type: 'blur' });
  });
  cube.addEventListener('click', event => {
    const button = event.target.closest('[data-direction]');
    if (!button || (dragged && event.detail !== 0)) return;
    if (event.detail === 0) {
      const extinguish = lightFace(button);
      extinguish();
    }
    toggle(button);
  });
  stage.addEventListener('keydown', event => {
    if (gesture || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    stage.focus({ preventScroll: true });
    rotateTo(yaw + (event.key === 'ArrowLeft' ? 90 : -90), -30, 320);
  });

  stage.hidden = false;
  root.querySelector('.direction-logo').removeAttribute('hidden');
  root.classList.add('ready');
  const cubeSize = new ResizeObserver(() => {
    silhouetteEdge = cube.offsetWidth / (2 * parseFloat(getComputedStyle(stage).perspective));
    orient();
  });
  cubeSize.observe(cube);
  orient();
}
