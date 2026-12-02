import * as T from 'three';
import {bentwood, finish, turned} from './joinery.js';
import {addMarbleTray, buildReferenceProp, referenceProps} from './reference-props.js?v=snow-route-2';

export const keepsakes = {
  computer: {label:'书桌上的电脑',action:'打开微型太阳系',description:'屏幕亮起来，桌边成了发射台。',radius:.22},
  toy: {label:'水中套圈掌机', action:'按下掌机', description:'左右两个气泵，把彩环送上铜针。'},
  chair: {label:'藤编摇椅', action:'推一下', description:'扶住椅背，轻轻推一下。'},
  boots: {label:'门边的雨靴', action:'拿起雨靴', description:'靴底还留着一点泥。'},
  board: {label:'磁性画板', action:'拿起画板', description:'画板压在桌边，旁边搁着塑料笔。'},
  window: {label:'旧窗帘', action:'拉开窗帘', description:'拉开帘子，看看窗外。', radius:.32},
  tv: {label:'老电视', action:'触碰旋钮', description:'轻轻拧一格，看看屏幕会出现什么。', radius:.22},
  nightlight: {action:'看看星空灯', description:'小开关上方是旧绿塑料罩，里面透出一点金色。', radius:.095},
  flowers: {action:'看看花盆', description:'窗下最亮的一块地方，留给了红花。', radius:.15},
  snake: {action:'拿起魔尺', description:'红、黄、蓝、绿的三角块扣成一条。', radius:.10},
  marble: {action:'看看玻璃珠', description:'玻璃珠搁在一个浅盖里。', radius:.035},
  car: {action:'看看发条车', description:'钥匙还插在红车侧后方。', radius:.080},
  paper: {action:'拿起折纸', description:'四个方向的字，是手写上去的。', radius:.062},
  comics: {action:'翻看漫画', description:'薄薄几册红封漫画叠在一起。', radius:.111},
};

function mesh(parent, geometry, material, x, y, z) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = object.receiveShadow = true;
  parent.add(object);
  return object;
}

function boots(group) {
  const rubber = finish(null, 0x436779, 1, 1, .43);
  const rim = finish(null, 0x769191);
  const sole = finish(null, 0x262627);
  for (const side of [-1, 1]) {
    const foot = new T.Group();
    foot.position.set(side * .087, 0, side * .038);
    foot.rotation.y = side * .12;
    group.add(foot);
    turned(foot, 0, 0, 0, [[.03,.032],[.063,.044],[.066,.10],[.062,.22],[.064,.257],
      [.055,.262],[.052,.247],[.051,.107],[.03,.085]], rubber);
    turned(foot, 0, 0, 0, [[.065,.247],[.070,.25],[.068,.266],[.052,.266],[.051,.25]], rim);
    mesh(foot, new T.SphereGeometry(1, 22, 12), rubber, 0, .061, .041).scale.set(.066,.051,.113);
    mesh(foot, new T.SphereGeometry(1, 22, 12), sole, 0, .026, .041).scale.set(.069,.019,.116);
  }
}

const build = {
  chair:bentwood, boots,
};
const height = {toy:.027,chair:.61, boots:.144, board:.025, nightlight:.074, flowers:.138,
  snake:.018, marble:.018, car:.029, paper:.020, comics:.029};

export function addKeepsakes(spec, model, group,toyModel) {
  const items = [];
  for (const [id, placement] of Object.entries(spec)) {
    const props = {label:referenceProps[id]?.label, ...keepsakes[id]};
    const {node} = placement;
    if (node !== undefined) {
      const object = model.nodes.get(node);
      if (object) items.push({...props, id, object, point:new T.Vector3(...placement.point)});
      continue;
    }
    const object = new T.Group();
    object.position.fromArray(placement.position);
    object.rotation.y = placement.yaw;
    let prop;
    if (id === 'chair') object.scale.setScalar(.73);
    if (id==='toy') {
      prop=toyModel.clone(true);
      const holder=new T.Group();
      holder.add(prop); holder.rotation.x=-Math.PI/2; holder.scale.setScalar(.062);
      holder.position.y=.016; object.add(holder);
      for (let i=0;i<4;i++) {
        const ring=new T.Mesh(new T.TorusGeometry(.09,.019,6,18),new T.MeshStandardMaterial({color:i%2?0xc98c50:0x5fa595}));
        ring.position.set((i-1.5)*.22,-.35,.04); holder.add(ring);
      }
    } else if (build[id]) build[id](object);
    else {
      prop=buildReferenceProp(id);
      if (id === 'marble') {
        addMarbleTray(object);
        prop.position.y=.003;
      }
      object.add(prop);
    }
    group.add(object);
    const point = object.position.clone().add(new T.Vector3(0, height[id], 0));
    items.push({...props, id, object, point, prop,
      move: phase => {
        const strength = Math.max(0, 1 - phase);
        if (id === 'chair') object.rotation.x = Math.sin(phase * 11) * .115 * strength;
        if (id === 'boots' || id === 'board') {
          object.position.y = placement.position[1] + Math.sin(phase * Math.PI) * (id === 'boots' ? .12 : .09);
        }
      },
    });
  }
  return items;
}
