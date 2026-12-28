import {complete} from '../../../core/works.js'
import {paintedSteps,spend} from '../../../render/panels.js'
import * as T from 'three'

export type Point3 = readonly [number, number, number]
type Quad = [Point3, Point3, Point3, Point3]

// Flat faces keep the narrow arrises of the painted steel visible in raking light.
// Tubes share their end rings with the next section in a run.
export function batch<M extends T.Material>(group: T.Group, material: M) {
  const pos: number[] = [], colors: number[] = [], uv: number[] = [], indices: number[] = []
  const panels:number[]=[]
  const tint = new T.Color()
  function quad(a: Point3,b: Point3,c: Point3,d: Point3,ink?: number | null,coords?: readonly number[]) {
    const n = pos.length / 3
    pos.push(...a,...b,...c,...d)
    panels.push(indices.length)
    indices.push(n,n+1,n+2,n,n+2,n+3)
    if (coords) uv.push(...coords)
    if (material.vertexColors) {
      tint.setHex(ink ?? 0)
      for (let i=0;i<4;i++) colors.push(tint.r,tint.g,tint.b)
    }
  }

  function box(x: number,y: number,z: number,w: number,h: number,l: number,ink?: number) {
    const a=x-w/2,b=x+w/2,u=y-h/2,v=y+h/2,m=z-l/2,n=z+l/2
    const base: Quad=[[a,u,m],[a,u,n],[b,u,n],[b,u,m]]
    const top: Quad=[[a,v,m],[a,v,n],[b,v,n],[b,v,m]]
    quad(...top,ink)
    quad(base[3],base[2],base[1],base[0],ink)
    for (let i=0;i<4;i++) {
      const j=(i+1)%4
      quad(base[i],base[j],top[j],top[i],ink)
    }
  }

  function tube(a: Point3,b: Point3,width: number,ink: number,count=4,endWidth=width) {
    const axis=new T.Vector3().subVectors(new T.Vector3(...b),new T.Vector3(...a)).normalize()
    const u=new T.Vector3(0,0,1)
    if (Math.abs(axis.z)>.95) u.set(1,0,0)
    const v=new T.Vector3().crossVectors(axis,u).normalize()
    u.crossVectors(v,axis)
    const ring: [Point3, Point3][]=[]
    for (let i=0;i<count;i++) {
      const t=(i+.5)*2*Math.PI/count
      const d=u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v,Math.sin(t))
      d.multiplyScalar(.5/Math.cos(Math.PI/count))
      ring.push([new T.Vector3(...a).addScaledVector(d,width).toArray(),
        new T.Vector3(...b).addScaledVector(d,endWidth).toArray()])
    }
    for (let i=0;i<count;i++) {
      const [p,q]=ring[i], [r,s]=ring[(i+1)%count]
      quad(p,r,s,q,ink)
    }
  }

  function finish() {return complete(finishing())}
  function* finishing() {
    const geo=yield* paintedSteps({p:pos,c:colors,i:indices},uv.length?[]:panels,material)
    if(uv.length)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    spend(pos,colors,uv,indices,panels)
    const mesh=new T.Mesh(geo,material)
    mesh.receiveShadow=true
    group.add(mesh)
    return mesh
  }
  return {quad,box,tube,finish,finishing}
}
