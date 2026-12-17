export const KEILANIEMI='2000101'
export const KEILA_A='n4107557023', KEILA_B='n4107580282', KEILA_F='n4107580278', KEILA_G='n4107581091'
export type XZ=[number,number]
export type KeilaLetter='A'|'B'|'F'|'G'
export const radians=(degree:number)=>degree*Math.PI/180
export const direction=(yaw:number):XZ=>[Math.sin(yaw),-Math.cos(yaw)]
export const right=(yaw:number):XZ=>[Math.cos(yaw),Math.sin(yaw)]
export const slide=([x,z]:XZ,yaw:number,s:number,d=0):XZ=>
  [x+s*Math.sin(yaw)+d*Math.cos(yaw),z-s*Math.cos(yaw)+d*Math.sin(yaw)]

type Shell={
  id:string
  label:KeilaLetter
  building:string
  outward:number
  width:number
  roof:number
  foundation:number
  ring:readonly XZ[]
}

// Pin only the four archive footprint IDs and public doors. No source
// walls, CAD, textures or copyrighted artwork are included.
const shells:readonly Shell[]=[
  {id:KEILA_A,label:'A',building:'bw404404551',outward:radians(119),width:1.75,roof:6.3,foundation:1.61,
    ring:[[-6532.05,-558.63],[-6510.84,-607.78],[-6505.55,-608.76],[-6501.81,-586.89],
      [-6501.33,-581.25],[-6518.4,-560.77],[-6528.7,-557.46]]},
  {id:KEILA_B,label:'B',building:'bw404404553',outward:radians(102),width:1.75,roof:6.75,foundation:5.82,
    ring:[[-6492.07,-651.24],[-6463.7,-717.28],[-6460.12,-715.87],
      [-6454.79,-698.9],[-6463.89,-672.71],[-6488.81,-648.12]]},
  {id:KEILA_F,label:'F',building:'bw408848204',outward:radians(156),width:1.24,roof:3.26,foundation:6.10,
    ring:[[-6497.53,-498.78],[-6496.58,-502.17],[-6492.06,-504.32],
      [-6489.18,-498.27],[-6489.02,-494.8],[-6494.48,-492.26]]},
  {id:KEILA_G,label:'G',building:'bw408848206',outward:radians(80),width:1.24,roof:3.31,foundation:5.13,
    ring:[[-6404.07,-735.82],[-6401.92,-741.07],[-6391.72,-745.29],
      [-6388.92,-739.39],[-6391.44,-737.38],[-6402.96,-732.96]]},
]
export const keilaShells=Object.fromEntries(shells.map(p=>[p.id,p])) as Readonly<Record<string,Shell|undefined>>
export const keilaReplacementIds=shells.map(e=>e.building)

export interface Pose {px:number;pz:number;bearing:number}
export interface Leg {length:number;pose(s:number):Pose}
export interface Surface extends Leg {y0:number;y1:number;half0:number;half1:number;kind:'level'|'bank'|'stair'}

export interface KeilaStreet {
  entrance:string;label:string;x:number;y:number;z:number;bearing:number
}

export function line(start:XZ,end:XZ):Leg{
  const [dx,dz]=[end[0]-start[0],end[1]-start[1]]
  const length=Math.hypot(dx,dz),bearing=Math.atan2(dx,-dz)
  return {length,pose(s){return {px:start[0]+s/length*dx,pz:start[1]+s/length*dz,bearing}}}
}

export function bend(start:XZ,end:XZ,head:number,tail:number,h0:number,h1:number):Leg{
  const a=slide(start,head,h0),b=slide(end,tail,-h1)
  function at(t:number):Pose{
    const u=1-t
    const px=u**3*start[0]+3*u*u*t*a[0]+3*u*t*t*b[0]+t**3*end[0]
    const pz=u**3*start[1]+3*u*u*t*a[1]+3*u*t*t*b[1]+t**3*end[1]
    const dx=u*u*(a[0]-start[0])+2*u*t*(b[0]-a[0])+t*t*(end[0]-b[0])
    const dz=u*u*(a[1]-start[1])+2*u*t*(b[1]-a[1])+t*t*(end[1]-b[1])
    return {px,pz,bearing:Math.atan2(dx,-dz)}
  }
  function speed(t:number){
    const u=1-t
    return 3*Math.hypot(
      u*u*(a[0]-start[0])+2*u*t*(b[0]-a[0])+t*t*(end[0]-b[0]),
      u*u*(a[1]-start[1])+2*u*t*(b[1]-a[1])+t*t*(end[1]-b[1]))
  }
  function distance(a:number,b:number){
    return (b-a)/6*(speed(a)+4*speed((a+b)*.5)+speed(b))
  }
  const n=256,arc=[0]
  for(let i=1;i<=n;i++)arc.push(arc[i-1]+distance((i-1)/n,i/n))
  const length=arc[n]
  return {length,pose(s){
    if(s<=0)return at(0)
    if(s>=length)return at(1)
    let l=0,r=n
    while(r-l>1){const m=(l+r)>>>1;if(arc[m]<s)l=m;else r=m}
    const from=l/n,to=r/n,want=s-arc[l]
    let t=(l+want/(arc[r]-arc[l]))/n
    // Interpolating parameter time within the interval exaggerates speed
    // on either side of a bend. Invert the local integrated distance.
    for(let i=0;i<2;i++)t=Math.max(from,Math.min(to,t-(distance(from,t)-want)/speed(t)))
    return at(t)
  }}
}

// Join two straight door axes by the common tangent of their signed
// circular corners. Unlike a free cubic this keeps the inside corridor
// skin wider than the fillet through both directions of travel.
export function tangent(start:XZ,end:XZ,head:number,tail:number,r:number,t:number):readonly Leg[]{
  const a=slide(start,head,0,r),b=slide(end,tail,0,t)
  const dx=b[0]-a[0],dz=b[1]-a[1]
  const len=Math.sqrt(dx*dx+dz*dz-(t-r)**2)
  if(!Number.isFinite(len)||len<1.6)throw Error('Keilaniemi passage tangent')
  const h=Math.atan2(dx,-dz)-Math.atan2(t-r,len)
  const turn=(from:number,to:number,sign:number)=>{
    const full=2*Math.PI*Math.sign(sign)
    return ((to-from)%full+full)%full
  }
  const u=turn(head,h,r),v=turn(h,tail,t)
  if(Math.abs(u)>Math.PI||Math.abs(v)>Math.PI)throw Error('Keilaniemi passage loops around the wall')
  function corner(center:XZ,start:number,delta:number,k:number):Leg{
    return {length:delta*k,pose(s){
      const bearing=start+s/k
      const [px,pz]=slide(center,bearing,0,-k)
      return {px,pz,bearing}
    }}
  }
  const aa=corner(a,head,u,r),bb=corner(b,head+u,v,t)
  const from=aa.pose(aa.length),to=bb.pose(0)
  return [aa,line([from.px,from.pz],[to.px,to.pz]),bb]
}

export interface KeilaPoint {x:number;y:number;z:number;bearing:number;half:number;slope:number;carry:number}
export type KeilaSample=(s:number,offset?:number)=>KeilaPoint
export function surface(shape:Leg,y0:number,y1:number,half0:number,half1=half0,
                        kind:Surface['kind']='level'):Surface{return {...shape,y0,y1,half0,half1,kind}}

export function join(legs:readonly Surface[]){
  const cuts=[0]
  for(const s of legs)cuts.push(cuts.at(-1)!+s.length)
  const length=cuts.at(-1)!
  function segment(s:number){
    s=Math.max(0,Math.min(length,s))
    let i=legs.length-1
    while(i&&s<cuts[i])i--
    return {leg:legs[i],s:s-cuts[i]}
  }
  function pose(s:number){
    const p=segment(s)
    return p.leg.pose(p.s)
  }
  function grade(s:number){
    const {leg,s:u}=segment(s),t=u/leg.length
    const slope=(leg.y1-leg.y0)/leg.length
    return {height:leg.y0+(leg.y1-leg.y0)*t,slope,half:leg.half0+(leg.half1-leg.half0)*t}
  }
  function sample(s:number,d=0):KeilaPoint{
    const p=pose(s),v=grade(s)
    return {x:p.px+d*Math.cos(p.bearing),y:v.height,z:p.pz+d*Math.sin(p.bearing),
      bearing:p.bearing,half:v.half,slope:v.slope,carry:0}
  }
  return {length,cuts,pose,grade,sample}
}
