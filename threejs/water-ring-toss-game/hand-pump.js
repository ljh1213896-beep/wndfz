const maxForce = 1.75;
let last = 0;
let left = 0;
let right = 0;

window.addEventListener('warm-house-water-pump', event => {
  const force = value => Number.isFinite(value) ? Math.min(maxForce, Math.max(0, value)) : 0;
  left = force(event.detail?.left);
  right = force(event.detail?.right);
  last = performance.now();
});

export function getHandPump(side) {
  if (document.hidden || performance.now() - last > 500) return 0;
  return side === 'cross' ? left : right;
}
