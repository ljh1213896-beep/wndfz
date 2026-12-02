const controlSelector = [
  'button:not(:disabled)', 'a[href]', 'summary', '[data-do]',
  'input:is([type="checkbox"], [type="radio"]):not(:disabled)',
  ':is([role="button"], [role="tab"], [role="switch"]):not([aria-disabled="true"])',
].join(', ');
const lessons = {
  music: '捏合乐石演奏，也可以捏合森林里的目标。',
  tea: '张开手掌，在杯口上方来回拨动热气。',
  crane: '张开手掌并移动来转向，捏合保持可以加速。',
  board: '在画板上捏住移动来画线，松开停笔。',
  harbour: '张掌移动视角。在画面四周捏住行走，松开停步。',
  paper: '指向亮起的路标，捏合走向下一段。',
  comics: '捏住纸角拖开封面，也可以张掌横划翻页。',
  toy: '左右手分别控制左右泵。捏得越紧、越久，水流越强。',
  boots: '指向泛起涟漪的水洼，捏合踩下。',
  dream: '张掌移动转头，捏合保持向前走，松开停步。',
  nightlight: '张掌到画面边缘转头，捏合捉萤火虫，捏住下方前进。',
  flowers: '张掌移动视线，收掌停止，捏合按钮回到窗台。',
  fan: '张掌环顾，短捏草地去那里，走近后捏合纸风车按钮。',
  marble: '捏住后向想滚动的方向移动，松开让木盘回平。',
  computer: '摇杆移动，张掌环顾。对准正中短捏可与飞船互动。',
};

const pointerId = 73;
function pointer(element, type, point, held, previous = point) {
  element.dispatchEvent(new element.ownerDocument.defaultView.PointerEvent(type, {
    bubbles: true, cancelable: true, isPrimary: true, pointerId, pointerType: 'gesture',
    button: type === 'pointermove' ? -1 : 0, buttons: held ? 1 : 0,
    clientX: point.x, clientY: point.y,
    movementX: Math.round(point.x - previous.x), movementY: Math.round(point.y - previous.y),
  }));
}

function key(doc, code, down) {
  const name = {KeyW:'w', KeyA:'a', KeyS:'s', KeyD:'d', KeyQ:'q', KeyE:'e',
    ShiftLeft:'Shift', ArrowLeft:'ArrowLeft', ArrowRight:'ArrowRight'}[code];
  const view = doc.defaultView;
  if (view && doc.body) doc.body.dispatchEvent(new view.KeyboardEvent(down ? 'keydown' : 'keyup', {
    code, key: name, bubbles: true, cancelable: true,
  }));
}

function surfaceAt(doc, point) {
  let element = doc.elementFromPoint(point.x, point.y);
  while (element?.tagName === 'IFRAME' && element.contentDocument?.defaultView) {
    const rect = element.getBoundingClientRect();
    point = {x: point.x - rect.left - element.clientLeft, y: point.y - rect.top - element.clientTop};
    doc = element.contentDocument;
    element = doc.elementFromPoint(point.x, point.y);
  }
  return {doc, point, element};
}

function direction({x, y}) {
  const dx = x - .5, dy = y - .5;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < .14) return null;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'KeyA' : 'KeyD') : (dy < 0 ? 'KeyW' : 'KeyS');
}

export function createGestureScenes(rootDocument) {
  let context, drag, heldKey, walkPinch, hovering, previous, swipe, roomAim, canvasTap;

  function setKey(doc, code) {
    if (heldKey?.doc === doc && heldKey.code === code) return;
    if (heldKey) key(heldKey.doc, heldKey.code, false);
    heldKey = code ? {doc, code} : null;
    if (heldKey) key(doc, code, true);
  }

  function finishDrag(type, point = drag?.point) {
    if (!drag) return;
    if (drag.element.isConnected) {
      pointer(drag.element, type, point, false, drag.point);
      pointer(drag.element, 'lostpointercapture', point, false);
    }
    drag = null;
  }

  function cancel() {
    finishDrag('pointercancel');
    setKey(null, null);
    walkPinch = false;
    swipe = null;
    roomAim?.(null);
    roomAim = null;
    canvasTap = null;
    if (hovering?.isConnected && previous) pointer(hovering, 'pointerleave', previous, false);
    hovering = previous = null;
  }

  function input(state, {document: doc = rootDocument, paused = false} = {}) {
    const chapter = doc.querySelector('#childhood-game[open]');
    const modal = rootDocument.querySelector('#experience-settings[open]') ||
      [...doc.querySelectorAll('dialog[open]')].find(dialog => dialog.matches(':modal'));
    const view = doc.defaultView;
    const position = {x: state.x * (view.innerWidth - 1), y: state.y * (view.innerHeight - 1)};
    const hit = surfaceAt(doc, position);
    const cursor = {...hit.point, target:hit.element || hit.doc.body};
    const intro = chapter?.querySelector('.chapter-intro');
    const frame = chapter?.querySelector('iframe.local-chapter');
    const name = frame?.contentDocument?.location.pathname.includes('/coloured-pencil/') ? 'harbour' : chapter?.dataset.chapter;
    const next = frame?.contentDocument || chapter || doc;
    if (context !== next) {
      cancel();
      context = next;
      // A held pinch from the previous scene must be released before acting here.
      state = {...state, phase:'none', held:false, openPalm:false, back:false};
    }
    if (paused) cancel();
    if (state.fist) {
      cancel();
      return {cursor, hint:'握拳暂锁手势，松拳恢复。'};
    }
    const back = chapter?.querySelector('header button');
    if (state.victory && !paused && !intro && back && !back.disabled && back.getClientRects().length) {
      cancel();
      if (state.back) back.click();
      return {cursor, hint:'保持 V 手势半秒，返回上一层。'};
    }

    const target = hit.element?.closest(controlSelector);
    const allowedButton = target && !target.closest('.hand-camera-panel, .hand-mode-button, [inert]') &&
      !target.matches(':disabled, [aria-disabled="true"]') &&
      (!target.href || new URL(target.href).origin === doc.location.origin) &&
      (!paused || target.closest('#experience-settings, dialog[open]'));
    const down = state.phase === 'down';
    if (allowedButton && !drag && !heldKey && !canvasTap && (!state.openPalm || paused)) {
      roomAim?.(null);
      if (down) target.click();
      return {cursor, target:true, triggered:down,
        hint:'捏合选择「'+(target.getAttribute('aria-label') || target.getAttribute('title') ||
          target.textContent.trim().replace(/\s+/g,' ').slice(0,32) || '当前选项')+'」。'};
    }
    if (paused || intro || (modal && modal !== chapter)) {
      cancel();
      return {cursor, hint:intro ? '字幕结束后开始互动。' : '指向菜单按钮，捏合选择。'};
    }

    if (!chapter) {
      roomAim = view.warmHouseHandAim;
      const room = roomAim?.(state, hit.element?.id === 'preview-canvas');
      if (room) return {...room, cursor};
      if (hit.element?.matches('#world')) {
        pointer(hit.element, 'pointermove', hit.point, false);
        if (down) hit.element.dispatchEvent(new view.MouseEvent('click', {
          bubbles:true, clientX:hit.point.x, clientY:hit.point.y,
        }));
        return {cursor, hint:'指向办公桌上的小熊，捏合进入回忆。'};
      }
      return {cursor, hint:'指向画面上的选项，捏合确认。'};
    }

    const playDoc = frame?.contentDocument || doc;
    const canvas = playDoc.querySelector(frame ? 'canvas' : '#childhood-game > canvas');
    const point = hit.doc === playDoc ? hit.point : drag?.point || canvasTap;
    const hint = lessons[name] || '指向物件后捏合。';
    if (!canvas || !point) return {cursor, hint};
    const palm = state.palm
      ? {x:point.x+(state.palm.x-state.x)*view.innerWidth,y:point.y+(state.palm.y-state.y)*view.innerHeight}
      : point;
    const onCanvas = hit.doc === playDoc && hit.element === canvas;

    function palmLook(move) {
      if (state.openPalm && (onCanvas || hovering === canvas)) {
        const last = hovering === canvas ? previous : palm;
        move(palm,last);
        hovering = canvas;
        previous = palm;
      } else if (hovering === canvas) {
        pointer(canvas,'pointerleave',previous,false);
        hovering = previous = null;
      }
    }

    function tapCanvas(activate, enabled = true) {
      if (down && onCanvas && enabled) canvasTap = {...point,time:performance.now()};
      if (canvasTap && Math.hypot(point.x-canvasTap.x,point.y-canvasTap.y) > 12) canvasTap = null;
      if (canvasTap && !state.held) {
        if (state.phase === 'up' && onCanvas && performance.now()-canvasTap.time <= 420) activate();
        canvasTap = null;
      }
    }

    if (name === 'toy') return {cursor, hint};
    if (name === 'computer' || name === 'harbour') {
      const lab = playDoc.defaultView.lab;
      const menu = name === 'computer' && ['title','paused'].includes(lab?.menu?.state);
      if (menu) {
        canvasTap = null;
        if (hit.element?.tagName === 'CANVAS') {
          const position = {bubbles:true, button:0, clientX:point.x, clientY:point.y};
          hit.element.dispatchEvent(new playDoc.defaultView.MouseEvent('mousemove', position));
          if (down) hit.element.dispatchEvent(new playDoc.defaultView.MouseEvent('mousedown', position));
        }
      } else {
        palmLook((next,last) => {
          if (!lab?.input?.mouse) return;
          lab.input.mouse.x += next.x - last.x;
          lab.input.mouse.y += next.y - last.y;
        });
        if (name === 'computer') {
          tapCanvas(() => {
            key(playDoc,'KeyE',true);
            key(playDoc,'KeyE',false);
          },Boolean(lab?.input?.mouse) && !direction(state));
        } else {
          walkPinch = state.held && (walkPinch || down);
          setKey(playDoc, walkPinch ? direction(state) : null);
        }
      }
    } else if (name === 'crane' || name === 'dream') {
      palmLook((next,last) => pointer(canvas,'pointermove',next,false,last));
      setKey(playDoc, state.held && (heldKey || down) ? (name === 'crane' ? 'ShiftLeft' : 'KeyW') : null);
    } else if (name === 'nightlight') {
      const world = playDoc.defaultView.__ffj;
      if (world?.phase === 'play' && state.openPalm && !state.held) {
        const x = state.palm?.x ?? state.x;
        const edge = x < .16 ? x - .16 : x > .84 ? x - .84 : 0;
        world.player.yaw -= edge * .22;
      }
      if (down && state.y < .83) {
        for (const type of ['pointerdown','pointerup']) pointer(canvas,type,point,type==='pointerdown');
      }
      setKey(playDoc, state.held && (heldKey || (down && state.y >= .83)) ? 'KeyW' : null);
    } else if (name === 'fan' || name === 'flowers') {
      if (state.openPalm && (onCanvas || drag)) {
        if (!drag) {
          drag = {element:canvas,point:palm};
          pointer(canvas,'pointerdown',palm,true);
        }
        pointer(canvas,'pointermove',palm,true,drag.point);
        drag.point = palm;
      } else {
        finishDrag('pointercancel');
        if (name === 'fan') tapCanvas(() => {
          pointer(canvas,'pointerdown',point,true);
          pointer(canvas,'pointerup',point,false);
        });
      }
    } else {
      if (name === 'comics' && state.openPalm && !state.held && !drag) {
        swipe ??= {x:state.x,y:state.y,time:performance.now(),done:false};
        if (!swipe.done && performance.now() - swipe.time > 1050) swipe = null;
        if (swipe && !swipe.done && Math.abs(state.y - swipe.y) < .18 && Math.abs(state.x - swipe.x) > .25) {
          const turn = state.x < swipe.x ? 'ArrowRight' : 'ArrowLeft';
          key(playDoc, turn, true);
          key(playDoc, turn, false);
          swipe.done = true;
        }
      } else {
        swipe = null;
      }
      const palm = name === 'tea' && state.openPalm && !state.held;
      if ((palm || down) && !drag && hit.element === canvas) {
        drag = {element:canvas, point, palm};
        pointer(canvas,'pointerdown',point,true);
      }
      if (drag && (drag.palm ? palm : state.held)) {
        pointer(canvas,'pointermove',point,true,drag.point);
        drag.point = point;
      } else if (drag) {
        finishDrag('pointerup',point);
      } else if (hit.element === canvas) pointer(canvas,'pointermove',point,false);
    }
    return {cursor, hint};
  }

  return {input, cancel};
}
