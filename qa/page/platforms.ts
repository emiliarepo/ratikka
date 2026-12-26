// Walks straight along the platform of a stop and lists where the walker stops with nothing in sight.
// Evaluated as an async function by Playwright in the live ?qa page, at that stop.
type PlatformPoint={x:number;y:number;z:number}
type PlatformRoute={pose(s:number,lateral?:number):PlatformPoint&{tx:number;tz:number};stops:{name:string;s:number;side?:number}[]}
type PlatformApp={
  stage:{scene:import('three').Scene;fleet:{group:import('three').Object3D};life:{group:import('three').Object3D}}
  game:{routes:Record<string,PlatformRoute>;ground:{
    move(p:PlatformPoint,dx:number,dz:number):boolean
    surface(x:number,z:number,y:number):{kind:string;y:number;blocked?:boolean}
  }}
}
type PlatformStop=PlatformPoint&{u:number;v:number;s:number;r:number;seen:boolean}

async ({key,name,from:[u,w,doorY]}:{key:string;name:string;from:[x:number,z:number,y:number]}) => {
  const T=await import('three')
  const {stage,game:{routes,ground}}=(window as Window&typeof globalThis&{ratikka:PlatformApp}).ratikka
  const route=routes[key],{s:middle}=route.stops.find(s=>s.name===name)!
  const began=performance.now(),rails=/^(tracks?|rails?|ballast)$/
  const step=.1,lane=.6,reach=140
  // The side of the track with the platform, as the passenger who got off found it.
  const rail=route.pose(middle),side=Math.sign((u-rail.x)*-rail.tz+(w-rail.z)*rail.tx)
  // The door can be a carriage away from the start of the walk. Carry
  // its height above the rail along the grade to the platform centre.
  const door=route.pose(middle+(u-rail.x)*rail.tx+(w-rail.z)*rail.tz)
  const floor=doorY+rail.y-door.y
  const at=(s:number,r:number)=>route.pose(s,side*r)
  const paved=(x:number,z:number,y:number)=>{
    const p=ground.surface(x,z,y)
    return p.kind==='platform'&&Math.abs(p.y-y)<.3
  }
  const stops:PlatformStop[]=[]
  let metres=0
  for(const way of [1,-1])for(let r=2.4;r<12;r+=lane){
    const first=at(middle,r)
    // The next track ends the platform. A hall or a stair may stand in the middle of it.
    if(rails.test(ground.surface(first.x,first.z,floor).kind))break
    const p={x:first.x,y:floor,z:first.z}
    let lost=0,held=true
    // The two directions overlap, so that something in the very middle stops one of them.
    for(let d=-2;d<reach&&lost<15;d+=step){
      const q=at(middle+way*d,r)
      if(!paved(q.x,q.z,p.y)){lost+=step;held=true;continue}
      lost=0
      // After an obstacle the walk goes on behind it.
      if(held){
        if(ground.surface(q.x,q.z,p.y).blocked||!ground.move({x:q.x,y:p.y,z:q.z},way*q.tx*.01,way*q.tz*.01))continue
        Object.assign(p,{x:q.x,z:q.z,y:ground.surface(q.x,q.z,p.y).y});held=false
        continue
      }
      metres+=step
      if(ground.move(p,q.x-p.x,q.z-p.z))continue
      held=true
      stops.push({...p,u:way*q.tx,v:way*q.tz,s:way*d,r,seen:false})
    }
  }

  // Whatever is drawn between the knees and the head, just ahead of the walker, explains a stop.
  // Trains and people never stop anybody. Furniture further away counts, though it is not drawn yet.
  const boxes=stops.map(({x,y,z,u,v})=>new T.Box3(new T.Vector3(x+u*.45-.55,y+.15,z+v*.45-.55),new T.Vector3(x+u*.45+.55,y+1.8,z+v*.45+.55)))
  const all=boxes.reduce((sum,b)=>sum.union(b),new T.Box3()),bounds=new T.Box3(),near=new T.Box3(),matrix=new T.Matrix4()
  const face=new T.Triangle(),corners=[face.a,face.b,face.c]
  let faces=0
  const look=(o:import('three').Object3D)=>{
    if(o===stage.fleet.group||o===stage.life.group)return
    for(const child of o.children)look(child)
    if(!(o instanceof T.Mesh)||!o.geometry.attributes.position)return
    const {index,attributes:{position}}=o.geometry
    o.geometry.boundingBox??o.geometry.computeBoundingBox()
    const count=o instanceof T.InstancedMesh?o.count:1
    for(let i=0;i<count;i++){
      if(o instanceof T.InstancedMesh)o.getMatrixAt(i,matrix),matrix.premultiply(o.matrixWorld)
      else matrix.copy(o.matrixWorld)
      if(!bounds.copy(o.geometry.boundingBox!).applyMatrix4(matrix).intersectsBox(all))continue
      const open=boxes.flatMap((box,n)=>!stops[n].seen&&box.intersectsBox(bounds)?[n]:[])
      if(!open.length)continue
      const length=index?.count??position.count
      for(let k=0;k+2<length;k+=3){
        corners.forEach((c,n)=>c.fromBufferAttribute(position,index?index.getX(k+n):k+n).applyMatrix4(matrix))
        near.setFromPoints(corners);faces++
        if(!near.intersectsBox(all))continue
        for(const n of open)if(!stops[n].seen&&near.intersectsBox(boxes[n])&&boxes[n].intersectsTriangle(face))stops[n].seen=true
      }
    }
  }
  if(stops.length){stage.scene.updateMatrixWorld();look(stage.scene)}
  // The narrowest platform gives over 400 m in all its lanes.
  const faults=metres<300?[`walked only ${metres.toFixed(0)} m along the platform`]:[],unseen:PlatformStop[]=[]
  for(const stop of stops)if(!stop.seen&&!unseen.some(o=>Math.hypot(o.x-stop.x,o.z-stop.z)<1.5))unseen.push(stop)
  return {faults:faults.concat(unseen.map(({s,r,x,y,z})=>
    `nothing to see where the walk stops ${Math.abs(s).toFixed(1)} m ${s<0?'behind':'ahead'}, ${r.toFixed(1)} m from the track (${x.toFixed(1)}, ${z.toFixed(1)}, height ${y.toFixed(2)})`)),
  metres:Math.round(metres),stops:stops.length,faces,seconds:(performance.now()-began)/1000}
}
