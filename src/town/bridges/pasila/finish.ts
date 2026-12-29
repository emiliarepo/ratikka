import {Float32BufferAttribute,type BufferGeometry,type Mesh} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,abs,attribute,dot,float,floor,fract,fwidth,length,max,min,mix,mod,normalView,positionLocal,positionViewDirection,select,smoothstep,step,
  texture,varying,vec2,vec3} from 'three/tsl'
import {studyWeather,type DeckUniforms} from '../finish.js'
import {SNOW} from '../../../render/materials.js'
import {fitting} from '../../../render/lamplight.js'
import {dress,painted} from '../../../render/dress.js'
import {steady} from '../../../render/gpu/nodes.js'
import {paint,type Batch,type Vertex,type Ink} from '../../../render/mesh.js'

export type PavingWeather={u?:DeckUniforms}
type F=Node<'float'>

// Coordinates stay in the surveyed deck frame. Distances to both sides of
// each strip follow its taper, even on the approaches and under the paint.
export function paving(batch:Batch){
  const lanes:number[]=[]
  function face(p:Vertex,q:Vertex,r:Vertex,t:Vertex,id:number,color:Ink){
    while(lanes.length<batch.p.length)lanes.push(0,0,0)
    const a=q[2]-p[2],b=r[2]-t[2]
    lanes.push(id,0,a,id,a,0,id,b,0,id,0,b)
    batch.quad(p,q,r,t,color)
  }
  function bind(mesh:Mesh<BufferGeometry>){
    while(lanes.length<mesh.geometry.attributes.position.count*3)lanes.push(0,0,0)
    mesh.geometry.setAttribute('section',new Float32BufferAttribute(lanes,3))
  }
  return {face,bind}
}

const one=float(1)
const band=(x:F,half:number,aa:F)=>one.sub(smoothstep(aa.negate().add(half),aa.add(half),abs(x)))
const repeatDist=(x:F,size:F)=>abs(mod(x.add(size.mul(.5)),size).sub(size.mul(.5)))

const pavingOf=({grains:{value:noise},rain,snow,skyMid}:DeckUniforms)=>Fn(()=>{
  const grains=texture(noise),at=(uv:Node<'vec2'>)=>grains.sample(uv) as unknown as Node<'vec4'>
  const strip=varying(attribute<'vec3'>('section','vec3')),p=positionLocal.xz.toVar(),stone=painted.toVar()
  If(strip.x.greaterThan(.5),()=>{
    const aa=max(.002,max(fwidth(p.x),fwidth(p.y)).mul(.55)).toVar(),closeUp=one.sub(smoothstep(.035,.18,aa)).toVar()
    const nearEdge=min(strip.y,strip.z).toVar(),width=strip.y.add(strip.z).toVar()
    const grit=at(p.mul(.31)).r.sub(.5),wear=at(p.mul(.022)).g.sub(.5).toVar(),stain=at(p.mul(.0037)).b.sub(.5).toVar()
    const cover=float(.55).toVar()
    const inlay=(tone:Node<'vec3'>,share:F)=>{stone.assign(mix(stone,tone,share))}
    If(strip.x.lessThan(1.5),()=>{
      // Sandblasted granite in a stepped pattern with alternating returns.
      const cell=p.mul(vec2(1.25,2.5)).toVar(),course=floor(cell.y).toVar()
      cell.x.addAssign(abs(mod(course,12).sub(6)).mul(.5))
      const shade=(grains.sample(floor(cell).add(.5).div(256)) as unknown as TextureNode).level(float(0)) as unknown as Node<'vec4'>
      const ribbon=mod(floor(cell.x).add(floor(course.div(12)).mul(3)),6)
      const joint=abs(fract(cell).sub(.5)).mul(vec2(.8,.4)).toVar(),mortar=min(float(.4).sub(joint.x),float(.2).sub(joint.y))
      stone.mulAssign(closeUp.mul(shade.g.sub(.5).mul(.49).sub(band(mortar,.007,aa).mul(.43))).add(1))
      stone.mulAssign(one.sub(one.sub(smoothstep(.05,.4,aa)).mul(step(4.5,ribbon)).mul(.24)))
      If(width.lessThan(8).and(p.y.greaterThan(14)).and(p.y.lessThan(21)),()=>{
        inlay(vec3(.42,.4,.37),band(strip.y,.19,aa))
        stone.mulAssign(one.sub(closeUp.mul(band(strip.y.sub(.24),.036,aa)).mul(.62)))
      })
      // Linear drainage at the taxi court and an inset approach to the doors.
      If(p.x.greaterThan(-9).and(p.x.lessThan(58)).and(p.y.lessThan(-20)),()=>{
        const d=min(abs(p.y.add(46)),min(abs(p.x.sub(53)),abs(p.y.add(26))))
        const slot=band(d,.092,aa),grate=band(repeatDist(p.x.add(p.y),float(.058)),.012,aa)
        inlay(vec3(.055,.041,.035).mul(grate.add(.62)),slot.mul(closeUp))
        const guide=band(p.x.sub(49),.19,aa).mul(step(p.y,-46))
        stone.mulAssign(one.sub(guide.mul(closeUp.mul(band(repeatDist(p.x,float(.056)),.012,aa)).mul(.26).add(.3))))
        If(p.x.greaterThan(10).and(p.x.lessThan(45)),()=>{
          const bay=repeatDist(p.x.sub(10),float(2.5)).toVar(),end=abs(abs(p.y.add(34.6)).sub(5.6)).toVar()
          const line=max(band(bay,.047,aa).mul(step(end,1.1)),band(end,.047,aa).mul(step(bay,.36)))
          inlay(vec3(.69,.67,.59),line.mul(.78).mul(closeUp))
        })
      })
    }).ElseIf(strip.x.lessThan(2.5),()=>{
      // Carriageways. Keep both tyre paths and lane lines clear of the zebras.
      cover.assign(.1)
      const count=select(p.y.lessThan(0),select(p.x.greaterThan(-11).and(p.x.lessThan(68)),3,2),select(p.x.greaterThan(-11),2,1)).toVar()
      const lane=width.div(count).toVar(),track=abs(repeatDist(strip.y,lane).sub(lane.mul(.5)))
      stone.mulAssign(stain.mul(.21).add(1).sub(band(track.sub(.84).add(wear.mul(.06)),.155,aa.add(.14)).mul(.19)))
      stone.mulAssign(smoothstep(0,.42,nearEdge).mul(.32).add(.68))
      const edgeLine=band(nearEdge.sub(.19),.052,aa)
      const divider=step(1.5,count).mul(band(repeatDist(strip.y,lane),.06,aa)).mul(step(.5,nearEdge))
      const dash=band(repeatDist(p.x,float(9)),1.5,aa.add(.04))
      const clear=min(abs(p.x.add(147.46)).sub(3),min(abs(p.x.add(11)).sub(4),abs(p.x.sub(68)).sub(3)))
      const line=max(edgeLine,divider.mul(dash)).mul(smoothstep(0,.08,clear))
      inlay(vec3(.71,.69,.62),line.mul(wear.mul(.23).add(.84)).mul(one.sub(smoothstep(.09,.34,aa))))
      stone.mulAssign(one.sub(band(nearEdge.sub(.075),.042,aa).mul(.67).mul(closeUp)))
      const lid=length(vec2(repeatDist(p.x.add(3),float(28)),strip.y.sub(.83))).toVar()
      const ribs=band(repeatDist(p.x.add(p.y),float(.075)),.015,aa)
      inlay(vec3(.048,.045,.043).mul(ribs.mul(.4).add(.76).add(band(lid.sub(.27),.016,aa).mul(.55))),band(lid,.316,aa).mul(closeUp))
    }).ElseIf(strip.x.lessThan(3.5),()=>{
      cover.assign(.16)
      stone.mulAssign(smoothstep(.03,.29,nearEdge).mul(.24).add(.76))
      inlay(vec3(.58,.57,.53),band(nearEdge.sub(.065),.036,aa).mul(closeUp))
    }).Else(()=>{
      cover.assign(.14)
      stone.mulAssign(smoothstep(0,.13,nearEdge).mul(.15).add(.85))
    })
    stone.mulAssign(grit.mul(.56).add(wear.mul(.26)).add(stain.mul(.16)).add(1))
    const wet=rain.mul(one.sub(snow)).toVar(),grazing=one.sub(abs(dot(normalView,positionViewDirection)))
    stone.mulAssign(one.sub(wet.mul(.27)))
    inlay(skyMid,wet.mul(stain.mul(.14).add(.13)).mul(grazing))
    inlay(vec3(...SNOW),snow.mul(cover).mul(smoothstep(-.43,.17,stain.add(wear.mul(.28)))))
  })
  return stone
})()

export function deckMaterial(weather?:PavingWeather|null){
  const u=weather?.u??studyWeather()
  const material=steady(dress(paint(),{colorNode:pavingOf(u)},fitting))
  if(!weather?.u)material.addEventListener('dispose',()=>u.grains.value.dispose())
  return material
}
