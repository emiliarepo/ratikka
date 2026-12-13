import * as T from 'three'
import {signage} from './signs.js'

export function frame(group){
  const solid=[],glass=[],lit=[],tint=new T.Color()
  function quad(a,b,c,d,color,layer=solid,uv){
    layer.push({points:[a,b,c,d],color,uv})
  }
  // An orthogonal beam between arbitrary endpoints. For posts the width
  // is along X. For horizontal rails depth is the vertical dimension.
  function beam(a,b,w,h,color,layer=solid){
    const p=new T.Vector3(...a),q=new T.Vector3(...b)
    const v=q.clone().sub(p).normalize()
    const u=new T.Vector3(v.z,0,-v.x)
    if(!u.lengthSq())u.x=1
    u.normalize()
    const t=v.clone().cross(u)
    function corners(o){
      return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>
        o.clone().addScaledVector(u,w*i/2).addScaledVector(t,h*j/2).toArray())
    }
    const l=corners(p),r=corners(q)
    quad(l[3],l[2],l[1],l[0],color,layer)
    quad(...r,color,layer)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(l[i],l[j],r[j],r[i],color,layer)
    }
  }
  function box(x,y,z,w,h,d,color){
    beam([x,y,z-d/2],[x,y,z+d/2],w,h,color)
  }
  function print(x,y,z,w,h,side,[u,v,a,b]){
    const l=x-side*w/2,r=x+side*w/2
    quad([l,y-h/2,z],[r,y-h/2,z],[r,y+h/2,z],[l,y+h/2,z],0xffffff,lit,
      [u/2048,1-(v+b)/1024,(u+a)/2048,1-v/1024])
  }
  function glow(a,b,c,d){
    quad(a,b,c,d,0xffffff,lit,[.55,.09,.56,.11])
  }
  function lamp(x,y,z,length){
    glow([x-.045,y,z-length/2],[x+.045,y,z-length/2],[x+.045,y,z+length/2],
      [x-.045,y,z+length/2])
  }
  function batch(name,layer,material){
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
    layer.length=0
  }
  function finish(){
    batch('Eliel · runko',solid,new T.MeshStandardMaterial({vertexColors:true,roughness:.65}))
    const panes=new T.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:.48,
      side:T.DoubleSide,depthWrite:false,shininess:62,specular:0x9abdc5})
    panes.forceSinglePass=true
    batch('Eliel · lasi',glass,panes)
    const panels=new T.MeshBasicMaterial({map:signage()})
    batch('Eliel · opasteet',lit,panels)
    return panels
  }
  return {beam,box,quad,glass,print,lamp,glow,finish}
}
