import * as T from 'three'
import {boatAfloat,typical,type Day} from '../../../core/calendar.js'
import type {SeasonOfDay} from '../../../core/season.js'
import type {Tile} from '../../ground/spatial.js'
import {vessel} from './models.js'

/* Small boats at the low quays. In summer they lie with the bow to the quay, and from October they stand ashore behind it, on trestles and under
 * covers. Which quay has them follows from the quay alone. */

/** One end of a piece of quay: where, which way the water lies, and metres along the whole quay. */
type End=readonly [x:number,y:number,z:number,nx:number,nz:number,distance:number]
type Shore=Pick<Tile,'props'|'plants'>&{readonly quays?:unknown}
export interface Berth {x:number;y:number;z:number;nx:number;nz:number;/** From 0 to 1, for the day it goes in and out. */one:number;look:number}
/** Metres between two boats, and boats in one group. */
const APART=3.7,GROUP=7
/** Share of the groups that have boats, and of their places that are taken. */
const GROUPS=.42,TAKEN=.86
/** The quay stands this high over the water at most. A small boat needs to be reached from it. */
const LOW=2.1
const REACH=420,MOST=48
/** Metres from the origin of a hull down to the ground, on its trestle. */
const RAISED=1.02
const firm=new Set(['pavement','gravel','granite','setts','quay','concrete','asphalt pavement','ground','soil'])

const lot=(text:string,n:number)=>{
  let h=2166136261^n*374761393
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)
  h=Math.imul(h^h>>>15,2246822519)
  return ((h^h>>>13)>>>0)/2**32
}
const end=(value:unknown):value is End=>Array.isArray(value)&&value.length>=6&&value.every(n=>typeof n==='number')

/** The places for boats along the quays of a tile. A place counts from the start of its whole quay, so no tile border moves it. */
export function berths(tile:Pick<Shore,'quays'>):Berth[]{
  const out:Berth[]=[]
  if(!Array.isArray(tile.quays))return out
  for(const row of tile.quays as unknown[]){
    if(!Array.isArray(row))continue
    const [id,,a,b,rail]=row as unknown[]
    if(rail||typeof id!=='string'||!end(a)||!end(b)||Math.max(a[1],b[1])>LOW||b[5]<=a[5])continue
    for(let n=Math.ceil(a[5]/APART);n*APART<b[5];n++){
      const t=(n*APART-a[5])/(b[5]-a[5]),group=Math.floor(n/GROUP)
      if(lot(id,group)>GROUPS||lot(id,n+7919)>TAKEN)continue
      const mix=(i:0|1|2|3|4)=>a[i]+(b[i]-a[i])*t
      // At a corner the map makes this way longer than one, to join the pieces of the wall.
      const long=Math.hypot(mix(3),mix(4))||1
      out.push({x:mix(0),y:mix(1),z:mix(2),nx:mix(3)/long,nz:mix(4)/long,one:lot(id,n+15731),look:Math.floor(lot(id,n+31337)*5)})
    }
  }
  return out
}

export interface Land {
  surface(x:number,z:number,y?:number):{y:number;blocked:boolean;kind?:string}
  /** Whether no rail comes near. */clear(x:number,y:number,z:number):boolean
  /** The lines on which people walk near a place, once they are known. */ways?(x:number,z:number,reach:number):readonly (readonly [number,number,number,number])[]|null|undefined
}
/** Metres from a point to a line between two others. */
function off(x:number,z:number,[a,b,c,d]:readonly [number,number,number,number]){
  const u=c-a,v=d-b,t=Math.min(1,Math.max(0,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
  return Math.hypot(x-a-u*t,z-b-v*t)
}
interface Pose {x:number;y:number;z:number;yaw:number}
/** Where a boat of a berth floats, if there is water enough. */
export function moored({x,z,nx,nz}:Berth,long:number,land:Land,sea:number):Pose|undefined{
  for(const d of [1.4,long*.5,long+.8])if(land.surface(x+nx*d,z+nz*d).kind!=='water')return
  const d=1.15+long/2
  return {x:x+nx*d,y:sea,z:z+nz*d,yaw:Math.atan2(nz,-nx)}
}
/** Where it stands in the winter: across the quay, or along it, on level open ground where nobody walks. */
export function ashore({x,y,z,nx,nz}:Berth,long:number,wide:number,land:Land,tile:Pick<Shore,'props'|'plants'>):Pose|undefined{
  for(const [dx,dz,back] of [[nx,nz,long/2+1.6],[nx,nz,long/2+4],[-nz,nx,wide/2+1.4]] as const){
    const cx=x-nx*back,cz=z-nz*back,half=long/2+.3,side=wide/2+.3
    const base=land.surface(cx,cz,y).y
    let good=Math.abs(base-y)<.7&&land.clear(cx,base,cz)
    for(let i=-2;i<=2&&good;i++)for(const j of [-1,0,1]){
      const px=cx+dx*half*i/2-dz*side*j,pz=cz+dz*half*i/2+dx*side*j,s=land.surface(px,pz,base)
      if(s.blocked||!firm.has(s.kind??'')||Math.abs(s.y-base)>.22||!land.clear(px,s.y,pz)){good=false;break}
    }
    if(!good)continue
    const near=(px:number,pz:number,room:number)=>{
      const u=(px-cx)*dx+(pz-cz)*dz,v=(pz-cz)*dx-(px-cx)*dz
      return Math.abs(u)<half+room&&Math.abs(v)<side+room
    }
    if(tile.props.some(p=>near(p[1],p[3],.5))||tile.plants.some(p=>p[3]>.6&&near(p[0],p[2],.6)))continue
    if(land.ways?.(cx,cz,half+1)?.some(way=>[-1,-.5,0,.5,1].some(t=>off(cx+dx*half*t,cz+dz*half*t,way)<side+.5)))continue
    return {x:cx,y:base+RAISED,z:cz,yaw:-Math.atan2(dz,dx)}
  }
}

/** The part of a mesh that lies under a height. */
function below(geometry:T.BufferGeometry,top:number){
  const from=geometry.getAttribute('position'),tint=geometry.getAttribute('color'),position:number[]=[],color:number[]=[]
  for(let i=0;i<from.count;i+=3){
    if(Math.max(from.getY(i),from.getY(i+1),from.getY(i+2))>top)continue
    for(let k=i;k<i+3;k++){position.push(from.getX(k),from.getY(k),from.getZ(k));color.push(tint.getX(k),tint.getY(k),tint.getZ(k))}
  }
  return finished(position,color)
}
function finished(position:number[],color:number[]){
  const out=new T.BufferGeometry()
  out.setAttribute('position',new T.Float32BufferAttribute(position,3))
  out.setAttribute('color',new T.Float32BufferAttribute(color,3))
  out.computeVertexNormals()
  return out
}
type Point=readonly [number,number,number]
/** Triangles of one colour for each quad. */
function sheets(){
  const position:number[]=[],color:number[]=[]
  return {position,color,quad(a:Point,b:Point,c:Point,d:Point,shade:readonly [number,number,number]){
    for(const p of [a,b,c,a,c,d]){position.push(...p);color.push(...shade)}
  }}
}
/** A cover over a ridge pole, from the bow to the stern. It sags between its ties. `snow` makes only what lies on its top. */
function cover(long:number,wide:number,snow:boolean){
  const m=sheets(),steps=12,rows=[0,.3,.62,.86,1] as const
  const half=(t:number)=>wide/2*(t<.55?.94+.06*Math.sin(t*3):Math.max(.05,1-((t-.55)/.45)**2.2))+.07
  const at=(i:number,j:number,side:number):Point=>{
    const t=i/steps,row=rows[j],h=half(t),ridge=1.98-.34*Math.max(0,t-.6)/.4-.12*(1-Math.min(1,t*5)),eave=.72+.18*t**3
    // Between two ties the edge hangs lower, and the cloth between ridge and gunwale is a little hollow.
    const sag=-.07*Math.sin(row*Math.PI)-.05*Math.abs(Math.sin(t*Math.PI*6))*row
    return [(t-.5)*(long+.16),ridge+(eave-ridge)*Math.min(1,row/.86*.62+(row>.86?.38:0))+sag+(snow?.075*(1-row/.62):0),side*h*Math.min(1,row/.86)]
  }
  for(const side of [-1,1])for(let i=0;i<steps;i++)for(let j=0;j<(snow?2:4);j++){
    const a=at(i,j,side),b=at(i+1,j,side),c=at(i+1,j+1,side),d=at(i,j+1,side),light=snow?.93:.9-.07*((i+j)%2)
    m.quad(...(side>0?[a,d,c,b]:[a,b,c,d]) as [Point,Point,Point,Point],[light,light,snow?.97:light])
  }
  if(!snow)for(const side of [-1,1])for(let j=0;j<4;j++){
    const a=at(0,j,side),b=at(0,j+1,side),foot:Point=[a[0],.72,0]
    m.quad(...(side>0?[a,foot,foot,b]:[a,b,foot,foot]) as [Point,Point,Point,Point],[.74,.74,.74])
  }
  return finished(m.position,m.color)
}
/** Two trestles of planks with props against the chine. */
function trestle(wide:number){
  const m=sheets(),wood=[.36,.27,.17] as const,grey=[.4,.37,.32] as const
  const beam=(a:Point,b:Point,w:number,shade:readonly [number,number,number])=>{
    const way=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize(),u=new T.Vector3(1,0,0).cross(way).setLength(w/2),v=way.clone().cross(u).setLength(w/2)
    if(!u.lengthSq())return
    const ring=(p:Point)=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>[p[0]+u.x*i+v.x*j,p[1]+u.y*i+v.y*j,p[2]+u.z*i+v.z*j] as const)
    const p=ring(a),q=ring(b)
    for(let i=0;i<4;i++)m.quad(p[i],q[i],q[(i+1)%4],p[(i+1)%4],shade)
    m.quad(q[0],q[1],q[2],q[3],shade)
  }
  for(const x of [-2.1,1.5]){
    beam([x,-RAISED+.07,-wide*.55],[x,-RAISED+.07,wide*.55],.15,grey)
    beam([x,-.8,-wide*.34],[x,-.8,wide*.34],.16,wood)
    for(const s of [-1,1]){
      beam([x,-RAISED,s*wide*.52],[x,.02,s*wide*.43],.1,wood)
      beam([x,-RAISED+.1,s*wide*.2],[x,-.84,s*wide*.2],.15,wood)
    }
  }
  return finished(m.position,m.color)
}
/** Two lines from the bow to the quay. */
function lines(long:number){
  const m=sheets()
  for(const s of [-1,1])for(let i=0;i<4;i++){
    const at=(t:number,w:number):Point=>[long*.45+t*(1.25+long*.05),1.02+.25*t-.22*Math.sin(t*Math.PI),s*(.22+t*.75)+w]
    m.quad(at(i/4,-.014),at((i+1)/4,-.014),at((i+1)/4,.014),at(i/4,.014),[.72,.68,.56])
  }
  return finished(m.position,m.color)
}

const COVERS=[0x2d5f94,0x47694f,0x9aa0a0,0x2d5f94,0x6d5a42] as const
const sizes={launch:[7.4,2.54],sloop:[9.2,2.86]} as const
/** Of five boats, one has a mast. */
const kindOf=(look:number)=>look===4?'sloop' as const:'launch' as const

export function createHarbour(land:Land,sea:number,tiles:()=>Iterable<Shore>){
  const group=new T.Group(),paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),light=new T.MeshBasicMaterial({visible:false})
  group.name='Boats at the quays'
  const pools=new Map<string,T.InstancedMesh>()
  const pool=(name:string,geometry:T.BufferGeometry)=>{
    const mesh=new T.InstancedMesh(geometry,paint,MOST)
    mesh.name='Quay boat '+name
    mesh.count=0
    mesh.castShadow=mesh.receiveShadow=true
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    pools.set(name,mesh)
    group.add(mesh)
  }
  let built=false
  const build=()=>{
    built=true
    for(let look=0;look<5;look++){
      const {hull}=vessel(kindOf(look),look,paint,light,true)
      pool('afloat '+look,hull.geometry)
      pool('ashore '+look,below(hull.geometry,1.5))
    }
    for(const kind of ['launch','sloop'] as const){
      const [long,wide]=sizes[kind]
      pool('cover '+kind,cover(long,wide,false))
      pool('snow '+kind,cover(long,wide,true))
      pool('trestle '+kind,trestle(wide))
      pool('lines '+kind,lines(long))
    }
  }
  interface Place {berth:Berth;tile:Shore;summer?:Pose|null;winter?:Pose|null}
  const known=new WeakMap<Shore,Place[]>(),floating:{pose:Pose;look:number;at:number}[]=[]
  const matrix=new T.Matrix4(),turn=new T.Quaternion(),tilt=new T.Euler(0,0,0,'YXZ'),at=new T.Vector3(),one=new T.Vector3(1,1,1),tint=new T.Color()
  let last='',x=Infinity,z=Infinity,wait=0
  const add=(name:string,color?:number)=>{
    const mesh=pools.get(name)!
    if(mesh.count>=MOST)return
    mesh.setMatrixAt(mesh.count,matrix)
    if(color!==undefined)mesh.setColorAt(mesh.count,tint.setHex(color))
    mesh.count++
  }
  const place=({x,y,z,yaw}:Pose,roll=0,pitch=0,lift=0)=>matrix.compose(at.set(x,y+lift,z),turn.setFromEuler(tilt.set(roll,yaw,pitch)),one)
  /** `snow` says whether any lies on what nobody clears, and `changed` counts the tiles that have come and gone. */
  function update({clock,season,day=typical(season),snow}:{clock:number;season:SeasonOfDay;day?:Day;snow:boolean},eye:{x:number;z:number},changed:number){
    const now=[day.yday,snow,changed].join()
    if(now!==last||Math.hypot(eye.x-x,eye.z-z)>40||wait>0){
      last=now
      x=eye.x;z=eye.z
      const found:{place:Place;d:number}[]=[]
      for(const tile of tiles()){
        if(!tile.quays)continue
        let list=known.get(tile)
        if(!list)known.set(tile,list=berths(tile).map(berth=>({berth,tile})))
        for(const place of list){
          const d=Math.hypot(place.berth.x-x,place.berth.z-z)
          if(d<REACH)found.push({place,d})
        }
      }
      // Nobody can say yet where people walk while their paths still load.
      const lost=!!land.ways&&!land.ways(x,z,1)
      wait=lost?1:0
      if(!found.length&&!built)return
      if(!built)build()
      for(const mesh of pools.values())mesh.count=0
      floating.length=0
      let shown=0
      for(const {place:own} of found.sort((a,b)=>a.d-b.d)){
        if(shown>=MOST)break
        const {berth,tile}=own,kind=kindOf(berth.look),[long,wide]=sizes[kind]
        if(boatAfloat(day,berth.one)){
          const pose=own.summer??=moored(berth,long,land,sea)??null
          if(!pose)continue
          floating.push({pose,look:berth.look,at:pools.get('afloat '+berth.look)!.count})
          place(pose)
          add('afloat '+berth.look)
          add('lines '+kind)
        }else if(!lost){
          const pose=own.winter??=ashore(berth,long,wide,land,tile)??null
          if(!pose)continue
          place(pose)
          add('ashore '+berth.look)
          add('trestle '+kind)
          add('cover '+kind,COVERS[Math.floor(berth.one*97)%5])
          if(snow)add('snow '+kind)
        }
        shown++
      }
      for(const mesh of pools.values()){
        mesh.visible=mesh.count>0
        mesh.instanceMatrix.needsUpdate=true
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
        if(mesh.count)mesh.computeBoundingSphere()
      }
    }
    // They nod a little in the shelter of the quay.
    for(const {pose,look,at:index} of floating){
      const phase=pose.x*.7+pose.z*.4,mesh=pools.get('afloat '+look)!
      place(pose,.022*Math.sin(clock*1.7+phase),.01*Math.sin(clock*1.1+phase*2),.03*Math.sin(clock*1.3+phase))
      mesh.setMatrixAt(index,matrix)
      mesh.instanceMatrix.needsUpdate=true
    }
  }
  return {group,update,dispose(){
    group.removeFromParent()
    for(const mesh of pools.values()){mesh.geometry.dispose();mesh.dispose()}
    paint.dispose();light.dispose()
  }}
}
