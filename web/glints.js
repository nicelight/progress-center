export function lightGlints(parent, layer, position) {
  layer.classList.add('lit');
  [...layer.children].forEach((star, index) => {
    const place = () => position(star, index);
    place();
    star.style.animationDelay = -(0.55 + Math.random() * 1.4) + 's';
    // Move only at the dark point between two glimmers.
    star.addEventListener('animationiteration', place);
  });
  parent.append(layer);
  const timing = { duration: 1000, easing: 'ease-in-out', fill: 'forwards' };
  const enter = layer.animate([{ opacity: 0 }, { opacity: 1 }], timing);
  return async function extinguish() {
    // Even a quick tap gets a full second to light up before the fade starts.
    await enter.finished;
    const leave = layer.animate([{ opacity: 1 }, { opacity: 0 }], timing);
    await leave.finished;
    layer.remove();
  };
}
