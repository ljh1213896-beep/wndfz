export function reachDistance(eye,point){
  // A player can reach down to a floor-level keepsake while standing.
  return Math.hypot(eye.x-point.x,(eye.y-point.y)*.67,eye.z-point.z);
}
