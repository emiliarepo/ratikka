import {abs,dot,float,floor,fract,fwidth,length,max,mix,normalView,positionGeometry,positionView,positionViewDirection,
  reflect,sin,smoothstep,varying,vec2,vec3} from 'three/tsl'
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

// Loose grit wears the centre of the aisle satin smooth. Grain and short
// heel marks survive along the seat rails and around the door thresholds.
const grit=speck(floor(p.xz.mul(142))).sub(.5).mul(finely)
const wash=grain(p.xz.mul(vec2(4,1.3))).sub(.5)
const lane=one.sub(smoothstep(.18,.63,abs(p.x.add(wash.mul(.17)))))
const patch=vec2(p.x.add(p.z.mul(.37)),p.z).mul(vec2(6,10))
const mark=fract(patch).sub(.5),pick=speck(floor(patch))
const drag=mark.y.add(mark.x.mul(pick.sub(.5))).add(mark.x.mul(mark.x).mul(.54))
const scuff=one.sub(smoothstep(.018,.056,pick.mul(.02).add(abs(drag))))
  .mul(one.sub(smoothstep(.13,.41,abs(mark.x)))).mul(smoothstep(.71,.95,pick))
export const tread=one.add(lane.mul(.42).sub(.26).add(wash.mul(.33)).add(grit.mul(.42))
  .sub(scuff.mul(.49).mul(finely)).mul(visible))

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
