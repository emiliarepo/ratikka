import {abs,dot,float,floor,fract,fwidth,length,max,min,mix,modelViewMatrix,normalViewGeometry,normalView,positionGeometry,positionView,positionViewDirection,
  reflect,sin,smoothstep,varying,vec2,vec3,vec4} from 'three/tsl'
import {lying} from '../../render/materials.js'
import {grain,speck,speckAt} from '../../render/gpu/grain.js'

// Coordinates stay with the car, including when a section swings on a curve.
const p=varying(positionGeometry),one=float(1)
const pixel=length(fwidth(p))
const visible=one.sub(smoothstep(3,8,length(positionView)))
const finely=one.sub(smoothstep(.002,.009,pixel))
const cloth=vec2(p.x,p.y.add(p.z))
const fleck=speck(floor(cloth.mul(185))).sub(.5).mul(finely)
// Two shades of short pile. Sample in three dimensions so a rolled
// edge cannot flatten the pattern. Fade the tufts before the larger
// diagonal flecks, and leave only a soft sheen beyond the next row.
const tuft=speckAt(floor(p.mul(vec3(560,740,630)))).sub(.5)
const repeat=sin(p.mul(vec3(1040,638,810)).add(p.yzx.mul(vec3(474,306,538)))).toVar()
const dye=smoothstep(-.42,.51,repeat.x.mul(repeat.y).add(repeat.z.mul(.37)))
const close=one.sub(smoothstep(.72,1.52,length(positionView)))
const pattern=close.mul(one.sub(smoothstep(.0016,.0048,pixel)))
const fibre=close.mul(one.sub(smoothstep(.0008,.0021,pixel)))
export const upholstery=one.add(dye.sub(.5).mul(.22).mul(pattern)).add(tuft.mul(.23).mul(fibre))
const worn=one.sub(abs(dot(normalView,positionViewDirection)))
export const pile=vec3(.87,.86,.72).mul(worn.pow2().mul(.058).mul(visible))
  .add(vec3(.012,.017,.021).mul(dye).mul(pattern))

// Chips in the rubber survive the first metre. The softer polish along
// the aisle stays visible after individual grains have merged.
const grit=speck(floor(p.xz.mul(142))).toVar()
const chips=grit.pow2().mul(grit).mul(1.37).sub(.30).mul(one.sub(smoothstep(.003,.013,pixel)))
const wash=grain(p.xz.mul(vec2(4,1.3))).sub(.5)
const lane=one.sub(smoothstep(.18,.72,abs(p.x.add(wash.mul(.17)))))
const shine=one.sub(abs(dot(normalView,positionViewDirection))).pow2().mul(.48)

// Two staggered rows of salt-stained soles lead across each vestibule.
// Break up both the wet centres and their pale rims with the same grit.
const across=abs(p.x),stride=across.mul(1.86)
const step=vec2(stride,p.z.mul(1.76).add(floor(stride).mul(.5)))
const seed=speck(floor(step)).toVar()
const sole=fract(step).sub(.5)
const toe=sole.x.add(seed.sub(.5).mul(.23))
const width=sole.y.add(toe.mul(seed.sub(.5))).add(seed.sub(.5).mul(.32))
const heel=length(vec2(toe.sub(.179).mul(13),width.mul(11)))
const ball=length(vec2(toe.add(.093).mul(6.6),width.mul(9.2)))
const edge=min(heel,ball).add(grit.mul(.46))
const salt=smoothstep(.78,1.18,edge).sub(smoothstep(1.18,1.48,edge))
const print=salt.mul(1.28).sub(one.sub(smoothstep(.8,1.15,edge)).mul(.34))
const wet=lying.mul(smoothstep(.05,1.05,across)).mul(smoothstep(.29,.81,seed))
const dirt=wet.mul(print.add(chips.mul(.46)).add(wash.mul(.55)))

// The old tram has transverse stairs at the doors and longitudinal
// stairs to the raised saloon. Train steps run across the full aisle.
const ribs=(along:typeof p.x)=>sin(along.mul(335)).mul(one.sub(smoothstep(.006,.016,pixel)))
export const trainRibs=ribs(p.z).mul(smoothstep(.62,.73,p.y)).mul(one.sub(smoothstep(.97,1.08,p.y)))
export const tramRibs=ribs(mix(p.z,p.x,smoothstep(2.05,2.08,abs(p.z))))
  .mul(smoothstep(.52,.545,p.y)).mul(one.sub(smoothstep(.74,.87,p.y)))
export const tread=max(.18,one.add(lane.mul(.36).sub(.19).add(wash.mul(.34)).add(chips)
  .add(shine).add(dirt).mul(visible)))

const at=vec2(p.x.add(p.z),p.y.add(p.z.mul(.32))).mul(vec2(7,28))
const scratch=abs(fract(at.y.add(sin(at.x).mul(.24))).sub(.5))
const broken=smoothstep(.61,.86,grain(at.mul(vec2(.74,1))))
export const moulding=one.add(one.sub(smoothstep(.005,.066,scratch)).mul(broken).mul(.43).add(fleck.mul(.19)).mul(visible))
const lines=p.y.add(p.x.mul(.17)).add(p.z.mul(.19))
// Satin steel. The grain is 3 mm long and fades before it could read as ribs.
export const brushing=one.add(sin(lines.mul(2100)).mul(.04).mul(one.sub(smoothstep(.0005,.0013,pixel))))
const ray=reflect(positionViewDirection.negate(),normalView)
const strip=one.sub(smoothstep(.012,.065,abs(abs(ray.y).sub(.43))))
const rim=one.sub(abs(dot(normalView,positionViewDirection)))
export const paneLight=vec3(.94,.93,.84).mul(strip.mul(.24).add(rim.mul(rim).mul(.16)).mul(visible))
export const railLight=vec3(.86,.89,.92).mul(max(0,strip.mul(.21).add(rim.mul(.17)))).mul(brushing)

// Local metres below the window. A recessed joint on each service panel,
// countersunk fasteners and a bank of louvres clear of the skirting.
export function heater(bottom:number,height:number,pitch:number){
  // How far the surface faces the aisle, turned back from what the eye sees.
  const inward=vec4(normalViewGeometry,0).mul(modelViewMatrix).x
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
    .add(bank.mul(mix(.44,slot,resolved))).mul(visible).mul(abs(inward)))
}
