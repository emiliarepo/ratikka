import {cellKey,SIZE,type Tile} from '../../town/ground/spatial.js'
import {eatery,frontsOf,type StreetRow} from '../../town/buildings/shopfronts/model.js'
import {sunPosition} from '../../render/weather.js'
import {transform,type Part} from '../people/kit.js'
import {castId,type Company} from './company.js'
import type {Land,Spot,Ways} from './clearing.js'
import {strip} from './kerb.js'
import type {HetkiFrame} from './index.js'

interface Front extends Spot {yaw:number;id:string}
function terrace(row:StreetRow,ground:Land,ways:Ways):Front|undefined{
  const [x,z,u,v]=row.wall,length=Math.hypot(u-x,v-z)
  const dx=(u-x)/length,dz=(v-z)/length
  for(const shop of row.shops){
    if(!eatery(shop.kind)||shop.width<3||row.doors.some(d=>Math.abs(d.x-shop.x)<1.9))continue
    const at=(s:number,r:number)=>({x:x+dx*(shop.x+s)-dz*r,y:shop.y,z:z+dz*(shop.x+s)+dx*r})
    if(![.75,1.25,1.7].every(r=>strip(ground,ways,at(-1.3,r),at(1.3,r))))continue
    const p=at(0,1.25)
    return {...p,y:ground.surface(p.x,p.z).y,yaw:Math.atan2(dz,-dx),id:shop.id}
  }
}

export function terraces(part:Part,people:Company,ground:Land,ways:Ways,fronts:unknown){
  const known=new WeakMap<Pick<Tile,'props'|'plants'>,Front[]>()
  const chair=part(2,({box})=>{
    box(0xa05639,0,.427,0,.53,.056,.47)
    box(0xa05639,0,.73,.23,.53,.28,.05)
    for(const s of [-1,1])for(const t of [-1,1])box(0x414442,.21*s,t>0?.36:.2,.2*t,.04,t>0?.72:.4,.04)
  })
  const table=part(1,({box,ball})=>{
    box(0x4c4946,0,.37,0,.083,.74,.083)
    box(0x905637,0,.75,0,.62,.06,.65)
    for(const s of [-1,1])ball(0xfaf1d9,s*.19,.832,0,.057,.063,.057)
  })
  return (ctx:HetkiFrame,eye:Spot,clock:number,blocked:(p:Spot,r:number)=>boolean)=>{
    if(ctx.season!=='spring'||ctx.weather!=='clear'||ctx.hour<10||ctx.hour>17||!ground.tiles||!fronts)return false
    const sun=sunPosition(ctx.hour,'spring'),yaw=Math.atan2(-sun.x,-sun.z)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const tile=ground.tiles.get(cellKey(eye.x+i*SIZE,eye.z+j*SIZE))
      if(!tile||!tile.buildings)continue
      let list=known.get(tile)
      if(!list){
        if(!ways(eye.x,eye.z,1))continue
        list=[]
        for(const b of tile.buildings)for(const row of frontsOf(fronts,b)){
          const site=terrace(row,ground,ways)
          if(site)list.push(site)
        }
        known.set(tile,list)
      }
      for(const p of list){
        if(Math.hypot(eye.x-p.x,eye.z-p.z)>64||Math.abs(eye.y-p.y)>12||Math.cos(yaw-p.yaw)<.35||blocked(p,1.45))continue
        table(transform(null,p.x,p.y,p.z,0,p.yaw))
        for(const s of [-1,1]){
          const x=p.x+s*.88*Math.cos(p.yaw),z=p.z-s*.88*Math.sin(p.yaw)
          chair(transform(null,x,p.y,z,0,yaw))
          people.draw({id:castId(p.id,s),x,y:p.y,z,yaw,pose:'sit',seat:.46,tall:1,sunbath:true,look:[0,Math.asin(sun.y)*.65]},clock)
        }
        return true
      }
    }
    return false
  }
}
