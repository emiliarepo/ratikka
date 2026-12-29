import {skyLight,throughCab} from '../desk/light.js'
import {heater,moulding,brushing,tread,paneLight} from '../saloon/wear.js'
import type {Material} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,attribute,cameraPosition,cameraViewMatrix,diffuseColor,dot,float,materialColor,materialOpacity,max,mix,modelWorldMatrixInverse,normalView,positionGeometry,
  positionViewDirection,reflect,select,smoothstep,step,varying,vec2,vec3,vec4} from 'three/tsl'
import {ownNumber,pair} from '../../render/gpu/nodes.js'
import {seen,type Shape} from '../../render/gpu/lit.js'
import {initialLevel} from '../../render/levels.js'
import {ink,painted} from '../../render/dress.js'

type Paint=Node<'vec3'>
const at=positionGeometry,facing=attribute<'vec3'>('normal','vec3')
const localEye=modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz

/** Metres along the line of the car with the eye in it, and how dark the bore around it is. */
export const tunnel=pair()

// From a pane on the outside of the car to an eye out there, else nothing.
const outside=at.x.abs().greaterThan(1.49).and(localEye.x.mul(at.x.sign()).greaterThan(1.6))
  .or(at.z.abs().greaterThan(10.25).and(localEye.z.mul(at.z.sign()).greaterThan(10.78)))
const paneView=varying(select(outside,localEye.sub(at),vec3(0)))
const fromOutside=dot(paneView,paneView).greaterThan(.001)
const grazing=dot(normalView,positionViewDirection).abs().oneMinus()

const stationLamps=ownNumber<Material>(m=>(m.userData.stationLamps as {value:number}|undefined)?.value??0)
/** The least light that the lamps of a platform give the train beside it. Each train has its own share. */
export const stationLit:Shape=light=>{
  const upward=dot(normalView,cameraViewMatrix.mul(vec4(0,1,0,0)).xyz)
  light.indirectDiffuse.assign(max(light.indirectDiffuse,diffuseColor.rgb.mul(stationLamps).mul(upward.mul(.14).add(.45))))
}

/** Dark from outside and clear from the saloon. */
export const paneColour=vec4(painted,select(fromOutside,grazing.mul(.28).add(.67).div(materialOpacity),float(1)))
const outer=seen(sum=>{
  const rise=paneView.div(dot(paneView,paneView).max(.001).sqrt()).y
  const skyline=vec3(.022,.032,.046).mul(smoothstep(0,.038,rise.add(.061).abs()).oneMinus())
  sum.assign(select(fromOutside,sum.mul(smoothstep(-.06,.02,rise.negate()).add(.5)).add(skyline),sum.add(paneLight)))
})

export const glassShape:Shape=light=>{
  stationLit(light)
  outer(light)
}

const saloonShade=(()=>{
  const ambient=facing.y.mul(.13).add(.81).add(facing.x.mul(.08)),pool=at.z.mul(1.8).cos().mul(.08).add(.92)
  const lamp=at.y.greaterThan(3.15).or(at.y.lessThan(1.65).and(at.z.abs().greaterThan(10.67)))
  return select(lamp,float(1),ambient.mul(pool).mul(smoothstep(1.1,2.45,at.y).mul(.24).add(.76)))
})()
const spot=varying(at)
const path=float(2.09).div(localEye.y.sub(1.1).max(.3))
const mirroredStrip=varying(at.x.add(at.x.sub(localEye.x).mul(path)))
const reflected=varying(reflect(at.sub(localEye).normalize(),facing))

/** What the lining, the seats and the poles mirror of the two ceiling strips. */
const lining=(vertex:Paint)=>Fn(()=>{
  const base=varying(vertex).mul((materialColor as unknown as Node<'vec4'>).rgb)
  const x=spot.x.abs(),y=spot.y,lamp=spot.z.mul(1.9).cos().mul(.06).add(.94)
  const open=smoothstep(.26,.8,x).oneMinus()
  const highlight=smoothstep(.01,.59,mirroredStrip.abs().sub(1.01).abs()).oneMinus()
  const floor=base.mul(tread).mul(open.mul(.51).add(.33)).add(vec3(.092,.083,.066).mul(open).mul(highlight).mul(lamp))
  const ceiling=base.mul(x.mul(.26).add(.48))
    .add(vec3(.36,.34,.3).mul(lamp).mul(smoothstep(0,.076,x.sub(.46).abs()).oneMinus()))
  const wall=base.mul(lamp.mul(smoothstep(1.15,2.25,y).mul(.3).add(.7)))
  const seat=smoothstep(.34,.52,wall.r.sub(wall.g)),steel=smoothstep(.18,.36,wall.g).mul(step(wall.r,wall.b))
  const stripX=spot.x.add(reflected.x.mul(y.sub(3.19).negate()).div(reflected.y.max(.035)))
  const light=smoothstep(.02,.23,stripX.abs().sub(1.01).abs()).oneMinus()
  const edge=smoothstep(.015,.22,reflected.z.sub(.54).abs()).oneMinus()
  const polished=wall.mul(select(seat.greaterThan(.1),moulding,select(steel.greaterThan(.1),brushing,1))).add(lamp.mul(light).mul(.33).add(edge.mul(.19)).mul(seat.add(steel)))
    .mul(steel.mul(.37).mul(smoothstep(.25,.68,reflected.x.abs())).oneMinus())
  const colour=select(y.sub(1.1).abs().lessThan(.002),floor,
    select(y.sub(3.251).abs().lessThan(.002).and(x.lessThan(.58)),ceiling,
      select(y.greaterThan(1.15).and(y.lessThan(3.175)).and(spot.z.abs().lessThan(10.67)),polished,base))).toVar()
  If(x.sub(1.454).abs().lessThan(.002).and(y.lessThan(1.79)),()=>{
    colour.mulAssign(heater(1.105,.679,1.4))
  })
  // The leading cab shares the lining material with the saloon.
  If(spot.z.lessThan(-9.66).and(y.greaterThan(1.75)).and(y.lessThan(2.92)).and(localEye.z.lessThan(-8.1)).and(localEye.z.greaterThan(-10.8)),()=>{
    const incoming=throughCab(at,skyLight,at.z.add(11.1),float(.15),float(1.32),float(3.16))
    const panel=smoothstep(1.997,2.025,y).mul(smoothstep(2.07,2.16,y).oneMinus())
    const pools=spot.x.mul(15).cos().mul(.36).add(.64)
    const spill=spot.z.add(10.36).abs().mul(2.8).oneMinus().max(0)
    colour.addAssign(vec3(.067,.12,.15).mul(panel).mul(pools).mul(spill).mul(skyLight.oneMinus()))
    if(!initialLevel.compact){
      colour.addAssign(base.mul(incoming).mul(.48))
      return
    }
    const across=spot.x.sub(localEye.x)
    const shelf=smoothstep(1.97,2.025,y).mul(smoothstep(2.025,2.04,y).oneMinus())
    // The instrument hood shades the back of the shelf. Satin plastic
    // picks up the window and three pools of light below the displays.
    const depth=spot.z.add(10.36)
    const shade=smoothstep(.03,.46,depth).mul(.46).add(.54)
    const screens=smoothstep(.08,.33,depth.abs()).oneMinus().mul(across.mul(18).cos().mul(.36).add(.64))
    const pane=smoothstep(.02,.42,reflected.z.add(.72).abs()).oneMinus()
    const resin=base.mul(shade).mul(vec3(.71,.81,.9))
    const sheen=vec3(.035,.056,.073).mul(pane).mul(skyLight).add(vec3(.022,.055,.079).mul(screens))
    // The rounded edge catches a narrow highlight above the shaded knee well.
    const edge=smoothstep(.002,.016,y.sub(2.002).abs()).oneMinus()
    const apron=smoothstep(1.86,2.012,y).mul(.61).add(.18)
    const bevel=wall.mul(apron).add(edge.mul(.12))
    colour.assign(mix(mix(bevel,colour,smoothstep(2.01,2.02,y)),resin.add(sheen),shelf)
      .add(base.mul(incoming).mul(.37).mul(apron)))
  })
  if(initialLevel.compact)If(localEye.z.lessThan(-8.1).and(localEye.z.greaterThan(-10.8)).and(y.greaterThan(3.1)).and(spot.z.lessThan(-9.2)),()=>{
    // Recessed centre panel with a rolled lip. Light falls in from the
    // windscreen and the two reading lights above the driver's shoulders.
    const joint=x.sub(.42).abs()
    const seam=smoothstep(.002,.009,joint)
    const lip=smoothstep(0,.012,joint.sub(.012).abs()).oneMinus()
    const wash=smoothstep(9.7,10.64,spot.z.negate()).mul(skyLight)
    const pool=smoothstep(.12,1.05,spot.xz.abs().sub(vec2(1.14,9.42)).length()).oneMinus()
    const panel=base.mul(vec3(.55,.63,.72)).mul(seam.mul(.65).add(.35))
    const roof=panel.mul(.48).add(panel.mul(wash)).add(vec3(.25,.22,.17).mul(pool)).add(lip.mul(.073))
    const trim=base.mul(smoothstep(3.1,3.34,y).mul(.44).add(.31))
    colour.assign(select(y.sub(3.3).abs().lessThan(.002),roof,trim))
  })
  return colour
})() as Paint
export const liningColour=lining(ink.mul(saloonShade))

/** The lining as the lamps of the bore go by. They alternate sides every 18 m, and fade well before the next one. */
export const litLining=(()=>{
  const s=tunnel.x.sub(at.z),bay=s.div(18).add(.5).floor(),side=bay.mod(2).mul(2).oneMinus()
  const spill=smoothstep(0,6,s.sub(bay.mul(18)).abs()).oneMinus().mul(smoothstep(-1.6,1.6,side.mul(at.x)))
  const inside=at.y.greaterThan(1.3).and(at.y.lessThan(3.15)).and(at.z.greaterThan(-8.1)).and(at.z.lessThan(10.6))
  const shaded=ink.mul(saloonShade)
  const glow=shaded.add(.13).mul(vec3(.38,.24,.12)).mul(tunnel.y.mul(spill))
  return lining(select(inside,shaded.add(glow),shaded))
})()

// Where the pane mirrors the ceiling strips (|x| = 1.01, y = 3.19).
const gap=at.x.sub(localEye.x).abs()
const strips=float(3.19).sub(localEye.y).mul(gap).div(gap.add(vec2(.521,2.541)))
const inPane=varying(select(at.x.abs().greaterThan(1.52).and(at.z.greaterThan(-8.1)),vec2(at.y.sub(localEye.y)).sub(strips),vec2(1)))
/** The panes from inside, against a dark bore. */
export const litPanes=seen(sum=>{
  const near=inPane.abs()
  const strip=vec2(smoothstep(.025,.085,near.x).oneMinus(),smoothstep(.004,.018,near.y).oneMinus())
  sum.addAssign(paneLight.add(vec3(.9,.97,1).mul(tunnel.y.mul(dot(strip,vec2(.14,.1))))))
})
