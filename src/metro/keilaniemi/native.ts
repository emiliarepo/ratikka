import {Group} from 'three'
import {add,dot,inPassage,normal,passage,passageCarry,passageEscalators,passageFloor,point,section,sub,unit,
  type Passage,type Plan,type Section} from '../access/passage.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {createLiftCar} from '../access/lift-car.js'
import {joinStationContact,type StreetThreshold} from '../access/street-portal.js'
import type {StationContact} from '../access/walk-surface.js'
import {Batch,type Point,type Station} from '../stations/frame.js'
import {finishes} from '../stations/finishes.js'
import {KEILA_A,KEILA_B,direction,radians} from './geometry.js'

function frame(origin:Plan,axis:Plan,sign=1){
  const side=normal(axis)
  const at=(s:number,d=0)=>add(add(origin,axis,s),side,d*sign)
  return {at,axis,side,sign,
    local:(p:Plan)=>[dot(sub(p,origin),axis),dot(sub(p,origin),side)*sign] as Plan,
    world:([s,y,d]:Point)=>point(at(s,d),y)}
}
type Frame=ReturnType<typeof frame>
function shaft(f:Frame,s:number,d:number,levels:readonly[number,number],out:1|-1,name:string,lower:boolean){
  const car=createLiftCar({cx:0,cz:0,width:.96,depth:1,door:.65,levels,upperSide:out,
    travel:Math.max(6,levels[0]-levels[1]),name,cab:name+' · Hissi / Hiss',hint:'Hissi · Hiss',
    destinations:lower?['Lippuhalli · Biljetthall','Laituri · Plattform']:['Katutaso · Gatuplan','Lippuhalli · Biljetthall']})
  car.group.position.set(...point(f.at(s,d),0))
  car.group.rotation.y=Math.atan2(f.axis[0],f.axis[1])
  const local=([x,y,z]:Point):Point=>{
    const [a,b]=f.local([x,z])
    return [(d-b)*f.sign,y,a-s]
  }
  const c=car.contact
  const contact:StationContact={
    floor(from,x,z){const [u,,v]=local([x,from[1],z]);return c.floor(local(from),u,v)},
    obstructed:(a,b)=>c.obstructed(local(a),local(b)),
    advanceSupport:(a,dt)=>c.advanceSupport!(local(a),dt),
    interaction:(a,apply)=>c.interaction!(local(a),apply),
    ownsFloor:a=>c.ownsFloor!(local(a)),canSave:a=>c.canSave!(local(a)),
  }
  return {...car,contact}
}

export function keilaEnd(station:Station,north:boolean,main:StreetThreshold,side:StreetThreshold,quality:'light'|'high'){
  const group=new Group(),maps=finishes(),release:(()=>void)[]=[]
  const [x,deck,z]=station.entrances.find(e=>e.id===(north?KEILA_B:KEILA_A))!.landing
  const m=frame([x,z],direction(radians(north?22.5:202.5)),north?-1:1)
  const street=(t:StreetThreshold)=>frame([t.point[0],t.point[2]],direction(t.outward+Math.PI))
  const a=street(main),b=street(side)
  const high=main.point[1],other=side.point[1],hall=north?-2.2:-1.1
  const primary=north?'B':'A',secondary=north?'G':'F'
  group.name='Keilaniemi '+primary+' / '+secondary
  const mainExit=[primary,north?'Keilaportti':'Keilaniementori',north?'Kägelporten':'Kägeluddstorget','↑'] as const
  const sideExit=[secondary,north?'Keilaranta · 15':'Keilasatama',north?'Kägelstranden · 15':'Kägelhamnen','↑'] as const
  const solid=new Batch(p=>p),floor=new Batch(p=>p,maps.floor),art=new Batch(m.world),stairs=new Batch(b.world)
  const signs=concourseSigns(solid,station.fi,station.sv)
  const paths:Passage[]=[],cars:ReturnType<typeof shaft>[]=[]
  const blue=0x164477,pale=0xdde1e0,steel=0x98a4aa,black=0x262d30
  const blockers:Plan[]=[],openings:Passage[]=[]
  function wall(p:Plan,q:Plan,y:number,h=3.45,color=blue){
    for(const [lo,hi,tint] of [[-.08,.14,black],[.14,h,color],[h-.21,h-.14,0xf6fcff]]){
      const offset=lo===h-.21?.012:0
      const axis=normal(unit(p,q)),l=add(p,axis,offset),r=add(q,axis,offset)
      solid.quad(point(l,y+lo),point(r,y+lo),point(r,y+hi),point(l,y+hi),tint,[.64,.72,1.22,1.18])
    }
  }
  function slab(u:Section,v:Section,y:number,h=3.45,walls=false){
    const path=passage(u,v,y)
    paths.push(path)
    const [p,q,r,t]=path.poly
    if(!h)return
    floor.quad(point(p,y),point(q,y),point(r,y),point(t,y),0x737c85,[.8,1.16,1.16,.85],path.len/3,path.laneWidth/3)
    solid.quad(point(p,y+h),point(q,y+h),point(r,y+h),point(t,y+h),pale,[.77,.94,1,.91])
    if(walls){
      wall(p,t,y,h,pale);wall(r,q,y,h)
      for(let s=1;s<path.len;s+=3){
        const c=add(path.start,path.axis,s)
        solid.box(c[0],y+h-.05,c[1],.46,.035,.46,0xfffcf4)
      }
    }
  }
  function rect(f:Frame,s:number,end:number,d:number,e:number,y:number,h=3.45){
    slab([f.at(s,d),f.at(s,e)],[f.at(end,d),f.at(end,e)],y,h)
  }
  function lift(f:Frame,s:number,d:number,levels:readonly[number,number],out:1|-1,name:string,lower=false){
    const car=shaft(f,s,d,levels,out,name,lower)
    cars.push(car);group.add(car.group)
    if(!lower)openings.push(passage(section(f.at(s-1,d),f.axis,.96),section(f.at(s+1,d),f.axis,.96),levels[0]))
    for(const [i,y] of levels.entries()){
      const k=i===0?out:-out
      const gap=f===b?1.23:1.5
      for(const sign of [-1,1])wall(f.at(s+k,d+sign*1.02),f.at(s+k,d+sign*gap),y,f===b?3.05:3.45,steel)
      const top=f===b?3.05:3.45
      const jamb=(side:number,h:number)=>point(f.at(s+k,d+side*1.02),y+h)
      solid.quad(jamb(-1,2.45),jamb(1,2.45),jamb(1,top),jamb(-1,top),steel)
      signs.face(f.at(s+k*1.13,d),[-k*f.axis[0],-k*f.axis[1]],y+2.32,1.67,.31,'lift')
    }
  }
  function flight(f:Frame,s:number,end:number,d:number,y:number,target:number,bank:boolean){
    const width=bank?2.7:1.42,axis=unit(f.at(s,d),f.at(end,d))
    const path=passage(section(f.at(s,d),axis,width),section(f.at(end,d),axis,width),y,target,
      {lanes:bank?[-1,-1,1]:[0]})
    paths.push(path)
    const count=path.n,h=bank?3.45:3.05
    for(let i=0;i<count;i++){
      const u=s+(end-s)*i/count,v=s+(end-s)*(i+1)/count
      const lo=y+path.rise*i/count,hi=y+path.rise*(i+1)/count
      const w=(p:number,t:number,j:number)=>point(f.at(p,d+j*width),t)
      if(!bank){
        solid.quad(w(u,lo,-1),w(v,lo,-1),w(v,lo,1),w(u,lo,1),i%2?0xa9aea9:0xbec1bc)
        solid.quad(w(v,lo,-1),w(v,hi,-1),w(v,hi,1),w(v,lo,1),0x4c5459)
      }
      solid.quad(w(u,lo+h,-1),w(v,hi+h,-1),w(v,hi+h,1),w(u,lo+h,1),i%11?0xcbd1d2:0xfff9e3)
      for(const k of [-1,1]){
        solid.quad(w(u,lo-.4,k),w(v,hi-.4,k),w(v,hi+h,k),w(u,lo+h,k),k<0?pale:blue,[.54,.56,1.14,1.17])
        if(!bank)solid.quad(w(u,lo+.91,k*.94),w(v,hi+.91,k*.94),w(v,hi+.97,k*.94),w(u,lo+.97,k*.94),steel)
      }
    }
  }
  for(const [door,f] of [[main,a],[side,b]] as const){
    rect(f,-.24,2.4,-door.halfWidth+.23,door.halfWidth-.23,door.point[1],0)
  }
  rect(a,1,7.8,-1.7,1.7,high,0)
  rect(m,10,22,12.5,24,high,0)
  flight(m,22,38,20,high,hall,true)
  lift(m,23,15.3,[high,hall],-1,primary)
  rect(m,24,38,13.8,16.8,hall)
  for(const d of [13.8,16.8])wall(m.at(24,d),m.at(38,d),hall)
  rect(m,38,42,13.8,22.7,hall)
  wall(m.at(38,16.8),m.at(38,17.3),hall)
  for(const d of [13.8,22.7])wall(m.at(38,d),m.at(42,d),hall)
  rect(m,42,54,-5,25,hall)
  for(const [p,q] of [[-5,-1.2],[4.2,4.6],[7.6,13.8],[22.7,25]])wall(m.at(42,p),m.at(42,q),hall)
  for(const d of [-5,25])wall(m.at(42,d),m.at(54,d),hall)
  for(const [p,q] of [[-5,-2],[2,25]])wall(m.at(54,p),m.at(54,q),hall)
  flight(m,42,7,1.5,hall,deck,true)
  lift(m,41,6.1,[hall,deck],1,primary+' '+secondary,true)
  rect(m,7,40,4.6,7.6,deck)
  for(const d of [4.6,7.6])wall(m.at(7,d),m.at(40,d),deck)
  rect(m,3.8,7,-1.2,7.6,deck)
  for(const d of [-1.2,7.6])wall(m.at(3.8,d),m.at(7,d),deck)
  wall(m.at(3.8,1.8),m.at(3.8,7.6),deck)
  rect(m,0,3.8,-1.2,1.8,deck,0)
  wall(m.at(7,4.2),m.at(7,4.6),deck)
  signs.hanging(m.at(7.5,6.1),m.axis,deck,2.6,'lift','platform',3.45)
  signs.hanging(m.at(37.4,15.3),m.axis,hall,2.6,'platform','lift',3.45)
  rect(b,1.1,2.4,-1.42,3.76,other,0)
  lift(b,3.4,2.65,[other,hall],-1,secondary)
  rect(b,4.4,17,1.42,3.88,hall,3.05)
  for(const d of [1.42,3.88])wall(b.at(4.4,d),b.at(17,d),hall,3.05)
  for(let i=0;i<3;i++){
    const s=2.4+i*5.2,y=other+(hall-other)*i/3,end=other+(hall-other)*(i+1)/3
    flight(b,s,s+4.2,0,y,end,false)
    if(i<2){
      rect(b,s+4.2,s+5.2,-1.42,1.42,end,3.05)
      for(const d of [-1.42,1.42])wall(b.at(s+4.2,d),b.at(s+5.2,d),end,3.05)
    }
  }
  rect(b,17,20,-1.42,3.88,hall,3.05)
  for(const d of [-1.42,3.88])wall(b.at(17,d),b.at(20,d),hall,3.05)
  slab([b.at(20,3.88),b.at(20,-1.42)],section(m.at(54),[-m.axis[0],-m.axis[1]],2),hall,3.05,true)
  solid.quad(point(m.at(54,-2),hall+3.05),point(m.at(54,2),hall+3.05),
    point(m.at(54,2),hall+3.45),point(m.at(54,-2),hall+3.45),pale)
  signs.hanging(b.at(18.5,1),b.axis,hall,3.8,'platform',sideExit,3.05)
  signs.hanging(m.at(52),m.axis,hall,3.8,sideExit,'platform',3.45)
  signs.hanging(m.at(43.6,1.5),m.axis,hall,4.4,sideExit,'platform',3.45)
  signs.hanging(m.at(43.6,6.1),m.axis,hall,3.8,[primary,mainExit[1],mainExit[2],north?'←':'→'],'lift',3.45)
  signs.hanging(m.at(40,20),m.axis,hall,4,'platform',mainExit,3.45)
  signs.hanging(m.at(20,20),m.axis,high,4,'platform',mainExit,5.1)
  signs.hanging(m.at(5.5,1.5),m.axis,deck,3.8,[primary+' '+secondary,mainExit[1],mainExit[2],'↑'],'name',3.45)
  for(const [f,start,end,d,y] of [[m,24,38,15.3,hall],[m,7,40,6.1,deck],[b,4.4,17,2.65,hall]] as const){
    for(let i=start+1;i<end;i+=3.1){
      const p=f.at(i,d)
      solid.box(p[0],y+(f===b?3:3.4),p[1],.41,.039,.41,0xfffcf4)
    }
  }
  for(let s=11;s<22;s+=1.2){
    art.box(s,high+5.06,18.25,.085,.14,11.5,steel)
    if(s<21)art.box(s,high+5,18.25,.082,.057,9.5,0xf9fdff)
  }
  for(const d of [18.5,23.2]){
    art.box(13.45,high,d,3.12,.32,.6,steel)
    for(let i=-2;i<=2;i++){
      art.box(13.45+i*.61,high+.32,d,.58,.11,.62,black)
      art.box(13.45+i*.61,high+.42,d+(d>20?.27:-.27),.58,.46,.085,black)
    }
  }
  for(let i=0;i<60;i++){
    const d=i*.5-4.75
    art.box(48,hall+3.38,d,12,.07,.07,0x899190)
    if(i%5===0)art.box(48,hall+3.34,d,10,.038,.13,0xfff9e3)
  }
  for(const d of [5,13,21]){
    for(const s of [45,51]){
      art.box(s,hall,d,.58,3.45,.58,steel)
      art.box(s,hall,d,.63,.17,.63,black)
      blockers.push(m.at(s,d))
    }
  }
  art.box(53.93,hall,15,.12,2.38,1.58,steel)
  art.box(53.84,hall,15,.07,2.25,1.39,black)
  art.box(53.78,hall+1.01,15.48,.06,.045,.36,steel)
  signs.face(m.at(53.78,15),m.axis,hall+2.42,3.1,.43,['WC','Esteetön WC','Tillgänglig toalett','↑'])
  for(const d of [8,9]){
    art.box(42.47,hall,d,.79,1.86,.87,0x0076af)
    art.box(42.88,hall+1.02,d,.067,.5,.68,black)
    art.box(42.92,hall+1.09,d,.02,.36,.56,0xbce0e7)
    art.box(42.88,hall+.66,d,.081,.09,.46,steel)
    blockers.push(m.at(42.47,d))
  }
  signs.face(m.at(42.13,8.5),[-m.axis[0],-m.axis[1]],hall+2.22,2.42,.4,'tickets')
  signs.hanging(m.at(48,10),[m.side[0]*m.sign,m.side[1]*m.sign],hall,4.4,mainExit,[secondary,sideExit[1],sideExit[2],north?'→':'←'],3.45)
  for(const d of [-1.4,1.4])for(let s=3;s<10;s+=1.2)
    stairs.box(s,other+(hall-other)*(s-2.4)/14.6+.03,d,.03,.87,.035,steel)
  const belts=passageEscalators(group,paths,quality)
  release.push(signs.finish(group),...[solid,art,stairs,floor].map(o=>o.finish(group)))
  function surface([,y]:Point,x:number,z:number){
    const p:Plan=[x,z]
    for(const path of paths){
      if(y>path.y+.205||y<path.y+path.rise-.205||!inPassage(path,p))continue
      const h=passageFloor(path,p)
      if(h!==undefined&&Math.abs(h-y)<.205)return {path,h}
    }
  }
  const base:StationContact={
    floor:(from,x,z)=>surface(from,x,z)?.h,
    obstructed:(_,[x,y,z])=>{
      if(Math.abs(y-high)<.2){
        const [s,d]=m.local([x,z])
        return Math.abs(s-13.45)<1.76&&(Math.abs(d-18.5)<.54||Math.abs(d-23.2)<.54)
      }
      return Math.abs(y-hall)<.2&&blockers.some(([u,v])=>Math.hypot(u-x,v-z)<.64)
    },
    carry(at){
      const p=surface(at,at[0],at[2])
      return p&&passageCarry(p.path,[at[0],at[2]])
    }
  }
  const contact=cars.reduce((c,car)=>joinStationContact(car.contact,c),base)
  const contains=(p:Point)=>contact.floor(p,p[0],p[2])!==undefined
  const cut=(v:string,terrain:boolean)=>openings.concat(paths.filter(p=>terrain?p.step&&p.y>4.5:p.y> -3&&p.y+p.rise<.4))
    .map(p=>{
      const n=(v:number)=>v.toFixed(5),axis=p.axis
      const a=terrain?Math.min(p.len,9):p.y<0&&p.step?Math.min(p.len,6):p.len
      const height=terrain?'&&worldPos.y>'+n(p.y-1.6)+'&&worldPos.y<'+n(p.y+1.6):''
      return `{vec2 q=${v}.xz-vec2(${n(p.start[0])},${n(p.start[1])});
      vec2 u=vec2(${n(axis[0])},${n(axis[1])});float t=dot(q,u);
      if(t>=-0.01&&t<=${n(a)}&&abs(dot(q,vec2(-u.y,u.x)))<${n(p.laneWidth*p.lanes.length/2+.03)}${height})discard;}`
    }).join('')
  return {group,contact,contains,m,b,
    terrain:cut('worldPos',true),sea:cut('vSurface',false),
    update(seconds:number){belts.update(seconds);cars.forEach(c=>c.update())},
    dispose(){belts.dispose();cars.forEach(c=>c.dispose());release.forEach(f=>f());Object.values(maps).forEach(map=>map.dispose());group.clear()}}
}
