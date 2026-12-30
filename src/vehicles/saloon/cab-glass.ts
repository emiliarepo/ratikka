import {Vector4} from 'three'
import {Break,Fn,If,Loop,abs,cameraPosition,cameraWorldMatrix,clamp,distance,dot,exp,float,fract,length,max,min,mix,modelWorldMatrix,normalView,normalize,positionWorld,reflect,select,sign,smoothstep,step,uniform,varying,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Object3D,Vector3} from 'three'
import {openSky} from '../../render/gpu/lit.js'
import {speckle} from '../../render/optics/space.js'
import {initialLevel} from '../../render/levels.js'
import {vehicleView} from '../../render/rainlight/fronts.js'
import {truly} from '../../render/rainlight/lacquer.js'
import {skyIn,skyAt,tones,windowSun} from '../../render/rainlight/shaders.js'
import {place,sight} from './glass.js'

// What the street sees of a cab: dark glass that mirrors it, and behind that the driver at the desk. The figure is worked
// out where a ray from the eye meets it, so no vehicle carries a body, and nobody meets it from inside the cab.
type F=Node<'float'>
type V3=Node<'vec3'>
type At=readonly [x:number,y:number,z:number]
const one=float(1)

/** The cab in a car body: where the eye of its driver is, with x to the driver's right, and heights over the rail of its desk and of the top of its glass. */
export interface CabOf {eye:Pick<Vector3,'x'|'y'|'z'>;desk:number;top:number;/** Tells the drivers apart. */crew:number}
/** Give a car body a cab. The sign of `eye.z` is the end that it is at. Returns how to say whether somebody drives from there. */
export function cabIn(body:Object3D,{eye,desk,top,crew}:CabOf,manned=true){
  const seat=new Vector4(eye.x,eye.y,eye.z,0),room=new Vector4(desk-eye.y,top-eye.y,crew,0)
  const drive=(on:boolean)=>{seat.w=on?1:.5}
  drive(manned)
  Object.assign(body.userData,{cabSeat:seat,cabRoom:room})
  return drive
}
// The fourth number of a new Vector4 is one, and here that is a driver.
const nobody=new Vector4(0,0,0,0)
/** The seat or the room of the cab in the body around a pane, or zeros where it has none. */
export const cabAround=(name:'cabSeat'|'cabRoom',pane?:Object3D|null)=>{
  const value:unknown=pane?.parent?.userData[name]
  return value instanceof Vector4?value:nobody
}
const own=(name:'cabSeat'|'cabRoom')=>uniform(new Vector4(0,0,0,0),'vec4').onObjectUpdate(({object})=>cabAround(name,object))
const seat=own('cabSeat'),room=own('cabRoom')
const ahead=sign(seat.z).negate()
/** From the eye of the driver, who looks along -z at either end. */
const seated=(way:V3)=>vec3(way.x.mul(ahead),way.y,way.z.mul(ahead))
const here=varying(seated(place).sub(vec3(seat.x,seat.y,abs(seat.z).negate())))
const eye=varying(here.sub(seated(sight)))
/** Whether this pane belongs to a cab, in front of the shoulders of its driver, and the eye is out in the street. */
const cabPane=seat.w.greaterThan(.1).and(here.z.lessThan(.3)).and(eye.z.lessThan(-1.15).or(abs(eye.x.add(seat.x)).greaterThan(1.3)).or(eye.y.greaterThan(1.3)))

const limb=(p:V3,[x,y,z]:At,to:At,r:number)=>{
  const along=[to[0]-x,to[1]-y,to[2]-z] as const,from=p.sub(vec3(x,y,z)).toVar()
  const t=dot(from,vec3(...along)).div(along.reduce((sum,v)=>sum+v*v,0)).clamp(0,1)
  return length(from.sub(vec3(...along).mul(t))).sub(r)
}
const egg=(p:V3,at:At,[a,b,c]:At)=>{
  const from=p.sub(vec3(...at)).toVar(),k=length(from.div(vec3(a,b,c))).toVar()
  return k.mul(k.sub(1)).div(max(length(from.div(vec3(a*a,b*b,c*c))),1e-4))
}
const cushion=(p:V3,at:At,half:At,r:number)=>{
  const q=abs(p.sub(vec3(...at))).sub(vec3(half[0]-r,half[1]-r,half[2]-r)).toVar()
  return length(max(q,0)).add(min(max(q.x,max(q.y,q.z)),0)).sub(r)
}
const melt=(a:F,b:F,k:number)=>{
  const h=max(float(k).sub(abs(a.sub(b))),0).div(k).toVar()
  return min(a,b).sub(h.mul(h).mul(k/4))
}
/** The head is bent so far that the eyes rest on the street some way ahead: this turns a point back to the upright head that the shapes describe. */
const BENT=.2
const upright=(p:V3)=>{
  const y=p.y.add(.1),z=p.z.sub(.1),[s,c]=[Math.sin(BENT),Math.cos(BENT)]
  return mix(p,vec3(p.x,y.mul(c).sub(z.mul(s)).sub(.1),y.mul(s).add(z.mul(c)).add(.1)),smoothstep(-.2,-.08,p.y))
}
const longHair=step(.5,fract(room.z.mul(.5)))
/** How far a point is from the driver, and from the seat. */
const figure=Fn(([p]:[V3])=>{
  // The hand on the lever reaches further than the other one.
  const m=vec3(abs(p.x),p.y,p.z.add(step(0,p.x).mul(.09).mul(smoothstep(-.56,-.42,p.y).oneMinus()).mul(smoothstep(-.1,.05,p.z).oneMinus()))).toVar()
  const h=upright(m).toVar()
  const skull=melt(egg(h,[0,.035,.1],[.078,.098,.1]),egg(h,[0,-.05,.066],[.058,.078,.066]),.05)
  const head=melt(min(min(melt(skull,limb(h,[0,0,.012],[0,-.034,-.012],.0105),.02),egg(h,[.079,-.012,.1],[.011,.03,.02])),
    egg(h,[0,-.07,.135],[.088,.13,.065]).add(longHair.oneMinus())),limb(m,[0,-.09,.105],[0,-.22,.125],.053),.03)
  const arm=melt(limb(m,[.195,-.3,.125],[.265,-.55,.05],.052),limb(m,[.265,-.55,.05],[.2,-.53,-.27],.043),.04)
  const jacket=melt(melt(egg(m,[0,-.53,.125],[.205,.36,.125]),limb(m,[0,-.24,.125],[.155,-.285,.13],.068),.09),arm,.035)
  const body=min(min(head,jacket),egg(m,[.19,-.53,-.34],[.04,.028,.07])).add(step(.75,seat.w).oneMinus().mul(9))
  const chair=min(cushion(p,[0,-.42,.29],[.24,.36,.05],.05),cushion(p,[0,.03,.27],[.13,.1,.04],.04))
  return vec3(min(body,chair),body,chair)
})
/** The colours of the driver, by where on the body a point is. */
const clothes=(at:V3)=>{
  const p=upright(at).toVar()
  const crew=room.z,x=abs(p.x).toVar(),{y,z}=p,front=smoothstep(.09,.1,z).oneMinus().toVar()
  const shade=fract(crew.mul(.381)),dark=step(.8,shade)
  const skin=mix(mix(vec3(.5,.3,.21),vec3(.45,.26,.17),step(.4,shade)),vec3(.19,.1,.06),dark)
  const hue=fract(crew.mul(.618)),hair=mix(mix(mix(vec3(.035,.02,.012),vec3(.09,.045,.02),step(.35,hue)),vec3(.31,.19,.09),step(.6,hue)),vec3(.22,.21,.2),step(.85,hue))
  const shirt=smoothstep(0,.006,y.add(.25).mul(.42).add(.028).sub(x)).mul(smoothstep(-.345,-.33,y)).mul(front).toVar()
  const cloth=mix(vec3(.015,.022,.046).mul(smoothstep(.002,.006,x).oneMinus().mul(front).mul(-.6).add(1)),vec3(.3,.37,.45),shirt)
  const spot=(u:F,v:F)=>exp(u.mul(u).add(v.mul(v)).negate()),line=(u:F,v:F)=>{
    const d=u.mul(u).add(v.mul(v)).toVar()
    return exp(d.mul(d).negate())
  }
  const eye=x.sub(.032).toVar(),mouth=line(x.div(.024),y.add(.076).div(.0045)).mul(front).toVar()
  const features=spot(eye.div(.017),y.sub(.004).div(.012)).mul(-.45).add(1).mul(line(eye.div(.009),y.sub(.002).div(.005)).mul(-.8).add(1))
    .mul(line(eye.sub(.002).div(.018),y.sub(.024).sub(eye.mul(.1)).div(.0045)).mul(-.65).add(1)).mul(mouth.mul(-.4).add(1))
  const beard=step(.7,fract(crew.mul(.273))).mul(longHair.oneMinus()).mul(smoothstep(-.06,-.045,y.add(x.mul(.35))).oneMinus()).mul(smoothstep(-.135,-.12,y)).mul(mouth.oneMinus())
  const ear=smoothstep(.079,.083,x).mul(smoothstep(.02,.04,abs(y.add(.012))).oneMinus()).mul(longHair.oneMinus())
  const crown=smoothstep(0,.012,y.sub(.066).add(z.mul(1.25))).mul(smoothstep(longHair.mul(-.05).sub(.15),longHair.mul(-.05).sub(.14),y)).mul(ear.oneMinus())
  const face=mix(skin.mul(mix(one,features,front)),mix(hair,vec3(.02,.014,.01),dark),max(crown,beard))
  // The collar stands higher at the nape than under the chin.
  const bare=smoothstep(.1,.105,x).oneMinus().mul(smoothstep(-.168,-.162,y.sub(z.sub(.1).mul(.5)))).toVar()
  return mix(mix(cloth,face,bare),skin,smoothstep(-.285,-.27,z).oneMinus().mul(smoothstep(-.45,-.4,y).oneMinus()))
}

const STEPS=18,FAR=110
const sunward=varying(seated(vec4(tones.sunDir,0).mul(modelWorldMatrix).xyz))
/** The cab along the way from the eye. `day` is what falls on the pane from outside, and `lamp` the light of the saloon.
 * `alone` takes how much of the driver shows there, where the walls and the seat of the cab are real. */
const cabBehind=(day:V3,lamp:V3,alone?:ReturnType<F['toVar']>)=>Fn(()=>{
  const d=normalize(seated(sight)).toVar(),[desk,top]=[room.x,room.y]
  d.addAssign(step(vec3(0),d).mul(2).sub(1).mul(1e-4))
  const from=here.toVar()
  // The walls. Through the side windows one sees the street again.
  const side=select(d.x.greaterThan(0),float(1.12),float(-1.12)).sub(seat.x).sub(from.x).div(d.x).max(0).toVar()
  const back=float(.62).sub(from.z).div(d.z).toVar(),far=select(d.z.greaterThan(0),min(side,back),side).toVar()
  const q=from.add(d.mul(far)).toVar()
  const pane=smoothstep(desk.add(.06),desk.add(.1),q.y).mul(smoothstep(top.sub(.1),top.sub(.06),q.y).oneMinus())
  const beside=step(far.add(.001),back).max(step(d.z,0)).mul(pane).mul(smoothstep(-.02,.02,q.z).oneMinus())
  // A door with a small window leads to the saloon.
  const door=smoothstep(.24,.27,abs(q.x.add(seat.x).add(.3))).oneMinus().mul(smoothstep(-.2,-.16,q.y)).mul(smoothstep(.2,.24,q.y).oneMinus()).mul(beside.oneMinus())
  const out=mix(day.mul(.011),day.mul(.2).add(skyIn.mul(openSky).mul(.12)),beside).add(lamp.mul(door).mul(.11)).toVar()
  // The top of the desk, and the hood over its screens.
  const low=desk.sub(from.y).div(d.y.min(-1e-4)).toVar(),table=from.z.add(d.z.mul(low)).toVar()
  const hood=float(-.72).sub(from.z).div(d.z).toVar(),h=from.add(d.mul(hood)).toVar()
  const rise=smoothstep(.44,.49,abs(h.x)).oneMinus().mul(.15).toVar()
  const front=step(0,hood).mul(smoothstep(0,.012,desk.add(rise).sub(h.y))).toVar()
  const flat=step(d.y,0).mul(step(0,low)).mul(step(table,-.6)).toVar()
  const wood=day.mul(vec3(.03,.032,.034)).toVar()
  // Only rays that pass close to the seat look for the driver.
  const near=vec3(-.36,-.92,-.44).sub(from).div(d).toVar(),away=vec3(.36,.16,.36).sub(from).div(d).toVar()
  const first=min(near,away).toVar(),last=max(near,away).toVar()
  const t=max(max(first.x,first.y),max(first.z,0)).toVar(),end=min(last.x,min(last.y,last.z)).toVar()
  const hidden=front.greaterThan(.99).or(flat.greaterThan(.5).and(low.lessThan(t)))
  const visible=end.greaterThan(t).and(hidden.not()).and(distance(cameraPosition,positionWorld).lessThan(FAR))
  // The seated figure draws speckle() < fade in skin.ts. Paint only the other pixels on the windscreen.
  If(alone?visible.and(speckle().greaterThanEqual(room.w)):visible,()=>{
    const gap=float(1).toVar()
    Loop(STEPS,()=>{
      gap.assign(figure(from.add(d.mul(t))).x)
      t.addAssign(gap.mul(.95))
      If(gap.lessThan(.002).or(t.greaterThan(end)),()=>{Break()})
    })
    If(t.lessThan(end).and(gap.lessThan(.014)),()=>{
      const p=from.add(d.mul(t)).toVar(),near=figure(p).toVar(),n=vec3(0).toVar()
      for(const [x,y,z] of [[1,-1,-1],[-1,-1,1],[-1,1,-1],[1,1,1]] as const)n.addAssign(vec3(x,y,z).mul(figure(p.add(vec3(x,y,z).mul(.004))).x))
      n.assign(normalize(n))
      const ink=select(near.z.lessThan(near.y),vec3(.028,.03,.034),clothes(p))
      const sky=dot(n,vec3(0,.447,-.894)).mul(.62).add(.38).max(0).mul(smoothstep(-1,-.1,p.y)).mul(.36).add(abs(n.x).mul(.1)).add(.02)
      // The sun comes in below the edge of the roof and above the desk.
      const reach=p.z.add(1.15).div(sunward.z.negate().max(.02)),high=p.y.add(sunward.y.mul(reach)),wide=p.x.add(sunward.x.mul(reach)).add(seat.x)
      const sun=step(.05,sunward.z.negate()).mul(smoothstep(top.sub(.06),top,high).oneMinus()).mul(smoothstep(.98,1.04,abs(wide)).oneMinus())
        .mul(dot(n,sunward).max(0)).mul(windowSun).mul(openSky)
      const screens=vec3(0,-.42,-.78).sub(p).toVar(),glow=dot(n,normalize(screens)).max(0).div(dot(screens,screens).add(.2)).mul(lamp.g)
      const lit=day.mul(sky).add(vec3(1.5,1.24,.9).mul(sun)).add(vec3(.17,.24,.32).mul(glow)).add(lamp.mul(.03))
      // The bright saloon lights the edges of the hair and the shoulders from behind, and the pale wall of the cab throws its
      // light back on one side of the face. The screens light the face, the collar and the hands from below.
      const wall=dot(n,vec3(.78,.12,-.61)).mul(.5).add(.5).max(0)
      out.assign(ink.mul(alone?lit.add(lamp.mul(dot(n,vec3(0,.45,.89)).max(0).mul(3).add(wall.mul(wall).mul(1.25)).add(.3))).add(vec3(.62,.8,1).mul(glow).mul(1.5)):lit))
      alone?.assign(step(near.y,near.z))
    })
  })
  if(alone){
    alone.mulAssign(flat.oneMinus().mul(front.oneMinus()))
    return out
  }
  out.assign(mix(out,wood.mul(smoothstep(-1.5,-.7,table)),flat))
  return mix(out,wood.mul(.55),front)
})()

/** The driver alone, as a colour and how much of it covers what is behind. */
export const driverIn=(day:V3,lamp:V3)=>{
  const shown=float(0).toVar(),colour=cabBehind(day,lamp,shown).toVar()
  return vec4(colour,shown)
}
/** The glass of a cab from outside, over what is behind it. It is the same by day and by night, near and far. */
export const cabGlass=(day:V3,lamp:V3)=>{
  const face=normalize(cameraWorldMatrix.mul(vec4(normalView,0)).xyz).toVar(),eye=normalize(positionWorld.sub(cameraPosition)).toVar()
  const away=clamp(abs(dot(eye,face)),0,1).oneMinus().toVar(),ray=reflect(eye,face).toVar()
  const share=away.mul(away).mul(away).mul(away).mul(.74).add(.1).mul(openSky)
  return mix(cabBehind(day,lamp).mul(.74),truly(ray,()=>vehicleView(positionWorld,ray,skyAt(tones,ray),tones.sunDir),share),share)
}
/** Draws `cab` on the glass of a cab and `rest` on every other pane. `among` says what is glass where one mesh holds more. A phone keeps the same plain glass all round. */
export function glazed(cab:()=>void,rest:()=>void,among?:Node<'bool'>){
  if(initialLevel.compact)rest()
  else If(among?cabPane.and(among):cabPane,cab).Else(rest)
}
