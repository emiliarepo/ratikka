import type {Group} from 'three'
import {smooth,type Routes} from '../../core/route.js'
import type {Platform,Surface} from '../../town/ground/spatial.js'
import type {StreetPerson} from '../people/index.js'
import {couch,moverId} from './crossing.js'

interface Point{x:number;y:number;z:number}
interface Tram extends Point{doors?:number;speed:number}
interface Guest extends StreetPerson{d:number}

/** At the back of the wide platform, clear of the shelter, sign and boarding lane. */
export function movers(platforms:Platform[],routes:Routes,ground:{surface(x:number,z:number,y:number):Pick<Surface,'kind'|'source'|'y'|'blocked'>},group:Group){
  const stop=platforms.find(p=>p.code==='H0859'),route=stop&&routes[stop.track]
  const end=stop?.s!==undefined&&route?.pose(stop.s-8,stop.width+.36)
  let sofa:ReturnType<typeof couch>|undefined,start=NaN,arrival=NaN
  return (clock:number,eye:Point,people:Guest[],trams:readonly Tram[],old?:Point)=>{
    if(sofa)sofa.visible=false
    if(!end||!stop?.s||!route||stop.width<4||stop.side!==1)return
    if(Math.hypot(end.x-eye.x,end.z-eye.z)>85||Math.abs(end.y-eye.y)>14||
      clock%86400<9*3600||clock%86400>=20*3600||old&&Math.hypot(end.x-old.x,end.z-old.z)<450){
      start=arrival=NaN
      return
    }
    if(!Number.isFinite(start)||clock<start){start=clock;arrival=NaN}
    const t=clock-start,lower=smooth((t-8)/1.6),around=smooth((t-9.6)/1.4),sit=smooth((t-11)/1.4)
    const p=route.pose(stop.s-8-Math.max(0,8-t)*.87,stop.width+.36)
    const y=ground.surface(p.x,p.z,p.y+.27)
    if(y.blocked||y.kind!=='platform'||y.source!==stop.code)return
    const yaw=Math.atan2(-p.tz,p.tx)
    const at=(u:number,v:number)=>({x:p.x+p.tx*u-p.tz*v,y:y.y,z:p.z+p.tz*u+p.tx*v})
    if(t>=12&&!Number.isFinite(arrival)&&trams.some(q=>Math.abs(q.y-y.y)<2&&Math.hypot(p.x-q.x,p.z-q.z)<23&&(q.doors||Math.abs(q.speed)<2)))arrival=clock
    const watch=Number.isFinite(arrival)?clock-arrival:-1
    if(!sofa){sofa=couch();group.add(sofa)}
    sofa.visible=true
    sofa.position.set(p.x,y.y+.69-.505*lower,p.z)
    sofa.rotation.y=yaw+Math.PI
    for(const side of [-1,1]){
      const feet=at(side*(1.22-.79*sit),-.73*around+.61*sit)
      const seated=t>=12.4
      people.push({...feet,id:moverId(side),d:(feet.x-eye.x)**2+(feet.z-eye.z)**2,
        yaw:yaw+side*Math.PI/2*(1-sit),speed:t<8?.87:around>0&&!seated?.68:0,
        pose:seated?'sit':t<8||around>0?'walk':'stand',seat:.485,
        bow:lower*.58*(1-around)+.28*Math.sin(sit*Math.PI),
        hands:t<9.6?{left:[-.27,.76-.49*lower,-.32],right:[.27,.76-.49*lower,-.32]}:undefined,
        look:watch>=0&&watch<2?[-.66,.08]:watch>=2&&watch<6?[side*.84,-.86]:[0,-.08]})
    }
  }
}
