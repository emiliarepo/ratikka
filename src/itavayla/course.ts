import {narrow,section,type Junatie,type Road} from '../junatie/surface.js'

export type Lane=0|1|2
type Sample={u:number,y:number,v:number}
type Stop=[u:number,y:number,axis:number,spread:number]
// Shared time coordinate on the three paths keeps merges staggered. The
// painted edges in Junatie and the REDI slab meet at -38 and 222.
export function centre([,, ,l,m,r]:Road,east:boolean,lane:Lane){
  return east?r-[10.02,5.93,2.1][lane]*(r-m)/12.925
             :l+[10.72,5.39,1.98][lane]*(m-l)/12.895
}

// Approach levels sampled on the northern bake. Follow w11102857,
// w516552945, w442600527 / w343853423, w131271090 and w17436269.
// Spread controls the fan between the two-lane bridge and the six-lane road.
const west:Stop[]=[[-475,11.51,-46.5,3.8],[-466,11.46,-46.3,3.1],[-450,11.38,-45,2.2],[-440,11.26,-44.3,2.16],[-433,11.29,-43.85,2.15]]
const bank:Stop[]=[[-269,10.41,4.18,2.15],[-255,10.41,7.3,2],[-239,10.43,10.2,1.88],
  [-222,10.51,12.7,1.83],[-204,10.58,14.4,1.85],[-183,10.68,15.7,2],[-156,10.76,16,2.25],
  [-150,10.73,16.1,2.26],[-145,10.7,16.2,2.3],[-135,10.76,16.3,2.35],
  [-120,10.88,16.6,2.4],[-110,10.97,16.9,2.45],[-105,11.03,17,2.47],
  [-100,11.12,17.1,2.5],[-96,11.15,17.2,2.5]]
const island:Stop[]=[[573,8.55,13.27,5.7],[580,8.52,13.3,5.7],[586,8.60,13.35,5.7],[590,8.54,13.4,5.7],
  [607,8.34,13.4,5.7],[630,8.05,13.4,5.7],[657,7.66,13.4,5.7],[680,7.34,13.4,5.7]]
function interpolate(rows:Stop[],u:number){
  let i=1
  while(i<rows.length-1&&rows[i][0]<u)i++
  const a=rows[i-1],b=rows[i],t=(u-a[0])/(b[0]-a[0])
  return {y:a[1]+(b[1]-a[1])*t,v:a[2]+(b[2]-a[2])*t,w:a[3]+(b[3]-a[3])*t}
}
function ease(t:number){
  t=Math.max(0,Math.min(1,t))
  return t*t*(3-2*t)
}
export function position(model:Junatie,u:number,east:boolean,lane:Lane):Sample{
  const side=east?1:-1
  if(u>=-96&&u<=573){
    const row=section(model.road,u)
    return {u,y:row[1],v:centre(row,east,lane)}
  }
  if(u>=-433&&u<=-269){
    const [,y,n,s]=narrow(model.spur,u)
    return {u,y,v:(n+s)/2+side*2.15}
  }
  const {y,v,w}=interpolate(u< -433?west:u< -96?bank:island,u)
  const base=v+side*w
  if(u< -184)return {u,y,v:base}
  const join=u<0?model.road[0]:model.road[model.road.length-1]
  const fan=east?[82,44,45][lane]:[82,36,39][lane]
  const blend=u<0?ease(1+(u+96)/fan):ease((664-u)/91)
  // The outer slip sits lower than the inside lanes until its last
  // five metres. Kulosaari has a shallow transverse crown.
  const dip=east&&lane===2 ? .14*ease((u+118)/13)*ease((-u-99)/6):0
  const crown=.035*side*ease((u-580)/17)
  return {u,y:y-dip+crown,v:base+(centre(join,east,lane)-base)*blend}
}

// Slow turning arcs on the distant asphalt returns keep identities alive
// even when the camera follows the road beyond either engineered span.
// They are simulation boundaries, not surveyed traffic movements.
export function course(model:Junatie){
  const paths:Sample[][]=[[],[],[]],times:number[]=[]
  let duration=0
  function add(dt:number,point:(lane:Lane)=>Sample){
    duration+=dt
    times.push(duration)
    for(const lane of [0,1,2] as const)paths[lane].push(point(lane))
  }
  for(const east of [true,false]){
    const sign=east?1:-1
    for(let i=0;i<1155;i++){
      const u=east?-475+i:680-i
      const speed=Math.min(14,Math.sqrt(4.1**2+4*Math.min(u+475,680-u)))
      add(1/speed,l=>position(model,u,east,l))
    }
    const [u,y,v,r]=east?island[island.length-1]:west[0]
    for(let i=0;i<24;i++){
      const a=i*Math.PI/24
      add(Math.PI*r/(24*4.1),()=>({u:u+sign*r*Math.sin(a),v:v+sign*r*Math.cos(a),y}))
    }
  }
  // Each timestamp denotes the end of the corresponding segment.
  function sample(time:number,lane:Lane){
    const t=time-duration*Math.floor(time/duration)
    let lo=0,hi=times.length-1
    while(lo<hi){
      const mid=(lo+hi)>>1
      if(times[mid]<=t)lo=mid+1
      else hi=mid
    }
    const a=paths[lane][lo],b=paths[lane][(lo+1)%times.length]
    const start=lo?times[lo-1]:0,k=(t-start)/(times[lo]-start)
    return {u:a.u+(b.u-a.u)*k,y:a.y+(b.y-a.y)*k,v:a.v+(b.v-a.v)*k}
  }
  return {sample,duration}
}
