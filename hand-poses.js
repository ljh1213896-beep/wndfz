export function handPose(landmarks, scale, pinchRatio) {
  const distance = (a,b) => Math.hypot(landmarks[a].x-landmarks[b].x,landmarks[a].y-landmarks[b].y);
  const extension = [8,12,16,20].map(tip => (distance(tip,0)-distance(tip-2,0))/scale);
  if (pinchRatio > .53 && extension.every(value => value > .20)) return 'palm';
  if (pinchRatio > .42 && extension[0] > .20 && extension[1] > .20 &&
      extension[2] < .08 && extension[3] < .08 && distance(8,12) > scale * .34) return 'victory';
  if (extension[0] < -.08 && extension.slice(1).every(value => value < .04)) return 'fist';
  return 'point';
}

export function createHandPoseState() {
  let pose, since, lastPalm, palm, backUsed, blockedPinch;
  function reset() {
    pose = 'point';
    since = 0;
    lastPalm = -Infinity;
    palm = null;
    backUsed = blockedPinch = false;
  }
  reset();

  function sample(next, now) {
    const name = next?.pose ?? 'point';
    if (name !== pose) {
      pose = name;
      since = now;
      backUsed = false;
    }
    if (name === 'palm') {
      lastPalm = now;
      const {x,y} = next.palm;
      palm = palm ? {x:palm.x+(x-palm.x)*.45,y:palm.y+(y-palm.y)*.45} : {x,y};
    } else {
      palm = null;
    }
  }

  function input(state, now, pumping) {
    if (pumping) return {...state, openPalm:false};
    const stable = now-since >= 90;
    if (state.phase === 'down') blockedPinch = pose !== 'point' || now-lastPalm < 160;
    const phase = blockedPinch ? 'none' : state.phase;
    const held = state.held && !blockedPinch;
    if (!state.held) blockedPinch = false;
    const back = pose === 'victory' && !backUsed && now-since >= 540;
    if (back) backUsed = true;
    return {...state, phase, held, palm, openPalm:stable && pose==='palm' && !held,
      fist:stable && pose==='fist', victory:pose==='victory', back};
  }

  return {sample,input,reset};
}
