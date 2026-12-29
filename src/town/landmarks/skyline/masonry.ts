import {cityGlass} from '../../buildings/glass.js'
import * as T from 'three'

export type Point2 = readonly [number, number]
interface Batch {
  material: T.MeshLambertMaterial
  p: number[]
  n: number[]
  c: number[]
  i: number[]
}

// Bake the small assemblies into indexed batches. Y values are absolute N2000.
export function masonry(group: T.Group, name: string) {
  const stone = new T.MeshLambertMaterial({vertexColors:true})
  const glass = cityGlass(new T.MeshLambertMaterial({vertexColors:true}))
  const batches = [stone,glass].map((material): Batch=>({material,p:[],n:[],c:[],i:[]}))
  let X=0,Z=0,A=0
  const v=new T.Vector3(), tint=new T.Color(), cube=new T.BoxGeometry()
  const shapes=new Map<string,T.BufferGeometry>()
  function cached(key: string, create: ()=>T.BufferGeometry){
    const existing=shapes.get(key)
    if(existing)return existing
    const shape=create()
    shapes.set(key,shape)
    return shape
  }
  function place(x: number,z: number,a: number,build: ()=>void) {
    const old=[X,Z,A]
    X+=x*Math.cos(A)+z*Math.sin(A)
    Z+=z*Math.cos(A)-x*Math.sin(A)
    A+=a
    build()
    ;[X,Z,A]=old
  }
  function around(count: number, radius: number, build: (index: number)=>void, offset=0) {
    for(let i=0;i<count;i++){
      const a=i*2*Math.PI/count+offset
      place(Math.sin(a)*radius,Math.cos(a)*radius,a,()=>build(i))
    }
  }
  function add(shape: T.BufferGeometry,x: number,y: number,z: number,w: number,h: number,d: number,color: T.ColorRepresentation,angle=0,lit=false) {
    const b=batches[+lit], base=b.p.length/3, {position,normal}=shape.attributes
    const ca=Math.cos(A),sa=Math.sin(A),cr=Math.cos(angle),sr=Math.sin(angle)
    tint.set(color)
    function rotate(out: number[],dx: number,dy: number,dz: number) {
      const u=dx*cr-dy*sr, t=dy*cr+dx*sr
      out.push(u*ca+dz*sa,t,dz*ca-u*sa)
    }
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i)
      rotate(b.p,v.x*w,v.y*h,v.z*d)
      b.p[b.p.length-3]+=X+x*ca+z*sa
      b.p[b.p.length-2]+=y
      b.p[b.p.length-1]+=Z+z*ca-x*sa
      // Darker reveals, plinths and soffits, independent of sun direction.
      const shade=(.86+.14*Math.min(1,Math.max(0,v.y+.5)))*(normal.getY(i)<-.5?.62:1)
      b.c.push(tint.r*shade,tint.g*shade,tint.b*shade)
      v.fromBufferAttribute(normal,i)
      v.set(v.x/w,v.y/h,v.z/d).normalize()
      rotate(b.n,v.x,v.y,v.z)
    }
    if(shape.index) for(const j of shape.index.array)b.i.push(base+j)
    else for(let j=0;j<position.count;j++)b.i.push(base+j)
  }
  const box=(x: number,y: number,z: number,w: number,h: number,d: number,c: T.ColorRepresentation,angle=0,lit=false)=>add(cube,x,y,z,w,h,d,c,angle,lit)
  function round(x: number,y: number,z: number,r: number,h: number,c: T.ColorRepresentation,top=r,sides=16){
    const key=[top/r,sides].join('/')
    add(cached(key,()=>new T.CylinderGeometry(top/r,1,1,sides)),x,y+h/2,z,r,h,r,c)
  }
  function profile(y: number,points: readonly Point2[],c: T.ColorRepresentation,n=24){
    const shape=new T.LatheGeometry(points.map(([r,h])=>new T.Vector2(r,h)),n)
    add(shape,0,y,0,1,1,1,c)
    shape.dispose()
  }
  function plate(x: number,y: number,z: number,r: number,c: T.ColorRepresentation,lit=false) {
    add(cached('disc',()=>new T.CircleGeometry(1,20)),x,y,z,r,r,1,c,0,lit)
  }
  function window(x: number,y: number,z: number,w: number,h: number,trim: number,arched=true,light=0x46525b){
    const rise=arched?w/2:0
    for(const [margin,depth,color] of [[.23,.04,trim],[.1,.11,0x453e39],[0,.16,light]]){
      const width=w+2*margin
      box(x,y+(h-rise-margin)/2,z+depth,width,h-rise+margin,.08,color,0,!margin)
      if(arched)plate(x,y+h-rise,z+depth+.045,width/2,color,!margin)
    }
    box(x,y+h*.46,z+.24,.085,h*.92,.07,trim)
    box(x,y+h*.57,z+.24,w,.09,.07,trim)
    box(x,y-.19,z+.16,w+.64,.18,.43,trim)
  }
  function gable(width: number,base: number,rise: number,front: number,depth: number,wall: number,edge: number) {
    const p=new T.Shape()
    p.moveTo(-width/2,0);p.lineTo(width/2,0);p.lineTo(0,rise);p.closePath()
    const shape=new T.ExtrudeGeometry(p,{depth,bevelEnabled:false})
    add(shape,0,base,front-depth,1,1,1,wall)
    shape.dispose()
    for(const s of [-1,1])box(s*width/4,base+rise/2,front-depth/2,width/2*Math.hypot(1,2*rise/width)+.55,.34,depth+.44,edge,-s*Math.atan2(2*rise,width))
  }
  function foundation(points: readonly Point2[],bottom: number,top: number,c: T.ColorRepresentation){
    const path=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)))
    const shape=new T.ExtrudeGeometry(path,{depth:top-bottom,bevelEnabled:false})
    shape.rotateX(-Math.PI/2)
    add(shape,0,bottom,0,1,1,1,c)
    shape.dispose()
  }
  function finish(){
    for(const b of batches){
      const g=new T.BufferGeometry()
      const attrs: [string,number[]][]=[['position',b.p],['normal',b.n],['color',b.c]]
      for(const [key,data] of attrs)
        g.setAttribute(key,new T.Float32BufferAttribute(data,3))
      g.setIndex(b.i)
      const mesh=new T.Mesh(g,b.material)
      mesh.name=name+(b.material===glass?' windows':'')
      mesh.receiveShadow=true
      group.add(mesh)
    }
    cube.dispose()
    for(const shape of shapes.values())shape.dispose()
    return glass
  }
  return {place,around,round,profile,plate,window,box,gable,foundation,finish}
}
