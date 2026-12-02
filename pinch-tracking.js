const closeRatio = .29;
const releaseRatio = .46;
const confirmationFrames = 2;

export function createPinchTracker() {
  let point, held, armed, samples;

  function reset() {
    point = null;
    held = armed = false;
    samples = 0;
  }
  reset();

  function update(measurement) {
    if (!measurement) {
      const lost = Boolean(point);
      reset();
      return lost ? {tracked:false, held:false, phase:'cancel'} : null;
    }
    const {x,y,ratio} = measurement;
    point ??= {x,y};
    point.x += (x-point.x)*.5;
    point.y += (y-point.y)*.5;
    let phase = 'none';
    if (ratio >= releaseRatio) {
      if (held) phase = 'up';
      held = false;
      armed = true;
      samples = 0;
    } else if (armed && ratio <= closeRatio) {
      samples++;
      if (samples >= confirmationFrames) {
        phase = 'down';
        held = true;
        armed = false;
        samples = 0;
      }
    } else {
      samples = 0;
    }
    return {x:point.x, y:point.y, tracked:true, held, phase};
  }

  return {update, reset};
}
