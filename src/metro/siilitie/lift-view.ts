import {Group} from 'three'
import {Batch,type Point} from '../stations/frame.js'
import {siiliLiftCar} from './lift.js'
import {siiliWorld,type SiiliLevels} from './survey.js'

type Rect={start:number;end:number;left:number;right:number}
type Level='street'|'hall'
export type SiiliLiftFrame={y:number;doors:Record<Level,number>}
const c=siiliLiftCar
const x0=c.x-.92,x1=c.lowerThreshold,z0=c.z-.86,z1=c.upperThreshold
const shell=.085, doorHeight=2.24
const streetHalf=.53,hallHalf=.475,hallX=c.x-.075
const hole={start:x0,end:x1,left:z0,right:z1}

export function aroundSiiliLift({start:a,end:b,left:p,right:q}:Rect):Rect[]{
  const l=Math.max(a,hole.start),r=Math.min(b,hole.end)
  const v=Math.max(p,hole.left),w=Math.min(q,hole.right)
  if(l>=r||v>=w)return [{start:a,end:b,left:p,right:q}]
  return [[a,l,p,q],[r,b,p,q],[l,r,p,v],[l,r,w,q]].filter(([a,b,c,d])=>a<b&&c<d)
    .map(([start,end,left,right])=>({start,end,left,right}))
}

export const siiliLiftViewFootprint={...hole,streetHalf,hallHalf,hallX} as const

/** Both public thresholds are cut from the same shaft, at different levels. */
export function createSiiliLiftView(levels:SiiliLevels){
  const group=new Group(),cab=new Group(), fixed=new Batch((p)=>p), cleanups:(()=>void)[]=[]
  group.name='Siilitie lift B'
  const [x,,z]=siiliWorld([0,0,0]),[u,,v]=siiliWorld([1,0,0])
  group.position.set(x,0,z)
  group.rotation.y=Math.atan2(z-v,u-x)
  const y0=levels.b,y1=levels.platform, bottom=y0-.23,top=y1+c.ySpan+.23
  const mx=(x0+x1)/2,mz=(z0+z1)/2,dx=x1-x0,dz=z1-z0
  const stone=0x5e6567,back=0x535b5c,steel=0xa3a9a7,jamb=0x555f60
  const xwall=(x:number,y:number,t:number,l:number,r:number,col=stone)=>{
    if(r>l&&t>y)fixed.box(x,y,(l+r)/2,shell,t-y,r-l,col)
  }
  const zwall=(z:number,y:number,t:number,l:number,r:number,col=stone)=>{
    if(r>l&&t>y)fixed.box((l+r)/2,y,z,r-l,t-y,shell,col)
  }
  xwall(x0-shell*.5,bottom,top,z0-shell,z1+shell,back)
  zwall(z0-shell*.5,bottom,top,x0,x1+shell,back)
  xwall(x1+shell*.5,y0+doorHeight,top,z0,z1+shell)
  xwall(x1+shell*.5,bottom,y0,z0,z1+shell)
  xwall(x1+shell*.5,y0,y0+doorHeight,z0,c.z-streetHalf,jamb)
  xwall(x1+shell*.5,y0,y0+doorHeight,c.z+streetHalf,z1+shell,jamb)
  zwall(z1+shell*.5,bottom,y1,x0,x1)
  zwall(z1+shell*.5,y1+doorHeight,top,x0,x1)
  zwall(z1+shell*.5,y1,y1+doorHeight,x0,hallX-hallHalf,jamb)
  zwall(z1+shell*.5,y1,y1+doorHeight,hallX+hallHalf,x1,jamb)
  fixed.box(mx,top,mz,dx+2*shell,.12,dz+2*shell,back)
  // Brushed header and side frames stay OUTSIDE the body clearance.
  for(const s of [-1,1]){
    fixed.box(x1+.073,y0+.023,c.z+s*(streetHalf+.045),.145,2.30,.065,steel)
    fixed.box(hallX+s*(hallHalf+.045),y1+.023,z1+.073,.065,2.30,.145,steel)
  }
  // Front plates are deep enough to conceal the sliding leaves' pockets.
  // Neither pocket reduces the open aperture: its close edge is exactly
  // the measured frame/jamb boundary, outside the foot and body probes.
  for(const s of [-1,1]){
    const a=streetHalf+.012,b=streetHalf*2+.095
    fixed.box(x1+.096,y0+.018,c.z+s*(a+b)/2,.038,doorHeight+.11,b-a,0x828d8c)
    const p=hallHalf+.012,q=hallHalf*2+.095
    fixed.box(hallX+s*(p+q)/2,y1+.018,z1+.096,q-p,doorHeight+.11,.038,0x828d8c)
  }
  fixed.box(x1+.083,y0+doorHeight-.006,c.z,.165,.118,streetHalf*4+.19,steel)
  fixed.box(hallX,y1+doorHeight-.006,z1+.083,hallHalf*4+.19,.118,.165,steel)
  fixed.box(x1+.112,y0+1.018,c.z+.764,.043,.188,.132,jamb)
  fixed.box(hallX+.725,y1+1.018,z1+.111,.132,.188,.043,jamb)
  for(const [x,y,z,street] of [[x1+.137,y0+1.105,c.z+.764,true],[hallX+.725,y1+1.105,z1+.137,false]] as const){
    fixed.box(x,y,z,street?.014:.057,.065,street?.057:.014,0x9dbcad)
  }
  // Flush moving tray. Its top is the exact same datum used by the carried eye.
  const inside=new Batch((p)=>p)
  inside.box(mx,-.073,mz,dx,.073,dz,0x5f6462)
  inside.box(mx,c.ySpan,mz,dx,.081,dz,0xb5b7ac)
  inside.box(x0+.022,0,mz,.042,c.ySpan,dz,0x8c9391)
  inside.box(mx,0,z0+.021,dx,c.ySpan,.042,0x868f8e)
  inside.box(x0+.065,.81,mz,.041,.046,dz-.11,steel)
  inside.box(mx,.81,z0+.064,dx-.11,.046,.048,steel)
  for(const z of [mz-.49,mz+.49]){
    inside.box(mx,c.ySpan-.038,z,dx-.23,.035,.23,0x535960)
    inside.box(mx,c.ySpan-.043,z,dx-.27,.01,.17,0xffefd4)
  }
  for(const u of [.09,.78,1.94,2.38]){
    inside.box(x0+.046,u,mz,.007,.021,dz-.11,0x596668)
    inside.box(mx,u,z0+.045,dx-.1,.021,.009,0x596668)
  }
  inside.box(mx,1.027,z0+.056,dx-.29,1.024,.016,0x445556)
  inside.box(mx,1.053,z0+.07,dx-.337,.971,.017,0xadc2c4)
  inside.box(x1-.027,doorHeight,mz,.04,.22,dz,steel)
  inside.box(mx,doorHeight,z1-.027,dx,.22,.04,steel)
  inside.box(x0+.051,.44,mz+.32,.019,1.42,.34,0x697474)
  inside.box(x0+.064,1.39,mz+.32,.019,.116,.219,0x142a37)
  inside.box(x0+.077,1.429,mz+.32,.011,.039,.127,0x6ccbbc)
  for(const y of [.976,1.09,1.204]){
    inside.box(x0+.067,y,mz+.32,.023,.082,.084,0x353c3b)
    inside.box(x0+.086,y+.012,mz+.32,.016,.06,.058,y===.976?0xf9cb66:0xe8eced)
  }
  cleanups.push(inside.finish(cab),fixed.finish(group))
  group.add(cab)
  const leaves=([-1,1] as const).map(s=>{
    const street=new Group(),hall=new Group()
    for(const [which,g,half] of [['street',street,streetHalf],['hall',hall,hallHalf]] as const){
      const b=new Batch((p:Point)=>p)
      if(which==='street'){
        b.box(0,0,0,.057,doorHeight+.013,half+.01,0x909a98)
        b.box(.03,.16,0,.013,doorHeight-.31,half-.078,steel)
        b.box(.038,.64,0,.01,1.25,half-.245,0x98a39f)
      }else{
        b.box(0,0,0,half+.01,doorHeight+.013,.057,0x909a98)
        b.box(0,.16,.03,half-.078,doorHeight-.31,.013,steel)
        b.box(0,.64,.038,half-.197,1.25,.01,0x98a39f)
      }
      cleanups.push(b.finish(g))
      group.add(g)
    }
    const innerStreet=new Group(),innerHall=new Group()
    const low=new Batch((p)=>p),high=new Batch((p)=>p)
    low.box(0,0,0,.033,doorHeight,streetHalf,steel)
    low.box(-.021,.06,-s*.242,.009,doorHeight-.11,.029,jamb)
    high.box(0,0,0,hallHalf,doorHeight,.033,steel)
    high.box(-s*.212,.06,-.021,.029,doorHeight-.11,.009,jamb)
    cleanups.push(low.finish(innerStreet),high.finish(innerHall))
    cab.add(innerStreet,innerHall)
    return {s,street,hall,innerStreet,innerHall}
  })
  function update(p:SiiliLiftFrame){
    const l=p.doors.street,h=p.doors.hall
    if(![p.y,l,h].every(Number.isFinite)||p.y<y0-1e-8||p.y>y1+1e-8||
       l<0||l>1||h<0||h>1||l*h!==0||l>0&&Math.abs(p.y-y0)>1e-6||h>0&&Math.abs(p.y-y1)>1e-6)
      throw Error('Siilitie lift car and gate disagree')
    cab.position.y=p.y
    for(const {street,hall,innerStreet,innerHall,s} of leaves){
      // Leafs slide into the side jambs, not out into the public hall.
      street.position.set(x1+.04,y0+.008,c.z+s*(streetHalf*.5+(streetHalf+.055)*l))
      hall.position.set(hallX+s*(hallHalf*.5+(hallHalf+.055)*h),y1+.008,z1+.04)
      innerStreet.position.set(x1-.029,.009,street.position.z)
      innerHall.position.set(hall.position.x,.009,z1-.029)
    }
  }
  update({y:y0,doors:{street:1,hall:0}})
  return {group,cab,update,dispose(){group.removeFromParent();for(const f of cleanups)f();group.clear()}}
}
