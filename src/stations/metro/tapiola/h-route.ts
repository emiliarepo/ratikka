import {escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import type {Point,Station} from '../../parts/platforms/frame.js'

export const tapiolaH='n6901808975'
export const H_POINT:Point=[-7841.472,8.09740389133882,-554.564]
export const H_BEARING=Math.atan2(.806,.22)
export const H_DECK_START:Point=[-7839.9284672,8.1270914,-554.9853392]
export const H_HALL_Y=-17.2
export const H_PLATFORM_Y=-24
const riseAtH=H_POINT[1]-H_HALL_Y
const length=(a:Point,b:Point)=>Math.hypot(b[0]-a[0],b[2]-a[2])
const angle=(a:Point,b:Point)=>Math.atan2(b[0]-a[0],a[2]-b[2])
const lerp=(a:number,b:number,q:number)=>a+(b-a)*q
const y=(coords:readonly[number,number],level:number):Point=>[coords[0],level,coords[1]]
const lift=[-7845.486,-550.409] as const
const eastLow:Point=[-7850.214,H_PLATFORM_Y,-599.357]
const eastHigh:Point=[-7834.194,H_HALL_Y,-603.643]

function bankPose(f:number,offset=-1.75):Point{
  const s=length(eastLow,eastHigh),u=(eastHigh[0]-eastLow[0])/s,v=(eastHigh[2]-eastLow[2])/s
  return [eastHigh[0]+u*f-v*offset, f>=0?eastHigh[1]:f<=-s?eastLow[1]:
    eastLow[1]+escalatorHeight(s+f,s,eastHigh[1]-eastLow[1]),eastHigh[2]+v*f+u*offset]
}
export const H_PLATFORM_LANDING=bankPose(-length(eastHigh,eastLow)-1.48)
export const upperHRoute:readonly Point[]=[H_POINT,
  y([-7842.68,-554.236],H_POINT[1]),y([-7844.16,-552.06],H_POINT[1]),
  y([-7842.47,-548.25],H_POINT[1]),y([-7843.98,-546.56],H_POINT[1]),
  y([-7845.00,-548.52],H_POINT[1]),y(lift,H_POINT[1])]
export const lowerHRoute:readonly Point[]=[
  y(lift,H_HALL_Y),y([-7846.112,-552.728],H_HALL_Y),y([-7843.745,-553.401],H_HALL_Y),y([-7827.769,-557.676],H_HALL_Y),
  y([-7822.925,-558.999],H_HALL_Y),y([-7822.249,-560.379],H_HALL_Y),y([-7823.282,-564.147],H_HALL_Y),
  y([-7831.975,-595.704],H_HALL_Y),bankPose(1.25,1.71),bankPose(1.25),bankPose(0),
]

type Flat={a:Point;b:Point;s:number;run:number}
const radians=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x))
export function isTapiolaH(station:Station){
  return station.id==='2000103'&&station.entrances.length===1&&station.entrances[0].id===tapiolaH
    && station.entrances[0].label==='H' && station.platform.every(p=>Math.abs(p[1]-H_PLATFORM_Y)<.025)
    && distance(station.entrances[0].landing,H_PLATFORM_LANDING)<.05
    && distance([station.entrances[0].x,station.entrances[0].y,station.entrances[0].z],H_POINT)<.05
}

const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const liftSpeed=2.15
export function tapiolaHRoute(station:Station){
  if(!isTapiolaH(station))throw Error('Missing matching private H geometry')
  let s=0
  function chain(ps:readonly Point[]){
    return ps.slice(1).map((b,i):Flat=>{
      const a=ps[i],run=length(a,b),r={a,b,s,run};s+=run;return r
    })
  }
  const upper=chain(upperHRoute)
  const liftTop=s
  // Synthetic 1 m path parameter for the vertical leg. The rider is
  // stationary horizontally; the door state owns all progress on this edge.
  const liftBottom=++s
  const lower=chain(lowerHRoute)
  const bankStart=s,bankRun=length(eastHigh,eastLow)
  s+=bankRun
  const landing=chain([bankPose(-bankRun),H_PLATFORM_LANDING])
  const total=s,liftDuration=2.2+riseAtH/liftSpeed
  const flights=[{s:bankStart,run:bankRun,rise:-6.8,base:H_HALL_Y,speed:escalatorSpeed(bankRun,6.8)}]
  function flat(chain:Flat[],u:number){
      const i=Math.max(0,chain.findIndex(p=>u<=p.s+p.run+1e-8)),p=chain[i]
      const q=Math.max(0,Math.min(1,(u-p.s)/p.run)),h=angle(p.a,p.b)
      let bearing=h
      if(i+1<chain.length&&q>.78)bearing+=radians(angle(chain[i+1].a,chain[i+1].b)-h)*(q-.78)/.44
      if(i&&q<.22)bearing+=radians(angle(chain[i-1].a,chain[i-1].b)-h)*(.22-q)/.44
      return {p:p.a.map((x,j)=>lerp(x,p.b[j],q)) as Point,bearing}
  }
  function sample(u:number,offset=0){
    u=Math.min(total,Math.max(0,u))
    let p:Point,bearing:number,slope=0,half=.44
    if(u<=liftTop){
      ({p,bearing}=flat(upper,u))
      if(u>liftTop-.63)half=.30
    }else if(u<liftBottom){
      p=y(lift,lerp(H_POINT[1],H_HALL_Y,u-liftTop));bearing=angle(upper.at(-1)!.a,upper.at(-1)!.b)
      half=.30
    }else if(u<=bankStart){
      ({p,bearing}=flat(lower,u))
      if(u<liftBottom+.65)half=.30
    }else if(u<=bankStart+bankRun){
      const d=u-bankStart
      p=bankPose(-d)
      bearing=angle(eastHigh,eastLow)
      slope=(bankPose(-d-.001)[1]-bankPose(-d+.001)[1])/.002
      half=.34
    }else{
      ({p,bearing}=flat(landing,u))
    }
    return {x:p[0]+offset*Math.cos(bearing), y:p[1], z:p[2]+offset*Math.sin(bearing),bearing,half,carry:0,slope}
  }
  return {length:total,sample,flights,breaks:[0,liftTop,liftBottom,bankStart,bankStart+bankRun,total],
    station,entrance:tapiolaH,label:'H',hall:undefined,harbour:undefined,keila:undefined,
    lift:{top:liftTop,bottom:liftBottom,duration:liftDuration,x:lift[0],z:lift[1]},}
}
