import {InstancedMesh,Mesh,type Object3D} from 'three'

type Eye={x:number;y:number;z:number}
type Point=readonly [number,number,number]
export interface StationSite {root:Object3D;doors:readonly Point[];station?:string;
  /** The middle of its platform. */ middle?:Point}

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
  const rows=sites.map(({root,doors,station,middle},i)=>({root,doors,station,middle,level:Math.min(...doors.map(d=>d[1])),buried:[] as Mesh[],age:REFRESH+i}))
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
  function draw(eye:Eye,render:()=>void,onTrack=false,aboard=false,sealed=false){
    const reach=phone&&!onTrack?PHONE.reach:REACH,street=phone?aboard?PHONE.aboard:PHONE.street:STREET
    // Deep in the rock only the halls of the station here can be seen, and no other needs its signs yet.
    let here:string|undefined
    if(sealed){
      let best=Infinity
      for(const {station,middle} of rows)if(middle){
        const d=(middle[0]-eye.x)**2+(middle[2]-eye.z)**2
        if(d<best){best=d;here=station}
      }
    }
    for(const row of rows){
      let near=Infinity
      for(const [x,,z] of row.doors)near=Math.min(near,(x-eye.x)**2+(z-eye.z)**2)
      if(near>reach**2||here!==undefined&&row.station!==undefined&&row.station!==here)hide(row.root)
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
