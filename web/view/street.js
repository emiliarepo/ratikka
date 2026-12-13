import * as T from 'three'
import {Batch,group,xyz,paint,porcelain,linePose} from './mesh.js'
import {crosswalks} from '../suojatie/index.js'
import {sideRails} from '../pointwork/index.js'
import {localSurface} from '../core/spatial.js'
import {clamp,mix,mod} from '../core/route.js'
import {createLife} from '../life/index.js'
const rural=0x5c6564,dark=0x25363b,steel=0x778383,wood=0xb17b4c,trim=0x152022
const pore=paint()
const enamel=porcelain()
const stripe=paint({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
const lamp=paint({emissive:0xffdd9d,emissiveIntensity:0})
const rand=n=>(Math.imul(Math.imul(n|0,1831565813)^0x62a55f57,0x45d9f3b)>>>0)/4294967296

function seat(p,m){
  for(const z of [-.691,.691]){
    m.axis(p,.057,.189,z,.363,.42,.06,dark)
    m.axis(p,.047,.374,z,.543,.039,.08,trim)
    m.beam(xyz(p,-.194,.337,z),xyz(p,-.264,.81,z),.045,.055,dark)
    m.beam(xyz(p,-.204,.591,z),xyz(p,.19,.59,z),.052,.043,steel)
    m.beam(xyz(p,.19,.591,z),xyz(p,.21,.376,z),.039,.042,dark)
  }
  for(let i=0;i<5;i++)m.axis(p,-.17+i*.102,.436,0,.088,.055,1.844,wood)
  for(let i=0;i<3;i++)m.axis(p,-.184-i*.019,.563+i*.116,0,.061,.101,1.844,wood)
}
function rack(p,m){
  for(const z of [-.8,0,.8]){
    for(const dir of [-1,1])m.post(xyz(p,dir*.319,-.07,z),.028,.821,steel)
    m.beam(xyz(p,-.342,.741,z),xyz(p,.347,.741,z),.05,.05,steel)
  }
}
function bin(p,m){
  m.post(xyz(p,0,-.08),.126,.31,trim)
  m.post(xyz(p,0,.15),.204,.63,0x334f49,.22)
  m.post(xyz(p,0,.75),.223,.048,0x889189)
  m.post(xyz(p,0,.79),.196,.131,trim)
  m.post(xyz(p,0,.922),.233,.077,0x314b48,.02)
}
function signal(p,m,l){
  m.post(xyz(p,0,-.124),.067,3.051,steel)
  m.axis(p,0,2.77,0,.321,.91,.263,0x162529)
  for(let i=0;i<3;i++){
    const color=i===0?0xc9482c:0x282e2e
    m.axis(p,0,3.048-i*.283,.137,.178,.178,.046,color)
    m.axis(p,0,3.169-i*.283,.17,.228,.027,.169,dark)
  }
  m.axis(p,-.054,1.23,0,.123,.179,.124,0xf4c227)
}
function light(p,m,l,classic){
  const h=classic?5.06:7.91
  m.post(xyz(p,0,-.18),.098,h+.19,classic?dark:rural,.046,8)
  m.post(xyz(p,0,-.09),.13,.53,dark,.124,8)
  m.post(xyz(p,0,.43),.128,.07,steel)
  if(classic){
    m.post(xyz(p,0,h-.097),.115,.194,dark,.297,10)
    l.post(xyz(p,0,h+.09),.276,.282,0xfffaea,.192,10)
    m.post(xyz(p,0,h+.369),.328,.173,0x263839,.024,10)
  }else{
    m.beam(xyz(p,0,h-.133),xyz(p,.84,h+.078),.08,.087,rural)
    m.axis(p,1.035,h+.075,0,.739,.146,.323,0x535f5d)
    l.axis(p,1.035,h+.002,0,.534,.03,.254,0xe6e1d5)
  }
}
function stripes(p,m,size,tile){
  const gap=.94,n=Math.round(size/gap)
  // Paint discrete strips in the carriageway, subdivided to lie on the grade.
  const at=(d,k)=>{
    const a=xyz(p,d,0,k)
    const s=localSurface(tile,a[0],a[2])
    if(s.id===255||Math.abs(s.y-p.y)>.49)return null
    return [a[0],s.y+.025,a[2]]
  }
  for(let i=0;i<n;++i){
    const l=(i-n*.5)*gap+.167,r=l+.46
    const a=localSurface(tile,...[xyz(p,l)[0],xyz(p,l)[2]])
    if(![7,8,11,13,18,19,22,24,25].includes(a.id))continue
    for(let k=-1.52;k<1.516;k+=.76){
      const pts=[at(l,k),at(r,k),at(r,k+.76),at(l,k+.76)]
      if(pts.every(Boolean))m.quad(...pts,0xe2dfd1)
    }
  }
}

export function streetScene(tile,level){
  if(level>1)return null
  const root=group('street '+tile.key)
  const props=new Batch(),lanterns=new Batch(),paint=new Batch()
  const lamps=root.userData.lamps=[]
  const junctions=sideRails(tile,level)
  if(junctions)root.add(junctions)
  for(const [type,x,y,z,yaw,size,id] of tile.props){
    if(x>81.5&&x<94.5&&z> -165&&z< -150)continue // Vuorikatu lobby and stairs
    const p=linePose(x,y,z,yaw)
    if(type==='light'){
      const classic=x<490&&z> -520
      light(p,props,lanterns,classic)
      lamps.push(classic?[x,y+5.04,z,9.7,64,1,.65,.34]:
        [...xyz(p,1.035,7.89),15,123,1,.88,.68])
    }
    else if(type==='signal')signal(p,props,lanterns)
    else if(type==='zebra'&&!tile.crosswalks)stripes(p,paint,size,tile)
    else if(level===0){
      if(type==='seat')seat(p,props)
      if(type==='rack')rack(p,props)
      if(type==='bin')bin(p,props)
    }
  }
  if(tile.crosswalks)crosswalks(tile,level,paint)
  props.add(root,pore,'street furniture',level===0)
  lanterns.add(root,lamp,'lamp heads')
  paint.add(root,stripe,'crosswalks')
  return root
}

function lane(way){
  if(way.profile)return way.profile
  const [id,pts]=way
  const d=[0]
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i]
    d.push(d[i-1]+Math.hypot(a[0]-b[0],a[2]-b[2]))
  }
  return way.profile={d,total:d.at(-1),id,pts}
}
function at(l,s){
  const {d,pts,total}=l
  let i=Math.min(d.length-2,Math.floor(s*(d.length-1)/total))
  while(i>0&&d[i]>s)i--
  while(i<d.length-2&&d[i+1]<s)i++
  const a=pts[i],b=pts[i+1],u=clamp((s-d[i])/(d[i+1]-d[i]||1),0,1)
  return [mix(a[0],b[0],u),mix(a[1],b[1],u),mix(a[2],b[2],u)]
}
function pose(l,s,reverse){
  const a=at(l,s),b=at(l,clamp(s+1.6,0,l.total)),c=at(l,clamp(s-1.6,0,l.total))
  return {x:a[0],y:a[1],z:a[2],yaw:Math.atan2(c[0]-b[0],c[2]-b[2])+(reverse?Math.PI:0)}
}
function close(actor,eye,fwd,r){
  const dx=actor.x-eye.x,dz=actor.z-eye.z
  const d=dx*dx+dz*dz
  if(d>r*r||d<.9)return false
  if(dx*fwd.x+dz*fwd.z<-.16*Math.sqrt(d)-8)return false
  return d
}
function nearTrack(a,corridors,wide=1.84){
  for(const p of corridors){
    const dx=a.x-p.x,dz=a.z-p.z
    if(Math.abs(dx*p.tz-dz*p.tx)<wide&&Math.abs(dx*p.tx+dz*p.tz)<19&&Math.abs(p.y-a.y)<2.9)return true
  }
  return false
}

export class Neighbours{
  constructor(city,routes,paths){
    this.routes=routes
    this.city=city
    this.paths=paths
    this.people=[]
    this.cars=[]
    this.life=createLife()
    this.group=this.life.group
    this.waiting=[]
    this.railTraffic=[]
    this.detail=1
    for(const d of paths.platforms){
      const route=routes[d.track]
      const count=d.s<1490&&d.track==='12-0'?13:d.name==='Korkeasaari'?9:6
      for(let j=0;j<count;j++){
        const id=(d.s*53|0)+j*41
        // Distribute either side of the shelter, preserving the boarding strip.
        const s=(j%2?1:-1)*(3.1+(j>>1)*1.66+rand(id+4)*.79)
        const r=.77+rand(id+3)*Math.max(.4,Math.min(d.width-1.18,2.34))
        const p=route.pose(d.s+s,d.side*(1.35+r))
        const dir=rand(id)-.5
        this.waiting.push({id,x:p.x,y:p.y+.273,z:p.z,yaw:-p.bearing+Math.PI*.5*d.side+dir*.94,
          pose:'stand',speed:0,track:d.track,s:d.s})
      }
    }
  }
  update(game,ctx,eye,fwd){
    lamp.emissiveIntensity=ctx.night*2.7
    const pos=eye.position,people=[],cars=[]
    const {hour}=ctx
    const rush=hour>7&&hour<9||hour>15&&hour<18
    const density=hour>1&&hour<5?.07:hour>22||hour<6?.28:rush?.99:.74
    const when=game.clock
    const corridors=this.railTraffic
    corridors.length=0
    if(game.mode!=='walk')corridors.push((game.route??this.routes[game.key]).pose(game.train.s))
    for(const trip of game.traffic)corridors.push((game.routes??this.routes)[trip.key].pose(trip.s))
    for(const p of this.waiting){
      if(rand(p.id+34)>density)continue
      if(game.walker&&Math.hypot(game.walker.x-p.x,game.walker.z-p.z)<1.17)continue
      const d=close(p,pos,fwd,126)
      if(d!==false)people.push({...p,d})
    }
    const maxCars=this.detail===0?6:this.detail===1?14:22,maxPeople=12+maxCars*2
    for(const row of this.city.active.values()){
      if(row.level>1)continue
      const tile=row.tile
      for(const path of tile.paths){
        const l=lane(path)
        if(l.total<13)continue
        const n=Math.max(1,Math.floor(l.total/32))
        for(let i=0;i<n;++i){
          const id=l.id+i*3811
          if(rand(id+1)>density*.97)continue
          const bike=l.total>75&&rand(id+42)>.84
          const speed=bike?3.7:1.04+rand(id)*.52
          const a=mod(when*speed+l.total*(rand(l.id)+i/n)*2,2*l.total)
          const u=a>l.total?2*l.total-a:a
          const p=pose(l,u,a>l.total),d=close(p,pos,fwd,94)
          if(d===false||nearTrack(p,corridors))continue
          const s=this.city.ground.surface(p.x,p.z,p.y)
          if(s.blocked||Math.abs(s.y-p.y)>.52||s.id===13)continue
          people.push({...p,y:s.y,id,speed,pose:bike?'cycle':'walk',d})
        }
      }
      for(const path of tile.roads){
        const l=lane(path)
        if(l.total<23)continue
        const n=Math.max(1,Math.round(l.total/92))
        for(let i=0;i<n;i++){
          const id=l.id+13533*i
          if(rand(id)>density)continue
          const speed=6.9+rand(l.id+1)*2.1
          const u=mod(when*speed+l.total*(rand(l.id+21)+i/n),l.total)
          const p=pose(l,u,false),d=close(p,pos,fwd,154)
          if(d===false||nearTrack(p,corridors,3.3))continue
          const type=rand(id+581)>.87?'van':'car'
          if(cars.some(c=>(p.x-c.x)**2+(p.z-c.z)**2<32))continue
          cars.push({...p,id,speed,braking:false,type,d})
        }
      }
      if(row.level===0){
        for(const [type,x,y,z,yaw,,id] of tile.props){
          if(type!=='seat')continue
          const n=parseInt(String(id).slice(1))|0
          if(rand(n)>.25*density)continue
          const d=close({x,z},pos,fwd,61)
          if(d)people.push({id:n,d,x,y,z,yaw:Math.atan2(Math.sin(yaw),-Math.cos(yaw)),pose:'sit',speed:0})
        }
      }
    }
    this.people=people.sort((a,b)=>a.d-b.d).slice(0,maxPeople)
    if(game.walker&&game.mode==='walk'&&game.view==='follow'&&game.showAvatar!==false){
      const p=game.walker
      this.people.push({id:98231,x:p.x,y:p.y,z:p.z,yaw:-p.bearing,pose:game.pace>.08?'walk':'stand',speed:game.pace,d:0})
    }
    this.cars=cars.sort((a,b)=>a.d-b.d).slice(0,maxCars)
    this.life.update({time:when,night:ctx.night,season:ctx.season,people:this.people,cars:this.cars})
  }
}
