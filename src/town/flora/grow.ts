import {Point} from './point.js'
import {random} from '../../core/random.js'

/** A trunk, bough, branch or twig from its parent to its tip. `node` is the point of the parent that it grows from. */
export interface Stem {points:Point[];radii:number[];order:number;parent?:Stem;node:number;/** Into how many pieces each step of its growth was bent. */fold:number}
/** How a species grows. Lengths are shares of the height of the tree, and angles are degrees. Rows go by order: boughs, branches, shoots, twigs. */
export interface Habit {
  /** Radius of the trunk above its foot, and of the last twigs. */
  trunk:number
  twig:number
  /** Where the crown begins, and where the trunk divides into so many leaders at such an angle. */
  base:number
  fork?:readonly [at:number,count:number,angle:number]
  boughs:number
  /** Boughs and shoots stand as close at the foot of the crown as at its top. */
  even?:boolean
  /** The angle between a bough and the trunk, at the foot of the crown and at its top. */
  spread:readonly [low:number,high:number]
  /** Between two side shoots, and the length of one as a share of its parent. */
  gap:readonly [number,number,number]
  share:readonly [number,number,number]
  angle:readonly [number,number,number]
  /** The share of a parent, from its root, that has lost its shoots. */
  bare:readonly [number,number,number]
  /** How crooked, and how strongly each turns to the sky. Below zero it hangs. */
  crook:readonly [number,number,number,number]
  rise:readonly [number,number,number,number]
  /** Side shoots stand in pairs. */
  pairs?:boolean
  /** How much the lowest boughs sink before their tips turn up, and how unlike each other all boughs are. */
  arch?:number
  uneven?:number
}
const RAD=Math.PI/180,STEP=[.05,.032,.02,.014,.012],BENT=[0,2,2,1,1]
/** A bough bends evenly instead of having a knee at each step, and shoots find a place anywhere along it instead of growing in bunches. */
const bent=(points:Point[])=>points.flatMap((a,i)=>{
  const b=points[i+1]
  return b?[a,a.clone().add(b).multiplyScalar(.5625).addScaledVector(points[Math.max(0,i-1)],-.0625).addScaledVector(points[Math.min(points.length-1,i+2)],-.0625)]:[a]
})

/** Grow a tree one unit high that stays within `reach` of its trunk at each height and to each side. The same seed gives the same tree. */
export function grow(habit:Habit,reach:(y:number,x:number,z:number)=>number,seed:number):Stem[]{
  const r=random(seed),stems:Stem[]=[],side=new Point(),lift=new Point(),up=new Point(0,1,0)
  const near=(spread:number)=>1+(r()+r()-1)*spread
  /** Buds in the shade of the crown do not last, so twigs stand near its outside. */
  const lit=(p:Point)=>{
    const out=Math.max(Math.hypot(p.x,p.z)/Math.max(.02,reach(p.y,p.x,p.z)),.92*(p.y-habit.base)/(1-habit.base))
    return r()<(out-.2)/.5
  }
  function stem(start:Point,way:Point,length:number,order:number,parent?:Stem,node=0,sinks=0):Stem|undefined{
    const n=Math.max(2,Math.min(22,Math.round(length/STEP[order]))),step=length/n,points=[start],dir=way.clone().normalize()
    const crook=order?habit.crook[order-1]:.1,rise=order?habit.rise[order-1]:0
    // A bough turns this way and that about its course, and does not wander off.
    const a=r()*6.28,b=r()*6.28,course=dir.clone()
    for(let i=0;i<n;i++){
      const t=(i+1)/n
      course.y+=(rise*(rise<0?1.6*t:1)+sinks*(2.2*t-1.4))*step/length
      dir.set(Math.sin(a+i*1.9)+r()-.5,(Math.sin(b+i*2.3)+r()-.5)*.8,Math.cos(a*1.7+i*1.6)+r()-.5).multiplyScalar(crook*(order?1:t)).add(course).normalize()
      const p=points[i].clone().addScaledVector(dir,step),far=Math.hypot(p.x,p.z),most=reach(p.y,p.x,p.z)*.985
      if(order&&(far>most||p.y>.99||p.y<.012))break
      points.push(p)
    }
    if(points.length<2)return
    // A shoot that hangs turns the most.
    const times=BENT[order]+(order===3&&rise<-1?1:0)
    let all=points
    for(let i=0;i<times;i++)all=bent(all)
    const made:Stem={points:all,radii:[],order,parent,node,fold:2**times}
    stems.push(made)
    return made
  }
  const along=(s:Stem,i:number)=>s.points[Math.min(i+1,s.points.length-1)].clone().sub(s.points[Math.max(0,i-1)]).normalize()
  /** Side shoots of a stem, and theirs in turn. */
  function divide(parent:Stem,length:number){
    const order=parent.order+1
    if(order>4)return
    const k=order-2,last=parent.points.length-1,high=(parent.points[last].y-habit.base)/(1-habit.base)
    // Low boughs have the most room around them, and many shoots.
    const gap=habit.gap[k]/(k?habit.even?1:1.35-.55*high:habit.even?1:2.1-1.5*high),n=Math.max(order===2?3:1,Math.round(length/gap))
    let hand=r()<.5?-1:1
    for(let i=0;i<n;i++){
      const t=(i+.35+r()*.5)/n,s=habit.bare[k]+(1-habit.bare[k])*t
      for(const pair of habit.pairs?[-1,1]:[0]){
        if(pair&&r()<.2)continue
        const node=Math.min(last,Math.max(1,Math.round(s*last))),dir=along(parent,node)
        if(order>2&&!lit(parent.points[node]))continue
        hand=pair||-hand
        side.crossVectors(dir,up)
        if(side.lengthSq()<.01)side.set(1,0,0)
        lift.crossVectors(side.normalize(),dir)
        // Most stand out to the sides, more above the bough than below it.
        const turn=(r()+r()-.72)*1.15+(habit.pairs&&i%2?.9:0),angle=habit.angle[k]*RAD*near(.32)
        const way=dir.multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle)*Math.cos(turn)*hand).addScaledVector(lift,Math.sin(angle)*Math.sin(turn))
        const long=habit.share[k]*length*(.38+.72*(1-t)+(t>.82?.16:0))*near(.45)
        if(long<.006)continue
        const shoot=stem(parent.points[node],way,long,order,parent,node)
        if(shoot)divide(shoot,long)
      }
    }
  }
  const top=habit.fork?.[0]??.965,trunk=stem(new Point(),new Point((r()-.5)*.03,1,(r()-.5)*.03),top,0)!,last=trunk.points.length-1
  const bough=(y:number,yaw:number,tilt:number,length:number,sinks=0)=>{
    const node=Math.max(1,Math.min(last,Math.round(y/top*last)))
    const limb=stem(trunk.points[node],new Point(Math.sin(yaw)*Math.sin(tilt),Math.cos(tilt),Math.cos(yaw)*Math.sin(tilt)),length,1,trunk,node,sinks)
    if(limb)divide(limb,length)
  }
  const [low,high]=habit.spread,count=habit.boughs,yaw=r()*6.28
  for(let i=0;i<count;i++){
    const t=(i+r()*.7)/count,y=habit.base+(top*.985-habit.base)*t**(habit.even?.9:1.15),tilt=(low+(high-low)*t)*RAD*near(.2+(habit.uneven??0)*.25)
    // As long as the crown lets it: out to the rim, or up to the top.
    const out=reach(Math.min(.95,y+.16*Math.cos(tilt)+.04),Math.sin(yaw),Math.cos(yaw))/Math.max(.3,Math.sin(tilt)),above=(.99-y)/Math.max(.05,Math.cos(tilt))
    bough(y,yaw+i*2.4+(r()-.5)*.7,tilt,Math.min(out*1.08,above)*(i%4===2?.55+.2*r():.82+.26*r())*(1-(habit.uneven??0)*r()**2),(habit.arch??0)*Math.max(0,1-1.5*t))
  }
  if(habit.fork)for(let i=0,[,n,angle]=habit.fork;i<n;i++){
    const tilt=angle*RAD*near(.4)*(i?1:.35)
    bough(top,yaw+i*6.28/n+(r()-.5)*.8,tilt,(.985-top)/Math.cos(tilt)*(i?.8+.2*r():1))
  }
  thicken(stems,habit)
  return stems
}

/** Wood is as thick as the twigs that it carries: the cross sections of the side shoots add up on the way down. */
function thicken(stems:readonly Stem[],{trunk,twig}:Habit){
  const loads=new Map<Stem,number[]>(stems.map(s=>[s,s.points.map(()=>0)]))
  // Children come after their parents in the list.
  for(let i=stems.length-1;i>=0;i--){
    const s=stems[i],load=loads.get(s)!
    let sum=1
    // A tip without a shoot of its own runs out to a point.
    if(!load[load.length-1])s.radii=[twig*.45]
    for(let k=load.length-1;k>=0;k--)load[k]=sum+=load[k]+.12/s.fold
    if(s.parent)loads.get(s.parent)![s.node]+=load[0]
  }
  const most=loads.get(stems[0])![0],power=Math.log(trunk/twig)/Math.log(most)
  for(const s of stems){
    const [tip]=s.radii,own=loads.get(s)!.map(load=>twig*load**power)
    if(tip)own[own.length-1]=tip
    s.radii=own
  }
}
