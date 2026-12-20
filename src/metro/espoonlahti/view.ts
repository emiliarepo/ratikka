import {Group,ShapeUtils,Vector2} from 'three'
import {createEscalator,escalatorHeight} from '../escalator/index.js'
import {signPanels} from '../stations/finishes.js'
import {Batch,type Point} from '../stations/frame.js'
import {hallStrip,liftPair} from '../stations/wayfinding.js'
import type {HallFloor} from '../west/contact.js'
import {centre,depth,foot,hall,head,platform,rise,roof,run,square,transfer} from './plan.js'

const blue=0x2356a0,steel=0xa7adb3,light=0xfffdf1,white=0xe6e4de,dark=0x272d35

export function endView(west:boolean,floors:HallFloor[],lift:number,quality:'light'|'high'){
  const group=new Group(),s=west?1:-1
  const local=([u,y,w]:Point):Point=>[u,y,w*s]
  const solid=new Batch(local)
  const signs=signPanels<'lift'|'bank'|'C'>((c,kind,h)=>{
    if(kind==='lift')liftPair(c,h,'Espoonlahti','Esboviken')
    else hallStrip(c,0,h,'Espoonlahti','Esboviken',kind==='C'?'C':west?'C–F':'A–B',{lift:true})
  })
  for(const {plan,y,open} of floors){
    const at=(i:number,h=0):Point=>[plan[i][0],y+h,plan[i][1]]
    for(const [a,b,c] of ShapeUtils.triangulateShape(plan.map(p=>new Vector2(...p)),[])){
      solid.quad(at(a),at(b),at(c),at(c),0xd6d4ce)
      solid.quad(at(a,roof),at(b,roof),at(c,roof),at(c,roof),steel)
    }
    if(y===hall){
      const [u,w]=plan[5],[v,z]=plan[6]
      const end=west?56.75:54
      const bays=Math.ceil((end-(u+v)/2)/3)
      for(let j=0;j<bays;j++){
        const t=(j+.5)/bays
        solid.box((u+v)/2*(1-t)+end*t,y+roof-.09,(w+z)/2*(1-t)-10.5*t,.12,.06,3.8,light)
      }
    }
    for(let i=0;i<plan.length;i++){
      const [x,z]=plan[i],[u,v]=plan[(i+1)%plan.length]
      const length=Math.hypot(u-x,v-z)
      if(open.includes(i)){
        if(i===1||i===5)continue
        const localLift=length<3
        const a:Point=[x,y+2.6,z],b:Point=[u,y+2.6,v]
        solid.quad(a,b,[u,y+roof,v],[x,y+roof,z],dark)
        const side=y===hall?1:-1
        if(localLift)signs.face([x,y+2.81,z+side*.12],[u,y+2.81,v+side*.12],.46,y===hall?'C':'lift')
        else signs.face([x+side*.12,y+2.81,3+side*2*s],[u+side*.12,y+2.81,3-side*2*s],.6,'lift')
        continue
      }
      const n=Math.ceil(length/1.65)
      const point=(k:number,h:number):Point=>[x+(u-x)*k/n,y+h,z+(v-z)*k/n]
      for(let j=0;j<n;j++){
        solid.quad(point(j,0),point(j+1,0),point(j+1,roof),point(j,roof),j%2?white:0xe1dfd9,[.71,.71,1,1])
        const [a,,b]=point(j,0)
        solid.box(a,y,b,.018,roof,.018,steel)
      }
    }
  }
  // Back the gaps between the through cars and close both shaft sides.
  for(const w of [.86,3,5.14])solid.box(lift,platform,w,depth*2,rise+2.6,.12,steel)
  for(const [a,b,y] of [[0,lift-depth,platform],[lift+depth,59,hall]]){
    for(let u=a+1;u<b;u+=2){
      solid.box(u,y+roof-.09,3,.12,.06,4.2,light)
      solid.box(u,y+.002,3,.016,.002,4.35,0xa9a8a4)
    }
    solid.box((a+b)/2,y+.006,3,b-a,.003,.29,blue)
  }
  if(west){
    const guide=(u:number,w:number):Point=>[u,hall+.012,w]
    solid.quad(guide(56.35,3),guide(56.65,3),guide(56.65,-4.8),guide(56.35,-4.8),blue)
    solid.quad(guide(56.35,-4.8),guide(56.65,-4.8),guide(68.15,-25),guide(67.85,-25),blue)
    solid.quad(guide(67.85,-25),guide(68.15,-25),guide(68.15,-27.65),guide(67.85,-27.65),blue)
    for(const side of [-1,1])solid.box(transfer.u+side*1.095,hall,transfer.w,.11,square-hall+2.6,depth*2,steel)
    for(let i=0;i<12;i++){
      const u=56.5+i*1.055,w=-5-i*1.95
      solid.box(u,hall+roof-.09,w,3.8,.06,.12,light)
    }
  }
  for(const [u,y,side] of [[foot,platform,-1],[head,hall,1]]){
    solid.box(u,y+2.84,centre,.14,roof-2.84,5.6,dark)
    signs.face([u+side*.08,y+2.93,centre+side*s*2.7],[u+side*.08,y+2.93,centre-side*s*2.7],.78,'bank')
    solid.box(u+side*1.6,y+.003,centre,3.2,.004,.32,blue)
    for(const w of [-2.7,2.7])solid.box(u+side*1.6,y+roof-.09,centre+w,3.2,.06,.09,light)
  }
  // The three-lane escalator origin is midway between the first two lanes.
  const stairs=createEscalator({run,rise,width:5.4,lanes:3,skirt:'metal',quality})
  stairs.group.position.set(foot,platform,s*centre-.9)
  group.add(stairs.group)
  const count=Math.ceil(run/.5)
  for(let i=0;i<count;i++){
    const p=(j:number,w:number,h:number):Point=>{
      const d=j*run/count
      return [foot+d,platform+escalatorHeight(d,run,rise)+h,centre+w]
    }
    for(const side of [-1,1]){
      const v=side*2.8
      solid.quad(p(i,v,-.24),p(i+1,v,-.24),p(i+1,v,roof),p(i,v,roof),white,[.6,.6,1,1])
      solid.quad(p(i,v,roof-.09),p(i+1,v,roof-.09),p(i+1,v*.95,roof-.09),p(i,v*.95,roof-.09),light)
    }
    solid.quad(p(i,-2.8,-.24),p(i,2.8,-.24),p(i+1,2.8,-.24),p(i+1,-2.8,-.24),dark)
    for(let k=0;k<8;k++){
      const a=k*.7-2.8,b=a+.7
      solid.quad(p(i,a,roof),p(i,b,roof),p(i+1,b,roof),p(i+1,a,roof),k%2?steel:0xbfc4c8,
        i%2?[.85,.85,1,1]:[1,1,.85,.85])
    }
  }
  const release=[solid.finish(group),signs.finish(group,local),stairs.dispose]
  return {group,update:stairs.update,dispose(){group.removeFromParent();for(const free of release)free()}}
}
