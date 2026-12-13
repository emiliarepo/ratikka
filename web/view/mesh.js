import * as T from 'three'
const tint=new T.Color(),up=new T.Vector3(0,1,0),v=new T.Vector3(),w=new T.Vector3(),u=new T.Vector3()
const hex=new Map()
function rgb(c){
  if(typeof c==='object')return c
  if(!hex.has(c))hex.set(c,new T.Color(c))
  return hex.get(c)
}
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const lerp3=(a,b,u)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u]
export const xyz=(p,r=0,h=0,along=0)=>[p.x-p.tz*r+p.tx*along,p.y+h,p.z+p.tx*r+p.tz*along]
export class Batch {
  constructor(){
    this.p=[];this.c=[];this.i=[]
  }
  vertex(p,color){
    this.p.push(p[0],p[1],p[2])
    const c=rgb(color)
    this.c.push(c.r,c.g,c.b)
  }
  quad(a,b,c,d,ink){
    const j=this.p.length/3
    this.vertex(a,ink);this.vertex(b,ink);this.vertex(c,ink);this.vertex(d,ink)
    this.i.push(j,j+1,j+2,j,j+2,j+3)
  }
  stripe(a,b,l,r,top,color,bottom=top){
    this.quad(xyz(a,l,top),xyz(a,r,bottom),xyz(b,r,bottom),xyz(b,l,top),color)
  }
  axis(p,x,y,z,width,height,depth,color){
    const lo=x-width*.5,hi=x+width*.5,h=y+height*.5,t=y-height*.5
    const l=z-depth*.5,r=z+depth*.5
    const A=xyz(p,lo,t,l), B=xyz(p,hi,t,l), C=xyz(p,hi,t,r),D=xyz(p,lo,t,r)
    const E=xyz(p,lo,h,l), F=xyz(p,hi,h,l), G=xyz(p,hi,h,r),H=xyz(p,lo,h,r)
    this.quad(E,F,G,H,color);this.quad(D,C,B,A,color)
    this.quad(A,B,F,E,color);this.quad(B,C,G,F,color);this.quad(C,D,H,G,color);this.quad(D,A,E,H,color)
  }
  beam(a,b,w,h,color){
    const ax=v.fromArray(a),delta=u.fromArray(b).sub(ax)
    const len=delta.length()
    if(len<.0005)return
    delta.normalize()
    const right=wDir.crossVectors(delta,Math.abs(delta.y)>.995?fallback:up).normalize().multiplyScalar(w*.5)
    const above=hDir.crossVectors(right,delta).normalize().multiplyScalar(h*.5)
    const at=(p,dx,dy)=>[
      p[0]+dx*right.x+dy*above.x,
      p[1]+dx*right.y+dy*above.y,
      p[2]+dx*right.z+dy*above.z]
    const A=at(a,-1,-1),B=at(a,1,-1),C=at(a,1,1),D=at(a,-1,1)
    const E=at(b,-1,-1),F=at(b,1,-1),G=at(b,1,1),H=at(b,-1,1)
    this.quad(A,B,C,D,color);this.quad(E,H,G,F,color)
    this.quad(A,E,F,B,color);this.quad(B,F,G,C,color)
    this.quad(C,G,H,D,color);this.quad(D,H,E,A,color)
  }
  post(a,r,height,color,topR=r,n=8){
    const pts=[]
    for(let i=0;i<n;++i){
      const theta=i*Math.PI*2/n
      const x=Math.cos(theta),z=Math.sin(theta)
      pts.push([[a[0]+r*x,a[1],a[2]+r*z],[a[0]+topR*x,a[1]+height,a[2]+topR*z]])
    }
    for(let i=0;i<n;++i){
      const [a,b]=pts[i],[c,d]=pts[(i+1)%n]
      this.quad(a,b,d,c,color)
    }
  }
  wire(a,b,r,color){
    this.quad([a[0],a[1]-r,a[2]],[b[0],b[1]-r,b[2]],[b[0],b[1]+r,b[2]],[a[0],a[1]+r,a[2]],color)
    const dx=b[0]-a[0],dz=b[2]-a[2],f=r/(Math.hypot(dx,dz)||1)
    this.quad([a[0]-dz*f,a[1],a[2]+dx*f],[b[0]-dz*f,b[1],b[2]+dx*f],
      [b[0]+dz*f,b[1],b[2]-dx*f],[a[0]+dz*f,a[1],a[2]-dx*f],color)
  }
  mesh(mat,name,shadow=false){
    if(!this.i.length)return null
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setIndex(this.i)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const o=new T.Mesh(g,mat)
    o.name=name;o.castShadow=shadow;o.receiveShadow=true
    o.userData.dispose=()=>g.dispose()
    return o
  }
  add(group,mat,name,shadow=false){
    const mesh=this.mesh(mat,name,shadow)
    if(mesh)group.add(mesh)
    return mesh
  }
}
const wDir=new T.Vector3(),hDir=new T.Vector3(),fallback=new T.Vector3(0,0,1)
export function group(name){
  const root=new T.Group()
  root.name=name
  root.userData.dispose=()=>{
    for(const child of root.children)child.userData.dispose?.()
    root.clear()
  }
  return root
}
export function linePose(x,y,z,theta){
  return {x,y,z,tx:Math.cos(theta),tz:Math.sin(theta)}
}
export const paint=(props={})=>new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,...props})
export const porcelain=()=>new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:39,specular:0x343737})
