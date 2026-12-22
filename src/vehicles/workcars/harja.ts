// "Römpelö": snow sweepers rebuilt by HKL in the 1960s from trams of the 1920s.
import * as T from 'three'
import {batch,type Batch} from '../artic/geometry.js'
import {collector} from '../artic/running.js'
import {pane} from '../valmet/panels.js'
import {black,dark,driver,numberPlate,roller,steel,stripes,yellow,type Build} from './parts.js'

type Triple=T.Vector3Tuple
const HALF=1.02,CORNER=2.95,NOSE=3.5,FACE=.55
const GREY=0x7c8887,WAIST=.98,SILL=1.72,HEAD=2.6,EAVES=2.86

function end(b:Batch,t:number,low:boolean){
  const row=(y:number,out=0):Triple[]=>[[-HALF-out,y,t*CORNER],[-FACE-out*.5,y,t*(NOSE+out)],
    [FACE+out*.5,y,t*(NOSE+out)],[HALF+out,y,t*CORNER]]
  b.strip(GREY,row(.68,.16),row(WAIST,.03))
  b.strip(yellow,row(WAIST,.01),row(SILL,.01))
  b.strip(yellow,row(HEAD,.01),row(EAVES,.01))
  b.strip(GREY,row(EAVES,.07),row(EAVES+.05,.07))
  pane(b,(u,y)=>[t*u,y,t*NOSE],FACE*2,SILL,HEAD,low,.05,.09,GREY)
  for(const s of [-1,1]){
    const flat=(f:number,y:number,out=0):Triple=>[s*(HALF+(FACE-HALF)*f)+s*out,y,t*(CORNER+(NOSE-CORNER)*f+out)]
    pane(b,(u,y)=>flat(.5-t*s*u/.72,y),.72,SILL,HEAD,low,.07,.09,GREY)
    stripes(b,(u,v)=>flat(u,WAIST+.03+v*(SILL-WAIST-.06),.018),4)
    // Lamps at the waist and one more above the windscreen.
    if(t<0){
      b.rod(black,[s*.68,1.7,-3.4],[s*.68,1.7,-3.54],.12,'paint',low?8:14)
      b.rod(0xffeec4,[s*.68,1.7,-3.54],[s*.68,1.7,-3.548],.1,'head',low?8:14)
    }
  }
  if(t<0){
    b.box(black,.2,3.03,-3.42,.32,.2,.12)
    b.box(0xfff2d0,.2,3.03,-3.488,.27,.15,.02,'head')
    if(!low)b.rod(black,[0,2.56,-NOSE-.02],[.22,1.86,-NOSE-.02],.014)
  }else b.rod(0xd21c1c,[0,1.2,NOSE+.01],[0,1.2,NOSE+.05],.075,'head',low?8:14)
  // The dome of the roof, painted so that it shows in falling snow.
  const curve=[[EAVES+.05,.02,1],[3.02,.05,.96],[3.14,.24,.86],[3.22,.6,.62],[3.25,1,.4]]
  for(let i=1;i<curve.length;i++){
    const ring=([y,back,wide]:number[]):Triple[]=>[[-HALF*wide,y,t*(CORNER-back*.35)],[-FACE*wide,y,t*(NOSE-back)],
      [FACE*wide,y,t*(NOSE-back)],[HALF*wide,y,t*(CORNER-back*.35)]]
    b.strip(yellow,ring(curve[i-1]),ring(curve[i]))
  }
  // Buffer beam in black and yellow blocks.
  for(let i=0;i<7;i++)b.box(i%2?black:yellow,(i-3)*.26,.72,t*(NOSE+.2),.26,.16,.16)
  b.box(dark,0,.52,t*(NOSE+.1),.3,.16,.4)
}

export const harja:Build=(k,number)=>{
  const group=new T.Group(),car=new T.Group(),{low,materials}=k
  group.name='Harjavaunu '+number
  group.add(car)
  const b=batch(car,materials)
  for(const t of [-1,1])end(b,t,low)
  const side=(x:number,y:number):Triple[]=>[[x,y,-CORNER],[x,y,CORNER]]
  for(const s of [-1,1]){
    b.strip(GREY,side(s*(HALF+.16),.68),side(s*(HALF+.03),WAIST))
    b.strip(yellow,side(s*(HALF+.01),WAIST),side(s*(HALF+.01),SILL))
    b.strip(GREY,side(s*HALF,SILL),side(s*HALF,HEAD))
    b.strip(yellow,side(s*(HALF+.01),HEAD),side(s*(HALF+.01),EAVES))
    b.box(GREY,s*(HALF+.04),EAVES+.025,0,.07,.05,CORNER*2)
    b.box(GREY,s*(HALF+.02),SILL,0,.03,.05,CORNER*2)
    const window=(z:number,w:number)=>pane(b,(u,y)=>[s*(HALF+.008),y,z-s*u],w,SILL+.03,HEAD-.02,low,.03,.05,GREY)
    window(-2.55,.6)
    window(2.55,.6)
    window(s*1.1,.5)
    numberPlate(b,s*(HALF+.022),1.36,.45,s,.17)
    if(low)continue
    // Door joints, louvres and the panel lines of old sheet steel.
    for(const z of [-2.2,-1.5,1.5,2.2])b.box(0x59625f,s*(HALF+.012),1.79,z,.014,1.6,.014)
    for(let i=0;i<7;i++)b.box(0x5d6665,s*(HALF+.02),2.1+i*.05,-s*.45,.03,.018,.42)
    b.rod(steel,[s*(HALF+.05),1.25,-1.42],[s*(HALF+.05),2.2,-1.42],.014)
    b.rod(steel,[s*HALF,2.5,-3],[s*1.32,2.42,-3.12],.014)
    b.box(black,s*1.34,2.2,-3.14,.05,.38,.17)
  }
  const arch:[number,number][]=[[HALF,EAVES+.05],[.98,3.02],[.88,3.14],[.63,3.22],[.41,3.25],[0,3.27]]
  for(const s of [-1,1])for(let i=1;i<arch.length;i++)
    b.strip(0x606b6c,side(s*arch[i-1][0],arch[i-1][1]),side(s*arch[i][0],arch[i][1]))
  if(!low)driver(b,-.1,1.3,-2.75)
  // Resistor box and the stand of the collector.
  b.box(0x4e5759,0,3.42,-1.5,1.05,.26,1.8)
  if(!low)for(let i=0;i<4;i++)b.box(0x7d8788,0,3.33+i*.06,-1.5,1.07,.016,1.82)
  b.box(dark,0,3.4,.75,.9,.16,1)
  // Four-wheeled running gear of the original car.
  b.box(dark,0,.62,0,1.3,.14,6.6)
  for(const s of [-1,1]){
    b.box(0x4b4a45,s*.72,.52,0,.09,.13,3.7)
    for(const z of [-1.1,1.1]){
      b.rod(steel,[s*.44,.4075,z],[s*.56,.4075,z],.4075,'paint',low?10:24)
      b.box(0x4b4a45,s*.74,.42,z,.15,.3,.28)
      if(!low)for(const d of [-.35,.35])b.rod(0x4b4a45,[s*.74,.5,z+d],[s*.74,.72,z+d],.05)
    }
    if(!low)b.rod(0x4b4a45,[s*.72,.27,-.75],[s*.72,.27,.75],.03)
  }
  // A brush between the wheels, then the big one up front.
  b.rod(0xb68b45,[-.85,.24,-.12],[.85,.24,.14],.2,'paint',low?8:14)
  const front=new T.Group(),h=batch(front,materials)
  front.position.set(0,0,-4.12)
  front.rotation.y=-.24
  const brush=roller(k,front,0xa5813f,0xd9b566,2,.37)
  brush.position.set(0,.38,-.05)
  h.strip(0x66716f,[[-1.06,.62,.36],[1.06,.62,.36]],[[-1.06,.86,.05],[1.06,.86,.05]])
  h.strip(0x66716f,[[-1.06,.86,.05],[1.06,.86,.05]],[[-1.06,.74,-.42],[1.06,.74,-.42]])
  for(const s of [-1,1]){
    h.box(yellow,s*1.08,.52,-.05,.05,.4,.5)
    h.rod(black,[s*1.05,.8,-.42],[s*.35,.8,-.42],.035)
  }
  h.finish()
  car.add(front)
  for(const s of [-1,1])b.rod(steel,[s*.6,.62,-3.4],[s*.75,.7,-4.05],.045)
  b.finish()
  k.beacons(car,[[0,3.55,-2.25]])
  return {group,sections:[{group:car,length:7.6}],trucks:[],brush,collector:{z:.75,raise:collector(car,materials,.75,false)}}
}
