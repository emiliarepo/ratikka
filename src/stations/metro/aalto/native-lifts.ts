import {Group} from 'three'
import {windowExtension} from './skylight.js'
import {footprint} from '../../parts/access/footprint.js'
import {bankLift} from '../../parts/access/inclined-lift.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import {add,normal,passage,section,type Plan} from '../../parts/access/passage.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {PassageLayout} from '../../parts/passage/layout.js'
import type {AaltoFlight,AaltoLevels} from './layout.js'

export const tietotieLobby={doors:2,overlook:8.85}
export const campusBay={edge:3.68,end:7.85,depth:4.42,ceiling:3.42}

export function liftBank(plan:AaltoLevels,f:AaltoFlight){
  const upper=f===plan.flights[0],inclined=upper&&plan.door==='B'
  const side=plan.door==='A'?-1:1
  const shift=plan.door==='B'&&!upper?-.90:0
  const left=shift-2.06,right=shift+3.68
  const edge=side<0?left:right
  const offsets=inclined?[edge+1.04,edge+3.1]:[edge+side*1.15,edge+side*3.45]
  const end=edge+side*(inclined?4.14:4.6)
  return {upper,inclined,side,edge,offsets,end,left,right,axis:shift+.9,neg:side<0?-end:-left,pos:side>0?end:right}
}

export function nativeBank(route:PassageLayout,plan:AaltoLevels,f:AaltoFlight){
  const {upper,inclined,offsets,edge,end,axis:centreline}=liftBank(plan,f)
  const {x,z,bearing}=route.sample(f.s-f.liftLead)
  const axis:Plan=[Math.sin(bearing),-Math.cos(bearing)],right=normal(axis)
  const at=(s:number,d:number)=>add(add([x,z],axis,s),right,d)
  const length=f.run+f.liftLead,overlook=f.liftLead>0
  const span=(s:number)=>section(at(s,centreline),axis,f.lanes*.9)
  const bank=passage(span(f.liftLead),span(length),f.base,f.base+f.rise,{lanes:f.lanes===3?[1,-1,-1]:[1,-1]})
  const group=new Group(),art=new Batch(p=>p),sign=concourseSigns(art,route.station.fi,route.station.sv)
  const level=f.base+f.rise,carWidth=1.04
  const centre=(edge+end)/2,width=Math.abs(end-edge),campus=upper&&!inclined
  const name='Aalto '+plan.door+(upper?' street':' platform')
  const landing=upper?'Lippuhalli · Biljetthall':'Laituri · Plattform'
  const shaft=(a:number,b:number)=>[at(a,edge),at(a,end),at(b,end),at(b,edge)]
  const extra=campus?windowExtension(route.sample(f.s+f.run,end)):0
  const spread=(s:number)=>extra*(s-2)/(length-2)
  const terrain=upper&&!campus?footprint([shaft(-2,9)],f.base-.018,f.base+1.6).terrain:undefined
  const rear=length-campusBay.depth
  const side=(s:number,inset=0)=>section(at(s,(campusBay.edge+campusBay.end)/2),axis,(campusBay.end-campusBay.edge)/2-inset)
  const bay=campus?passage(side(rear+.24,.21),side(length,.21),level):undefined
  const aisle=[at(2,edge),at(2,end),at(length,end-extra),at(length,edge)]
  const water=!inclined&&level<.25&&f.base+3>0?
    footprint([shaft(0,2.06),...(level+3.1>0?[aisle]:[]),...(bay?[passage(side(rear),side(length),level).poly]:[])],level,f.base+3.1).water:undefined
  const floor=(s:number)=>section(at(s,centre-spread(s)/2),axis,(width+spread(s))/2-.21)
  const corridor=inclined?undefined:passage(floor(2),floor(length),level)
  if(inclined){
    for(const dir of [-1,1]){
      const s=dir<0?0:length,h=dir<0?f.base:level
      const pt=(d:number,y:number,offset=.17):Point=>{
        const [x,z]=at(s+dir*offset,d)
        return [x,h+y,z]
      }
      art.quad(pt(edge,2.25),pt(end,2.25),pt(end,4.14),pt(edge,4.14),0x0a1014,[.37,.82,1.42,.54])
      for(const d of [edge,end])art.quad(pt(d,0,-.02),pt(d,0),pt(d,4.14),pt(d,4.14,-.02),0x0c181d)
      for(const d of [edge,centre,end]){
        const l=Math.max(edge,d-.141),r=Math.min(end,d+.141)
        art.quad(pt(l,0),pt(r,0),pt(r,2.26),pt(l,2.26),0x0c181d,[1.13,1.7,.64,.34])
        art.quad(pt(l,0,.172),pt(l+.021,0,.172),pt(l+.021,2.26,.172),pt(l,2.26,.172),0x69848e)
      }
      for(const d of offsets){
        for(const k of [-1,1]){
          const x=d+k*.777
          art.quad(pt(x-.039,0,.186),pt(x+.039,0,.186),pt(x+.039,2.21,.186),pt(x-.039,2.21,.186),0xd6d2c7,[.56,.84,1.58,.73])
        }
        art.quad(pt(d-.87,2.16,.19),pt(d+.87,2.16,.19),pt(d+.87,2.22,.19),pt(d-.87,2.22,.19),0xbfc4c1)
      }
      sign.face(at(s+dir*.182,centre),[-dir*axis[0],-dir*axis[1]],h+2.42,width-.06,.47,'liftPair')
    }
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
      panel(s,edge,end,y+2.203,y+(y>0&&!campus?4.26:3.52),0x11151b)
      for(const d of [edge,centre,end]){
        const a=Math.max(Math.min(edge,end),d-.31),b=Math.min(Math.max(edge,end),d+.31)
        panel(s,a,b,y,y+2.23,0x18202a)
        const v=d+Math.sign(centre-d)*.18
        panel(s+dir*.012,v-.063,v+.063,y+.88,y+1.24,0xa9adb1)
        panel(s+dir*.017,v-.034,v+.034,y+1.02,y+1.095,0x61bcd2)
      }
      for(const d of offsets){
        panel(s+dir*.016,d-.31,d+.31,y+2.27,y+2.414,0x43484d)
        for(const v of [-.128,.128])panel(s+dir*.029,d+v-.024,d+v+.024,y+2.31,y+2.37,0xffd691)
        for(const k of [-1,1]){
          const u=d+k*.747
          panel(s+dir*.013,u-.034,u+.034,y+.04,y+2.204,0xe3e0d9)
        }
      }
      if(overlook&&y===0)return
      const normal:Plan=[-dir*axis[0],-dir*axis[1]]
      const position=at(s+dir*.014,centre)
      if(dir<0||y>0){
        sign.face(position,normal,level+y+2.501,width-.125,.523,'liftPair')
        return
      }
      sign.face(position,normal,level+y+2.764,width-.125,.26,'name')
      sign.face(position,normal,level+y+2.501,width-.125,.263,
        [plan.door,campus?'A Bloc':plan.door==='A'?'Otaniementie':'Tietotie',
          campus?'A Bloc':plan.door==='A'?'Otnäsvägen':'Datavägen','↑'])
    }
    if(overlook)front(tietotieLobby.doors+.145,high,1)
    else front(-.145,high,-1)
    front(2.145,0,1)
    if(!campus&&!overlook){
      panel(length,edge,end,3.45,4.62,0x382e2b)
      panel(length+.017,edge,end,3.437,3.492,0x202126)
    }
    for(const d of [edge,end])wall(d+Math.sign(centre-d)*.009,0,2.14,0,high+(overlook?4.26:3.73),0x373a3d)
    if(campus){
      panel(2.06,edge,end,3.04,high+3.77,0x212932)
      for(const d of [edge,centre])for(let i=0;i<5;i++){
        const y=3.09+i*1.48
        for(let l=0;l<14;l++){
          const tint=i<2?0x213341:i<4?0x527581:0xd9faff
          const a=d-.077-.153*l
          panel(2.08,a-.154,a,y,y+1.39,l===4||l===11?0x13181c:tint)
        }
        for(const v of [.16,.34,1.22,1.91])panel(2.1,d-v-.04,d-v,y,y+1.41,0x11151c)
        panel(2.1,d-2.245,d-.055,y+1.35,y+1.41,0x161718)
      }
    }
    if(!overlook){
      const aisleWall=(s:number,h:number,inset=0)=>p(s,h,end-spread(s)+inset)
      const head=(s:number)=>route.sample(f.s+s).y-level+3.72+2.42*s/length
      const n=Math.ceil((length-2)/1.4)
      for(let i=0;i<n;i++){
        const s=2+(length-2)*i/n,t=2+(length-2)*(i+1)/n
        const light=.83+.34*Math.cos((s+t)*.74)**4
        art.quad(p(s,0,edge),p(t,0,edge),aisleWall(t,0),aisleWall(s,0),0xb8b3a5,[.82*light,.91*light,light,1.14*light])
        ceiling(s,t,centre-.04,centre+.04,.003,0xe3e1d8)
        for(const d of [centre-1.52,centre,centre+1.52])ceiling(s,t,d-.004,d+.004,.004,0x827d78)
        ceiling(s,s+.009,edge,end-spread(s),.004,0x928e87)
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
          if(campus){
            if(d===edge)continue
            const a=head(s),b=head(t)
            const light=(v:number)=>.38+1.2*Math.cos((v-2)*.57)**6
            const panel=(low:number,high:number,inset:number,tint:number)=>
              art.quad(aisleWall(s,low,inset),aisleWall(t,low,inset),aisleWall(t,Math.min(b,high),inset),aisleWall(s,Math.min(a,high),inset),tint,
                [light(s),light(t),light(t)+.38,light(s)+.38])
            panel(0,.15,.016,0x383c40)
            panel(.15,12,0,0xb7ae9f)
            for(let l=1;l*1.25<Math.min(a,b);l++)panel(l*1.25,l*1.25+.009,.009,0x757570)
            art.quad(aisleWall(s,.14,.012),aisleWall(s+.012,.14,.012),aisleWall(s+.012,a,.012),aisleWall(s,a,.012),0x6a665e)
            art.quad(p(s,a,end),p(t,b,end),aisleWall(t,b),aisleWall(s,a),0x694839,[.54,.66,.85,.82])
            continue
          }
          const h=3.51
          const inset=Math.sign(centre-d)
          wall(d+inset*.014,s,t,0,h,d===edge?0x899496:0xd9d8d1)
          const inside=d+inset*.032
          wall(inside,s,t,0,.13,0x383c40)
          wall(inside,s,s+.012,.13,h,0x7d7e7b)
          for(const y of [1.18,2.4])wall(inside,s,t,y,y+.014,0x727677)
          if(d===end){
            wall(d+inset*.088,s,t,.878,.938,0xbec5c1)
            wall(d+inset*.088,s,s+.045,.764,.914,0x555859)
            if(i%3===1){
              wall(d+inset*.085,s+.42,t-.42,2.38,2.56,0x252426)
              wall(d+inset*.09,s+.47,t-.47,2.398,2.466,0xfff3db)
            }
            ceiling(s,t,d,d+inset*.19,.084,0xffefd7)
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
      const car=bankLift(bank,d-centreline,{name:label,upper:'Tietotie',lower:'Lippuhalli · Biljetthall',glazedDoors:true,glazedSide:i===0?-1:undefined})
      group.add(car.group)
      return {...car,update(){}}
    }
    const car=orientedLift({cx:0,cz:1,depth:1,width:carWidth,door:.69,glazed:true,upperSide:overlook?1:-1,sameSide:overlook,levels:[f.base,level],
      travel:Math.max(4,-f.rise*.78),name:label,cab:label+' cabin',
      destinations:upper?['A Bloc',landing]:['Lippuhalli · Biljetthall',landing]},at(0,d),axis)
    group.add(car.group)
    return car
  })
  const free=[art.finish(group),sign.finish(group)]
  return {group,bank,cars,corridor,bay,terrain,water,dispose(){cars.forEach(c=>c.dispose());free.forEach(d=>d());group.removeFromParent()}}
}
