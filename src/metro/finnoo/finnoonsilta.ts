import {meritiePortals} from './meritie.js'
import {CylinderGeometry,Group,Mesh,MeshBasicMaterial} from 'three'
import {orientedLift} from '../access/lift-car.js'
import type {StreetPortal} from '../access/street-portal.js'
import type {Point} from '../stations/frame.js'
import {insideFloor,type HallFloor} from '../west/contact.js'
import {finnooRooms,hallClock} from './meritie-view.js'
import type {createFinnooWest,finnooWestPlan} from './west.js'

type Pair=[number,number]
type West=ReturnType<typeof finnooWestPlan>

// OSM 10110998628 and 10132487407–10. The four cars fan out around
// the lobby. Same-side doors at V are inferred from the mapped walk.
export function createFinnoonsilta(group:Group,west:West){
  const {local,dx,dz,high:V,wall,end,roof}=west
  const C=2.04,depth=1.1
  const door=local(-13138.7944,1799.2806)
  const lobby=local(-13140.247,1792.3886)
  const anchors:Pair[]=[[-13141.8029,1782.4546],[-13145.9055,1783.261],
    [-13149.7849,1785.1046],[-13153.23,1789.2453]]
  const cars=anchors.map(([x,z])=>{
    const [u,v]=local(x,z)
    const angle=Math.atan2(lobby[1]-v,lobby[0]-u),a=Math.cos(angle),b=Math.sin(angle)
    const offset=(d:number,w=0):Pair=>[u+a*d-b*w,v+b*d+a*w]
    return {x,z,offset,normal:[dx*a-dz*b,dz*a+dx*b] as Pair}
  })
  const lifts=cars.map(({x,z,normal},i)=>{
    const lift=orientedLift({cx:0,cz:0,width:1,depth,door:.69,levels:[C,V],upperSide:1,
      sameSide:true,glazed:true,atBottom:true,travel:35,name:'Finnoonsilta C '+(i+1),
      cab:'Finnoonsilta '+(i+1),hint:'C · Finnoonsilta / Finnobron · V',
      destinations:['C · Finnoonsilta / Finnobron','V · M · Vaihda hissiä / Byt hiss']},[x,z],normal)
    group.add(lift.group)
    return lift
  })
  const front=cars.flatMap(({offset})=>[offset(depth,-1),offset(depth,1)])
  const passage:HallFloor={y:V,plan:[[20,wall],[20,12],[59,96],[55,99],[55,106],
    ...front,[76,104],[69,95],[65,95],[end,11],[end,wall]],open:[5,7,9,11,17]}
  const street:HallFloor={y:C,plan:[[door[0]+2.4,door[1]],[door[0]-2.4,door[1]],
    [57,door[1]],[55,99],[55,106],...front,[76,104],[73,97],[69,door[1]]],open:[0,5,7,9,11]}
  const release:(()=>void)[]=[]
  const room=finnooRooms(group,release)(west)
  const {mesh,box,board}=room
  const steel=0xa9adaf,dark=0x34363b
  const seam:Pair[]=[[22.745,11.5],[62.045,95.5]]
  room.shell(passage,V+roof,[6,8,10],[0,1],
    [...passage.plan.slice(0,2),...seam,...passage.plan.slice(2)])
  // Carry the rough lining around the bend. Recess every facet behind
  // the walking boundary and pin the perimeter to the original shell.
  for(const i of [0,1]){
    const [x,z]=passage.plan[i],[u,v]=passage.plan[i+1]
    const len=Math.hypot(u-x,v-z),nx=(v-z)/len,nz=(x-u)/len
    const columns=Math.ceil(len/.36),rows=12,lamps=Math.round(len/3)
    const point=(j:number,k:number)=>{
      const t=j/columns,h=k/rows,d=t*len
      const grain=Math.sin(d*11.7+k*7.3)*Math.cos(d*4.6-k*9.1)
      const wave=Math.sin(3.2*d+h*5)+.6*Math.cos(d*1.7-h*7)+.4*Math.sin(d*5+h*14)
      const r=j>0&&j<columns&&k>0&&k<rows ? .12+.038*wave+.026*grain : 0
      const spot=Math.cos(2*Math.PI*lamps*t+Math.PI)
      const light=.49+.24*grain+.11*wave+(.27+.67*h)*Math.pow((spot+1)/2,3)
      const p:Point=[x+(u-x)*t-nx*r,V+roof*h,z+(v-z)*t-nz*r]
      return {p,light}
    }
    for(let j=0;j<columns;j++)for(let k=0;k<rows;k++){
      const a=point(j,k),b=point(j+1,k),c=point(j+1,k+1),d=point(j,k+1)
      mesh.quad(a.p,b.p,c.p,d.p,0x514d49,[a.light,b.light,c.light,d.light])
    }
    for(let j=0;j<lamps;j++){
      const t=(j+.5)/lamps
      box(x+(u-x)*t+nx*.39,V+roof-.09,z+(v-z)*t+nz*.39,.11,.04,.11,0xfff4da)
    }
  }
  room.shell(street,C+roof,[1,2,6,8,10,14,15])
  for(const y of [C,V]){
    for(const {offset} of cars){
      const p=(w:number,h:number):Point=>{
        const [u,v]=offset(depth,w)
        return [u,y+h,v]
      }
      mesh.quad(p(-1,2.46),p(1,2.46),p(1,roof),p(-1,roof),dark)
      for(const w of [-.96,-.48,0,.48,.96]){
        const [u,v]=offset(depth+.035,w)
        box(u,y+2.75,v,.045,roof-2.75,.045,steel)
      }
    }
    for(let v=98;v<=104;v+=2){
      box(65,y+roof-.07,v,15,.05,.08,0xfffcf4)
      box(65,y+roof-.02,v+1,15,.02,.025,steel)
    }
    for(const {offset} of cars){
      const [x,z]=offset(depth)
      strip(y,lobby[0],lobby[1],x,z)
    }
  }
  function strip(y:number,x:number,z:number,u:number,v:number){
    const len=Math.hypot(u-x,v-z)
    const p=(a:number,b:number,w:number):Point=>[a+w*(v-z)/len,y+.005,b-w*(u-x)/len]
    mesh.quad(p(x,z,-.28),p(x,z,.28),p(u,v,.28),p(u,v,-.28),dark)
  }
  strip(V,22.7,wall,22.7,11.5)
  // Dark paving reaches the rock face. The narrow light strip marks the join.
  const paving=(x:number,z:number):Point=>[x,V,z]
  mesh.quad(paving(20,12),paving(59,96),paving(62,95.5),paving(22.7,11.5),dark)
  mesh.quad(paving(22.7,11.5),paving(62,95.5),paving(...seam[1]),paving(...seam[0]),0xfffbd6)
  strip(V,62,95.5,...lobby)
  for(let i=0;i<84;i++){
    const u=22.7+39.3*i/84
    box(u,V+roof-.06,11.5+i,4.6,.04,.06,i%4===0?0xfffcf4:steel)
  }
  function suspended(x:number,y:number,z:number,out:'C'|'return',back:'left'|'change'){
    board(x,y+2.55,z,2,out,4.5)
    board(x,y+2.55,z+.08,0,back,4.5)
    for(const s of [-1,1])box(x+s*1.65,y+3.12,z+.04,.04,roof-3.12,.04,steel)
  }
  suspended(22.7,V,7,'C','left')
  suspended(62,V,95.5,'return','change')
  const [u,v]=door
  strip(C,u,v,...lobby)
  box(u,C-.16,v-2,7,.16,4,0xb7b2aa)
  box(u,C+2.52,v-1,5.1,.22,2.2,steel)
  box(u,C+2.74,v,4.8,roof-2.74,.16,dark)
  for(const s of [-1,1]){
    box(u+s*2.35,C,v-1,.1,2.52,2,dark)
    box(u+s*2.12,C,v,.36,2.52,.12,steel)
  }
  board(u,C+2.76,v-.11,2,'C')
  board(u,C+2.76,v+.11,0,'C')
  board(u,C+2.55,v+4,2,'change')
  board(u,C+2.55,v+4.08,0,'C')
  for(const s of [-1,1])box(u+s*1.7,C+3.16,v+4.04,.04,roof-3.16,.04,steel)
  box(56.7,C+3.28,103,.05,roof-3.28,.05,dark)
  hallClock(group,release,west.world(56.7,C+2.9,103),Math.atan2(-dz,dx)+Math.PI)
  const column=new Mesh(new CylinderGeometry(.29,.29,roof,32),new MeshBasicMaterial({color:steel}))
  column.position.set(...west.world(69,C+roof/2,100))
  group.add(column)
  release.push(()=>{column.removeFromParent();column.geometry.dispose();column.material.dispose()})
  board(58,C+2.42,v+.12,0,'WC',1.8)
  box(58,C,v+.05,1.4,2.25,.1,steel)
  room.finish()
  function apron(x:number,z:number,y:number){
    return Math.abs(y-C)<.24&&z<=v+.25&&z>=v-3.75&&Math.abs(x-u)<1.7
  }
  function floor(from:Point,x:number,z:number){
    if(Math.abs(from[1]-V)<.24&&z>=wall&&insideFloor(passage,x,z))return V
    if(Math.abs(from[1]-C)>=.24)return
    if(apron(x,z,from[1]))return C
    if(Math.hypot(x-69,z-100)<.53||z<v+.25&&Math.abs(x-u)>1.7)return
    if(insideFloor(street,x,z))return C
  }
  return {plan:{C,V,door,lobby,cars,depth,apron},lifts,floor,dispose:()=>release.forEach(f=>f())}
}

export function finnooWestPortals(scene:ReturnType<typeof createFinnooWest>,surfaceKey:string):StreetPortal[]{
  const {plan:{world,local,dx,dz},finnoonsilta:{door:[u,v],C,apron}}=scene
  const meritie=meritiePortals(scene,surfaceKey)
  const [base]=meritie
  const shared={
    roomName:'Finnoo · Meritie / Finnoonsilta',
    streetSurface(x:number,z:number,y:number){
      if(apron(...local(x,z),y))return {x,y:C,z,blocked:false,kind:'metro-access'}
      return base.streetSurface?.(x,z,y)
    },
    streetMove(from:Point,x:number,z:number){
      if(apron(...local(x,z),from[1]))return C
      if(apron(...local(from[0],from[2]),from[1]))return false
      return base.streetMove?.(from,x,z)
    },
  }
  return [...meritie.map(door=>({...door,...shared})),{
    ...base,...shared,streetName:'Finnoonsilta 36',label:'C',entrance:'n10110998628',streetStart:world(u,C,v-3),
    threshold:{point:world(u,C,v),outward:Math.atan2(dz,dx),halfWidth:1.7},
  }]
}
