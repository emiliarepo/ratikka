import {hour} from '../hour.js'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,cos,dot,float,floor,fract,fwidth,length,materialEmissive,max,mix,mod,positionLocal,positionViewDirection,pow,property,sin,smoothstep,step,
  vec2,vec3} from 'three/tsl'
import {dress,ink,painted} from '../../../render/dress.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import type {atelier} from '../asema/atelier.js'

const one=float(1),dusk=number(),p=positionLocal,glow=property('vec3','triplaGlow')
const sheen=(draw:(colour:ReturnType<typeof tinted>,u:Node<'float'>,sky:Node<'float'>)=>void)=>Fn(()=>{
  const u=p.x.add(p.z).add(p.y.mul(.15)).add(positionViewDirection.x.mul(2)).toVar()
  const sky=sin(u.mul(.155).add(sin(u.mul(.9)).mul(.7))).mul(.5).add(.5).toVar()
  const sun=pow(max(0,cos(u.mul(.41).add(p.y.mul(.09)))),32),slope=smoothstep(.35,.68,fract(u.mul(.062).add(p.y.mul(.016))))
  const colour=tinted(sky.mul(.35).add(slope.mul(.28)).add(.72),sun.mul(sky))
  glow.assign(vec3(0))
  draw(colour,u,sky)
  return colour
})()
const tinted=(share:Node<'float'>,sun:Node<'float'>)=>painted.mul(share).add(vec3(.21,.23,.24).mul(sun)).toVar()
const folded=sheen((colour,u,sky)=>{
  If(p.y.lessThan(31),()=>{
    const grid=vec2(p.z.add(p.x),p.y).mul(vec2(3.82,3.4)).toVar(),footprint=fwidth(grid).toVar(),wide=max(footprint.x,footprint.y).toVar()
    grid.x.addAssign(mod(floor(grid.y),2).mul(.5))
    const point=fract(grid).sub(.5).toVar(),toss=fract(sin(dot(floor(grid),vec2(17.2,28.5))).mul(271.92))
    const detail=one.sub(smoothstep(.08,1.15,wide)).toVar(),radius=toss.mul(.3).add(.18).toVar()
    const aa=max(.025,length(footprint).mul(.43)).toVar(),d=length(point).toVar()
    const hole=one.sub(smoothstep(radius.sub(aa),radius.add(aa),d)),edge=one.sub(smoothstep(0,aa.add(.11),abs(d.sub(radius))))
    const gleam=max(0,point.y.mul(.9).add(point.x.mul(.7))).mul(edge)
    const along=p.x.add(p.z),seam=abs(fract(along.mul(.73)).sub(.5)),fold=sin(along.mul(15).add(sin(p.y.mul(8)).mul(2)))
    const field=mix(.53,float(.79).sub(hole.mul(.65)).add(gleam.mul(.86)),detail)
      .add(fold.mul(one.sub(smoothstep(.2,.8,wide))).mul(.065))
      .sub(one.sub(smoothstep(0,footprint.x.mul(.16).add(.023),seam)).mul(detail).mul(.08))
    colour.assign(vec3(.92,.948,.891).mul(field))
  }).Else(()=>{
    const storey=fract(p.y.sub(38).div(5.38)).toVar(),rail=smoothstep(.04,.14,storey).mul(one.sub(smoothstep(.88,.96,storey))).toVar()
    const edge=abs(fract(p.x.add(11.5).div(2.1)).sub(.5)),rib=abs(fract(p.x.mul(3)).sub(.5)),pixel=fwidth(p.x).toVar()
    const ribs=one.sub(smoothstep(.015,pixel.add(.072),rib)).mul(one.sub(smoothstep(.04,.19,pixel)))
    const haze=edge.mul(.53).add(rail.mul(.27)).add(.54).mul(one.sub(ribs.mul(.14))).toVar()
    colour.mulAssign(haze)
    glow.assign(vec3(1,.55,.236).mul(dusk).mul(haze).mul(rail.mul(.48).add(sky.mul(.19)).add(.19)).mul(one.sub(smoothstep(47,56,p.y).mul(.87))))
  })
})
const pane=sheen((colour,u,sky)=>{
  const blind=smoothstep(.07,.105,abs(fract(p.x.add(p.z).mul(.29)).sub(.5))).toVar()
  const interior=one.sub(step(.76,fract(p.y.mul(.33).add(floor(u.mul(.17)).mul(.18)))).mul(.56))
  colour.mulAssign(blind.mul(.2).add(.8))
  If(p.x.greaterThan(59.9).and(p.y.greaterThan(37)).and(p.z.lessThan(-40)),()=>{
    const cloud=smoothstep(.72,.86,sky).mul(.7).add(smoothstep(36,57,p.y).mul(.38)).add(.3)
    colour.addAssign(vec3(.18,.22,.24).mul(cloud).mul(one.sub(hour)))
  })
  glow.assign(ink.mul(.025).add(vec3(1,.61,.32).mul(interior).mul(smoothstep(.14,.41,ink.r)).mul(blind.mul(.47).add(.53))).mul(dusk))
})
const lit=materialEmissive.add(glow)

// The folded screen is opaque. Shade the inner galleries and frit on the
// same surface to avoid sorting dozens of translucent fins in a moving cab.
export function light(materials: ReturnType<ReturnType<typeof atelier>['finish']>){
  const {window,fold,lamp,red,stone}=materials
  if(!window || !fold || !lamp || !red || !stone)throw new TypeError('Incomplete Tripla lighting materials')
  dress(window,{colorNode:pane,emissiveNode:lit})
  dress(fold,{colorNode:folded,emissiveNode:lit})
  for(const mat of [window,fold,stone])steady(mat,dusk,hour)
  return (state: number | {night?: number}=0)=>{
    const night=typeof state==='number'?state:state.night??0
    dusk.value=night
    lamp.emissive.setHex(0xffe6bf).multiplyScalar(.28+1.54*night)
    red.emissive.setHex(0xff3048).multiplyScalar(.27+night)
    stone.emissive.setHex(0x71899a).multiplyScalar(.018*night)
  }
}
