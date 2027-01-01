import {blackStone} from './vault.js'
import {across,along} from './station-frame.js'
import type {Cut} from './ground-cuts.js'
import {escalatorHeight,escalatorSpeed,escalatorSteps} from '../parts/escalator/index.js'
import type {Group} from 'three'
import {Batch,paint,xyz,type Point} from '../../render/mesh.js'
import {platformBoard} from './platform-boards.js'
import {end,entrances,run,type Run} from './airport-plan.js'
import {airportLifts} from './airport-lifts.js'
import {PAVILION,pavilion,enclose,type Walk} from './airport-halls.js'
import {HALL,LANES,LIFTS,OPEN,WELL,landingGlass,streetHall,tallShaft} from './aviapolis-access.js'
import type {AviapolisPrint} from './aviapolis-print.js'
import type {Print} from './lentoasema-print.js'
import {ROOFED,STAIN,furnishHall,gateSigns,highHall,passageCeiling,posterRow,posterWall,shaft,side,well,type Look} from './lentoasema-access.js'
import type {RingKit} from './ring-kit.js'
import {glowing,StationBatch} from './station-batch.js'

type Walker={x:number,y:number,z:number}
const steel=0x9babb0,light=glowing,ink=0x1c2023
const PASSAGE={half:5.8,height:5,glass:0x73949e}
const near=(x:number,z:number)=>x>470&&x<770&&z< -14750&&z> -15200||x>1180&&x<1330&&z< -15950&&z> -16450

/** Distance to the inside corner where two sides meet, r times the tangent of half the turn. */
const inset=(a:Run,b:Run,r:number)=>r*(a.tx*b.tz-a.tz*b.tx)/(1+a.tx*b.tx+a.tz*b.tz)

/** Escalators side by side: the way of each, and the distance between them. The first one on the left goes down. */
export interface Bank {pitch:number,lanes:readonly {r:number,way:-1|1}[]}
/** People have this much room to each side of the middle of a lane. */
const ROOM=.56
function* escalators(root:Group,m:Batch,p:Run,width:number,count:2|3){
  const pitch=width*2/count,lanes=Array.from({length:count},(_,i)=>({r:(i-(count-1)/2)*pitch,way:i?1 as const:-1 as const}))
  const model=yield* escalatorSteps({run:p.length,rise:p.rise,width:pitch*count,lanes:count,steps:1.08,quality:'light',skirt:'steel'})
  // Three lanes stand half a lane to one side of their own middle.
  model.group.position.set(...xyz(p,count===3?-pitch/2:0))
  model.group.rotation.y=Math.atan2(-p.tz,p.tx)
  root.add(model.group)
  // The frame under the steps. The ground gives way over it, and moving steps do not count.
  const corners=[0,1.1,p.length-1.1,p.length],under=(s:number,r:number):Point=>xyz(p,r,escalatorHeight(s,p.length,p.rise)-.42,s)
  for(let i=1;i<corners.length;i++){
    const [a,b]=[corners[i-1],corners[i]]
    m.quad(under(a,-width),under(a,width),under(b,width),under(b,-width),0x2f3335)
  }
  return {bank:{pitch,lanes} satisfies Bank,model}
}

/** The station at the airport or the one before it, with what its hall and ways out share. */
export type Place={terminal:true,kit:RingKit<Print>}|{terminal:false,kit:RingKit<AviapolisPrint>}

export function* airportAccess(root:Group,structures:Batch[],place:Place){
  const {terminal,kit}=place,lifts=yield* airportLifts(root,terminal),walks:Walk[]=[],cuts:Walk[]=[],walls:Walk[]=[],openings:Walk[]=[],furniture:StationBatch[]=[]
  const glass=paint({transparent:true,opacity:.35,depthWrite:false})
  // Darker glass around the halls in the street.
  const tinted=paint({transparent:true,opacity:.6,depthWrite:false})
  const animate:{p:Run,move:(time:number)=>void,dispose:()=>void}[]=[]
  yield
  /** The lane somebody stands in. */
  const laneAt=(w:Walk,r:number)=>w.bank?.lanes.find(l=>Math.abs(r-l.r)<=ROOM)
  for(const {platform,station,name,sv,hall,flights,street} of entrances){
    if((station==='Lentoasema')!==terminal)continue
    const m=new StationBatch(),avi=station==='Aviapolis'
    /** The sign that shows the way to this street, or back down to the trains. */
    const toStreet=(p:Run,s:number,h:number)=>place.terminal?place.kit.sign(m,p,s,0,h,2.9,.5,name==='Lentoasema'?'airport':'road','trains'):
      place.kit.sign(m,p,s,0,h,2.9,.5,name==='Aviabulevardi'?'north':'south','trains')
    const start=walks.length
    structures.push(m)
    furniture.push(m)
    const panes=new Batch(),shell=new Batch()
    if(!place.terminal)streetHall(root,m,shell,place.kit,flights[0],name)
    else if(name!=='Lentoasema'){
      pavilion(root,m,panes,flights.at(-1)!,name,street)
      furnishHall(m,place.kit,flights.at(-1)!)
    }
    function deck(axis:Run,left:number,right:number,look:Look='cast'){
      const w:Walk={axis,left,right,steps:false}
      walks.push(w)
      // Stone chips, and concrete, rock or metal at the sides.
      w.side=(q,outward,from,to)=>side(m,kit,look,q,outward,from,to)
      const at=(r:number,s:number):Point=>xyz(axis,r,axis.rise*s/axis.length,s)
      const places=[at(left,0),at(right,0),at(right,axis.length),at(left,axis.length)] as const
      const [a,b,c,d]=places.map(([x,,z])=>[x-axis.x,z-axis.z] as const)
      // Large tiles near the street, in one grid through every piece of floor there.
      const grid=([x,,z]:Point)=>[across(platform,x,z),along(platform,x,z)] as const
      if(axis.y>41)kit.tiles.sheet(places,[grid(places[0]),grid(places[1]),grid(places[2]),grid(places[3])])
      else kit.floor.sheet(places,[a,b,c,d])
      return w
    }
    function landing(p:Run,start:number,finish:number,left:number,right:number,top:boolean,look?:Look){
      const h=top?p.rise:0,s=top?p.length:0
      return deck(run(xyz(p,0,h,s+start),xyz(p,0,h,s+finish)),left,right,look)
    }
    yield
    for(const [i,p] of [platform,...flights].entries()){
      yield
      const width=name==='Tietotie'&&i>0?1.64:2.32
      const {bank,model}=yield* escalators(root,m,p,avi&&i?WELL-.01:width+.11,avi?LANES:2)
      const w:Walk={axis:p,left:-width,right:width,steps:true,bank}
      walks.push(w)
      animate.push({p,move:model.update,dispose:model.dispose})
      if(!place.terminal){
        if(i)tallShaft(m,panes,place.kit,p)
        else{
          well(m,panes,kit,p,width,STAIN.red,LANES)
          const way=name==='Aviabulevardi'?'north':'south'
          place.kit.sign(m,p,-.4,0,3.24,2.6,.45,way,way)
        }
      }else if(i)shaft(m,kit,p,width,i===1,i<flights.length?undefined:name==='Tietotie'?'well':'covered')
      else{
        well(m,panes,kit,p,width,STAIN.blue)
        gateSigns(m,place.kit,p,width,name==='Lentoasema')
      }
      if(i===0){
        // The hall gives way as far as the walls beside the steps.
        openings.push({...w,left:-width-.14,right:width+.14},landing(p,0,7.6,-4,4,true))
        kit.sign(m,p,p.length+.32,0,p.rise+2.95,2.6,.45,'trains','trains')
        const liftSide=name==='Aviabulevardi'||name==='Tietotie'?-1:1
        platformBoard(root,m,p,liftSide*3.86,3.2,1.6,'↕','Hissi','Hiss · Lift')
        if(avi){
          // Black stones to sit on, beside the escalators, clear of the ways to the lift and the hall.
          const from=p.length+1.2
          for(const [s,r] of [[0,0],[.95,.1],[1.9,0]] as const)blackStone(m,kit,{...p,y:p.y+p.rise},-liftSide*3.2+r,from+s)
          walls.push({axis:run(xyz(p,0,p.rise,from-.35),xyz(p,0,p.rise,from+2.25)),left:Math.min(-liftSide*3.55,-liftSide*2.75),right:Math.max(-liftSide*3.55,-liftSide*2.75),steps:false})
        }
      }else if(i===1){
        const look:Look=avi?'red':name==='Tietotie'?'rock':'cast',foot=landing(p,-8,0,-6,avi?7:6,false,look)
        highHall(m,kit,look,p,avi?WELL-.13:width,foot)
        if(avi){
          m.axis(p,4.7,3.2,0,4.72,1.08,.32,steel)
          m.axis(p,4.7,2.77,-.19,4.36,.095,.075,light)
          m.axis(p,2.49,1.36,0,.26,2.72,.23,steel)
        }
        toStreet(p,-.3,2.96)
      }
      if(i===flights.length){
        cuts.push({...w,axis:run(xyz(p,0,p.rise-14*p.rise/p.length,p.length-14),end(p)),right:avi?7:width})
        if(name!=='Lentoasema')cuts.push(landing(p,0,9,-7,7,true))
        if(avi){
          // The floor of the street hall around the well, and all that stops people there.
          const {back,front,left,right}=HALL,round=back-2.7
          cuts.push(landing(p,round,0,left,-WELL,true),landing(p,round,0,LIFTS,right,true),landing(p,round,-OPEN,-WELL,LIFTS,true),
            landing(p,0,front,LIFTS,right,true),landing(p,9,front,left,LIFTS,true))
          for(const [from,to,l,r] of [[-OPEN,-1,-WELL,LIFTS],[round,front,left-.2,left+.2],[round,front,right-.2,right+.2],
            [round-.2,round+.4,left,right],[front-.2,front+.2,left,-2.65],[front-.2,front+.2,2.65,right]])
            walls.push({axis:run(xyz(p,0,p.rise,p.length+from),xyz(p,0,p.rise,p.length+to)),left:l,right:r,steps:false})
        }
        if(name==='Tietotie'){
          // The floor of the glass hall goes round the well, and its parapets stop people.
          const open=(ROOFED+.1)*p.length/p.rise,r=width+.13
          cuts.push(landing(p,-1,2,6,11,true),landing(p,-25.9,0,-6.9,-r,true),landing(p,-25.9,0,r,6.9,true),landing(p,-25.9,-open,-r,r,true))
          for(const [from,to,l,q] of [[-open-.2,.05,-r-.15,-r+.12],[-open-.2,.05,r-.12,r+.15],[-open-.2,-open+.2,-r,r]])
            walls.push({axis:run(xyz(p,0,p.rise,p.length+from),xyz(p,0,p.rise,p.length+to)),left:l,right:q,steps:false})
          // The glass around the hall, open at the doors.
          const {left,right,back,front,door}=PAVILION
          for(const [from,to,l,q] of [[back,front,left-.12,left+.12],[back,-door,right-.12,right+.12],[door,front,right-.12,right+.12],
            [back-.12,back+.12,left,right],[front-.12,front+.12,left,right]])
            walls.push({axis:run(xyz(p,0,p.rise,p.length+from),xyz(p,0,p.rise,p.length+to)),left:l,right:q,steps:false})
        }
        if(name==='Lentoasema'){
          const entry=run(street[0],street[1]),q=run(street[1],street[2]),lobby=run(street[2],street[3])
          const {half,height,glass}=PASSAGE,jamb=width+.13
          // The lift stands in the outer corner. Take the landing all the way to the glass.
          cuts.push(landing(p,0,entry.length+half+.3,-7,7,true))
          for(const side of [-1,1]){
            m.solid.beam(xyz(p,side*jamb,p.rise+height/2,p.length),xyz(entry,side*half,height/2),.15,height,glass)
          }
          m.axis(p,0,p.rise+(height+ROOFED)/2,p.length,2*jamb,height-ROOFED,.16,glass)
          for(let s=1;s<q.length;s+=2.6){
            const h=s*q.rise/q.length
            m.axis(q,0,h+4.83,s,11.76,.14,.26,0xa97e59)
            for(const r of [-5.47,5.47]){
              // The crossbeams span the two turns, including the well above the escalators.
              if(s<inset(entry,q,r)||s>q.length-inset(q,lobby,r))continue
              m.solid.axis(q,r,h+2.42,s,.19,4.89,.19,steel)
            }
          }
          platformBoard(root,m,q,0,3.41,7,'↑','Terminaali','Terminal · Bussit')
          platformBoard(root,m,q,0,3.41,24,'↓','Junat','Tåg · Trains')
          m.solid.axis(lobby,0,2.52,-5.7,12,5.08,.24,0xb7aa93)
          m.axis(lobby,0,5.03,-2.86,12,.21,5.8,0xdbd6c6)
          m.axis(lobby,0,-.08,-2.86,12,.16,5.8,0xc4c3b9)
          for(let j=-11;j<=11;j++){
            m.axis(lobby,j*.5,2.49,-5.53,.1,4.99,.16,0x8e6947)
          }
          m.axis(lobby,0,2.56,-5.31,7.23,1.52,.26,0x1e2d41)
          platformBoard(root,m,lobby,0,2.56,-5.12,'←','Junat','Tåg · Trains')
          const door=run(street[3],street[4])
          for(const r of [-2.56,2.56])m.solid.axis(door,r,1.71,0,.24,3.42,.51,steel)
          m.axis(door,0,3.45,0,5.34,.26,.56,steel)
          // The glass front of the terminal on both sides of the door, under a broad wooden eave.
          for(const side of [-1,1]){
            m.solid.axis(door,side*6.6,2.62,.2,7.6,4.6,.3,0x35505e)
            m.axis(door,side*6.6,.16,.24,7.7,.32,.4,0x5c6166)
            for(let j=0;j<=5;j++)m.axis(door,side*(2.86+j*1.5),2.5,.38,.09,4.85,.12,0xc9cdcd)
            for(const h of [2.4,3.7])m.axis(door,side*6.6,h,.37,7.6,.06,.08,0xc9cdcd)
            for(const h of [2.4,4.9])m.axis(door,side*6.6,h-.1,.4,7.4,.05,.05,light)
          }
          m.axis(door,0,5.08,1.7,21.6,.16,4.2,0xc3b194)
          for(let j=-10;j<=10;j++)m.axis(door,j*1.04,4.94,1.7,.12,.14,4.1,0xa97e59)
          m.axis(door,0,5.12,3.82,21.7,.3,.1,0xe4e6e4)
          platformBoard(root,m,door,0,3.87,.36,'J','Terminaali','Terminal · Junat')
        }
      }else if(i>0){
        const next=flights[i],r=across(p,next.x,next.z)
        landing(p,0,5,Math.min(0,r)-width,Math.max(0,r)+width,true)
        if(name==='Lentoasema')posterRow(kit,m,{...p,y:p.y+p.rise},p.length+4.92,r/2,4)
      }
    }
    yield
    for(const [j,points] of [hall,street].entries()){
      const outside=j===1,half=outside?PASSAGE.half:3.3
      for(let i=1;i<points.length;i++){
        yield
        const p=run(points[i-1],points[i]),len=p.length
        const long=len>(avi?18:25),look:Look=long?name==='Lentoasema'?'pierced':'rock':'cast'
        const w=deck(p,-half,half,look)
        // At Aviapolis rock lines the right side only, with concrete across from it.
        if(avi&&look==='rock')w.side=(q,outward,from,to)=>{
          const [x,,z]=xyz(q,0,0,(from+to)/2)
          side(m,kit,across(p,x,z)>half-.5?'rock':'cast',q,outward,from,to,4.7)
        }
        if(!outside){
          w.ceiling=false
          // It ends where the high hall before the escalators begins.
          const first=flights[0],enters=(q:Run)=>i<points.length-1?q.length:Array.from({length:Math.ceil(q.length*4)},(_,k)=>k/4).find(s=>{
            const [x,,z]=xyz(q,0,0,s),a=along(first,x,z),b=across(first,x,z)
            return a>-8&&a<0&&b>-6&&b<6
          })??q.length
          const into=enters(p)
          passageCeiling(m,p,half,3.45,into)
          // Each of its walls ends where that wall gets there.
          const wall=w.side
          if(into<len)w.side=(q,outward,from,to)=>{
            const last=Math.min(to,enters(q)+.25)
            if(last>from+.05)wall?.(q,outward,from,last)
          }
          // People on the platform see the way out from below.
          if(i<4)m.beam(xyz(p,0,-.2),xyz(p,0,-.2,into),half*2+3.4,.3,0x6d7173)
          if(look==='rock')m.stripe(p,{...p,x:xyz(p,0,0,into)[0],z:xyz(p,0,0,into)[2]},-half-1.6,half+1.6,4.66,0x26282a)
          else m.stripe(p,{...p,x:xyz(p,0,0,into)[0],z:xyz(p,0,0,into)[2]},-half,half,3.62,0x26282a)
          if(look==='pierced')posterWall(kit,m,p,half,1)
          if(avi&&long){
            posterWall(kit,m,p,half,-1,false)
            // A dark strip beside the concrete, and the green line in the floor that leads the way.
            m.beam(xyz(p,-half+.3,.004,.3),xyz(p,-half+.3,.004,into),.6,.012,0x3a3c3e)
            m.beam(xyz(p,.35,.004,.3),xyz(p,.35,.004,into),.03,.012,0x4f9a63)
          }
        }
        // Rock needs more room than the way beside it.
        if(!outside)openings.push(look==='rock'?{...w,left:avi?-half:-half-1.7,right:half+1.7}:w)
        else cuts.push(w)
        if(i>1)landing(p,-1.7,.1,-half,half,false)
        if(outside&&(i===points.length-1||name!=='Lentoasema'))continue
        if(!outside){
          if(len>12)toStreet(p,len*.52,2.98)
          continue
        }
        const h=PASSAGE.height
        if(i===1)m.axis(p,0,h+.04,(len+half)/2,half*2+.44,.22,len+half+.7,0xdbd6c6)
        else m.beam(xyz(p,0,h),xyz(p,0,p.rise+h,len),half*2+.44,.22,0xdbd6c6)
        for(const side of [-1,1]){
          const r=side*half
          m.beam(xyz(p,r*.63,h-.15),xyz(p,r*.63,p.rise+h-.15,len),.14,.08,light)
          // Join the panels at each corner. On the outside of a turn they extend past the centre line.
          const a=i===1?0:inset(run(points[i-2],points[i-1]),p,r)
          const b=i===points.length-2?len:len-inset(p,run(points[i],points[i+1]),r)
          const at=(s:number,r:number,y:number)=>xyz(p,r,y+p.rise*s/len,s)
          m.solid.beam(at(a,r,h/2),at(b,r,h/2),.15,h,PASSAGE.glass)
          m.beam(at(a,r-side*.1,1),at(b,r-side*.1,1),.1,.18,0x287a8a)
          for(let s=Math.min(a,b);s<=Math.max(a,b);s+=1.75){
            m.axis(p,r,h/2+p.rise*s/len,s,.24,h,.095,ink)
          }
        }
        if(len>12)platformBoard(root,m,p,0,h-.65,len*.52,'↑',name,sv)
      }
    }
    const rooms=walks.slice(start)
    if(avi){
      // The lifts beside the long escalators have a way in too.
      rooms.push({axis:flights[0],left:WELL,right:LIFTS,steps:true})
      // The bank and its landing come first in the list.
      const landing=rooms[1],rest=rooms.filter(w=>w!==landing)
      landingGlass(m,panes,platform,(x,z)=>rest.some(({axis:q,left,right})=>{
        const s=along(q,x,z),r=across(q,x,z)
        return s>=-.05&&s<=q.length+.05&&r>left-.05&&r<right+.05
      }))
    }
    enclose(m,rooms,avi)
    panes.add(root,glass,name)
    shell.add(root,tinted,name+' · lasit')
  }
  function find(x:number,z:number,y:number){
    if(!near(x,z)||!Number.isFinite(y))return
    for(const w of walks){
      const {axis:p,left,right,steps}=w,r=across(p,x,z)
      if(r<left||r>right)continue
      const s=along(p,x,z)
      if(s< -.01||s>p.length+.01)continue
      const h=p.y+(w.bank?escalatorHeight(s,p.length,p.rise):s*p.rise/p.length)
      if(Math.abs(y-h)>.42)continue
      return {x,y:h,z,blocked:steps&&!laneAt(w,r),kind:steps?'escalator':'hall',object:w}
    }
  }
  /** Glass, parapets and the open well of a street hall. The steps and the lifts come first. */
  const stopped=(x:number,z:number,y:number)=>walls.some(({axis:p,left,right})=>{
    const r=across(p,x,z),s=along(p,x,z)
    return Math.abs(y-p.y)<2&&r>left&&r<right&&s>0&&s<p.length
  })
  function clip(list:Walk[]){
    let code=''
    for(const {axis:p,left,right} of list){
      code+=`{vec2 d=worldPos.xz-vec2(${p.x},${p.z}),t=vec2(${p.tx},${p.tz});
        float s=dot(d,t),r=dot(d,vec2(-t.y,t.x));
        if(abs(worldPos.y-(${p.y}+s*${(p.rise/p.length).toFixed(6)}+1.6))<2.1&&s> -0.02&&s<${(p.length+.02).toFixed(3)}&&r>${left.toFixed(3)}&&r<${right.toFixed(3)})discard;}`
    }
    return code
  }
  return {
    platforms:new Set(['w461307443','w388159322','w462109862','w388159323']),
    cuts:cuts.map(({axis,left,right}):Cut=>({p:axis,s:[-.02,axis.length+.02],r:[left,right]})),
    openings:clip(openings),
    surface(x:number,z:number,y:number){
      if(!near(x,z))return
      const h=lifts.contact([x,y,z],x,z)
      if(typeof h==='number')return {x,y:h,z,blocked:false,kind:'lift',object:lifts}
      return find(x,z,y)
    },
    contact(from:Point,x:number,z:number){
      if(!near(x,z))return
      const h=lifts.contact(from,x,z)
      if(h!==undefined)return h
      const hit=find(x,z,from[1])
      if(hit?.object.steps)return hit.blocked?false:hit.y
      if(stopped(x,z,from[1])||furniture.some(m=>m.solid.stops(from,x,z)))return false
      if(hit)return hit.y
    },
    lift:(p:Walker,apply=false)=>near(p.x,p.z)?lifts.lift(p,apply):undefined,
    canSave:(p:Walker)=>!near(p.x,p.z)||lifts.canSave(p),
    advance(p:Walker,dt:number){
      if(!near(p.x,p.z))return
      lifts.advance(p,dt)
      const hit=find(p.x,p.z,p.y)
      if(!hit?.object.steps||hit.blocked)return
      const a=hit.object.axis,s=along(a,p.x,p.z),step=(laneAt(hit.object,across(a,p.x,p.z))?.way??0)*escalatorSpeed(a.length,a.rise)*dt
      p.x+=a.tx*step;p.z+=a.tz*step
      p.y=a.y+escalatorHeight(Math.max(0,Math.min(a.length,s+step)),a.length,a.rise)
    },
    update(x:number,z:number,time:number){
      if(!near(x,z))return
      for(const {p,move} of animate)if(Math.hypot(x-p.x,z-p.z)<140)move(time)
    },
    dispose(){lifts.dispose();for(const {dispose} of animate)dispose();glass.dispose();tinted.dispose()}
  }
}
