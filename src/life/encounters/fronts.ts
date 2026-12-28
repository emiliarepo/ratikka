import {cellKey,SIZE,type Tile,type Building} from '../../town/ground/spatial.js'
import {eatery,frontsOf,type StreetRow} from '../../town/buildings/shopfronts/model.js'
import {sunPosition} from '../../render/weather.js'
import {transform,type Part} from '../people/kit.js'
import {castId,type Company} from './company.js'
import type {Land,Spot,Ways} from './clearing.js'
import {apart} from '../walkers/windows.js'
import {smooth} from '../../core/route.js'
import type {HetkiFrame} from './index.js'

interface Front extends Spot {yaw:number;id:string;minute?:number;places?:number[];previous?:number[]}

const bounds=new WeakMap<Building,number[]>()
function footprint(b:Building){
  let box=bounds.get(b)
  if(!box){
    box=[Infinity,Infinity,-Infinity,-Infinity]
    for(const [outline] of b.rings)for(const [x,z] of outline){
      box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],z)
      box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],z)
    }
    bounds.set(b,box)
  }
  return box
}

/** Cast a ray from a seated face to the sun through the surrounding building footprints. */
function sunlit(ground:Land,x:number,y:number,z:number,sun:ReturnType<typeof sunPosition>){
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const tile=ground.tiles?.get(cellKey(x+i*SIZE,z+j*SIZE))
    for(const b of tile?.buildings??[]){
      if(typeof b.top!=='number'||b.top<=y)continue
      const horizon=(b.top-y)/sun.y
      const [west,north,east,south]=footprint(b)
      const u=x+sun.x*horizon,v=z+sun.z*horizon
      if(west>Math.max(x,u)||east<Math.min(x,u)||north>Math.max(z,v)||south<Math.min(z,v))continue
      for(const polygon of b.rings)for(const ring of polygon){
        let [a,c]=ring[ring.length-1]
        for(const [u,v] of ring){
          const dx=u-a,dz=v-c,cross=sun.x*dz-sun.z*dx
          const t=((a-x)*dz-(c-z)*dx)/cross
          const along=((a-x)*sun.z-(c-z)*sun.x)/cross
          if(t>.01&&t<horizon&&along>=0&&along<=1)return false
          a=u;c=v
        }
      }
    }
  }
  return true
}

function terrace(row:StreetRow,ground:Land,ways:Ways):Front|undefined{
  const [x,z,u,v]=row.wall,length=Math.hypot(u-x,v-z)
  const dx=(u-x)/length,dz=(v-z)/length
  for(const shop of row.shops){
    if(!eatery(shop.kind)||length<9.6)continue
    const centre=Math.max(4.8,Math.min(length-4.8,shop.x))
    if(row.doors.some(d=>Math.abs(d.x-centre)<4.8))continue
    const at=(s:number,r:number)=>({x:x+dx*(centre+s)-dz*r,y:shop.y,z:z+dz*(centre+s)+dx*r})
    const lines=ways(x+dx*centre,z+dz*centre,8)
    if(!lines)continue
    let clear=true
    for(let n=-11;n<=11&&clear;n++)for(const r of [.48,1.24,2.1]){
      const p=at(n*.4,r),foot=ground.surface(p.x,p.z)
      if(foot.blocked||foot.missing||Math.abs(foot.y-shop.y)>.2||!['asphalt pavement','pavement','granite','gravel','setts','ground'].includes(foot.kind)||
        lines.some(l=>apart(p.x,p.z,l)<1.08)){clear=false;break}
    }
    if(!clear)continue
    const p=at(0,1.25)
    return {...p,y:ground.surface(p.x,p.z).y,yaw:Math.atan2(dz,-dx),id:shop.id}
  }
}

export function terraces(part:Part,people:Company,ground:Land,ways:Ways,fronts:unknown){
  const known=new WeakMap<Pick<Tile,'props'|'plants'>,Front[]>()
  const rug=part(2,({box})=>box(0x9b2d42,0,.62,-.21,.48,.11,.44))
  const chair=part(8,({box})=>{
    box(0xa05639,0,.427,0,.53,.056,.47)
    box(0xa05639,0,.73,.23,.53,.28,.05)
    for(const s of [-1,1])for(const t of [-1,1])box(0x414442,.21*s,t>0?.36:.2,.2*t,.04,t>0?.72:.4,.04)
  })
  const table=part(4,({box,ball})=>{
    box(0x4c4946,0,.37,0,.083,.74,.083)
    box(0x905637,0,.75,0,.62,.06,.65)
    for(const s of [-1,1])ball(0xfaf1d9,s*.19,.832,0,.057,.063,.057)
  })
  return (ctx:HetkiFrame,eye:Spot,clock:number,blocked:(p:Spot,r:number)=>boolean)=>{
    if(ctx.season!=='spring'||ctx.weather!=='clear'||ctx.hour<10||ctx.hour>17||!ground.tiles||!fronts)return false
    const sun=sunPosition(Math.floor(clock/60)/60,'spring'),yaw=Math.atan2(-sun.x,-sun.z)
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
        if(Math.hypot(eye.x-p.x,eye.z-p.z)>64||Math.abs(eye.y-p.y)>12||Math.cos(yaw-p.yaw)<.35)continue
        const dx=Math.cos(p.yaw),dz=-Math.sin(p.yaw)
        const minute=Math.floor(clock/60)
        if(p.minute!==minute){
          const places:number[]=[]
          for(let n=0;n<8;n++){
            const along=(n-3.5)*1.1,x=p.x+along*dx,z=p.z+along*dz
            let offset=NaN
            for(const r of [0,.62,-.62])if(sunlit(ground,x+r*dz,p.y+1.18,z-r*dx,sun)){offset=r;break}
            places.push(offset)
          }
          p.previous=p.minute===minute-1?p.places:places
          p.places=places
          p.minute=minute
        }
        const seats=p.places!
        if(!seats.some(Number.isFinite))continue
        for(let n=0;n<8;n++){
          const along=(n-3.5)*1.1,here=seats[n],then=p.previous![n]
          const x=p.x+along*dx,z=p.z+along*dz
          if(!(n%2))table(transform(null,x+.55*dx,p.y,z+.55*dz,0,p.yaw))
          const t=smooth((clock%60)/2.5),moving=t<1&&Number.isFinite(then)&&Number.isFinite(here)&&then!==here
          const r=moving?then+(here-then)*t:here||0
          const a=x+r*dz,b=z-r*dx
          if(blocked({x:a,y:p.y,z:b},.49))continue
          chair(transform(null,a,p.y+(moving?.15:0),b,0,yaw))
          if(!Number.isFinite(here))continue
          const id=castId(p.id,n)
          if(!moving&&n%4===0)rug(transform(null,a,p.y,b,0,yaw))
          people.draw({id,x:a,y:p.y,z:b,yaw,pose:moving?'walk':'sit',seat:.46,tall:1,sunbath:!moving,
            speed:moving?.39:0,look:[0,moving?-.2:Math.asin(sun.y)*.65],
            hands:moving?{left:[-.27,.74,.1],right:[.27,.74,.1]}:undefined},clock,t*.62)
        }
        return true
      }
    }
    return false
  }
}
