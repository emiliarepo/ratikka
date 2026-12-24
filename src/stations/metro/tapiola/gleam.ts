import type {Texture} from 'three'
import type {Node} from 'three/webgpu'
import {abs,clamp,cos,dot,float,floor,fract,fwidth,length,materialOpacity,max,min,mix,mod,normalize,select,sign,sin,smoothstep,step,texture,vec2,vec3,vec4} from 'three/tsl'
import {ink} from '../../../render/dress.js'
import {type Finish,within} from '../../parts/platforms/gleam.js'
import {bankWidth,islandLift,islandLobby} from './layout.js'

export const lampPitch=3.3,lampSpacing=2.79

interface Row {readonly v:number;readonly height:number}

/** The nearest bowl lamp to a place on the ceiling: its row, and how far it is. Every other row is shifted by half a step. */
function bowls(lamp:Node<'vec2'>){
  const row=floor(lamp.y.div(lampSpacing).add(.5))
  const phase=mod(row,2).mul(.5)
  return {row,bowl:length(vec2(fract(lamp.x.sub(45).div(lampPitch).add(phase)).sub(.5).mul(lampPitch),lamp.y.sub(row.mul(lampSpacing))))}
}

/** The glass screen of the east passage, with the sign and the ceiling lamps in it. */
export const passageGlass=(half:number,run:number,label:Row):Finish=>({place,eyeRay,map})=>{
  const p=place
  const r=normalize(eyeRay)
  const glow=smoothstep(2.94,3.54,p.y)
  const seam=smoothstep(.003,fwidth(p.x).add(.012),abs(mod(p.x,1.52).sub(.76))).oneMinus()
  const low=smoothstep(.12,1.76,p.y).oneMinus()
  let seen:Node<'vec3'>=vec3(.39,.379,.357).add(vec3(.36,.43,.59).mul(glow)).sub(low.mul(.106))
  seen=seen.mul(cos(p.x.sub(1.42).mul(2.224)).mul(.07).add(.86))
  const t=p.x.div(max(.001,r.x.negate()))
  const signFace=vec2(float(half).sub(r.z.mul(t)),p.y.add(r.y.mul(t)))
  const uvAt=vec2(float(3.35).sub(signFace.x).div(6.34),signFace.y.sub(2.424).div(.542))
  seen=within(r.x.lessThan(0).and(t.greaterThan(0)).and(min(uvAt.x,uvAt.y).greaterThan(0)).and(max(uvAt.x,uvAt.y).lessThan(1)),seen,seen=>{
    const reflection=texture(map,vec2(uvAt.x,uvAt.y.mul(label.height).add(label.v))).rgb
    return mix(seen,reflection,abs(r.z).oneMinus().pow2().mul(.25).add(.21))
  })
  const ceiling=float(3.4).sub(p.y).div(max(r.y,.001))
  const crossing=p.x.add(r.x.mul(ceiling))
  const light=abs(abs(float(half).sub(r.z.mul(ceiling))).sub(1.4))
  const span=abs(mod(crossing.sub(1.42).add(1.4125),2.825).sub(1.4125))
  const inRange=step(.02,r.y).mul(step(.1,crossing)).mul(step(crossing,run))
  seen=seen.add(vec3(.29).mul(inRange).mul(smoothstep(.15,.55,light).oneMinus()).mul(smoothstep(.019,.12,span).oneMinus()))
  return seen.mul(seam.mul(.18).oneMinus().mul(mix(.28,1,step(.077,p.y))))
}

/** White enamel by the escalators. It mirrors the arrival signs. */
export const glossGleam=(board:Texture,west:Row,east:Row):Finish=>({place,eyeRay})=>{
  const p=place
  const r=normalize(eyeRay)
  const dir=select(p.x.lessThan(45),float(1),float(-1))
  const front=select(dir.greaterThan(0),float(islandLobby.westFoot+islandLobby.depth),float(islandLobby.eastFoot-islandLobby.depth))
  const wing=float(bankWidth(3)/2+.065)
  const t=front.sub(p.x).mul(dir).div(max(.001,r.x.mul(dir)))
  const uvAt=vec2(dir.mul(sign(r.z).mul(wing).sub(r.z.mul(t))).div(wing.mul(2)).add(.5),p.y.add(r.y.mul(t)).sub(2.692).div(.556))
  const grazing=abs(r.z).oneMinus().pow2()
  let seen:Node<'vec3'>=ink.mul(vec3(.86,.95,.94))
  seen=within(r.x.mul(dir).greaterThan(0).and(t.greaterThan(0)).and(min(uvAt.x,uvAt.y).greaterThan(0)).and(max(uvAt.x,uvAt.y).lessThan(1)),seen,seen=>{
    const row=select(dir.greaterThan(0),float(west.v),float(east.v))
    const signLight=texture(board,vec2(uvAt.x,row.add(uvAt.y.mul(west.height)))).rgb
    return mix(seen,signLight,grazing.mul(.38).add(.33))
  })
  const high=float(10.214).sub(p.y)
  const hit=abs(wing.sub(abs(r.z).mul(high).div(max(.001,r.y))))
  const ribbon=smoothstep(.028,.16,abs(hit.sub(2.5))).oneMinus()
  const glint=smoothstep(.03,.27,high).oneMinus()
  return seen.add(vec3(.38,.41,.42).mul(glint.add(ribbon.mul(step(.01,r.y)).mul(grazing.mul(.27).add(.63)))))
}

/** The floor of the shopping gallery. */
export const concourseGleam:Finish=({place,eyeRay,map,plain})=>{
  const p=place.mul(1.8)
  const ray=eyeRay.xz.div(max(.06,eyeRay.y.negate()))
  const noise=texture(map,place.mul(1.73)).r.sub(.68).mul(.09).add(sin(p.x.mul(41).add(sin(p.y.mul(25)))).mul(.021))
  const hit=p.add(ray.mul(noise.add(3.092)))
  const gallery=step(3,p.x).mul(step(p.x,115)).mul(step(abs(p.y),1.762))
  const pool=cos(p.x.sub(1.25).mul(6.283).div(2.5)).mul(.12).add(.86)
  const fade=smoothstep(.71,1.76,abs(p.y)).mul(.41).oneMinus()
  const lamp=smoothstep(.05,.52,abs(mod(hit.x,2.5).sub(1.25))).oneMinus().mul(smoothstep(.19,.62,abs(abs(hit.y).sub(.95))).oneMinus())
  let seen:Node<'vec3'>=plain.mul(mix(vec3(.94),vec3(1,.945,.84).mul(pool).mul(fade),gallery))
  return seen.add(vec3(.12,.115,.104).mul(lamp).mul(gallery))
}

/** The floors of both ticket halls and of the tunnel to the east. */
export const lobbyGleam:Finish=({place,eyeRay,map,plain})=>{
  const p=place.mul(1.8)
  const ray=eyeRay.xz.div(max(.06,eyeRay.y.negate()))
  const noise=texture(map,place.mul(1.73)).r.sub(.68).mul(.042).add(sin(p.x.mul(51).add(sin(p.y.mul(25)))).mul(.01))
  const hit=p.add(ray.mul(noise.add(3.395)))
  const grazing=abs(normalize(eyeRay).y).oneMinus().pow2()
  const east=p.x.greaterThan(45)
  const start=select(east,float(101.64),float(-20.95))
  const fixture=abs(mod(hit.sub(vec2(start.add(.72),select(east,float(-6.97),float(-1.82)))).add(vec2(.72,1.39)),vec2(1.44,2.78)).sub(vec2(.72,1.39)))
  let lamps:Node<'float'>=smoothstep(.028,.24,fixture.x).oneMinus().mul(smoothstep(.23,.52,fixture.y).oneMinus())
  lamps=lamps.mul(step(start,hit.x).mul(step(hit.x,select(east,float(108.19),float(-9.13)))).mul(step(abs(hit.y),8.56)))
  const down=vec2(-.121,.99265)
  const right=vec2(down.y,down.x.negate())
  const run=p.sub(vec2(104.9,10.38))
  const extent=dot(run,down)
  const side=dot(run,right)
  const tunnel=smoothstep(0,3.4,extent).mul(smoothstep(24,28,extent).oneMinus()).mul(smoothstep(3.28,3.8,abs(side)).oneMinus())
  const row=dot(hit.sub(vec2(104.9,10.38)),down).sub(4.88)
  const lamp=abs(abs(dot(hit.sub(vec2(104.9,10.38)),right)).sub(1.4))
  const ribbon=smoothstep(.19,.62,lamp).oneMinus().mul(smoothstep(.03,.24,abs(mod(row.add(1.4125),2.825).sub(1.4125))).oneMinus())
  const lit=cos(extent.sub(4.88).mul(2.224)).mul(.087).add(.47).mul(smoothstep(1.23,3.27,abs(side)).mul(.62).oneMinus())
  const front=p.add(ray.mul(noise.add(2.695)))
  const band=abs(dot(front.sub(vec2(104.9,10.38)),down).sub(3.46))
  let led:Node<'float'>=tunnel.mul(smoothstep(.04,1.08,band).oneMinus()).mul(smoothstep(2.74,3.44,abs(dot(front.sub(vec2(104.9,10.38)),right))).oneMinus())
  const edge=min(abs(front.x.add(16.96)),abs(front.x.add(9.28))).mul(step(p.x,45)).add(abs(front.x.sub(101.88)).mul(step(45,p.x)))
  led=led.add(smoothstep(.02,.92,edge).oneMinus().mul(smoothstep(2.34,3.05,abs(front.y.sub(.34))).oneMinus()))
  const track=abs(abs(hit.y.sub(.34)).sub(2.51))
  const line=smoothstep(.03,.27,track).oneMinus().mul(step(start,hit.x)).mul(step(hit.x,select(east,float(108),float(-8.97))))
  const wall=select(east,abs(p.x.sub(104.9)),abs(p.x.add(16.93)))
  const light=float(.81).sub(smoothstep(2.44,4.41,wall).mul(.32))
  let seen:Node<'vec3'>=plain.mul(mix(vec3(1,.977,.95).mul(light),vec3(1,.941,.83).mul(lit),tunnel))
  seen=seen.add(vec3(.5,.46,.39).mul(lamps.add(line).mul(tunnel.oneMinus()).add(ribbon.mul(.62).mul(tunnel))).mul(grazing.mul(.47).add(.21)))
  return seen.add(vec3(.37,.2,.16).mul(led).mul(grazing.mul(.39).add(.15)))
}

/** The platform floor: sign bands, bowl lamps, the coloured pillars and the end walls. */
export const floorGleam:Finish=({place,eyeRay,map,plain})=>{
  const p=place.mul(1.8)
  const dir=eyeRay.xz.div(max(.06,eyeRay.y.negate()))
  const noise=texture(map,place.mul(1.73)).r.sub(.68).mul(.09).add(sin(p.x.mul(41).add(sin(p.y.mul(25)))).mul(.021))
  const hit=p.add(dir.mul(noise.add(3.52)))
  const inside=smoothstep(0,2,hit.x).mul(smoothstep(88,90,hit.x).oneMinus())
  const dist=abs(hit.y).sub(9)
  const ribbon=mix(vec3(.71,.81,1),vec3(.98,.06,.02),smoothstep(.2,.8,dist))
  let sheen:Node<'vec3'>=ribbon.mul(smoothstep(.07,1.12,abs(dist)).oneMinus()).mul(inside)
  const lamp=p.add(dir.mul(noise.add(8.45)))
  const {row,bowl}=bowls(lamp)
  sheen=sheen.add(vec3(.46,.395,.32).mul(smoothstep(.32,1.93,bowl).oneMinus()).mul(step(0,lamp.x)).mul(step(lamp.x,90)).mul(step(abs(row),2)))
  const pillar=p.add(dir.mul(noise.add(1.85)))
  const face=abs(mod(pillar.x.sub(.5),15).sub(7.5))
  const panel=smoothstep(.12,1,abs(face.sub(1.11))).oneMinus().mul(smoothstep(.33,1.37,abs(pillar.y)).oneMinus())
  sheen=sheen.add(mix(vec3(.8,.19,.09),vec3(.19,.42,.98),smoothstep(0,1.4,face)).mul(panel).mul(step(19,pillar.x)).mul(step(pillar.x,72)))
  const grazing=abs(normalize(eyeRay).y).oneMinus().pow2()
  const front=p.add(dir.mul(noise.add(3.04)))
  const endSign=abs(min(front.x,float(90).sub(front.x)).sub(8.8))
  const endBand=mix(vec3(.86,.06,.02),vec3(.69,.75,.9),smoothstep(.2,.8,endSign))
  sheen=sheen.add(endBand.mul(smoothstep(.18,1.08,endSign).oneMinus()).mul(smoothstep(2.9,3.35,abs(front.y.sub(.34))).oneMinus()))
  return plain.add(sheen.mul(grazing.mul(.248).add(.082)))
}

/** Bowl lamps in the long glass wall. */
export const paneGleam:Finish=({place,eyeRay,plain})=>{
  const p=place.mul(6)
  const depth=float(8.46).sub(p.y).div(max(.001,eyeRay.y))
  const lamp=vec2(p.x,-8.25).add(vec2(eyeRay.x,eyeRay.z.negate()).mul(depth))
  const {row,bowl}=bowls(lamp)
  const hit=step(0,depth).mul(step(0,lamp.x)).mul(step(lamp.x,90)).mul(step(abs(row),2))
  return plain.add(vec3(.135,.13,.115).mul(hit).mul(smoothstep(1.11,1.31,bowl).oneMinus()))
}

/** Glass across the end of the platform. It is clear but for what it mirrors. */
export const frontGleam:Finish=({place,eyeRay})=>{
  const p=place.mul(6)
  const depth=float(8.46).sub(p.y).div(max(.001,eyeRay.y))
  const lamp=vec2(8.735,p.x).add(vec2(abs(eyeRay.x),eyeRay.z).mul(depth))
  const {row,bowl}=bowls(lamp)
  const reflection=smoothstep(1.05,1.39,bowl).oneMinus().mul(step(abs(row),2)).mul(step(0,depth)).mul(step(lamp.x,81))
  const grazing=abs(normalize(eyeRay).x).oneMinus().pow2()
  const seen=vec3(.024,.043,.039).add(vec3(.28,.28,.24).mul(reflection)).add(vec3(.06,.069,.083).mul(grazing))
  const alpha=clamp(reflection.mul(.33).add(.33).add(grazing.mul(.35)),.27,.87)
  return vec4(seen,alpha.div(materialOpacity))
}

/** The lift shaft. */
export const shaftGleam:Finish=({place,eyeRay,plain})=>{
  const p=place.mul(6)
  const depth=float(8.46).sub(p.y).div(max(.001,eyeRay.y))
  const lamp=vec2(islandLift.front,p.x).add(vec2(abs(eyeRay.x),eyeRay.z).mul(depth))
  const {row,bowl}=bowls(lamp)
  const reflection=smoothstep(1.05,1.39,bowl).oneMinus().mul(step(abs(row),2))
  let seen:Node<'vec3'>=plain.add(vec3(.061,.069,.081).add(vec3(.195,.183,.16).mul(reflection)))
  return seen.add(vec3(.041,.045,.054).mul(abs(normalize(eyeRay).x).oneMinus().pow2()))
}
