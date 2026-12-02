import {createPropRenderer, propViews} from './prop-views.js';

const memories = {
  crane: {
    title: '纸做的远方',
    line: '下课铃响了，他把纸鹤推给我。窗还关着，我们已经在猜它会飞到哪里。',
    action: '松开手，让纸鹤飞走',
  },
  tea: {
    title: '杯沿的温度',
    line: '我把杯子捧近些，镜片立刻起了雾。有人把面包也往我这边推了推。',
    action: '吹一吹杯口',
    range: ['轻轻吹', '把热气吹远'],
  },
  fan: {
    title: '夏天有自己的声音',
    line: '扇叶转到这边，我的作业纸翻了一页。没事可做的下午，原来也能那么长。',
    action: '拧动风扇旋钮',
    range: ['慢风', '快风'],
  },
  lamp: {
    title: '为你留的一盏灯',
    line: '晚自习回来，巷子里只有那一格还亮着。我抬头看一眼，就知道该往哪扇门走。',
    action: '在夜里点亮窗格',
  },
  chair: {
    title: '有人坐过这里',
    line: '我迷迷糊糊醒了一次。椅子还轻轻晃着，毯子已经盖到了我的肩头。',
    action: '推一下摇椅',
  },
  window: {
    title: '窗外还有一座山',
    line: '放学回来，我把帘子拨到一边。最后一点天光顺着山脊走，晚饭的香气从背后过来。',
    action: '拉开窗帘',
    range: ['合上', '拉开'],
  },
  boots: {
    title: '雨停以后',
    line: '雨停了，我专挑有水的地方踩。每一个脚印里，都有一小块天。',
    action: '踩过水洼',
  },
  board: {
    title: '画错了还可以再来',
    line: '同桌把画板递过来，让我也画一间房。后来我们加了两扇窗，想让里面一直亮着。',
    action: '画一扇窗',
  },
  tv: {
    title: '饭后的三个频道',
    line: '换了两个台，还是那一个天气预报。饭桌边没人赶着离开。',
    action: '转一下频道',
  },
  nightlight: {model:true,title:'床头的小月亮',action:'按下开关',
    line:'熄了大灯，天花板上还有一轮小月亮。'},
  flowers: {model:true,title:'窗边的红花',action:'看盆沿和花纹',look:'front',
    line:'花盆总朝窗边转一点，几天后，花梗又伸向有光的一边。'},
  snake: {model:true,title:'一根能折弯的尺',action:'看看三角块的接缝',look:'side',
    line:'下课时折成一条蛇，上课前再拧回来，好塞进铅笔盒。'},
  marble: {model:true,title:'玻璃里的一线蓝',action:'转一下玻璃珠',
    line:'抬到窗边，蓝玻璃里的白纹也跟着光转了一圈。'},
  car: {model:true,title:'红车的发条',action:'转动钥匙',look:'angle',
    line:'钥匙拧几下，小车就能跑过桌上的木纹。'},
  paper: {model:true,title:'东南西北',action:'转向下一个方向',look:'top',
    line:'选了一个方向，还要猜里面写着什么。'},
  comics: {model:true,title:'借回来的一叠漫画',action:'换一本封面',look:'top',
    line:'红封靠在一起，书口都翻软了。明天记得把最上面那本还给同桌。'},
};

const channels = ['雨后的阳台', '傍晚的屋里', '摇椅旁的晚灯'];

export function createObjectMemory({onClose, onComplete}) {
  const dialog = document.querySelector('#object-memory');
  const art = dialog.querySelector('.object-memory-art');
  const effect = art.querySelector('.object-memory-effect');
  const drawing = document.querySelector('#memory-drawing');
  const board = document.querySelector('#memory-board-shell');
  const propCanvas = document.querySelector('#memory-prop');
  const puddle = document.querySelector('#memory-puddle');
  const controls = document.querySelector('#object-memory-controls');
  const keep = document.querySelector('#keep-object-memory');
  const leave = document.querySelector('#leave-object-memory');
  const line = dialog.querySelector('.object-memory-line');
  const ink = drawing.getContext('2d');
  ink.lineCap = ink.lineJoin = 'round';
  ink.lineWidth = 7;
  ink.strokeStyle = '#38453a';
  let id, step, pointer, last, viewed, channel, channelName, animation;
  let propViewer, angle='angle';

  function renderProp() {
    if (!dialog.open || propCanvas.hidden || !propViewer) return;
    const width=propCanvas.clientWidth, height=propCanvas.clientHeight;
    const ratio=Math.min(devicePixelRatio,1.25);
    propViewer.render(angle,Math.round(width*ratio),Math.round(height*ratio));
  }
  new ResizeObserver(renderProp).observe(propCanvas);

  function reveal() {
    if (viewed) return;
    viewed = true;
    line.textContent = memories[id].line;
    keep.hidden = false;
    onComplete(id);
  }

  function restartEffect() {
    animation?.cancel();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const frames = {
      crane: [
        {transform:'translate(-31%, 23%) rotate(5deg)', opacity:0},
        {transform:'translate(-17%, 5%) rotate(-10deg)', opacity:1, offset:.2},
        {transform:'translate(17%, -20%) rotate(2deg)', opacity:1, offset:.62},
        {transform:'translate(36%, -34%) rotate(-8deg)', opacity:0},
      ],
      chair: [0, 2, -2, 1.5, -1, .5, 0].map(degrees => ({transform:`rotate(${degrees}deg) scale(1.07)`})),
      boots: [
        {transform:`translate(${step % 2 ? '-38%' : '15%'}, 0) scale(.15)`, opacity:1},
        {transform:`translate(${step % 2 ? '-38%' : '15%'}, 0) scale(1.25)`, opacity:0},
      ],
    };
    animation = effect.animate(frames[id], {duration:id === 'boots' ? 1250 : 2500, easing:'ease-out'});
  }

  function setAmount(value) {
    art.style.setProperty('--amount', value / 100);
    if (id === 'fan') art.style.setProperty('--spin-duration', `${2.9 - value * .02}s`);
    if (value >= (id === 'window' ? 50 : 10)) reveal();
  }

  function draw(from, to) {
    ink.beginPath();
    ink.moveTo(...from);
    ink.lineTo(...to);
    ink.stroke();
  }

  function drawWindow() {
    ink.strokeRect(177, 126, 286, 236);
    draw([320, 126], [320, 362]);
    draw([177, 244], [463, 244]);
  }

  function act() {
    step++;
    art.dataset.acted = 'true';
    if (['crane', 'chair', 'boots'].includes(id)) restartEffect();
    if (id === 'board') drawWindow();
    if (memories[id].model) {
      if (memories[id].look) angle=memories[id].look;
      propViewer?.action();
      renderProp();
    }
    if (id === 'tv') {
      const index = (step - 1) % channels.length;
      channel.src = ['./plates/memory-rain.webp','./scene-assets/rural.jpg','./scene-assets/town.jpg'][index];
      channelName.textContent = channels[index];
    }
    reveal();
  }

  function point(event) {
    const rect = drawing.getBoundingClientRect();
    return [
      (event.clientX - rect.left) * drawing.width / rect.width,
      (event.clientY - rect.top) * drawing.height / rect.height,
    ];
  }

  drawing.addEventListener('pointerdown', event => {
    if (pointer !== undefined || event.button !== 0) return;
    pointer = event.pointerId;
    drawing.setPointerCapture(pointer);
    last = point(event);
    draw(last, [last[0] + .01, last[1]]);
    reveal();
  });
  drawing.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return;
    const next = point(event);
    draw(last, next);
    last = next;
  });
  drawing.addEventListener('lostpointercapture', () => { pointer = undefined; });

  function addButton(label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preview-button';
    button.textContent = label;
    button.addEventListener('click', action);
    controls.append(button);
  }

  function prepare(scene) {
    art.dataset.acted = 'false';
    art.style.removeProperty('--amount');
    art.style.removeProperty('--spin-duration');
    effect.replaceChildren();
    controls.replaceChildren();
    board.hidden = id !== 'board';
    propCanvas.hidden = !scene.model;
    puddle.hidden = id !== 'boots';
    if (id === 'board') {
      ink.clearRect(0, 0, drawing.width, drawing.height);
      addButton('擦掉笔迹', () => ink.clearRect(0, 0, drawing.width, drawing.height));
    }
    if (id === 'tv') {
      channel = document.createElement('img');
      channel.alt = '';
      channelName = document.createElement('span');
      channelName.setAttribute('role', 'status');
      channelName.className = 'memory-channel-name';
      controls.append(channelName);
      effect.append(channel);
    }
    if (id === 'tea') {
      for (let i = 0; i < 6; i++) {
        const wisp = document.createElement('i');
        wisp.style.setProperty('--wisp', i);
        effect.append(wisp);
      }
    }
    if (scene.model) {
      for(const [view,{label}] of Object.entries(propViews)) {
        addButton(label,()=>{angle=view;renderProp();});
      }
    }
    if (scene.range) {
      const label = document.createElement('label');
      const range = document.createElement('input');
      range.type = 'range';
      range.value = 0;
      range.setAttribute('aria-label', scene.action);
      label.append(scene.range[0], range, scene.range[1]);
      controls.prepend(label);
      range.addEventListener('input', () => {
        art.dataset.acted = 'true';
        setAmount(Number(range.value));
      });
      addButton(scene.action, () => {
        art.dataset.acted = 'true';
        range.value = id === 'window' ? 100 : 55;
        setAmount(Number(range.value));
      });
    } else {
      addButton(scene.action, act);
    }
  }

  puddle.addEventListener('click', act);
  leave.addEventListener('click', () => dialog.close());
  keep.addEventListener('click', () => dialog.close('keep'));
  dialog.addEventListener('close', () => {
    animation?.cancel();
    animation = undefined;
    pointer = undefined;
    propViewer?.clear();
    onClose(id, viewed && dialog.returnValue === 'keep');
    dialog.returnValue = '';
  });

  return {
    get open() { return dialog.open; },
    finish() { if (dialog.open && viewed) dialog.close('keep'); },
    show(object, label) {
      if (dialog.open || !memories[object]) return;
      id = object;
      viewed = false;
      step = 0;
      const scene = memories[id];
      dialog.dataset.object = id;
      dialog.querySelector('.object-memory-name').textContent = label;
      dialog.querySelector('h2').textContent = scene.title;
      line.textContent = '';
      keep.hidden = true;
      prepare(scene);
      dialog.showModal();
      if (scene.model) {
        angle='angle';
        try {
          propViewer ??= createPropRenderer(propCanvas);
          const {ready}=propViewer.show(id);
          renderProp();
          ready.then(renderProp,()=>{line.textContent='漫画封面暂时无法显示。';});
        } catch {
          line.textContent='物件模型暂时无法显示。';
        }
      }
    },
  };
}
