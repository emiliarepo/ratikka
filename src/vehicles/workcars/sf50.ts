// "Banaani": Windhoff SF 50, cars 2010 and 2012.
import * as T from 'three'
import {batch,type Batch} from '../artic/geometry.js'
import {collector} from '../artic/running.js'
import {truck} from '../valmet/running.js'
import {pane} from '../valmet/panels.js'
import {amber,black,dark,driver,numberPlate,roller,steel,yellow,type Build,type Kit} from './parts.js'

type Triple=T.Vector3Tuple
const HALF=1.1,NOSE=6.25,SHOULDER=5.15,FACE=.8,EAVES=3.08
const GREY=0x565d5f

function cab(b:Batch,t:number,low:boolean){
  // The windscreen leans back and the flanks taper in towards it.
  const front=(y:number)=>t*(NOSE-Math.max(0,y-1.55)*.25)
  const row=(y:number,inset=0):Triple[]=>[[-HALF+inset,y,t*SHOULDER],[-FACE+inset,y,front(y)-t*inset],
    [FACE-inset,y,front(y)-t*inset],[HALF-inset,y,t*SHOULDER]]
  b.strip(black,row(.36,.1),row(.6))
  b.strip(black,row(.6),row(.9))
  b.strip(yellow,row(.9),row(1.5))
  b.strip(yellow,row(2.92),row(EAVES))
  b.strip(yellow,row(EAVES),row(3.26,.24))
  pane(b,(u,y)=>[t*u,y,front(y)],FACE*2,1.5,2.92,low,.055,.13,yellow)
  for(const s of [-1,1]){
    pane(b,(u,y)=>{
      const f=.5-t*s*u/1.14
      return [s*(HALF+(FACE-HALF)*f),y,t*SHOULDER+(front(y)-t*SHOULDER)*f]
    },1.14,1.5,2.92,low,.12,.13,yellow)
    b.box(black,s*.52,1.02,t*(NOSE+.005),.34,.13,.03)
    b.box(t<0?0xfff6df:0xff2a1e,s*.56,.76,t*(NOSE+.012),.2,.13,.03,'head')
    b.box(t<0?0x5c1616:0xb9b4a4,s*.75,.76,t*(NOSE+.012),.09,.13,.03)
    if(low)continue
    for(const x of [.43,.52,.61])b.box(0xd4d8d2,s*x,1.02,t*(NOSE+.024),.07,.08,.02)
    b.rod(yellow,[s*.86,2.86,t*5.75],[s*1.3,2.7,t*5.6],.018)
    b.box(black,s*1.32,2.42,t*5.6,.1,.42,.19)
  }
  b.box(0xe4e6e0,-t*.42,.76,t*(NOSE+.012),.3,.1,.02)
  // Work lamps below the roof edge. The middle pair is lit.
  for(let i=-2;i<=2;i++){
    const x=i*.27,z=t*(5.92-Math.abs(i)*.02)
    b.rod(black,[x,3.13,z],[x,3.1,z+t*.13],.075,'paint',low?6:10)
    if(Math.abs(i)===1&&t<0)b.rod(0xfff3cf,[x,3.1,z+t*.13],[x,3.098,z+t*.137],.06,'head',low?6:10)
  }
  if(!low){
    b.rod(black,[t*.1,2.86,front(2.86)+t*.02],[t*.32,1.95,front(1.95)+t*.03],.014)
    b.rod(black,[-t*.1,2.86,front(2.86)+t*.02],[t*.12,1.95,front(1.95)+t*.03],.014)
    b.box(0x30373b,0,1.45,t*5.72,1.3,.12,.46)
  }
  // Air conditioning over the cab.
  b.box(GREY,0,3.4,t*4.75,1.6,.3,1.5)
  if(!low)for(let i=-3;i<=3;i++)b.box(dark,0,3.4+i*.04,t*4.75,1.612,.014,1.512)
}

function flank(b:Batch,s:number,low:boolean){
  const x=s*HALF
  // The black valance steps up between the cabs to clear the running gear.
  const edge:[number,number][]=[[-SHOULDER,.9],[-3.35,.9],[-3,1.2],[3.95,1.2],[4.3,.9],[SHOULDER,.9]]
  const line=(y:number|undefined):Triple[]=>edge.map(([z,v])=>[x,y??v,z])
  b.strip(black,edge.map(([z,v])=>[x,v===1.2?.72:.6,z] as Triple),line(undefined))
  b.strip(yellow,line(undefined),line(EAVES))
  b.strip(yellow,line(EAVES),edge.map(([z])=>[s*.86,3.26,z] as Triple))
  const window=(z:number,w:number,a:number,c:number)=>
    pane(b,(u,y)=>[x+s*.006,y,z-s*u],w,a,c,low,.012,.11,yellow)
  window(-3.45,.5,1.62,2.82)
  window(4.45,.34,1.75,2.75)
  // A door with its own rounded window, and dark joints around it.
  window(-4.55,.52,1.75,2.78)
  if(!low){
    for(const z of [-5,-4.1])b.box(0x7d5a10,x+s*.002,1.93,z,.012,1.98,.014)
    b.box(0x7d5a10,x+s*.002,2.92,-4.55,.012,.014,.9)
    b.box(steel,x+s*.02,1.62,-4.22,.03,.05,.14)
    for(const z of [-5.06,-4.04])b.rod(steel,[x+s*.05,1.15,z],[x+s*.05,2.3,z],.014)
    b.box(0xb23a22,x+s*.01,2.55,-3.95,.03,.22,.06)
    for(const z of [-3.1,0,3.1])b.box(amber,x+s*.012,.98,z,.02,.05,.1,'glow')
    b.box(steel,x+s*.004,.5,-4.55,.03,.04,.7)
    for(const z of [-2.2,-.9,.6,2,3.4])b.box(0xd8dad4,x+s*.004,1.12,z,.012,.03,.09)
  }
  // Cooling air goes in on the left only.
  if(s<0)for(let i=0;i<4;i++){
    b.box(dark,x+s*.004,1.86,1.35+i*.47,.02,.52,.42)
    if(!low)for(let j=0;j<6;j++)b.box(GREY,x+s*.018,1.66+j*.08,1.35+i*.47,.012,.02,.38)
  }
}

/** The bogie between the bogies: stones in summer, a brush in winter. */
function workBogie(k:Kit,parent:T.Group,brush:boolean){
  const g=new T.Group(),b=batch(g,k.materials)
  for(const t of [-1,1])for(const s of [-1,1]){
    b.rod(steel,[s*.44,.2,t*.93],[s*.56,.2,t*.93],.2,'paint',k.low?8:18)
    b.box(dark,s*.68,.38,t*.93,.12,.3,.52)
  }
  b.box(dark,0,.52,0,1.5,.16,2.1)
  for(const s of [-1,1]){
    if(brush){
      b.rod(0xc9b98f,[s*.2,.27,-.25],[s*.95,.27,.12],.24,'paint',k.low?8:14)
      b.box(0x4a3a30,s*.72,.44,.3,.4,.24,.36)
    }else{
      b.box(0x6d5a32,s*.5,.3,0,.2,.34,.12)
      for(const z of [-.42,-.21,.21,.42]){
        b.box(0x3c3630,s*.5,.12,z,.17,.17,.18)
        if(!k.low)b.rod(steel,[s*.5,.2,z],[s*.5,.5,z],.035)
      }
    }
    if(!k.low)for(const z of [-.5,.1,.55])b.rod(0xa7692a,[s*.62,.6,z],[s*.66,.24,z+.12],.018)
  }
  b.finish()
  parent.add(g)
  return g
}

function snowBrush(k:Kit,car:T.Group){
  const g=new T.Group(),b=batch(g,k.materials),{low}=k
  // Set at an angle, it throws the snow to the right.
  g.position.set(0,0,-8.05)
  g.rotation.y=-.3
  const roll=roller(k,g,0x17191b,0x3b3a36,2.35,.46)
  roll.position.set(0,.47,-.18)
  b.strip(yellow,[[-1.22,1.04,.22],[1.22,1.04,.22]],[[-1.22,1.1,-.24],[1.22,1.1,-.24]])
  b.strip(yellow,[[-1.22,1.1,-.24],[1.22,1.1,-.24]],[[-1.22,.72,-.74],[1.22,.72,-.74]])
  b.strip(yellow,[[-1.22,.45,.42],[1.22,.45,.42]],[[-1.22,1.04,.22],[1.22,1.04,.22]])
  for(const s of [-1,1]){
    b.box(yellow,s*1.24,.72,-.1,.05,.62,.6)
    b.rod(yellow,[s*1.22,.47,-.18],[s*1.3,.47,-.18],.2,'paint',low?8:16)
    // Two motors on top, each driving half the roller.
    b.rod(0xe8b52a,[s*.12,1.3,-.06],[s*.72,1.3,-.06],.14,'paint',low?8:16)
    if(!low)for(let i=0;i<11;i++)b.rod(0xb98a18,[s*(.2+i*.045),1.3,-.06],[s*(.208+i*.045),1.3,-.06],.147,'paint',16)
    // Boards that show the driver where the brush ends.
    b.rod(black,[s*1.12,1.05,.1],[s*1.12,1.62,.1],.018)
    for(let i=0;i<4;i++)b.box(i%2?0xf2f0ea:0xd2281c,s*1.12,1.5+i*.08,.1,.22,.08,.02)
  }
  b.finish()
  car.add(g)
  const arms=batch(car,k.materials)
  for(const s of [-1,1]){
    arms.box(yellow,s*.42,.72,-6.72,.14,.2,1.1)
    arms.rod(steel,[s*.42,1,-6.3],[s*.42,.86,-7.3],.05)
  }
  arms.box(yellow,0,.78,-7.35,1.1,.5,.16)
  arms.box(dark,0,.72,-6.35,1,.4,.2)
  arms.finish()
  return roll
}

export const sf50:Build=(k,number,job)=>{
  const group=new T.Group(),car=new T.Group(),{low,materials}=k
  group.name='SF 50 '+number
  group.add(car)
  const b=batch(car,materials)
  for(const t of [-1,1])cab(b,t,low)
  for(const s of [-1,1]){
    flank(b,s,low)
    numberPlate(b,s*(HALF+.012),1.98,-.35,s,.22)
  }
  numberPlate(b,.52,1.27,-NOSE-.012,0,.25)
  if(!low)driver(b,0,1.3,-5.1)
  b.box(yellow,0,3.265,0,1.74,.03,SHOULDER*2)
  b.box(dark,0,.62,0,1.7,.3,10.4)
  // Resistors and boxes on the roof, then the stands of both collectors.
  b.box(GREY,0,3.4,.1,1.3,.22,1.5)
  b.box(GREY,0,3.37,3.3,1.3,.18,1)
  for(const s of [-1,1]){
    b.rod(yellow,[s*.72,3.28,-3.6],[s*.72,3.28,3.7],.02)
    for(const z of [1.55,2.25])b.rod(steel,[s*.4,3.27,z],[s*.4,3.5,z],.05)
    for(const z of [-2.9,-1.9])b.box(yellow,s*.36,3.42,z,.1,.32,.14)
  }
  b.box(dark,0,3.5,1.9,1,.07,.9)
  // The red collector with the felt roller for de-icing stays folded.
  const red=0xb4261c
  b.box(red,0,3.62,-2.4,.9,.07,1.05)
  for(const z of [-2.75,-2.1])b.rod(steel,[-.68,3.74,z],[.68,3.74,z],.035)
  for(const s of [-1,1])b.rod(steel,[s*.68,3.74,-2.43],[s*.95,3.6,-2.43],.025)
  b.finish()
  k.beacons(car,[-1,1].flatMap(t=>[-1,1].map((s):Triple=>[s*.72,3.26,t*5.62])))
  const trucks=[-3.2,3.2].map(z=>({group:truck(car,materials,z,low),section:0,at:-z}))
  workBogie(k,car,job==='brush')
  return {group,sections:[{group:car,length:NOSE*2}],trucks,brush:job==='brush'?snowBrush(k,car):undefined,
    collector:{z:1.9,raise:collector(car,materials,1.9,false)}}
}
