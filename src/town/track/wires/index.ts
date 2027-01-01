// The compiler owns all mast positions. Both tracks share each cross-span.
import {ConstantAlphaFactor,CustomBlending,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,OneFactor,OneMinusSrcAlphaFactor,SrcAlphaFactor,ZeroFactor,type BufferGeometry,type Material} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {abs,attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,cross,dot,float,length,max,mix,normalize,output,positionGeometry,positionViewDirection,screenSize,sign,sin,smoothstep,step,varying,vec3,vec4} from 'three/tsl'
import {rime} from '../../../render/frost.js'
import {THIN} from '../../../render/gpu/marks.js'
import {NEEDLES,frosts} from '../../../render/rime.js'
import {cleared,laden} from '../../../render/winter-day.js'
import {SNOW} from '../../../render/materials.js'
import {LitMaterial,RoundMaterial,type Light} from '../../../render/gpu/lit.js'
import {initialLevel,ultraShare} from '../../../render/levels.js'
import {plainPiece} from '../../../render/packed.js'
import {Batch,xyz,lerp3,type LinePose,type Point} from '../../../render/mesh.js'
import {finite,list,numbers,record} from '../../../core/rc.js'
import {lift} from './lift.js'

type Route={key:string,step:number,length:number,points:{readonly length:number},pose(s:number):LinePose}
type Routes=Readonly<Partial<Record<string,Route>>>
type XZ=Pick<LinePose,'x'|'z'>
type Clearance={height(p:LinePose):number,covered(p:LinePose):boolean}
type Anchors=[Point,Point]
type Pole={bases:Point[],median?:boolean,anchors?:Anchors,roof?:number}
type LegacyPole=Pole & ({s:number,reverse?:number|null}|{s?:null,reverse:number})
type Contact=[key:string,distance:number]
type NetworkPole=Pole & {contacts:Contact[]}
type SharedRun=[start:number,end:number,owner:string,ownerStart:number,ownerEnd:number]
type Shared=Record<string,SharedRun[]>
type PointAt=(key:string,s:number)=>Point
type PolePart=[pose:LinePose,contacts:Point[],pole:Pole]
// Ten thousands of wires hang in a city, so both rest as plain numbers in a row.
/** From x, y and z to x, y and z, with the two points of the survey, and whether a messenger wire runs above. */
const SEGMENT=9
/** Distance, x, y, z, and the point of the survey. */
const CURVE=5
type ContactMesh=Mesh<BufferGeometry,Material> & {userData:{dispose:()=>void}}
export type ContactEmit<Layer>=(mesh:ContactMesh|null,layer:Layer,mid:XZ,range:number)=>void
export type ContactDefer<Layer>=(mid:XZ,range:number,build:(emit:ContactEmit<Layer>)=>void)=>void

function rows<T>(value:unknown,read:(row:unknown)=>row is T):value is T[]{
  if(!list(value))return false
  for(const entry of value)if(!read(entry))return false
  return true
}
function base(value:unknown):value is Point{return numbers(value)&&value.length===3}
function poleRecord(value:unknown):value is Record<string,unknown>&Pole{
  return record(value)&&rows(value.bases,base)&&(value.median===undefined||typeof value.median==='boolean')
    &&(value.roof===undefined||finite(value.roof))
    &&(value.anchors===undefined||rows(value.anchors,base)&&value.anchors.length===2)
}
function legacyPole(value:unknown):value is LegacyPole{
  return poleRecord(value)&&(value.s==null?finite(value.reverse):
    finite(value.s)&&(value.reverse==null||finite(value.reverse)))
}
function contact(value:unknown):value is Contact{
  return list(value)&&typeof value[0]==='string'&&finite(value[1])
}
function networkPole(value:unknown):value is NetworkPole{
  return poleRecord(value)&&rows(value.contacts,contact)&&value.contacts.length>0
}
function sharedRun(value:unknown):value is SharedRun{
  return list(value)&&finite(value[0])&&finite(value[1])&&typeof value[2]==='string'&&finite(value[3])&&finite(value[4])
}
function shared(value:unknown):value is Shared{
  return record(value)&&Object.values(value).every(runs=>rows(runs,sharedRun))
}
function routeFor(routes:Routes,key:string){
  const route=routes[key]
  if(!route)throw new Error('Missing contact route '+key)
  return route
}
function batchMesh(batch:Batch,material:Material|undefined,name:string,shadow=false){
  if(!batch.i.length)return null
  return batch.mesh(material??new MeshBasicMaterial(),name,shadow)
}

const iron=0x323535,pole=0x546365,collar=0x87908c,glow=0xffe6ba
const level=([x,,z]:Point,y:number):Point=>[x,y,z]

// The common terminal track and the turnback use centred contact.
export function contactPoint(route:Pick<Route,'step'|'length'|'pose'>,i:number,clearances?:Pick<Clearance,'height'>|null){
  const s=i*route.step
  const wave=Math.min(1,Math.max(0,(Math.min(s,route.length-s)-115)/30))*.135*Math.sin(i*.085)
  const p=route.pose(s)
  return xyz(p,wave,clearances?.height(p)??5.5)
}

export function attachment(route:Pick<Route,'step'|'length'|'pose'|'points'>,s:number){
  const u=s/route.step
  const i=Math.floor(u/5)*5,j=Math.min(i+5,route.points.length-1)
  return lerp3(contactPoint(route,i),contactPoint(route,j),(u-i)/(j-i||1))
}

function mast(m:Batch,lamps:Batch,base:Point,pose:LinePose,top:number,median?:boolean){
  const [x,y,z]=base,p={...pose,x,y,z},h=top-y
  m.post(xyz(p,0,-.14),.143,h+.14,pole,.077,10)
  m.post(xyz(p,0,-.056),.18,.39,iron,.164)
  m.post(xyz(p,0,.325),.169,.05,collar)
  for(const a of [5.92,6.34,6.69,h-.21])m.post(xyz(p,0,a),.116,.074,collar)
  if(median)for(const sign of [-1,1]){
    m.beam(xyz(p,0,h-.37),xyz(p,sign*2.11,h+.05),.091,.10,pole)
    m.axis(p,sign*ARM,h+.034,0,.98,.134,.356,iron)
    lamps.axis(p,sign*ARM,h-.036,0,.793,.02,.271,glow)
  }
}

/** Metres of the lamp arms on a pole between the tracks, to each side. */
const ARM=2.19
const topOf=(contacts:Point[],median?:boolean)=>Math.max(...contacts.map(p=>p[1]))+.88+(median?3.28:1.08)
/** The heads of the lamps on such poles. */
const headsOf=([pose,contacts,{bases,median}]:PolePart):Point[]=>!median?[]:
  bases.flatMap(([x,y,z])=>[-ARM,ARM].map(side=>xyz({...pose,x,y,z},side,topOf(contacts,median)-y-.05)))

function suspension(m:Batch,lamps:Batch,span:Batch,pose:LinePose,contacts:Point[],{bases,median,anchors,roof}:Pole){
  if(roof!==undefined){
    for(const pt of contacts)if(roof>pt[1])m.beam(pt,level(pt,roof),.032,.032,iron)
    return
  }
  const y=Math.max(...contacts.map(p=>p[1]))+.88,top=topOf(contacts,median)
  for(const base of bases)mast(m,lamps,base,pose,anchors?anchors[0][1]+.12:top,median)
  // Hang from the actual straight span even where the tracks curve apart.
  const hang=(pt:Point,a:Point,b:Point)=>{
    const dx=b[0]-a[0],dz=b[2]-a[2]
    const t=((pt[0]-a[0])*dx+(pt[2]-a[2])*dz)/(dx*dx+dz*dz)
    const top=lerp3(a,b,t)
    // Where wires move, a hanger is one of them.
    if(moving&&span instanceof WireRibbons)span.wire(pt,top,.04,iron)
    else m.beam(pt,top,.032,.032,iron)
  }
  if(!anchors&&bases.length===2){
    const [a,b]=bases.map(p=>level(p,y))
    span.wire(a,b,.022,iron)
    for(const base of bases)span.wire(level(base,top-.12),lerp3(a,b,.5),.015,collar)
    for(const pt of contacts)hang(pt,a,b)
  }else if(!anchors&&bases.length===1){
    const [base]=bases
    const distance=(p:Point)=>Math.hypot(p[0]-base[0],p[2]-base[2])
    const far=contacts.reduce((a,b)=>distance(a)>distance(b)?a:b)
    for(const pt of median?contacts:[far]){
      const tip=level(pt,y)
      m.beam(level(base,y),tip,.077,.091,pole)
      m.beam(level(base,y+.94),tip,.043,.044,collar)
    }
    for(const pt of contacts)hang(pt,level(base,y),level(median?pt:far,y))
  }else{
    // Earlier cities have no measured ends.
    const centre=level(contacts[0],y)
    const ends=anchors??[xyz(pose,-24,8.05),xyz(pose,24,8.05)]
    for(const end of ends)span.wire(end,centre,.018,iron)
    for(const pt of contacts){
      const offset=(pt[2]-centre[2])*pose.tx-(pt[0]-centre[0])*pose.tz
      hang(pt,centre,ends[offset<0?0:1])
    }
  }
}

export function buildSupports<Layer>(routes:Routes,records:unknown,block:ContactEmit<Layer>,layer:Layer,
    finish?:Material,lights?:Material,network?:unknown,clearances?:Clearance|null,defer?:ContactDefer<Layer>|null,heads:Point[]=[]){
  const point=network?networkWires(routes,network,block,layer,clearances,defer):null
  // Resolve the shared contact points and collision bases once. Only the
  // expanded render meshes can leave the scene.
  function supports(mid:LinePose,parts:PolePart[]){
    if(!parts.length)return
    heads.push(...parts.flatMap(headsOf))
    function build(emit:ContactEmit<Layer>){
      const m=new Batch(),lamps=new Batch()
      const spans=initialLevel.compact?m:new WireRibbons()
      for(const part of parts)suspension(m,lamps,spans,...part)
      if(spans instanceof WireRibbons&&spans.i.length)emit(spans.finish('suspension wires'),layer,mid,472)
      emit(plainPiece(batchMesh(m,finish,'traction poles',true)),layer,mid,735)
      emit(plainPiece(batchMesh(lamps,lights,'pole lights')),layer,mid,580)
    }
    if(defer)defer(mid,735,build)
    else build(block)
  }
  const poleMap:Point[]=[]
  // Older RC files still load with running wire. Re-bake for audited supports.
  const legacy=records??[]
  if(!rows(legacy,legacyPole))throw new Error('Bad RC contact supports')
  function legacyPose(row:LegacyPole){
    return row.s==null?routeFor(routes,'12-1').pose(row.reverse):routeFor(routes,'12-0').pose(row.s)
  }
  for(let i=0;i<legacy.length;){
    const parts:PolePart[]=[],slice=legacy.slice(i,i+8)
    while((slice[slice.length-1].s==null)!==(slice[0].s==null))slice.pop()
    i+=slice.length
    const mid=legacyPose(slice[Math.floor(slice.length/2)])
    for(const row of slice){
      const {s,reverse,bases}=row,pose=legacyPose(row),points:Point[]=[]
      if(s!=null){
        const fwd=routeFor(routes,'12-0')
        points.push(point?point(fwd.key,s):attachment(fwd,s))
      }
      if(reverse!=null){
        const back=routeFor(routes,'12-1')
        const q=point?point(back.key,reverse):attachment(back,reverse)
        if(!point||!points.length||Math.hypot(points[0][0]-q[0],points[0][2]-q[2])>.25)points.push(q)
      }
      parts.push([pose,points,row])
      poleMap.push(...bases)
    }
    supports(mid,parts)
  }
  if(point){
    if(!record(network)||!rows(network.rows,networkPole))throw new Error('Bad RC contact network supports')
    const poles=network.rows
    // Group by physical position. A shared section may skip several kilometres.
    const poseOf=({contacts:[[key,s]]}:NetworkPole)=>routeFor(routes,key).pose(s)
    for(let i=0;i<poles.length;){
      const parts:PolePart[]=[],mid=poseOf(poles[i])
      while(i<poles.length){
        const row=poles[i],pose=poseOf(row)
        if(Math.hypot(pose.x-mid.x,pose.z-mid.z)>150)break
        if(clearances?.covered(pose)){i++;continue}
        const contacts=row.contacts.map(([key,s])=>point(key,s))
        parts.push([pose,contacts,row])
        poleMap.push(...row.bases)
        i++
      }
      supports(mid,parts)
    }
  }
  return poleMap
}

// A crossed pair of strips turns edge-on and vanishes between samples.
// Draw one ribbon normal to the sight line. The signed radius selects
// its edge. Its centre stays on the contact points of the pantograph.
// A real contact wire is 12 mm thick. A phone draws it wider, or it would be lost on the small screen.
const THICK=initialLevel.compact?1:.4
/** On High and Ultra trams move the wires. They bend only where a ribbon has a corner, so it gets one every so many metres. */
const moving=initialLevel.detail===2,PIECE=initialLevel.deep?3:5
/** The radius of the wire that carries the current. The shoes of the trams scrape it clean, so no frost stays on it. */
const CONTACT=.016
/** So much of the light of the sky does a cable keep. The light pass takes the rest from all that has a depth, and a far cable has none. */
const dimmed=({indirectDiffuse}:Light)=>{indirectDiffuse.mulAssign(.42)}
/** Metres from the eye within which a wire on Ultra leaves its depth and its mark. The rebuilt picture needs both to follow a wire that passes. Farther off
 * a wire hardly moves, and its ribbon is many times wider than the wire: the haze ended at that depth, and a bar without haze lay before the houses. */
const HELD=45
/** What a near wire leaves behind for the light pass and the rebuilt picture, after `wireMaterial` has drawn it. */
function heldMaterial(){
  const m=new MeshBasicNodeMaterial(),seen=wireMaterial(false,true)
  Object.assign(m,{side:DoubleSide,transparent:true,forceSinglePass:true,positionNode:seen.positionNode,outputNode:vec4(0),
    blending:CustomBlending,blendSrc:ZeroFactor,blendDst:OneFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:ConstantAlphaFactor,blendAlpha:THIN})
  seen.dispose()
  return m
}
/** `round` is for thick pale cables against the sky. Many of them lie behind each other, so they leave no depth and no mark, or the light
 * pass would take the bundle for a wall in the shade. A `held` one ends where a wire is too far off to leave them. */
function wireMaterial(round=false,held=false){
  const wire=attribute<'vec4'>('wire','vec4')
  const m=round?new RoundMaterial(normalize(varying(cameraViewMatrix.transformDirection(normalize(wire.xyz)))),dimmed):new LitMaterial()
  // A roll of snow stands on every wire that no tram scrapes. It is higher than wide, so it grows upwards. Where a wire is steep it falls off.
  const bears=step(.0005,abs(abs(wire.w).sub(CONTACT))),flat=smoothstep(.45,.8,length(wire.xz).div(max(length(wire.xyz),.0001)))
  const roll=cleared&&!round?laden.sub(.3).max(0).mul(.012).mul(bears).mul(flat).mul(sin(positionGeometry.x.mul(1.7).add(positionGeometry.z.mul(2.3))).mul(.3).add(.8)).toVar():undefined
  const hung=moving?positionGeometry.add(lift(positionGeometry)):positionGeometry,place=roll?hung.add(vec3(0,roll.mul(.5),0)).toVar():moving?hung.toVar():hung,sight=cameraPosition.sub(place)
  const across=cross(sight,wire.xyz)
  const depth=cameraViewMatrix.mul(vec4(sight,0)).z
  // Ultra finds the points between those it draws, so a wire is as fine there as the screen.
  const share=initialLevel.passes===3?ultraShare:1
  const pixel=max(.00001,depth.mul(2*share).div(screenSize.y.mul(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y)))
  const white=frosts()?rime.mul(step(.0005,abs(abs(wire.w).sub(CONTACT)))).toVar():float(0)
  const bare=abs(wire.w).mul(frosts()&&!round?white.mul(.15).add(1).mul(THICK):THICK),radius=roll?bare.add(roll.mul(.5)):bare,width=max(radius.div(pixel),1)
  const span=held?width.add(1).mul(step(length(sight),HELD)):width.add(1)
  m.side=DoubleSide
  m.vertexColors=true
  // Extend each edge by the filter radius. Interpolate the signed
  // distance in pixels so subpixel motion transfers coverage to the
  // adjacent pixel even when the centre line crosses a sample.
  m.transparent=true
  m.forceSinglePass=true
  // Ultra gets the depth of near wires from `heldMaterial`. High finds the shade of a point by its depth, and a thin line across the sky breaks into dots there.
  if(round||initialLevel.passes>=2){
    m.depthWrite=false
    Object.assign(m,{blending:CustomBlending,blendSrc:SrcAlphaFactor,blendDst:OneMinusSrcAlphaFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor})
  }
  m.positionNode=place.add(across.div(max(length(across),.00001)).mul(sign(wire.w)).mul(span.mul(pixel)))
  if(round){
    // What shows of a cable looks at the eye, but never along the cable.
    const way=normalize(wire.xyz),seen=normalize(sight).toVar()
    m.normalNode=normalize(varying(cameraViewMatrix.transformDirection(normalize(seen.sub(way.mul(dot(seen,way)))))))
  }else m.normalNode=positionViewDirection
  if(frosts()){
    m.vertexColors=false
    const iced=mix(attribute<'vec3'>('color','vec3'),NEEDLES,varying(white))
    if(roll){
      // The wire itself is the lowest part of what one sees.
      const up=varying(across.y.mul(sign(wire.w)).sign()),share=varying(roll.div(radius.mul(2)))
      m.colorNode=mix(iced,vec3(...SNOW),smoothstep(-.25,.25,up.mul(.5).add(.5).sub(share.oneMinus())).mul(smoothstep(0,.25,share)).mul(.75))
    }else m.colorNode=iced
  }
  const distance=abs(varying(sign(wire.w).mul(span)))
  const edge=distance.sub(varying(width))
  const coverage=smoothstep(-1,1,edge).oneMinus()
  // Fade fine spans by projected area. Leave room for contrast restoration in the temporal pass. A span
  // wider than that shows no sky through it, or it would turn pale blue at noon.
  const solid=initialLevel.compact?float(.72):mix(.8,1,smoothstep(.7,1.5,radius.div(pixel)))
  const opacity=varying(radius.div(pixel.mul(width)).mul(solid))
  m.outputNode=vec4(output.rgb,coverage.mul(opacity))
  return m
}
let holds:Material|undefined,ribbon:LitMaterial|undefined,sleeve:LitMaterial|undefined

export class WireRibbons extends Batch {
  private edges:number[]=[]
  override wire(a:Point,b:Point,r:number,colour:number){
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]
    if(x===0&&y===0&&z===0)return
    const n=moving?Math.max(1,Math.round(Math.hypot(x,z)/PIECE)):1
    let from=a
    for(let i=1;i<=n;i++){
      const to=i<n?lerp3(a,b,i/n):b
      this.quad(from,to,to,from,colour)
      this.edges.push(x,y,z,-r,x,y,z,-r,x,y,z,r,x,y,z,r)
      from=to
    }
  }
  private round=false
  /** A thick line, as wide as it is. A wire is drawn finer than its radius. */
  cable(a:Point,b:Point,r:number,colour:number){
    this.round=true
    this.wire(a,b,r/THICK,colour)
  }
  finish(name:string){
    const mesh=batchMesh(this,this.round?sleeve??=wireMaterial(true):ribbon??=wireMaterial(),name)
    mesh?.geometry.setAttribute('wire',new Float32BufferAttribute(this.edges,4))
    // The card makes a wire as wide as a point of the picture. In a map seen from above that is twenty metres, and the snow took wires for houses.
    if(mesh)mesh.userData.line=true
    if(mesh&&!this.round&&initialLevel.passes===3){
      const near=new Mesh(mesh.geometry,holds??=heldMaterial())
      near.name=name+', held'
      near.userData.line=true
      mesh.add(near)
    }
    return mesh
  }
}

// Keep queued wire batches independent of the temporary route lookup curves.
function wires<Layer>(mid:LinePose,segments:readonly number[],block:ContactEmit<Layer>,layer:Layer,defer?:ContactDefer<Layer>|null){
  if(!segments.length)return
  function build(emit:ContactEmit<Layer>){
    const lines=new WireRibbons()
    const high=([x,y,z]:Point,j:number):Point=>[x,y+.39+.16*Math.cos(j/37*Math.PI*2),z]
    for(let n=0;n<segments.length;n+=SEGMENT){
      const [ax,ay,az,bx,by,bz,i,j,messenger]=segments.slice(n,n+SEGMENT),a:Point=[ax,ay,az],b:Point=[bx,by,bz]
      lines.wire(a,b,CONTACT,0x393d3b)
      if(!messenger)continue
      const u=high(a,i)
      lines.wire(u,high(b,j),.012,iron)
      if(i%10===0)lines.wire(a,u,.008,pole)
    }
    emit(lines.finish('contact wire'),layer,mid,472)
  }
  if(defer)defer(mid,472,build)
  else build(block)
}

// The compiler stores distances, including fractional joins and reversed runs.
// Snap a branch to the owner's rendered chord, including its lateral stagger.
export function networkWires<Layer>(routes:Routes,network:unknown,block:ContactEmit<Layer>,layer:Layer,
    clearances?:Clearance|null,defer?:ContactDefer<Layer>|null):PointAt{
  if(!record(network)||!shared(network.shared))throw new Error('Bad RC shared contact lines')
  const runsByRoute=network.shared,curves=new Map<string,Float64Array>()
  function point(key:string,s:number):Point{
    for(const [a,b,owner,c,d] of runsByRoute[key]){
      if(a<=s&&s<=b)return point(owner,c+(s-a)/(b-a)*(d-c))
    }
    const curve=curves.get(key)
    if(!curve)throw new Error('Missing contact curve '+key)
    let lo=0,hi=curve.length/CURVE-1
    while(hi-lo>1){
      const mid=(lo+hi)>>1
      if(curve[mid*CURVE]<=s)lo=mid
      else hi=mid
    }
    const [from,ax,ay,az]=curve.subarray(lo*CURVE),[to,bx,by,bz]=curve.subarray(hi*CURVE)
    return lerp3([ax,ay,az],[bx,by,bz],(s-from)/(to-from))
  }
  // The compiler emits each owner before its shared branches, including empty runs.
  for(const [key,runs] of Object.entries(runsByRoute)){
    const route=routeFor(routes,key),n=route.points.length-1
    const edges=new Map<number,Point>()
    for(const [a,b,owner,c,d] of runs){
      edges.set(Math.round(a/route.step),point(owner,c))
      edges.set(Math.round(b/route.step),point(owner,d))
    }
    const indices=new Set([n,...edges.keys()])
    for(let i=0;i<n;i+=5)indices.add(i)
    const curve=new Float64Array(indices.size*CURVE)
    curves.set(key,curve)
    let segments:number[]=[],start=0,prev:{s:number,p:Point,i:number}|undefined
    for(const [row,i] of [...indices].sort((a,b)=>a-b).entries()){
      const s=i*route.step,p=edges.get(i)??contactPoint(route,i,clearances)
      curve.set([s,...p,i],row*CURVE)
      const last=prev
      prev={s,p,i}
      if(!last)continue
      const mid=(s+last.s)/2
      if(!runs.some(([a,b])=>a<=mid&&mid<=b)){
        segments.push(...last.p,...p,last.i,i,!clearances?.covered(route.pose(s))&&!clearances?.covered(route.pose(last.s))?1:0)
      }
      if(i-start>=185||i===n){
        wires(route.pose((start+i)*route.step/2),segments,block,layer,defer)
        segments=[]
        start=i
      }
    }
  }
  return point
}
