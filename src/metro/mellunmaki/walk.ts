import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {MappedStationWalk} from '../journey.js'
import {apron,inHall,inLift,onSteps,type Plan} from './plan.js'
import type {Point} from '../stations/frame.js'

export function stationWalk({banks,world,local,oy,length,half,start:west,finish:east}:Plan){
  const [ox,,oz]=world([0,0,0]),[ex,,ez]=world([1,0,0])
  const lifts=banks.map(bank=>({bank,y:0,target:0}))
  const cabin=([x,,z]:Point)=>lifts.find(({bank})=>inLift(bank,x,z))
  function update(dt:number){
    for(const lift of lifts){
      const d=lift.target-lift.y
      lift.y+=Math.sign(d)*Math.min(Math.abs(d),1.45*dt)
    }
  }
  function support(x:number,y:number,z:number){
    for(const lift of lifts){
      const {bank:b}=lift
      if(inLift(b,x,z))return Math.abs(lift.y-y)<.12?lift.y:undefined
      if(onSteps(b,x,z)){
        const along=(x-b.x)*b.sign
        const level=b.lanes>=2||b.lanes===1&&z<1.04?escalatorHeight(along,b.run,b.h):b.h*along/b.run
        if(Math.abs(level-y)<.32)return level
        if(b.h<0&&Math.abs(y)<.32||b.h>0&&Math.abs(y-b.h)<.32)return
      }
      if(Math.abs(y-b.h)<.32&&(inHall(b,x,z)||b.doors.some(d=>apron(d,x,z))))return b.h
    }
    if(Math.abs(y)<.32){
      if(x>=.28&&x<=length-.28&&Math.abs(z)<half-.26)return 0
      if(x>=west+.25&&x<=east-.25&&Math.abs(z)<2.5)return 0
    }
  }
  const walk:MappedStationWalk={
    contains(at){
      const [x,,z]=local(at)
      return west<0&&x<1&&x>west&&Math.abs(z)<2.75||east>length&&x>length-1&&x<east&&Math.abs(z)<2.75||
        banks.some(b=>inHall(b,x,z)||b.doors.some(d=>apron(d,x,z)))
    },
    blocksNativePlatformAt(at){
      const [x,,z]=local(at)
      return banks.some(b=>inLift(b,x,z)||onSteps(b,x,z))
    },
    contact:{
      floor(from,x,z){
        const [u,y,v]=local([x,from[1],z])
        const level=support(u,y,v)
        return level===undefined?undefined:level+oy
      },
      obstructed(from,to){
        const a=local(from),b=local(to),start=cabin(a),end=cabin(b)
        if(start!==end){
          const car=start??end!
          if(car.target!==car.y||Math.abs((start?b:a)[2]+1.35)>.68)return true
        }
        for(const bank of banks){
          // Kontula's side doors have jambs at ±1.65 m and glazing out to ±3.2 m.
          if(Math.abs(b[1]-bank.h)<.32&&bank.doors.some(d=>d.side&&
            Math.abs(b[2]-d.v)<.28&&Math.abs(b[0]-d.u)>1.36&&Math.abs(b[0]-d.u)<3.42))return true
          if(onSteps(bank,a[0],a[2])!==onSteps(bank,b[0],b[2])&&
            Math.min(Math.abs(b[0]-bank.x),Math.abs(b[0]-bank.end))>.28&&
            Math.abs(b[1]-bank.h)>.15&&Math.abs(b[1])>.15)return true
        }
        return false
      },
      carry(at){
        const [x,y,z]=local(at)
        const b=banks.find(b=>b.lanes&&onSteps(b,x,z))
        if(!b||b.lanes===1&&z>=1.04)return
        const along=(x-b.x)*b.sign
        if(Math.abs(escalatorHeight(along,b.run,b.h)-y)>.12)return
        const dir=b.lanes===3?(z>.65?1:-1):b.lanes===2?(z<1.04?-1:1):b.sign
        const speed=dir*escalatorSpeed(b.run,b.h)
        return {x:(ex-ox)*speed,z:(ez-oz)*speed}
      },
      advanceSupport(at,dt){
        const p=local(at),car=cabin(p)
        if(car&&Math.abs(car.y-p[1])<.12){
          update(dt)
          return oy+car.y
        }
        update(dt)
      },
      interaction(at,apply){
        const p=local(at),inside=cabin(p)
        const car=inside??lifts.find(({bank:b})=>Math.abs(p[0]-b.lift)<2.35&&Math.abs(p[2]+1.35)<.8)
        if(!car)return
        const {bank:b}=car
        if(car.y!==car.target)return {hint:'Hissi liikkuu'}
        const floor=Math.abs(p[1])<.12?0:b.h
        if(!inside&&car.y===floor)return {hint:'Astu hissiin'}
        const target=inside?(floor===0?b.h:0):floor
        if(apply)car.target=target
        return {label:inside?target===0?'Laituri':'Ulos '+b.labels:'Kutsu hissi',handled:apply}
      },
      canSave:at=>!cabin(local(at)),
    },
  }
  return {walk,lifts}
}
