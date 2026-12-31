import * as T from 'three'
import {spend} from '../../../render/panels.js'
import {signage} from './signs.js'
import {onMains} from '../../../render/dress.js'

export type Point3 = readonly [number, number, number]
type Quad = [Point3, Point3, Point3, Point3]
type Rectangle = readonly [number, number, number, number]
interface Face {points: Quad; color: number; uv?: Rectangle}

export function frame(group: T.Group){
  const solid: Face[]=[],glass: Face[]=[],lit: Face[]=[],tint=new T.Color()
  function quad(a: Point3,b: Point3,c: Point3,d: Point3,color: number,layer=solid,uv?: Rectangle){
    layer.push({points:[a,b,c,d],color,uv})
  }
  // An orthogonal beam between arbitrary endpoints. For posts the width
  // is along X. For horizontal rails depth is the vertical dimension.
  function beam(a: Point3,b: Point3,w: number,h: number,color: number,layer=solid){
    const p=new T.Vector3(...a),q=new T.Vector3(...b)
    const v=q.clone().sub(p).normalize()
    const u=new T.Vector3(v.z,0,-v.x)
    if(!u.lengthSq())u.x=1
    u.normalize()
    const t=v.clone().cross(u)
    function corners(o: T.Vector3): Quad{
      const p=(i: number,j: number)=>o.clone().addScaledVector(u,w*i/2).addScaledVector(t,h*j/2).toArray()
      return [p(-1,-1),p(1,-1),p(1,1),p(-1,1)]
    }
    const l=corners(p),r=corners(q)
    quad(l[3],l[2],l[1],l[0],color,layer)
    quad(...r,color,layer)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(l[i],l[j],r[j],r[i],color,layer)
    }
  }
  function box(x: number,y: number,z: number,w: number,h: number,d: number,color: number){
    beam([x,y,z-d/2],[x,y,z+d/2],w,h,color)
  }
  function print(x: number,y: number,z: number,w: number,h: number,side: number,[u,v,a,b]: Rectangle){
    const l=x-side*w/2,r=x+side*w/2
    quad([l,y-h/2,z],[r,y-h/2,z],[r,y+h/2,z],[l,y+h/2,z],0xffffff,lit,
      [u/2048,1-(v+b)/1024,(u+a)/2048,1-v/1024])
  }
  function glow(a: Point3,b: Point3,c: Point3,d: Point3){
    quad(a,b,c,d,0xffffff,lit,[.55,.09,.56,.11])
  }
  function lamp(x: number,y: number,z: number,length: number){
    glow([x-.045,y,z-length/2],[x+.045,y,z-length/2],[x+.045,y,z+length/2],
      [x-.045,y,z+length/2])
  }
  function batch(name: string,layer: Face[],material: T.Material){
    const xyz=[],rgb=[],idx=[],tex=[]
    for(const {points,color,uv} of layer){
      const n=xyz.length/3
      tint.setHex(color)
      for(const p of points){
        xyz.push(...p)
        rgb.push(tint.r,tint.g,tint.b)
      }
      idx.push(n,n+1,n+2,n,n+2,n+3)
      if(uv){
        const [u,v,a,b]=uv
        tex.push(u,v,a,v,a,b,u,b)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setIndex(idx)
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    if(tex.length)geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
    else geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,material)
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=layer===solid
    group.add(mesh)
    spend(layer)
  }
  function finish(){
    batch('Eliel · runko',solid,new T.MeshStandardMaterial({vertexColors:true,roughness:.65}))
    const panes=new T.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:.48,
      side:T.DoubleSide,depthWrite:false,shininess:62,specular:0x9abdc5})
    panes.forceSinglePass=true
    batch('Eliel · lasi',glass,panes)
    const panels=onMains(new T.MeshBasicMaterial({map:signage()}))
    batch('Eliel · opasteet',lit,panels)
    return panels
  }
  return {beam,box,quad,glass,print,lamp,glow,finish}
}
