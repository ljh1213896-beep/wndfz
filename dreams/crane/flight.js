import {createFlightCrane} from './paper-crane.js?v=2';

export function createFlight(T, world, island, camera, keys, status, landed) {
  const center=new T.Vector3(island.p[0]+island.cot[0]-.9,0,island.p[2]+island.cot[1]+7.2);
  center.y=island.h(center.x,center.z);
  const radius=6.2, position=center.clone().add(new T.Vector3(0,28,109));
  const velocity=new T.Vector3(0,0,-13);
  const pose={p:position,v:velocity,yaw:0,pit:0,rol:0,sp:13};
  const circleMaterial=new T.MeshBasicMaterial({color:'#ffd981',toneMapped:false,side:T.DoubleSide,transparent:true,opacity:.83,depthWrite:false});
  const space=new T.Mesh(new T.RingGeometry(radius*.86,radius,72).rotateX(-Math.PI/2),circleMaterial);
  const pos=space.geometry.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setY(i,island.h(center.x+pos.getX(i),center.z+pos.getZ(i))-center.y+.48);
  space.position.copy(center);
  world.add(space);
  const marker=new T.Mesh(new T.CircleGeometry(radius*.84,64).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:'#ffc777',toneMapped:false,transparent:true,opacity:.19,depthWrite:false,side:T.DoubleSide}));
  const markPos=marker.geometry.attributes.position;
  for(let i=0;i<markPos.count;i++)markPos.setY(i,island.h(center.x+markPos.getX(i),center.z+markPos.getZ(i))-center.y+.46);
  marker.position.copy(center);world.add(marker);

  const paperStage=new T.Scene();
  const mount=new T.Group();
  const {crane,wings}=createFlightCrane(T);
  crane.rotation.set(.34,Math.PI-.24,0,'YXZ');
  mount.add(crane);
  paperStage.add(mount,new T.HemisphereLight('#fff4eb','#a2846f',1.5));
  const key=new T.DirectionalLight('#ffdfbb',1.65);
  key.position.set(-1,4,1);paperStage.add(key);

  const start=new T.Vector3(), targetVelocity=new T.Vector3();
  const landingPoint=center.clone().add(new T.Vector3(0,1.12,0));
  const damp=T.MathUtils.damp, clamp=T.MathUtils.clamp;
  let approach=0, descent=0, landedAt=0, finished=false, distance=109;
  let targetYaw=0, targetPitch=0;
  const pointerSensitivity=.0021;
  const angleDelta=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
  function look(dx,dy){
    if(descent)return;
    targetYaw-=dx*pointerSensitivity;
    targetPitch=clamp(targetPitch-dy*pointerSensitivity,-1.1,1.1);
  }
  const active=(...codes)=>codes.some(code=>keys[code]);
  const update=(dt,time)=>{
    distance=Math.hypot(position.x-center.x,position.z-center.z);
    const localX=position.x-island.p[0], localZ=position.z-island.p[2];
    const overIsland=island.rho(localX,localZ)<.95;
    approach=1-T.MathUtils.smoothstep(distance,7,58);
    const turning=Number(active('a','arrowleft'))-Number(active('d','arrowright'));
    const incline=Number(active('w','arrowup'))-Number(active('s','arrowdown'));
    if(!descent&&distance<=radius){
      descent=.001;start.copy(position);
    }
    if(descent){
      descent+=dt;
      const ease=T.MathUtils.smoothstep(descent,0,2.05);
      position.lerpVectors(start,landingPoint,ease);
      pose.yaw+=angleDelta(pose.yaw,0)*(1-Math.exp(-dt*3.5));
      pose.pit=damp(pose.pit,.08,2.6,dt);
      pose.rol=damp(pose.rol,0,5,dt);
      pose.sp=damp(pose.sp,0,4,dt);
      if(descent>2.18&&!landedAt)landedAt=time;
      if(landedAt&&time-landedAt>1.05&&!finished){finished=true;landed();}
    }else{
      const boost=active('shift')?(overIsland?3.5:14)*(1-approach):0;
      targetYaw+=turning*dt*(overIsland?1.30:.85);
      const turn=angleDelta(pose.yaw,targetYaw);
      pose.yaw+=turn*(1-Math.exp(-dt*8));
      pose.rol=damp(pose.rol,clamp(turn*.9+turning*.18,-.3,.3),2.2,dt);
      pose.pit=damp(pose.pit,clamp(targetPitch+incline*.28,-1.1,1.1),8,dt);
      const cruise=overIsland?11-6*approach:13;
      pose.sp=damp(pose.sp,cruise+boost,2.5,dt);
      const height=overIsland?Math.max(center.y+3.2,island.h(position.x,position.z)+3.0):center.y+26;
      const trim=clamp((height-position.y)*.56,-6,6)*(1-Math.abs(Math.sin(pose.pit)));
      const climb=(Number(active(' ','q'))-Number(active('control','e')))*8;
      const forwardSpeed=Math.cos(pose.pit)*pose.sp;
      targetVelocity.set(-Math.sin(pose.yaw)*forwardSpeed,Math.sin(pose.pit)*pose.sp+trim+climb,-Math.cos(pose.yaw)*forwardSpeed);
      const dx=position.x-center.x,dz=position.z-center.z;
      const edge=T.MathUtils.smoothstep(distance,205,245);
      if(edge>0){
        const outward=(targetVelocity.x*dx+targetVelocity.z*dz)/distance;
        if(outward>0){
          targetVelocity.x-=outward*edge*dx/distance;
          targetVelocity.z-=outward*edge*dz/distance;
        }
      }
      velocity.lerp(targetVelocity,1-Math.exp(-dt*1.6));
      position.addScaledVector(velocity,dt);
      position.y=clamp(position.y,center.y+1,center.y+110);
      if(overIsland)position.y=Math.max(position.y,island.h(position.x,position.z)+2.6);
      const reach=Math.hypot(position.x-center.x,position.z-center.z);
      if(reach>245){
        const fraction=245/reach;
        position.x=center.x+(position.x-center.x)*fraction;
        position.z=center.z+(position.z-center.z)*fraction;
      }
    }
    circleMaterial.opacity=.60+.24*Math.sin(time*2.5)*(1-Number(finished));
    status(descent?'正落在屋前':overIsland?'放慢速度，飞过屋前的金色圆环':'移动鼠标转向 · Shift 加速');
    return [position.x,position.y,position.z,0,0,0,54+T.MathUtils.smoothstep(pose.sp,13,28)*6,pose.rol,pose.yaw,pose.pit];
  };
  let lastMotionTime, flapPhase=0;
  function animate(time){
    // Keep the paper back in the foreground while the world camera follows the flight path.
    mount.position.set(-.026,-.405,-.63).applyQuaternion(camera.quaternion).add(camera.position);
    mount.quaternion.copy(camera.quaternion);
    const dt=clamp(time-(lastMotionTime??time),0,.1);
    lastMotionTime=time;
    const settle=T.MathUtils.smoothstep(descent,0,2.05);
    flapPhase+=dt*T.MathUtils.lerp(6.3,2.1,settle);
    const lift=T.MathUtils.lerp(.17,.10,settle)+Math.sin(flapPhase)*T.MathUtils.lerp(.20,.035,settle);
    wings[0].rotation.z=-lift+pose.rol*.25;
    wings[1].rotation.z=lift+pose.rol*.25;
  }
  return {update,look,animate,stage:paperStage,pose,center,radius,get distance(){return distance;},get landing(){return descent>0;}};
}
