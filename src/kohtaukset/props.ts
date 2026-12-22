import type {Matrix4} from 'three'
import {sides,transform,V,type Part} from '../life/kit.js'

/** A plain ten-litre bucket that hangs from the middle of its handle. */
export const bucketPart=(part:Part,count:number)=>part(count,({rod,tube})=>{
  rod(0x2f9e5b,new V(0,-.33,0),new V(0,-.09,0),.1,.14,14)
  rod(0x1f6f40,new V(0,-.1,0),new V(0,-.085,0),.128,.128,14)
  for(const s of [-1,1]){
    rod(0xb9c3ca,new V(s*.14,-.1,0),new V(s*.1,-.02,0),.006)
    rod(0xb9c3ca,new V(s*.1,-.02,0),new V(0,0,0),.006)
  }
  tube(0x2f9e5b,0,-.09,0,.14,.01,14)
})

export interface Plumage {body:number;back:number;tip:number;beak:number;legs:number;size:number}
export const pigeon:Plumage={body:0x8992aa,back:0x6f7a92,tip:0x39404f,beak:0xefaa60,legs:0xcb624b,size:1}
export const gull:Plumage={body:0xf6f7f5,back:0x9caab9,tip:0x23272d,beak:0xf2bd26,legs:0xd99585,size:1.75}
/** A bird that faces negative z. Wings fold at flap 0 and beat with the clock above it. */
export function bird(part:Part,{body,back,tip,beak,legs,size}:Plumage){
  const trunk=part(1,({ball,box})=>{
    for(const s of sides){
      box(legs,s*.03,.03,0,.012,.07,.012)
      box(legs,s*.03,.005,-.02,.03,.01,.05)
    }
    ball(body,0,.12,0,.07,.07,.13,.2)
    ball(back,0,.145,.03,.062,.052,.115,.2)
    box(tip,0,.105,.17,.07,.014,.1,.15)
    ball(body,0,.2,-.09,.036,.07,.04,-.25)
    ball(body,0,.26,-.105,.042,.04,.045)
    box(beak,0,.252,-.16,.018,.018,.05)
    for(const s of sides)ball(0x22262c,s*.036,.268,-.12,.007,.008,.007)
  })
  const wing=part(2,({box})=>{
    box(back,.1,0,0,.2,.014,.11)
    box(tip,.235,0,.015,.1,.012,.08,0,-.25)
  })
  return (parent:Matrix4,x:number,y:number,z:number,yaw:number,flap:number,clock:number,pitch=0)=>{
    const at=transform(transform(parent,x,y,z,0,yaw),0,0,0,pitch,0,0,size,size,size)
    trunk(at)
    for(const s of sides){
      const beat=flap*(.75*Math.sin(clock*22)+.15)
      if(flap>.02)wing(at,undefined,s*.045,.155,-.02,0,s<0?Math.PI:0,beat,Math.max(.4,flap),1,1)
      else wing(transform(at,s*.064,.15,-.07,0,-1.5+s*.05),undefined,0,0,0,-s*1.2,0,-.1,.85,1,1)
    }
  }
}
