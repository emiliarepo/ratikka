import {Matrix4} from 'three'
import {dice} from './body/dice.js'
import {ageOf} from './body/look.js'
import {mannerOf} from './body/manner.js'
import {pi,sides,transform,V,type Part} from './kit.js'
import {prams} from './pram.js'

/** What somebody walks with, or sits in. */
export type Aid='stick'|'pram'|'chair'
/** Most people have none. Wheels only suit those whose whole way is flat ground. */
export function aidOf(id:number,wheels:boolean):Aid|undefined{
  const age=ageOf(id),roll=dice(id,4)()
  if(age>=72)return roll<.4?'stick':undefined
  if(!wheels)return
  if(roll>.986)return 'chair'
  if(age>=23&&age<46&&roll<.07)return 'pram'
}
/** The first of many ids that belongs to somebody with this pram or wheelchair. */
export function owner(aid:'pram'|'chair',from:number){
  let id=from
  while(aidOf(id,true)!==aid)id++
  return id
}
/** How fast somebody walks next to an ordinary adult. */
export const paceOf=(id:number)=>{const age=ageOf(id);return (age>=72?.78:age>=64?.9:age<10?.9:1)*mannerOf(id,age).pace}

/** Metres from the person to the handle of a pram, and its height. */
export const HANDLE=[.17,1.0,-.44] as const
/** The hand rim of a wheelchair: how far out, the height of the hub, how far back, and its radius. */
export const RIM=[.285,.305,.02,.265] as const

const black=0x24272a,alloy=0xa9aeb0

export function aids(part:Part){
  const stick=part(12,({rod})=>{
    // One metre from the tip up to the hand, scaled to its owner.
    rod(undefined,new V(0,.03,0),new V(0,.98,0),.0105,.0125,8)
    rod(black,new V(0,0,0),new V(0,.045,0),.016,.013,8)
    rod(0x33261d,new V(0,.985,.045),new V(0,1,-.075),.0145,.0125,8)
  })
  const wheel=part(24,({tube,rod})=>{
    // Radius one, turned about the axle.
    tube(black,0,0,0,.93,.07,18)
    for(let i=0;i<6;i++){const a=i*2*pi/6;rod(alloy,new V(),new V(0,.9*Math.sin(a),.9*Math.cos(a)),.022,.022,3)}
    rod(black,new V(-.12,0,0),new V(.12,0,0),.13,.13,6)
  })
  const chair=part(4,({rod,box,ball})=>{
    // Seat and back
    box(0x2a2d31,0,.468,-.13,.39,.045,.42)
    box(0x2a2d31,0,.66,.125,.37,.34,.035,.13)
    for(const s of sides){
      rod(undefined,new V(s*.2,.45,-.36),new V(s*.2,.45,.1),.014)
      rod(undefined,new V(s*.2,.45,.09),new V(s*.2,.86,.165),.014)
      rod(black,new V(s*.2,.865,.16),new V(s*.2,.865,.26),.017)
      rod(undefined,new V(s*.2,.45,-.36),new V(s*.16,.08,-.47),.014)
      rod(undefined,new V(s*.2,.45,.02),new V(s*.2,.305,.02),.014)
      rod(undefined,new V(s*.2,.4,-.26),new V(s*.2,.16,-.3),.012)
      box(black,s*.236,.545,-.05,.012,.16,.34)
      ball(alloy,s*.2,.16,-.3,.022,.03,.022)
    }
    rod(alloy,new V(-.24,.305,.02),new V(.24,.305,.02),.016)
    box(black,0,.075,-.54,.34,.014,.2,.12)
  })
  const at=new Matrix4(),up=new V()
  let pram:ReturnType<typeof prams>|undefined
  return {
    /** From the tip on the floor to the hand, in metres in the person's frame. */
    stick(base:Matrix4,id:number,tip:readonly [number,number,number],hand:readonly [number,number,number]){
      up.set(hand[0]-tip[0],hand[1]-tip[1],hand[2]-tip[2])
      const long=up.length()
      transform(null,tip[0],tip[1],tip[2],Math.atan2(up.z,up.y),0,-Math.asin(up.x/long),1,long,1,at)
      stick(at.premultiply(base),[0x4a3424,0x2a2a2c,0x7a5535,0x8b8f92][Math.floor(dice(id,5)()*4)])
    },
    pram(...load:Parameters<ReturnType<typeof prams>>){(pram??=prams(part,wheel))(...load)},
    chair(base:Matrix4,id:number,distance:number){
      chair(base,[0x31373d,0x8c2f35,0x2f5478,0x9aa0a3][Math.floor(dice(id,5)()*4)])
      for(const s of sides){
        // The top of the wheels leans in a little.
        wheel(base,undefined,s*.262,.305,.02,-distance/.305,0,s*.05,.16,.305,.305)
        wheel(base,undefined,s*.2,.07,-.3,-distance/.07,0,0,.24,.07,.07)
      }
    },
  }
}
