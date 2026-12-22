import type {Texture} from 'three'
import type {Node} from 'three/webgpu'
import {abs,clamp,cross,dFdx,dFdy,dot,exp,float,fract,fwidth,length,max,min,mix,mod,normalize,positionLocal,reflect,select,sign,smoothstep,step,texture,varying,vec2,vec3} from 'three/tsl'
import {fromEye,turned,within,type Finish,type Sight} from '../../parts/platforms/gleam.js'
import type {Point} from '../../parts/platforms/frame.js'
import {platformLifts,streetLifts,ticketHall,vestibuleBay} from './vestibule.js'

type Plan=readonly [number,number]
type Map=Readonly<{grille:Texture;axis:Plan;sign:number;origin:Plan}>
/** The lifts of a ticket hall, and what the floor and the glass by them mirror. */
export interface Landings {
  readonly shaftS:number
  /** Heights of the hall, the platform and the street. */
  readonly hall:number
  readonly deck:number
  readonly high:number
  readonly washPlane:Point
  readonly reflection:Texture
  readonly directory:Texture
}
const {height,corner,mapWidth,well,pier,directory:board}=ticketHall

/** The black granite platform. `weave` is the net of light tubes above it. */
export const graniteGleam=(weave:Texture,[long,near,far]:readonly [number,number,number],cap:number):Finish=>({place,eyeRay,map,plain})=>{
  const deck=place.mul(4.8)
  const ray=eyeRay.xz.div(max(.05,eyeRay.y.negate()))
  const grain=texture(map,place).g
  const hit=deck.add(ray.mul(cap)).add(vec2(.24,.14).mul(grain.sub(.75)))
  const width=mix(float(near),far,clamp(hit.x.div(long),0,1)).sub(.24)
  const end=mix(float(.45),long-.45,step(0,ray.x)).sub(deck.x).div(ray.x.add(.00001))
  const inRoom=smoothstep(4.5,6.1,end)
  const side=sign(ray.y).mul(width).sub(deck.y).div(ray.y.add(.00001))
  const band=min(end,side).add(grain.sub(.75).mul(.14))
  const fascia=smoothstep(2.04,2.34,band).mul(smoothstep(2.86,3.15,band).oneMinus())
  const lit=smoothstep(3.55,3.76,abs(hit.y)).mul(smoothstep(5.2,5.5,side).oneMinus())
  const uvAt=vec2(hit.x.div(long),hit.y.mul(.125).add(.5))
  const lines=texture(weave,uvAt).bias(float(.65)).rgb.mul(smoothstep(3.4,3.65,abs(hit.y)).oneMinus())
  const signLight=mix(vec3(.84,.9,1),vec3(.86,.06,.025),smoothstep(2.49,2.7,band))
  const gloss=abs(normalize(eyeRay).y).oneMinus().pow2().mul(.33).add(.05).mul(grain)
  const ceiling=lines.mul(1.65).add(vec3(.42,.42,.49).mul(lit))
  const jamb=abs(fract(deck.y.add(end.mul(ray.y)).div(1.8)).sub(.5))
  const endGlass=vec3(.162,.181,.196).mul(smoothstep(0,.9,end)).mul(smoothstep(.01,.12,jamb))
  return plain.add(mix(endGlass,ceiling,inRoom).add(signLight.mul(fascia)).mul(gloss))
}

/** Where a ray from `at` meets a row of lift doors: on the platform deck, in the hall, or at the street lifts. */
function liftFronts({shaftS,hall,deck:deckY}:Landings,at:Node<'vec3'>,reflected:Node<'vec2'>,sideways:Node<'float'>){
  const deck=at.y.lessThan(deckY+4)
  const upper=deck.not().and(at.z.greaterThan(11.8))
  const plane=select(deck,float(shaftS-1.236),select(upper,float(24.236),float(shaftS+1.236)))
  const along=plane.sub(at.x).div(select(abs(reflected.x).lessThan(.001),float(.001),reflected.x))
  // Glass counts from its own height. Stone lies on the floor.
  const up=reflected.y.mul(along)
  const centre=select(upper,float(streetLifts.centre),float(platformLifts.centre))
  const lateral=at.z.add(sideways.mul(along)).sub(centre)
  return {deck,upper,along,up,lateral,centre,facing:smoothstep(2.24,2.29,abs(lateral)).oneMinus().mul(step(0,along))}
}

/** The place in the axes of the ticket hall, and the ray from the eye to it. Hall A counts across it the other way. */
function placed({axis,sign,origin}:Map){
  const flip=vec3(1,1,sign),from=vec3(origin[0],0,origin[1])
  return {at:varying(turned(axis,positionLocal.sub(from)).mul(flip)),eyeRay:varying(turned(axis,fromEye()).mul(flip))}
}

/** The glass of the hall: the light grille of the ceiling, handrails, the far window and the lift doors. */
export const hallGlass=(map:Map,lifts:Landings):Finish=>({place,plain})=>{
  const {at,eyeRay}=placed(map),{grille,sign:side}=map,{deck:deckY,hall,high:streetY}=lifts
  const n=normalize(cross(dFdx(at),dFdy(at)))
  const r=reflect(eyeRay,n)
  const y=place.y.oneMinus().mul(mix(3.04,4.84,step(5.5,at.y)))
  const t=y.div(max(.01,r.y))
  const ceiling=at.xz.add(r.xz.mul(t)).div(4.8)
  const l=texture(grille,ceiling).bias(float(1.3)).rgb
  const gloss=abs(dot(normalize(eyeRay),n)).oneMinus()
  const glow=l.mul(.16).add(smoothstep(vec3(.33),vec3(.86),l).mul(.48)).mul(smoothstep(.04,.4,r.y))
  const edge=smoothstep(.18,.68,y).mul(smoothstep(.75,1.22,y).oneMinus())
  let seen:Node<'vec3'>=plain.add(glow.add(vec3(.005,.012,.02).mul(edge)).mul(gloss.mul(.62).add(.26)))
  seen=within(at.y.lessThan(deckY+4).and(at.x.greaterThan(7)).and(abs(n.z).greaterThan(.995)),seen,seen=>{
    const band=abs(at.y.sub(deckY).sub(1.42))
    seen=seen.mul(smoothstep(.04,1.26,band).mul(.54).add(.68))
    return seen.add(glow.mul(.63).add(vec3(.012,.012,.008)))
  })
  seen=within(abs(n.x).greaterThan(.995).and(abs(at.x.sub(corner)).lessThan(.02)),seen,seen=>{
    const glint=min(.128,smoothstep(.092,.53,l.g).mul(.35)).mul(smoothstep(.05,.33,r.y))
    return seen.add(vec3(.55,.7,.83).mul(glint))
  })
  seen=within(at.z.greaterThan(22.66).and(at.z.lessThan(22.74)).and(at.x.greaterThan(30)).and(at.x.lessThan(corner)),seen,seen=>{
    const rise=at.y.sub(hall).add(at.x.sub(38).mul(.53))
    let metal:Node<'float'>=smoothstep(.021,.11,abs(rise.sub(1.42))).oneMinus()
    metal=metal.add(smoothstep(.03,.18,abs(rise.sub(1.14))).oneMinus().mul(.56))
    return seen.add(vec3(.076,.145,.215).mul(metal))
  })
  seen=within(abs(n.z).greaterThan(.94).and(at.z.greaterThan(22.66)).and(at.x.lessThan(38)).and(r.z.lessThan(-.01)),seen,seen=>{
    const elevation=at.y.sub(streetY)
    let pane:Node<'vec2'>=at.xy.add(r.xy.mul(float(10).sub(at.z).div(r.z)))
    pane=vec2(pane.x,pane.y.sub(streetY))
    const upright=smoothstep(.013,.05,abs(fract(pane.x.div(2.06)).sub(.5)))
    const transom=smoothstep(.03,.09,abs(pane.y.sub(2.83)))
    const light=smoothstep(.12,3.8,pane.y).mul(smoothstep(4.79,4.96,pane.y).oneMinus())
    const structure=step(.14,abs(fract(pane.x.div(5.33)).sub(.5))).mul(.59).add(.34)
    const trim=smoothstep(.45,1.05,abs(pane.y.sub(2.61)))
    const daylight=vec3(.13,.21,.33).mul(light).mul(upright).mul(transom).mul(structure).mul(trim)
    const sun=smoothstep(-.4,.15,elevation)
    seen=seen.mul(mix(1.25,.42,sun))
    seen=seen.add(daylight.mul(gloss.mul(.82).add(.23)).add(vec3(.11,.25,.47).mul(exp(abs(elevation.sub(4.81)).negate().mul(10)))))
    return within(abs(r.x).greaterThan(.01),seen,seen=>{
      const t=float(20).sub(at.x).div(r.x)
      const image=at.zy.add(r.zy.mul(t)).sub(vec2(20,streetY+2.94))
      const panel=smoothstep(2.4,2.54,abs(image.x)).oneMinus().mul(smoothstep(.17,.226,abs(image.y)).oneMinus())
      return seen.add(mix(vec3(.8,.87,1),vec3(.94,.025,.008),smoothstep(-.014,.016,image.y)).mul(step(0,t)).mul(panel).mul(.33))
    })
  })
  const {deck,up,lateral,facing}=liftFronts(lifts,at,r.xy,r.z)
  const tall=up.add(at.y).sub(select(deck,float(lifts.deck),float(lifts.hall)))
  const aisle=abs(n.z).greaterThan(.995).and(abs(at.z.sub(streetLifts.centre).sub(side*2.28)).lessThan(.04))
  const corridor=deck.and(abs(n.z).greaterThan(.995)).and(abs(abs(at.z.sub(platformLifts.centre)).sub(2.28)).lessThan(.04))
  const strength=facing.mul(select(corridor,float(.51),select(aisle.and(at.x.lessThan(corner+.1)),smoothstep(.35,.91,gloss),0)))
  return within(strength.greaterThan(0).and(tall.greaterThan(0)).and(tall.lessThan(height)),seen,seen=>{
    const face=vec2(lateral.mul(select(deck,float(side),float(-side))).div(4.56).add(.5),tall.div(3.45))
    const reflection=texture(lifts.reflection,face).bias(float(.65)).rgb
    return mix(seen,reflection.mul(1.35),strength.mul(gloss.mul(.61).add(.058)))
  })
}

/** Stone under the light grille, with its joints. `towards` turns a ray of the floor into the axes of the grille. */
function paved({place,map,plain}:Sight,eyeRay:Node<'vec3'>,grille:Texture,high:number,towards=(ray:Node<'vec2'>)=>ray){
  const ray=eyeRay.xz.div(max(.05,eyeRay.y.negate()))
  const grain=texture(map,place).g
  const pavingRay=towards(ray)
  const ceiling=place.add(pavingRay.mul(high).add(grain.sub(.7).mul(.231)).div(4.8))
  let lamps:Node<'vec3'>=texture(grille,ceiling).bias(float(1.35)).rgb
  lamps=lamps.mul(.28).add(smoothstep(vec3(.091),vec3(.83),lamps).mul(1.17))
  const joint=abs(fract(place.mul(vec2(8,16))).sub(.5))
  const grad=max(vec2(.003),fwidth(place).mul(vec2(8,16)))
  const gap=vec2(.5).sub(joint)
  let seam:Node<'vec2'>=smoothstep(vec2(0),vec2(.008,.015).add(grad.mul(.8)),gap).oneMinus()
  seam=seam.mul(min(vec2(1),vec2(.023,.045).div(grad)))
  const stone=plain.add(vec3(.081,.077,.072).mul(max(seam.x,seam.y)).mul(smoothstep(3,11,length(ray)).oneMinus()))
  const gloss=smoothstep(.1,.8,grain).mul(abs(normalize(eyeRay).y).oneMinus().mul(.27).add(.16))
  return {ray,pavingRay,grain,gloss,seen:stone.add(lamps.mul(gloss))}
}

/** The floor of the hall: lamps, lift doors, the light well, the pillar and the map board. */
export const hallStone=(map:Map,lifts:Landings):Finish=>sight=>{
  const {at,eyeRay}=placed(map),{grille,sign:side}=map,{hall,washPlane,directory}=lifts
  const {ray,grain,gloss,...stone}=paved(sight,eyeRay,grille,height)
  const {deck,upper,along,up,lateral,centre,facing}=liftFronts(lifts,at,vec2(ray.x,1),ray.y)
  let seen:Node<'vec3'>=stone.seen
  const strength=side>0?facing:within(deck.not().and(at.x.greaterThan(corner)).and(along.greaterThan(0)),facing,strength=>{
    const crossing=at.z.add(ray.y.mul(float(corner).sub(at.x)).div(ray.x))
    return strength.mul(smoothstep(1.93,2.24,abs(crossing.sub(centre))).oneMinus())
  })
  seen=within(strength.greaterThan(0).and(up.greaterThan(0)).and(up.lessThan(height)),seen,seen=>{
    const face=vec2(lateral.mul(select(deck,float(side),float(-side))).div(4.56).add(.5).add(grain.sub(.71).mul(.058)),up.div(3.45))
    const reflection=texture(lifts.reflection,face).bias(float(1.55)).rgb
    return mix(seen,reflection.mul(1.35),strength.mul(gloss).mul(.75))
  })
  const delta=at.xz.add(ray.mul(height)).sub(vec2(...well))
  const inside=abs(vec2(dot(delta,vec2(.9487,.3162)),dot(delta,vec2(-.3162,.9487))))
  const sheen=smoothstep(1.54,2.72,inside.x).oneMinus().mul(smoothstep(1.23,2.6,inside.y).oneMinus())
  seen=seen.add(vec3(.76,.87,1).mul(sheen.mul(gloss).mul(step(hall-.12,at.y))))
  const slant=ray.x.sub(ray.y.mul(washPlane[2]))
  seen=within(deck.not().and(abs(slant).greaterThan(.02)),seen,seen=>{
    const h=at.z.sub(washPlane[1]).mul(washPlane[2]).add(washPlane[0]).sub(at.x).div(slant)
    const offset=at.z.add(ray.y.mul(h)).sub(washPlane[1])
    const width=side<0?2.54:1.635
    const image=smoothstep(width-.18,width+.22,abs(offset)).oneMinus().mul(smoothstep(.15,.55,abs(h.sub(2.63))).oneMinus())
    const strip=mix(vec3(1,.98,.96),vec3(.98,.04,.031),smoothstep(2.57,2.77,h.add(grain.sub(.71).mul(.54))))
    return seen.add(strip.mul(image).mul(gloss).mul(.72))
  })
  return within(deck.not().and(at.x.greaterThan(23)).and(at.x.lessThan(52)),seen,seen=>{
    const scatter=abs(at.xz.sub(vec2(32.8,streetLifts.centre)))
    const spill=smoothstep(0,3.8,scatter.y).oneMinus().mul(smoothstep(5,16,scatter.x).oneMinus())
    seen=seen.add(vec3(.48,.62,.75).mul(spill.mul(gloss)))
    const post=vec2(...pier).sub(at.xz)
    const t=clamp(dot(post,ray).div(max(dot(ray,ray),.01)),0,height)
    const shadow=smoothstep(.085,.45,length(post.sub(ray.mul(t)))).oneMinus()
    seen=mix(seen,vec3(.33,.25,.19),shadow.mul(gloss).mul(.43))
    seen=within(abs(ray.x).greaterThan(.01).and(at.x.greaterThan(42)),seen,seen=>{
      const h=float(board[0]).sub(at.x).div(ray.x)
      const d=at.z.add(ray.y.mul(h)).sub(board[1])
      const cover=smoothstep(mapWidth/2-.06,mapWidth/2+.24,abs(d)).oneMinus().mul(smoothstep(.59,.82,abs(h.sub(1.42))).oneMinus())
      return within(cover.greaterThan(.01),seen,seen=>{
        const uvAt=vec2(sign(ray.x).mul(side).mul(d).div(mapWidth).add(.5),h.sub(1.42).div(mapWidth*.4).add(.5))
        const mapLight=texture(directory,clamp(uvAt.add(grain.sub(.71).mul(.17)),0,1)).bias(float(3.8)).rgb
        return mix(seen,mapLight,cover.mul(gloss).mul(.94))
      })
    })
    return within(ray.x.lessThan(-.01).and(at.x.greaterThan(38)),seen,seen=>{
      const h=float(38).sub(at.x).div(ray.x)
      const width=abs(at.z.add(ray.y.mul(h)).sub(20))
      const rail=smoothstep(.49,.85,abs(mod(width.add(.9),1.8).sub(.9)))
      const mask=smoothstep(2.54,2.96,width).oneMinus().mul(smoothstep(.73,1.08,h).oneMinus())
      return mix(seen,vec3(.01,.025,.042).add(rail.mul(.21)),mask.mul(gloss))
    })
  })
}

/** The floor of the street lobby. `street` is the axis of its paving and the side it opens to. */
export const lobbyStone=(map:Map,[u,v,out]:Point):Finish=>sight=>{
  const {at,eyeRay}=placed(map)
  const {ray,pavingRay,grain,gloss,...stone}=paved(sight,eyeRay,map.grille,4.95,ray=>vec2(u,v).mul(ray.x).add(vec2(-v,u).mul(out).mul(ray.y)))
  const {place}=sight
  let seen:Node<'vec3'>=stone.seen
  const dist=min(abs(at.x),abs(at.x.sub(vestibuleBay)))
  const wash=smoothstep(.72,1.56,dist).oneMinus().mul(smoothstep(.22,2.13,abs(at.z.sub(.19))).oneMinus())
  const border=smoothstep(0,2.52,abs(at.z))
  seen=seen.mul(border.mul(.46).add(.54))
  seen=seen.add(vec3(.49,.41,.26).mul(wash))
  const sun=at.z.negate().div(min(-.01,ray.y))
  const across=at.x.add(ray.x.mul(sun)).add(grain.sub(.71).mul(.25))
  const mullion=smoothstep(.01,.14,abs(fract(across.add(2.17).div(2.17)).sub(.5)))
  const pane=smoothstep(0,1.4,sun).mul(smoothstep(3.1,5.25,sun).oneMinus())
  seen=seen.add(vec3(.25,.33,.41).mul(gloss).mul(mullion).mul(pane))
  const landing=place.mul(4.8)
  const shade=min(abs(landing.y.sub(23)),abs(landing.x.sub(22)))
  seen=seen.mul(smoothstep(.04,1.57,shade).mul(.46).add(.54))
  for(const [front,centre] of [[20,20],[21.75,14.81]]){
    const panel=float(front).sub(landing.x).div(max(.01,pavingRay.x))
    const w=abs(landing.y.add(panel.mul(pavingRay.y)).sub(centre))
    const image=smoothstep(2.07,2.52,w).oneMinus().mul(smoothstep(.15,.55,abs(panel.sub(2.85))).oneMinus())
    const strip=mix(vec3(1,.98,.96),vec3(.98,.04,.031),smoothstep(2.68,3,panel.add(grain.sub(.71).mul(.56))))
    seen=seen.add(strip.mul(image).mul(gloss).mul(.43))
  }
  return seen
}
