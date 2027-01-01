import {BufferGeometry,Euler,Float32BufferAttribute,Matrix4,Mesh,Vector3} from 'three'
import {Fn,If,abs,attribute,dot,exp,float,floor,fract,length,max,min,mix,modelWorldMatrix,normalize,reflect,select,smoothstep,step,texture,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {initialLevel} from '../../render/levels.js'
import {profiles,WIDTH,HEIGHT,CELL,ROW,PPM,BASE,facingCab} from '../saloon/portraits.js'
import {lengths,seats} from '../valmet/interior.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {openSky} from '../../render/gpu/lit.js'
import {steady} from '../../render/gpu/nodes.js'
import {skyIn,streetSun,windowSun} from '../../render/rainlight/shaders.js'
import {CabMaterial,eye,place,skyLight,type F,type Opening,type V3} from './light.js'
import type {Point} from './kit.js'

// What a driver sees in glass of whatever is behind the cab. All of it is worked out from the ray alone, so the poles and the lamps of the
// saloon move against each other and the street runs past its windows, without a second picture of the city.

const one=float(1),night=skyLight.mul(openSky).oneMinus(),lamp=vec3(1,.86,.62)
const under=(edge:F,soft:F)=>smoothstep(soft.negate(),soft,edge)
/** The houses along the street at a place in metres of the city: grey fronts by day, a few lit windows at night. */
const houses=Fn(([at]:[Node<'vec3'>])=>{
  const u=vec2(at.x.add(at.z).div(2.9),at.y.sub(modelWorldMatrix.mul(vec4(0,0,0,1)).y).div(3.2)).toVar(),cell=floor(u).toVar(),q=fract(u).toVar()
  const window=smoothstep(.2,.26,q.x).mul(smoothstep(.8,.74,q.x)).mul(smoothstep(.25,.3,q.y)).mul(smoothstep(.8,.75,q.y)),wall=speck(floor(cell.xx.div(6))).mul(.3).add(.45)
  const day=vec3(skyIn).mul(.45).add(vec3(.3,.24,.17).mul(windowSun)).mul(mix(wall,float(.16),window)).mul(skyLight)
  return day.add(vec3(.02,.016,.012)).add(vec3(.55,.36,.17).mul(window).mul(step(.62,speck(cell))).mul(night))
})

const portraits=texture(profiles)
// One rider in alternate rows, projected on the same seat centres as the saloon.
const places=[1,6,14]

/** The saloon through the panes over the partition, from a place in the cab along a ray that leads backwards. Metres from the tip. */
export const saloonSeen=Fn(([from,way]:[V3,V3])=>{
  const d=way.add(step(vec3(0),way).mul(2).sub(1).mul(1e-4)).toVar(),wall=from.add(d.mul(float(1.68).sub(from.z).div(d.z.max(.05)))).toVar(),edge=float(.006)
  // Three panes with their posts between them.
  const glazing=under(wall.y.sub(1.98),edge).mul(smoothstep(2.93,2.72,wall.y)).mul(under(wall.x.add(1.03),edge)).mul(under(float(.565).sub(wall.x),edge)).mul(under(abs(wall.x.sub(.17)).sub(.02),edge)).toVar()
  const side=select(d.x.greaterThan(0),float(1.06),float(-1.06)).toVar(),across=side.sub(from.x).div(d.x).toVar()
  const up=select(d.y.greaterThan(0),float(2.97),float(.91)).sub(from.y).div(d.y).toVar(),end=float(13).sub(from.z).div(d.z.max(.05)).toVar()
  const far=min(across,min(up,end)).toVar(),q=from.add(d.mul(far)).toVar(),soft=far.mul(.0042).add(.003).toVar()
  const light=lamp.mul(night.mul(.8).add(.2)).add(vec3(skyIn).mul(openSky).mul(.45)).toVar(),room=vec3(.05,.052,.05).mul(light).toVar()
  If(far.equal(across),()=>{
    const beyond=from.add(d.mul(select(d.x.greaterThan(0),float(9),float(-9)).sub(from.x).div(d.x))).toVar(),post=abs(fract(q.z.div(1.484)).sub(.5)).mul(1.484)
    const pane=under(q.y.sub(1.66),soft).mul(under(float(2.6).sub(q.y),soft)).mul(under(post.sub(.05),soft))
    room.assign(mix(vec3(.4,.39,.33).mul(light).mul(q.y.sub(.9).mul(.3).add(.3)),houses(modelWorldMatrix.mul(vec4(beyond,1)).xyz),pane))
  }).ElseIf(far.equal(up),()=>{
    If(d.y.greaterThan(0),()=>{
      const tube=smoothstep(.13,.03,abs(q.x)).mul(under(abs(fract(q.z.div(1.36)).sub(.5)).mul(1.36).sub(.05),soft)),joint=under(abs(fract(q.z.div(1.36)).sub(.5)).mul(1.36).sub(.008),soft)
      room.assign(vec3(.46,.45,.39).mul(light).mul(joint.mul(.4).add(.6)).mul(exp(abs(q.x).mul(-.7))).add(lamp.mul(tube.mul(1.3).add(exp(abs(q.x).mul(-7)).mul(.3)))))
    }).Else(()=>{room.assign(vec3(.06,.062,.06).mul(light).add(lamp.mul(.1).mul(smoothstep(.4,0,abs(q.x)))))})
  })
  // The rails under the ceiling, then the seats and the poles from the farthest to the nearest.
  const rail=float(2.743).sub(from.y).div(d.y).toVar(),over=from.x.add(d.x.mul(rail)).toVar()
  room.assign(mix(room,vec3(.5).mul(light),step(0,rail).mul(step(rail,far)).mul(under(float(.019).sub(min(abs(over.add(.188)),abs(over.sub(.59)))),soft))))
  for(let k=4;k>=0;k--){
    const t=float(2.39+1.484*k).sub(from.z).div(d.z.max(.05)).toVar(),at=from.add(d.mul(t)).toVar(),wide=t.mul(.003).add(.002).toVar(),there=step(t,far).mul(step(0,t)).toVar()
    if(initialLevel.deep&&k<places.length){
      const seat=seats[places[k]],z=seat.localZ+lengths[0]/2
      const range=float(z).sub(from.z).div(d.z.max(.05)).toVar()
      const rider=from.add(d.mul(range)).toVar()
      // The pane over the cab partition only reveals shoulders and heads.
      // Lower each standing portrait by the height lost on sitting down.
      const u=rider.x.sub(seat.x).mul(PPM).add(CELL/2).clamp(.5,CELL-.5)
      const v=rider.y.sub(seat.floor+BASE-[.37,.37,.42][k]).mul(PPM).clamp(.5,ROW-.5)
      const ink=portraits.sample(vec2(u.add(facingCab[k]*CELL).div(WIDTH),v.add(ROW).div(HEIGHT))).level(float(0)).toVar()
      const mask=step(0,range).mul(step(range,far))
      room.assign(room.mul(ink.a.mul(mask).oneMinus()).add(ink.rgb.mul(light).mul(mask)))
    }
    // Two backs beside each other on the left, one on the right.
    const row=select(at.x.lessThan(0),abs(abs(at.x.add(.66)).sub(.215)),abs(at.x.sub(.83))).toVar(),back=under(float(.2).sub(row),wide).mul(under(float(1.96).sub(row.mul(row).mul(2.2)).sub(at.y),wide)).mul(there)
    room.assign(mix(room,vec3(.012,.1,.075).mul(light).mul(smoothstep(1.3,1.96,at.y).mul(.7).add(.3)),back))
    const pole=min(abs(at.x.add(.188)),abs(at.x.sub(.59))).toVar(),collar=under(float(.07).sub(abs(at.y.sub(2.13))),wide)
    room.assign(mix(room,mix(vec3(.42,.42,.4),vec3(.62,.3,.05),collar).mul(light),under(collar.mul(.012).add(.019).sub(pole),wide).mul(there)))
  }
  return room.mul(exp(max(0,q.z.sub(1.7)).mul(-.05))).mul(glazing).add(vec3(.35,.34,.29).mul(light).mul(.05).mul(glazing.oneMinus()))
})

/** The side of the tram and the street behind, in the mirror outside. */
const kerb=Fn(([from,d]:[V3,V3])=>{
  const t=float(1.15).sub(from.x).div(min(d.x,-.0001)).toVar(),at=from.add(d.mul(t)).toVar(),got=vec3(skyIn).mul(openSky).add(vec3(.5,.37,.23).mul(windowSun)).toVar()
  const ground=from.y.div(max(.0001,d.y.negate())).toVar(),lamps=vec3(.2,.13,.06).mul(night)
  const beyond=select(d.x.greaterThan(0),float(9).sub(from.x).div(max(d.x,.0001)),float(60)).min(60).toVar(),front=from.add(d.mul(beyond)).toVar()
  const air=vec3(skyIn).mul(1.4).mul(openSky),seen=mix(houses(modelWorldMatrix.mul(vec4(front,1)).xyz).mul(.5),air,smoothstep(14,14.5,front.y)).toVar()
  If(d.y.lessThan(0).and(ground.lessThan(beyond)),()=>{seen.assign(got.mul(grain(modelWorldMatrix.mul(vec4(from.add(d.mul(ground)),1)).xz.mul(.6)).mul(.03).add(.05)).add(lamps.mul(.35)))})
  If(d.x.lessThan(0).and(at.z.lessThan(24)).and(at.y.greaterThan(.3)).and(at.y.lessThan(3.1)),()=>{
    // The posts between the windows are lost in the row before they are finer than a pixel.
    const post=smoothstep(.06,.04,abs(fract(at.z.div(1.5)).sub(.5))).mul(smoothstep(5,2,at.z)),window=step(1.76,at.y).mul(step(at.y,2.75)).mul(post.oneMinus())
    const paint=select(at.y.greaterThan(1.71),vec3(.4,.23,.03),vec3(.008,.075,.042))
    seen.assign(mix(paint.mul(got.mul(.7).add(lamps)),vec3(.02,.024,.026).mul(got).add(lamp.mul(.5).mul(night)),window))
  })
  return seen
})

/** A mirror: its middle, how it leans and turns, half its size, and how much it curves, as the way its normal turns in a metre. */
export interface Looking {at:Point;tilt:number;turn:number;half:readonly [number,number];bulge:number}
const facing=varying(attribute<'vec3'>('normal','vec3'))
const looking=Fn(()=>{
  const n=normalize(facing).toVar(),view=normalize(place.sub(eye)).toVar(),ray=reflect(view,n).toVar(),seen=vec3(0).toVar()
  If(place.x.greaterThan(1.1),()=>{seen.assign(kerb(place,ray))}).Else(()=>{seen.assign(saloonSeen(place,ray))})
  return seen.mul(.82).add(vec3(skyIn).mul(openSky).mul(.012))
})
/** The glass of all mirrors of a cab, as one mesh. */
export function mirrors(opening:Opening,all:readonly Looking[]){
  const corners:number[]=[],normals:number[]=[],index:number[]=[],v=new Vector3(),n=32
  for(const {at,tilt,turn,half:[w,h],bulge} of all){
    const frame=new Matrix4().makeRotationFromEuler(new Euler(tilt,turn,0,'YXZ')).setPosition(...at),first=corners.length/3
    for(let i=0;i<=n;i++){
      const a=(i-1)*2*Math.PI/(n-1),c=Math.cos(a),s=Math.sin(a),x=i?w*Math.sign(c)*Math.abs(c)**.45:0,y=i?h*Math.sign(s)*Math.abs(s)**.45:0
      corners.push(...v.set(x,y,0).applyMatrix4(frame).toArray())
      normals.push(...v.set(x*bulge,y*bulge,1).transformDirection(frame).toArray())
      if(i>1)index.push(first,first+i-1,first+i)
    }
  }
  const geometry=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(corners,3)).setAttribute('normal',new Float32BufferAttribute(normals,3)).setIndex(index)
  const material=new CabMaterial(opening)
  material.colorNode=looking()
  const mesh=new Mesh(geometry,steady(material,streetSun.edition))
  mesh.name='Cab mirrors'
  return mesh
}
/** The driver in the windscreen at night, only just there: what a ray passes of the head and the shoulders, lit from below by the dials. X is how
 * much of the saloon they hide and YZW their own light. */
export function driverSeen(from:V3,ray:V3){
  const to=eye.sub(from).add(vec3(0,.02,.09)).toVar(),past=(down:number,size:V3)=>ray.mul(to.dot(ray).max(0)).sub(to).add(vec3(0,down,0)).div(size).toVar()
  const head=past(0,vec3(.085,.125,.11)),body=past(.4,vec3(.25,.24,.2)),inside=(e:V3)=>smoothstep(1.3,.8,length(e)).toVar()
  const lit=(e:V3)=>dot(normalize(e.sub(ray.mul(one.sub(dot(e,e)).max(0).sqrt()))),vec3(0,-.62,-.78)).max(0)
  const face=inside(head),coat=inside(body)
  return vec4(max(face,coat),mix(vec3(.012,.012,.017).mul(lit(body)).mul(coat),vec3(.13,.062,.03).mul(lit(head)).add(vec3(.006,.005,.004)),face))
}
