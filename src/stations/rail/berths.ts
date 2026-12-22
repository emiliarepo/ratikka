import {finite,list,numbers,record} from '../../core/rc.js'
import type {LinePose,Point} from '../../render/mesh.js'

/** Where a train of one line stands, with positions measured along its track. */
export interface Berth {
  /** keys has every route that calls here, because a line can use different tracks at Helsinki. */
  key:string,keys:readonly string[],index:number,line:string,name:string,sv:string,track:string,stop:number,side:number
  to:[fi:string,sv:string]
  at:(s:number)=>LinePose
}

const airport='Lentoasema'
export function ringBerths(paths:unknown){
  const berths:Berth[]=[]
  if(!record(paths)||!record(paths.routes))return berths
  for(const [key,route] of Object.entries(paths.routes)){
    if(!record(route)||route.line!=='I'&&route.line!=='P'||route.of!==undefined||!finite(route.length)||!list(route.points)||!list(route.stops))continue
    const {points,line}=route,step=route.length/(points.length-1)
    const point=(i:number):Point=>{
      const p=points[Math.max(0,Math.min(points.length-1,i))]
      if(!numbers(p)||p.length<3)throw Error('Bad RC ring line point')
      return [p[0],p[1],p[2]]
    }
    const keys=Object.entries(paths.routes).filter(([k,r])=>k===key||record(r)&&r.of===key).map(([k])=>k)
    const turn=route.stops.findIndex(s=>record(s)&&s.name===airport)
    route.stops.forEach((stop,index)=>{
      if(!record(stop)||typeof stop.name!=='string'||!finite(stop.s)||!finite(stop.side))return
      const origin=stop.s
      berths.push({key,keys,index,line,name:stop.name,stop:origin,side:Math.sign(stop.side),
        sv:typeof stop.name_sv==='string'?stop.name_sv:stop.name,
        track:typeof stop.platform==='string'?stop.platform:'',
        to:index<turn?[airport,'Flygplatsen']:['Helsinki','Helsingfors'],
        at(s){
          const u=(origin+s)/step,i=Math.floor(u),a=point(i),b=point(i+1)
          const dx=b[0]-a[0],dz=b[2]-a[2],n=Math.hypot(dx,dz)||1,t=u-i
          return {x:a[0]+dx*t,y:a[1]+(b[1]-a[1])*t,z:a[2]+dz*t,tx:dx/n,tz:dz/n}
        }})
    })
  }
  return berths
}
