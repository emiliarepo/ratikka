import {hour} from '../hour.js'
import * as T from 'three'
import {Fn,If,abs,cameraPosition,dot,float,floor,fract,max,mix,modelWorldMatrixInverse,normalLocal,normalize,positionLocal,reflect,select,smoothstep,step,
  vec2,vec3,vec4} from 'three/tsl'
import {dress,painted} from '../../../render/dress.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import {Batch,type Ink,type Point,type Vertex} from '../../../render/mesh.js'
import type {Plan} from './site.js'

export const pearl=0xecf1ef,aluminium=0xc4d0d5,frame=0x30414d,seal=0x1d2b37,steel=0x667882
export const blue=0x6799a7,green=0x7ab1b0,smoke=0x486573,light=0xffe6b2
export class Shell {
  readonly metal=new Batch()
  readonly glass=new Batch()
  readonly lights=new Batch()
  constructor(readonly detail:boolean){}
}

export const at=([u,v]:Plan,y:number):Point=>[u,y,v]
export function panel(m:Batch,a:Plan,b:Plan,low:number,high:number,ink:Ink){
  m.quad(at(a,low),at(b,low),at(b,high),at(a,high),ink)
}
export function box(m:Batch,u:number,v:number,w:number,d:number,lo:number,hi:number,ink:Ink){
  m.axis({x:u,y:(lo+hi)*.5,z:v,tx:0,tz:-1},0,0,0,w,hi-lo,d,ink)
}
export function triangle(m:Batch,a:Vertex,b:Vertex,c:Vertex,ink:Ink){
  const n=m.p.length/3
  m.vertex(a,ink);m.vertex(b,ink);m.vertex(c,ink)
  m.i.push(n,n+1,n+2)
}

// Opaque curtain walls. An analytic horizon and a recessed layer for the
// lights and escalators give parallax without cubemaps, sorting or extra passes.
// Three's fog, colour management and clipping stay in the shared renderer.
const one=float(1),twilight=number(),p=positionLocal
const curtain=Fn(()=>{
  const n=normalize(normalLocal).toVar(),eye=normalize(modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz.sub(p)).toVar()
  const ray=reflect(eye.negate(),n).toVar(),angle=abs(dot(n,eye)).toVar(),tint=painted.toVar()
  const entrance=p.z.lessThan(.1).and(abs(p.x).lessThan(15.01)).and(abs(n.z).greaterThan(.8)).toVar(),doors=entrance.and(p.y.lessThan(7.5)).toVar()
  const side=abs(n.x).greaterThan(.8),xx=select(side,p.z,p.x).toVar(),shift=vec2(select(side,eye.z,eye.x),eye.y).div(max(.38,angle)).toVar()
  const uv=vec2(xx,p.y).sub(shift.mul(3.2)).toVar(),farWall=vec2(xx,p.y).sub(shift.mul(8.7)).toVar()

  // A low quay skyline and foreground paving in the raked glass.
  const az=ray.x.mul(16.3).add(ray.z.mul(22.2)).add(xx.mul(.32)).toVar(),face=floor(az).toVar()
  const block=fract(face.mul(.461).add(floor(face.mul(.35)).mul(.783))).toVar()
  const elevation=ray.y.add(select(entrance.and(doors.not()),.48,0)).toVar()
  const skyline=smoothstep(-.006,.008,elevation.sub(block.mul(.115))),paving=smoothstep(-.28,-.14,elevation)
  const sky=mix(vec3(1.14,1.35,1.38),vec3(.38,.74,1.18),smoothstep(.07,.63,elevation))
  const windows=step(.18,fract(az.mul(5))).mul(step(.44,fract(elevation.mul(37)))),quay=block.mul(.44).sub(windows.mul(.14)).add(.23)
  const reflected=tint.mul(mix(vec3(.45),mix(vec3(quay),sky,skyline),paving)).add(vec3(.12,.19,.21).mul(one.sub(angle)).mul(one.sub(angle))).toVar()

  const frame=smoothstep(.019,.032,abs(fract(uv.x.mul(.137)).sub(.5))).toVar()
  const interior=mix(.11,.52,smoothstep(5.4,16,uv.y)).toVar(),lamp=float(0).toVar()
  If(entrance.and(doors.not()),()=>{
    // Two depths of vertical fins, the escalator flight, its handrail
    // and foreshortened strips of light in the suspended ceiling.
    const flight=abs(uv.y.add(uv.x.mul(.41)).sub(10.1)).toVar(),rise=smoothstep(.62,.67,flight).toVar()
    const beam=abs(fract(farWall.x.add(farWall.y.mul(.29)).mul(.069)).sub(.5))
    const ceiling=smoothstep(11.9,12.1,farWall.y.add(abs(farWall.x).mul(.22)))
    interior.mulAssign(rise.mul(.72).add(.28).mul(smoothstep(.039,.051,beam).mul(.46).add(.54)).mul(ceiling.mul(.37).add(.63)))
    reflected.mulAssign(rise.mul(.4).add(.6).mul(frame.mul(.28).add(.72)))
    reflected.addAssign(vec3(.066,.094,.10).mul(one.sub(smoothstep(.035,.069,abs(flight.sub(.8))))))
    const lampRow=abs(farWall.y.sub(10.1).sub(abs(farWall.x).mul(.1)))
    lamp.assign(one.sub(smoothstep(.025,.08,lampRow)).mul(step(.18,fract(farWall.x.mul(.49)))))
  }).ElseIf(doors,()=>{
    const desk=step(4.2,farWall.y).mul(step(farWall.y,6.1))
    interior.assign(desk.mul(.12).add(step(5.65,uv.y).mul(.07)).add(.028))
    lamp.assign(one.sub(smoothstep(.024,.072,abs(uv.y.sub(6.02)))).mul(step(.4,fract(uv.x.mul(.46)))))
  }).Else(()=>{
    lamp.assign(one.sub(smoothstep(.018,.085,abs(uv.y.sub(14.4)))).mul(step(.21,fract(uv.x.mul(.57)))))
    interior.mulAssign(smoothstep(.09,.115,fract(uv.x.mul(.273))).mul(.52).add(.48))
  })
  interior.mulAssign(frame.mul(.73).add(.27))
  const inside=vec3(.014,.041,.06).add(vec3(.96,.73,.45).mul(interior))
  const day=reflected.mul(.77).add(tint.mul(interior).mul(.68)),night=reflected.mul(.073).add(inside.mul(angle.mul(.86).add(.14)))
  return mix(day,mix(reflected.mul(.073),night,twilight),hour).add(vec3(.92,.77,.56).mul(lamp).mul(twilight.mul(1.14).add(hour.oneMinus().mul(.14))))
})()
export const glazing=()=>({glass:steady(dress(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),{colorNode:curtain})),night:twilight})
