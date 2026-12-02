const sides = ['left', 'right'];

export function squeezePower(ratio, elapsedMs) {
  const clamp = value => Math.min(1, Math.max(0, value));
  const depth = clamp((.30 - ratio) / .23);
  const hold = clamp(elapsedMs / 1050);
  return .20 + .90 * depth + .65 * hold;
}

export function createWaterRingHands(meters) {
  const pumps = Object.fromEntries(sides.map(side => [side, {since:null, force:0}]));
  let scene;

  function send(target, left, right) {
    target?.defaultView?.dispatchEvent(new target.defaultView.CustomEvent('warm-house-water-pump', {
      detail: {left, right},
    }));
  }

  function clear() {
    for (const side of sides) {
      Object.assign(pumps[side], {since:null, force:0});
      meters[side].value = 0;
    }
    send(scene,0,0);
  }

  function select(route) {
    const chapter = !route.paused && route.document?.querySelector('#childhood-game[data-chapter="toy"][open]');
    const next = chapter && !chapter.querySelector('.chapter-intro') &&
      chapter.querySelector('iframe.local-chapter')?.contentDocument || null;
    if (next !== scene) {
      clear();
      scene = next;
    }
    return Boolean(scene);
  }

  function input(side, state, ratio, blocked) {
    if (!scene) return;
    const pump = pumps[side];
    const now = performance.now();
    if (!state?.held || !Number.isFinite(ratio)) pump.since = null;
    else if (state.phase === 'down' && !blocked) pump.since = now;
    pump.force = pump.since === null ? 0 : squeezePower(ratio, now - pump.since);
    meters[side].value = pump.force;
    send(scene,pumps.left.force,pumps.right.force);
  }

  return {select, input, clear};
}
