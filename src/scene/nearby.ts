import {InstancedMesh,Mesh,Object3D,type Scene} from 'three'

type Eye={x:number;y:number;z:number}
type Point=readonly [number,number,number]
export interface StationSite {root:Object3D;doors:readonly Point[]}

// A concourse is joined to its street doors by stairwells. From the pavement
// nothing below the threshold can be seen past the first landing. A train can
// look along the track to the next platform, even in an open cutting.
const REACH=900,STREET=200,BELOW=450,REFRESH=45
// Drawing a buried hall uploads its signs, which a browser then holds several
// times over. A phone waits until the player is close enough to look in.
const PHONE={reach:400,street:60,aboard:25}

function top(mesh:Mesh){
  let box=mesh.geometry.boundingBox
  if(mesh instanceof InstancedMesh){
    if(!mesh.boundingBox)mesh.computeBoundingBox()
    box=mesh.boundingBox
  }else if(!box){
    mesh.geometry.computeBoundingBox()
    box=mesh.geometry.boundingBox
  }
  if(!box||box.isEmpty())return Infinity
  const {min,max}=box,e=mesh.matrixWorld.elements
  return e[13]+Math.max(e[1]*min.x,e[1]*max.x)+Math.max(e[5]*min.y,e[5]*max.y)+Math.max(e[9]*min.z,e[9]*max.z)
}

/** Station models stay mounted for walking, lifts and doors. Submit only the
 * ones that can be seen from this eye, and give every flag back afterwards. */
export function nearbyStations(sites:readonly StationSite[],phone=false){
  const rows=sites.map(({root,doors},i)=>({root,doors,level:Math.min(...doors.map(d=>d[1])),buried:[] as Mesh[],age:REFRESH+i}))
  const hidden:Object3D[]=[]
  function hide(o:Object3D){
    if(!o.visible)return
    o.visible=false
    hidden.push(o)
  }
  function survey(row:typeof rows[number]){
    row.buried.length=0
    row.root.updateWorldMatrix(true,true)
    row.root.traverse(o=>{if(o instanceof Mesh&&top(o)<row.level-.5)row.buried.push(o)})
  }
  /** The rooms with a door within `reach` metres. */
  function near(eye:Pick<Eye,'x'|'z'>,reach:number){
    return rows.filter(row=>row.doors.some(([x,,z])=>(x-eye.x)**2+(z-eye.z)**2<reach**2)).map(row=>row.root)
  }
  function draw(eye:Eye,render:()=>void,onTrack=false,aboard=false){
    const reach=phone&&!onTrack?PHONE.reach:REACH,street=phone?aboard?PHONE.aboard:PHONE.street:STREET
    for(const row of rows){
      let near=Infinity
      for(const [x,,z] of row.doors)near=Math.min(near,(x-eye.x)**2+(z-eye.z)**2)
      if(near>reach**2)hide(row.root)
      else if(near>(onTrack||!(phone&&aboard)&&eye.y<row.level-1.5?BELOW:street)**2){
        // Interiors stream in and out, and lifts change floor.
        if(++row.age>=REFRESH){row.age=0;survey(row)}
        row.buried.forEach(hide)
      }
    }
    try{render()}
    finally{
      for(const o of hidden)o.visible=true
      hidden.length=0
    }
  }
  return Object.assign(draw,{near})
}

const staticSubtrees=new WeakSet<Object3D>()

/** Freeze a subtree whose transforms and children never change once built.
 * `updateVisibleOnly` skips recursing into it unless an ancestor moves or a
 * forced update runs. */
export function freezeStaticSubtree(root:Object3D){
  root.parent?.updateWorldMatrix(true,false)
  root.updateMatrixWorld(true)
  root.traverse(o=>{o.matrixAutoUpdate=false})
  staticSubtrees.add(root)
}

function update(o:Object3D,force:boolean){
  if(o.updateMatrixWorld!==Object3D.prototype.updateMatrixWorld)return o.updateMatrixWorld(force)
  if(!o.visible){
    // Hand a moved parent's update on to the next visible frame.
    if(force)o.matrixWorldNeedsUpdate=true
    return
  }
  if(o.matrixAutoUpdate)o.updateMatrix()
  if(o.matrixWorldNeedsUpdate||force){
    if(o.matrixWorldAutoUpdate){
      if(o.parent)o.matrixWorld.multiplyMatrices(o.parent.matrixWorld,o.matrix)
      else o.matrixWorld.copy(o.matrix)
    }
    o.matrixWorldNeedsUpdate=false
    force=true
  }else if(staticSubtrees.has(o))return
  for(const child of o.children)update(child,force)
}

/** Three walks the whole city before each pass, including models it then
 * skips. Leave hidden branches alone until they are shown again. */
export function updateVisibleOnly(scene:Scene){
  scene.updateMatrixWorld=(force=false)=>{
    if(scene.matrixAutoUpdate)scene.updateMatrix()
    if(scene.matrixWorldNeedsUpdate||force){
      scene.matrixWorld.copy(scene.matrix)
      scene.matrixWorldNeedsUpdate=false
      force=true
    }
    for(const child of scene.children)update(child,force)
  }
}
