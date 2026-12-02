export function createFlightCrane(T) {
  const paper=document.createElement('canvas');
  paper.width=paper.height=256;
  const ink=paper.getContext('2d');
  ink.fillStyle='#f4e7d0';
  ink.fillRect(0,0,256,256);
  let seed=5;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<5700;i++){
    ink.fillStyle=i%3===0?'#81623e17':'#fffdf03d';
    ink.fillRect(random()*256,random()*256,.45+random()*1.5,.3+random()*.65);
  }
  const grain=new T.CanvasTexture(paper);
  grain.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshStandardMaterial({
    map:grain,vertexColors:true,roughness:.94,side:T.DoubleSide,
  });
  const crane=new T.Group();
  crane.name='Folded paper crane';

  // Faces meet on the fold itself, so their normals stay sharp under changing light.
  function foldedPaper(parent,name,faces) {
    const positions=[], colours=[], uv=[];
    for(const [shade,...vertices] of faces){
      for(const [x,y,z] of vertices){
        positions.push(x,y,z);
        colours.push(shade,shade,shade);
        uv.push(.5+x*.74+y*.19,.5+z*.86+y*.43);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);
    mesh.name=name;
    parent.add(mesh);
  }

  // The expanded bird base is a small diamond pouch between the two wing folds.
  const chest=[0,.032,.16], rump=[0,.034,-.165];
  const crown=[0,.122,-.012], keel=[0,-.075,.008];
  const body=[],neck=[],tail=[];
  for(const side of [-1,1]){
    const shoulder=[side*.083,.043,0];
    body.push([1,crown,chest,shoulder],[.91,crown,shoulder,rump],
      [.81,keel,shoulder,chest],[.74,keel,rump,shoulder]);

    // Both tapered strips rise from inside the bird base. Only the neck has a second reverse fold.
    const neckTop=[0,.298,.286], neckFold=[0,.232,.315], beak=[0,.226,.467];
    const neckEdge=[side*.019,.261,.301], neckRoot=[side*.033,.027,.104];
    neck.push([1,chest,neckRoot,neckTop],[.86,neckRoot,neckEdge,neckTop],
      [.8,neckRoot,neckFold,neckEdge],
      [1,neckTop,neckEdge,beak],[.83,neckEdge,neckFold,beak]);
    const tailTip=[0,.192,-.488], tailEdge=[side*.015,.102,-.284];
    const tailRoot=[side*.046,.003,-.115];
    tail.push([.98,rump,tailTip,tailEdge],[.83,rump,tailEdge,tailRoot],
      [.81,tailRoot,tailEdge,tailTip]);
  }
  foldedPaper(crane,'Bird base',body);
  foldedPaper(crane,'Reverse-folded neck and beak',neck);
  foldedPaper(crane,'Tapered tail',tail);

  const wings=[-1,1].map(side=>{
    const pivot=new T.Group();
    pivot.position.set(side*.024,.038,0);
    crane.add(pivot);
    const front=[0,0,.107], back=[0,0,-.113];
    const ridge=[0,.019,-.004], tip=[side*.504,.018,-.048];
    foldedPaper(pivot,side<0?'Left wing':'Right wing',[
      [1,front,tip,ridge],[.90,ridge,tip,back],[.87,back,front,ridge],
    ]);
    return pivot;
  });
  return {crane,wings};
}
