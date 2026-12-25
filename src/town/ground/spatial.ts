import type {Solid} from './solids.js'
import {KURVI_SHELL,legacyKurviShell} from '../buildings/kurvi.js'
import {tunnelBarriers} from '../places/jokeri/barriers.js'
import {readElevations} from './elevations.js'
import {fitBedrock,type Bedrock} from './rock/field.js'
import {readFlights,tread,type Flight} from '../streets/steps/surface.js'
import {ilmalaSurface} from '../landmarks/civic/ilmalantori.js'
import {eduskuntaSurface} from '../landmarks/eduskunta/ground.js'
import {readJunatie,surface as junatieSurface,type Junatie} from '../places/junatie/surface.js'
import {kallioSurface} from '../landmarks/kallio/ground.js'
import {tuomiokirkkoSurface} from '../landmarks/tuomiokirkko/ground.js'
import {teatteriSurface} from '../landmarks/teatteri/ground.js'
import {occupied,sweep,maxStep,radius} from '../buildings/walls.js'
import {indexMesh} from '../../core/triangles.js'
import {yliopistoSurface,type WalkPoint} from '../buildings/vuorikatu.js'
import {decodeEdges,decodeBase64} from './edges/index.js'
import {clamp,mix} from '../../core/route.js'
import {finite,list,numbers,record} from '../../core/rc.js'
import type {Polygon,WallTile} from '../buildings/walls.js'
import type {Mesh} from '../../core/triangles.js'

export const SIZE=192
export const cellKey=(x:number,z:number)=>Math.floor(x/SIZE)+'_'+Math.floor(z/SIZE)
export const cellDistance=(x:number,z:number,i:number,k:number)=>Math.hypot(Math.max(0,Math.abs((i+.5)*SIZE-x)-SIZE*.5),Math.max(0,Math.abs((k+.5)*SIZE-z)-SIZE*.5))

export function bytes(s:string,Type?:Uint8ArrayConstructor):Uint8Array<ArrayBuffer>
export function bytes(s:string,Type:Int16ArrayConstructor):Int16Array<ArrayBuffer>
export function bytes(s:string,Type:Int32ArrayConstructor):Int32Array<ArrayBuffer>
export function bytes(s:string,Type:Uint8ArrayConstructor|Int16ArrayConstructor|Int32ArrayConstructor=Uint8Array){
  const u=decodeBase64(s)
  if(u.byteLength%Type.BYTES_PER_ELEMENT)throw Error('Incomplete RC sample')
  return Type===Uint8Array?u:new Type(u.buffer,u.byteOffset,u.byteLength/Type.BYTES_PER_ELEMENT)
}

type Prop = [kind:string,x:number,y:number,z:number,yaw:number,size:number,id:string]
type Plant = [x:number,y:number,z:number,height:number,kind:string,seed:number,id?:string]
export interface Building extends Record<string,unknown> {
  id:string
  rings:Polygon[]
  tri:Int16Array<ArrayBuffer>|Int32Array<ArrayBuffer>
  wide?:boolean
  renderTri?:Float64Array<ArrayBuffer>
  renderSource?:Uint32Array<ArrayBuffer>
  // Runtime-only cuts can remove generated decorative instances that would
  // otherwise cover a fitted opening in the same source building.
  decorationCut?:(corners:readonly (readonly [number,number,number])[])=>boolean
  // A playable opening owns the exact decorated span on its matched wall.
  ownedStreetFrontOpenings?:readonly {id:string;edge:readonly [readonly [number,number],readonly [number,number]]}[]
}
export interface Tile extends WallTile, Record<string,unknown> {
  version:1
  i:number; k:number; factor:number; key:string; x:number; z:number; dim:number
  h:Int16Array<ArrayBuffer>
  fineTerrain?:true
  ground:Uint8Array<ArrayBuffer>
  blocked:Uint8Array<ArrayBuffer>
  flights?:Flight[]
  /** Where the materials meet, as a picture. The terrain lets go of it once the graphics card has it. */
  edgePixels:ReturnType<typeof decodeEdges>
  /** The same as the city has it, to make the picture again. */
  edges?:Uint8Array<ArrayBuffer>
  buildings:Building[]
  props:Prop[]
  plants:Plant[]
  bedrock?:Bedrock|null
  /** Ground points moved sideways onto the line of a wall: metres east and south by lattice index. */
  shift?:Shift
}
export interface Shift {
  points:ReadonlyMap<number,readonly [x:number,z:number]>
  /** The 8 m squares with a moved point in or beside them. */
  near:Uint8Array
}

// Bucket loops must advance by one even for a malformed coordinate.
function coordinate(n:unknown):n is number {
  return finite(n)&&Number.isSafeInteger(Math.floor(n))
}
function polygon(value:unknown):value is Polygon {
  return list(value)&&value.length>0&&value.every(r=>list(r)&&r.length>=3&&
    r.every(p=>list(p)&&p.length===2&&coordinate(p[0])&&coordinate(p[1])))
}
function wall(row:unknown):row is [string,Polygon] {
  return list(row)&&typeof row[0]==='string'&&polygon(row[1])
}
function prop(row:unknown):row is Prop {
  return list(row)&&typeof row[0]==='string'&&finite(row[1])&&finite(row[2])&&
    finite(row[3])&&finite(row[4])&&finite(row[5])&&typeof row[6]==='string'
}
function plant(row:unknown):row is Plant {
  return list(row)&&finite(row[0])&&finite(row[1])&&finite(row[2])&&finite(row[3])&&
    typeof row[4]==='string'&&finite(row[5])&&(row[6]===undefined||typeof row[6]==='string')
}

// Both batches write world-space Float32 attributes. A cut thinner than
// one ULP can reverse there. Preserve the source facing in the final buffer
// by swapping vertex order only, never snapping a shared cut to another point.
function reversedAtUpload(row:number[],j:number,cx:number,cz:number){
  const x=row[j]*.01+cx,y=row[j+1]*.01,z=row[j+2]*.01+cz
  const a=row[j+3]*.01+cx,b=row[j+4]*.01,c=row[j+5]*.01+cz
  const d=row[j+6]*.01+cx,e=row[j+7]*.01,f=row[j+8]*.01+cz
  const ux=a-x,uy=b-y,uz=c-z,vx=d-x,vy=e-y,vz=f-z
  const round=Math.fround
  const px=round(a)-round(x),py=round(b)-round(y),pz=round(c)-round(z)
  const qx=round(d)-round(x),qy=round(e)-round(y),qz=round(f)-round(z)
  return (uy*vz-uz*vy)*(py*qz-pz*qy)+(uz*vx-ux*vz)*(pz*qx-px*qz)+(ux*vy-uy*vx)*(px*qy-py*qx)<0
}

// Each row replaces one source triangle with zero or more triangles, all
// in tile-local centimetres. Keep the integer input for non-render readers.
export function renderTriangles(tri:Int16Array|Int32Array,cuts:unknown,cx:number,cz:number){
  if(!list(cuts)||!cuts.length||tri.length%9)throw Error('Bad RC building cuts')
  let previous=-1,length=tri.length
  const rows:number[][]=[]
  for(const row of cuts){
    if(!numbers(row)||row.length%9!==1||!Number.isInteger(row[0])||row[0]<=previous||row[0]>=tri.length/9)
      throw Error('Bad RC cut index or coordinates')
    for(let i=1;i<row.length;i++)if(Math.abs(row[i])>2147483647)throw Error('Bad RC cut range')
    previous=row[0]
    length+=row.length-10
    rows.push(row)
  }
  const renderTri=new Float64Array(length),renderSource=new Uint32Array(length/9)
  let next=0,offset=0
  for(let i=0;i<tri.length/9;i++){
    const row=rows[next]
    if(row?.[0]===i){
      next++
      for(let j=1;j<row.length;j+=9){
        renderSource[offset/9]=i
        const order=reversedAtUpload(row,j,cx,cz)?[0,6,3]:[0,3,6]
        for(const v of order)for(let k=0;k<3;k++)renderTri[offset++]=row[j+v+k]
      }
    }else{
      renderSource[offset/9]=i
      for(let k=0;k<9;k++)renderTri[offset++]=tri[i*9+k]
    }
  }
  return {renderTri,renderSource}
}

// Decode in place. Renderer-only fields stay unknown until their own readers inspect them.
function decodeBuilding(b:unknown,cx:number,cz:number):b is Building {
  if(!record(b)||typeof b.id!=='string'||!list(b.rings)||!b.rings.every(polygon)||typeof b.tri!=='string')return false
  if(b.wide!==undefined&&typeof b.wide!=='boolean')return false
  const repair=!b.wide&&legacyKurviShell(b.id,b.tri,cx,cz)
  const tri=repair?bytes(KURVI_SHELL,Int16Array):b.wide?bytes(b.tri,Int32Array):bytes(b.tri,Int16Array)
  if(tri.length%9)return false
  if(b.renderTri!==undefined||b.renderSource!==undefined)return false
  if(repair){
    b.top=52.39
    delete b.cuts
  }else if(b.cuts!==undefined){
    Object.assign(b,renderTriangles(tri,b.cuts,cx,cz))
    delete b.cuts
  }
  b.tri=tri
  return true
}
// Four bytes a point: the lattice index, then signed centimetres east and south.
function readShift(value:unknown):Shift|undefined {
  if(value===undefined)return
  if(typeof value!=='string')throw Error('Bad RC tile shift')
  const u=bytes(value),points=new Map<number,[number,number]>(),near=new Uint8Array(25*25)
  if(!u.length||u.length%4)throw Error('Bad RC tile shift')
  for(let i=0;i<u.length;i+=4){
    const n=u[i]+u[i+1]*256,x=(u[i+2]<<24>>24)*.01,z=(u[i+3]<<24>>24)*.01
    // Further than this, a point could leave the cells that the height lookup reads.
    if(n>=193**2||Math.max(Math.abs(x),Math.abs(z))>1)throw Error('Bad RC tile shift')
    points.set(n,[x,z])
    // The lookup below reads two points further than its own cell.
    const px=n%193,pz=(n-px)/193
    for(const a of [Math.max(0,px-2),Math.min(192,px+2)])for(const b of [Math.max(0,pz-2),Math.min(192,pz+2)])near[(a>>3)+25*(b>>3)]=1
  }
  return {points,near}
}
export function hydrate(tile:unknown):Tile {
  if(!record(tile)||tile.version!==1)throw Error('Expected RC format version 1')
  const {i,k,factor,walls,props,plants,buildings,edges}=tile
  if(!finite(i)||!finite(k)||!Number.isSafeInteger(i)||!Number.isSafeInteger(k)||
     (factor!==1&&factor!==3)||typeof tile.ground!=='string'||
     typeof tile.blocked!=='string'||(edges!==undefined&&(typeof edges!=='string'||!edges.length)))throw Error('Bad RC tile header')
  const dim=SIZE*factor+2
  const h=readElevations(tile.h,tile.hPlanes),ground=bytes(tile.ground),blocked=bytes(tile.blocked)
  if(ground.length!==dim**2||blocked.length!==Math.ceil(193**2/8))throw Error('Bad RC tile grid')
  delete tile.hPlanes
  delete tile.fineTerrain
  const shift=readShift(tile.shift)
  delete tile.shift
  if((walls!==undefined&&(!list(walls)||!walls.every(wall)))||
     !list(props)||!props.every(prop)||!list(plants)||!plants.every(plant)||
     !list(buildings)||!buildings.every((b):b is Building=>decodeBuilding(b,(i+.5)*SIZE,(k+.5)*SIZE)))throw Error('Bad RC tile features')
  const packed=edges?bytes(edges):undefined,edgePixels=decodeEdges({factor,edges:packed,ground})
  delete tile.edges
  const version:1=tile.version
  const hydrated=Object.assign(tile,{version,i,k,factor,h,ground,blocked,edgePixels,flights:readFlights(tile.steps,h,i,k),
    key:i+'_'+k,x:i*SIZE,z:k*SIZE,dim,buildings,props,plants},walls===undefined?{}:{walls},shift&&{shift},packed&&{edges:packed})
  return Object.assign(hydrated,{bedrock:fitBedrock(hydrated)})
}

export function elevation(h:ArrayLike<number>,x:number,z:number,width=193){
  const i=Math.floor(x),k=Math.floor(z),ux=x-i,uz=z-k
  const p=k*width+i,px=ux===0?0:1,pz=uz===0?0:width
  // Match the exact NE–SW diagonal emitted by ground/terrain.
  const a=h[p],b=h[p+px],c=h[p+pz],d=h[p+px+pz]
  return (ux+uz<=1?a+(b-a)*ux+(c-a)*uz:d+(c-d)*(1-ux)+(b-d)*(1-uz))*.01
}
/** The drawn height beside a wall, where the corners of the cells have moved. */
function shifted(h:ArrayLike<number>,{points,near}:Shift,x:number,z:number){
  if(!near[(x>>3)+25*(z>>3)])return elevation(h,x,z)
  const i=Math.min(191,Math.floor(x)),k=Math.min(191,Math.floor(z))
  let best=-Infinity,y=0
  const at=(a:number,b:number)=>{
    const n=b*193+a,m=points.get(n)
    return [a+(m?.[0]??0)-x,b+(m?.[1]??0)-z,h[n]] as const
  }
  for(let b=Math.max(0,k-1);b<=Math.min(191,k+1);b++)for(let a=Math.max(0,i-1);a<=Math.min(191,i+1);a++){
    const q=at(a+1,b),r=at(a,b+1)
    for(const p of [at(a,b),at(a+1,b+1)]){
      const u=q[0]*r[1]-r[0]*q[1],v=r[0]*p[1]-p[0]*r[1],w=p[0]*q[1]-q[0]*p[1],area=u+v+w
      if(Math.abs(area)<1e-9)continue
      const inside=Math.min(u/area,v/area,w/area)
      if(inside<=best)continue
      best=inside
      // Beside a tile edge the point can lie just past the last triangle.
      const f=Math.max(0,u/area),g=Math.max(0,v/area),e=Math.max(0,w/area)
      y=(f*p[2]+g*q[2]+e*r[2])/(f+g+e)*.01
    }
  }
  return y
}
export function localSurface(tile:Pick<Tile,"key"|"h"|"ground"|"blocked"|"dim"|"factor"|"x"|"z"|"shift">,x:number,z:number){
  const a=clamp(x-tile.x,0,192),b=clamp(z-tile.z,0,192)
  const cell=Math.round(a)+193*Math.round(b)
  const id=tile.ground[(1+Math.floor(b*tile.factor))*tile.dim+Math.floor(a*tile.factor)+1]
  return {x,z,y:tile.shift?shifted(tile.h,tile.shift,a,b):elevation(tile.h,a,b),id,blocked:!!(tile.blocked[cell>>3]&(1<<(cell&7))),tile:tile.key}
}

// Deck and platform hit tests use the same irregular swept samples as the meshes.
// The spatial index keeps walking O(nearby sections) even on the 1.2 km bridge.
// Short kerbs are centred on the Valmet openings (outer jambs span
// 24.97 m). Keep a continuous run down to street level even at H0813.
export const platformRamp=(length:number,flatLength=24.97)=>clamp((length-flatLength)/2,.6,2.3)
export const platformHeight=(s:number,length:number,flatLength?:number)=>.27-.285*(1-clamp(Math.min(s,length-s)/platformRamp(length,flatLength),0,1))

// Packed paving offsets from rail level across the Korkeasaari entrances.
// The east end of H0872 rises towards the pavement behind the platform.
export function platformProfile(d:Platform){
  const length=d.end-d.start
  if(d.code!=='H0872'&&d.code!=='H0873'){
    return {ramp:platformRamp(length,d.flatLength),split:length<34||d.flatLength!==undefined,
      cuts:[],height:(s:number)=>platformHeight(s,length,d.flatLength)}
  }
  const ramp=8.5
  // Cross-sections in metres [distance from track, start offset, end offset].
  const toe=d.code==='H0872'?[
    [3,-.039,-.034],[4,-.040,-.014],[4.5,-.040,.006],[5,-.044,.027],
    [5.5,-.049,.057],[6,-.058,.087],[6.35,-.065,.104],
  ]:[[6.35,-.038,-.033]]
  const cuts=toe.slice(0,-1).map(row=>row[0])
  function height(s:number,q:number){
    const distance=Math.min(s,length-s)
    if(distance>=ramp)return .27
    const end=s<length/2?1:2
    let y=toe[0][end]
    for(let i=1;i<toe.length&&q>toe[i-1][0];i++){
      const a=toe[i-1],b=toe[i]
      y=mix(a[end],b[end],Math.min(1,(q-a[0])/(b[0]-a[0])))
    }
    return mix(y,.27,Math.max(0,distance/ramp))
  }
  return {ramp,split:true,cuts,height}
}

// One post between the centre and forward vestibules, inside the rear kerb.
export const stopPostAlong=2.65
export const stopPostInset=.33
export function offset(p:readonly number[],side=0,rise=0):[number,number,number]{
  return [p[0]-p[4]*side,p[1]+rise,p[2]+p[3]*side]
}
export function pathPoint(a:readonly number[],b:readonly number[],t:number):Sample{
  return [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t),mix(a[4],b[4],t)]
}
export function project(x:number,z:number,a:readonly number[],b:readonly number[]){
  const u=x-a[0],v=z-a[2],dx=b[0]-a[0],dz=b[2]-a[2]
  const t=(u*dx+v*dz)/(dx*dx+dz*dz)
  return {t,lateral:(v*dx-u*dz)/Math.hypot(dx,dz)}
}
// Metres that a walker can step up.
const stepUp=.41
const bin=(x:number,z:number)=>Math.floor(x/32)+4096*Math.floor(z/32)
export function bridgeLevel([a,b,u,v,L,ya,yb,rise]:readonly number[],x:number,z:number){
  const t=clamp(((x-a)*u+(z-b)*v)/L,0,1)
  return mix(ya,yb,t)+4*t*(1-t)*rise
}

type Sample=[x:number,y:number,z:number,tx:number,tz:number]
export interface Bridge {
  way:string; kind:string; a:number; b:number; left:number; right:number
  points:Sample[]; pylon?:number
}
export interface Platform {
  track:string; code?:string; s?:number; side:number; width:number; start:number; end:number
  flatLength?:number
  points:Sample[]
}
export interface Crossing extends Mesh {
  way:string; meshLevels?:boolean; axis:number[]; outline:[number,number][]
  rim:number[][]; flanks?:number[][][]
}
/** A crossing and the box around it. */
interface Bounded {d:Crossing; x0:number; x1:number; z0:number; z1:number}
export interface LevelPaths {bridges:Bridge[]; platforms:Platform[]; crossings?:Crossing[]}
type Segment = {a:Sample; b:Sample; j:number; n:number; ds:number} &
  ({platform:true; obj:Platform; profile:ReturnType<typeof platformProfile>}|{platform:false; obj:Bridge})
type Section=(bridge:Bridge,s:number,lateral:number)=>{
  left:number; right:number; kind:string; blocked:boolean; y:number
}
type Position=Pick<WalkPoint,'x'|'y'|'z'>
export interface Deck extends WalkPoint {
  kind:string; id?:number|string; source?:string; object?:object; featureId?:string
  lateral?:number; s?:number
}
export interface Surface extends Deck {tile:string; missing?:boolean}
interface SurfaceProvider {surface(x:number,z:number,y:number):Deck|null|undefined}
export interface StreetSurface extends SurfaceProvider {
  advanceStreetLifts?(p:Position,dt:number):void
  canSave?(p:Position):boolean
}
export interface RailSurface extends StreetSurface {
  contact?(from:[number,number,number],x:number,z:number):number|false|undefined
  /** Whether a place lies within the walls of a lift. The floor below them looks free to surface(). */
  shaft?(x:number,z:number,y:number):boolean
  lift?(p:Position,apply?:boolean):{label:string}|undefined
  standing?(x:number,z:number):readonly Solid[]
}
interface FlatBarrier {blocks(x:number,z:number):boolean}
interface Barrier {blocks(x:number,z:number,y:number):boolean}
export interface GroundMeta {
  cells:string[]
  bounds?:[number,number,number,number]
  sea?:number
  materials?:string[]
}

// The route reader checks chainages. Check the distinct walking geometry here,
// before calculating bucket ranges from downloaded coordinates.
function samples(points:unknown):points is Sample[] {
  return list(points)&&points.length>=2&&points.every(p=>numbers(p)&&p.length===5&&coordinate(p[0])&&coordinate(p[2]))
}
// A half-width cannot cover more than half of a 4096-column level grid.
function width(value:unknown):value is number {
  return finite(value)&&value>=0&&value<4096*32/2
}
function bridge(value:unknown):value is Bridge {
  return record(value)&&!('track' in value)&&typeof value.way==='string'&&typeof value.kind==='string'&&
    finite(value.a)&&finite(value.b)&&width(value.left)&&width(value.right)&&
    (value.pylon===undefined||finite(value.pylon))&&samples(value.points)
}
function platform(value:unknown):value is Platform {
  return record(value)&&typeof value.track==='string'&&value.track.length>0&&
    (value.code===undefined||typeof value.code==='string')&&finite(value.side)&&(value.s===undefined||finite(value.s))&&
    width(value.width)&&finite(value.start)&&finite(value.end)&&samples(value.points)&&
    (value.flatLength===undefined||width(value.flatLength)&&value.flatLength>0&&value.flatLength+1.2<=value.end-value.start+1e-6)
}
function rim(value:unknown):value is number[][] {
  return list(value)&&value.every(p=>numbers(p)&&p.length===4)
}
function crossing(value:unknown):value is Crossing {
  return record(value)&&typeof value.way==='string'&&numbers(value.axis)&&value.axis.length===8&&value.axis[4]>0&&
    list(value.outline)&&value.outline.length>=3&&value.outline.every(p=>list(p)&&p.length===2&&coordinate(p[0])&&coordinate(p[1]))&&
    rim(value.rim)&&(value.flanks===undefined||list(value.flanks)&&value.flanks.every(rim))&&
    (value.meshLevels===undefined||typeof value.meshLevels==='boolean')&&
    list(value.faces)&&value.faces.every(f=>list(f)&&finite(f[0])&&typeof f[1]==='string'&&
      list(f[2])&&f[2].length%9===0&&f[2].every(coordinate))
}
export function levelPaths(value:unknown):value is LevelPaths {
  return record(value)&&list(value.bridges)&&value.bridges.every(bridge)&&
    list(value.platforms)&&value.platforms.every(platform)&&
    (value.crossings===undefined||list(value.crossings)&&value.crossings.every(crossing))
}
export function groundMeta(value:unknown):value is GroundMeta {
  return record(value)&&list(value.cells)&&value.cells.every(k=>typeof k==='string')&&
    (value.bounds===undefined||numbers(value.bounds)&&value.bounds.length===4)&&
    (value.sea===undefined||finite(value.sea))&&
    (value.materials===undefined||list(value.materials)&&value.materials.every(m=>typeof m==='string'))
}

function append<T>(map:Map<number,T[]>,key:number,item:T){
  const bucket=map.get(key)
  if(bucket)bucket.push(item)
  else map.set(key,[item])
}

export class Levels{
  lookup=new Map<number,Segment[]>()
  crossings=new Map<number,Bounded[]>()
  meshLevels=new Map<Crossing,ReturnType<typeof indexMesh>>()
  section?:Section
  constructor(paths:unknown,section?:Section){
    if(!levelPaths(paths))throw Error('Bad RC walking geometry')
    this.section=section
    for(const d of paths.crossings||[]){
      const xs=d.outline.map(p=>p[0]),zs=d.outline.map(p=>p[1])
      const x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs),row={d,x0,x1,z0,z1}
      for(let i=Math.floor(x0/32);i<=Math.floor(x1/32);i++)for(let k=Math.floor(z0/32);k<=Math.floor(z1/32);k++){
        const key=i+4096*k
        append(this.crossings,key,row)
      }
    }
    for(const obj of [...paths.bridges,...paths.platforms]){
      const platform='track' in obj
      const length=platform?obj.end-obj.start:obj.b-obj.a
      const n=obj.points.length-1
      const w=platform?obj.width+2:Math.max(obj.left,obj.right)+5
      const surface=platform?{platform:true,obj,profile:platformProfile(obj)} as const:{platform:false,obj} as const
      for(let j=0;j<n;j++){
        const a=obj.points[j],b=obj.points[j+1]
        const base={a,b,j,n,ds:length/n}
        const seg:Segment={...base,...surface}
        for(let i=Math.floor((a[0]-w-4)/32);i<=Math.floor((a[0]+w+4)/32);i++){
          for(let k=Math.floor((a[2]-w-4)/32);k<=Math.floor((a[2]+w+4)/32);k++){
            const key=i+4096*k
            append(this.lookup,key,seg)
          }
        }
      }
    }
  }

  // The regional street and station grounds share survey data. Only build
  // detailed collision buckets after a query enters the crossing outline.
  private deck(d:Crossing){
    const cached=this.meshLevels.get(d)
    if(cached)return cached
    const sample=indexMesh(d)
    if(this.meshLevels.size>=8){
      const oldest=this.meshLevels.keys().next()
      if(!oldest.done)this.meshLevels.delete(oldest.value)
    }
    this.meshLevels.set(d,sample)
    return sample
  }

  secondary(x:number,z:number,near=NaN){
    const list=this.crossings.get(bin(x,z))
    if(!list)return null
    // Where a stair starts above a low deck, both hold the place. People stand on the highest one they can step onto.
    let best:{d:Crossing,y:number,deck:ReturnType<ReturnType<typeof indexMesh>>}|undefined,miss=Infinity
    for(const {d,x0,x1,z0,z1} of list){
      // An outline can have hundreds of corners, and most walkers and cars near it are outside its box.
      if(x<x0||x>x1||z<z0||z>z1||!contains(x,z,d.outline))continue
      const deck=d.meshLevels?this.deck(d)(x,z,near):null
      if(d.meshLevels&&!deck)continue
      const y=deck?deck.y:bridgeLevel(d.axis,x,z)
      if(!Number.isFinite(near)){best={d,y,deck};break}
      if(Math.abs(y-near)>1.65)continue
      const above=y-near-stepUp,off=above>0?2+above:-above
      if(off>=miss)continue
      best={d,y,deck}
      miss=off
    }
    if(!best)return null
    const {d,y,deck}=best
    let blocked=false
    for(const rim of [d.rim,...d.flanks||[]])for(let i=1;i<rim.length;i++){
      const a=rim[i-1],b=rim[i]
      if(Math.abs(y-a[1])>1.25)continue
      if(!a[3]||Math.abs(x-a[0])>3||Math.abs(z-a[2])>3)continue
      const {t,lateral}=project(x,z,a,b)
      if(t>=-.02&&t<=1.02&&Math.abs(lateral)<.27){blocked=true;break}
    }
    return {x,z,y,blocked,id:deck?.material??19,featureId:deck?.featureId,kind:'bridge',object:d,source:d.way}
  }
  at(x:number,z:number,near=NaN){
    const segs=this.lookup.get(bin(x,z))
    if(!segs)return null
    let best=null,miss=Infinity
    for(const seg of segs){
      const {a,b,j,n,ds,obj,platform}=seg
      const {t,lateral}=project(x,z,a,b)
      const error=Math.abs(t-clamp(t,0,1))
      if(error>Math.min(.5,miss)||t<0&&j===0||t>1&&j===n-1)continue
      const s=(j+t)*ds
      let level
      if(platform){
        const q=lateral*obj.side
        if(q<1.35 || q>1.35+obj.width)continue
        const blocked=obj.width<2&&obj.s!==undefined&&
          (s+obj.start-obj.s-stopPostAlong)**2+(q-1.35-obj.width+stopPostInset)**2<(radius+.047)**2
        level={y:seg.profile.height(s,q),blocked,kind:'platform',id:16}
      }else{
        if(!this.section)throw Error("Bridge section required")
        level=this.section(obj,s,lateral)
        if(lateral< -level.left-.12||lateral>level.right+.12)continue
      }
      const y=mix(a[1],b[1],t)+level.y
      if(Number.isFinite(near)&&Math.abs(near-y)>1.65)continue
      if(error===miss&&best&&Math.abs(best.y-near)<Math.abs(y-near))continue
      best={...level,x,y,z,s,lateral,object:obj,source:platform?obj.code:obj.way}
      miss=error
    }
    return best
  }
}

export function contains(x:number,z:number,ring:readonly (readonly number[])[]){
  let inside=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside
}

export class Ground{
  meta:GroundMeta
  tiles=new Map<string,Tile>()
  levels:Levels
  keys:Set<string>
  declare terminus?:SurfaceProvider & FlatBarrier
  declare piers?:SurfaceProvider
  declare pasila?:SurfaceProvider
  declare rata?:RailSurface
  declare tapiola?:SurfaceProvider
  declare eastAccess?:SurfaceProvider
  declare passageSurface?:StreetSurface
  declare passageContact?:(from:[number,number,number],x:number,z:number)=>number|false|undefined
  declare tripla?:Barrier
  declare redi?:Barrier
  readonly junatie?:Junatie
  declare halli?:FlatBarrier
  declare southBlocks?: (x:number,z:number,y:number,deck:boolean)=>boolean
  readonly tunnel:ReturnType<typeof tunnelBarriers>
  constructor(meta:unknown,paths:unknown,section?:Section){
    if(!groundMeta(meta))throw Error('Bad RC ground metadata')
    this.meta=meta
    this.levels=new Levels(paths,section)
    this.junatie=readJunatie(paths)
    this.tunnel=tunnelBarriers(paths)
    this.keys=new Set(meta.cells)
  }
  /** Height of the bridge near a level. Unlike `surface`, it never builds a station just to ask. */
  bridge(x:number,z:number,y:number):number|undefined{
    return ((this.junatie&&junatieSurface(this.junatie,x,z,y))||this.levels.at(x,z,y)||
      this.pasila?.surface(x,z,y)||this.levels.secondary(x,z,y))?.y
  }
  surface(x:number,z:number,y=NaN):Surface {
    const key=cellKey(x,z)
    const deck=(this.tiles.has(key)&&this.passageSurface?.surface(x,z,y))||this.eastAccess?.surface(x,z,y)||this.tapiola?.surface(x,z,y)||(this.junatie&&junatieSurface(this.junatie,x,z,y))||this.terminus?.surface(x,z,y)||this.piers?.surface(x,z,y)||this.levels.at(x,z,y)||
      this.pasila?.surface(x,z,y)||this.rata?.surface(x,z,y)||this.levels.secondary(x,z,y)
    if(deck){
      const seen=this.tripla?.blocks(x,z,deck.y)||this.redi?.blocks(x,z,deck.y)||this.southBlocks?.(x,z,deck.y,true)
      return {...deck,tile:key,blocked:!!(deck.blocked||seen||this.tunnel(x,z,deck.y))}
    }
    const tile=this.tiles.get(key)
    if(!tile)return {x,z,y:-2,id:255,blocked:true,missing:this.keys.has(key),tile:key,kind:'water'}
    const p=localSurface(tile,x,z)
    if(tile.flights)p.y=tread(tile.flights,x,z)??p.y
    if(tile.walls)p.blocked=occupied(tile,x,z)
    if(this.tunnel(x,z,p.y)||this.southBlocks?.(x,z,p.y,false)||this.halli?.blocks(x,z)||this.terminus?.blocks(x,z)||
      this.redi?.blocks(x,z,p.y)||this.tripla?.blocks(x,z,p.y))p.blocked=true
    if(this.meta.sea===undefined||!this.meta.materials)throw Error('Missing RC ground materials')
    const wet=p.y<this.meta.sea+.048||p.id===255
    const street=teatteriSurface(yliopistoSurface({...p,kind:wet?'water':this.meta.materials[p.id],blocked:wet||p.blocked}))
    return ilmalaSurface(eduskuntaSurface(kallioSurface(tuomiokirkkoSurface(street))))
  }
  shaft(x:number,z:number,y:number){return this.rata?.shaft?.(x,z,y)??false}
  // Map probes require an exact move. Only steering may slide on contact.
  move(p:Position,dx:number,dz:number,slide=false){
    const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/maxStep))
    if(!Number.isFinite(count))return false
    dx/=count;dz/=count
    let {x,y,z}=p
    for(let i=0;i<count;i++){
      const authored=this.passageContact?.([x,y,z],x+dx,z+dz)??this.rata?.contact?.([x,y,z],x+dx,z+dz)
      if(authored===false)return false
      if(authored!==undefined){x+=dx;y=authored;z+=dz;continue}
      const tile=this.tiles.get(cellKey(x,z))
      let target=this.surface(x+dx,z+dz,y)
      // Independent decks and piers own their barriers on the selected level.
      if(tile?.walls&&!target.object&&target.kind!=='pier'){
        const q=sweep(tile,x,z,dx,dz,slide,y)
        if(!q)return false
        if(q.x!==target.x||q.z!==target.z)target=this.surface(q.x,q.z,y)
      }
      if(target.blocked||Math.abs(target.y-y)>.41||this.tunnel(x,z,y,target.x-x,target.z-z,target.y-y))return false
      x=target.x;y=target.y;z=target.z
    }
    p.x=x;p.z=z;p.y=y
    return true
  }
  spawn(x:number,z:number,radius=35){
    for(let i=0;i<radius*radius*8;i++){
      const a=i*2.39996323,r=Math.sqrt(i*.125)
      const p=this.surface(x+r*Math.cos(a),z+r*Math.sin(a))
      if(!p.blocked && p.kind!=='tracks'&&p.kind!=='track'&&p.kind!=='ballast')return {x:p.x,y:p.y,z:p.z}
    }
    return null
  }
  identify(x:number,z:number){
    const p=this.surface(x,z)
    const i=Math.floor(x/SIZE),k=Math.floor(z/SIZE)
    let nearest:{id:string; kind:string; base:number; height?:number}|undefined,dist=2.3
    for(let a=i-1;a<=i+1;a++)for(let b=k-1;b<=k+1;b++){
      const tile=this.tiles.get(a+'_'+b)
      if(!tile)continue
      for(const f of tile.buildings){
        if(f.rings.some(r=>contains(x,z,r[0])&&!r.slice(1).some(h=>contains(x,z,h))))return {...p,feature:f}
      }
      for(const [kind,u,y,v,,,id] of tile.props){
        const d=Math.hypot(x-u,z-v)
        if(d<dist){dist=d;nearest={id,kind,base:y}}
      }
      for(const [u,y,v,height,kind,seed,id] of tile.plants){
        const d=Math.hypot(x-u,z-v)
        if(d<dist&&height>1.5){dist=d;nearest={id:id??'seed '+seed,kind,base:y,height}}
      }
    }
    return {...p,feature:nearest}
  }
}
