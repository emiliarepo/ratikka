import {finite,list,numbers,record} from '../../../core/rc.js'
import {M300_LENGTH} from '../../../vehicles/m300/index.js'

type Point=[number,number,number,number]
type EastLeadout={
  gate:'fitted-non-public-tunnel'
  splice:number
  phase:number
  physicalFork:number
  coverVerified:true
  fullBodyHidden:true
  points:Point[]
}
export function readEastLeadouts(v:unknown,dir:0|1,main:readonly Point[],stop:number){
  function axis(s:number){
    const i=main.findIndex(p=>p[0]>=s)
    if(i===0&&s===0)return main[0].slice(1)
    if(i<=0)throw Error('Fitted terminal outside the common passenger axis')
    const a=main[i-1],b=main[i],t=(s-a[0])/(b[0]-a[0])
    return [1,2,3].map(i=>a[i]+t*(b[i]-a[i]))
  }
  function line(v:unknown):EastLeadout{
    if(!record(v)||v.gate!=='fitted-non-public-tunnel'||v.coverVerified!==true||v.fullBodyHidden!==true||
       !finite(v.splice)||!finite(v.phase)||!finite(v.physicalFork)||!list(v.points)||v.points.length<4)
      throw Error('Missing private fitted terminal receipt')
    const {splice,phase,physicalFork}=v,east=dir===0,sign=east?1:-1
    if(sign*(splice-stop)<=0||sign*(physicalFork-splice)<=0||sign*(phase-physicalFork)<=0)
      throw Error('Fitted terminal passes its passenger boundary or phase')
    const points=v.points.map((p):Point=>{
      if(!numbers(p)||p.length!==4)throw Error('Invalid fitted terminal pose')
      return [p[0],p[1],p[2],p[3]]
    })
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],d=b[0]-a[0],m=Math.hypot(b[1]-a[1],b[3]-a[3])
      if(d<=0||d>2.1||m<=.0001||Math.abs(m-d)>=.04||Math.abs(b[2]-a[2])/m>.0321)
        throw Error('Invalid fitted terminal grade or sample step')
    }
    const switchAt=east?points[0]:points.at(-1)!,outside=east?points.at(-1)!:points[0]
    const existing=axis(splice)
    if(switchAt[0]!==splice||sign*(outside[0]-phase)<M300_LENGTH/2+1.5||
       Math.hypot(switchAt[1]-existing[0],switchAt[2]-existing[1],switchAt[3]-existing[2])>.002)
      throw Error('Fitted terminal lacks room or its reviewed common-axis seam')
    return {gate:v.gate,splice,phase,physicalFork,coverVerified:true,fullBodyHidden:true,points}
  }
  if(!record(v)||Object.keys(v).sort().join()!=='M1,M2')throw Error('Missing line-owned terminal tails')
  return {M1:line(v.M1),M2:line(v.M2)}
}
