import {Color,Vector3} from 'three'
import {Fn,If,abs,cameraPosition,dot,exp,float,floor,fract,fwidth,length,max,min,mix,normalize,positionWorld,select,sign,sin,smoothstep,step,texture,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {initialLevel} from '../../render/levels.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {coverAt} from './sunlight.js'
import {openSky} from '../../render/gpu/lit.js'
import {lying,surfaceWater} from '../../render/materials.js'
import {skyIn,tones,windowSun} from '../../render/rainlight/shaders.js'
import {icing} from '../../render/frost.js'
import {frosts} from '../../render/rime.js'
import {SHEET,flowers} from './flowers.js'
import {breathedOn,tagged,tremor} from './lived.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** What the windows mirror of the lit saloon, in metres of a car body. */
export interface Fittings {
  /** The glass from the middle, and the ceiling above the rails. */
  glass:number,ceiling:number
  /** The eye of the driver from the middle of the body at the end. */
  driver:number
  /** The lamps from the middle, half as wide as they are, and the length of one cover. */
  strip:readonly [x:number,half:number,length:number]
  /** The rail below them, and how far apart its poles are. */
  rail:readonly [x:number,y:number,pitch:number]
  /** The colour of the lamps. */
  light:number
}
/** The same for a shader. */
export interface Mirror {shell:Vector3;strip:Vector3;rail:Vector3;light:Vector3}
export const mirrorOf=({glass,ceiling,driver,strip,rail,light}:Fittings):Mirror=>({shell:new Vector3(glass,ceiling,driver),strip:new Vector3(...strip),
  rail:new Vector3(...rail),light:new Vector3(...new Color(light).toArray())})
type Shown={[K in keyof Mirror]:V3}

/** Seats that a ray from `p` along `d` meets, over what is behind them. */
export type Seats=(room:V3,p:V3,d:V3,light:V3)=>V3
interface Pane extends Shown {
  /** Where the point of the glass is in the car body, and the way there from the eye. */
  place:V3,sight:V3
  /** Heights of the lower and the upper edge of the windows. */
  sill:F,lintel:F,wall:V3
  /** How much darker it is outside than in the saloon, from 0 to 1. */
  dark:F
  /** How clear a pane is by day, as the light it gives and the light it takes. */
  clear:Node<'vec4'>
  seats:Seats
}

const one=float(1),fine=!initialLevel.compact,ultra=initialLevel.passes===3
/** How strongly the lamps, and the ceiling and the walls, lie over the street. A phone keeps its small picture for the street. */
const [LAMPS,ROOM]=fine?[3.4,.6]:[1.5,.2]
/** How bright the sky over the horizon is when a mirror begins to fade, and when it has faded. It is .07 late at night, .09
 * under clouds, .13 on a winter afternoon with the lamps lit, and .22 half an hour after sunset. */
const DUSK=[.08,.2] as const
/** The second sheet of a double pane mirrors the lamps again, this far behind the first. */
const GAP=.021
/** Mist creeps up from the lower edge in frost, and less on a wet evening. */
export const mist=max(lying,surfaceWater.mul(.5))

const band=(at:F,size:F|number,soft:F)=>{
  const half=typeof size==='number'?float(size):size
  return one.sub(smoothstep(half.sub(soft),half.add(soft),at))
}
/** The lamps along the ceiling, and the rails and poles below them. XYZ is their light and W how much of the room they hide. */
const fittings=(p:V3,d:V3,{shell,strip,rail,light}:Shown,blur:F)=>{
  const up=shell.y.sub(p.y).div(max(d.y,.002)).toVar(),q=p.add(d.mul(up)).toVar(),soft=blur.mul(up).add(.004).toVar()
  const aside=abs(abs(q.x).sub(strip.x)).toVar(),inside=step(abs(q.x),shell.x).mul(step(.002,d.y))
  // A cover is brightest over its tube, and its ends are dark.
  const cover=band(aside,strip.y,soft).mul(smoothstep(.006,soft.add(.02),abs(fract(q.z.div(strip.z)).sub(.5)).oneMinus().sub(.5).mul(strip.z)))
  const sum=vec4(light.mul(cover.mul(aside.div(strip.y).pow2().mul(-.45).add(1)).mul(LAMPS).mul(coverAt(q.z,strip.z))),cover).mul(inside).toVar()
  for(const side of [-1,1]){
    const t=rail.x.mul(side).sub(p.x).div(d.x).toVar(),r=p.add(d.mul(t)).toVar(),near=blur.mul(t).add(.0025).toVar()
    const bar=band(abs(r.y.sub(rail.y)),.019,near)
    const off=abs(fract(r.z.div(rail.z)).sub(.5)).mul(rail.z).toVar(),pole=band(off,.019,near).mul(step(r.y,rail.y))
    const steel=max(bar,pole).mul(step(0,t)).toVar()
    // Rubbed bright along the middle.
    const glint=max(band(abs(r.y.sub(rail.y).sub(.006)),.004,near).mul(bar),band(off,.004,near).mul(pole))
    sum.assign(mix(sum,vec4(light.mul(glint.mul(.5).add(.3)),1),steel))
  }
  return sum
}
/** Whoever looks out sees themselves in the glass, as somebody dark with the lamps on their hair and shoulders. `at` is measured from the eyes. */
const oneself=(room:V3,at:V2,light:V3,soft:F)=>{
  const h=at.sub(vec2(0,.012)).div(vec2(.086,.124)).toVar(),strands=fine?grain(at.mul(vec2(190,34))).toVar():float(.5)
  const head=length(h).sub(1).mul(.1).add(strands.mul(.007))
  const neck=max(abs(at.x).sub(.054),abs(at.y.add(.18)).sub(.12))
  const t=at.add(vec2(0,.5)).div(vec2(.262,.27)).toVar(),body=length(t).sub(1).mul(.262).toVar()
  const cover=one.sub(smoothstep(soft.negate(),soft,min(head,min(neck,body))))
  const hair=smoothstep(.028,.05,at.y.add(at.x.mul(at.x).mul(9))).toVar()
  const eyes=length(vec2(abs(at.x).sub(.031),at.y.mul(1.5))).toVar()
  const skin=vec3(.2,.13,.095).mul(h.y.mul(.3).add(.75)).mul(smoothstep(.004,.024,eyes).mul(.45).add(.55))
  const locks=vec3(.036,.027,.021).add(vec3(.2,.17,.14).mul(smoothstep(.45,.95,h.y)).mul(strands.mul(.8).add(.4)))
  const coat=vec3(.028,.033,.044).add(vec3(.15,.155,.165).mul(smoothstep(.35,.95,t.y)))
  return mix(room,light.mul(select(head.lessThan(0),mix(skin,locks,hair),coat)),cover)
}

/** A window from inside. By day it is clear, with the smears of hands and foreheads against the sun. After dark it mirrors
 * the lamps and the seats over the street, which shows most where the street is dark.
 * XYZ is the light of the pane and W how much it hides, for a material that blends them. */
export const windowFrom=({place,sight,sill,lintel,wall,dark:outside,clear,seats,...shown}:Pane)=>Fn(()=>{
  const {shell,light}=shown,eye=place.sub(sight)
  // The cab around a driver is dark, and the mirrors must stay in sight.
  const driving=one.sub(smoothstep(.6,1,length(vec2(eye.x,abs(eye.z).sub(shell.z)))))
  // The lamps are lit long before the sky is black. Dusk and snow outside win over any mirror.
  const dusk=smoothstep(DUSK[0],DUSK[1],dot(vec3(skyIn),vec3(.2126,.7152,.0722)).add(lying.mul(.03)).mul(openSky))
  const dark=outside.mul(one.sub(driving.mul(.7))).mul(one.sub(dusk.mul(.7))).toVar()
  const view=normalize(sight).toVar(),flat=vec3(view.x.negate(),view.yz).toVar(),pixel=length(fwidth(place)).toVar()
  // A pixel spans as much of the room as of the glass, and more behind it.
  const blur=length(fwidth(flat)).mul(.7).toVar()
  const glow=vec3(clear.xyz).toVar(),hidden=float(clear.w).toVar()
  If(dark.greaterThan(.01),()=>{
    const d=flat.toVar()
    // No sheet of glass is quite flat, and no two hang alike.
    if(fine){
      const lean=sin(floor(place.z.div(1.5).add(sign(place.x).mul(3))).mul(31.7)).mul(.007)
      d.assign(normalize(flat.add(vec3(0,sin(place.z.mul(4.3).add(place.y.mul(6.1))).mul(.0065).add(lean),sin(place.y.mul(5.7).add(place.z.mul(2.9))).mul(.005)))))
    }
    // The machines under the floor shake every pane a little differently.
    if(ultra)d.addAssign(vec3(0,sin(place.z.mul(1.9)).mul(.6).add(1),sin(place.y.mul(2.7)).mul(.7)).mul(tremor))
    // An exact zero has no other side to meet.
    d.addAssign(step(vec3(0),d).mul(2).sub(1).mul(1e-4))
    const across=shell.x.mul(sign(d.x)).sub(place.x).div(d.x).toVar(),q=place.add(d.mul(across)).toVar(),soft=blur.mul(across).add(.01).toVar()
    // The other side: its windows are black, between a lit wall and the posts.
    const post=smoothstep(.05,soft.add(.055),abs(fract(q.z.div(1.5)).sub(.5)).mul(1.5))
    const open=smoothstep(soft.negate(),soft,q.y.sub(sill)).mul(one.sub(smoothstep(soft.negate(),soft,q.y.sub(lintel)))).mul(post)
    const side=wall.mul(light).mul(smoothstep(sill.sub(.7),shell.y,q.y).mul(.42).add(.1).mul(ROOM))
    const room=mix(side,vec3(.006,.009,.016),open).toVar()
    If(q.y.greaterThan(shell.y),()=>{
      const c=place.add(d.mul(shell.y.sub(place.y).div(d.y))),near=abs(abs(c.x).sub(shown.strip.x))
      room.assign(wall.mul(light).mul(exp(near.mul(-4.5)).mul(.85).add(.08).mul(ROOM)))
    })
    if(fine)room.assign(seats(room,place,d,light))
    const lamps=fittings(place,d,shown,blur).toVar()
    room.assign(mix(room,lamps.xyz.div(max(lamps.w,.001)),lamps.w))
    if(fine){
      room.assign(oneself(room,sight.zy.mul(2),light,pixel.mul(1.6).add(.006)))
      const again=fittings(place.add(view.mul(float(GAP).div(max(abs(view.x),.12)))),d,shown,blur)
      room.addAssign(again.xyz.mul(.42))
    }
    const share=mix(.15,.75,one.sub(abs(view.x).min(1)).pow(3)).mul(dark).toVar()
    glow.assign(mix(glow,room.mul(share),dark))
    hidden.assign(mix(hidden,share.mul(.75).add(.06),dark))
  })
  // The low pane of a door has an edge of its own, or it would be white with mist all over.
  const above=(ultra?place.y.sub(select(place.y.lessThan(sill.sub(.05)),sill.sub(.572),sill)):place.y.sub(sill)).toVar()
  If(mist.greaterThan(.01).and(above.lessThan(.5)),()=>{
    const reach=grain(vec2(place.z.mul(2.3),3.7)).mul(.2).add(grain(vec2(place.z.mul(9),place.y.mul(5))).mul(.09)).add(.07).mul(mist).toVar()
    const haze=one.sub(smoothstep(reach.mul(.25),reach.add(.03),above)).toVar()
    if(fine){
      // Fine beads, and the clear paths of those that grew heavy.
      const run=smoothstep(.72,.8,grain(vec2(place.z.mul(47),place.y.mul(1.3)))).mul(smoothstep(0,.08,above))
      haze.mulAssign(one.sub(run.mul(.75)).mul(speck(floor(place.zy.mul(620))).sub(.5).mul(.34).mul(one.sub(smoothstep(.0012,.003,pixel))).add(1)))
    }
    // Without beads and runs it is only a grey band, so a phone gets a breath of it.
    haze.mulAssign(fine?.66:.28)
    // It catches the sky by day, and the lamps on both sides of the glass at night.
    const milk=vec3(skyIn).mul(openSky).mul(.62).mul(one.sub(dark)).add(light.mul(dark).mul(.085)).add(vec3(.03,.021,.012).mul(dark))
    glow.assign(mix(glow,milk,haze))
    hidden.assign(mix(hidden,1,haze))
  })
  if(ultra){
    // Grease and scratches spread a little of the light that meets them, from the sky by day and from the lamps at night.
    const film=breathedOn(place,above).toVar(),cut=tagged(place,above,pixel).toVar(),spread=film.mul(.085).add(cut.mul(.6)).toVar()
    const milk=vec3(tones.horizon).mul(openSky).mul(one.sub(dark)).add(light.mul(dark).mul(.16))
    glow.assign(mix(glow,milk,spread))
    hidden.assign(mix(hidden,1,spread))
  }
  // Skin leaves a film that nobody sees until the sun stands behind it.
  const ahead=dot(normalize(positionWorld.sub(cameraPosition)),vec3(tones.sunDir)).toVar(),sun=windowSun.mul(openSky).mul(one.sub(dark)).toVar()
  If(sun.greaterThan(.02).and(ahead.greaterThan(.35)),()=>{
    const at=place.zy.toVar(),touched=smoothstep(.5,.78,grain(at.mul(vec2(5.3,6.1)).add(vec2(sign(place.x).mul(7),0)))).mul(one.sub(smoothstep(.35,.85,above))).toVar()
    const wiped=grain(vec2(at.x.mul(1.7).add(at.y.mul(2.6)),at.y.mul(58).sub(at.x.mul(37)))).toVar()
    const smear=touched.mul(wiped.mul(.8).add(.35)).add(smoothstep(.55,1,wiped).mul(.13)).toVar()
    if(fine){
      const cell=at.mul(330).toVar(),dirt=speck(floor(cell)).toVar(),size=fract(dirt.mul(613)).mul(.32).add(.12)
      smear.addAssign(step(.988,dirt).mul(one.sub(smoothstep(size.mul(.5),size,length(fract(cell).sub(.5))))).mul(.5).mul(one.sub(smoothstep(.0015,.004,pixel))))
    }
    if(ultra)smear.addAssign(breathedOn(place,above).mul(.6).add(tagged(place,above,pixel)))
    const spread=ahead.pow(14).mul(.62).add(ahead.pow(4).mul(.17))
    glow.addAssign(vec3(1,.84,.6).mul(smear).mul(spread).mul(sun))
  })
  if(frosts())If(icing.mul(one.sub(driving)).greaterThan(.01).and(ultra?place.y.greaterThan(sill):above.greaterThan(0)).and(place.y.lessThan(lintel)),()=>{
    // It starts in the corners and along the frame. The heater below keeps the middle clear, and some panes have been cold for longer than others.
    const post=abs(fract(place.z.div(1.5)).sub(.5)).mul(1.5),pane=speck(vec2(floor(place.z.div(1.5).add(.5)),sign(place.x).mul(5).add(9))).toVar()
    const cold=exp(post.div(-.13)).add(exp(above.div(-.11)).mul(.95)).add(exp(lintel.sub(place.y).div(-.06)).mul(.6)).mul(pane.mul(.5).add(.6)).mul(icing).min(1.15).toVar()
    const ice=texture(flowers(),vec2(place.z,above).div(SHEET).add(vec2(pane.mul(7),pane.mul(13)))).toVar(),grown=smoothstep(one.sub(cold),one.sub(cold).add(.1),ice.y).toVar()
    const needle=smoothstep(.12,.6,ice.x).mul(grown).toVar()
    // By day it is white against the sky. A low sun behind it sets every barb alight, and after dark it holds the light of the saloon.
    const lit=vec3(skyIn).mul(openSky).mul(one.sub(dark)).mul(needle.mul(.6).add(.6)).add(light.mul(dark).mul(vec3(.9,.96,1.06)).mul(needle.mul(.3).add(.05)))
      .add(vec3(1,.8,.52).mul(sun).mul(ahead.max(0).pow(6).mul(1.4).add(ahead.max(0).mul(.16))).mul(needle.mul(.85).add(.15)))
    glow.assign(mix(glow,lit,max(needle.mul(.86),grown.mul(.3))))
    hidden.assign(mix(hidden,1,max(needle.mul(.86),grown.mul(.3)).mul(mix(1,.7,dark))))
  })
  // What the glass gives must fit through what it hides, or a lamp could not be brighter than a wall.
  const peak=max(glow.x,max(glow.y,glow.z)),share=max(hidden,min(.9,peak)).toVar()
  return vec4(glow.div(max(share,.001)),share)
})()

/** Rows of seats at even steps, for a train. X and Y of `rows` are metres from one pair of backs to the next and half their depth, Z how far they rise above the sill. */
export const evenRows=(rows:V3,cloth:V3,aside:number,sill:F):Seats=>(room,p,d,light)=>{
  const out=room.toVar(),top=sill.add(rows.z),ink=cloth.mul(1.3).add(.035)
  for(const x of [select(d.x.greaterThan(0),aside,-aside),select(d.x.greaterThan(0),-aside,aside)]){
    const t=float(x).sub(p.x).div(d.x).toVar(),q=p.add(d.mul(t)).toVar(),soft=t.mul(.004).add(.012)
    const off=abs(fract(q.z.div(rows.x)).sub(.5)).mul(rows.x)
    // Round shoulders.
    const back=band(length(max(vec2(off.sub(rows.y).add(.05),q.y.sub(top).add(.05)),0)),.05,soft)
    out.assign(mix(out,ink.mul(light).mul(smoothstep(top.sub(.6),top,q.y).mul(.55).add(.2)),back.mul(step(0,t))))
  }
  return out
}
