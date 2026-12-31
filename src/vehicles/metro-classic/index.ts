import * as T from 'three'
import type {Work} from '../../core/works.js'
import {batch,type Batch} from '../artic/geometry.js'
import {stockGeometry,type ClassicStock} from '../metro-stock.js'
import {printSide,type Materials} from '../m300/finishes.js'
import {cabPartition,doorMotion} from '../m300/model.js'
import {sides,orange,rubber,chrome,face,underframe,windowPane,markings} from './body.js'
import {saloon,cab} from './interior.js'
import {letIn,type Opening} from '../saloon/sunlight.js'
import {dayIn,follows} from '../saloon/daylit.js'
import {leftBehind} from '../saloon/leftbehind.js'
import {insides,lined} from '../saloon/railroom.js'
import {notices} from '../metro-screens/notices.js'
import {fits,leaf,room} from './room.js'

function* slidingDoors(group:T.Group,materials:Materials,near:boolean,stock:ClassicStock,doors:number[],lights:Opening[]){
  const moving=new T.Group()
  group.add(moving)
  const kit=batch(moving,materials),{box}=kit,furnish=near&&follows(),inner=furnish?batch(moving,insides(fits[stock],notices(),materials.print)):undefined
  const modern=stock==='M200', {doorWidth,leafTravel}=stockGeometry(stock)
  const half=doorWidth/2,x=modern?1.572:1.542,y=modern?2.16:2.41,h=modern?1.57:1.04
  for(const side of sides)for(const centre of doors)for(const dir of sides){
    const z=centre+dir*half/2
    const slab=(a:number,b:number,u=z,w=half-.002)=>{
      box(orange,x*side,(a+b)/2,u,.039,b-a,w)
      if(near&&!inner)box(0xece7df,(x-.023)*side,(a+b)/2,u,.006,b-a,w-.008,'glow')
    }
    slab(1.11,y-h/2)
    slab(y+h/2,3.126)
    for(const s of sides)slab(y-h/2,y+h/2,z+s*(half-.048)/2,.046)
    const glass=windowPane(kit,side,z,half-.096,modern,near,true)
    lights.push(glass)
    if(inner)leaf(inner,stock,side,z,half-.01,glass)
    box(rubber,(x-.002)*side,2.117,centre+dir*.012,.058,2.023,.022)
    box(rubber,x*side,1.255,z,.048,.289,half+.006)
    if(near&&modern){
      const hub=(r:number,at:number,color:number)=>kit.rod(color,[side*(x+at),2.412,z],[side*(x+at+.006),2.412,z],r,'paint',12)
      hub(.079,.003,0xe95217)
      hub(.048,.009,0xffd66c)
    }
  }
  yield* kit.finishing()
  if(inner)yield* inner.finishing()
  yield
  return doorMotion(moving,doors,leafTravel,modern?.085:0)
}

function* sidesAndRoof(kit:Batch,doors:number[],i:number,near:boolean,modern:boolean,start:number,end:number,lights:Opening[]):Work{
  const {box,grid}=kit,centre=(start+end)/2,len=end-start
  const [first,mid,last]=doors,plain=near&&!follows()
  box(orange,0,3.637,centre,2.14,.086,len)
  box(orange,0,.963,centre,3.192,.229,len)
  for(const side of sides){
    yield
    grid(orange,9,2,(k,j)=>{
      const t=k*Math.PI/16
      return [side*(1.07+.53*Math.cos(t)),3.302+.378*Math.sin(t),j?end:start]
    })
    box(orange,side*1.544,3.215,centre,.104,.179,len)
    const panel=(a:number,b:number,y0=1.1,y1=3.126)=>{
      if(b<=a)return
      const y=(y0+y1)/2,z=(a+b)/2
      box(orange,side*1.58,y,z,.024,y1-y0,b-a)
      if(plain||near&&b<-8.6){
        box(modern?0xe5e7e4:0xfdf6ee,side*1.488,y,z,.023,y1-y0,b-a,'glow')
        if(y0===1.1){
          box(0x817e78,side*1.467,1.169,z,.024,.138,b-a-.008,'glow')
          box(modern?chrome:0xbdb9b6,side*1.457,y1-.05,z,.05,.058,b-a-.008,'glow')
        }
        if(y1===3.126)box(0x8c8780,side*1.475,3.029,z,.008,.009,b-a,'glow')
      }
      if(y0===1.1)box(0x222127,side*1.58,1.262,z,.032,.31,b-a)
    }
    // On the M100 a wide piece of wall stands between each door and the next window. `doorAt` tells which ends of the bay are doors.
    const bay=(a:number,b:number,n:number,doorAt:readonly [boolean,boolean]=[false,false],driver=false)=>{
      const h=driver?1.23:1.01,y=driver?2.46:2.41
      const gap=modern?.068:.34
      const [before,after]=doorAt.map(door=>driver?.246:modern?.224:door?.72:.2)
      const w=(b-a-before-after-gap*(n-1))/n
      panel(a,b,1.1,y-h/2)
      panel(a,b,y+h/2,3.126)
      panel(a,a+before,y-h/2,y+h/2)
      panel(b-after,b,y-h/2,y+h/2)
      for(let j=0;j<n;j++){
        const z=a+before+(gap+w)*j
        if(j)panel(z-gap,z,y-h/2,y+h/2)
        lights.push(windowPane(kit,side,z+w/2,w,modern,near,false,driver))
      }
    }
    bay(start,-8.65,1,undefined,true)
    bay(-8.65,first-.65,1,[false,true])
    bay(first+.65,mid-.65,3,[true,true])
    bay(mid+.65,last-.65,3,[true,true])
    bay(last+.65,end,1,[true,false])
    for(const z of doors){
      box(chrome,side*1.52,1.087,z,.16,.026,1.325)
      box(rubber,side*1.595,3.152,z,.01,.037,1.363)
      for(const dir of sides)box(rubber,side*1.583,2.113,z+dir*.665,.034,2.026,.038)
    }
    markings(kit,side,i,modern,first-1.33,near)
    if(!near)continue
    for(let n=0;n<12;n++){
      const z=start+1.225+1.592*n
      if(modern){
        for(let j=-3;j<=3;j++)box(0x652817,side*1.586,3.402,z+j*.142,.015,.075,.119)
      }else box(0xd13716,side*.881,3.68,z,.063,.029,1.56)
      box(0xd93812,side*.499,3.68,z,.026,.015,1.582)
    }
    if(modern)printSide(kit,side,3.012,(first+mid)/2,1.338,.214,[0,312/512,1,1],1.6)
    box(rubber,side*1.597,2.232,-8.65,.006,2.007,.014)
  }
  const span=modern?.771:1.592,x=1.592-span/2
  for(const side of sides){
    box(orange,side*x,2.219,end-.046,span,2.684,.1)
    if(plain)box(0xdbdad1,side*(x-.004),2.154,end-.104,span,2.111,.012,'glow')
  }
  if(modern)box(orange,0,3.364,end-.046,1.654,.36,.1)
  box(orange,0,3.597,end-.046,2.624,.135,.1)
  if(plain){
    box(0x2d2928,0,3.101,-8.486,1.367,.182,.123,'glow')
    kit.strip(0xffffff,[[-.642,3.018,-8.42],[.642,3.018,-8.42]],[[-.642,3.181,-8.42],[.642,3.181,-8.42]],'print',[0,.25,1,.50])
  }
}

export function* buildClassicCar(stock:ClassicStock,materials:Materials,near:boolean,i:number,doors:number[]){
  const body=new T.Group()
  const mirrored=i%2===0,car=mirrored?new T.Group():body
  if(mirrored){
    car.rotation.y=Math.PI
    body.add(car)
  }
  const local=mirrored?doors.map(z=>-z):doors.slice().reverse()
  const geometry=stockGeometry(stock),modern=stock==='M200'
  const front=modern?-10.85:-10.7,end=modern?10.55:10.70
  const kit=batch(car,materials),lights:Opening[]=[]
  yield* sidesAndRoof(kit,local,i,near,modern,front+(modern?.48:.35),end,lights)
  yield
  face(kit,modern,near,i,front)
  underframe(kit,geometry.bogie,near,front,modern?11:11.05,geometry.centres[3]-geometry.length/2)
  if(near){
    yield
    if(!follows())saloon(kit,stock,local,end-.11)
    yield
    cab(kit,stock,front)
  }
  yield* kit.finishing()
  const partition=near?cabPartition(car,materials,-1,geometry.cab,stock):undefined
  yield
  const open=yield* slidingDoors(car,materials,near,stock,local,lights)
  if(near){
    yield
    letIn(car,1.546,lights)
    if(follows()){
      const inner=new T.Group(),own=batch(inner,insides(fits[stock],notices(),materials.print))
      inner.name='Room'
      const {hall,look}=yield* room(own,stock,i,local,end-.11,lights.filter(o=>o.left>-8.6))
      yield* own.finishing()
      leftBehind(inner,{paint:lined(fits[stock])},{from:-7.6,to:end-2,aside:.38,floor:1.104},(modern?200:100)+i)('')
      car.add(inner)
      yield* dayIn(car,hall,look)
    }
  }
  return {body,shell:car,partition,open:mirrored?(left:number,right:number)=>open(right,left):open}
}
