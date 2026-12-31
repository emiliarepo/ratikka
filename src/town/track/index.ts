import {initialLevel} from '../../render/levels.js'
import {packPiece} from '../../render/packed.js'
import {Float32BufferAttribute} from 'three'
import {grain,speck} from '../../render/gpu/grain.js'
import {seen} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {filmReflection} from '../../render/rainlight/shaders.js'
import {lying,MEAN,rutAt,scan,scanEdition,scanned,scanSlope,SLAB,SNOW,surfaceWater} from '../../render/materials.js'
import {abs,attribute,cameraPosition,cameraViewMatrix,If,cameraWorldMatrix,dFdx,dFdy,float,floor,fract,fwidth,Fn,length,normalView,normalize,positionWorld,property,sign,max,min,mix,normalWorldGeometry,sin,smoothstep,step,uv,vec2,vec3,vec4} from 'three/tsl'
import {createSharing,type Sharing} from '../../travel/sharing/index.js'
import {covered,contactHeight} from '../places/vallila/index.js'
import {kansiWires} from '../ground/decks/index.js'
import {lowRoofs} from './wires/low-roof.js'
import {attachment,buildSupports,contactPoint,type ContactEmit,type ContactDefer} from './wires/index.js'
import {railPair,railFinish} from './groove/index.js'
import {dress,glowHead,lampHead,painted} from '../../render/dress.js'
import {traced,tracesAt} from '../../render/traces.js'
import {clearedSnow,layCleared,snowedIn} from '../../render/cleared-snow.js'
import {cleared} from '../../render/winter-day.js'
import {rimed} from '../../render/rime.js'
import {lampLit} from '../../render/lamplight.js'
import {Batch,group,paint,type Ink} from '../../render/mesh.js'
import {clock,type Point,type Pose,type Route,type Routes} from '../../core/route.js'
import {kerbGranite,soiledFace} from '../ground/kerb.js'
import {platformProfile,pathPoint,stopPostAlong,offset,type Platform} from '../ground/spatial.js'
import {createStop,type StopOptions,type SignRow} from '../stops/index.js'
import type {Timetable} from '../../travel/service.js'
import type {Turn} from '../../travel/duties.js'
import type {Camera,Group} from 'three'
import type {Node} from 'three/webgpu'
import {freezeStaticSubtree,markNoShadowSubtree,markStaticLayer} from '../../render/gpu/still.js'

type XZ=Pick<Pose,'x'|'z'>
type TrackPlatform=Platform & {code:string; s:number; name:string}
type Sample=Platform['points'][number]
export type TrackPaths={
  platforms:TrackPlatform[]
  sharing?:Sharing|null
  turns?:Readonly<Record<string,Pick<Turn,'via'>>>
  contact?:unknown
  contactNetwork?:unknown
}
type Schedule=Pick<Timetable,'nextAt'> & Partial<Pick<Timetable,'platforms'>>
type Emit=ContactEmit<Group>
type TrackMesh=NonNullable<Parameters<Emit>[0]>
type Station={
  p:Pose; d:TrackPlatform; sign:StopOptions; origin:Pose; fixture:ReturnType<typeof createStop>|null; lastTick?:number; lastNight?:number
}
type TrackSection={route:Route; start:number; end:number; mid:Pose; breaks:number[]; mesh:TrackMesh|null; built:boolean}
type Resident={mesh:TrackMesh; range:number}
type Scenery={mid:XZ; range:number; build:(emit:Emit)=>void; items:Resident[]|null}
type Frame={weather:string;season:string;night:number;clock?:number;time:number;mains?:(x:number,z:number)=>number}

const iron=0x323535, wire=0x393d3b, pole=0x546365
const routeLamps=lampHead(0xffe0b0)
const wireFinish=!initialLevel.compact?dress(paint(),{colorNode:rimed(painted)}):paint()
let platform:ReturnType<typeof lampLit>|undefined
// Metres across and along the raised platform, following its bends.
// Outside the walking surface sample inside one slab. The warning strip
// uses the negative range -5 to -1 for four ribs across its width. The kerb stones lie below that: their top at -6.6 and metres across, their
// upright side at -7.5 and metres above the rails.
const pitch=uv().x
const strip=initialLevel.compact?step(pitch,-.5):step(abs(pitch.add(3)),2.2)
const kerb=initialLevel.compact?float(0):step(pitch,-6),front=initialLevel.compact?float(0):step(pitch,-7)
// Start alternate runs half a stone forward. Measure pixels and scan
// gradients before that jump, including on bends and at the ramp crest.
const slabs=vec2(pitch.max(-.2).div(.36),uv().y.div(.6))
// Kerb stones are about a metre long, and no two alike. Top and side are one stone.
const stones=uv().y.div(1.05)
const run=initialLevel.compact?slabs:mix(slabs,vec2(fract(pitch),stones.add(sin(stones.mul(2.3)).mul(.1))),kerb)
const paving=vec2(run.x,run.y.add(fract(floor(run.x.max(0)).mul(.5))))
const flank=fract(pitch).sub(.5)
const relief=flank.mul(11).clamp(-1,1).mul(float(1).sub(smoothstep(.115,.32,abs(flank))))
// Blend the two equally sized flanks to their mean before the spacing
// falls below three pixels. No separate strips can flicker over the slab.
const ribs=relief.mul(.58).mul(float(1).sub(smoothstep(.12,.34,fwidth(pitch))))
const edge=vec2(.5).sub(abs(fract(paving).sub(.5)))
const footprint=max(fwidth(run),vec2(.001))
const coverage=min(vec2(.044).div(footprint),vec2(1))
const seam=vec2(1).sub(smoothstep(vec2(.006),footprint.add(.022),edge)).mul(coverage)
const joint=max(seam.x,seam.y)
const lip=vec2(1).sub(smoothstep(vec2(.02),footprint.add(.052),edge))
// The aggregate runs across the kerb and ribs in world metres.
const slab=speck(floor(paving))
const metres=initialLevel.compact?positionWorld.xz:mix(positionWorld.xz,uv(),front)
const pixel=length(fwidth(metres))
const grit=grain(metres.mul(83)).sub(.5).mul(.78).mul(float(1).sub(smoothstep(.004,.016,pixel)))
const mottling=grain(metres.mul(7)).sub(.5)
const trampled=grain(metres.mul(1.7)).add(mottling.mul(.32))
// A row of darker granite sets off the pale ribbed stone. The long
// edges wear light where people cross the joints to board.
const border=smoothstep(-.1,0,pitch).mul(smoothstep(.98,1.02,run.x).oneMinus())
const tint=mix(vec3(1),vec3(.31,.36,.4),border)
const tone=mix(1,slab.mul(.51).add(.63),smoothstep(-.1,0,pitch))
const shade=initialLevel.compact?tone:mix(tone,slab.mul(.3).add(.8),kerb)
// Below the roof of the stop the slabs stay dry. Wind and shoes carry some water in, so the edge is uneven.
const roofed=initialLevel.compact?float(0):smoothstep(.68,.8,rutAt(positionWorld.xz).b.add(trampled.sub(.5).mul(.16)))
// Every slab dries in its own time, and its joints after it. Water closes the pores before it pools in the lower joints.
const late=initialLevel.compact?slab.mul(.3).add(trampled.mul(.25)).sub(joint.mul(.15)).add(.12):slab.mul(.17).add(trampled.mul(.34)).sub(joint.mul(.15)).add(.13)
const film=smoothstep(late.sub(.07),late.add(.07),surfaceWater).mul(roofed.oneMinus())
// At a flat angle the slab in front hides the water in a joint.
const open=smoothstep(.16,.6,normalize(cameraPosition.sub(positionWorld)).y)
/** Where rain stands: in the joints, between the ribs of the warning strip, and where slabs have sunk. Each slab sank by its own amount, so a
 * puddle often ends at a joint. It stays there after the rest has dried. */
const between=smoothstep(.2,.34,abs(flank))
const sunk=grain(metres.mul(.62)).mul(.62).add(slab.mul(.3)).add(mottling.mul(.05)).sub(surfaceWater.oneMinus().mul(.16))
const still=max(max(joint.mul(open).mul(.85),strip.mul(mix(between,.42,smoothstep(.12,.34,fwidth(pitch))))),smoothstep(.53,.6,sunk).mul(strip.oneMinus())).mul(film)
// A stone stays dark for long after its mirror has gone.
const soaking=initialLevel.compact?film.mul(slab.mul(.12).add(.37))
  :smoothstep(late.sub(.36),late,surfaceWater).mul(roofed.oneMinus()).mul(slab.mul(.08).add(.5)).add(still.mul(.2))
const pores=grit.mul(mix(1,.4,film)).add(mottling.mul(mix(.48,.34,film)))
const meniscus=film.mul(max(lip.x,lip.y)).mul(joint.oneMinus())
// Foot traffic darkens a broken path along the boarding edge, especially
// in the hollows that hold water. Leave the tactile strip unmarked.
const tread=smoothstep(.03,.38,pitch).mul(smoothstep(.44,1.27,pitch).oneMinus())
const dirt=tread.mul(trampled).mul(film.mul(.21).add(.41))
// Water and dirt from the street climb the foot of a kerb, and dry last.
const foot=front.mul(smoothstep(.01,.12,pitch.add(7.5).add(trampled.sub(.5).mul(.09))).oneMinus()).mul(surfaceWater.mul(.3).add(.3))
const soiled=initialLevel.compact?dirt:dirt.add(foot)
const face=shade.mul(soaking.oneMinus()).mul(pores.add(1)).mul(soiled.oneMinus())
const stone=attribute<'vec3'>('color','vec3').mul(tint).mul(face).mul(float(1).add(max(lip.x,lip.y).mul(.38)).sub(meniscus.mul(.47)).sub(joint.mul(initialLevel.compact?mix(1.09,.84,film):1.17)))
// A cleared walking strip follows the length of the platform. Keep
// its warning band visible and let snow settle into the slab joints.
const walk=uv().x.sub(.63).add(sin(uv().y.mul(.72)).mul(.09))
const drift=smoothstep(.17,.79,abs(walk).add(trampled.sub(.5).mul(.43))).mul(.58).add(.26)
/** On Ultra the platform is swept and sanded. What the plough leaves lies behind the people who wait and in the corners, and none falls below
 * the roof. */
const swept=property('float','platformSwept')
/** Which way trodden snow leans there, and how open it is to the sky. */
const trodden=property('vec2','platformTrodden'),hollows=property('float','platformHollows')
const cover=mix(.22,drift.add(joint.mul(.17)).sub(border.mul(.17)),smoothstep(-.1,0,pitch))

/** The street in the wet slabs. The front of the platform is wet too, but water runs off it. */
const wetSlabs=seen((sum,{indirectSpecular})=>{
  const wet=film.mul(cleared?swept:lying.oneMinus()).mul(smoothstep(.5,.9,normalWorldGeometry.y)).toVar()
  If(wet.greaterThan(.004),()=>{
    // No two slabs lie quite level, so each mirrors another part of the street.
    const lies=vec3(speck(floor(paving).add(7)).sub(.5),0,speck(floor(paving).add(53)).sub(.5)).mul(.05).mul(strip.oneMinus())
    const {image,share}=filmReflection(normalize(cameraWorldMatrix.mul(vec4(normalView,0)).xyz.add(lies)),still)
    // The street takes the place of the even sky that shines on dry stone. Neither reaches down into a joint at a flat angle.
    sum.subAssign(indirectSpecular.mul(wet))
    sum.assign(mix(sum,image,share.mul(wet).mul(joint.mul(open.oneMinus()).mul(.8).oneMinus())))
  })
})

/** On Ultra the stones along the edge are the granite of the street kerbs, and dirt lies on the slabs where people stand. */
function aged(colour:Node<'vec3'>){
  const own=speck(floor(paving).add(11)),coarse=(scale:number,by:number)=>vec3(grain(metres.mul(scale).add(by)),grain(metres.mul(scale).add(by+37)),.5)
  // Grains of three millimetres run together far off. Their mean stays.
  const clear=smoothstep(.0015,.006,pixel).oneMinus(),crystals=mix(vec3(.5),coarse(310,3),clear),clouds=mix(vec3(.5),coarse(88,71),smoothstep(.006,.022,pixel).oneMinus())
  const spots=grain(metres.mul(17)),granite=kerbGranite(own,own.mul(7.3).fract(),crystals,clouds)
  const up=pitch.add(7.5).div(.24).clamp(0,1),side=soiledFace(granite,up.mul(.24),spots,trampled)
  // Soles and bags polish the top a little and leave their dirt towards the joint behind it.
  const top=granite.mul(trampled.sub(.5).mul(.3).add(1))
  const stone=mix(top,side,front).mul(soaking.oneMinus()).mul(joint.mul(-.85).add(1)).mul(max(lip.x,lip.y).mul(joint.oneMinus()).mul(.12).add(1))
  const trodden=colour.mul(mix(1,spots.mul(.3).add(trampled.mul(.3)).add(.68),strip.oneMinus()))
  // Between the ribs lies what shoes carried there.
  const strips=colour.mul(relief.mul(.16).add(.92)).mul(trampled.sub(.5).mul(.34).add(1))
  return mix(mix(trodden,strips,strip),stone,kerb)
}

/** How much darker a wet sole left the stone. On a wet one nobody sees it. */
const soled=(wet:Node<'float'>)=>wet.mul(soaking.min(1).oneMinus()).mul(smoothstep(.6,.9,normalWorldGeometry.y)).mul(-.46).add(1)

function platformFinish(){
  const platform=lampLit({vertexColors:false},initialLevel.compact?undefined:cleared?light=>{
    light.indirectDiffuse.mulAssign(hollows)
    light.directDiffuse.mulAssign(hollows)
    wetSlabs(light)
  }:wetSlabs)
  // Beside worn granite, clean concrete looks like plaster. Its edge is the granite of the kerbs, SAWN in ground/stones.ts.
  const worn=initialLevel.passes===3?stone.mul(mix(vec3(.5,.465,.41),vec3(.235,.21,.205),kerb)):stone
  let concrete:Node<'vec3'>=worn
  // Recover the tangent frame from the slab UVs at each bend. The bevel
  // turns up towards the sky on the far edge and away on the near one.
  if(!initialLevel.compact){
    const dx=dFdx(run),dy=dFdy(run)
    let slope=sign(fract(paving).sub(.5)).mul(lip).mul(coverage)
    if(initialLevel.detail===2){
      // Keep the measured paving grid. Sample inside one of the 36 stones
      // already on the GPU so the scan does not draw a second joint.
      // The ribs still use world metres.
      const walk=max(smoothstep(-.1,0,uv().x),kerb)
      const grid=mix(metres.mul(1.7),paving,walk)
      const id=floor(grid),pick=floor(vec2(speck(id),speck(id.add(31))).mul(6))
      const at=pick.add(fract(grid).mul(.86).add(.07)).div(6)
      const linear=mix(metres.mul(1.7),run,walk)
      const x=dFdx(linear).mul(.86/6),y=dFdy(linear).mul(.86/6),layer=float(SLAB)
      const grain=scan(layer,at,x,y).rgb.div(MEAN)
      const use=scanned.mul(mix(.37,.88,walk))
      const aggregate=grain.dot(vec3(.24,.62,.14))
      const rim=float(1).sub(smoothstep(.03,footprint.x.max(footprint.y).add(.12),min(edge.x,edge.y)))
      const weathered=mix(vec3(aggregate),grain,.24).mul(.82).mul(float(1).sub(rim.mul(.27).mul(joint.oneMinus())))
      concrete=worn.mul(mix(vec3(1),weathered,use))
      slope=slope.add(scanSlope(layer,at,x,y).mul(use).mul(walk).mul(front.mul(1.4).add(1.35)))
      steady(platform,scanEdition)
    }
    const tilted=vec2(dx.dot(slope),dy.dot(slope)).div(max(footprint.x,footprint.y))
    const up=cameraViewMatrix.transformDirection(normalWorldGeometry)
    const stone=up.add(vec3(tilted,0).mul(.37).mul(cleared?swept:lying.oneMinus()))
    platform.normalNode=normalize(cleared?stone.add(cameraViewMatrix.mul(vec4(trodden.x,0,trodden.y,0)).xyz):stone)
    platform.roughnessNode=mix(slab.mul(.26).add(.55),joint.mul(.25).add(.34),film)
  }
  if(initialLevel.passes===3)concrete=aged(concrete)
  const finish=mix(concrete,vec3(...SNOW),lying.mul(cover).mul(abs(normalWorldGeometry.y)))
  platform.colorNode=cleared?Fn(()=>{
    // Who waits stands along the front. The map knows the feet that come up from the street, so what they press runs on over the edge of the slab.
    const p=positionWorld.xz,out=concrete.toVar(),feet=mix(.75,.02,smoothstep(1.3,2.5,pitch.add(trampled.sub(.5).mul(.9)))).max(rutAt(p).g)
    const found=clearedSnow({p,across:dFdx(p),down:dFdy(p),reach:length(cameraPosition.sub(positionWorld)),pavement:float(1),trodden:mix(.4,feet,smoothstep(-.1,0,pitch))})
    // A plough bares the edge. New snow hangs over it.
    const up=smoothstep(mix(.6,.2,snowedIn),mix(.9,.6,snowedIn),normalWorldGeometry.y)
    const {bare,slope,shade}=layCleared(out,found,lying.mul(roofed.oneMinus()).mul(up))
    trodden.assign(slope)
    hollows.assign(shade)
    swept.assign(bare)
    return out.mul(ribs.mul(strip).mul(bare).add(1)).mul(soled(found.wet.mul(bare)))
  })():traced?Fn(()=>{
    const p=positionWorld.xz
    return finish.mul(ribs.mul(strip).add(1)).mul(soled(tracesAt(p,dFdx(p),dFdy(p)).wet.mul(lying.mul(cover).oneMinus())))
  })():finish.mul(ribs.mul(strip).add(1))
  return platform
}

/** Metres of granite at either end of a platform. */
const THRESHOLD=.21
function platformMesh(d:TrackPlatform){
  const m=new Batch(),coords:number[]=[],rim:number[]=[],brow:number[]=[],n=d.points.length-1,L=d.end-d.start,{compact}=initialLevel
  const {ramp,split,cuts,height}=platformProfile(d)
  for(let i=0;i<n;++i){
    const a=d.points[i],b=d.points[i+1],lo=i*L/n,hi=(i+1)*L/n
    // Split a slab at the ramp crest so interpolation cannot lower the sill.
    if(!compact&&hi-lo>.4&&(i===0||i===n-1)){
      const at=i===0?THRESHOLD:L-THRESHOLD,mid=pathPoint(a,b,(at-lo)/(hi-lo))
      if(i===0){threshold(a,mid,lo,at);part(mid,b,at,hi,i)}
      else{part(a,mid,lo,at,i);threshold(mid,b,at,hi)}
    }else part(a,b,lo,hi,i)
  }
  function part(a:Sample,b:Sample,lo:number,hi:number,i:number){
    const knee=i<n/2?ramp:L-ramp
    if(split&&lo<knee&&knee<hi){
      const mid=pathPoint(a,b,(knee-lo)/(hi-lo))
      slab(a,mid,lo,knee,i)
      slab(mid,b,knee,hi,i)
    }else slab(a,b,lo,hi,i)
  }
  /** A course of granite across the platform closes its ramp towards the street, like the stone at the end of a real one. */
  function threshold(a:Sample,b:Sample,lo:number,hi:number){
    const at=(pt:Sample,s:number,r:number)=>offset(pt,(1.35+r)*d.side,height(s,1.35+r)),start=m.p.length/3,w=d.width
    const corners:[Sample,number,number][]=[[a,lo,0],[a,lo,w],[b,hi,w],[b,hi,0]]
    if(d.side<0)corners.reverse()
    const [p,q,r,s]=corners.map(([pt,along,side])=>at(pt,along,side))
    m.quad(p,q,r,s,0xcac8c2)
    while(coords.length<start*2)coords.push(-.2,.3)
    // Its joints run the other way: metres from the end lie across the stones, and metres across the platform along them.
    for(const [,along,side] of corners)coords.push(Math.min(along,L-along)-6.6,side)
    for(const [r,dy] of [[0,0],[w,0]]){
      const from=m.p.length/3,left=r===0===d.side>0
      const row:[Sample,number][]=left?[[a,lo],[b,hi]]:[[b,hi],[a,lo]],[[pa,sa],[pb,sb]]=row,h=height(sa,1.35+r)+dy,k=height(sb,1.35+r)+dy
      const low=(pt:Sample,y:number)=>offset(pt,(1.35+r)*d.side,y)
      m.quad(low(pa,h),low(pb,k),low(pb,-.22),low(pa,-.22),0xbcb7ae)
      while(coords.length<from*2)coords.push(-.2,.3)
      coords.push(h-7.5,sa,k-7.5,sb,-7.72,sb,-7.72,sa)
    }
  }
  function slab(a:Sample,b:Sample,lo:number,hi:number,i:number){
    const p=(pt:Sample,r:number,dy:number)=>offset(pt,(1.35+r)*d.side,dy)
    const ya=(r:number)=>height(lo,1.35+r),yb=(r:number)=>height(hi,1.35+r)
    // Keep the winding towards the sky on either side of the track.
    const face=(l:Point,r:Point,s:Point,t:Point,c:Ink)=>
      d.side>0?m.quad(l,r,s,t,c):m.quad(r,l,t,s,c)
    const band=(l:number,r:number,y0:number,y1:number,c:Ink,ribs=false)=>{
      const start=m.p.length/3
      face(p(a,l,ya(l)+y0),p(a,r,ya(r)+y1),p(b,r,yb(r)+y1),p(b,l,yb(l)+y0),c)
      const walk=l>=.56&&r<=d.width-.106
      const edge=compact||r>.21&&l<d.width-.106?-.2:r>.21?.106-d.width-6.6:-6.6
      const u=ribs?-5:walk?l-.56:edge<-1?edge+l:edge,v=ribs?-1:walk?r-.56:edge<-1?edge+r:edge
      const first=d.side>0?u:v,last=d.side>0?v:u
      while(coords.length<start*2)coords.push(-.2,.3)
      coords.push(first,lo,last,lo,last,hi,first,hi)
      if(y0===y1||ribs||r>.21&&l<d.width-.106)return
      const outer=y0<y1===d.side>0
      rim.push(start+(outer?0:1),start+(outer?3:2))
      brow.push(start+(outer?1:0),start+(outer?2:3))
    }
    const wall=(r:number,dy:number,c:Ink)=>{
      const start=m.p.length/3,tops:[Sample,number,number][]=[[a,ya(r)+dy,lo],[b,yb(r)+dy,hi]]
      if(d.side>0!==(r===0))tops.reverse()
      const [[from,h,s],[to,k,t]]=tops
      m.quad(p(from,r,h),p(to,r,k),p(to,r,-.22),p(from,r,-.22),c)
      if(compact)return
      while(coords.length<start*2)coords.push(-.2,.3)
      coords.push(h-7.5,s,k-7.5,t,-7.72,t,-7.72,s)
    }
    const w=d.width
    wall(0,-.027,compact?0x928780:0xbcb7ae)
    wall(w,-.013,compact?0x827a73:0xb4aea5)
    band(0,.033,-.027,0,0xcac8c2)
    band(.033,.21,0,0,i%3?0xe0dcd2:0xd9d5cf)
    band(.21,.231,0,0,0x756d62)
    if(i>1&&i<n-2){
      band(.231,.242,0,.006,0xaca99f)
      band(.242,.509,.006,.006,0xe2dfd7,true)
      band(.509,.52,.006,0,0xa7a49d)
    }else band(.231,.52,0,0,0xd1cfc7)
    band(.52,.56,0,0,0xb2aba0)
    const concrete=i%3?0xb5afa5:0xb8b3a8
    let left=.56
    if(lo<ramp||hi>L-ramp)for(const q of cuts){
      const right=q-1.35
      band(left,right,0,0,concrete)
      left=right
    }
    band(left,d.width-.106,0,0,concrete)
    band(d.width-.106,d.width,0,-.013,0xd2cfc4)
  }
  const mesh=m.mesh(platform??=platformFinish(),'island '+d.name)
  mesh?.geometry.setAttribute('uv',new Float32BufferAttribute(coords,2))
  // Shoes and ploughs wear the edge of a kerb round: it turns evenly from the side to the top.
  const normal=compact?undefined:mesh?.geometry.getAttribute('normal')
  if(normal){
    for(const i of rim){
      const x=normal.getX(i),z=normal.getZ(i),size=Math.hypot(x,z)
      normal.setXYZ(i,x/size,0,z/size)
    }
    for(const i of brow)normal.setXYZ(i,0,1,0)
  }
  return mesh
}

function nearestLine(route:Route){
  const grid=new Map<number,number[]>()
  const key=(x:number,z:number)=>Math.floor(x/16)+Math.floor(z/16)*8192
  for(let i=0;i<route.points.length;i+=3){
    const k=key(route.points.x(i),route.points.z(i))
    const bucket=grid.get(k)
    if(bucket)bucket.push(i)
    else grid.set(k,[i])
  }
  return (p:XZ)=>{
    const k=key(p.x,p.z)
    let best=23*23,at=-1
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      const q=grid.get(k+a+8192*b)
      if(!q)continue
      for(const i of q){
        const d=(route.points.x(i)-p.x)**2+(route.points.z(i)-p.z)**2
        if(d<best){best=d;at=i}
      }
    }
    if(at<0)return null
    return route.nearest(p.x,p.z,(at-6)*route.step,(at+6)*route.step)
  }
}
const lineOrder=new Intl.Collator('fi',{numeric:true})
function signRows(services:Route[]){
  const rows:SignRow[]=[]
  services.sort((a,b)=>lineOrder.compare(a.line??'',b.line??''))
  for(const {line,destination,destinationSV=''} of services){
    if(!line||!destination)continue
    const row=rows.find(r=>r.destination===destination&&r.destinationSV===destinationSV)
    if(!row)rows.push({lines:[line],destination,destinationSV})
    else if(!row.lines.includes(line))row.lines.push(line)
  }
  return rows
}

export function createTrack(routes:Routes,paths:TrackPaths,schedule:Schedule,{mobile=false}:{mobile?:boolean}={}){
  const finish=railFinish()
  const railLayer=group('rails'),wireLayer=group('overhead'),stops=group('platforms')
  for(const layer of [railLayer,wireLayer,stops])markStaticLayer(layer)
  markNoShadowSubtree(railLayer)
  const blocks:(Resident & XZ)[]=[],furniture:Station[]=[]
  const fwd=routes['12-0'],other=routes['12-1']
  const reverseNearest=nearestLine(fwd)
  const sharing=createSharing(paths.sharing)
  const k=kansiWires(paths),low=lowRoofs(paths)
  const clearances={
    covered:(p:XZ&{y:number})=>covered(p)||k.covered(p)||low.covered(p),
    height:(p:XZ&{y:number})=>Math.min(contactHeight(p),k.contactHeight(p),low.contactHeight(p))
  }
  const joins=new Map<string,Set<number>>()
  for(const {other,knots} of paths.sharing?.spans??[]){
    const stations=joins.get(other)??new Set<number>()
    joins.set(other,stations)
    stations.add(knots[0][1])
    stations.add(knots[knots.length-1][1])
  }
  const trams=Object.keys(routes).filter(key=>/^\d/.test(key))
  const block:Emit=(mesh,layer,p,range)=>{
    if(!mesh)return
    layer.add(mesh)
    freezeStaticSubtree(mesh)
    blocks.push({mesh,x:p.x,z:p.z,range})
  }
  // The RC centreline is authoritative even when a rail mesh isn't
  // resident. Overlapping lines keep the same exact ownership cuts.
  const sections:TrackSection[]=[]
  function rails(route:Route,start:number,end:number,breaks:readonly number[]){
    const steel=new Batch()
    const draws=(p:number)=>sharing.owner(route.key,p)
    const pair=(a:Pose,b:Pose,from:number,to:number)=>railPair(steel,a,b,from,to,use(from))
    // One line leaves the steel dull, and three or four keep it bright. Every eight metres is enough to find where they part.
    let looked=-1,polish=1
    const use=(s:number)=>{
      if(Math.floor(s/8)!==looked){
        looked=Math.floor(s/8)
        const lines=trams.filter(key=>key===route.key||sharing.map(route.key,key,s)!==null).length
        polish=Math.min(1,.05+.3*lines)
      }
      return polish
    }
    let cut=0
    let a=route.pose(start*route.step)
    for(let j=start+1;j<=end;++j){
      const to=j*route.step
      let from=to-route.step
      while(cut<breaks.length&&breaks[cut]<to){
        const s=breaks[cut++]
        if(s<=from+1e-6)continue
        const next=route.pose(s)
        if(draws((from+s)/2))pair(a,next,from,s)
        from=s
        a=next
      }
      const b=route.pose(to)
      if(draws((from+to)/2)&&(route!==other||(reverseNearest(a)?.distance??2)>.15))pair(a,b,from,to)
      a=b
    }
    return steel.mesh(finish.material,'railhead '+route.key)
  }
  for(const route of Object.values(routes)){
    if(route.vehicle==='sm5')continue
    const outbound=route===fwd
    const breaks=[...(joins.get(route.key)??[])].sort((a,b)=>a-b)
    const n=route.points.length-1
    for(let start=0;start<n;start+=185){
      const end=Math.min(n,start+185),lines=new Batch()
      const mid=route.pose((start+end)*.5*route.step)
      sections.push({route,start,end,mid,breaks,mesh:null,built:false})
      const step=5
      if(!paths.contactNetwork)for(let j=start;j<end;j+=step){
        const k=Math.min(end,j+step)
        const a=route.pose(j*route.step),b=route.pose(k*route.step)
        if(!outbound && (reverseNearest(a)?.distance??2)<.002 && (reverseNearest(b)?.distance??2)<.002)continue
        const u=contactPoint(route,j),v=contactPoint(route,k)
        lines.wire(u,v,.016,wire)
        if(!outbound?j<4900:j>1590){
          const high=([x,y,z]:Point,i:number):Point=>[x,y+.39+.16*Math.cos(i/37*Math.PI*2),z]
          lines.wire(high(u,j),high(v,k),.012,iron)
          if(j%10===0)lines.beam(u,high(u,j),.016,.016,pole)
        }
      }
      block(lines.mesh(wireFinish,'contact wire',initialLevel.detail===2),wireLayer,mid,340)
    }
  }
  // The wear map follows the same route ownership as the rail meshes, and in snow it runs on over bridges. A quarter metre is one texel in that map.
  function* trackBed(x:number,z:number,radius:number){
    for(const {route,start,end,mid} of sections){
      const reach=radius+route.step*(end-start)*.5
      if(Math.abs(mid.x-x)>reach||Math.abs(mid.z-z)>reach)continue
      for(let j=start;j<end;j++){
        const s=j*route.step
        if(route.beyond(s,x,z,radius*1.42+route.step))continue
        if(!sharing.owner(route.key,s+route.step*.5))continue
        const a=route.pose(s)
        if(Math.abs(a.x-x)>radius+route.step||Math.abs(a.z-z)>radius+route.step)continue
        yield {a,b:route.pose(s+route.step),s,bridge:route.bridgeRanges.some(span=>s<=span.b&&s+route.step>=span.a)}
      }
    }
  }
  function updateRails(x:number,z:number,until=Infinity){
    for(const row of sections){
      const distance=(row.mid.x-x)**2+(row.mid.z-z)**2
      if(row.built&&distance>600**2){
        row.mesh?.removeFromParent()
        row.mesh?.userData.dispose()
        row.mesh=null
        row.built=false
      }
      if(!row.built&&distance<430**2){
        if(performance.now()>=until)return
        row.mesh=rails(row.route,row.start,row.end,row.breaks)
        if(row.mesh){
          railLayer.add(row.mesh)
          freezeStaticSubtree(row.mesh)
        }
        row.built=true
      }
      if(row.mesh)row.mesh.visible=distance<340**2
    }
  }
  const via=paths.turns?.['12-0']?.via
  if(via?.length){
    const lines=new Batch(),lift=([x,y,z]:Point):Point=>[x,y+5.5,z]
    const points=via.map(lift)
    const ends:readonly [number,Route][]=[[0,fwd],[via.length-1,other]]
    for(const [i,route] of ends){
      const [x,,z]=via[i]
      points[i]=attachment(route,route.nearest(x,z).s)
    }
    for(let i=1;i<points.length;i++)lines.wire(points[i-1],points[i],.016,wire)
    const [x,,z]=via[0]
    const contact=lines.mesh(wireFinish,'turnback contact',initialLevel.detail===2)
    if(contact&&initialLevel.compact)packPiece(contact)
    block(contact,wireLayer,{x,z},472)
  }
  // These scene meshes share the same residency rules.
  const scenery:Scenery[]=[]
  const defer:ContactDefer<Group>=(mid,range,build)=>{
    scenery.push({mid,range,build,items:null})
  }
  /** The heads of the lamps on the poles of the wires. */
  const poleLamps:Point[]=[]
  const poleMap=buildSupports(routes,paths.contact,block,wireLayer,wireFinish,routeLamps,paths.contactNetwork,clearances,defer,poleLamps)
  function updateScenery(x:number,z:number,until=Infinity){
    for(const row of scenery){
      const distance=(row.mid.x-x)**2+(row.mid.z-z)**2
      if(row.items&&distance>(row.range+280)**2){
        for(const {mesh} of row.items){
          mesh.removeFromParent()
          mesh.userData.dispose()
        }
        row.items=null
      }
      if(!row.items&&distance<(row.range+92)**2){
        if(performance.now()>=until)return
        const items:Resident[]=[]
        row.items=items
        row.build((mesh,layer,_mid,range)=>{
          if(!mesh)return
          layer.add(mesh)
          freezeStaticSubtree(mesh)
          items.push({mesh,range})
        })
      }
      if(row.items)for(const {mesh,range} of row.items)mesh.visible=distance<range**2
    }
  }

  for(const d of paths.platforms){
    const r=routes[d.track],p=r.pose(d.s)
    const index=r.stops.findIndex(k=>k.code===d.code)
    const stop=r.stops[index]
    defer(p,360,emit=>emit(platformMesh(d),stops,p,360))
    const origin=r.pose(d.s+(d.width<2?stopPostAlong:0),d.side*1.35)
    // The platform track may be an empty extension or an arriving service.
    const services=schedule.platforms?.get(d.code)??[]
    const sign={
      name:d.name,nameSV:stop.name_sv,code:d.code,platform:stop.platform,side:d.side,
      width:d.width,rows:signRows(services.map(({key})=>routes[key])),
      scale:mobile?.5:1
    }
    furniture.push({p,d,sign,origin,fixture:null})
  }
  function ensureStop(row:Station){
    if(row.fixture)return row.fixture
    const {origin,sign}=row
    const fixture=row.fixture=createStop(sign)
    row.lastTick=undefined
    fixture.group.position.set(origin.x,origin.y+.27,origin.z)
    fixture.group.rotation.y+=-origin.bearing
    stops.add(fixture.group)
    freezeStaticSubtree(fixture.group)
    fixture.group.visible=false
    return fixture
  }
  let lastX=NaN,lastZ=NaN
  // While the Metro is still in the bore, build the same rail sections, wires
  // and stop signs a few at a time. The first open frame checks all distances.
  function prepare({x,z}:XZ,until:number){
    lastX=lastZ=NaN
    updateRails(x,z,until)
    if(performance.now()>=until)return
    updateScenery(x,z,until)
    for(const row of furniture)if(!row.fixture&&(row.p.x-x)**2+(row.p.z-z)**2<=235**2){
      if(performance.now()>=until)return
      ensureStop(row)
    }
  }
  function update(camera:Camera,ctx:Frame){
    const {x,z}=camera.position
    finish.update(ctx)
    // Whatever stands still is looked through once for each metre. A jump is longer than that.
    if(!((x-lastX)**2+(z-lastZ)**2<1)){
      lastX=x;lastZ=z
      updateRails(x,z)
      if(scenery.length)updateScenery(x,z)
      for(const b of blocks)b.mesh.visible=(b.x-x)**2+(b.z-z)**2<b.range*b.range
    }
    glowHead(routeLamps,ctx.night*2.5)
    // Load before signs enter view and keep a little margin on the way out.
    // The logical platform and timetable exist throughout the journey.
    for(const row of furniture){
      const {p,d}=row
      const distance=(p.x-x)**2+(p.z-z)**2
      if(distance>300**2&&row.fixture){
        row.fixture.group.removeFromParent()
        row.fixture.dispose()
        row.fixture=null
      }
      if(!row.fixture&&distance>235**2)continue
      const fixture=ensureStop(row)
      fixture.group.visible=distance<195**2
      if(!fixture.group.visible)continue
      const localTime=ctx.clock??ctx.time,power=ctx.mains?.(p.x,p.z)??1,night=ctx.night*power
      if(row.lastTick===undefined||Math.abs(localTime-row.lastTick)>=1||Math.abs(night-(row.lastNight??-1))>.01){
        row.lastTick=localTime
        row.lastNight=night
        const departures=schedule.nextAt(d.code,localTime,3,d.track).map(r=>({
          line:r.line,destination:r.destination,destinationSV:routes[r.key].destinationSV,minutes:r.minutes
        }))
        fixture.update({time:localTime,night,power,departures,clock:clock(localTime)})
      }
    }
  }
  return {railLayer,wireLayer,stops,blocks,furniture,poleMap,poleLamps,trackBed,update,prepare,clearances,ensureStop}
}
