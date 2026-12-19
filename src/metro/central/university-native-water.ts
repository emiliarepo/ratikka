import {ShapeUtils,Vector2} from 'three'
import type {PlanPoint} from './university-public-fit.js'

// The city's water is an uninterrupted horizontal mesh, even under land.
// Section only the existing station envelope at that plane, never terrain
// or surfaces above/below it. This module has no effect on walk support.
export const universityStageWaterY=.20
type Vertex=[x:number,z:number,floor:number,roof:number]
type Edge={x:number;z:number;nx:number;nz:number}
export type WaterCell=readonly Edge[]
export function universityWaterSection(ring:readonly PlanPoint[],floor:readonly number[],roof:readonly number[],quad=false):WaterCell[]{
  const clip=(r:readonly Vertex[],measure:(p:Vertex)=>number)=>{
    const result:Vertex[]=[]
    for(const [i,a] of r.entries()){
      const b=r[(i+1)%r.length],u=measure(a),v=measure(b)
      if(u>=0)result.push(a)
      if(u*v<0){
        const t=u/(u-v)
        result.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t])
      }
    }
    return result
  }
  const whole=quad&&floor.every(y=>y<=universityStageWaterY)&&roof.every(y=>y>=universityStageWaterY)
  const triangles=whole?[[0,1,2,3]]:quad?[[0,1,2],[0,2,3]]:ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[])
  return triangles.flatMap(t=>{
    const r=t.map((i):Vertex=>[...ring[i],floor[i],roof[i]])
    const s=clip(clip(r,p=>universityStageWaterY-p[2]),p=>p[3]-universityStageWaterY)
    const winding=s.reduce((a,p,i)=>{const q=s[(i+1)%s.length];return a+p[0]*q[1]-p[1]*q[0]},0)
    if(Math.abs(winding)<1e-6)return []
    const sign=Math.sign(winding)
    return [s.map(([x,z],i)=>{
      const [u,v]=s[(i+1)%s.length],length=Math.hypot(u-x,v-z)
      return {x,z,nx:(z-v)/length*sign,nz:(u-x)/length*sign}
    })]
  })
}
export function universityWaterContains(cells:readonly WaterCell[],x:number,z:number){
  return cells.some(c=>c.every(e=>(x-e.x)*e.nx+(z-e.z)*e.nz>-.00002))
}
export function universityWaterShader(cells:readonly WaterCell[]){
  const f=(n:number)=>n.toFixed(8)
  // Early exit keeps the plane cheap for the rest of the city. Each inner
  // cell is a convex section of a single authored floor/roof triangle.
  if(!cells.length)return ''
  const p=cells.flat(),xs=p.map(e=>e.x),zs=p.map(e=>e.z)
  const bounds='if(vSurface.x>'+f(Math.min(...xs)-.001)+'&&vSurface.x<'+f(Math.max(...xs)+.001)+
    '&&vSurface.z>'+f(Math.min(...zs)-.001)+'&&vSurface.z<'+f(Math.max(...zs)+.001)+'){'
  return bounds+cells.map(c=>
    'if('+c.map(e=>'dot(vSurface.xz-vec2('+f(e.x)+','+f(e.z)+'),vec2('+f(e.nx)+','+f(e.nz)+'))>-.00002').join('&&')+')discard;'
  ).join('')+'}'
}
