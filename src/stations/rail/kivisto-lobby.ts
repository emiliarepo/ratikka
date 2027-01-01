import {xyz,type Batch,type Point} from '../../render/mesh.js'
import {toned} from './lentoasema-finish.js'
import {LOBBY,type KivistoEntry} from './kivisto-plan.js'
import type {KivistoPrint} from './kivisto-print.js'
import type {RingKit} from './ring-kit.js'
import type {StationBatch} from './station-batch.js'

/** Metres of low ceiling beyond the lifts. */
export const PAST=3.6
/** Distance from the stair axis to the upstand at either side of the low ceiling. */
export const RIM=3.25
/** The low ceiling around a way up. */
const LOW=5.78,WALL=2.78,DOOR=1.5
const steel=0xb4b8b8,granite=0x5f5a54
/** Above this the walls also get the light of the day. */
export const DAY=6.3

/** Around the foot of a way up: a glass lobby with open doors, bare concrete beside the escalators, and dark glass along the platform. */
export function* kivistoLobby(m:StationBatch,panes:Batch,kit:RingKit<KivistoPrint>,p:KivistoEntry,sign:KivistoPrint){
  const at=(r:number,s:number,h=0):Point=>xyz(p,r,h,s)
  const back=p.lift-1.36,{cast,print}=kit
  const wall=(r:number,a:number,b:number,low:number,high:number,ink:number,light:(h:number)=>number)=>{
    for(let s=a;s<b-.01;s+=2.4){
      const e=Math.min(b,s+2.4)
      for(let h=low;h<high-.01;h+=2.4){
        const t=Math.min(high,h+2.4)
        cast.sheet([at(r,s,h),at(r,e,h),at(r,e,t),at(r,s,t)],[[s,h],[e,h],[e,t],[s,t]],ink,[light(h),light(h),light(t),light(t)])
      }
    }
  }
  for(const side of [-1,1]){
    m.solid.axis(p,side*WALL,LOW/2,back/2,.14,LOW,back,0x7c7d7c)
    // Bare concrete beside the stairs, brighter towards the daylight.
    wall(side*(WALL-.08),0,p.run+.4,0,DAY,0xf1f0ea,h=>.95+.09*h)
    // A pier at the foot, dark glass in steel frames on dark stone, and another pier before the lifts.
    const out=side*(WALL+.085)
    wall(out,0,.7,0,LOW,0xf0ece2,h=>1.25-.03*h)
    wall(out,back-1.5,back,0,LOW,0xf0ece2,h=>1.25-.03*h)
    for(let s=.7;s<back-1.51;s+=3.9){
      const e=Math.min(back-1.5,s+3.9),u=(e-s)/3.9
      const [a,b]=side>0?[e,s]:[s,e]
      print.sheet([at(out,a,.5),at(out,b,.5),at(out,b,LOW),at(out,a,LOW)],kit.printed('panes',0,u),toned(0xffffff,.8))
    }
    m.axis(p,side*(WALL+.1),.26,(back-.8)/2,.1,.52,back-2.2,granite)
    m.axis(p,side*(WALL+.13),.53,(back-.8)/2,.14,.04,back-2.2,steel)
    cast.sheet([at(side*(WALL-.07),0),at(side*(WALL+.085),0),at(side*(WALL+.085),0,LOW),at(side*(WALL-.07),0,LOW)],[[.1,0],[.3,0],[.3,LOW],[.1,LOW]],toned(0xf0ece2,1.15))
  }
  yield
  m.solid.axis(p,0,LOW/2,back-.07,2*WALL+.14,LOW,.14,0x7c7d7c)
  cast.sheet([at(-WALL-.08,back+.005),at(WALL+.08,back+.005),at(WALL+.08,back+.005,LOW),at(-WALL-.08,back+.005,LOW)],[[0,0],[5.72,0],[5.72,LOW],[0,LOW]],toned(0xf0ece2,1.2))

  // Glass in pale frames, with two leaves of a door that stand open.
  const frame=(r:number,s:number,h:number)=>m.solid.axis(p,r,h/2,s,.1,h,.1,steel)
  const pane=(a:readonly [number,number],b:readonly [number,number],low:number,high:number)=>
    panes.quad(at(...a,low),at(...b,low),at(...b,high),at(...a,high),0x9fb3b4)
  for(const side of [-1,1]){
    const r=side*WALL
    for(const [u,s] of [[r,-LOBBY],[r,-LOBBY/2],[r,-.06],[side*DOOR,-LOBBY]] as const)frame(u,s,LOW)
    for(const h of [.1,1.02,2.5,LOW-.06]){
      m.solid.axis(p,r,h,-LOBBY/2,.08,h<.2?.2:.09,LOBBY,steel)
      if(h<2.4)m.solid.axis(p,side*(WALL+DOOR)/2,h,-LOBBY,WALL-DOOR,h<.2?.2:.09,.08,steel)
    }
    pane([r,-LOBBY],[r,0],.2,LOW)
    pane([side*DOOR,-LOBBY],[r,-LOBBY],.2,2.5)
    pane([side*DOOR,-LOBBY+.09],[side*(WALL-.06),-LOBBY+.09],.06,2.42)
    for(const u of [DOOR+.03,WALL-.1])m.axis(p,side*u,1.24,-LOBBY+.09,.05,2.36,.05,0x8b9092)
  }
  for(const h of [2.52,LOW-.06])m.axis(p,0,h,-LOBBY,2*WALL,.14,.12,steel)
  for(const r of [-.9,.9])m.axis(p,r,(2.5+LOW)/2,-LOBBY,.06,LOW-2.5,.08,steel)
  pane([-WALL,-LOBBY],[WALL,-LOBBY],2.6,LOW)
  // The door header carries the sign. Two bands mark the fixed and sliding glass.
  for(const r of [-.9,.9])m.axis(p,r,2.95,-LOBBY-.055,.07,.45,.11,steel)
  for(const side of [-1,1])for(const h of [1.32,1.42]){
    m.axis(p,side*(WALL+DOOR)/2,h,-LOBBY+.09,WALL-DOOR-.1,.036,.012,0xe2e4df)
    m.axis(p,side*WALL,h,-LOBBY/2,.012,.036,LOBBY-.1,0xe2e4df)
  }
  kit.sign(m,p,-LOBBY-.12,0,2.95,2.9,.5,sign,'trains')
  m.names.push(at(0,-LOBBY,2.95))

  // Steel posts with a red or a green light tell which way an escalator runs.
  yield
  const rise=p.street-p.y
  for(const [s,h,way] of [[-1,0,-1],[p.run+1.3,rise,1]] as const)for(const side of [-1,1]){
    const r=side*.86,up=side===-way
    m.solid.whole(()=>{
      for(const t of [.45,.9])m.solid.beam(at(r,s,h+t),at(r,s-way*.8,h+t),.035,.035,0xa7abab)
      m.solid.post(at(r,s,h),.075,1.12,0xb9bcbc,.075,12)
      m.solid.axis(p,r+side*.09,h+1.04,s,.05,.12,.09,0xb3261e)
    })
    m.glow.axis(p,r,h+.96,s+way*.076,.07,.07,.012,up?0x3dff7a:0xff3a2c)
    m.solid.post(at(side*2.5,s,h),.075,.95,0xb9bcbc,.075,12)
  }

  // The low ceiling, open over the stairs, with an edge up to the ceiling of the hall.
  const end=p.lift+PAST,start=-LOBBY-1.5,pale=toned(0xd5d2ca,1.7),edge=toned(0xd5d2ca,1.05)
  for(const side of [-1,1]){
    m.axis(p,side*2.96,LOW+.08,(start+end)/2,.62,.16,end-start,pale)
    m.axis(p,side*RIM,LOW+.42,(start+end)/2,.06,.84,end-start,edge)
  }
  // Concrete fills the space beside the two lifts, up to the floor of the hall.
  for(const side of [-1,1])m.axis(p,side*2.85,(LOW+.17+rise)/2,p.lift,.7,rise-LOW-.17,2.62,0xa5a29b)
  m.axis(p,0,LOW+.08,(start-.1)/2,5.32,.16,-start-.1,pale)
  m.axis(p,0,LOW+.08,p.lift+(1.3+PAST)/2,5.32,.16,PAST-1.3,pale)
  for(const s of [start,end])m.axis(p,0,LOW+.42,s,2*RIM+.06,.84,.06,edge)
  for(const s of [-LOBBY/2,p.lift+PAST-1])for(const r of [-1.2,1.2])m.glow.axis(p,r,LOW-.012,s,.34,.03,.34,0xfff6e4)
  m.lamp(at(0,-LOBBY/2,LOW-.3),9,45)
  m.lamp(at(0,p.lift+2.4,LOW-.3),9,45)
  kit.sign(m,p,p.lift+2,0,3,1.7,.334,sign,'lifts')
  m.beam(at(0,p.lift+2,3.2),at(0,p.lift+2,LOW),.05,.05,0x4b5154)
}
