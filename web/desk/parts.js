import * as T from 'three'
import {desk} from '../tram/cab.js'

// Envelopes only identify vertices in the two indexed batches. Picking uses
// the triangles themselves, including the raised lettering and moving grip.
function layout(tip){
  const parts=[]
  function part(action,contains,travel){
    parts.push({action,contains,travel,level:0,value:0,vertices:[],faces:[],bounds:new T.Box3()})
  }
  const sin=Math.sin(desk.angle),cos=Math.cos(desk.angle)
  const press=new T.Vector3(0,-sin,-cos).multiplyScalar(.004)
  for(const s of [-1,1]){
    for(const [i,action] of ['power','brake','bell','reverse','doors'].entries()){
      const x=s*desk.step/2,y=.078-i*.039
      part(action,p=>Math.abs(p.x-x)<.016&&Math.abs(p.y-y)<.014&&p.z>.011&&p.z<.026,press)
    }
    for(const [i,action] of ['doors','bell','emergency'].entries()){
      const x=s*(.596+i*.063)
      part(action,p=>(p.x-x)**2+(p.y+.038)**2<.021**2&&p.z>.007&&p.z<.019,press)
    }
    part('reverse',p=>Math.abs(p.x-s*.722)<.022&&Math.abs(p.y-.05)<.033&&p.z>.009&&p.z<.04,press)
    for(let j=0;j<(s<0?1:3);j++)for(let k=0;k<4;k++){
      const x=s*(.387+k*.068),z=tip+.99+j*.075
      part(['power','doors','bell','brake'][(j+k)%4],(_,p)=>
        Math.abs(p.x-x)<.027&&Math.abs(p.z-z)<.026&&p.y>1.199&&p.y<1.226,new T.Vector3(0,-.006,0))
    }
  }
  part('lever',(_,p,id)=>p.x>-.55&&p.x<-.35&&p.z>tip+1.02&&p.z<tip+1.19&&
    p.y<1.415&&(p.y>1.308||id===4&&p.y>1.22))
  return parts
}

export function instruments(section){
  const tip=-section.length/2,parts=layout(tip)
  // The aft body already has its half-turn relative to the section.
  const body=section.group.children.find(o=>o.children.some(m=>m.name==='paint'))
  const origin=new T.Vector3(0,desk.height,tip+desk.depth)
  const pivot=new T.Vector3(-.477,1.235,tip+1.161)
  const x=new T.Vector3(1,0,0),v=new T.Vector3(),local=new T.Vector3()
  const targets=[...parts]
  for(const mesh of body.children){
    if(mesh.name!=='paint'&&mesh.name!=='glow')continue
    const {attributes:a,index}=mesh.geometry
    const owner=[]
    const shield={faces:[],bounds:new T.Box3()}
    for(let i=0;i<a.position.count;i++){
      v.fromBufferAttribute(a.position,i)
      if(v.y<1.19||v.y>1.55||v.z<tip+.54||v.z>tip+1.2||Math.abs(v.x)>.75)continue
      if(a.surfaceId&&![3,4].includes(a.surfaceId.getX(i)))continue
      local.copy(v).sub(origin).applyAxisAngle(x,desk.angle)
      owner[i]=parts.find(p=>p.contains(local,v,a.surfaceId?.getX(i)))
    }
    const used=new Set()
    for(let i=0;i<index.count;i+=3){
      const u=index.array[i],p=owner[u]
      const w=index.array[i+1],t=index.array[i+2]
      // The lip overhangs the wing consoles. Do not pick through the moulding,
      // switch bases, or the stationary rubber boot.
      if(!p){
        if(a.surfaceId?.getX(u)===3){
          shield.faces.push([a.position,u,w,t])
          for(const k of [u,w,t])shield.bounds.expandByPoint(v.fromBufferAttribute(a.position,k))
        }
        continue
      }
      if(owner[w]!==p||owner[t]!==p)continue
      p.faces.push([a.position,u,w,t])
      for(const k of [u,w,t]){
        if(used.has(k))continue
        used.add(k)
        const pos=new T.Vector3().fromBufferAttribute(a.position,k)
        const color=new T.Vector3().fromBufferAttribute(a.color,k)
        const normal=new T.Vector3().fromBufferAttribute(a.normal,k)
        p.vertices.push({a,k,pos,color,normal})
        p.bounds.expandByPoint(pos)
      }
    }
    if(shield.faces.length)targets.push(shield)
  }
  const ray=new T.Ray(),inverse=new T.Matrix4(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3()
  function pick(worldRay){
    ray.copy(worldRay).applyMatrix4(inverse.copy(body.matrixWorld).invert())
    let best=Infinity,found=null
    for(const p of targets){
      if(!p.action&&!found)continue
      if(!ray.intersectsBox(p.bounds))continue
      for(const [pos,i,j,k] of p.faces){
        v.fromBufferAttribute(pos,i)
        b.fromBufferAttribute(pos,j)
        c.fromBufferAttribute(pos,k)
        if(ray.intersectTriangle(v,b,c,false,hit)){
          const d=hit.distanceToSquared(ray.origin)
          if(d<best){best=d;found=p}
        }
      }
    }
    return found?.action?found:null
  }
  function update(p,level,value){
    if(p.level===level&&p.value===value)return
    p.level=level;p.value=value
    p.bounds.makeEmpty()
    const angle=-value*.35
    const ranges=new Map()
    function write(attribute,k,point){
      attribute.setXYZ(k,point.x,point.y,point.z)
      const span=ranges.get(attribute)
      if(!span)ranges.set(attribute,{first:k,last:k})
      else{span.first=Math.min(span.first,k);span.last=Math.max(span.last,k)}
    }
    for(const {a,k,pos,color,normal} of p.vertices){
      v.copy(pos)
      if(p.travel)v.addScaledVector(p.travel,value)
      else{
        v.sub(pivot).applyAxisAngle(x,angle).add(pivot)
        b.copy(normal).applyAxisAngle(x,angle)
        write(a.normal,k,b)
      }
      p.bounds.expandByPoint(v)
      write(a.position,k,v)
      write(a.color,k,b.copy(color).multiplyScalar(1+level*.38))
    }
    for(const [attribute,{first,last}] of ranges){
      attribute.addUpdateRange(first*3,(last-first+1)*3)
      attribute.needsUpdate=true
    }
  }
  return {parts,pick,update}
}
