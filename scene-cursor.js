// One small 2D overlay per page. Artwork is drawn around the actual pointer hotspot.
const art = {
  window: 'M-9-8H9V8H-9ZM0-8V8M-9 0H9',
  record: 'M10 0A10 10 0 1 1-10 0A10 10 0 1 1 10 0M7 0A7 7 0 1 1-7 0A7 7 0 1 1 7 0M3 0A3 3 0 1 1-3 0A3 3 0 1 1 3 0',
  house: 'M-10-1L0-10 10-1H7V8H-7V-1ZM-2 8V2H2V8',
  lamp: 'M-4-8H4L8 2H-8ZM0 2V8M-4 8H4',
  paper: 'M-9-7H8V8H-9ZM-9-7L2 3 8-7M2 3L8 8',
  snake: 'M-10 3L-4-5 1 2 8-6 11 0 1 7-4 0-7 6ZM-4-5V0M1 2V7M8-6L7 3',
  crane: 'M-12-5L-3-2 1 3 4-7 9-9 12-5 8-6 5 6-4 8Z',
  star: 'M0-10L2.8-3 10 0 2.8 3 0 10-2.8 3-10 0-2.8-3Z',
  pencil: 'M0 0L3-1 12-10 9-13 0-4ZM7-11L10-8',
  book: 'M0-5Q-4-9-10-7V6Q-4 4 0 8Q4 4 10 6V-7Q4-9 0-5V8',
  flower: 'M0-3C-9-13-13-2-4 1C-13 8-2 12 0 5C3 12 13 7 4 1C13-2 8-13 0-3Z',
  planet: 'M7 0A7 7 0 1 1-7 0A7 7 0 1 1 7 0M-6-3C-18 0-8 7 4 3C15-2 16-6 6-5',
  bubble: 'M9 0A9 9 0 1 1-9 0A9 9 0 1 1 9 0M-5-2Q-4-5-1-6',
  tea: 'M-8-3H5V3Q5 8-2 8T-8 3ZM5-2Q13-2 9 3L5 4M-4-6Q-6-8-3-10',
  wind: 'M0 0L-3-9 4-7ZM0 0L9-3 7 4ZM0 0L3 9-4 7ZM0 0L-9 3-7-4Z',
  screen: 'M-10-7H10V5H-10ZM0 5V9M-5 9H5M-6-1L-2-4 2 2 6-1',
  boat: 'M-10 3H10L6 8H-6ZM-1-10V2H-8ZM1-8L8 2H1Z',
  key: 'M-3 0A5 5 0 1 1-13 0A5 5 0 1 1-3 0M-3 0H10L10 4M5 0V3',
  moon: 'M4-9A10 10 0 1 0 9 6Q-3 8-2-2Q-2-6 4-9Z',
  film: 'M-10-7H10V7H-10ZM-6-7V7M6-7V7M-10-2H-6M-10 3H-6M6-2H10M6 3H10',
};

const theme = (icon, color, trail) => ({
  shape:new Path2D(art[icon]), color, trail,
});
const themes = {
  cover:theme('window','#f7c67c',['✧','·','✦']),
  opening:theme('house','#f5bc83',['✦','·']),
  selection:theme('paper','#f4d5a3',['·','◇','✧']),
  rural:theme('lamp','#ffd999',['·','✧']),
  urban:theme('window','#ffd3a0',['·','✦']),
  music:theme('record','#ffd07e',['♪','♫','♩']),
  fan:theme('wind','#e6eabb',['⌁','·','◇']),
  computer:theme('planet','#bfe9ff',['✧','⋆','·']),
  tv:theme('screen','#f5cdb3',['▪','·','▫']),
  board:theme('pencil','#ffc658',['⁕','·','•']),
  harbour:theme('pencil','#ffeab1',['〜','·','⁕']),
  crane:theme('crane','#fff0cf',['◇','·','✧']),
  flowers:theme('flower','#ff9a86',['❧','·','✿']),
  comics:theme('book','#f7cb97',['字','·','页']),
  dream:theme('moon','#f6dc9e',['✧','⋆']),
  paper:theme('paper','#f5dcab',['◇','·','⌁']),
  nightlight:theme('star','#f9e985',['✧','·','⋆']),
  toy:theme('bubble','#a9eff2',['○','◦','·']),
  marble:theme('bubble','#c2f2fc',['•','◦','✧']),
  tea:theme('tea','#fae2bc',['⌁','·','〜']),
  boots:theme('bubble','#c1d7ff',['◦','⋅','○']),
  bottle:theme('boat','#badfe5',['〜','·','✧']),
  car:theme('key','#f5be86',['·','⌁']),
  snake:theme('snake','#f2e0aa',['△','◇','·']),
  window:theme('window','#ffe4ae',['✧','·']),
  chair:theme('house','#f6ca94',['·','✦']),
  lamp:theme('lamp','#ffd585',['✦','·']),
  ending:theme('film','#f7c59a',['▫','·','✧']),
};

const mouse = matchMedia('(any-hover:hover) and (any-pointer:fine)');
const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
const role = document.querySelector('script[data-scene-cursor]')?.dataset.sceneCursor;
const room = new URLSearchParams(location.search).get('scene');

if (role && role !== 'hidden') mountCursor();

function mountCursor() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;
  const overlay = document.createElement('div');
  const style = document.createElement('style');
  style.textContent = `
    .scene-cursor-over { cursor:none!important; }
    .scene-cursor {
      position:fixed; inset:0; max-width:none; max-height:none; display:block;
      z-index:2147483647; pointer-events:none!important;
      background:none!important; border:0; margin:0; padding:0; box-shadow:none;
    }
  `;
  document.head.append(style);
  overlay.className = 'scene-cursor';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.attachShadow({mode:'open'}).append(canvas);
  canvas.style.display = 'block';
  document.body.append(overlay);

  const particles = [];
  const nativeCursors = new Set(['none','text','vertical-text','wait','progress','not-allowed']);
  let hover, source, expanded = false, activeTheme, gestureTheme;
  let x, y, lastX, lastY, width, height, frame = 0, previous = 0;
  const hoverChanges = new MutationObserver(() => {
    if (source === 'mouse' && hover && (!hover.isConnected || hover.closest('[data-cursor-hidden]') ||
        document.elementFromPoint(x,y) !== hover)) hide();
  });

  function resize() {
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    width = innerWidth;
    height = innerHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    context.setTransform(scale, 0, 0, scale, 0, 0);
    schedule();
  }

  function currentTheme(target) {
    if (source === 'gesture' && themes[gestureTheme]) return themes[gestureTheme];
    const chapter = target.closest('dialog[data-chapter][open]')?.dataset.chapter;
    const action = target.closest('[data-action]')?.dataset.action;
    if (themes[chapter || action]) return themes[chapter || action];
    if (target.closest('#music-player')) return themes.music;
    if (target.id === 'preview-canvas' && source === 'mouse') {
      const item = target.dataset.cursorObject;
      if (themes[item]) return themes[item];
    }
    if (role === 'home') {
      if (target.closest('#entry-preload, #experience-settings, #experience-ended')) return themes.cover;
      return themes.opening;
    }
    if (role === 'rooms') {
      if (target.closest('#film-ending')) return themes.ending;
      return room === 'rural' ? themes.rural : room === 'town' ? themes.urban : themes.selection;
    }
    return themes[role];
  }

  function hide() {
    hoverChanges.disconnect();
    hover?.classList.remove('scene-cursor-over');
    hover = source = gestureTheme = null;
    particles.length = 0;
    lastX = lastY = undefined;
    if (frame) cancelAnimationFrame(frame);
    frame = previous = 0;
    context.clearRect(0, 0, width, height);
  }

  function enter(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (event.pointerType !== 'mouse' || document.pointerLockElement || !target ||
        target.closest('iframe, [data-cursor-hidden], select, textarea, input:not([type="range"]), [contenteditable]')) {
      hide();
      return;
    }
    if (source === 'gesture') hide();
    source = 'mouse';
    const changed = hover !== target;
    if (changed) {
      hoverChanges.disconnect();
      hover?.classList.remove('scene-cursor-over');
      const cursor = getComputedStyle(target).cursor;
      if (nativeCursors.has(cursor) || cursor.endsWith('-resize')) {
        hide();
        return;
      }
      hover = target;
      hover.classList.add('scene-cursor-over');
      expanded = cursor === 'pointer' || Boolean(target.closest('button:not(:disabled), a[href], summary'));
    }
    position(target, event.clientX, event.clientY);
    if (changed) {
      for (let element = hover; element; element = element.parentElement) {
        hoverChanges.observe(element, {
          childList:true, attributes:true,
          attributeFilter:['class','style','hidden','open','inert','data-cursor-hidden'],
        });
      }
    }
  }

  function position(target, clientX, clientY) {
    const layer = target.closest('dialog[open]') || document.fullscreenElement || document.body;
    if (overlay.parentNode !== layer) {
      particles.length = 0;
      layer.append(overlay);
    }
    const nextTheme = currentTheme(target) || themes.opening;
    if (activeTheme !== nextTheme) {
      activeTheme = nextTheme;
      lastX = lastY = undefined;
    }
    x = clientX;
    y = clientY;
    spawn();
    schedule();
  }

  function spawn() {
    const distance = lastX === undefined ? 0 : Math.hypot(x - lastX, y - lastY);
    if (!reducedMotion.matches && distance >= 9) {
      const count = Math.min(4, Math.floor(distance / 9));
      for (let i = 1; i <= count; i++) {
        const step = i / count;
        const glyphs = activeTheme.trail;
        particles.push({
          x:x - (x - lastX) * (1 - step) + Math.random() * 4 - 2,
          y:y - (y - lastY) * (1 - step) + Math.random() * 4 - 2,
          life:1, size:7 + Math.random() * 6,
          drift:Math.random() * 13 - 6.5,
          lift:13 + Math.random() * 13,
          rotation:Math.random() * .6 - .3,
          color:activeTheme.color, glyph:glyphs[Math.floor(Math.random() * glyphs.length)],
        });
      }
      if (particles.length > 46) particles.splice(0, particles.length - 46);
    }
    if (lastX === undefined || distance >= 9) {
      lastX = x;
      lastY = y;
    }
  }

  function schedule() {
    if (!frame && (hover || particles.length)) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    const dt = previous ? Math.min(.04, (now - previous) / 1000) : 0;
    previous = now;
    context.clearRect(0, 0, width, height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (let i = particles.length - 1; i >= 0; i--) {
      const particle = particles[i];
      particle.life -= dt * 1.8;
      if (particle.life <= 0) { particles.splice(i, 1); continue; }
      context.save();
      context.translate(particle.x + (1 - particle.life) * particle.drift, particle.y - (1 - particle.life) * particle.lift);
      context.rotate(particle.rotation);
      context.globalAlpha = particle.life ** 2 * .86;
      context.fillStyle = particle.color;
      context.shadowColor = '#301b17';
      context.shadowBlur = 3;
      context.font = particle.size + 'px "Segoe UI Symbol", serif';
      context.fillText(particle.glyph, 0, 0);
      context.restore();
    }
    if (hover) {
      activeTheme = currentTheme(hover) || activeTheme;
      context.save();
      context.translate(x, y);
      if (expanded) context.scale(1.12, 1.12);
      context.lineJoin = 'round';
      context.lineCap = 'round';
      context.strokeStyle = '#281b17e6';
      context.lineWidth = 3.6;
      context.stroke(activeTheme.shape);
      context.strokeStyle = activeTheme.color;
      context.lineWidth = 1.45;
      context.stroke(activeTheme.shape);
      context.fillStyle = activeTheme.color;
      context.fillRect(-.75, -.75, 1.5, 1.5);
      context.restore();
    }
    if (particles.length) schedule();
    else previous = 0;
  }

  resize();
  addEventListener('resize', resize, {passive:true});
  addEventListener('pointermove', event => {
    if (mouse.matches && event.pointerType === 'mouse') enter(event);
  }, {passive:true});
  addEventListener('warm-house-gesture-cursor', event => {
    const point = event.detail;
    if (!point?.target?.isConnected || point.target.ownerDocument !== document) {
      if (source === 'gesture') hide();
      return;
    }
    if (source === 'mouse') hide();
    source = 'gesture';
    hover = point.target;
    expanded = Boolean(point.active);
    gestureTheme = point.theme;
    position(hover, point.x, point.y);
  });
  addEventListener('pointerout', event => {
    if (source === 'mouse' && (!event.relatedTarget || event.relatedTarget.tagName === 'IFRAME')) hide();
  }, {passive:true});
  addEventListener('blur', hide);
  addEventListener('pagehide', hide);
  addEventListener('warm-house-pause', hide);
  document.addEventListener('beforetoggle', hide, true);
  document.addEventListener('focusin', event => {
    if (event.target.tagName === 'IFRAME') hide();
  });
  document.addEventListener('pointerlockchange', hide);
  document.addEventListener('fullscreenchange', hide);
  document.addEventListener('visibilitychange', hide);
}
