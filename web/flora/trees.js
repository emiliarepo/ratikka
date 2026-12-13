import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { random } from './atlas.js'

const V=(x,y,z)=>new Vector3(x,y,z)
const radial=(a,d,y)=>V(Math.sin(a)*d,y,Math.cos(a)*d)
const up=V(0,1,0)

export function model(id) {
  const r=random(3209+id), limbs=[],cards=[]
  const width=[.66,.84,.64,.5,1.64,1.6,1.6][id]
  const card=(p,w,h,yaw,angle,tilt,shade)=>cards.push({p,w,h,yaw,angle,tilt,shade})
  if(id>=5) {
    for(let i=0;i<4;i++) card(V(0,.5,0),width,1,i*.785,0,.15,.95)
    return {limbs,cards,width}
  }
  const birch=id===0,pine=id===2,spruce=id===3,bush=id===4
  const base=[.28,.25,.49,.09,.04][id]
  const radius=[.009,.014,.011,.011,.018][id]
  const spine=t=>V(Math.sin(t*8)*.009*t,t,.016*t*t)
  for(let i=0;i<9;i++) {
    const t=i*.1
    limbs.push([spine(t),spine(t+.1),radius*(1-t*.98)*(i?1:1.38),radius*(.9-t*.98),8])
  }
  const count=[26,28,21,68,18][id]
  for(let i=0;i<count;i++) {
    const t=(i+r()*.65)/count,a=i*2.4+r()*.6
    const y=base+t*(.92-base)
    const shape=spruce?(1-t)**.87:Math.sin(.55+t*2.5)**(pine?.55:.68)
    const d=width*.315*shape*(.68+r()*.43)
    const dy=(spruce?-.035:pine?.065:bush?.23:.15)*(1-t*.83)*(.68+r()*.65)
    const root=spine(y), joint=root.clone().add(radial(a,d*.54,dy*.36))
    const tip=root.clone().add(radial(a+.16,d,dy))
    const b=radius*(spruce?.23:.46)*(1-t*.75)
    limbs.push([root,joint,b,b*.57,4],[joint,tip,b*.57,b*.13,3])
    const scale=(.82+r()*.32)*(1-.53*t)
    for(let j=0;j<(spruce?3:5);j++) {
      const yaw=a+j*2.4+r()*.7
      const w=[.185,.247,.2,.152,.56][id]*scale
      const h=[.21,.227,.166,.194,.44][id]*scale
      const p=tip.clone().lerp(joint,j===0?.95:.06).add(radial(yaw,w*.22,(r()-.47)*h*.68))
      if(!spruce && !j) p.copy(joint)
      if(!spruce && j && (!pine || j<4)) limbs.push([joint,p,b*.32,0,3])
      const angle=(r()-.5)*(birch?2.6:1.6)
      card(p,w,h,yaw,angle,spruce?1.65+r()*1.25:birch && j===4?2.95+r()*.4:(r()-.42)*1.9,
        (.53+.55*t+.35*r())*(j?1:.69))
    }
  }
  return {limbs,cards,width}
}

// Unit-height meshes, shared across every tile. Crown normals span the leaf
// cards so diffuse illumination follows the canopy instead of each flat face.
export function geometry(m,id) {
  const position=[],normal=[],uv=[],color=[],index=[]
  function vertex(p,n,cell,u,v,s) {
    position.push(...p)
    normal.push(...n)
    uv.push((cell%4+u)/4,1-(Math.floor(cell/4)+v)/4)
    color.push(s,s,s)
  }
  function quad(k) {index.push(k,k+1,k+2,k+2,k+1,k+3)}
  for(const [a,b,w,v,sides] of m.limbs) {
    const axis=b.clone().sub(a).normalize()
    const right=axis.clone().cross(V(1,0,0)).normalize()
    const side=axis.clone().cross(right)
    const cell=id===0 && (sides===8 || w>.002)?7:15
    for(let i=0;i<=sides;i++) {
      const angle=i*2*Math.PI/sides
      const n=right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle))
      const u=.03+.94*i/sides
      if(i<sides) {
        const k=position.length/3
        if(v===0) index.push(k,k+1,k+2)
        else quad(k)
      }
      vertex(a.clone().addScaledVector(n,w),n,cell,u,.97,a.y===0?.38:.77)
      vertex(b.clone().addScaledVector(n,v),n,cell,u,.03,.87)
    }
  }
  for(const {p,w,h,yaw,angle,tilt,shade} of m.cards) {
    const axis=radial(yaw,1,0)
    const right=radial(yaw+Math.PI/2,1,0).applyAxisAngle(axis,angle)
    const vertical=up.clone().applyAxisAngle(axis,angle).applyAxisAngle(right,tilt)
    quad(position.length/3)
    for(const y of [-.5,.5]) for(const x of [-.5,.5]) {
      const q=p.clone().addScaledVector(right,x*w).addScaledVector(vertical,y*h)
      const n=V(q.x,.12+q.y*.16,q.z).normalize()
      vertex(q,n,id,x*.94+.5,.5-y*.94,shade*(y<0?.65:1.14))
    }
  }
  return buffers(position,normal,uv,color,index)
}

export function distant(cross) {
  const position=[],normal=[],uv=[],color=[],index=[]
  for(let i=0;i<(cross?2:1);i++) {
    const k=position.length/3
    for(const y of [0,1]) for(const x of [-.5,.5]) {
      position.push(i?0:x,y,i?x:0)
      normal.push(0,1,0)
      uv.push(x*.94+.5,.03+y*.94)
      const s=y?.97:.41
      color.push(s,s,s)
    }
    index.push(k,k+1,k+2,k+2,k+1,k+3)
  }
  return buffers(position,normal,uv,color,index)
}

function buffers(position,normal,uv,color,index) {
  const g=new BufferGeometry()
  for(const [name,data] of Object.entries({position,normal,uv,color}))
    g.setAttribute(name,new Float32BufferAttribute(data,name==='uv'?2:3))
  g.setIndex(index)
  return g
}
