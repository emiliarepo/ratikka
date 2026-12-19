import {Group} from 'three'
import {footprint} from '../access/footprint.js'
import {bankLift} from '../access/inclined-lift.js'
import {createLiftCar} from '../access/lift-car.js'
import {add,normal,passage,section,type Plan} from '../access/passage.js'
import {concourseSigns} from '../access/concourse-signs.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'
import type {PassageLayout} from '../passage/layout.js'
import type {AaltoFlight,AaltoLevels} from './layout.js'

export function liftBank(plan:AaltoLevels,f:AaltoFlight){
  const upper=f===plan.flights[0],inclined=upper&&plan.door==='B'
  const side=plan.door==='A'?-1:1
  const shift=plan.door==='B'&&!upper?-1.45:0
  const left=shift-2.06,right=shift+3.68
  const edge=side<0?left:right
  const offsets=inclined?[edge+1.04,edge+3.1]:[edge+side*1.15,edge+side*3.45]
  const end=edge+side*(inclined?4.14:4.6)
  return {upper,inclined,side,edge,offsets,end,left,right,axis:shift+.9,neg:side<0?-end:-left,pos:side>0?end:right}
}

export function nativeBank(route:PassageLayout,plan:AaltoLevels,f:AaltoFlight){
  const {upper,inclined,offsets,edge,end,axis:centreline}=liftBank(plan,f)
  const {x,z,bearing}=route.sample(f.s)
  const axis:Plan=[Math.sin(bearing),-Math.cos(bearing)],right=normal(axis)
  const at=(s:number,d:number)=>add(add([x,z],axis,s),right,d)
  const span=(s:number)=>section(at(s,centreline),axis,f.lanes*.9)
  const bank=passage(span(0),span(f.run),f.base,f.base+f.rise,{lanes:f.lanes===3?[1,-1,-1]:[1,-1]})
  const group=new Group(),art=new Batch(p=>p),sign=concourseSigns(art,route.station.fi,route.station.sv)
  const level=f.base+f.rise,carWidth=1.04
  const centre=(edge+end)/2,width=Math.abs(end-edge),campus=upper&&!inclined
  const name='Aalto '+plan.door+(upper?' street':' platform')
  const hint=upper?'Lippuhalli · Biljetthall':'Laituri · Plattform'
  const shaft=(a:number,b:number)=>[at(a,edge),at(a,end),at(b,end),at(b,edge)]
  const terrain=upper?footprint([shaft(-2,campus?f.run:9)],f.base-.018,f.base+1.6).terrain:undefined
  const water=!inclined&&level<.25&&f.base+3>0?
    footprint([shaft(0,level+3.1>0?f.run:2.06)],level,f.base+3.1).water:undefined
  const floor=(s:number)=>section(at(s,centre),axis,width/2-.21)
  const corridor=inclined?undefined:passage(floor(2),floor(f.run),level)
  if(inclined){
    sign.hanging(at(-.45,centre),axis,f.base,width-.11,'lift','lift',3.3)
    sign.hanging(at(f.run+.47,centre),axis,level,width-.11,'lift','lift',3.25)
  }else{
    const p=(s:number,h:number,d:number):Point=>{const [x,z]=at(s,d);return [x,level+h,z]}
    const wall=(d:number,s:number,t:number,y:number,h:number,c:number)=>
      art.quad(p(s,y,d),p(t,y,d),p(t,h,d),p(s,h,d),c,[.56,.69,.97,.88])
    const panel=(s:number,l:number,r:number,y:number,h:number,c:number)=>
      art.quad(p(s,y,l),p(s,y,r),p(s,h,r),p(s,h,l),c,[.63,.88,1,.76])
    const ceiling=(a:number,b:number,l:number,r:number,h:number,c:number)=>
      art.quad(p(a,h,l),p(b,h,l),p(b,h,r),p(a,h,r),c)
    const high=f.base-level
    const front=(s:number,y:number,dir:number)=>{
      panel(s,edge,end,y+2.203,y+3.52,0x222326)
      for(const d of [edge,centre,end]){
        const a=Math.max(Math.min(edge,end),d-.31),b=Math.min(Math.max(edge,end),d+.31)
        panel(s,a,b,y,y+2.23,0x2d3034)
        const v=d+Math.sign(centre-d)*.18
        panel(s+dir*.012,v-.063,v+.063,y+.88,y+1.24,0xa9adb1)
        panel(s+dir*.017,v-.034,v+.034,y+1.02,y+1.095,0x61bcd2)
      }
      const normal:Plan=[-dir*axis[0],-dir*axis[1]]
      const position=at(s+dir*.014,centre)
      sign.face(position,normal,level+y+2.764,width-.125,.26,'name')
      sign.face(position,normal,level+y+2.501,width-.125,.263,dir<0?'lift':
        [plan.door,campus?'A Bloc':plan.door==='A'?'Otaniementie':'Tietotie',
          campus?'A Bloc':plan.door==='A'?'Otnäsvägen':'Datavägen','↑'])
    }
    front(-.145,high,-1)
    front(2.145,0,1)
    if(!campus){
      panel(f.run,edge,end,3.45,4.62,0x382e2b)
      panel(f.run+.017,edge,end,3.437,3.492,0x202126)
    }
    for(const d of [edge,end])wall(d,0,2.14,0,high+3.73,0x373a3d)
    if(campus){
      panel(2.06,edge,end,3.04,high+3.77,0x212932)
      for(const d of [edge,centre])for(let i=0;i<5;i++){
        const y=3.09+i*1.48
        panel(2.08,d-2.245,d-.055,y,y+1.39,i===2?0x546a70:0x344452)
        for(const v of [.16,.34,1.22,1.91])panel(2.1,d-v-.04,d-v,y,y+1.41,0x161b23)
      }
    }
    const n=Math.ceil((f.run-2)/1.4)
    for(let i=0;i<n;i++){
      const s=2+(f.run-2)*i/n,t=2+(f.run-2)*(i+1)/n
      ceiling(s,t,edge,end,0,i%3?0xb7b5af:0xb3b1ab)
      ceiling(s,t,centre-.04,centre+.04,.003,0xe3e1d8)
      for(const d of [centre-1.52,centre,centre+1.52])ceiling(s,t,d-.004,d+.004,.004,0x827d78)
      ceiling(s,s+.009,edge,end,.004,0x928e87)
      if(!campus){
        const beam=i%3===0
        ceiling(s,t,edge,end,3.51,0x231e21)
        const a=p(s+.007,3.49,edge),b=p(t-.007,3.49,edge)
        const c=p(t-.007,3.49,end),d=p(s+.007,3.49,end)
        art.quad(a,b,c,a,0x74503d,[.55,.77,1.08,.55])
        art.quad(a,c,d,a,0x845d44,[.51,.85,1.17,.51])
        if(beam){
          const l=s+.17,r=t-.12
          ceiling(l,r,centre-1.42,centre-1.19,3.47,0x18181a)
          for(const j of [l+.067,r-.17])ceiling(j,j+.09,centre-1.35,centre-1.26,3.456,0xfffcde)
          ceiling(s+.19,s+.39,centre+.52,centre+1.94,3.47,0x18181a)
          for(const j of [.67,.94,1.71])ceiling(s+.25,s+.33,centre+j,centre+j+.086,3.456,0xfff9df)
        }
      }
      for(const d of [edge,end]){
        if(campus&&d===edge)continue
        const h=campus?high+3.88:3.51
        const inset=Math.sign(centre-d)
        wall(d+inset*.014,s,t,0,h,campus?0xb4afa5:d===edge?0x899496:0xd9d8d1)
        const inside=d+inset*.032
        wall(inside,s,t,0,.13,0x383c40)
        wall(inside,s,s+.012,.13,h,0x7d7e7b)
        if(!campus){
          const k=Math.sign(centre-d)
          for(const y of [1.18,2.4])wall(inside,s,t,y,y+.014,0x727677)
          if(d===end){
            wall(d+k*.088,s,t,.878,.938,0xbec5c1)
            wall(d+k*.088,s,s+.045,.764,.914,0x555859)
            if(i%3===1){
              wall(d+k*.085,s+.42,t-.42,2.38,2.56,0x252426)
              wall(d+k*.09,s+.47,t-.47,2.398,2.466,0xfff3db)
            }
            ceiling(s,t,d,d+k*.19,.084,0xffefd7)
          }else{
            wall(inside,s,t,2.41,2.452,0xf5ebd8)
          }
        }
      }
    }
  }
  const cars=offsets.map((d,i)=>{
    const label=name+' '+(i+1)
    if(inclined){
      const car=bankLift(bank,d-centreline,{name:label,hint,upper:'Tietotie',lower:'ticket hall'})
      group.add(car.group)
      return {...car,update(){}}
    }
    const car=createLiftCar({cx:0,cz:1,depth:1,width:carWidth,door:.69,upperSide:-1,levels:[f.base,level],
      travel:Math.max(4,-f.rise*.78),name:label,cab:label+' cabin',hint,
      destinations:upper?['A Bloc',hint]:['Lippuhalli · Biljetthall',hint]})
    const [cx,cz]=at(0,d),frame=new Group()
    frame.position.set(cx,0,cz)
    frame.rotation.y=Math.atan2(axis[0],axis[1])
    frame.add(car.group);group.add(frame)
    const local=([u,y,v]:Point):Point=>[(u-cx)*axis[1]-(v-cz)*axis[0],y,(u-cx)*axis[0]+(v-cz)*axis[1]]
    const c=car.contact
    const contact:StationContact={
      floor(p,x,z){const [u,,v]=local([x,0,z]);return c.floor(local(p),u,v)},
      obstructed:(p,q)=>c.obstructed(local(p),local(q)),
      advanceSupport:(p,dt)=>c.advanceSupport!(local(p),dt),
      interaction:(p,a)=>c.interaction!(local(p),a),
      ownsFloor:p=>c.ownsFloor!(local(p)),canSave:p=>c.canSave!(local(p))
    }
    return {contact,contains:(p:Point)=>car.contains(local(p)),update:car.update,dispose:car.dispose}
  })
  const free=[art.finish(group),sign.finish(group)]
  return {group,bank,cars,corridor,terrain,water,dispose(){cars.forEach(c=>c.dispose());free.forEach(d=>d());group.removeFromParent()}}
}
