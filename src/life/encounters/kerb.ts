import {cellKey,SIZE} from '../../town/ground/spatial.js'
import {smooth} from '../../core/route.js'
import {transform,type Part} from '../people/kit.js'
import {apart} from '../walkers/windows.js'
import {castId,standing,type Company} from './company.js'
import type {Land,Spot,Ways} from './clearing.js'
import type {HetkiFrame} from './index.js'

type Blocked=(p:Spot,r:number)=>boolean
type LocalTile=NonNullable<ReturnType<NonNullable<Land['tiles']>['get']>>
type Bay=LocalTile['props'][number]
const paving=new Set(['pavement','asphalt pavement','setts','granite','gravel','ground','concrete'])

/** A clear strip beside a pair of parked cars, outside the through route. */
export function strip(ground:Land,ways:Ways,a:Spot,b:Spot){
  const length=Math.hypot(b.x-a.x,b.z-a.z),lines=ways(a.x,a.z,length+2)
  if(!lines)return false
  const steps=Math.ceil(length/.35)
  for(let i=0;i<=steps;i++){
    const x=a.x+(b.x-a.x)*i/steps,z=a.z+(b.z-a.z)*i/steps,p=ground.surface(x,z,a.y)
    if(p.blocked||p.missing||!paving.has(p.kind)||Math.abs(p.y-a.y)>.19||lines.some(line=>apart(x,z,line)<1.05))return false
  }
  return true
}

function pair(tile:LocalTile,ground:Land,ways:Ways){
  const cars=tile.props.filter(p=>p[0]==='parked_car')
  for(const a of cars)for(const b of cars){
    const dx=b[1]-a[1],dz=b[3]-a[3],length=Math.hypot(dx,dz)
    if(length<4.9||length>7||Math.abs(a[2]-b[2])>.15||Math.cos(a[4]-b[4])<.98)continue
    const u=Math.cos(a[4]),v=Math.sin(a[4])
    if(dx*u+dz*v<length-.025)continue
    for(const side of [-1,1]){
      const foot=(p:Bay)=>({x:p[1]-v*side*1.52-u*1.95,y:p[2],z:p[3]+u*side*1.52-v*1.95})
      const start=foot(a),end=foot(b)
      if(strip(ground,ways,start,end))return {a,b,start,end,side,u,v,length}
    }
  }
  return null
}

export function kerb(part:Part,people:Company,ground:Land,ways:Ways){
  const pairs=new WeakMap<LocalTile,ReturnType<typeof pair>>()
  const snow=part(10,({ball})=>ball(0xe4eff7,0,0,0,1,1,1))
  const brushHead=part(1,({box})=>{
    box(0xe9a33b,0,0,0,.045,.045,1.08)
    box(0x282e37,0,-.04,-.52,.23,.09,.08)
  })
  const tool=part(2,({box})=>{
    box(0xc69b61,0,.62,0,.045,1.22,.045)
    box(0xdd3f26,0,.12,0,.39,.25,.07)
    box(0x263345,0,1.25,0,.2,.045,.045)
  })
  return (ctx:HetkiFrame,eye:Spot,clock:number,blocked:Blocked)=>{
    if(ctx.season!=='winter'||ctx.hour<6||ctx.hour>=20||!ground.tiles)return false
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const tile=ground.tiles.get(cellKey(eye.x+i*SIZE,eye.z+j*SIZE))
      if(!tile)continue
      if(!pairs.has(tile)&&ways(eye.x,eye.z,1))pairs.set(tile,pair(tile,ground,ways))
      const found=pairs.get(tile)
      if(!found)continue
      const {a,b,start,end,u,v,side,length}=found
      if(Math.hypot(start.x-eye.x,start.z-eye.z)>68||Math.abs(start.y-eye.y)>12)continue
      const t=clock%28,travel=smooth((t-10)/5)-smooth((t-23)/5)
      const brush=t>=6&&t<8,shock=t>=8&&t<10,moving=t>=10&&t<15||t>=23
      const dig=!brush&&!shock&&!moving,stroke=Math.sin(clock*4)
      const x=start.x+(end.x-start.x)*travel,z=start.z+(end.z-start.z)*travel,y=ground.surface(x,z).y
      if(blocked({x,y,z},.9))continue
      const yaw=brush?Math.atan2(-v*side+u*.14,u*side+v*.14):moving?Math.atan2(-u,-v)+(t>=23?Math.PI:0):Math.atan2(-v*side,u*side)
      const person={x,y,z,yaw,id:castId(a[6],0),tall:1}
      const lift=dig?.15*(1+stroke):brush?.4:0
      people.draw({...person,speed:moving?1.2:0,bow:dig?.5-lift:brush?.7:0,rise:brush?-.25:0,
        look:shock?[.85*Math.sin(t*7),.12]:[0,-.35],hands:moving?undefined:{
          right:brush?[.12,.64,-.48]:[.17,.82+lift,-.4],left:shock?[-.16,1.61,-.19]:[.08,.54+lift,-.51]}},clock,travel*length)
      const frame=standing(person)
      if(brush)brushHead(frame,undefined,.1+.13*stroke,.61,-.95)
      tool(frame,undefined,brush||moving?.35:.12,dig?lift:0,brush||moving?.05:-.68,dig?.37:0,0,0)
      for(const car of [a,b]){
        const base=transform(null,car[1],car[2],car[3],0,Math.atan2(-u,-v))
        const left=1-smooth((t-(car===a?0:15))/6)
        snow(base,undefined,0,1.45,0,0,0,0,.84,.16,1.15)
        if(left>.01)snow(base,undefined,-side*.84,.15,1.92,0,0,0,.49,.42*left,.74)
        if(car===a&&t<8)snow(base,undefined,0,.53,2.13,0,0,0,.56,.18*(1-smooth((t-6)/2)),.22)
      }
      return true
    }
    return false
  }
}
