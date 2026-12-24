import {Group} from 'three'
import {paint} from '../../parts/platforms/finishes.js'
import {signSymbol} from '../../parts/platforms/symbols.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import {railFrontage} from '../../../town/landmarks/asema/hall-frontage.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

type Quality='light'|'high'
export type RailHallSocket={point:Point; east:readonly [number,number]}
export const railwayWell:Readonly<Record<'halfWidth'|'foot'|'rim'|'head',number>>={halfWidth:3.6,foot:8.35,rim:14,head:19.75}
// The stairs start on the floor of the railway station's own hall, which src/stations/rail/central-hall.ts draws.
const {halfWidth:safeWidth,foot,rim,head}=railwayWell,run=head-foot,rise=railFrontage.floor+.8
/** How far the landing reaches past the stair head. Street and Metro hand walkers over on it. */
const landing=1.1,sill=.32
/** Photographs show the stairs in the middle and one escalator on each side: down in the west, up in the east. */
const BELT={at:2.76,width:1.62,half:.67},STAIR=1.93
// A source-fit *internal* door profile: HSL J is the railway building's
// main hall, not an exterior Metro opening. The station's accessibility
// page reserves step-free Metro access for the separate Asema-aukio lift.
export function railwayHallFrame(socket:RailHallSocket){
  const {point:[x,y,z],east:[u,v]}=socket
  const world=([s,h,d]:Point):Point=>[x+u*d+v*s,y+h,z+v*d-u*s]
  const local=([p,h,q]:Point):Point=>[(p-x)*v-(q-z)*u,h-y,(p-x)*u+(q-z)*v]
  return {world,local}
}
export const railwayHallJWalk=[
  [head+.7,rise,0],[head,rise,0],[foot-.42,0,0],[.50,0,0],
] as const
/** The ways down from the hall: the western escalator, and the stairs with the eastern one. Each carries the name of
 * the main street door behind it. */
export function railwayStairDoors(socket:RailHallSocket){
  const {world}=railwayHallFrame(socket),[u,v]=socket.east
  return railFrontage.leaves.map(({id,side})=>{
    const [d,halfWidth]=side==='west'?[-BELT.at,.94]:[.94,BELT.at]
    return {id,side,threshold:{point:world([head+sill,rise,d]),outward:[v,-u] as const,halfWidth},start:world([head+3.4,rise,d])}
  })
}

export function createRailwayHallJ(socket:RailHallSocket,quality:Quality){
  const group=new Group(),{world,local}=railwayHallFrame(socket),g=new Batch(world)
  group.name='Rautatientori · J Railway Station internal hall and bronze stair well'
  const stone=0x8e8e88,plaster=0xd2c1a6,granite=0xa28c80,dark=0x3e3934
  const belts=([-1,1] as const).map(side=>{
    const belt=createEscalator({run,rise,width:BELT.width,lanes:1,singleDirection:side,quality,skirt:'bronze'})
    belt.group.position.set(...world([foot,0,side*BELT.at]))
    belt.group.rotation.y=Math.atan2(socket.east[0],socket.east[1])
    group.add(belt.group)
    return belt
  })
  const floor=(a:number,b:number,h:number,l=-safeWidth,r=safeWidth,c=stone)=>
    g.quad([a,h,l],[b,h,l],[b,h,r],[a,h,r],c)
  floor(0,foot+.008,0,-safeWidth,safeWidth,0xb9afa0)
  // Just under the stone of the hall, so that only its tread nosing shows. It starts below the last tread, without a slit.
  floor(head-.02,head+landing,rise-.004,-safeWidth-.1,safeWidth+.1)
  const gilding=typeof document==='undefined'?undefined:paint(512,256,c=>{
    const sheen=c.createLinearGradient(0,0,512,24)
    for(const [t,col] of [[0,'#805435'],[.11,'#aa7852'],[.21,'#946747'],[.39,'#dac097'],[.51,'#926641'],
      [.73,'#62432f'],[.88,'#b5865c'],[1,'#805435']] as const)sheen.addColorStop(t,col)
    c.fillStyle=sheen
    c.fillRect(0,0,512,256)
    for(let i=0;i<6200;i++){
      c.fillStyle=i%2?'#ffffff0d':'#3e2d2424'
      c.fillRect(512*(Math.sin(i*17.53)*.5+.5),i*37%256,1+i%48,1+i%3)
    }
  })
  const panels=new Batch(world,gilding)
  const steps=Math.ceil(rise/.172),tread=run/steps
  for(let i=0;i<steps;i++){
    const a=foot+i*tread,b=a+tread,y=(i+1)*rise/steps,old=y-rise/steps
    for(let j=0;j<4;j++){
      const d=-STAIR+STAIR*j/2,r=d+STAIR/2
      const light=.5+.51*i/steps
      g.quad([a,y,d],[a,y,r],[b,y,r],[b,y,d],0x76828c,[light,light*1.04,light*.67,light*.76])
      floor(a,b,y+.0005,d,d+.005,0x3f474e)
    }
    g.quad([a,old,-STAIR],[a,old,STAIR],[a,y,STAIR],[a,y,-STAIR],0x4b555e)
    floor(a,a+.024,y+.0008,-STAIR,STAIR,dark)
  }
  function parapet(a:number,b:number,length:number,cross=false){
    const p=(s:number,h:number,d:number):Point=>cross?[a+d,rise+h,b+s]:[a+s,rise+h,b+d]
    const strip=(s:number,h:number,w:number,y:number,d:number,tint:number)=>
      g.box(...p(s,h,0),cross?d:w,y,cross?w:d,tint)
    strip(length/2,0,length,.793,.211,0x352820)
    for(let i=0;i<5;i++){
      const y=i*.158
      strip(length/2,y+.15,length,.009,.221,0xb28e6b)
      for(const d of [-.109,.109])panels.quad(p(0,y,d),p(length,y,d),p(length,y+.15,d),p(0,y+.15,d),
        0xffffff,[.46,.63,1.14,1.29],2,.20,i*.20)
    }
    strip(length/2,.79,length,.025,.225,0xb49b77)
    const n=Math.ceil(length/.79)
    for(let i=0;i<=n;i++)strip(i*length/n,.81,.029,.127,.048,0xc0a37c)
    strip(length/2,.935,length+.053,.049,.128,0xb3874d)
    strip(length/2,.984,length+.053,.011,.133,0xf5c78c)
  }
  for(const k of [-1,1]){
    parapet(rim,k*safeWidth,head-rim)
  }
  parapet(rim,-safeWidth,2*safeWidth,true)
  const direction=typeof document==='undefined'?undefined:paint(1024,64,c=>{
    c.fillStyle='#15314e'
    c.fillRect(0,0,1024,64)
    signSymbol(c,'↓',282,0,64)
    signSymbol(c,'M',348,0,64)
    c.fillStyle='#f9f8ef'
    c.font='600 35px Manrope,Arial,sans-serif'
    c.fillText('Metro',432,45)
    c.font='400 31px Manrope,Arial,sans-serif'
    c.fillText('Asematunneli',560,43)
  })
  const strip=new Batch(world,direction)
  g.box(rim,rise-.243,0,.24,.247,2*safeWidth,0x15314e)
  strip.quad([rim+.123,rise-.237,1.84],[rim+.123,rise-.237,-1.84],
    [rim+.123,rise-.006,-1.84],[rim+.123,rise-.006,1.84],0xffffff)
  g.box(rim,rise-.31,0,.22,.322,2*safeWidth,stone)
  // A solid lower enclosure prevents the sky/outer city from leaking
  // through the bronze rim between the descending flights.
  floor(0,head,-.34,-safeWidth,safeWidth,0x685d50)
  for(const k of [-1,1]){
    g.quad([0,-.36,k*safeWidth],[rim,-.36,k*safeWidth],
      [rim,rise+.006,k*safeWidth],[0,2.64,k*safeWidth],granite,[.46,.57,.82,.72])
    g.quad([rim,-.36,k*safeWidth],[head,-.36,k*safeWidth],
      [head,rise+.006,k*safeWidth],[rim,rise+.006,k*safeWidth],granite,[.52,.57,.76,.83])
  }
  const roof=2.60
  const signs=concourseSigns(g,'Rautatientori','Järnvägstorget')
  const [x,y,z]=world([-.024,roof+.07,0])
  signs.face([x,z],[socket.east[1],-socket.east[0]],y,3.83,.43,['J','Päärautatieasema','Centralstationen','↑'])
  g.box(.024,roof,0,.084,.74,safeWidth*2,0x73665e)
  g.box(.02,roof+.043,0,.084,.481,3.91,0x232426)
  for(let i=0;i<52;i++){
    const a=i/52,b=(i+.64)/52,slab=(t:number,d:number):Point=>[t*rim,roof+(rise-.23-roof)*t-.009,d]
    g.quad(slab(a,-safeWidth),slab(b,-safeWidth),slab(b,safeWidth),slab(a,safeWidth),0x897c71,[.56,.91,.94,.58])
    if(i%5===3)for(const d of [-2,1.9])
      g.box(a*rim,slab(a,d)[1]-.061,d,.14,.064,2.52,0xfff3d9)
  }
  g.quad([0,roof,-safeWidth],[rim,rise-.23,-safeWidth],[rim,rise-.23,safeWidth],[0,roof,safeWidth],plaster)
  const dispose=g.finish(group),releasePanels=panels.finish(group),releaseStrip=strip.finish(group)
  const releaseSigns=signs.finish(group),probe=eastMeshProbe(group)
  const onBelt=(p:Point)=>{
    const [s,h,d]=local(p)
    return s>=foot&&s<=head&&Math.abs(Math.abs(d)-BELT.at)<BELT.half&&Math.abs(h-escalatorHeight(s-foot,run,rise))<.34
  }
  const contact:StationContact={
    floor(p,x,z){
      const pos:Point=[x,p[1],z]
      if(onBelt(pos)){
        const [s]=local(pos),h=socket.point[1]+escalatorHeight(s-foot,run,rise)
        if(Math.abs(h-p[1])<=.198)return h
      }
      return probe.contact(p,x,z,(p,x,z)=>{
        const [s,h,d]=local([x,p[1],z])
        if(s>=-.24&&s<=0&&Math.abs(h)<.17&&Math.abs(d)<safeWidth)return socket.point[1]
      })
    },
    obstructed(from,to){return probe.body(from,to,false)},
    carry(p){
      if(!onBelt(p))return
      const [s,,d]=local(p)
      if(s<foot+.4||s>head-.4)return
      const drift=escalatorSpeed(run,rise)*(d<0?-1:1)
      return {x:socket.east[1]*drift,z:-socket.east[0]*drift}
    },
  }
  function contains(p:Point){
    const [s,y,d]=local(p)
    // The belts start and end flat, so they leave the straight slope of the stairs by more than a step.
    return onBelt(p)||s>=0&&s<=head+landing&&Math.abs(d)<=safeWidth&&Math.abs(y-rise*Math.max(0,Math.min(1,(s-foot)/run)))<.31
  }
  return {group,contact,contains,renderedFloor:probe.renderedFloor,
    update(clock:number){for(const belt of belts)belt.update(clock);group.updateMatrixWorld(true)},
    dispose(){
      dispose();releasePanels();releaseStrip();releaseSigns();for(const belt of belts)belt.dispose()
      gilding?.dispose();direction?.dispose();group.removeFromParent();group.clear()
    }}
}
