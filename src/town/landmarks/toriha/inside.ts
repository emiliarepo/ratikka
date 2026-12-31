import type {Node} from 'three/webgpu'
import {Fn,abs,cameraPosition,dot,float,floor,fract,max,min,mix,normalWorldGeometry,normalize,positionWorld,select,sign,smoothstep,step,vec3} from 'three/tsl'
import {houseView} from '../../../render/rainlight/fronts.js'
import {skyAt,tones} from '../../../render/rainlight/shaders.js'
import {trueMirror} from '../../../render/rainlight/trace.js'
import {SHOP,facing,lampShare,twoPanes} from '../../buildings/glass.js'

type F=Node<'float'>
type V3=Node<'vec3'>
interface Look {
  /** Where the look enters, in metres from the middle of the hall: across it, above the sea, along it. */
  from:V3
  /** Its way, one metre long. No part of it is zero. */
  way:V3
  /** What one lamp and the grey light of the street are worth. */
  lamp:F;day:F
  /** The street behind the far panes. */
  beyond:V3
  /** Metres from the eye to the pane. */
  away:F
}
/** Half the width and half the length of the hall, its floor and its ceiling. */
export const HALL={half:[7.02,9.6],floor:2.62,ceiling:7.62} as const
/** The shaft of the lift from floor to ceiling, and the wall around the way down. */
const SHAFT={x:[-1.35,1.35],z:[3.1,6.3]} as const,WELL={x:[-1.9,1.9],z:[-6.4,1.6],top:3.72} as const

/** What a look through the panes meets first. The hall is empty but for the lift and the well of the escalators, so most looks go out again on the other side. */
export function seenInside({from,way,lamp,day,beyond,away}:Look):V3{
  const to=(plane:number|F,axis:'x'|'y'|'z')=>(typeof plane==='number'?float(plane):plane).sub(from[axis]).div(way[axis])
  const [wide,long]=HALL.half,side=to(sign(way.x).mul(wide),'x'),end=to(sign(way.z).mul(long),'z'),flat=to(select(way.y.greaterThan(0),HALL.ceiling,HALL.floor),'y')
  const out=min(min(side,end),flat),at=from.add(way.mul(out)),grain=away.add(out).mul(.0012).add(.004)
  const line=(off:F,half:number)=>smoothstep(float(half).sub(grain),float(half).add(grain),abs(off)).oneMinus()
  // Four rows of tubes, a stride between two of them, below white panels.
  const row=abs(abs(at.x).sub(3.4)).sub(1.7),part=fract(at.z.div(2.4)).sub(.5).mul(2.4),tube=line(row,.055).mul(line(part,.78))
  const nearTube=(x:F)=>smoothstep(0,1.7,abs(abs(abs(x).sub(3.4)).sub(1.7))).oneMinus()
  const white=vec3(.95,1,.93),ceiling=white.mul(lamp.mul(tube.mul(2.6).add(nearTube(at.x).mul(.09)).add(.1)).add(day.mul(.2)))
  // Dark granite in slabs. It is wet from shoes, so the tubes lie in it as pale streaks.
  const slab=max(line(fract(at.x.div(.9)).sub(.5).mul(.9),.006),line(fract(at.z.div(.6)).sub(.5).mul(.6),.006))
  const floorLight=vec3(.94,.98,1).mul(lamp.mul(nearTube(at.x).mul(.05).add(.035)).add(day.mul(.06))).mul(slab.mul(-.35).add(1))
  // The far wall is glass like this one, in the same steel.
  const across=select(side.lessThan(end),at.z.div(long*2).mul(12),at.x.div(wide*2).mul(10)),bar=max(line(fract(across).sub(.5).abs().sub(.5).mul(1.5),.03),line(at.y.sub(4.23),.02))
  const wall=mix(beyond.mul(.62),vec3(.035,.045,.055).mul(lamp.add(day)),bar)
  const shell=select(flat.lessThan(min(side,end)),select(way.y.greaterThan(0),ceiling,floorLight),wall)
  const enter=(x:readonly [number,number],z:readonly [number,number],low:number,high:number)=>{
    const [a,b]=[[to(x[0],'x'),to(x[1],'x')],[to(z[0],'z'),to(z[1],'z')]] as const,[c,d]=[to(low,'y'),to(high,'y')] as const
    const first=max(max(min(...a),min(...b)),min(c,d)),last=min(min(max(...a),max(...b)),max(c,d))
    return {first,hit:first.greaterThan(0).and(first.lessThan(last))}
  }
  const lift=enter(SHAFT.x,SHAFT.z,HALL.floor-.1,HALL.ceiling+.1),well=enter(WELL.x,WELL.z,HALL.floor-.1,WELL.top)
  const stood=from.add(way.mul(lift.first)),front=step(1.349,abs(stood.x)),up=stood.y.sub(HALL.floor)
  // Concrete with a steel door on both long sides, a lit panel beside it and a dark gap below the ceiling.
  const door=line(stood.z.sub(4.6),.62).mul(step(up,2.15)).mul(front),gap=line(stood.z.sub(4.6),.012),call=line(stood.z.sub(5.55),.05).mul(line(up.sub(1.15),.09)).mul(front)
  const shine=lamp.mul(smoothstep(0,4.6,up).mul(.11).add(.075)).add(day.mul(.13)),steel=vec3(.86,.93,1).mul(smoothstep(0,2.1,up).mul(.5).add(.55)).mul(gap.mul(-.7).add(1))
  const shaft=mix(mix(vec3(.62,.6,.57),steel,door),vec3(1.9,1.05,.3),call).mul(shine)
  // Over the parapet one looks down into the light of the way to the trains.
  const edge=from.add(way.mul(well.first)),top=step(WELL.top-.004,edge.y),rail=smoothstep(WELL.top-.09,WELL.top-.05,edge.y),panel=line(fract(edge.z.add(edge.x).div(1.25)).sub(.5).mul(1.25),.012)
  const parapet=mix(vec3(.33,.38,.42).mul(panel.mul(-.6).add(1)),vec3(1,1.02,1),rail).mul(lamp.mul(.1).add(day.mul(.11))),depth=vec3(1,.86,.66).mul(lamp).mul(smoothstep(-.75,-.05,way.y).mul(.1).add(.035))
  const pit=mix(parapet,depth,top)
  const liftFirst=lift.hit.and(lift.first.lessThan(out)).and(well.hit.not().or(lift.first.lessThan(well.first)))
  return select(liftFirst,shaft,select(well.hit.and(well.first.lessThan(out)),pit,shell)) as unknown as V3
}

/** The hall behind the pane that is being drawn. `middle` is its centre, and `along` the way of its long side. */
export function hallBehind(middle:readonly [x:number,z:number],along:readonly [x:number,z:number]){
  return Fn(()=>{
    const [s,c]=along,away=positionWorld.distance(cameraPosition).toVar(),v=cameraPosition.sub(positionWorld).normalize().toVar()
    const turned=(p:V3)=>vec3(p.x.mul(c).sub(p.z.mul(s)),p.y,p.x.mul(s).add(p.z.mul(c)))
    const from=turned(positionWorld.sub(vec3(middle[0],0,middle[1]))).toVar(),raw=turned(v.negate()).toVar(),way=normalize(raw.add(vec3(.00013,.00017,.00019))).toVar()
    // The street behind is the one that this look meets once it is out again.
    const [wide,long]=HALL.half,through=min(sign(way.x).mul(wide).sub(from.x).div(way.x),sign(way.z).mul(long).sub(from.z).div(way.z)).toVar(),exit=positionWorld.sub(v.mul(through.add(.3))).toVar(),ray=v.negate()
    const beyond=trueMirror(away.lessThan(70),exit,ray,()=>houseView(exit,ray,skyAt(tones,ray),tones.sunDir)).min(1.2)
    const day=dot(tones.skyMid,vec3(.3,.5,.2)).mul(.55),lamp=lampShare({sunDir:tones.sunDir,cloud:float(0)},SHOP),n=normalWorldGeometry.mul(sign(dot(normalWorldGeometry,v)))
    // Smoked glass lets some three fifths through.
    return seenInside({from,way,lamp,day,beyond,away}).mul(.6).mul(twoPanes(facing(v,n as unknown as V3)).oneMinus())
  })()
}
