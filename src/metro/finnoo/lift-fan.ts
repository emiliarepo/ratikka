import type {Batch,Point} from '../stations/frame.js'
import type {HallFloor} from '../west/contact.js'

type Plan=[number,number]
export const liftDepth=1.65
const radius=8.6,spread=27*Math.PI/180
const inner=radius-liftDepth,outer=radius+liftDepth
const pier=[-54,54].map(a=>a*Math.PI/180)

// PES-Architects' plan and section in ARK 1/2023 draw one circular bank with
// concentric walls. Radii are scaled from the 3.3 m deep cars. OSM 10132487407–10
// supply the count and the 4 m pitch along the arc.
export function liftFan([x,z]:Plan,axis:number){
  /** Angles run from the middle of the bank. */
  const polar=(angle:number,r:number):Plan=>[x+r*Math.cos(axis+angle),z+r*Math.sin(axis+angle)]
  const angles=[1.5,.5,-.5,-1.5].map(i=>i*spread)
  const cars=angles.map(angle=>{
    const a=-Math.cos(axis+angle),b=-Math.sin(axis+angle),[u,v]=polar(angle,radius)
    // Positive distances face the middle of the circle.
    const offset=(d:number,w=0):Plan=>[u+a*d-b*w,v+b*d+a*w]
    return {angle,centre:[u,v] as Plan,facing:[a,b] as Plan,offset}
  })
  function arc(from:number,to:number,r:number,step=.35){
    const n=Math.max(1,Math.ceil(Math.abs(to-from)*r/step))
    return Array.from({length:n+1},(_,i)=>polar(from+(to-from)*i/n,r))
  }
  /** One side of the bank from the first car to the last, with flat door fronts. */
  function side(front:boolean){
    const d=front?liftDepth:-liftDepth,r=Math.hypot(radius-d,1),half=Math.asin(1/r)
    const points:Plan[]=[],doors:number[]=[]
    const add=(row:Plan[])=>points.push(...row)
    add([polar(pier[1]-.09,r)])
    cars.forEach(({angle},i)=>{
      const start=i?angles[i-1]-half:pier[1]-.09
      add(arc(start,angle+half,r).slice(1))
      doors.push(points.length-1)
      add([polar(angle-half,r)])
    })
    add(arc(angles[3]-half,pier[0]+.09,r).slice(1))
    return {points,doors}
  }
  const front=side(true),rear=side(false)
  // Concrete piers stand slightly proud of the glazed fronts.
  const near=polar(pier[1]-.09,inner-.35),far=polar(pier[0]+.09,inner-.35)
  const plan:Plan[]=[polar(pier[1],inner-.35),near,...front.points,far,polar(pier[0],inner-.35),
    polar(pier[0],outer+.35),polar(pier[0]+.09,outer+.35),...[...rear.points].reverse(),
    polar(pier[1]-.09,outer+.35),polar(pier[1],outer+.35)]
  const doorsAt=(isFront:boolean)=>isFront?front.doors.map(i=>i+2):rear.doors.map(i=>plan.length-4-i)
  /** The bank as a solid island. Only the doors in use admit a body. */
  const island=(y:number,isFront:boolean):HallFloor=>({y,plan,open:doorsAt(isFront)})
  function draw(mesh:Batch,y:number,top:number,isFront:boolean){
    const dark=0x26282c,steel=0xa9adaf,concrete=0xcfcabd
    const head=y+2.44
    const wall=([a,b]:Plan,[c,d]:Plan,low:number,high:number,color:number,light=[.75,.75,1.05,1.05])=>
      mesh.quad([a,low,b],[c,low,d],[c,high,d],[a,high,b],color,light)
    const post=([a,b]:Plan,low:number,high:number,size=.07)=>mesh.box(a,low,b,size,high-low,size,dark)
    for(const shown of [front,rear])for(let i=0;i<shown.points.length-1;i++){
      const {points,doors}=shown,a=points[i],b=points[i+1]
      const door=doors.includes(i)&&(shown===front)===isFront
      const proud=([u,v]:Plan,by=.02):Plan=>{
        const k=1+(shown===front?-by:by)/Math.hypot(u-x,v-z)
        return [x+(u-x)*k,z+(v-z)*k]
      }
      // Dark glass over the doors, clearer panes beside them.
      wall(a,b,head,top,0x30373c,[.8,.9,1.5,1.3])
      if(door)for(const w of [.25,.5,.75])post([a[0]+(b[0]-a[0])*w,a[1]+(b[1]-a[1])*w],head,top,.035)
      else if(doors.includes(i))wall(proud(a,.09),proud(b,.09),y,head,0x343c40,[.7,.8,1.2,1.1])
      else wall(a,b,y,head,0x59696f,[.62,.74,1.3,1.12])
      for(const [h,t] of [[y,.1],[head-.05,.14],[(head+top)/2,.05],[top-.1,.1]])
        if(!door||h>=head-.05)wall(proud(a),proud(b),h,h+t,h===y?steel:dark)
    }
    for(const {points,doors} of [front,rear]){
      for(const i of doors)for(const j of [i,i+1])post(points[j],y,top)
      for(let k=0;k+1<doors.length;k++){
        const from=doors[k]+1,to=doors[k+1],middle=points[Math.round((from+to)/2)]
        post(middle,y,top,.05)
      }
    }
    const edge=(list:Plan[])=>list.forEach((a,i)=>{
      const b=list[(i+1)%list.length]
      wall(a,b,y,top,concrete,[.7,.7,1.05,1.05])
    })
    edge([plan[0],near,polar(pier[1]-.09,outer+.35),polar(pier[1],outer+.35)])
    edge([far,polar(pier[0],inner-.35),polar(pier[0],outer+.35),polar(pier[0]+.09,outer+.35)])
  }
  const lift=(p:Plan,y:number):Point=>[p[0],y,p[1]]
  return {centre:[x,z] as Plan,axis,polar,arc,cars,plan,island,draw,lift,inner,outer,ends:pier}
}
export type LiftFan=ReturnType<typeof liftFan>
