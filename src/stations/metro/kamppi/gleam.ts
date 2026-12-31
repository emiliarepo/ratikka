import type {Texture} from 'three'
import type {Node} from 'three/webgpu'
import {abs,atan,clamp,cos,dot,exp,float,floor,length,max,min,mix,mod,normalize,pow,reflect,select,sin,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import {initialLevel} from '../../../render/levels.js'
import {carriageLight,type Finish,type Sight} from '../../parts/platforms/gleam.js'
import {gekkoCove} from './east-fit.js'
import {busLights,westBank,westOffset,westToe} from './west-fit.js'

type F=Node<'float'>
const ultra=initialLevel.passes===3
const spot=(d:F,s:number)=>exp(d.mul(d).div(-s*s))
const band=(u:F,a:number,b:number)=>smoothstep(a-.35,a+.35,u).mul(smoothstep(b-.35,b+.35,u).oneMinus())
/** The place on a floor of `tile` metres and, on the ceiling, what it mirrors to this eye. */
function mirrored({map,place,eyeRay}:Sight,tile:number){
  const grain=texture(map,place).g
  const deck=place.mul(tile)
  const slope=eyeRay.xz.div(max(eyeRay.y.negate(),.18))
  const ray=slope.add(vec2(.34,.18).mul(grain.sub(.72)))
  return {grain,deck,slope,ray,hit:deck.add(ray.mul(3.79)),
    gloss:abs(normalize(eyeRay).y).oneMinus().pow2().mul(.84).add(.16).mul(grain)}
}

/** The platform. */
export const islandGleam:Finish=sight=>{
  const {deck,ray,hit,gloss}=mirrored(sight,2.56)
  let lamps:Node<'vec3'>=vec3(0)
  const az=abs(hit.y)
  let span:Node<'float'>=band(hit.x,0,120).mul(select(hit.y.lessThan(0),band(hit.x,16.5,81),1))
  span=span.mul(smoothstep(6.7,9,min(abs(deck.y),abs(hit.y))).mul(step(0,deck.y.mul(hit.y))))
  const ceiling=spot(abs(az.sub(13.81)).sub(1.67),.32)
  const run=cos(hit.x.mul(4.189)).mul(.28).mul(exp(abs(ray.x).mul(-.12))).add(.72)
  lamps=lamps.add(vec3(.87,.91,1.02).mul(span.mul(run)).mul(ceiling.add(spot(az.sub(13.81),2.4).mul(.24))))
  const soffit=deck.add(ray.mul(3.45))
  const head=band(soffit.y,-4.78,4.78).mul(band(soffit.x,8.74,13.95))
  lamps=lamps.add(vec3(.67,.62,.56).mul(head).mul(spot(soffit.x.sub(13.62),.36).mul(pow(abs(cos(soffit.y.mul(1.487))),18)).add(.24)))
  const rim=deck.add(ray.mul(2.55))
  const corner=band(rim.x,32,77)
  const fascia=spot(abs(rim.y).sub(8.4),.77).mul(corner)
  const end=spot(rim.x.sub(32),.68).add(spot(rim.x.sub(77),.68)).mul(smoothstep(8,8.7,abs(rim.y)).oneMinus())
  const glazed=band(rim.x,43,66)
  const panel=mix(vec3(.27,.12,.08),vec3(.21,.24,.25),glazed)
  lamps=lamps.add(panel.mul(fascia.add(end)).mul(cos(rim.x.mul(5.464)).mul(.24).add(.76)))
  lamps=lamps.add(vec3(.27,.47,.72).mul(spot(rim.x.sub(90.91),1.12)).mul(spot(rim.y.add(12),1.61)))
  const poster=deck.add(ray.mul(1.46))
  lamps=lamps.add(vec3(.86,.21,.18).mul(spot(poster.x.sub(90.65),1.17)).mul(spot(poster.y.add(8.66),.82)))
  lamps=lamps.add(vec3(.61,.23,.41).mul(spot(abs(poster.y).sub(21.05),1.28)).mul(spot(abs(poster.x.sub(60)).sub(30),2.34)))
  lamps=lamps.add(vec3(.58,.46,.34).mul(spot(hit.x.sub(18.5),.36).add(spot(hit.x.sub(26.5),.36)).add(spot(hit.x.sub(81),.36)).add(spot(hit.x.sub(86),.36))).mul(pow(abs(cos(hit.y.mul(1.047))),32)))
  const casing=length(max(abs(deck.sub(vec2(54.5,0))).sub(vec2(22.5,8.4)),vec2(0)))
  let seen:Node<'vec3'>=sight.plain.mul(cos(deck.x.mul(4.189)).mul(.023).add(.76).mul(spot(casing,.65).mul(.4).oneMinus()))
  const aisle=spot(abs(deck.y).sub(13.81),2.1)
  const wash=aisle.mul(ultra?.2:.69).add(ultra?.92:.39).mul(band(deck.x,6,111).mul(.29).add(.71))
  const panels=spot(mod(deck.x.add(1.82),4.8).sub(2.4),1.2)
  const spill=carriageLight().mul(gloss.mul(1.23).add(.45))
  return seen.mul(wash).mul(panels.mul(.29).add(.78)).add(lamps.mul(gloss)).add(spill)
}

/** The curved west hall. Its glass exit sign is there only in the hall itself. */
export const westGleam=(exit?:Texture):Finish=>sight=>{
  const {grain,deck,slope,gloss}=mirrored(sight,2)
  let lamps:Node<'vec3'>=vec3(0)
  const ray=slope.add(vec2(.13,.16).mul(grain.sub(.48)))
  const hit=deck.add(ray.mul(3.68))
  const row=spot(mod(hit.x.add(15.37),2.44).sub(1.22),.135).mul(band(hit.x,-15,-.2))
  const lamp=row.mul(spot(mod(hit.y.add(13.58),1.58).sub(.79),.139)).mul(band(hit.y,-12.1,7.74))
  const radius=length(hit.sub(vec2(-24.4,-10.8)))
  const angle=atan(hit.x.add(24.4),hit.y.add(10.8))
  let curve:Node<'float'>=spot(radius.sub(8.94),.165).mul(band(angle.mul(8.94),.1,14.04))
  curve=curve.mul(spot(mod(angle.mul(8.4).add(.9),1).sub(.5),.185))
  lamps=lamps.add(vec3(1.87,1.81,1.78).mul(lamp.add(curve)))
  const wall=deck.add(ray.mul(1.78))
  let glass:Node<'float'>=spot(length(wall.sub(vec2(-24.4,-10.8))).sub(8.4),.74).mul(band(wall.x,-24.4,-15.99)).mul(band(wall.y,-10.8,-2.4))
  glass=glass.add(spot(wall.x.add(16),.64).mul(band(wall.y,-18.2,-10.8)).add(spot(wall.y.add(2.4),.64).mul(band(wall.x,-31.8,-24.4))))
  lamps=lamps.add(vec3(.03,.14,.39).mul(glass).mul(cos(wall.x.mul(6.2)).mul(.34).add(.67)))
  if(exit){
    const height=float(8.992).sub(deck.y).div(max(.001,ray.y))
    const uvAt=vec2(float(-9.844).sub(deck.x).sub(height.mul(ray.x)).div(6.712),height.sub(2.465).div(.49))
    const inside=step(0,min(uvAt.x,uvAt.y)).mul(step(max(uvAt.x,uvAt.y),1)).mul(step(.01,ray.y))
    const signLight=texture(exit,uvAt).rgb
    lamps=lamps.add(signLight.mul(1.46).sub(.26).mul(inside))
  }
  const wc=float(2.13).sub(deck.y).div(max(.001,ray.y))
  const lift=float(-5.33).sub(deck.x).div(max(.001,ray.x))
  const axis=vec2((westToe/westBank.length),westOffset/westBank.length)
  const bank=float(-.26).sub(dot(deck.add(vec2(0,westOffset)),axis)).div(max(.001,dot(ray,axis)))
  const h=vec3(wc.sub(2.56),lift.sub(2.59),bank.sub(3))
  let edge:Node<'vec3'>=vec3(band(deck.x.add(ray.x.mul(wc)),-24.53,-20.03),band(deck.y.add(ray.y.mul(lift)),3.54,8.06),band(deck.y.add(ray.y.mul(bank)),-11.41,-5.34))
  edge=edge.mul(smoothstep(vec3(.18),vec3(.28),abs(h)).oneMinus())
  const red=smoothstep(vec3(-.04),vec3(.04),h)
  lamps=lamps.add(vec3(.93,-.19,-.22).mul(dot(edge,red)).add(vec3(.68,.77,.81).mul(dot(edge,red.oneMinus()))))
  const west=spot(abs(hit.y.sub(.74)).sub(.898),.14).mul(band(hit.x,-35.68,-16.13))
  lamps=lamps.add(vec3(.86,.85,.82).mul(west).mul(pow(abs(cos(hit.x.mul(2.685))),13)))
  const dark=spot(deck.x.add(16),.53).mul(band(deck.y,-18.2,-9.9)).add(spot(deck.y.add(2.4),.64).mul(band(deck.x,-31.8,-24.4)))
  const access=spot(deck.x.add(6.74),.71).mul(band(deck.y,-12,2.34)).mul(pow(abs(cos(deck.y.sub(1.97).mul(.47))),26))
  const column=spot(wall.x.add(6.74),.41).mul(band(wall.y,-12,2.34)).mul(pow(abs(cos(wall.y.sub(1.97).mul(.47))),34))
  lamps=lamps.add(vec3(.35,.32,.29).mul(column))
  // The downlights pool on the floor directly beneath each fitting.
  // Their reflections, unlike the pools, move with the eye.
  const pools=spot(mod(deck.x.add(15.37),2.44).sub(1.22),.93).mul(band(deck.x,-15,-.2))
    .mul(spot(mod(deck.y.add(13.58),1.58).sub(.79),.83)).mul(band(deck.y,-12.1,7.74))
  const seen=sight.plain.mul(pools.mul(.88).add(.68).add(spot(deck.y.add(8.23),3.8).mul(.11)).mul(dark.mul(.48).oneMinus().sub(access.mul(.2))))
  return seen.add(lamps.mul(gloss).mul(1.28))
}

/** The bus gates use the west hall axes. The two strips above the aisle
 * light the floor at their feet and appear in it one ceiling height away. */
export const busGleam:Finish=sight=>{
  const {deck,ray,grain,gloss}=mirrored(sight,2)
  // Half-metre slabs break up the reflection. The floor stays still
  // while the apparent position of the ceiling shifts with the eye.
  const tile=floor(deck.mul(2))
  const polish=sin(dot(tile,vec2(17.31,9.79)))
  const hit=deck.add(ray.mul(3.48)).add(vec2(0,polish.mul(.14)))
  const [a,b]=busLights
  const strips=(d:F,width:number)=>spot(d.sub(a),width).add(spot(d.sub(b),width))
  const pool=strips(deck.y,1.3).mul(.65).add(.48)
  const reach=length(sight.eyeRay)
  const angle=abs(normalize(sight.eyeRay).y)
  const fade=smoothstep(3,19,reach).oneMinus().mul(smoothstep(.04,.31,angle))
  const reflection=strips(hit.y,.68).mul(.41).add(strips(hit.y,1.42).mul(.14))
  const sheen=reflection.mul(fade).mul(polish.mul(.34).add(.78)).mul(grain.mul(1.7))
  return sight.plain.mul(pool).add(vec3(1,.96,.89).mul(sheen).mul(gloss))
}

/** The east hall with the oval ceiling of the escalators. */
export const eastGleam:Finish=sight=>{
  const {deck,ray,hit,gloss}=mirrored(sight,2)
  let lamps:Node<'vec3'>=vec3(0)
  const axis=vec2(gekkoCove.u,gekkoCove.v)
  const cove=length(hit.sub(axis).div(vec2(gekkoCove.rx,gekkoCove.rz)))
  const aisle=band(hit.x,-88,0).mul(spot(hit.y.sub(40.9),.37))
  lamps=lamps.add(vec3(.79,.76,.67).mul(spot(cove.sub(2.27),.31).mul(.6).add(aisle)))
  const rim=deck.add(ray.mul(1.88))
  const gate=spot(length(rim.sub(axis).add(vec2(1.46,0)).mul(vec2(.69,1))).sub(2.75),.41).mul(band(rim.x,-62,-53))
  lamps=lamps.add(vec3(.54,.42,.04).mul(gate))
  const shop=spot(rim.y.sub(17.12),.66).mul(band(rim.x,-65,-54))
  const lights=spot(abs(hit.y.sub(40.645)).sub(2.035),.13).mul(band(hit.x,-38.91,-3.18))
  lamps=lamps.add(vec3(.83,.82,.71).mul(shop.add(lights.mul(pow(abs(cos(hit.x.add(38.48).mul(2.685))),13)))))
  lamps=lamps.add(vec3(.09,.24,.42).mul(band(hit.x,-88,-39)).mul(spot(hit.y.sub(42.6),.59)))
  let seen:Node<'vec3'>=sight.plain.mul(spot(deck.y.sub(40.88),3.8).mul(.32).add(.76).add(spot(length(deck.sub(axis)),5.72).mul(.39)))
  return seen.add(lamps.mul(gloss))
}

/** The passage to the bus terminal. */
export const terminalGleam:Finish=sight=>{
  const {deck,hit,gloss}=mirrored(sight,2)
  let lamps:Node<'vec3'>=vec3(0)
  const centre=abs(hit.y.sub(13.928))
  lamps=lamps.add(vec3(.23,.22,.21).mul(spot(centre.sub(2.77),.4).add(spot(centre,2.8).mul(.47))))
  const strip=spot(centre.sub(7.43),.17).mul(cos(hit.x.add(113).mul(2.205)).mul(.5).add(.5))
  lamps=lamps.add(vec3(.83,.74,.66).mul(strip).add(vec3(.08,.15,.25).mul(spot(centre.sub(7.9),.72)).mul(pow(abs(cos(hit.x.add(.16).mul(.5483))),6))))
  let seen:Node<'vec3'>=sight.plain.mul(spot(abs(deck.y.sub(13.928)).sub(2.87),.93).mul(.13).add(.95))
  return seen.add(lamps.mul(gloss))
}

/** The steel lift front in the west hall. It mirrors the sign across from it. */
export const steelGleam:Finish=({place,eyeRay,map})=>{
  const s=place.x
  const h=place.y
  const dent=sin(s.mul(14)).mul(.016).add(sin(s.mul(25).add(h.mul(6))).mul(.006))
  const ray=eyeRay.div(max(.01,eyeRay.x))
  const hit=vec2(2.22,h.negate()).add(vec2(ray.z.add(dent),ray.y.add(dent.mul(.3))).mul(s.add(4.25)))
  const uvAt=vec2(float(.95).sub(hit.x).div(1.4).add(.5),hit.y.negate().sub(.69).div(1.45))
  const face=abs(normalize(eyeRay).z).oneMinus()
  const sheen=smoothstep(.35,1,face)
  const visible=step(.02,eyeRay.x).mul(step(0,min(uvAt.x,uvAt.y))).mul(step(max(uvAt.x,uvAt.y),1))
  const lights=step(.02,eyeRay.y).mul(abs(cos(s.add(float(3.67).sub(h).div(max(.001,ray.y))).add(dent.mul(6)).mul(1.288))))
  const halo=pow(lights,30)
  const stripe=smoothstep(.95,1,cos(s.add(dent).mul(4.8)))
  let tint:Node<'vec3'>=mix(vec3(.35,.36,.38),vec3(.118,.113,.12),smoothstep(.15,.83,h))
  tint=tint.add(vec3(.12,.12,.128).mul(stripe.mul(.38).add(halo.mul(sheen)).add(exp(abs(h.sub(1.6)).negate().mul(7)).mul(1.3))))
  return mix(tint,texture(map,uvAt).rgb,visible.mul(.56).mul(sheen))
}

/** The curved enamel wall of the west hall. */
export const streetWall=(sign?:Texture):Finish=>({place,eyeRay,plain})=>{
  const d=place.x.mul(28)
  const t=clamp(d.sub(7.4).div(8.4),0,1.57079633)
  const n=vec2(sin(t),cos(t))
  const p=vec2(-24.4,-10.8).add(n.mul(8.442)).add(vec2(min(d.sub(7.4),0),min(float(20.595).sub(d),0)))
  const h=place.y.mul(3.473).add(.067)
  const r=reflect(eyeRay.xz,n)
  const face=abs(dot(normalize(eyeRay).xz,n))
  const gloss=face.oneMinus().pow2().mul(.44).add(.21)
  const panel=float(8.992).sub(p.y).div(max(.001,r.y))
  const uvAt=vec2(float(-9.844).sub(p.x).sub(panel.mul(r.x)).div(6.712),h.add(panel.mul(eyeRay.y)).sub(2.465).div(.49))
  const within=step(0,min(uvAt.x,uvAt.y)).mul(step(max(uvAt.x,uvAt.y),1))
  const roof=p.add(r.mul(float(3.68).sub(h).div(max(.001,eyeRay.y))))
  const rail=abs(mod(roof.x.add(15.37),2.44).sub(1.22))
  const spots=abs(mod(roof.y.add(13.58),1.58).sub(.79))
  const lit=step(0,eyeRay.y).mul(step(roof.x,-.4)).mul(step(-17,roof.x)).mul(step(abs(roof.y.add(4)),10))
  const halo=lit.mul(exp(rail.mul(rail).add(spots.mul(spots)).mul(-4)))
  const spot=halo.mul(exp(rail.mul(rail).add(spots.mul(spots)).mul(-65)))
  const frame=p.add(r.mul(float(9.24).sub(p.y).div(max(.001,r.y))))
  const pane=abs(mod(frame.x.add(15.05),1.26).sub(.63))
  const glazing=step(0,r.y).mul(step(abs(frame.x.add(12.6)),4)).mul(step(abs(h.add(panel.mul(eyeRay.y)).sub(1.28)),1.18))
  let seen:Node<'vec3'>=plain.add(vec3(.11,.12,.13).mul(gloss).mul(glazing).mul(smoothstep(.02,.13,pane)))
  seen=seen.add(vec3(.046,.089,.147).mul(gloss).add(vec3(.88,.9,.98).mul(spot.mul(.75).add(halo.mul(.1))).mul(gloss)))
  return sign?mix(seen,texture(sign,uvAt).rgb,within.mul(gloss)):seen
}
