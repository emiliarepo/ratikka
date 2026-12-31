import type {Node} from 'three/webgpu'
import {Fn,abs,clamp,cos,cross,dFdx,dFdy,dot,exp,float,floor,fract,fwidth,length,max,min,mix,mod,normalize,positionWorld,cameraPosition,pow,reflect,select,sign,sin,smoothstep,step,texture,vec2,vec3} from 'three/tsl'
import {initialLevel} from '../../../render/levels.js'
import {type Finish,within} from '../../parts/platforms/gleam.js'
import {painted} from '../../../render/dress.js'
import {universityBank as plan} from './public-fit.js'

type Plan=readonly [number,number]
const redFrom=plan.redEnd-plan.mouth,left=plan.apronCentre-plan.apronHalf,right=plan.apronCentre+plan.apronHalf

/** The platform floor. */
export const slabGleam:Finish=({place,eyeRay,plain})=>{
  const deck=place.mul(2.4)
  const hit=vec2(deck.x,abs(deck.y)).add(vec2(eyeRay.x,sign(deck.y).negate().mul(eyeRay.z)).mul(3.76).div(max(.08,eyeRay.y.negate())))
  const d=hit.y
  const edge=smoothstep(.015,.84,abs(d.sub(.18))).oneMinus()
  const tube=smoothstep(.04,.55,abs(d.sub(5))).oneMinus().mul(smoothstep(.54,1.17,abs(mod(hit.x,3.6).sub(1.8))).oneMinus())
  const inside=smoothstep(0,2,hit.x).mul(smoothstep(145,148,hit.x).oneMinus())
  const gloss=abs(normalize(eyeRay).y).oneMinus().pow2().mul(.29).add(.072)
  return plain.add(vec3(.96,.95,1).mul(gloss).mul(inside).mul(edge.add(tube.mul(.68))))
}

/** The glass wall behind the tracks, with neon tubes and the far platform in it. */
export const neonGlass:Finish=({place,eyeRay,plain})=>{
  const side=sign(place.x)
  const reach=float(11).div(max(.02,eyeRay.z.negate().mul(side)))
  const surface=vec2(abs(place.x).sub(1),place.y)
  const hit=surface.add(eyeRay.xy.mul(reach))
  const fascia=smoothstep(2.19,2.25,hit.y).mul(smoothstep(2.82,2.93,hit.y).oneMinus())
  const lamp=smoothstep(3.43,3.63,hit.y).mul(smoothstep(3.98,4.2,hit.y).oneMinus())
  const stone=smoothstep(-1,.4,hit.y).oneMinus().mul(.42)
  const farWall=smoothstep(.5,.57,hit.y).mul(smoothstep(2.07,2.14,hit.y).oneMinus())
  const inset=smoothstep(.7,.82,hit.y).mul(smoothstep(1.81,1.96,hit.y).oneMinus())
  const bars=smoothstep(.006,.019,abs(fract(hit.x.mul(.71)).sub(.5))).oneMinus()
  const mullion=max(inset.mul(.37),bars)
  const ribbon=mix(vec3(.32),vec3(.54,.058,.031),smoothstep(2.49,2.6,hit.y))
  const rim=smoothstep(.21,.57,abs(hit.y.sub(4.1))).oneMinus()
  const strip=smoothstep(.012,.19,abs(hit.y.sub(4.417))).oneMinus()
  const neon=surface.add(eyeRay.xy.mul(min(.51,float(.42).div(max(.01,side.negate().mul(eyeRay.z))))))
  const tube=floor(neon.x.div(1.53))
  const bend=sin(tube.mul(2.34)).mul(1.03)
  const t=fract(neon.x.div(1.53)).sub(.5)
  const arc=neon.y.sub(1.42).sub(sin(tube.mul(1.77)).mul(.43)).sub(bend.mul(t.add(t.mul(t).mul(1.35))))
  const r=length(vec2(arc,max(0,abs(t).sub(.427)).mul(1.3)))
  const power=step(-.65,cos(floor(surface.x.div(10.71)).mul(1.47).sub(2)))
  const pen=clamp(fwidth(arc),.002,.08)
  let colour:Node<'vec3'>=cos(vec3(0,2.094,4.189).add(tube.mul(2.31))).mul(.52).add(.47)
  colour=colour.mul(colour).mul(colour)
  const glow=exp(r.mul(-8)).mul(.13).add(exp(r.mul(-36)).mul(1.76))
  const spot=smoothstep(.23,.89,abs(mod(hit.x,3.6).sub(1.8))).oneMinus()
  const tubeLamp=smoothstep(.008,.04,float(.08).sub(abs(surface.y.add(eyeRay.y.mul(1.6).div(max(.02,side.negate().mul(eyeRay.z)))).sub(3.74))))
  let seen:Node<'vec3'>=plain.mul(.31)
  seen=seen.add(vec3(.24,.23,.21).mul(spot).mul(tubeLamp))
  seen=seen.add(colour.mul(glow).add(colour.add(.72).mul(smoothstep(.004,pen.add(.012),r).oneMinus()).mul(.012).div(pen.add(.012))).mul(power))
  seen=seen.add(ribbon.mul(.13).mul(fascia).add(vec3(.095).mul(lamp)).add(vec3(.1,.09,.08).mul(stone)))
  return seen.add(vec3(.028,.031,.038).mul(farWall).mul(mullion.oneMinus()).add(vec3(.06).mul(rim)).add(vec3(.11).mul(strip)))
}

/** The ceiling round the escalators is thin polished metal, and no sheet of it lies flat. Every sign and lamp breaks up into waves there. */
const waves=(p:Node<'vec2'>)=>vec2(
  sin(p.x.mul(9.3).add(sin(p.y.mul(3.1)).mul(1.7))).mul(.09).add(sin(p.x.mul(23).add(p.y.mul(5))).mul(.05)),
  sin(p.y.mul(17).add(sin(p.x.mul(4.7)).mul(1.4))).mul(.15).add(sin(p.y.mul(7.1).sub(p.x.mul(2.3))).mul(.08)))
const rippled=initialLevel.passes===3

/** The mirror ceiling over the island. It shows the floor, the escalators and the signs in ripples. */
export const mirrorGleam=(centre:number):Finish=>({place,eyeRay,map})=>{
  const p=place.sub(vec2(0,centre))
  const t=fract(p.div(vec2(.89,.71)))
  const ripple=vec2(sin(p.x.mul(29).add(p.y.mul(2.5))),sin(p.y.mul(19).add(p.x.mul(4))))
  const bent=t.sub(.5).mul(.054).add(ripple.mul(.015)).add(sin(p.mul(6).add(p.yx.mul(3))).mul(.019))
  const ray=eyeRay.xz.div(max(eyeRay.y,.02)).add(rippled?bent.add(waves(p)):bent)
  const floorAt=p.add(ray.mul(3.55))
  const red=smoothstep((redFrom-.1),redFrom+.1,floorAt.x).oneMinus().mul(smoothstep(4.1,4.3,abs(floorAt.y)).oneMinus())
  let tint:Node<'vec3'>=mix(vec3(.64,.56,.45),vec3(.35,.113,.065),red)
  const grout=abs(fract(floorAt.div(.3)).sub(.5))
  tint=tint.mul(sin(floorAt.x.mul(2.4)).mul(.096).mul(cos(floorAt.y.mul(2.6))).add(.9).sub(smoothstep(.45,.5,max(grout.x,grout.y)).mul(.07)))
  const side=max(abs(floorAt.y).sub(12),max(floorAt.x.sub(14.4),floorAt.x.negate().sub(plan.mouth)))
  tint=mix(tint,vec3(.068,.056,.055).add(ripple.y.mul(.009)),smoothstep(0,1.9,side))
  const bank=float(plan.throat+.75-plan.mouth).sub(p.x).div(ray.x.add(.00001))
  const sideAt=p.y.add(bank.mul(ray.y))
  tint=within(bank.greaterThan(0).and(bank.lessThan(3.55)).and(abs(sideAt).lessThan(4.26)),tint,tint=>{
    const rail=abs(fract(sideAt.sub(.23).div(1.44)).sub(.5))
    tint=mix(vec3(.03,.03,.036),vec3(.41,.36,.32),smoothstep(.31,.44,rail))
    tint=tint.add(vec3(.022,.52,.24).mul(smoothstep(.006,.026,abs(rail.sub(.29))).oneMinus()))
    tint=tint.mul(sin(sideAt.mul(157)).mul(.17).add(.66).add(sin(bank.mul(19)).mul(.24)))
    tint=mix(tint,vec3(.09,.08,.07).add(sin(sideAt.mul(32)).mul(.12)),smoothstep(.14,.26,sideAt))
    let uvAt:Node<'vec2'>=vec2(float(.5).sub(sideAt.div(7.84)),bank.sub(.15).div(.63).oneMinus())
    return select(min(uvAt.x,uvAt.y).greaterThan(0).and(max(uvAt.x,uvAt.y).lessThan(1)),texture(map,vec2(uvAt.x,uvAt.y.mul(158).add(737).div(1536))).bias(float(.91)).rgb.mul(1.35),tint)
  })
  const ds=float(7.27).sub(p.x).div(ray.x.add(.00001))
  const offset=p.y.add(ds.mul(ray.y))
  const screen=vec2(offset.sub(sign(offset).mul(2.35)).div(3.88).add(.5),ds.sub(.414).div(.636).oneMinus())
  tint=within(ds.greaterThan(.01).and(ds.lessThan(3.55)).and(min(screen.x,screen.y).greaterThan(0)).and(max(screen.x,screen.y).lessThan(1)),tint,tint=>{
    const row=mix(3,2,step(0,offset))
    let uvAt:Node<'vec2'>=vec2(screen.x.mul(.547),row.mul(160).add(screen.y.oneMinus().mul(158)).div(1536).oneMinus())
    uvAt=select(ray.x.lessThan(0),vec2(screen.x.oneMinus(),screen.y.oneMinus().mul(158).add(640).div(1536).oneMinus()),uvAt)
    const sign=texture(map,uvAt).bias(float(rippled?2.8:1.34)).rgb.mul(rippled?.95:1.35),edge=min(screen,screen.oneMinus())
    // A wave blurs the frame of the sign too. A sharp end looked torn.
    return rippled?mix(tint,sign,smoothstep(0,.16,min(edge.x.mul(4),edge.y))):sign
  })
  const seam=min(t,t.oneMinus())
  const joint=min(seam.x,seam.y)
  const line=smoothstep(.001,fwidth(joint).add(.0035),joint).oneMinus()
  const brightness=sin(floor(p.x.div(.89)).mul(8.73).add(floor(p.y.div(.71)).mul(24.1))).mul(.095).add(.88)
  return mix(vec3(.016).add(tint.mul(rippled?brightness.mul(.74):brightness)),vec3(.32,.29,.26),line.mul(.78))
}

/** Glass showcases across from the escalators. */
export const vitrineGleam=(middle:number):Finish=>({place,eyeRay})=>{
  const gaze=eyeRay.zy.div(max(.25,eyeRay.x))
  const col=fract(place.x.div(.945))
  const q=place.sub(vec2(middle,0)).add(gaze.mul(12)).add(col.sub(.5).mul(.09)).add(sin(place.xy.mul(7).add(place.yx.mul(4))).mul(.043))
  let tint:Node<'vec3'>=mix(vec3(.47,.43,.36),vec3(.032,.024,.021),smoothstep(.09,.89,q.y))
  const centre=smoothstep(3.21,4.41,abs(q.x)).oneMinus()
  const rail=abs(fract(q.x.add(.37).div(1.44)).sub(.5))
  const eye=smoothstep(.7,1.08,q.y).mul(smoothstep(2.56,2.73,q.y).oneMinus())
  const side=smoothstep(.09,.23,abs(fract(q.x.div(2)).sub(.5)))
  const shade=smoothstep(-.07,.1,q.x)
  const zone=smoothstep(.03,.23,abs(q.x).sub(.24))
  const grating=smoothstep(.023,.16,rail).oneMinus().mul(.18)
  tint=mix(tint,vec3(.028,.052,.059).add(side.mul(.078)),shade.mul(eye).mul(centre))
  tint=tint.add(vec3(.16,.15,.13).mul(eye).mul(zone).mul(grating))
  tint=tint.add(vec3(.11).mul(centre).mul(smoothstep(.01,.048,rail).oneMinus()))
  tint=tint.add(vec3(.01,.42,.18).mul(centre).mul(smoothstep(.01,.067,rail).oneMinus()).mul(smoothstep(1.81,2.4,q.y).oneMinus()))
  tint=tint.add(vec3(.51,.029,.017).mul(smoothstep(.13,.25,abs(q.y.sub(2.95))).oneMinus()).mul(centre))
  tint=tint.add(vec3(.38).mul(smoothstep(.13,.26,abs(q.y.sub(2.48))).oneMinus()).mul(centre))
  const strip=smoothstep(.01,.08,abs(place.y.sub(1.11))).oneMinus()
  return tint.mul(sin(place.x.mul(27).add(place.y)).mul(.027).add(.89)).add(col.mul(.01)).add(strip.mul(.023))
}

/** The mirror ceiling at the foot of the escalators. */
export const landingCeiling=(board:number):Finish=>({place,eyeRay,map})=>{
  const p=place
  const tile=fract(p.div(.72))
  const wave=vec2(sin(p.x.mul(21).add(p.y.mul(4))),cos(p.y.mul(22).sub(p.x.mul(4))))
  const bend=tile.sub(.5).mul(.092).add(wave.mul(.022)).add(vec2(sin(p.y.mul(6).add(p.x)),cos(p.x.mul(5).sub(p.y))).mul(.025))
  const ray=eyeRay.xz.div(max(.06,eyeRay.y)).add(rippled?bend.add(waves(p)):bend)
  const foot=p.add(ray.mul(3.55))
  let wall:Node<'float'>=mix(float(left),right,step(0,ray.y)).sub(p.y).div(ray.y.add(.00001))
  wall=within(p.x.add(wall.mul(ray.x)).greaterThan(plan.throat),wall,wall=>{
    wall=wall.add(float(plan.wing).div(max(abs(ray.y),.0001)))
    return select(p.x.add(wall.mul(ray.x)).lessThan(plan.throat),float(plan.throat).sub(p.x).div(ray.x.add(.00001)),wall)
  })
  wall=select(p.x.add(wall.mul(ray.x)).greaterThan(plan.mouth).or(wall.lessThan(0)),float(3.55),wall)
  wall=min(wall,3.55)
  const bank=p.x.negate().div(ray.x.add(.00001))
  const red=step(plan.redEnd,foot.x).oneMinus().mul(step(4.26,abs(foot.y.sub(.65))).oneMinus())
  let floorTint:Node<'vec3'>=mix(vec3(.57,.48,.4),vec3(.28,.11,.076),red)
  const spot=abs(fract(foot.sub(vec2(.3,-.42)).div(vec2(2.4,1.92))).sub(.5))
  floorTint=floorTint.mul(red.mul(smoothstep(.068,.095,max(spot.x,spot.y)).oneMinus()).mul(.59).oneMinus())
  let tint:Node<'vec3'>=mix(vec3(.04,.067,.11),vec3(.35,.34,.33),smoothstep(.1,2.8,wall))
  tint=mix(tint,floorTint,smoothstep(3.46,3.55,wall))
  tint=within(ray.x.lessThan(0).and(bank.lessThan(wall)).and(abs(p.y.add(bank.mul(ray.y)).sub(.65)).lessThan(4.29)),tint,tint=>{
    const w=p.y.add(bank.mul(ray.y))
    const rail=abs(fract(w.add(.72).div(1.44)).sub(.5))
    tint=mix(vec3(.024,.026,.031),vec3(.54,.55,.49),smoothstep(.24,.45,rail))
    tint=tint.add(vec3(.04,.68,.26).mul(smoothstep(.04,.52,abs(w.add(.48))).oneMinus()))
    const glazing=smoothstep(.89,.99,w)
    const lift=mix(vec3(.028,.033,.036),vec3(.45,.43,.38),smoothstep(.2,.29,abs(fract(w.div(.985)).sub(.5))))
    tint=mix(tint,lift,glazing)
    return tint.add(vec3(.71,.03,.01).mul(smoothstep(.04,.3,abs(w.add(2.18))).oneMinus()))
  })
  const ds=float(board).sub(p.x).div(ray.x.add(.00001))
  const uvAt=vec2(float(.44).sub(p.y).sub(ds.mul(ray.y)).div(7.84).add(.5),float(.8).sub(ds).div(.63))
  tint=select(ds.greaterThan(0).and(ds.lessThan(wall)).and(min(uvAt.x,uvAt.y).greaterThan(0)).and(max(uvAt.x,uvAt.y).lessThan(1)),texture(map,uvAt).bias(float(rippled?2.8:1.2)).rgb.mul(rippled?.95:1.35),tint)
  const plate=abs(fract(p.x.mul(.91).add(p.y.mul(.41))).sub(.5))
  tint=tint.mul(plate.mul(.22).add(.82).add(wave.x.mul(.08)))
  const edge=min(tile,tile.oneMinus())
  const seam=min(edge.x,edge.y)
  const joint=smoothstep(.002,fwidth(seam).add(.004),seam).oneMinus()
  return mix(vec3(.018).add(tint.mul(sin(p.x.mul(2).add(p.y.mul(3))).mul(.12).add(.67))),vec3(.74,.67,.59),joint.mul(.72))
}

/** Shop windows. */
export const shopGlass:Finish=({place,eyeRay,plain})=>{
  const n=normalize(cross(dFdx(eyeRay),dFdy(eyeRay)))
  const ray=reflect(normalize(eyeRay),n)
  const angle=clamp(abs(dot(ray,n)).oneMinus(),0,1)
  const panel=fract(place.y.mul(6))
  const window=smoothstep(.793,.844,panel).oneMinus()
  const hit=ray.mul(6.9).add(eyeRay)
  const lamp=exp(abs(hit.y.sub(2.67)).mul(-8))
  const fascia=exp(abs(hit.y.sub(2.23)).mul(-13)).mul(smoothstep(-.4,.4,sin(hit.x.mul(1.92).add(hit.z.mul(.27)))).mul(.56).add(.44))
  const iron=smoothstep(.007,.029,abs(fract(hit.z.add(hit.x).mul(.52)).sub(.5))).oneMinus()
  const dusk=angle.pow2().mul(.47).add(.34)
  const glass=vec3(.12,.12,.103).add(vec3(.48,.47,.44).mul(lamp)).add(vec3(.19,.035,.01).mul(fascia))
  let seen:Node<'vec3'>=plain.mul(smoothstep(.03,.24,panel).mul(.23).add(.78))
  return seen.add(glass.mul(iron.mul(.61).oneMinus()).add(vec3(.038,.042,.049).mul(sin(hit.z.mul(4).sub(hit.x)))).mul(window.mul(dusk)))
}

/** Red stone at the foot of the escalators. */
export const redGranite:Finish=({place,eyeRay,plain})=>{
  const p=place.mul(2.4)
  const hit=p.add(eyeRay.xz.mul(3.47).div(max(.06,eyeRay.y.negate())))
  const uvAt=abs(fract(hit.sub(vec2(1,-.51)).div(vec2(2.08,1.98))).sub(.5))
  const led=smoothstep(.2,.47,uvAt.x).mul(smoothstep(.27,.48,uvAt.y))
  const edge=smoothstep(.01,.65,abs(hit.y.add(.04))).oneMinus()
  const side=smoothstep(.1,.77,abs(abs(hit.y.sub(.56)).sub(4.31))).oneMinus()
  const glare=abs(normalize(eyeRay).y).oneMinus().pow2().mul(.049).add(.007)
  const bank=p.x.negate().div(min(-.016,eyeRay.x))
  const point=p.y.add(bank.mul(eyeRay.z))
  const falling=abs(eyeRay.y.mul(bank))
  const rail=abs(fract(point.add(.72).div(1.44)).sub(.5))
  let green:Node<'float'>=smoothstep(0,.073,abs(rail.sub(.29))).oneMinus().mul(smoothstep(1,3.4,falling).oneMinus())
  green=green.mul(smoothstep(1.5,2.3,abs(point.add(1.36))).oneMinus().mul(smoothstep(.02,.24,falling)))
  const fixture=exp(dot(uvAt.sub(.5),uvAt.sub(.5)).mul(-30)).mul(smoothstep(11,14,hit.x).oneMinus()).mul(smoothstep(-1,1,hit.x))
  const border=smoothstep(.1,2.67,abs(abs(p.y.sub(.65)).sub(4.31))).oneMinus()
  let seen:Node<'vec3'>=plain.mul(sin(p.x.mul(3)).mul(.038).add(.89).add(cos(p.y.mul(3)).mul(.06)).sub(border.mul(.36).mul(smoothstep(3,6,p.x).oneMinus())))
  seen=seen.add(vec3(.018,.077,.048).mul(green).add(vec3(.99,.88,.81).mul(fixture.mul(.037))))
  return seen.add(vec3(.59,.53,.44).mul(led).add(vec3(.1,.52,.21).mul(edge)).add(vec3(.48,.32,.16).mul(side)).mul(glare))
}

/** The floor of the shared hall: ceiling lamps, the escalators, dark inlays, the oak table and shade under the columns. */
export const hallFloorGleam=(bankAxis:Plan,columns:readonly (readonly [number,number,...unknown[]])[]):Finish=>({place,eyeRay,plain})=>{
  const p=place.mul(.31)
  const toBank=p.sub(vec2(plan.from[0],plan.from[2]))
  const axis=vec2(...bankAxis)
  const side=vec2(axis.y.negate(),axis.x)
  const bank=vec2(dot(toBank,axis),dot(toBank,side))
  const lane=smoothstep(-204,-194,p.y).mul(smoothstep(-163,-156,p.y).oneMinus())
  const approach=smoothstep(3,4.7,abs(bank.y.sub(.48))).oneMinus().mul(smoothstep(-17,-11,bank.x)).mul(smoothstep(-1,1,bank.x).oneMinus())
  const stripe=abs(fract(bank.x.add(3.475).div(1.4).add(.5)).sub(.5))
  const ends=smoothstep(-21.05,-21,bank.x).mul(smoothstep(-3.33,-3.32,bank.x).oneMinus())
  const first=max(-3.74,float(-8.56).sub(bank.x.mul(.51)))
  const width=smoothstep(first,first.add(.023),bank.y)
  const green=ends.mul(width).mul(smoothstep(5.04,5.06,bank.y).oneMinus()).mul(smoothstep(.107,min(.21,fwidth(stripe)).add(.111),stripe).oneMinus())
  const q=p.add(eyeRay.xz.mul(3.48).div(max(.12,eyeRay.y.negate())))
  const lights=abs(fract(q.sub(vec2(83,-233)).div(vec2(1.65,1.94)).add(.5)).sub(.5))
  let lamp:Node<'float'>=exp(dot(lights,lights).mul(-27))
  lamp=lamp.mul(smoothstep(-.27,.28,sin(q.x.mul(1.63).add(q.y.mul(1.53)))).mul(.73).add(.27))
  const aisle=smoothstep(1.1,4.35,abs(p.x.sub(86.5))).oneMinus()
  const glint=min(.43,abs(normalize(eyeRay).y).oneMinus().pow2())
  const lit=max(approach,lane.mul(aisle))
  const gloss=glint.mul(.226).add(.026).mul(lit)
  const run=max(0,bank.x.negate().div(max(.03,dot(eyeRay.xz,axis))))
  const spread=bank.y.add(dot(eyeRay.xz,side).mul(run))
  const rail=smoothstep(.05,.4,abs(fract(spread.add(1.59).div(1.34)).sub(.5))).oneMinus().mul(smoothstep(1,4,abs(spread.add(1.4))).oneMinus())
  const reflected=smoothstep(.1,.45,run.negate().mul(eyeRay.y)).mul(smoothstep(1.82,3.8,run.negate().mul(eyeRay.y)).oneMinus())
  const glass=mix(vec3(.05,.09,.08),vec3(.11,.41,.29),rail)
  const edge=smoothstep(2.9,5.53,abs(bank.y.sub(.45)))
  const damper=edge.mul(.09).add(smoothstep(1,4.7,abs(p.x.sub(86.5))).mul(.092).mul(lane))
  let inlay:Node<'float'>=smoothstep(.11,.132,abs(p.x.sub(clamp(p.y.add(194.53).mul(.2).add(83.45),82,86.35)))).oneMinus()
  inlay=inlay.mul(smoothstep(-195.1,-195,p.y).mul(smoothstep(-163,-162.9,p.y).oneMinus()))
  const pool=cos(p.x.mul(3.8)).mul(.45).mul(cos(p.y.mul(3.24))).add(.54)
  let shade:Node<'float'>=float(0)
  for(const [s,w] of columns)shade=max(shade,exp(length(bank.sub(vec2(s,w))).mul(-1.85)))
  const ticket=length(bank.sub(vec2(-6.93,5.84)).mul(vec2(1,.72)))
  shade=max(shade,exp(ticket.mul(-2.7)))
  const light=pool.mul(.065).add(.615).add(lit.mul(.12)).sub(damper).sub(shade.mul(.47))
  const base=plain.mul(light).mul(mix(vec3(1),vec3(.39,.62,.44),green))
  const wood=p.sub(vec2(86.32,-178.4)).div(vec2(3.82,5.14))
  const panel=smoothstep(.988,1,length(wood)).oneMinus()
  const seam=abs(fract(p.y.mul(6.2)).sub(.5))
  const plank=sin(p.y.mul(71)).mul(.07).add(.54).add(cos(p.x.mul(3.47).add(p.y.mul(51))).mul(.05))
  const oak=vec3(.91,.67,.47).mul(plank.sub(smoothstep(.48,.498,seam).mul(.13)))
  let seen:Node<'vec3'>=mix(mix(base,vec3(.039,.032,.038),inlay),oak,panel)
  const lightwell=exp(abs(length(wood).sub(1)).mul(-3.3))
  seen=seen.add(vec3(.21,.096,.07).mul(lightwell))
  const front=smoothstep(-188,-181,p.y).mul(smoothstep(-166,-162,p.y).oneMinus())
  seen=seen.add(vec3(.22,.13,.048).mul(front).mul(exp(abs(p.x.sub(89.86)).negate().mul(1.12))))
  seen=seen.add(vec3(.91,.97,1).mul(lamp).mul(gloss).add(glass.mul(reflected).mul(approach).mul(.23)))
  return seen.add(vec3(.1,.033,.024).mul(smoothstep(2.5,3.2,run.negate().mul(eyeRay.y))).mul(smoothstep(3.2,3.55,run.negate().mul(eyeRay.y)).oneMinus()).mul(approach))
}

/** The perforated metal ceiling over it. */
export const metalCeilingGleam=(bankAxis:Plan,bankAcross:Plan):Finish=>({place,eyeRay,plain})=>{
  const p=place.mul(vec2(.79,1.29))
  const cell=p.sub(vec2(83,-233)).div(vec2(1.65,1.94))
  const d=fract(cell.add(.5)).sub(.5)
  const lamp=exp(dot(d,d).mul(-12))
  const opening=exp(dot(d.mul(vec2(.68,1)),d.mul(vec2(.68,1))).mul(-11))
  const panel=step(.5,mod(floor(cell.x.add(.5)).add(floor(cell.y.add(.5))),2))
  const key=mix(lamp,opening,panel)
  const q=p.add(eyeRay.xz.mul(1.1).div(max(.12,eyeRay.y)))
  let lit:Node<'float'>=exp(abs(dot(q.sub(vec2(89.45,-204.35)),vec2(...bankAxis))).mul(-7))
  lit=lit.mul(smoothstep(4,4.7,abs(dot(q.sub(vec2(89.45,-204.35)),vec2(...bankAcross)).sub(.61))).oneMinus())
  const shade=sin(p.x.mul(1.1).add(p.y.mul(.34))).mul(.073).add(.52).add(key.mul(.18))
  let seen:Node<'vec3'>=plain.mul(shade)
  return seen.add(vec3(.19,.187,.213).mul(key).add(vec3(.079,.025,.018).mul(lit)))
}

/** Brushed steel of the escalators and lifts. It gleams wherever the paint is a middling grey. */
export const brushed=Fn(()=>{
  const n=normalize(cross(dFdx(positionWorld),dFdy(positionWorld)))
  const d=normalize(positionWorld.sub(cameraPosition))
  const ray=reflect(d,n)
  const colour=painted
  const value=max(max(colour.r,colour.g),colour.b)
  const neutral=smoothstep(.043,.21,value.sub(min(min(colour.r,colour.g),colour.b))).oneMinus()
  const share=neutral.mul(smoothstep(.011,.09,value)).mul(smoothstep(.49,.81,value).oneMinus())
  const x=dot(positionWorld.xz.add(ray.xz.mul(4.1)),vec2(.89975,.43641))
  const y=positionWorld.y.add(.36).add(ray.y.mul(2.25))
  const gloss=cos(x.mul(1.33)).mul(.19).add(.59).add(sin(x.mul(6.6)).mul(.13)).add(sin(x.mul(9.71).add(y.mul(.31))).mul(.09))
  const bars=abs(fract(x.mul(.33)).sub(.5))
  const lamp=exp(bars.mul(-28)).add(pow(abs(sin(y.mul(3.77).add(x.mul(.16)))),21).mul(.18))
  const green=exp(abs(float(.33).sub(bars)).mul(-8)).mul(cos(x.mul(.83)).mul(.31).add(.34))
  let polished:Node<'vec3'>=colour.mul(gloss).add(vec3(.96,.91,.82).mul(lamp).mul(.22)).add(vec3(.028,.08,.056).mul(green))
  polished=polished.mul(smoothstep(0,.54,min(abs(positionWorld.y.add(22)),abs(positionWorld.y.add(.36)))).oneMinus().mul(.56).oneMinus())
  return mix(colour,polished,share)
})()
