import * as T from 'three'
import type {Node,UniformNode} from 'three/webgpu'
import {Fn,If,Loop,abs,attribute,diffuseColor,dot,exp,float,floor,fract,fwidth,length,max,min,mix,mod,positionGeometry,renderGroup,smoothstep,uniformArray,uv,
  vec2,vec3} from 'three/tsl'
import {grain,speck} from '../../../render/gpu/grain.js'
import {LitMaterial} from '../../../render/gpu/lit.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import {dress,painted} from '../../../render/dress.js'
import {seaworn} from '../../../render/waterline.js'
import {initialLevel} from '../../../render/levels.js'
import {Batch,group,paint,xyz,linePose,lerp3,type LinePose,type Point} from '../../../render/mesh.js'
import {contains,cellKey} from '../../ground/spatial.js'
import {finite,list,numbers,record} from '../../../core/rc.js'

type Point2=[x:number,z:number]
type Segment=readonly [start:Point2,end:Point2,...attributes:unknown[]]
type Edge=[start:Point2,end:Point2,rail:boolean]
type Barrier=[start:Point2,end:Point2,kind:string]
type Fixture=[kind:string,x:number,z:number,angle:number]
type Area=[id:string,outline:Point2[]]
type Deck={source:string,ring:Point2[],axis:number,profile:Point2[],angle:number,parts:Point2[][],
  edges:Edge[],barriers:Barrier[],fixtures:Fixture[],areas:Area[],obstacle?:Point2[],shed?:Point2[]}
type PierData={version:1,sea:number,decks:Deck[]}
type Materials={deck:T.Material}&Record<'frame'|'glass'|'light',T.MeshLambertMaterial>

function rows<T>(value:unknown,read:(row:unknown)=>row is T,min=0):value is T[]{
  if(!list(value)||value.length<min)return false
  for(const entry of value)if(!read(entry))return false
  return true
}
function pair(value:unknown):value is Point2{return numbers(value)&&value.length===2}
function polygon(value:unknown):value is Point2[]{return rows(value,pair,3)}
function edge(value:unknown):value is Edge{
  return list(value)&&pair(value[0])&&pair(value[1])&&typeof value[2]==='boolean'
}
function barrier(value:unknown):value is Barrier{
  return list(value)&&pair(value[0])&&pair(value[1])&&typeof value[2]==='string'
}
function fixture(value:unknown):value is Fixture{
  return list(value)&&typeof value[0]==='string'&&finite(value[1])&&finite(value[2])&&finite(value[3])
}
function area(value:unknown):value is Area{
  return list(value)&&typeof value[0]==='string'&&polygon(value[1])
}
function deck(value:unknown):value is Deck{
  return record(value)&&typeof value.source==='string'&&polygon(value.ring)&&
    finite(value.axis)&&rows(value.profile,pair,2)&&finite(value.angle)&&rows(value.parts,polygon,1)&&
    rows(value.edges,edge)&&rows(value.barriers,barrier)&&rows(value.fixtures,fixture)&&rows(value.areas,area)&&
    (value.obstacle===undefined||polygon(value.obstacle))&&(value.shed===undefined||polygon(value.shed))
}
function pierData(value:Record<string,unknown>):value is Record<string,unknown>&PierData{
  return value.version===1&&finite(value.sea)&&rows(value.decks,deck)
}

const iron=0x304048,zinc=0x9ca7a5,white=0xf0ede0,red=0xe45124,black=0x22292c
const wood=0x86684b,pine=0xbb9165,blue=0x355d64

function height(d:Deck,x:number,z:number){
  const u=d.axis?z:x
  for(let i=1;i<d.profile.length;i++){
    const [b,h]=d.profile[i]
    if(u<=b){
      const [a,y]=d.profile[i-1]
      return y+(h-y)*(u-a)/(b-a)
    }
  }
  return d.profile[d.profile.length-1][1]
}

// Transverse planks, staggered ends, countersunk nails and faded grain.
// Local metre UVs keep joints continuous over all grade breaks.
function timber(snow:UniformNode<'float',number>,night:UniformNode<'float',number>,lamps:T.Vector2[]){
  const mat=new LitMaterial(),one=float(1)
  mat.side=T.DoubleSide
  mat.colorNode=Fn(()=>{
    const p=uv(),px=max(.0001,length(fwidth(p))).toVar(),size=vec2(.153,4.2)
    const cell=p.div(size).toVar()
    cell.y.addAssign(mod(floor(cell.x),3).div(3))
    const end=float(.5).sub(abs(fract(cell).sub(.5))).mul(size).toVar()
    const joint=one.sub(smoothstep(.001,px.mul(.4).add(.006),min(end.x,end.y)))
    const fibre=grain(vec2(p.x.mul(260).add(grain(p.mul(vec2(16,1))).mul(3)),p.y.mul(2.7)))
    const screw=length(vec2(end.x.sub(.032),abs(fract(p.y.div(.7)).sub(.5)).mul(.7)))
    const pin=one.sub(smoothstep(.003,px.mul(.25).add(.007),screw))
    const wear=grain(p.mul(vec2(3.2,.72))).toVar()
    const base=attribute<'vec3'>('color','vec3').mul(wear.mul(.2).add(.91)
      .add(speck(floor(cell)).sub(.5).mul(.23).sub(joint.mul(.58)).mul(one.sub(smoothstep(.008,.071,px))))
      .add(fibre.sub(.5).mul(.31).sub(pin.mul(.63)).mul(one.sub(smoothstep(.004,.045,px)))))
    return mix(base,vec3(.74,.8,.86),snow.mul(wear.mul(.24).add(.65)))
  })()
  const posts=uniformArray(lamps,'vec2').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec2'>}
  mat.emissiveNode=Fn(()=>{
    const glow=float(0).toVar(),at=positionGeometry.xz
    If(night.greaterThan(.001),()=>{
      Loop(lamps.length,({i})=>{
        const offset=at.sub(posts.element(i)).toVar()
        glow.addAssign(exp(dot(offset,offset).mul(-.073)))
      })
    })
    return diffuseColor.rgb.mul(vec3(.69,.46,.23)).mul(night).mul(glow)
  })()
  return steady(mat)
}

function boards(d:Deck,root:T.Group,mat:T.Material){
  const top=new Batch(),uv:number[]=[]
  const c=Math.cos(d.angle),s=Math.sin(d.angle),[x0,z0]=d.ring[0]
  for(const part of d.parts){
    const base=top.p.length/3
    for(const [x,z] of part){
      top.vertex([x,height(d,x,z),z],0xb29b80)
      uv.push((x-x0)*c+(z-z0)*s,(z-z0)*c-(x-x0)*s)
    }
    const triangles=T.ShapeUtils.triangulateShape(part.map(([x,z])=>new T.Vector2(x,z)),[])
    for(const [a,b,c] of triangles)top.i.push(base+c,base+b,base+a)
  }
  const mesh=top.add(root,mat,d.source)
  if(!mesh)throw new Error('Empty pier deck '+d.source)
  mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
}

function distance(x:number,z:number,[a,b]:Segment){
  const u=b[0]-a[0],v=b[1]-a[1]
  const t=Math.max(0,Math.min(1,((x-a[0])*u+(z-a[1])*v)/(u*u+v*v)))
  return Math.hypot(x-a[0]-u*t,z-a[1]-v*t)
}

function fence(batch:Batch,a:Point,b:Point,gate:boolean){
  const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/1.85))
  const at=(t:number,h:number)=>{const p=lerp3(a,b,t);p[1]+=h;return p}
  for(let i=0;i<=n;i++){
    batch.post(at(i/n,-.04),.038,1.12,iron)
    batch.post(at(i/n,1.075),.046,.03,zinc,.012)
  }
  for(const h of [.14,.59,1.05])batch.beam(at(0,h),at(1,h),.045,.044,h===1.05?zinc:iron)
  if(gate){
    for(let i=1;i<12*n;i++)batch.beam(at(i/(12*n),.15),at(i/(12*n),1.04),.023,.023,iron)
    for(let i=0;i<2*n;i++)batch.beam(at(i/(2*n),.75),at((i+1)/(2*n),.75),.057,.13,i%2?white:red)
  }
}

function rescue(b:Batch,p:LinePose){
  b.post(xyz(p,0,0),.043,1.42,zinc)
  b.axis(p,0,.033,0,.22,.066,.22,iron)
  b.axis(p,0,.63,0,.075,.22,.105,red)
  b.axis(p,0,1.35,0,.12,.08,.51,red)
  const at=(i:number,r:number)=>xyz(p,.085,.96+Math.cos(i*Math.PI/16)*r,Math.sin(i*Math.PI/16)*r)
  for(let i=0;i<32;i++){
    b.beam(at(i,.303),at(i+1,.303),.108,.113,(i+1)%8<2?white:red)
    b.wire(at(i,.395),at(i+1,.395),.011,white)
    if(i%8===0)b.beam(at(i,.33),at(i,.4),.024,.023,white)
  }
}

function house(b:Batch,glass:Batch,p:LinePose,shed:boolean){
  const L=shed?1.54:1.42,r=shed?.68:.39
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,ink:number)=>b.axis(p,x,y,z,w,h,d,ink)
  for(const u of [-L,0,L])for(const v of [-r,r])box(v,1.1,u,.063,2.2,.063,iron)
  box(0,2.24,0,2*r+.43,.115,2*L+.34,blue)
  box(0,2.16,0,2*r+.32,.049,2*L+.25,white)
  for(const side of [-1,1]){
    glass.axis(p,0,1.2,L*side,2*r,1.91,.023,0xa9d2d7)
    box(0,.92,L*side,2*r,.052,.045,zinc)
  }
  if(shed){
    for(const side of [-1,1]){
      box(r*side,.49,0,.075,.98,L*2,blue)
      glass.axis(p,r*side,1.57,0,.033,1.15,L*2,0xa7c8ce)
      box(r*side,1,0,.14,.075,L*2,white)
    }
  }else{
    glass.axis(p,r,1.2,0,.022,1.91,L*2,0xa1c7ce)
    for(let j=0;j<4;j++)box(.22-j*.12,.49,0,.106,.064,2.51,pine)
    for(let j=0;j<3;j++)box(.26,.65+.13*j,0,.064,.11,2.51,wood)
    for(const u of [-1,1])box(.04,.23,u,.34,.46,.075,iron)
  }
}

function build(d:Deck,sea:number,root:T.Group,mats:Materials){
  const b=new Batch(),glass=new Batch(),light=new Batch()
  const at=([x,z]:Point2):Point=>[x,height(d,x,z),z]
  boards(d,root,mats.deck)
  for(const [start,end,rail] of d.edges){
    const a=at(start),c=at(end),length=Math.hypot(c[0]-a[0],c[2]-a[2])
    if(length<.015)continue
    const down=(p:Point,h:number):Point=>[p[0],p[1]-h,p[2]]
    b.quad(a,c,down(c,.44),down(a,.44),wood)
    b.beam(down(a,.204),down(c,.204),.064,.024,0x513f33)
    b.beam(down(a,.061),down(c,.061),.14,.122,pine)
    b.beam(down(a,.355),down(c,.355),.18,.135,iron)
    if(rail)fence(b,a,c,false)
    const n=Math.ceil(length/3.3)
    for(let i=0;i<n&&length>1.3;i++){
      const [x,y,z]=lerp3(a,c,(i+.5)/n)
      const p=linePose(x,y,z,Math.atan2(c[2]-a[2],c[0]-a[0]))
      if(y-sea<1.6){
        b.axis(p,.32,(sea-y-.62)/2,0,.55,y-sea-.16,length/n-.036,iron)
        b.axis(p,-.066,-.45,0,.18,.65,.245,black)
        b.axis(p,-.162,-.245,0,.019,.083,.176,zinc)
        if(!rail&&length>4){
          b.axis(p,.22,.025,0,.17,.05,.38,zinc)
          for(const j of [-.09,.09])b.post(xyz(p,.22,.045,j),.037,.11,iron)
          b.axis(p,.22,.16,0,.076,.067,.44,iron)
        }
      }else b.post(xyz(p,.19,sea-y-.35),.14,y-sea+.05,iron)
    }
  }
  for(const [a,c,k] of d.barriers)fence(b,at(a),at(c),k==='gate')
  for(const [kind,x,z,angle] of d.fixtures){
    const p=linePose(x,height(d,x,z),z,angle)
    if(kind==='ring')rescue(b,p)
    if(kind==='shelter')house(b,glass,p,false)
    if(kind==='lamp'){
      b.post(xyz(p),.117,.31,iron)
      b.post(xyz(p,0,.31),.064,3.21,iron,.043)
      b.post(xyz(p,0,3.52),.105,.12,blue,.165)
      light.post(xyz(p,0,3.64),.155,.32,white,.202,12)
      b.post(xyz(p,0,3.96),.249,.108,blue,.031,12)
    }
  }
  if(d.shed){
    const [a,,c]=d.shed,x=(a[0]+c[0])/2,z=(a[1]+c[1])/2
    house(b,glass,linePose(x,height(d,x,z),z,d.angle),true)
  }
  b.add(root,mats.frame,'Laituri',true)
  glass.add(root,mats.glass,'Katos')
  light.add(root,mats.light,'Valo')
}

export function createPiers(data:unknown){
  if(!record(data)||data.version!==1)throw Error('Expected pier format 1')
  if(!pierData(data))throw Error('Bad RC pier geometry')
  const {sea,decks}=data
  const root=group('Laiturit'),snow=number()
  const night=number()
  const lamps=decks.flatMap(d=>d.fixtures.filter(f=>f[0]==='lamp').map(([,x,z])=>new T.Vector2(x,z)))
  if(!lamps.length)lamps.push(new T.Vector2(-1e4,-1e4))
  const mats={deck:timber(snow,night,lamps),frame:initialLevel.deep?dress(paint(),{colorNode:seaworn(painted)}):paint(),
    glass:paint({transparent:true,opacity:.37,depthWrite:false}),
    light:paint({emissive:0xffc577,emissiveIntensity:0})}
  const sites=decks.map(d=>{
    const child=group(d.source)
    root.add(child)
    build(d,sea,child,mats)
    const bounds=new T.Box2().setFromPoints(d.ring.map(([x,z])=>new T.Vector2(x,z)))
    bounds.expandByScalar(.00001)
    return {d,bounds,walls:[...d.barriers,...d.edges.filter(e=>e[2])]}
  })
  function surface(x:number,z:number,yHint=NaN){
    for(const {d,bounds,walls} of sites){
      if(x<bounds.min.x||x>bounds.max.x||z<bounds.min.y||z>bounds.max.y)continue
      // Include exact shoreline and OSM path endpoints on the exterior.
      if(!contains(x,z,d.ring)&&!d.edges.some(edge=>distance(x,z,edge)<.00001))continue
      const y=height(d,x,z)
      if(Number.isFinite(yHint)&&Math.abs(y-yHint)>1.65)continue
      const blocked=walls.some(w=>distance(x,z,w)<.27)||
        !!(d.obstacle&&contains(x,z,d.obstacle))||!!(d.shed&&contains(x,z,d.shed))||d.fixtures.some(([kind,u,v,a])=>{
          const dx=x-u,dz=z-v
          if(kind!=='shelter')return dx*dx+dz*dz<.105
          return Math.abs(dx*Math.cos(a)+dz*Math.sin(a))<1.57&&Math.abs(dz*Math.cos(a)-dx*Math.sin(a))<.55
        })
      const source=d.areas.find(([,ring])=>contains(x,z,ring))?.[0]??d.source
      return {x,y,z,blocked,kind:'pier',id:21,source,tile:cellKey(x,z)}
    }
    return null
  }
  return {group:root,surface,update(ctx:{season?:string,night?:number}){
    snow.value=ctx.season==='winter'?1:0
    night.value=ctx.night??0
    mats.light.emissiveIntensity=night.value*2.1
  },dispose(){
    root.removeFromParent()
    root.userData.dispose()
    for(const mat of Object.values(mats))mat.dispose()
  }}
}
