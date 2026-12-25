import {deckMaterial,paving,type PavingWeather} from './finish.js'
import {MeshBasicMaterial,DoubleSide,ShapeUtils,Vector2} from 'three'
import {Batch,group,paint,lerp3,xyz,type Point} from '../../../render/mesh.js'
import {list,numbers,record} from '../../../core/rc.js'
import {inDoorway,onSouthStair} from '../../landmarks/tripla/stairs.js'

type OutlinePoint=[u:number,v:number]
type Pier=[u:number,v:number,base:number,top:number]
type Island={outline:OutlinePoint[],plane:[base:number,grade:number],ids:string[]}
type LowerLine={kind:string,points:Point[]}
type Pasila={way:string,rows:number[][],lines:LowerLine[],piers:Pier[],crossings:Record<string,OutlinePoint[]>,islands:Island[],wall:Point[]}

function rowsOf<T>(value:unknown,read:(row:unknown)=>row is T,min=0):value is T[]{
  if(!list(value)||value.length<min)return false
  for(const entry of value)if(!read(entry))return false
  return true
}
function pair(value:unknown):value is OutlinePoint{
  return numbers(value)&&value.length===2
}
function point3(value:unknown):value is Point{
  return numbers(value)&&value.length===3
}
function pier(value:unknown):value is Pier{
  return numbers(value)&&value.length===4
}
function platform(value:unknown):value is Island{
  return record(value)&&rowsOf(value.outline,pair,4)&&pair(value.plane)&&
    rowsOf(value.ids,(id):id is string=>typeof id==='string',1)
}
function lowerLine(value:unknown):value is LowerLine{
  return record(value)&&typeof value.kind==='string'&&rowsOf(value.points,point3,2)
}
function readPasila(value:unknown):value is Pasila{
  return record(value)&&typeof value.way==='string'&&
    rowsOf(value.rows,(row):row is number[]=>numbers(row)&&row.length>=28,2)&&
    rowsOf(value.lines,lowerLine)&&rowsOf(value.piers,pier)&&rowsOf(value.islands,platform)&&
    rowsOf(value.wall,point3)&&record(value.crossings)&&Object.values(value.crossings).every(path=>rowsOf(path,pair,2))
}

const angle=.233,c=Math.cos(angle),s=Math.sin(angle)
const concrete=0xa79f93,steel=0x354347,edge=0xd4cabc,asphalt=0x565960
const colors=[0xaaa9a4,0x56575a,asphalt,0x797976,0x888684,0x8c8986,
  0x888684,0x797976,asphalt,0x949390,0x56575a,0xaaa9a4]
const ids=[6,8,7,16,13,13,13,16,7,6,8,6]
const point=(r:readonly number[],k:number,h=0):Point=>[r[0],r[14+k]+h,k===0?r[27]:r[1+k]]
const lift=([x,y,z]:Point,h:number):Point=>[x,y+h,z]

// The same diagonal as the two triangles of each drawn quad.
function sample(rows:readonly number[][],u:number,v:number){
  const d=u-rows[0][0]
  if(d<0||d>rows.length-1)return null
  const i=Math.min(Math.floor(d),rows.length-2),t=d-i,a=rows[i],b=rows[i+1]
  const at=(k:number)=>a[k]+t*(b[k]-a[k])
  if(v<at(1)||v>at(13))return null
  let k=0
  while(k<11&&v>at(k+2))k++
  // The western apron continues across the station square at the same
  // grade. Keep the barrier only where the deck has a free northern edge.
  const northEdge=u> -175&&v<at(1)+.26
  if(k===0&&v<at(27))return {y:at(14),id:6,blocked:northEdge}
  const start=k===0?27:k+1
  const diagonal=a[start]*(1-t)+b[k+2]*t
  const row=v>diagonal?a:b
  const y=a[k+14]*(1-t)+b[k+15]*t+
    (v-diagonal)*(row[k+15]-row[k+14])/(row[k+2]-row[start])
  return {y,id:ids[k],blocked:v>at(13)-.32||northEdge}
}

function occupiedSample(rows:number[][],u:number,v:number){
  const hit=sample(rows,u,v)
  if(!hit)throw new Error('Pasila fixture falls outside the deck')
  return hit
}

function deck(m:Batch,lights:Batch,rows:number[][],finish:ReturnType<typeof paving>){
  const kinds=[1,3,2,1,4,4,4,1,2,1,3,1]
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    const left:Point=[a[0],a[14],a[1]],right:Point=[b[0],b[14],b[1]]
    finish.face(left,point(a,0),point(b,0),right,1,colors[0])
    m.quad(lift(left,-.95),lift(right,-.95),point(b,0,-.95),point(a,0,-.95),0x817e78)
    m.quad(left,right,lift(right,-.95),lift(left,-.95),concrete)
    for(let k=0;k<12;k++){
      const p=point(a,k),q=point(a,k+1),r=point(b,k+1),t=point(b,k)
      finish.face(p,q,r,t,kinds[k],colors[k])
      m.quad(lift(p,-.95),lift(t,-.95),lift(r,-.95),lift(q,-.95),0x817e78)
    }
    {
      const p=point(a,12),q=point(b,12)
      m.quad(p,q,lift(q,-.96),lift(p,-.96),concrete)
    }
    if(i%4===0){
      const p=point(a,12),q=point(b,12)
      m.beam(lift(p,-.51),lift(q,-.51),.18,.56,0x908b83)
    }
  }
  // Sectioned granite coping, galvanised pickets and a continuous handrail.
  for(let i=0;i<rows.length-1;i+=2){
    const p=point(rows[i],12),q=point(rows[Math.min(i+2,rows.length-1)],12)
    if(p[0]>=-18){
      // Black granite plinth, dark mullions, clear windscreen with a cap.
      // Keep it entirely inside the existing blocked strip.
      const at=(x:Point,h:number):Point=>[x[0],x[1]+h,x[2]-.14]
      m.beam(at(p,.48),at(q,.48),.24,.96,i%4?0x49494b:0x414244)
      m.beam(at(p,.98),at(q,.98),.26,.06,0x828180)
      m.beam(at(p,1),at(p,2.1),.065,.065,steel)
      m.beam(at(p,2.08),at(q,2.08),.068,.054,steel)
      m.quad(at(p,1.43),at(p,1.47),at(q,1.47),at(q,1.43),0xa9bbc0)
      continue
    }
    for(const [h,w,color] of [[.06,.22,edge],[.26,.055,steel],[1.13,.078,steel],[-.83,.14,steel]])
      m.beam(lift(p,h),lift(q,h),w,w,color)
    m.beam(p,lift(p,1.15),.085,.085,steel)
    for(let j=1;j<10;j++){
      const f=lerp3(p,q,j/10)
      const g=lerp3(p,q,j/10+.018)
      m.quad(lift(f,.26),lift(g,.26),lift(g,1.11),lift(f,1.11),steel)
    }
  }
  // Longitudinal ribs stop short of the contact space under the slab.
  for(let i=0;i<rows.length-1;i+=6){
    for(const k of [1,4,8,11]){
      const p=point(rows[i],k,-1.05),q=point(rows[Math.min(i+6,rows.length-1)],k,-1.05)
      m.beam(p,q,.52,.33,0x7b7d76)
      if(i%18===0)lights.beam(lift(p,-.2),lift(lerp3(p,q,.42),-.2),.2,.06,0xffe6bb)
    }
  }
}

function furniture(m:Batch,lights:Batch,rows:number[][]){
  const dark=0x30373a
  const ground=(u:number,v:number):Point=>[u,occupiedSample(rows,u,v).y,v]
  function lamp(u:number,v:number,height:number,paired:boolean){
    const base=ground(u,v)
    const at=(x:number,h:number,z:number):Point=>[u+x,base[1]+h,v+z]
    m.post(base,.195,.16,0x888782,.18)
    m.post(lift(base,.16),.106,height-.16,dark,.061)
    m.post(lift(base,.16),.117,.43,steel)
    for(const side of paired?[-1,1]:[-1]){
      const h=height-(side>0?.6:.08)
      const reach=paired?.35:.86
      m.beam(at(0,h,0),at(0,h+.1,side*reach),.052,.07,dark)
      const a=at(0,h+.1,side*reach),b=at(0,h+(paired?-.19:.14),side*(reach+(paired?.14:.94)))
      m.beam(a,b,paired?.24:.42,paired?.23:.12,dark)
      lights.beam(lift(a,paired?-.11:-.067),lift(b,paired?-.11:-.067),paired?.19:.34,.022,0xffedcc)
    }
  }
  // Surveyed parking separator and paired downlights in the station square.
  for(const u of [13.5,29,44])lamp(u,-34.6,6.6,true)
  for(const u of [10,39,62])lamp(u,19.65,8.4,false)
  for(let u=10;u<46;u++){
    const a=ground(u,-34.6),b=ground(u+1,-34.6)
    for(const side of [-1,1]){
      const edge=(p:Point):Point=>[p[0],p[1]+.045,p[2]+side*.44]
      m.beam(edge(a),edge(b),.14,.095,0x777571)
    }
  }
  // Blue parking plates facing the approach. Draw the P with enamel strips.
  for(const u of [13.5,44]){
    const p=ground(u,-34.6)
    const at=(x:number,h:number,z:number):Point=>[u+x,p[1]+h,p[2]+z]
    m.beam(at(-.32,2.58,.13),at(.32,2.58,.13),.055,.79,0xe3e4db)
    m.beam(at(-.29,2.58,.165),at(.29,2.58,.165),.028,.73,0x155393)
    for(const [x,y,a,b] of [[-.12,2.32,-.12,2.82],[.12,2.56,.12,2.82]]){
      const z=.185
      m.quad(at(x-.04,y,z),at(x+.04,y,z),at(a+.04,b,z),at(a-.04,b,z),0xf5f2e9)
    }
    for(const y of [2.78,2.56])
      m.quad(at(-.08,y-.04,.185),at(.08,y-.04,.185),at(.08,y+.04,.185),at(-.08,y+.04,.185),0xf5f2e9)
  }
}

function markings(m:Batch,{crossings,rows}:Pick<Pasila,'crossings'|'rows'>){
  for(const [key,path] of Object.entries(crossings)){
    const half=key==='w1024814762'?2.85:1.75
    // A stripe may span two surveyed segments. Do not lose a bar at a node.
    const first=path[0][1],last=path[path.length-1][1]
    const axis=(v:number)=>{
      const i=path.findIndex(([,z],i)=>i>0&&v>=z)
      const [x,z]=path[i],[a,b]=path[i-1]
      return a+(x-a)*(v-b)/(z-b)
    }
    for(let v=Math.ceil(last);v+.44<=first;v++){
      const hit=occupiedSample(rows,axis(v),v)
      if(hit.id!==7&&hit.id!==8)continue
      const at=(z:number,w:number):Point=>{
        const u=axis(z)+w
        return [u,occupiedSample(rows,u,z).y+.014,z]
      }
      for(let w=-half;w<half;w+=1){
        const end=Math.min(w+1,half)
        m.quad(at(v,w),at(v+.44,w),at(v+.44,end),at(v,end),0xe1dfd5)
      }
    }
  }
}

function platforms(m:Batch,islands:Island[]){
  for(const {outline,plane} of islands){
    const border=outline.slice(0,-1).map(([u,v])=>new Vector2(u,v))
    const faces=ShapeUtils.triangulateShape(border,[])
    const top=border.map(({x,y}):Point=>[x,plane[0]+y*plane[1],y])
    const offset=m.p.length/3
    for(const p of top)m.vertex(p,0xb4afa4)
    for(const [a,b,c] of faces)m.i.push(offset+a,offset+c,offset+b)
    for(let i=0;i<top.length;i++){
      const a=top[i],b=top[(i+1)%top.length]
      m.quad(a,b,lift(b,-.84),lift(a,-.84),0x75736e)
      m.beam(a,b,.19,.04,0xe2c069)
    }
  }
}

function inside(u:number,v:number,outline:OutlinePoint[]){
  let hit=false
  for(let i=1;i<outline.length;i++){
    const [x,z]=outline[i-1],[a,b]=outline[i]
    if((v<z)!==(v<b)&&u<x+(a-x)*(v-z)/(b-z))hit=!hit
  }
  return hit
}

function retainingWall(m:Batch,lights:Batch,wall:Point[]){
  for(let i=1;i<wall.length;i++){
    const a=wall[i-1],b=wall[i]
    const foot=(p:Point):Point=>[p[0],16.8,p[2]],back=(p:Point):Point=>[p[0]+1.55,p[1],p[2]]
    m.quad(foot(a),a,b,foot(b),i%3===0?0x837f79:0x958f85)
    m.quad(a,back(a),back(b),b,concrete)
    m.beam(a,b,.36,.19,edge)
    m.beam(a,foot(a),.07,.08,steel)
    m.beam(lift(a,-3.9),lift(b,-3.9),.17,.44,0x446764)
    if(i%3===0)lights.beam(lift(a,-.88),lift(lerp3(a,b,.65),-.88),.19,.1,0xffe6bf)
  }
}

function lower(m:Batch,{kind,points}:LowerLine){
  const rail=kind==='rail',path=kind==='path',below=kind==='tunnel'
  const width=rail?1.83:path?1.53:3.72
  const poses=points.map(([x,y,z],i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
    const l=Math.hypot(b[0]-a[0],b[2]-a[2])
    return {x,y,z,tx:(b[0]-a[0])/l,tz:(b[2]-a[2])/l}
  })
  let offset=0
  for(let i=1;i<poses.length;i++){
    const a=poses[i-1],b=poses[i],length=Math.hypot(b.x-a.x,b.z-a.z)
    m.stripe(a,b,-width,width,path ? .073 : .042,rail?0x685f56:path?0x996357:0x56595d)
    if(rail){
      for(const side of [-1,1]){
        const left=xyz(a,.762*side,.17),right=xyz(b,.762*side,.17)
        m.beam(left,right,.085,.12,0x575250)
        m.stripe(a,b,.762*side-.04,.762*side+.04,.232,0xa8a7a3)
      }
      for(;offset<length;offset+=.67){
        const p=offset/length,q=Math.min(1,(offset+.24)/length)
        const tie=(f:number,k:number)=>lerp3(xyz(a,k,.09),xyz(b,k,.09),f)
        m.quad(tie(p,-1.27),tie(p,1.27),tie(q,1.27),tie(q,-1.27),0x928a7f)
      }
      offset-=length
      m.wire(xyz(a,0,5.75),xyz(b,0,5.75),.021,0x474848)
    }else{
      for(const side of [-1,1]){
        const k=side*(width-.23)
        m.stripe(a,b,k-.05,k+.05,.084,0xd1cbbc)
        if(below)m.beam(xyz(a,side*width,2.7),xyz(b,side*width,2.7),.24,5.4,concrete)
      }
      if(below)m.stripe(a,b,-width,width,5.4,0x77756f)
    }
  }
}

export function createPasilansilta(paths:unknown,weather?:PavingWeather|null,open=false){
  if(!record(paths)||!paths.pasila)return null
  const packed=paths.pasila
  if(!readPasila(packed))throw new Error('Bad RC Pasila deck')
  const data=packed
  const {rows,lines,piers}=data,root=group('Pasilansilta')
  root.rotation.y=angle
  root.position.set(-700,0,-3133)
  const slab=new Batch(),yard=new Batch(),lights=new Batch()
  const finish=paving(slab)
  deck(slab,lights,rows,finish)
  furniture(slab,lights,rows)
  markings(slab,data)
  for(const [u,v,base,top] of piers){
    const p:Point=[u,base,v],cap:Point=[u,top,v]
    yard.post(p,.76,top-base-.88,concrete,.76,10)
    yard.post(lift(cap,-1),.76,.86,0x938e86,1.23,10)
    yard.beam([u,top-.24,v-1.42],[u,top-.24,v+1.42],2,.46,concrete)
    yard.post(lift(p,.62),.78,.2,0x495d5e,.78,10)
  }
  for(const line of lines)lower(yard,line)
  platforms(yard,data.islands)
  retainingWall(yard,lights,data.wall)
  const solid=paint(),glow=new MeshBasicMaterial({side:DoubleSide,vertexColors:true})
  const pavingMaterial=deckMaterial(weather)
  const mesh=slab.add(root,pavingMaterial,'Pasilansilta · kansi',true)
  if(!mesh)throw new Error('Missing Pasila deck geometry')
  finish.bind(mesh)
  yard.add(root,solid,'Pasilansilta · ratapiha')
  lights.add(root,glow,'Pasilansilta · valot')
  function surface(x:number,z:number,y=NaN){
    const dx=x+700,dz=z+3133
    if(dx< -240||dx>90||dz< -120||dz>90)return null
    const u=dx*c-dz*s,v=dx*s+dz*c
    const hit=sample(rows,u,v)
    if(hit&&hit.blocked&&v< -61.7&&open&&inDoorway(u))hit.blocked=false
    if(hit&&(!Number.isFinite(y)||Math.abs(hit.y-y)<1.65))
      return {x,z,...hit,kind:'bridge',source:data.way,object:data}
    if(y<29||!Number.isFinite(y)){
      const blocked=piers.some(([a,b,base,top])=>y>=base-1&&y<top&&(u-a)**2+(v-b)**2<1.09)
      if(blocked)return {x,z,y,blocked,id:19,kind:'bridge',source:data.way}
      // The stairs of the station come down through its hall onto the platforms.
      if(u> -18&&u<66&&!(open&&onSouthStair(u,v)))for(const {outline,plane,ids} of data.islands){
        const h=plane[0]+v*plane[1]
        if((!Number.isFinite(y)||Math.abs(h-y)<1.65)&&inside(u,v,outline))
          return {x,z,y:h,blocked:false,id:16,kind:'platform',source:ids[0]}
      }
    }
    return null
  }
  function update(night=0){glow.color.setScalar(.52+night*.78)}
  function dispose(){root.userData.dispose();solid.dispose();pavingMaterial.dispose();glow.dispose()}
  update()
  return {group:root,surface,dispose,update}
}
