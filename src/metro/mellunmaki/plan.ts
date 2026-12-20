import {stationFrame,type Station,type Point} from '../stations/frame.js'

export const myllypuro='1000112',kontula='1000113',mellunmaki='1000114'

// x is the foot of the stairs on the boarding floor. Sign points towards the street.
const layouts:Record<string,readonly [labels:string,x:number,sign:1|-1,run:number,lift:number][]>={
  [myllypuro]:[['A',-4.7,-1,13.5,-2.84]],
  [kontula]:[['D',32,-1,11,36.78],['C',80,-1,11,62.12],['AB',146.6,1,11,144.64]],
  [mellunmaki]:[['A',-7,-1,13,-12.89],['B',155,1,8,161.76]],
}

export function stationPlan(station:Station){
  const frame=stationFrame(station),{length,world}=frame
  const [ox,oy,oz]=world([0,0,0]),[x1,,z1]=world([1,0,0]),dx=x1-ox,dz=z1-oz
  function local([x,y,z]:Point):Point{
    return [(x-ox)*dx+(z-oz)*dz,y-oy,(z-oz)*dx-(x-ox)*dz]
  }
  const banks=layouts[station.id]?.map(([labels,x,sign,run,lift])=>{
    const doors=station.entrances.filter(e=>labels.includes(e.label)).map(e=>{
      const [u,h,v]=local([e.x,e.y,e.z])
      const plaza=station.id===myllypuro
      const side=station.id===kontula&&['B','C'].includes(e.label)
      const reach=plaza?8:station.id===mellunmaki?9:e.label==='C'?17.2:e.label==='B'?30.5:4
      // Ostaribulevardi and the Kontulankaari cycle bridge cross the exit axis.
      const crossing=station.id!==kontula?undefined:e.label==='A'?
        {x:u+3.4,from:v-29,to:v+14.5,low:h,high:h-.45}:e.label==='D'?
        {x:u-3.1,from:v-18.4,to:v+24.2,low:h,high:h-1.6}:undefined
      return {id:e.id,label:e.label,u,h,v,plaza,side,du:side?0:sign,dv:side?-1:0,reach,crossing}
    })
    const h=doors[0].h,end=x+sign*run
    const l=Math.min(x-2,lift-3,end-4,...doors.map(d=>d.u-2)),r=Math.max(x+2,lift+3,end+4,...doors.map(d=>d.u+2))
    const back=station.id===myllypuro?-9.4:Math.min(-3,...doors.map(d=>d.v-1.6))
    const front=station.id===myllypuro?8.2:labels==='AB'?7.2:station.id===mellunmaki&&labels==='B'?8:3
    const lanes=labels==='D'?0:station.id===mellunmaki?1:station.id===myllypuro?3:2
    return {lanes,labels,x,sign,run,h,end,lift,l,r,back,front,doors}
  })
  const start=Math.min(0,...banks.map(b=>Math.min(b.lift,b.x,b.h<0?b.end:b.x)-3))
  const finish=Math.max(length,...banks.map(b=>Math.max(b.lift,b.x)+3))
  return {station,world,local,oy,length,half:frame.half(0),banks,start,finish}
}
export type Plan=ReturnType<typeof stationPlan>
export type Bank=Plan['banks'][number]
export const inHall=(b:Bank,x:number,z:number)=>x>=b.l&&x<=b.r&&z>=b.back&&z<=b.front
export const inLift=(b:Bank,x:number,z:number)=>Math.abs(x-b.lift)<=1&&Math.abs(z+1.35)<=.88
export const onSteps=(b:Bank,x:number,z:number)=>x>=Math.min(b.x,b.end)&&x<=Math.max(b.x,b.end)&&z>=(b.lanes===3?-1.86:-.23)&&z<=(b.lanes===3?1.86:2.26)
export type Door=Bank['doors'][number]
export function apron(d:Door,x:number,z:number){
  if(d.plaza)return x>=-48&&x<=d.u+.1&&z>=-22.8&&z<=7.4
  const along=(x-d.u)*d.du+(z-d.v)*d.dv
  const across=(z-d.v)*d.du-(x-d.u)*d.dv
  return along>=-.1&&along<=d.reach&&Math.abs(across)<2.5
}

export function crossingHeight(d:Door,z:number){
  const c=d.crossing!
  const end=z<d.v?c.from:c.to
  const f=Math.max(0,Math.abs(z-d.v)-2.7)/(Math.abs(end-d.v)-2.7)
  return d.h+f*((z<d.v?c.low:c.high)-d.h)
}
