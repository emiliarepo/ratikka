import {Color,DoubleSide,LOD,Group,Mesh,type Object3D} from 'three'
import {MeshLambertNodeMaterial,type Node} from 'three/webgpu'
import {abs,attribute,mix,normalGeometry,smoothstep,vec3} from 'three/tsl'
import {steady} from '../../../render/gpu/nodes.js'
import {Batch,paint,lerp3,xyz,type Point,type Vertex,type LinePose,type Ink} from '../../../render/mesh.js'
import {finite,list,numbers,record} from '../../../core/rc.js'
import {crossingRows,rows,vertex} from '../../bridges/raised/packed.js'

type XZ=Pick<LinePose,'x'|'z'>
type Wall=[start:Vertex,end:Vertex,base:number]
type Wing=[start:Vertex,end:Vertex,side:number]
type Hut=[key:string,x:number,z:number,y:number,tx:number,tz:number,width:number,length:number,shed:boolean]
type Border=[key:string,row:Vertex[]]
type Wire=[a:Vertex,b:Vertex,...hangers:Vertex[]]
type Track=[x:number,y:number,z:number,tx:number,tz:number]
type Trams=Record<string,Track[]>
type SceneDeck={way:string,name?:string|null,depth:number,walls:Wall[],wings?:Wing[],
  suspension?:Wire[],tramway?:Trams,banks?:Vertex[],stone?:Vertex[],cottages?:Hut[],hedges?:Border[],
  parking?:Vertex[][],retaining?:Border[],enclosures?:Border[],brook?:number[]}

function wall(value:unknown):value is Wall{
  return list(value)&&vertex(value[0])&&vertex(value[1])&&finite(value[2])
}
function hut(value:unknown):value is Hut{
  return list(value)&&typeof value[0]==='string'&&numbers(value.slice(1,8))&&typeof value[8]==='boolean'
}
function border(value:unknown):value is Border{
  return list(value)&&typeof value[0]==='string'&&rows(value[1],vertex)
}
function wire(value:unknown):value is Wire{
  return rows(value,vertex)&&value.length>=2
}
function track(value:unknown):value is Track{
  return numbers(value)&&value.length>=5
}
function optionalRows<T>(value:unknown,read:(row:unknown)=>row is T):value is T[]|undefined{
  return value===undefined||rows(value,read)
}
function surfaceDeck(value:Record<string,unknown>):value is Record<string,unknown>&SceneDeck{
  return typeof value.way==='string'&&(value.name==null||typeof value.name==='string')&&
    finite(value.depth)&&rows(value.walls,wall)&&optionalRows(value.wings,wall)&&
    optionalRows(value.suspension,wire)&&
    (value.tramway===undefined||(record(value.tramway)&&Object.values(value.tramway).every(points=>rows(points,track))))&&
    optionalRows(value.banks,vertex)&&optionalRows(value.stone,vertex)&&optionalRows(value.cottages,hut)&&
    optionalRows(value.hedges,border)&&optionalRows(value.retaining,border)&&optionalRows(value.enclosures,border)&&
    optionalRows(value.parking,(row):row is Vertex[]=>rows(row,vertex))&&
    (value.brook===undefined||(numbers(value.brook)&&value.brook.length%9===0))
}

// Distances along the mapped box and across the Hämeentie viaduct.
// Both tracks share the same contact profile, including the approaches.
function boxDistance({x,z}:XZ){
  const a=x-167.83,b=z+3423.73
  return Math.max(Math.abs(.839*a+.544*b)-21,Math.abs(.839*b-.544*a)-5)
}
export function covered(p:XZ){
  const a=p.x-924,b=p.z+3456
  return boxDistance(p)<10 ||
    (Math.abs(.952*a+.307*b)<25 && Math.abs(.952*b-.307*a)<12)
}
export function contactHeight(p:XZ){
  const t=Math.min(1,Math.max(0,(boxDistance(p)-4)/38))
  return 4.81+.69*t*t*(3-2*t)
}

const lower=(p:Vertex,h:number):Point=>[p[0],p[1]-h,p[2]]
function panels(m:Batch,d:SceneDeck){
  const tunnel=d.way==='w1189565327'
  for(const [a,b,side] of d.wings||[]){
    const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz)
    const outer=(p:Vertex):Point=>[p[0]-side*dz/length*1.52,p[1],p[2]+side*dx/length*1.52]
    const base=(p:Vertex):Point=>[p[0],8.94,p[2]]
    const count=Math.ceil(length/2)
    for(let i=0;i<count;i++){
      const p=lerp3(a,b,i/count),q=lerp3(a,b,(i+1)/count)
      const u=outer(p),v=outer(q)
      m.quad(p,q,base(q),base(p),i%2?0xa9a79c:0x9e9c92)
      m.quad(u,v,base(v),base(u),0x837f75)
      m.quad(p,q,v,u,0xb6b1a3)
      m.beam(p,q,.22,.21,0xcac5b9)
      m.beam(lower(p,.45),lower(q,.45),.09,.12,0x537373)
      m.beam(p,base(p),.036,.036,0x6d7069)
    }
    m.quad(b,outer(b),base(outer(b)),base(b),0x88847b)
  }
  for(const [a,b,base] of d.walls){
    const count=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/2.5)
    for(let i=0;i<count;i++){
      const p=lerp3(a,b,i/count),q=lerp3(a,b,(i+1)/count)
      const foot=(v:Vertex):Point=>[v[0],base,v[2]]
      m.quad(p,q,foot(q),foot(p),i%3===0?0x99978c:0xa6a49a)
      m.beam(lower(p,d.depth+.12),lower(q,d.depth+.12),.34,.27,0x827f77)
      if(tunnel){
        m.beam(lower(p,1.22),lower(q,1.22),.035,.16,0x466763)
        m.beam(lower(p,4.95),lower(q,4.95),.12,.42,0x686967)
        m.beam(foot(p),lower(p,d.depth),.028,.028,0x65665f)
        if(i%3===1)m.beam(lower(p,.94),lower(lerp3(p,q,.75),.94),.17,.085,0xfff4ce)
      }
    }
    if(tunnel)for(const p of [a,b])m.beam([p[0],base,p[2]],p,.32,.32,0xc0baac)
  }
}
// The shared deck shader already weathers asphalt. Supply the two municipal
// tints on its existing vertices, without a second near-coplanar top skin.
function paving(root:Object3D,d:SceneDeck){
  const mesh=root.getObjectByName('deck '+d.name)
  if(!(mesh instanceof Mesh))return
  const {lane,color}=mesh.geometry.attributes
  const swatches=new Map([[1,new Color(0x819353)],[23,new Color(0x92918e)],[24,new Color(0x84827f)]])
  for(let i=0;i<lane.count;i++){
    const c=swatches.get(lane.getZ(i))
    if(c)color.setXYZ(i,c.r,c.g,c.b)
  }
  color.needsUpdate=true
}

function triangle(m:Batch,a:Vertex,b:Vertex,c:Vertex,color:Ink){
  const i=m.p.length/3
  for(const p of [a,b,c])m.vertex(p,color)
  m.i.push(i,i+1,i+2)
}

function cottage(m:Batch,[key,x,z,y,tx,tz,width,length,shed]:Hut){
  const p={x,y,z,tx,tz},w=width/2,l=length/2
  const at=(u:number,v:number,t:number)=>xyz(p,u,v,t)
  const seed=Number(key.slice(1))
  const siding=[0x963c2b,0xb87c43,0xe3bd73,0x809589,0xb05235,0xd9d3b2][seed%6]
  const roof=[0x43494b,0x7d4637,0x556563,0x5d5653][seed%4],trim=0xf5ebd6
  if(shed){
    for(const side of [-1,1]){
      const u=side*(w+.04),v=side*(l+.04)
      m.quad(at(u,-.28,-l),at(u,-.28,l),at(u,2.2,l),at(u,2.2,-l),siding)
      m.quad(at(-w,-.28,v),at(w,-.28,v),at(w,2.2,v),at(-w,2.2,v),siding)
    }
    m.axis(p,0,2.25,0,width+.36,.17,length+.36,roof)
    m.axis(p,0,1.08,-l-.075,Math.min(width-.25,1.05),1.96,.07,0x645542)
    return
  }
  const ridge=3.48+(seed%7)*.055
  for(const s of [-1,1]){
    const e=s*(w+.31),end=s*(l+.31)
    m.quad(at(e,2.62,-l-.31),at(0,ridge,-l-.31),at(0,ridge,l+.31),at(e,2.62,l+.31),roof)
    m.quad(at(e,2.62,-l-.31),at(e,2.51,-l-.31),at(e,2.51,l+.31),at(e,2.62,l+.31),trim)
    const face=(u:number,v:number,t=.045)=>at(u,v,s*(l+t))
    m.quad(face(-w,-.32),face(w,-.32),face(w,2.69),face(-w,2.69),siding)
    triangle(m,face(-w,2.69),face(w,2.69),face(0,ridge),siding)
    for(const side of [-1,1]){
      const corner=side*(w+.31)
      m.quad(at(corner,2.52,end),at(0,ridge-.1,end),at(0,ridge,end),at(corner,2.62,end),trim)
    }
    const panel=(a:number,b:number,h:number,k:number,t:number,c:Ink)=>m.quad(face(a,h,t),face(b,h,t),face(b,k,t),face(a,k,t),c)
    panel(-w,w,-.32,.19,.05,0x696662)
    if(s===1){
      panel(-.53,.53,.19,2.35,.08,trim)
      panel(-.46,.46,.19,2.27,.09,0x5c5140)
      panel(-.32,.32,1.36,2.1,.1,0x3e555a)
    }
    for(const side of [-1,1]){
      panel(side*w,side*(w-.12),.19,2.64,.06,trim)
      if(s===1)continue
      const mid=side*w*.4
      panel(mid-.49,mid+.49,.93,2.1,.07,trim)
      panel(mid-.41,mid+.41,1.02,2.02,.08,0x415761)
      panel(mid-.025,mid+.025,1,2.04,.09,trim)
      panel(mid-.41,mid+.41,1.69,1.74,.09,trim)
      if(seed%3!==0){
        m.axis(p,mid,.85,-l-.16,1.1,.19,.28,seed%2?0x804d33:trim)
        for(let j=0;j<5;j++){
          const u=mid+(j-2)*.2
          const h=1.03+.09*Math.sin(seed+j)
          m.quad(face(u-.14,.94,.13),face(u+.14,.94,.13),face(u+.1,h,.27),face(u-.1,h,.27),0x637b3a)
          const bud=[0xe9a1ae,0xecc768,0xb73e40][(seed+j)%3]
          triangle(m,face(u-.06,h,.26),face(u+.06,h,.26),face(u,h+.11,.23),bud)
        }
      }
    }
    m.quad(at(s*(w+.04),-.32,-l),at(s*(w+.04),-.32,l),
           at(s*(w+.04),2.65,l),at(s*(w+.04),2.65,-l),siding)
  }
  if(seed%3)m.axis(p,.55,ridge-.07,.42,.4,1.1,.45,0x825043)
}

function hedgerows(m:Batch,hedges:Border[]){
  const leaves=[0x577336,0x496a32,0x6a813a,0x406538,0x547638]
  for(const [key,row] of hedges){
    const seed=Number(key.slice(1)),h=.81+(seed%5)*.11
    for(let i=1;i<row.length;i++){
      const a=row[i-1],b=row[i]
      const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz)
      if(length<.01)continue
      const point=(p:Vertex,u:number,y:number,t:number):Point=>[p[0]+(t*dx-u*dz)/length,p[1]+y,p[2]+(t*dz+u*dx)/length]
      const ink=leaves[(seed+Math.floor(i/3))%5]
      const cap=h+.07*Math.sin(i*1.76)
      // Share the two pentagonal sections between sides, crown and ends.
      const base=m.p.length/3
      for(const [p,t] of [[a,-.12],[b,.12]] as const){
        m.vertex(point(p,-.44,-.28,t),0x344c28)
        m.vertex(point(p,-.33,cap,t),ink)
        m.vertex(point(p,0,cap+.1,t),0x77904d)
        m.vertex(point(p,.33,cap,t),ink)
        m.vertex(point(p,.44,-.28,t),0x344c28)
      }
      for(const side of [-1,1]){
        const mid=point(lerp3(a,b,.5),side*(.42+.04*Math.cos(i)),cap*.66,0)
        const j=m.p.length/3,k=side<0?base:base+3
        m.vertex(mid,leaves[(seed+i)%5])
        m.i.push(k,k+1,j,k+1,k+6,j,k+6,k+5,j,k+5,k,j)
      }
      for(const k of [base+1,base+2])m.i.push(k,k+1,k+6,k,k+6,k+5)
      if(i===1)m.i.push(base,base+3,base+1,base,base+4,base+3)
      if(i===row.length-1)m.i.push(base+5,base+6,base+8,base+5,base+8,base+9)
    }
  }
}

function waterside(m:Batch,banks:Vertex[],stone:Vertex[]){
  for(const [i,[x,y,z]] of stone.entries()){
    const a=i*2.39,r=.28+.095*Math.sin(i*.47)
    const p={x,y,z,tx:Math.cos(a),tz:Math.sin(a)}
    const tint=[0x92857a,0xa79e90,0x746e64,0x87857c,0x897a75][i%5]
    for(let k=0;k<5;k++){
      const corner=(j:number,scale:number,h:number)=>xyz(p,r*scale*Math.cos(j*1.257),h,r*scale*Math.sin(j*1.257))
      m.quad(corner(k,1.36,-.28),corner(k+1,1.36,-.28),corner(k+1,.59,r*.68),corner(k,.59,r*.68),tint)
      triangle(m,corner(k,.59,r*.68),corner(k+1,.59,r*.68),xyz(p,0,r),tint)
    }
  }
  for(const [i,[x,y,z]] of banks.entries()){
    const a=i*2.4,r=.24+.13*Math.cos(i*13.3)
    const p={x,y,z,tx:Math.cos(a),tz:Math.sin(a)}
    const top=xyz(p,0,r*.64,.04)
    const rim=[[-r,-r],[r,-r],[r,r],[-r,r]].map(([u,v])=>xyz(p,u,-.14,v))
    for(let k=0;k<4;k++)triangle(m,rim[k],rim[(k+1)%4],top,k%2?0x81796a:0x9a9281)
    if(i%5===0)continue
    for(let j=0;j<9;j++){
      const u=Math.cos(j*2.4),v=Math.sin(j*2.4),h=.44+.28*Math.sin(i+j*3.1)
      const tip=xyz(p,u*.46,h,v*.43)
      m.quad(xyz(p,u*.16,-.21,v*.16),xyz(p,u*.16+.055,-.21,v*.16+.04),
             xyz(p,u*.33+.035,h*.8,v*.3),tip,j%3?0x738a44:0xb1a858)
    }
  }
}

function edges(m:Batch,d:SceneDeck){
  for(const row of d.parking||[]){
    for(let i=1;i<row.length;i++){
      const a=row[i-1],b=row[i],dx=b[0]-a[0],dz=b[2]-a[2]
      const edge=(p:Vertex,s:number):Point=>[p[0]-dz*s,p[1]+.027,p[2]+dx*s]
      m.quad(edge(a,-.07),edge(a,.07),edge(b,.07),edge(b,-.07),0xe7e2cd)
    }
  }
  for(const [,row] of d.retaining||[]){
    for(let i=1;i<row.length;i++){
      const a=row[i-1],b=row[i]
      m.beam(lower(a,-.52),lower(b,-.52),.31,1.68,i%3?0x968e82:0xa1998b)
      m.beam(lower(a,-1.4),lower(b,-1.4),.38,.11,0xcac2b5)
    }
  }
  for(const [,row] of d.enclosures||[]){
    for(let i=1;i<row.length;i++){
      const a=row[i-1],b=row[i]
      m.post(lower(a,.2),.046,1.67,0x48524d,.043,5)
      for(const h of [.14,1.38])m.wire(lower(a,-h),lower(b,-h),.026,0x475449)
      for(let j=0;j<8;j++){
        const p=lerp3(a,b,j/8)
        m.wire(lower(p,-.14),lower(p,-1.38),.012,0x576458)
      }
    }
  }
}

/** Painted as the batch says. In winter snow lies on hedges, roofs and walls. */
function snowed(snow:Node<'float'>){
  const mat=new MeshLambertNodeMaterial({side:DoubleSide})
  mat.colorNode=mix(attribute<'vec3'>('color','vec3'),vec3(.744,.81,.865),smoothstep(.47,.78,abs(normalGeometry.y)).mul(snow).mul(.91))
  return steady(mat)
}

export function addVallila(root:Object3D,paths:unknown,snow:Node<'float'>){
  const CELL=300,material=paint(),cells=new Map<string,Batch>()
  for(const d of crossingRows(paths)){
    if(!record(d)||!list(d.walls)||!d.walls.length)continue
    if(!surfaceDeck(d))throw new Error('Bad RC crossing scenery '+d.way)
    const [wx,,wz]=d.walls[0][0],key=Math.floor(wx/CELL)+'_'+Math.floor(wz/CELL)
    let m=cells.get(key)
    if(!m)cells.set(key,m=new Batch())
    panels(m,d)
    for(const [a,b,...hangers] of d.suspension||[]){
      for(const p of [a,b])m.post(p,.095,6.53,0x535e5e,.068)
      m.wire(lower(a,-6.32),lower(b,-6.32),.022,0x4b5151)
      for(const p of hangers)m.beam(lower(p,-5.535),lower(p,-6.32),.035,.035,0x4e5656)
    }
    for(const points of Object.values(d.tramway||{})){
      let a:LinePose|undefined
      for(const [x,y,z,tx,tz] of points){
        const b={x,y,z,tx,tz}
        // The tiled pointwork owns both upper rails through the abutments.
        if(a)m.wire(xyz(a,0,5.5),xyz(b,0,5.5),.016,0x484742)
        a=b
      }
    }
    paving(root,d)
    if(d.banks)waterside(m,d.banks,d.stone||[])
    const extra=new Batch()
    for(const hut of d.cottages||[])cottage(extra,hut)
    hedgerows(extra,d.hedges||[])
    edges(extra,d)
    if(extra.i.length){
      const detail=extra.mesh(snowed(snow),d.name+' • ympäristö')
      if(!detail)throw new Error('Missing Vallila scenery geometry')
      const bounds=detail.geometry.boundingSphere
      if(!bounds)throw new Error('Missing Vallila scenery bounds')
      const lod=new LOD()
      lod.position.copy(bounds.center)
      detail.position.copy(lod.position).negate()
      lod.addLevel(detail,0)
      lod.addLevel(new Group(),bounds.radius+310,.06)
      lod.userData.dispose=()=>{
        detail.userData.dispose()
        detail.material.dispose()
      }
      root.add(lod)
    }
    if(d.brook){
      for(let i=0;i<d.brook.length;i+=9){
        const j=m.p.length/3
        for(let k=i;k<i+9;k+=3){
          const p:Point=[d.brook[k],d.brook[k+1],d.brook[k+2]]
          const light=.5+.5*Math.sin(.53*p[2]+.16*p[0])
          m.vertex(p,new Color(0x395f60).lerp(new Color(0x698778),light))
        }
        m.i.push(j,j+1,j+2)
      }
    }
  }
  for(const [key,m] of cells)m.add(root,material,'Vallila • rakenteet '+key,true)
}
