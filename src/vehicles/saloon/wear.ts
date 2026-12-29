import {abs,cos,dot,float,floor,fract,fwidth,length,max,min,mix,normalLocal,normalView,positionGeometry,positionView,positionViewDirection,
  reflect,sin,smoothstep,step,varying,vec2,vec3} from 'three/tsl'
import {initialLevel} from '../../render/levels.js'
import {lying,surfaceWater} from '../../render/materials.js'
import {grain,speck} from '../../render/gpu/grain.js'

// Coordinates stay with the car, including when a section swings on a curve.
const p=varying(positionGeometry),one=float(1)
/** How much of the car a pixel spans, in metres. */
export const pixel=length(fwidth(p))
const visible=one.sub(smoothstep(3,8,length(positionView)))
const finely=one.sub(smoothstep(.002,.009,pixel))
const cloth=vec2(p.x,p.y.add(p.z))
const fleck=speck(floor(cloth.mul(185))).sub(.5).mul(finely)
const worn=one.sub(abs(dot(normalView,positionViewDirection)))
/** The sheen of the pile at its edges. */
export const pile=vec3(.87,.86,.72).mul(worn.pow2().mul(.058).mul(visible))

// Pale and dark chips in the rubber, each with its own shape, survive the first metre. The softer polish along
// the aisle stays visible after individual grains have merged.
const bed=p.xz.mul(142),grit=speck(floor(bed)).toVar()
const chip=fract(bed).sub(.5).add(fract(vec2(17.3,41.9).mul(grit)).sub(.5).mul(.4)).mul(vec2(1,fract(grit.mul(7.7)).mul(.7).add(.8)))
const chips=grit.pow2().mul(grit).mul(1.8).sub(one.sub(grit).pow2().pow2().mul(.7)).mul(one.sub(smoothstep(.27,.42,length(chip)))).sub(.065)
  .mul(one.sub(smoothstep(.003,.013,pixel)))
const wash=grain(p.xz.mul(vec2(4,1.3))).sub(.5)
const lane=one.sub(smoothstep(.18,.72,abs(p.x.add(wash.mul(.12)))))
const shine=one.sub(abs(dot(normalView,positionViewDirection))).pow2().mul(.48)

// Two staggered rows of salt-stained soles lead across each vestibule.
// Break up both the wet centres and their pale rims with the same grit.
const across=abs(p.x),stride=across.mul(1.86)
const pace=vec2(stride,p.z.mul(1.76).add(floor(stride).mul(.5)))
const seed=speck(floor(pace)).toVar()
const sole=fract(pace).sub(.5)
const toe=sole.x.add(seed.sub(.5).mul(.23))
const width=sole.y.add(toe.mul(seed.sub(.5))).add(seed.sub(.5).mul(.32))
const heel=length(vec2(toe.sub(.179).mul(13),width.mul(11)))
const ball=length(vec2(toe.add(.093).mul(6.6),width.mul(9.2)))
const edge=min(heel,ball).add(grit.mul(.46))
const salt=smoothstep(.78,1.18,edge).sub(smoothstep(1.18,1.48,edge))
const print=salt.mul(1.28).sub(one.sub(smoothstep(.8,1.15,edge)).mul(.34))
const wet=lying.mul(smoothstep(.05,1.05,across)).mul(smoothstep(.29,.81,seed))
// While it rains the same soles leave dark water, which shines against the light. They dry long before the street does.
const water=(initialLevel.compact?surfaceWater:smoothstep(.45,1,surfaceWater)).mul(smoothstep(.02,.6,across)).mul(smoothstep(.17,.6,seed)).mul(one.sub(smoothstep(.8,1.22,edge)))
const sand=step(.982,speck(floor(p.xz.mul(265)))).mul(lying).mul(.62).mul(finely)
const dirt=wet.mul(print.add(chips.mul(.46)).add(wash.mul(.55))).add(sand)

// The old tram has transverse stairs at the doors and longitudinal
// stairs to the raised saloon. Train steps run across the full aisle.
const ribs=(along:typeof p.x)=>sin(along.mul(335)).mul(one.sub(smoothstep(.006,.016,pixel)))
export const trainRibs=ribs(p.z).mul(smoothstep(.62,.73,p.y)).mul(one.sub(smoothstep(.97,1.08,p.y)))
export const tramRibs=ribs(mix(p.z,p.x,smoothstep(2.05,2.08,abs(p.z))))
  .mul(smoothstep(.52,.545,p.y)).mul(one.sub(smoothstep(.74,.87,p.y)))
export const tread=max(.18,one.add(lane.mul(.3).sub(.16).add(wash.mul(.17)).add(chips)
  .add(shine).add(dirt).add(water.mul(shine.mul(2.6).sub(.27))).mul(visible)))

/** Short scratches, each its own way: one in a part `share` of the squares of `size` metres, and `thick` metres to each side. */
const scratches=(size:number,offset:number,thick=.0007,share=.44)=>{
  const at=vec2(p.x.add(p.z),p.y.add(p.z.mul(.32))).div(size).add(offset),cell=floor(at),own=speck(cell.add(offset)).toVar()
  const turn=own.mul(37),way=vec2(cos(turn),sin(turn)),from=fract(at).sub(.5)
  const across=abs(dot(from,vec2(way.y.negate(),way.x))).mul(size),along=abs(dot(from,way).add(sin(own.mul(91)).mul(.1)))
  return one.sub(smoothstep(thick*.3,max(thick,pixel.mul(.9)),across)).mul(one.sub(smoothstep(.18,.38,along))).mul(step(1-share,fract(own.mul(17.3))))
}
// Keys, zips and buckles scratch the shells. Between the scratches they are dull or rubbed smooth.
const rubbed=grain(vec2(p.x.add(p.z),p.y.add(p.z.mul(.32))).mul(vec2(4.1,6.7))).sub(.5)
export const scratched=scratches(.061,.3).add(scratches(.034,7.7).mul(.7)).mul(one.sub(smoothstep(.0009,.004,pixel))).mul(visible)
export const moulding=one.add(scratched.mul(.3)).add(rubbed.mul(.13).add(fleck.mul(.15)).mul(visible))
const lines=p.y.add(p.x.mul(.17)).add(p.z.mul(.19))
// Satin steel. The grain is 3 mm long and fades before it could read as ribs.
export const brushing=one.add(sin(lines.mul(2100)).mul(.04).mul(one.sub(smoothstep(.0005,.0013,pixel))))
const ray=reflect(positionViewDirection.negate(),normalView)
const strip=one.sub(smoothstep(.012,.065,abs(abs(ray.y).sub(.43))))
const rim=one.sub(abs(dot(normalView,positionViewDirection)))
// A narrow highlight wraps around a handrail. On a flat pane the
// same view-space band draws a bright arc across the street outside.
export const paneLight=vec3(.94,.93,.84).mul(rim.mul(rim).mul(.16).mul(visible))
export const railLight=vec3(.86,.89,.92).mul(max(0,strip.mul(.21).add(rim.mul(.17)))).mul(brushing)

// Local metres below the window. A recessed joint on each service panel,
// countersunk fasteners and a bank of louvres clear of the skirting.
export function heater(bottom:number,height:number,pitch:number){
  const y=p.y.sub(bottom),z=abs(fract(p.z.div(pitch)).sub(.5)).mul(pitch)
  const joint=one.sub(smoothstep(.002,.009,z))
  const cap=length(vec2(z.sub(.032),abs(y.sub(height*.5)).sub(height*.5-.046)))
  const screw=one.sub(smoothstep(.006,.011,cap))
  const end=one.sub(smoothstep(pitch*.39,pitch*.40,z))
  const bank=smoothstep(height*.22,height*.24,y).mul(one.sub(smoothstep(height*.41,height*.43,y)))
    .mul(smoothstep(.065,.075,z)).mul(end)
  const slot=smoothstep(-.4,.15,sin(y.mul(260))).mul(.73).add(.13)
  const resolved=one.sub(smoothstep(.004,.016,pixel))
  return one.sub(joint.mul(.54).add(screw.mul(.78)).mul(resolved)
    .add(bank.mul(mix(.44,slot,resolved))).mul(visible).mul(abs(normalLocal.x)))
}

/** Soles polish the floor paler along the aisle, and where they turn in front of a door. `door` is 1 there. */
export const trodden=(door:typeof p.x)=>{
  const patchy=grain(p.xz.mul(vec2(3.7,1.9))).mul(.62).add(grain(p.xz.mul(vec2(11,8.3))).mul(.38)).toVar()
  const aisle=one.sub(smoothstep(.1,.44,abs(p.x).add(patchy.sub(.5).mul(.24))))
  return max(aisle.mul(.72),door).mul(smoothstep(.2,.72,patchy).mul(.65).add(.35))
}
/** Rubber of shoes on whatever stands on the `floor`, up to a hand above the ankle: dark strokes and the grey that rubs off. */
export const kicked=(floor:typeof p.x)=>{
  const y=p.y.sub(floor).toVar(),reach=smoothstep(.04,.1,y).mul(one.sub(smoothstep(.2,.34,y)))
  const strokes=scratches(.13,2.7,.0034,.5).add(scratches(.074,9.1,.0021,.34).mul(.7)).mul(one.sub(smoothstep(.002,.009,pixel)))
  const rubs=smoothstep(.56,.92,grain(vec2(p.x.add(p.z).mul(6.1),p.y.mul(15))))
  return one.sub(reach.mul(strokes.mul(.4).add(rubs.mul(.2))).mul(one.sub(abs(normalLocal.y))))
}
/** Moulded walls up close: the grain of the plastic, what shoulders and knees leave on it, and on the ends of a car two
 * joints with a screw cap at each side. `sill` is the lower edge of the windows. */
export const moulded=(sill:typeof p.x)=>{
  const at=vec2(p.x.add(p.z),p.y),y=p.y.sub(sill).toVar()
  const skin=grain(at.mul(640)).sub(.5).mul(.16).mul(one.sub(smoothstep(.0006,.0018,pixel)))
  const touched=max(one.sub(abs(y.sub(.27)).div(.2)),one.sub(abs(y.add(.33)).div(.17))).clamp(0,1)
  const marks=smoothstep(.42,.95,grain(at.mul(vec2(5.3,15)))).mul(.12).add(scratches(.09,5.3,.0008,.5).mul(.2).mul(one.sub(smoothstep(.0009,.004,pixel))))
  const ends=smoothstep(.7,.9,abs(normalLocal.z)),joint=min(abs(y),abs(y.sub(.78))).toVar(),near=one.sub(smoothstep(.003,.012,pixel))
  const cap=length(vec2(abs(abs(p.x).sub(.965)).sub(.082),joint.sub(.034)))
  const parts=one.sub(smoothstep(.0014,.003,joint)).mul(.55).add(one.sub(smoothstep(.002,.02,joint)).mul(.08))
    .add(one.sub(smoothstep(.0008,.002,abs(cap.sub(.0075)))).mul(.4))
  return one.add(skin).add(rubbed.mul(.05)).sub(touched.mul(marks)).sub(parts.mul(ends).mul(near))
}
/** The panels of a ceiling: a joint at every `pitch` along the car with a row of screws on both sides, a perforated
 * loudspeaker in every second panel, and the grey that settles in between. Only on faces that look down from above `height`. */
export function ceiling(height:typeof p.x,pitch:number){
  const along=p.z.div(pitch),z=abs(fract(along).sub(.5)).mul(pitch),near=one.sub(smoothstep(.003,.012,pixel)).toVar()
  const joint=one.sub(smoothstep(.0018,.005,z)).mul(.6).add(one.sub(smoothstep(.004,.03,z)).mul(.13))
  const cap=length(vec2(z.sub(.024),abs(fract(p.x.div(.31)).sub(.5)).mul(.31)))
  const screw=one.sub(smoothstep(.0045,.0068,cap)).mul(.5)
  const at=vec2(abs(p.x).sub(.27),fract(along.mul(.5)).sub(.5).mul(pitch*2)).toVar(),out=length(at)
  const holes=one.sub(smoothstep(.0019,.0031,length(fract(at.div(.0098)).sub(.5).mul(.0098)))).mul(one.sub(smoothstep(.0014,.004,pixel)))
  const speaker=one.sub(smoothstep(.064,.066,out)).mul(holes.mul(.55).add(.13)).add(one.sub(smoothstep(.001,.004,abs(out.sub(.071)))).mul(.34))
  const dust=grain(p.xz.mul(vec2(5,1.7))).sub(.5).mul(.11)
  return one.sub(joint.add(screw).add(speaker).mul(near).sub(dust).mul(smoothstep(-.7,-.95,normalLocal.y)).mul(smoothstep(height.sub(.02),height,p.y)))
}
/** Shoes and bags leave a few grey marks on what stands `height` or less above the floor, most of them low. */
export function scuffs(floor:typeof p.x,height:number){
  const low=one.sub(smoothstep(0,height*.8,p.y.sub(floor))),run=p.z.add(p.x)
  const grey=grain(vec2(run.mul(2.3),p.y.mul(5.1))).mul(.1).add(.02),heels=scratches(.17,3.1,.0032,.5).mul(one.sub(smoothstep(.002,.008,pixel)))
  return one.sub(low.mul(grey.add(heels.mul(.27))).mul(one.sub(abs(normalLocal.y))))
}
