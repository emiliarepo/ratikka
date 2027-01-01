import {DynamicDrawUsage,InstancedMesh,Mesh,Vector3,type Object3D} from 'three'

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
// Metres around a room in which its stairs come up.
const LANDING=15
// A sign half a metre high covers a sixth of a dot of a phone from here.
const SIGNS=1500
const PHONE={reach:400,street:30,aboard:25}
// Metres of stairs or escalator that lie open behind a door. Whoever stands back from it looks over the edge at a flat
// angle, and sees less of what is below than somebody at the door.
const OPEN=30

/** A mesh below the doors, the circle around it on the map, and the height of its top. */
interface Buried {mesh:Mesh;x:number;z:number;radius:number;high:number}
const at=new Vector3()
function circle(mesh:Mesh){
  if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere()
  const {center,radius}=mesh.geometry.boundingSphere!
  at.copy(center).applyMatrix4(mesh.matrixWorld)
  // People share one shape, and only its shader knows where they stand.
  return {x:at.x,z:at.z,radius:mesh instanceof InstancedMesh||!mesh.frustumCulled?Infinity:radius*mesh.matrixWorld.getMaxScaleOnAxis()}
}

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
 * ones that can be seen from this eye, and give every flag back afterwards. Stations that stand in the `open` are seen
 * from far away, but a phone leaves out their printed parts then. */
export function nearbyStations(sites:readonly StationSite[],phone=false,open:readonly Object3D[]=[]){
  const rowOf=({root,doors,station,middle}:StationSite,i:number)=>({root,doors,station,middle,level:Math.min(...doors.map(d=>d[1])),buried:[] as Buried[],age:REFRESH+i})
  const rows=sites.map(rowOf)
  const printed:Omit<Buried,'high'>[]=[]
  if(phone)for(const root of open){
    root.updateMatrixWorld(false)
    root.traverse(o=>{if(o instanceof Mesh&&[o.material].flat().some(m=>'map' in m&&m.map))printed.push({mesh:o,...circle(o)})})
  }
  const hidden:Object3D[]=[]
  function hide(o:Object3D){
    if(!o.visible)return
    o.visible=false
    hidden.push(o)
  }
  /** The lowest door that leads here. A station can reach from a deep square to a street on a hill. */
  function levelNear(row:typeof rows[number],{x,z,radius}:Pick<Buried,'x'|'z'|'radius'>){
    if(!phone||!Number.isFinite(radius))return row.level
    let level=Infinity,nearest=Infinity,lowest=row.level
    for(const [dx,y,dz] of row.doors){
      const far=Math.hypot(dx-x,dz-z)
      if(far<radius+LANDING)level=Math.min(level,y)
      if(far<nearest){nearest=far;lowest=y}
    }
    return level<Infinity?level:lowest
  }
  function survey(row:typeof rows[number]){
    row.buried.length=0
    row.root.updateMatrixWorld(false)
    row.root.traverse(o=>{
      if(!(o instanceof Mesh))return
      const place=circle(o),high=top(o)
      if(high<levelNear(row,place)-.5)row.buried.push({mesh:o,...place,high})
    })
  }
  /** The rooms with a door within `reach` metres. */
  function near(eye:Pick<Eye,'x'|'z'>,reach:number){
    return rows.filter(row=>row.doors.some(([x,,z])=>(x-eye.x)**2+(z-eye.z)**2<reach**2)).map(row=>row.root)
  }
  /** `around`: this draws what mirrors show to an eye in the street. None of them looks down a stairwell to its foot. */
  function draw(eye:Eye,render:()=>void,onTrack=false,aboard=false,sealed=false,around=false){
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
      else if(phone&&!onTrack&&near<=street**2&&eye.y>=row.level-1.5){
        // Somebody passes a door. That shows the stairs behind it, and not the platforms far below.
        if(++row.age>=REFRESH){row.age=0;survey(row)}
        for(const {mesh,x,z,radius} of row.buried)if(Math.hypot(x-eye.x,z-eye.z)-radius>street)hide(mesh)
      }
      else if(around&&!onTrack&&eye.y>=row.level-1.5||near>(onTrack||!(phone&&aboard)&&eye.y<row.level-1.5?BELOW:street)**2){
        // Interiors stream in and out, and lifts change floor.
        if(++row.age>=REFRESH){row.age=0;survey(row)}
        for(const {mesh} of row.buried)hide(mesh)
      }
      else if(!phone&&!onTrack&&eye.y>=row.level-1.5){
        if(++row.age>=REFRESH){row.age=0;survey(row)}
        const seen=row.level-.5-Math.max(0,eye.y-row.level+.5)*OPEN/Math.sqrt(near)
        // Those who walk stand where the clock says, and may be on their way up.
        for(const {mesh,high} of row.buried)if(high<seen&&mesh.frustumCulled&&!(mesh instanceof InstancedMesh&&mesh.instanceMatrix.usage===DynamicDrawUsage))hide(mesh)
      }
    }
    for(const {mesh,x,z,radius} of printed)if(Math.hypot(x-eye.x,z-eye.z)-radius>SIGNS)hide(mesh)
    try{render()}
    finally{
      for(const o of hidden)o.visible=true
      hidden.length=0
    }
  }
  return Object.assign(draw,{near,/** A station that was built later. */ add(site:StationSite){rows.push(rowOf(site,rows.length))}})
}
