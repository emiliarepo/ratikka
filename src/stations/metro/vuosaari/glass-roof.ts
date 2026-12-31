import {Mesh,MeshBasicMaterial,type Group} from 'three'
import {Fn,If,abs,dFdx,dFdy,cross,cameraPosition,dot,float,fract,fwidth,length,max,mix,normalize,positionLocal,positionWorld,select,sign,smoothstep,step,vec3,vec4,modelWorldMatrixInverse} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {dress,painted} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'
import {streetSun,sunReaches,tones,windowSun} from '../../../render/rainlight/shaders.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'
import {turned} from '../../parts/platforms/gleam.js'

type F=Node<'float'>
type V3=Node<'vec3'>

/** A glass roof over a platform, in metres. The bars that are built and the shadows on the floor both come from here. */
export interface GlassRoof {
  ridge:number;eave:number;reach:number
  /** Slanting beams across the platform, `pitch` apart and as wide and high as this. */
  beam:{pitch:number;wide:number;high:number}
  /** Tubes along the platform, and the thin bars that hold the panes. */
  tube:{pitch:number;wide:number}
  bar:{pitch:number;wide:number;/** How far apart the posts of the sides are. A bar runs down the roof between every two. */across:number}
  color:number;dark:number
  /** Round columns at these places along the platform and this far from its middle. */
  columns:{pitch:number;first:number;aside:number;radius:number;top:number}
  /** The long lamp housing over the edge of the platform. */
  lamps:{at:number;wide:number;height:number}
}

/** A tube between two points, lit from above. */
export function tube(b:Batch,p:Point,q:Point,radius:number,color:number,sides=6){
  const d=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],l=Math.hypot(...d)||1,[x,y,z]=d.map(v=>v/l)
  const flat=Math.hypot(x,z),u=flat>.01?[z/flat,0,-x/flat]:[1,0,0],v=[y*u[2]-z*u[1],z*u[0]-x*u[2],x*u[1]-y*u[0]]
  const corner=(from:Point,i:number):Point=>{
    const c=Math.cos(i*2*Math.PI/sides)*radius,s=Math.sin(i*2*Math.PI/sides)*radius
    return [from[0]+u[0]*c+v[0]*s,from[1]+u[1]*c+v[1]*s,from[2]+u[2]*c+v[2]*s]
  }
  const shade=(i:number)=>.78+.22*(u[1]*Math.cos(i*2*Math.PI/sides)+v[1]*Math.sin(i*2*Math.PI/sides))
  for(let i=0;i<sides;i++)b.quad(corner(p,i),corner(q,i),corner(q,i+1),corner(p,i+1),color,[shade(i),shade(i),shade(i+1),shade(i+1)])
}

/** The part of the roof from `a` to `b`. */
export function roofBay(solid:Batch,glass:Batch,roof:GlassRoof,a:number,b:number,truss:boolean){
  const {ridge,eave,reach,beam,tube:long,bar,color,dark}=roof,fall=(ridge-eave)/reach,at=(z:number)=>ridge-fall*Math.abs(z)
  for(const s of [-1,1]){
    glass.quad([a,ridge+.06,0],[b,ridge+.06,0],[b,eave+.06,s*reach],[a,eave+.06,s*reach],0xb8deef)
    for(let z=long.pitch;z<reach+.01;z+=long.pitch)tube(solid,[a,at(z)-.1,s*z],[b,at(z)-.1,s*z],long.wide/2,color)
    for(let z=bar.pitch;z<reach;z+=bar.pitch){
      const y=at(z)+.02
      solid.quad([a,y,s*z-bar.wide/2],[b,y,s*z-bar.wide/2],[b,y,s*z+bar.wide/2],[a,y,s*z+bar.wide/2],dark)
      solid.quad([a,y-.05,s*z],[b,y-.05,s*z],[b,y+.02,s*z],[a,y+.02,s*z],dark)
    }
    const middle=(a+b)/2
    solid.quad([middle-.02,ridge+.02,0],[middle+.02,ridge+.02,0],[middle+.02,eave+.02,s*reach],[middle-.02,eave+.02,s*reach],dark)
  }
  tube(solid,[a,ridge-.1,0],[b,ridge-.1,0],long.wide*.8,color)
  // The beams stand where the shadows have them: at every whole number of their distance.
  for(let k=Math.ceil(a/beam.pitch-1e-6);k*beam.pitch<b-1e-6;k++){
    const x=k*beam.pitch
    for(const s of [-1,1]){
      if(!truss){
        const w=beam.wide/2,low=(z:number)=>at(z)-.16-beam.high
        for(const side of [-1,1])solid.quad([x+side*.04,low(0),0],[x+side*.04,low(reach),s*reach],[x+side*.04,at(reach)-.16,s*reach],[x+side*.04,at(0)-.16,0],color,[.62,.62,.8,.8])
        for(const h of [low,(z:number)=>at(z)-.16])for(const lift of [0,.035])
          solid.quad([x-w,h(0)+lift,0],[x+w,h(0)+lift,0],[x+w,h(reach)+lift,s*reach],[x-w,h(reach)+lift,s*reach],color,lift?[1,1,1,1]:[.55,.55,.55,.55])
        continue
      }
      const {aside,top}=roof.columns,joint=(z:number):Point=>[x,at(z)-.2,s*z],low=(z:number):Point=>[x,top+.55+(z-aside)/(reach-aside)*(eave-top-.95),s*z]
      tube(solid,joint(0),joint(reach),beam.wide/2,color,8)
      tube(solid,low(aside),low(reach-.4),beam.wide*.36,color,8)
      const knots=[aside,3.2,4.8,6.4,8,9.6].map((z,i)=>i%2?joint(z):low(z))
      for(let i=1;i<knots.length;i++)tube(solid,knots[i-1],knots[i],.032,color,5)
      tube(solid,low(aside),joint(aside),.05,color)
      if(s>0)tube(solid,low(aside),[x,low(aside)[1],-aside],.06,color)
    }
  }
  if(!truss)solid.box((a+b)/2,roof.columns.top-.05,0,b-a,.3,.26,color)
  if(truss)for(const s of [-1,1]){
    const {aside,top}=roof.columns
    tube(solid,[a,top+.55,s*aside],[b,top+.55,s*aside],.075,color)
    tube(solid,[a,at(aside)-.25,s*aside],[b,at(aside)-.25,s*aside],.05,color)
    const m=(a+b)/2
    tube(solid,[a,top+.55,s*aside],[m,at(aside)-.25,s*aside],.03,color,5)
    tube(solid,[m,at(aside)-.25,s*aside],[b,top+.55,s*aside],.03,color,5)
  }
}

/** How much of the sun a row of bars holds back. Its edge is soft, as the sun is half a degree wide, and thin bars far up only dim it. */
const rows=(at:F,pitch:number,wide:number,soft:F)=>{
  const off=abs(fract(at.div(pitch).add(.5)).sub(.5)).mul(pitch),half=wide/2
  return smoothstep(float(half).sub(soft),float(half).add(soft),off).oneMinus().mul(float(wide).div(soft.mul(2)).min(1))
}

/** The share of the sun that reaches a place under the roof between `from` and `to`, past the beams, tubes and bars that are really there
 * and past the houses of the street. */
function falling(roof:GlassRoof,origin:Point,axis:readonly number[],[from,to]:readonly [number,number],facing:F|undefined){
  const {ridge,eave,reach,beam,tube:long,bar,columns:post,lamps}=roof,fall=(ridge-eave)/reach
  return Fn(()=>{
    const share=float(0).toVar(),pixel=length(fwidth(positionLocal)).toVar()
    const p=turned(axis,positionLocal.sub(vec3(...origin))).toVar(),way=turned(axis,tones.sunDir as unknown as V3).toVar()
    If(windowSun.greaterThan(.01).and(way.y.greaterThan(.03)).and(p.y.lessThan(eave-.3)),()=>{
      const up=(s:number)=>float(ridge).sub(p.y).sub(p.z.mul(fall*s)).div(max(way.y.add(way.z.mul(fall*s)),.01))
      const right=up(1).toVar(),t=mix(up(-1),right,step(0,p.z.add(way.z.mul(right)))).toVar()
      const hit=p.add(way.mul(t)).toVar()
      // A low sun comes in through the side. Posts stand there as well.
      const out=select(way.z.lessThan(0),-1,1).toVar(),side=out.mul(reach).sub(p.z).div(out.mul(abs(way.z).max(.001))).toVar(),low=step(reach,abs(hit.z)).toVar()
      const far=mix(t,side,low).toVar(),wall=p.add(way.mul(far)).toVar()
      const soft=far.mul(.0047).add(pixel.mul(.6)).add(.004).toVar()
      const beams=rows(wall.x,beam.pitch,beam.wide,soft)
      const above=beams.oneMinus().mul(rows(hit.z,long.pitch,long.wide,soft).oneMinus()).mul(rows(hit.z,bar.pitch,bar.wide,soft).oneMinus())
        .mul(rows(hit.x.add(bar.across/2),bar.across,.04,soft).oneMinus())
      const rail=(y:number,wide:number)=>smoothstep(float(wide/2).sub(soft),float(wide/2).add(soft),abs(wall.y.sub(y)))
      const beside=rows(wall.x,bar.across,.19,soft).oneMinus().mul(rail(1.46,.13)).mul(rail(3.86,.13)).mul(rail(2.37,.7)).mul(rail(5.44,.13)).mul(step(.1,wall.y))
      share.assign(mix(above,beside,low).mul(smoothstep(0,.2,wall.x.sub(from)).mul(smoothstep(0,.2,float(to).sub(wall.x)))))
      // The housing of the lamps throws the broadest shadow of all.
      const beamAt=float(lamps.height).sub(p.y).div(way.y)
      share.mulAssign(smoothstep(float(lamps.wide/2).sub(soft),float(lamps.wide/2).add(soft),abs(abs(p.z.add(way.z.mul(beamAt))).sub(lamps.at))).oneMinus().mul(step(0,beamAt)).oneMinus())
      const flat=length(way.xz).max(.001)
      for(const z of new Set([-post.aside,post.aside])){
        const run=float(z).sub(p.z).mul(way.z).add(0).div(way.z.mul(way.z).max(.0004)),x=p.x.add(way.x.mul(run)).sub(post.first)
        const off=abs(fract(x.div(post.pitch).add(.5)).sub(.5)).mul(post.pitch).mul(abs(way.z)).div(flat)
        share.mulAssign(smoothstep(float(post.radius).sub(.03),float(post.radius).add(.03),off).oneMinus().mul(step(post.radius*1.2,run.mul(flat))).mul(step(p.y.add(way.y.mul(run)),post.top)).oneMinus())
      }
      If(share.greaterThan(.004),()=>{
        share.mulAssign(sunReaches(positionWorld.add((tones.sunDir as unknown as V3).mul(far.add(1)))))
      })
      share.mulAssign(facing??way.y)
      share.mulAssign(windowSun)
    })
    return share
  })() as F
}

/** Let the sun in on whatever a group shows below its glass roof. What it does not reach is darker on a sunny day, as an eye and a camera see it. */
export function letSunIn(group:Group,roof:GlassRoof,world:(p:Point)=>Point,range:readonly [number,number]){
  const origin=world([0,0,0]),end=world([1,0,0]),far=Math.hypot(end[0]-origin[0],end[2]-origin[2]),axis=[(end[0]-origin[0])/far,(end[2]-origin[2])/far]
  const across=normalize(cross(dFdx(positionLocal),dFdy(positionLocal))),eye=modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz.sub(positionLocal)
  const front=across.mul(sign(dot(across,eye))),towards=dot(front,tones.sunDir as unknown as V3).clamp(0,1)
  const sun=falling(roof,origin,axis,range,towards),height=positionLocal.y.sub(origin[1])
  const watched:MeshBasicMaterial[]=[]
  for(const mesh of group.children){
    if(!(mesh instanceof Mesh&&mesh.material instanceof MeshBasicMaterial&&mesh.geometry.userData.stationPanels&&!mesh.material.transparent))continue
    const m=mesh.material,base=(m.colorNode as V3|undefined)??painted
    dress(m,{colorNode:Fn(()=>{
      const inside=smoothstep(roof.eave-.9,roof.eave-.4,height).oneMinus().mul(step(-1.4,height)).mul(windowSun),lit=sun.toVar()
      return base.mul(mix(vec3(1),vec3(.5,.54,.62).add(vec3(1.5,1.34,1.1).mul(lit.div(max(windowSun,.01)))),inside))
    })() as V3})
    watched.push(m)
  }
  /** The light of the lamps is put over this later, and must keep looking at the map of the sun. */
  return ()=>{for(const m of watched)steady(m,streetSun.edition)}
}

const white=0xe9e9e4
export const vuosaariRoof=(span:number,half:number):GlassRoof=>({ridge:7.2,eave:5.5,reach:10,beam:{pitch:span,wide:.17,high:.17},tube:{pitch:1.25,wide:.1},bar:{pitch:.625,wide:.045,across:span},
  color:white,dark:0x6d7477,columns:{pitch:span*3,first:0,aside:1.3,radius:.19,top:3.7},lamps:{at:half,wide:.56,height:4.1}})
export const rastilaRoof=(span:number,half:number):GlassRoof=>({ridge:6.4,eave:5.7,reach:10,beam:{pitch:span*2,wide:.3,high:.62},tube:{pitch:2.5,wide:.09},bar:{pitch:.834,wide:.05,across:span},
  color:0x46444a,dark:0x33363a,columns:{pitch:span*3,first:span*.5,aside:0,radius:.17,top:5.2},lamps:{at:half,wide:.56,height:4.1}})
