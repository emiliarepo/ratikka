import * as T from 'three'
import {Fn,If,attribute,float,floor,fract,fwidth,materialEmissive,max,min,mix,mod,smoothstep,uv as place,vec2,vec3} from 'three/tsl'
import {dress,ink,painted} from '../../../render/dress.js'
import {spend} from '../../../render/panels.js'
import {steady} from '../../../render/gpu/nodes.js'
import {campusSigns} from './signs.js'
import type {StationParts} from '../station-parts.js'

import {cityGlass} from '../../buildings/glass.js'
import {initialLevel} from '../../../render/levels.js'
import {paint} from '../../../render/mesh.js'
import {D,oldHouse,rise,top,point} from '../../buildings/vuorikatu.js'
export {replacedIds} from '../../buildings/vuorikatu.js'
type Point = ReturnType<typeof point>
type Ring = readonly (readonly [number,number])[]

// Brick courses, with mortar that fades below pixel size.
const courses=Fn(()=>{
  const one=float(1),colour=painted.toVar(),st=place().div(vec2(.1485,.0462)).toVar(),width=max(fwidth(st),vec2(.0001)).toVar()
  If(attribute<'float'>('masonry','float').greaterThan(.5),()=>{
    st.x.addAssign(mod(floor(st.y),2).mul(.5))
    const edge=min(fract(st),one.sub(fract(st))),joint=one.sub(smoothstep(vec2(.005),vec2(.029,.073).add(width.mul(.4)),edge)).toVar()
    const mortar=max(joint.x,joint.y).mul(one.sub(smoothstep(.2,1.3,width.y)))
    colour.assign(mix(colour,vec3(.39,.30,.23).mul(ink),mortar.mul(.38)))
  })
  return colour
})()

const panes=[0x304350,0x243b48,0x506671,0x71909c,0x435762]
/** What else is glass: the slopes under the ridge, the dormers, the arcade and the great arches. */
const glazing=new Set([...panes,0x96b6c4,0x7d9196,0x42616a,0x4a6067,0x26373e,0x31464b,0x293d41])
/** A lamp burns behind about two windows in five at night. */
const lamps=materialEmissive.mul(attribute<'float'>('lamp','float'))

export function createYliopisto(parts:StationParts=new Set()){
  const openMetroA=parts.has('university-a')
  const group=new T.Group(),pos: number[]=[],rgb: number[]=[],uv: number[]=[],lit: T.MeshBasicMaterial[]=[],textures: T.Texture[]=[],brickwork: number[]=[]
  group.name='Vuorikatu 12 · Helsingin yliopisto'
  let seed=369
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const color=new T.Color()
  // Phones paint their glass on the wall.
  const glass=initialLevel.compact?undefined:{pos:[] as number[],rgb:[] as number[],lamp:[] as number[]}
  function pane(corners: readonly Point[],window: boolean){
    if(!glass)return
    const [x,y,z]=corners[0],own=Math.abs(Math.sin(Math.round(x*9)*12.99+Math.round(y*3)*78.23+Math.round(z*9)*37.72)*43758.55)%1
    for(const v of corners){
      glass.pos.push(...v);glass.rgb.push(color.r,color.g,color.b)
      glass.lamp.push(!window?.1:own<.4?.45+own:.02)
    }
  }
  function quad(a: Point,b: Point,c: Point,d: Point,tint: number){
    color.set(tint)
    if(glass&&glazing.has(tint)){pane([a,b,c,a,c,d],panes.includes(tint));return}
    const flat=Math.abs(b[0]-a[0])>Math.abs(b[2]-a[2])
    for(const v of [a,b,c,a,c,d]){
      pos.push(...v);rgb.push(color.r,color.g,color.b)
      brickwork.push(tint===0x926958||tint===0x8c5a48||tint===0x57392f?1:0)
      uv.push(v[flat?0:2]*.55,(v[1]+(a[1]===c[1]?v[flat?2:0]:0))*.55)
    }
  }
  function slab(u: number,v: number,w: number,l: number,base: number,h: number,c: number){
    const corners=(y: number): [Point,Point,Point,Point]=>[point(u,y,v),point(u+w,y,v),point(u+w,y,v+l),point(u,y,v+l)]
    const a=corners(base),b=corners(h)
    quad(...b,c)
    for(let i=0;i<4;i++){const j=(i+1)%4;quad(a[i],a[j],b[j],b[i],c)}
  }
  function bar(a: Point,b: Point,r: number,c: number){
    const A=new T.Vector3(...a),B=new T.Vector3(...b),dir=B.clone().sub(A).normalize()
    const right=new T.Vector3(1,0,0)
    if(Math.abs(dir.x)>.9)right.set(0,0,1)
    right.cross(dir).normalize().multiplyScalar(r)
    const up=right.clone().cross(dir)
    const ring=(p: T.Vector3)=>[right,up,right.clone().negate(),up.clone().negate()].map(q=>p.clone().add(q).toArray())
    const s=ring(A),e=ring(B)
    for(let i=0;i<4;i++){const j=(i+1)%4;quad(s[i],s[j],e[j],e[i],c)}
    quad(e[0],e[1],e[2],e[3],c)
  }
  const metal=0x9ca5a5,iron=0x39464a,stone=0xaf887b,shadow=0x654e49
  const pick=(a: readonly number[])=>a[Math.floor(rand()*a.length)]
  // Granite forecourt and raised promenade
  for(let i=0;i<16;i++)for(let j=0;j<10;j++){
    const u=-5.3+i*.755,v=-5.8+j*.58
    if(u< -3.9&&v< -4)continue
    slab(u,v,.747,.573,6.21,D,pick([0xc3b7aa,0xb7aba0,0xbfb1a5,0xb6aaa0]))
  }
  slab(-7,8.68,13.87,3.32,9.3,top,0xb6aba2)
  for(const [a,b] of [[-5.22,-2.85],[2.85,6.86]]){
    for(let n=0;n<24;n++){
      const v=n*.32+(n>=12?1:0),y=D+(n+1)*rise
      slab(a,v,b-a,n===11?1.32:.32,6.14,y,pick([0xaa978b,0xb6a299,0xb5a497]))
      slab(a,v-.012,b-a,.055,y-.035,y+.002,0xd7c9b9)
    }
    for(const u of [a+.12,b-.12]){
      for(const [start,end,y,h] of [[0,3.84,D,D+1.96],[3.84,4.84,D+1.96,D+1.96],[4.84,8.68,D+1.96,top]]){
        for(const height of [.62,.94])
          bar(point(u,y+height,start),point(u,h+height,end),.043,metal)
        for(let i=0;i<(end-start>2?4:1);i++){
          const f=i/4,z=start+(end-start)*f,H=y+(h-y)*f
          bar(point(u,H,z),point(u,H+.94,z),.039,iron)
        }
      }
      bar(point(u,top,8.68),point(u,top+.94,8.68),.04,iron)
    }
  }
  // Rose granite cheeks framing the recessed glazed entrance.
  slab(-2.85,0,5.7,6.4,6.12,D,0xafa79f)
  for(const a of [-2.85,2.52]){
    for(let i=0;i<16;i++){
      const v=i*.54,y=D+1.02+Math.min(3.57,v*.46)
      slab(a,v,.33,.54,6.1,y,stone)
      bar(point(a+.165,y+.08,v),point(a+.165,y+.33,v+.54),.24,0xd5aea0)
    }
  }
  if(openMetroA){
    // Leave the granite shoulder, upper bridge and original side stairs.
    // Only the actual central bay under the promenade is hollow.
    slab(-2.85,5.45,2.045,3.24,6.05,top+1.01,stone)
    slab(.805,5.45,2.045,3.24,6.05,top+1.01,stone)
    slab(-.805,5.45,1.61,3.24,D+2.64,top+1.01,stone)
    slab(-2.49,5.32,1.69,.14,D,D+2.60,iron)
    slab(.80,5.32,1.69,.14,D,D+2.60,iron)
    slab(-2.49,5.32,4.98,.14,D+2.60,top+.84,iron)
  }else{
    slab(-2.85,5.45,5.7,3.24,6.05,top+1.01,stone)
    slab(-2.49,5.32,4.98,.14,D,top+.84,iron)
  }
  slab(-2.93,5.36,5.86,3.5,top+.99,top+1.1,0xd0b4a1)
  for(let i=0;i<6;i++){
    if(openMetroA&&(i===2||i===3))continue
    const x=-2.43+i*.81
    slab(x,5.23,.765,.1,D+.07,D+2.54,i===2||i===3?0x162226:0x42616a)
    slab(x,5.205,.045,.1,D,D+2.59,metal)
    slab(x,5.2,.81,.04,D+1.04,D+1.09,metal)
    if(i===1||i===4)slab(x+.08,5.18,.61,.015,D+1.2,D+1.91,0xf3daaa)
  }
  for(let j=0;j<16;j++)slab(-2.44,5.26,4.88,.08,D+3.19+j*.095,D+3.236+j*.095,metal)
  slab(-2.62,4.65,5.24,.8,D+2.55,D+3.16,shadow)
  campusSigns(group,lit,textures)
  bar(point(-1.6,D,-2.55),point(-1.6,D+5.8,-2.55),.095,metal)
  slab(-2.16,-3.11,1.12,1.12,D+4.41,D+5.82,0xdf3511)
  slab(-8.66,.35,3.43,4,5.8,9.42,0x536750)
  slab(-8.8,.12,3.55,4.35,9.42,9.62,0x33433c)
  slab(-8.44,.28,2.03,.1,D+.68,8.8,0x283737)
  slab(-8.53,-.42,2.32,.93,8.75,8.91,0x35443f)
  // Recessed display case, door hardware, tactile warning strips and joints.
  slab(-2.51,2.1,.16,2.09,D+.8,D+2.03,iron)
  slab(-2.36,2.19,.03,1.9,D+.91,D+1.94,0xd7e3dd)
  for(let i=0;i<5;i++){
    slab(-2.335,2.36+i*.32,.03,.22,D+1.07,D+1.75,i%2?0xa9bbc0:0xc2b39f)
    slab(-2.31,2.36+i*.32,.02,.22,D+1.76,D+1.84,0x356687)
  }
  for(const u of [-2.5,2.5]){
    for(let i=0;i<6;i++)slab(u-.018,i*.84,.036,.018,D,D+.99+i*.38,shadow)
    for(let i=0;i<3;i++)slab(u-.018,0,.036,5.21,D+.52+i*.45,D+.53+i*.45,shadow)
    slab(u-.06,4.62,.12,.65,D,D+2.56,0x998276)
  }
  for(const u of [-.81,.81]){
    if(!openMetroA)bar(point(u,D+.69,5.13),point(u,D+1.46,5.13),.039,metal)
    slab(u-.33,5.04,.66,.085,D+2.52,D+2.56,0xffe6a1)
  }
  for(let i=0;i<5;i++)slab(-2.5+i,0,.994,5.12,D,D+.009,0xb7ada2)
  for(let i=0;i<9;i++)slab(-2.5,i*.58,5,.013,D+.009,D+.012,0x776a60)
  slab(-2.32,4.03,4.64,1.13,D,D+.02,iron)
  for(const [a,b] of [[-5.22,-2.85],[2.85,6.86]]){
    for(let i=0;i<4;i++)slab(a+.12,-.53+i*.09,b-a-.24,.042,D,D+.016,0xe3ce95)
    for(const v of [.04,3.8,4.86,8.67]){
      const h=D+(v>4?1.96:0)+(v>8||v===3.8?1.96:0)
      for(const x of [a+.12,b-.12])bar(point(x,h,v),point(x,h+.94,v),.048,metal)
    }
  }
  for(let i=0;i<6;i++){
    slab(-8.39+i*.32,.22,.28,.05,D+.8,8.65,pick([0x4c5c55,0x766857,0xad8151]))
    for(const h of [7.6,8.1,8.59])slab(-8.44,.19,2,.07,h,h+.045,iron)
  }
  slab(-6.19,.29,.76,.08,D,8.62,iron)
  for(let i=0;i<10;i++)slab(-6.13,.26,.65,.05,D+.7+i*.16,D+.74+i*.16,metal)
  slab(-8.46,-.08,2.09,.5,D+.64,D+.74,0x97826a)
  // Kaisa House. Follow the measured curved street edge by arc length.
  const kaisa: Ring=[[164.52,-186.48],[166.16,-156.35],[130.31,-154.36],[131.91,-124.59],
    [96.11,-122.57],[94.33,-156.6],[94.13,-163.35],[94.3,-169.52],[95.13,-178.59],
    [95.69,-182.36],[148.68,-185.12],[148.65,-185.62]]
  const west: Ring=oldHouse.ring
  function cap(ring: Ring,y: number,c: number){
    for(const tri of T.ShapeUtils.triangulateShape(ring.map(([x,z])=>new T.Vector2(x,z)),[])){
      const [a,b,d]=tri.map((i): Point=>[ring[i][0],y,ring[i][1]])
      quad(a,b,d,a,c)
    }
  }
  function wall(A: Ring[number],B: Ring[number]){
    const dx=B[0]-A[0],dz=B[1]-A[1],w=Math.hypot(dx,dz)
    const at=(s: number,h: number,o=0): Point=>[A[0]+(dx*s+dz*o)/w,h,A[1]+(dz*s-dx*o)/w]
    const rect=(l: number,r: number,b: number,t: number,o: number,c: number)=>quad(at(l,b,o),at(r,b,o),at(r,t,o),at(l,t,o),c)
    return {w,at,rect}
  }
  const brick=0x926958
  for(const ring of [west,kaisa]){
    const old=ring===west,y=old?28.15:31.69
    cap(ring,y,0x514b47)
    ring.forEach((a,i)=>{
      if(!old&&i>=4&&i<9)return
      const {w,at,rect}=wall(a,ring[(i+1)%ring.length])
      const overStair=openMetroA&&old
      if(overStair&&i===4){
        // The F flight rises under the west wall to the shared A/F landing.
        quad(at(0,D),at(5.15,9.54),at(5.15,y),at(0,y),0x8c5a48)
        rect(5.15,8.35,9.54,y,0,0x8c5a48)
        rect(8.35,w,3,y,0,0x8c5a48)
      }else rect(0,w,overStair&&(i===2||i===3)?D:3,y,0,old?0x8c5a48:brick)
      if(old){
        // A shared ridge at each corner prevents open mitres.
        const ridge: Ring=[[76.44,-149.29],[76.44,-149.29],[76.44,-149.29],[76.57,-146.63],
          [76.57,-146.63],[77.74,-121.26],[73.86,-124.71],[68.7,-141.4],
          [68.7,-141.4],[50,-127],[47,-125],[40,-125],[40,-125],[57,-136],[68.7,-141.4]]
        const high=(j: number): Point=>[ridge[j][0],j<8||j===14?33.17:28.69,ridge[j][1]]
        quad(at(0,y),at(w,y),high((i+1)%ring.length),high(i),0x38434a)
        if(w>6&&i<8)for(let s=1.6;s<w-1;s+=3.4){
          rect(s-.62,s+.62,28.28,30.22,-.28,0x29363a)
          rect(s-.51,s+.51,28.38,30.04,-.25,0x7d9196)
          rect(s-.04,s+.04,28.38,30.04,-.21,0xcac0a6)
          quad(at(s-.66,30.22,-.27),at(s+.66,30.22,-.27),at(s+.66,30.22,-1.62),at(s-.66,30.22,-1.62),iron)
          for(const d of [-.62,.62])quad(at(s+d,28.28,-.28),at(s+d,30.22,-.28),at(s+d,30.22,-1.62),at(s+d,28.28,-.28),iron)
        }
        for(const h of [10.5,23.98,27.85]){
          bar(at(0,h,.08),at(w,h,.08),.18,0x493d35)
          bar(at(0,h+.16,.12),at(w,h+.16,.12),.09,0xb7a391)
        }
      }
      const n=old&&w>2.42?Math.max(1,Math.floor(w/3.05)):Math.floor(w/2.56)
      for(let j=0;j<n;j++){
        const s=(j+.5)*w/n
        for(let h=old?11.2:10;h<y-2;h+=old?3.39:3.56){
          rect(s-.85,s+.85,h,h+2.18,.03,old?0xc2a683:0x52392e)
          rect(s-.76,s+.76,h+.1,h+2.06,.051,pick(panes))
          rect(s-.77,s+.77,h+1.53,h+1.6,.08,0xb29a7a)
          for(const d of [-.26,.26])rect(s+d,s+d+.055,h,h+2.1,.09,0xb29a7a)
          bar(at(s-.88,h,.09),at(s+.88,h,.09),.103,0x958573)
        }
        // Elsewhere the city puts its shops here.
        if(old&&i>=12&&initialLevel.compact){
          rect(s-1.42,s+1.42,5,10,.06,0x453731)
          rect(s-1.3,s+1.3,5.45,9.25,.1,pick(panes))
          rect(s-.05,s+.05,5.45,9.25,.13,0x988875)
          rect(s-1.37,s+1.37,9.35,9.93,.11,0x284443)
        }
      }
    })
  }
  cap([[76.44,-149.29],[76.57,-146.63],[77.74,-121.26],[73.86,-124.71],[68.7,-141.4]],33.17,0x45535b)
  const faces=kaisa.slice(4,9).map((a,i)=>wall(a,kaisa[i+5]))
  function facade(s: number,y: number,o=0){
    for(const f of faces){if(s<=f.w)return f.at(s,y,o);s-=f.w}
    const last=faces[faces.length-1]
    return last.at(last.w,y,o)
  }
  const length=faces.reduce((n,f)=>n+f.w,0)
  const arch=(x: number,r: number,h: number)=>h*Math.max(0,1-(x/r)**2)
  // Beside its arches the brick goes down into the pavement, which is lower on Kaisaniemenkatu.
  const sill=(s: number)=>s<35?7.4+arch(s-25,7.4,11.4):4+arch(s-47.6,9.8,13.3)
  const crown=(s: number)=>31.69-arch(s-35,15.4,17.2)
  function patch(a: number,b: number,y: number,h: number,o: number,c: number){
    quad(facade(a,y,o),facade(b,y,o),facade(b,h,o),facade(a,h,o),c)
  }
  // Paved undercroft, glazed arcade and a recessed band of warm shop lights.
  slab(6.7,-19.5,6.1,19.65,5.7,D,0xafa396)
  // Glazed return at the arcade edge behind the east handrail.
  slab(6.91,.02,4.84,8.85,5.9,10.38,brick)
  for(let j=0;j<5;j++){
    const u=6.92+j*.96
    slab(u,-.04,.91,.07,D,10.25,pick(panes))
    slab(u,-.1,.048,.12,D,10.35,iron)
    slab(u,-.11,.96,.1,9.12,9.21,iron)
  }
  for(let j=0;j<7;j++){
    const v=j*1.25
    slab(6.88,v,.04,1.19,D,10.33,0x4a6067)
    slab(6.85,v,.07,.07,D,10.34,iron)
  }
  for(let i=0;i<180;i++){
    const a=length*i/180,b=length*(i+1)/180,A=sill(a),B=sill(b),C=crown(a),E=crown(b)
    quad(facade(a,A),facade(b,B),facade(b,E),facade(a,C),brick)
    quad(facade(a,C),facade(b,E),facade(b,31.69),facade(a,31.69),0x96b6c4)
    if(i%5===0)bar(facade(a,C,.045),facade(a,31.69,.045),.048,iron)
    for(let h=16;h<31;h+=3.1)if(h>C)patch(a,b,h,h+.055,.057,iron)
    quad(facade(a,A),facade(b,B),facade(b,B,-4),facade(a,A,-4),0x57392f)
    patch(a,b,3,Math.max(A,B)+.13,-4,pick([0x26373e,0x31464b,0x293d41]))
    if(i%4===0)bar(facade(a,4,-3.94),facade(a,A,-3.94),.055,iron)
    if(A>10){
      patch(a,b,6.57,8.68,-3.955,pick([0xa78a5b,0x706454,0x948263,0x736658]))
      for(const h of [6.8,7.44,8.13])patch(a,b,h,h+.085,-3.89,0x443f38)
      patch(a,b,9.12,9.86,-3.91,0x252327)
      patch(a,b,8.7,8.81,-3.9,0xffd48d)
    }
  }
  for(let s=.87;s<length-.52;s+=1.46)for(let y=10.12;y<31;y+=1.31){
    if(y<Math.max(sill(s-.5),sill(s+.5))+.24||y+1.1>Math.min(crown(s-.5),crown(s+.5)))continue
    patch(s-.49,s+.49,y,y+.96,.038,0x392824)
    patch(s-.407,s+.408,y+.056,y+.81,.057,pick(panes))
    patch(s-.48,s+.48,y,y+.065,.07,0xad8570)
  }
  for(const [x,z,w,l,y] of [[98,-172,32,44,35.88],[131,-184,31,26,35.68],[109,-163,14,30,39.13]]){
    const roof: Ring=[[x,z],[x+w,z],[x+w,z+l],[x,z+l]]
    cap(roof,y,0x535b5c)
    roof.forEach((a,i)=>{const f=wall(a,roof[(i+1)%4]);f.rect(0,f.w,31,y,0,0x686967)})
  }
  const geo=new T.BufferGeometry()
  const attrs: [string,number[],number][]=[['position',pos,3],['color',rgb,3],['uv',uv,2],['masonry',brickwork,1]]
  for(const [key,data,size] of attrs)
    geo.setAttribute(key,new T.Float32BufferAttribute(data,size))
  spend(pos,rgb,uv,brickwork)
  geo.computeVertexNormals()
  const noise=new Uint8Array(128*128*4)
  for(let i=0;i<noise.length;i+=4){
    const value=203+rand()*52
    noise[i]=noise[i+1]=noise[i+2]=value
    noise[i+3]=255
  }
  const map=new T.DataTexture(noise,128,128)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true;map.minFilter=T.LinearMipMapLinearFilter;map.needsUpdate=true
  textures.push(map)
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map,roughness:.84})
  steady(dress(mat,{colorNode:courses}))
  const mesh=new T.Mesh(geo,mat)
  mesh.castShadow=mesh.receiveShadow=true
  const windows=glass&&cityGlass(paint(),lamps)
  if(windows){
    const sheet=new T.BufferGeometry()
    for(const [key,data,size] of [['position',glass.pos,3],['color',glass.rgb,3],['lamp',glass.lamp,1]] as const)
      sheet.setAttribute(key,new T.Float32BufferAttribute(data,size))
    spend(glass.pos,glass.rgb,glass.lamp)
    sheet.computeVertexNormals()
    group.add(new T.Mesh(sheet,windows))
  }
  group.add(mesh)
  return {group,
    update({night}: {night: number}){
      for(const m of lit)m.color.setScalar(.95+.62*night)
      windows?.emissive.setHex(0xffc58a).multiplyScalar(night)
    },
    dispose(){
      for(const m of group.children){
        if(!(m instanceof T.Mesh))continue
        const geometry:unknown=m.geometry,material:unknown=m.material
        if(geometry instanceof T.BufferGeometry)geometry.dispose()
        if(material instanceof T.Material)material.dispose()
      }
      for(const t of textures)t.dispose();group.clear()}}
}
