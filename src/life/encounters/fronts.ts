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
  function select(ctx:HetkiFrame,eye:Spot,clock:number){
    if(ctx.stories&&!ctx.stories.wants('terrace')||ctx.season!=='spring'||ctx.weather!=='clear'||ctx.hour<10||ctx.hour>17||!ground.tiles||!fronts)return false
    const sun=sunPosition(Math.floor(clock/60)/60,'spring'),yaw=Math.atan2(-sun.x,-sun.z)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const tile=ground.tiles.get(cellKey(eye.x+i*SIZE,eye.z+j*SIZE))
      if(!tile||!tile.buildings)continue
      let list=known.get(tile)
      if(!list){
        if(!ways(eye.x,eye.z,1))continue
        list=[]
        for(const b of tile.buildings)for(const row of frontsOf(fronts,tile,b)){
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
          // Each chair keeps its owner. As the shade advances, the displaced
          // guests fill a second row from the sunny end, leaving the tables behind.
          const places:number[]=[],front:number[]=[]
          for(let n=0;n<8;n++){
            const along=(n-3.5)*1.1,x=p.x+along*dx,z=p.z+along*dz
            places.push(sunlit(ground,x,p.y+1.18,z,sun)?n:NaN)
            if(sunlit(ground,x+.78*dz,p.y+1.18,z-.78*dx,sun))front.push(n+8)
          }
          const left=Number.isFinite(places[0])
          // When fewer than eight places are sunny, keep the others seated
          // at the edge of the shade until the whole terrace closes.
          if(front.length||places.some(Number.isFinite)){
            const missing=places.filter(Number.isNaN).length
            for(let i=0;i<8&&front.length<missing;i++){
              const slot=left?8+i:15-i
              if(!front.includes(slot))left?front.push(slot):front.unshift(slot)
            }
          }
          if(left)front.reverse()
          for(let i=0;i<8;i++){
            const n=left?7-i:i
            if(!Number.isFinite(places[n])&&front.length)places[n]=front.pop()!
          }
          p.previous=p.minute===minute-1?p.places:places
          p.places=places
          p.minute=minute
        }
        const seats=p.places!
        if(!seats.some(Number.isFinite))continue
        if(ctx.stories&&!ctx.stories.show('terrace',p))continue
        return {p,seats,dx,dz,yaw,sun}
      }
    }
    return false
  }
  function windows(ctx:HetkiFrame,eye:Spot){
    const site=select(ctx,eye,ctx.clock??ctx.time)
    if(!site)return
    const {p,dx,dz}=site
    return (spot:Spot)=>{
      const x=spot.x-p.x,z=spot.z-p.z
      return Math.abs(x*dx+z*dz)>4.65||Math.abs(x*dz-z*dx)>1.5||Math.abs(spot.y-p.y)>2
    }
  }
  function draw(ctx:HetkiFrame,eye:Spot,clock:number,blocked:(p:Spot,r:number)=>boolean){
    const site=select(ctx,eye,clock)
    if(!site)return false
    const {p,seats,dx,dz,yaw,sun}=site
    for(let n=0;n<8;n++){
      const here=seats[n],then=p.previous![n],tableAt=(n-3)*1.1
      if(!(n%2))table(transform(null,p.x+tableAt*dx,p.y,p.z+tableAt*dz,0,p.yaw))
      if(!Number.isFinite(here))continue
      const t=smooth((clock%60)/4),moving=t<1&&Number.isFinite(then)&&then!==here
      const slot=moving?then%8+(here%8-then%8)*smooth((t-.18)/.82):here%8
      const along=(slot-3.5)*1.1
      const r=moving?.78*(then>=8?1:smooth(t/.18))*(here>=8?1:smooth((1-t)/.18)):here>=8?.78:0
      const a=p.x+along*dx+r*dz,b=p.z+along*dz-r*dx
      if(blocked({x:a,y:p.y,z:b},.49))continue
      const id=castId(p.id,n),hop=moving?.085*Math.abs(Math.sin(t*Math.PI*5)):0
      const seat=transform(null,a,p.y+hop,b,0,yaw)
      chair(seat)
      if(n%4===0)rug(seat)
      people.draw({id,x:a,y:p.y+hop,z:b,yaw,pose:'sit',seat:.46,tall:1,sunbath:true,
        look:[0,moving?-.2:Math.asin(sun.y)*.65],
        hands:moving?{left:[-.27,.74,.1],right:[.27,.74,.1]}:undefined},clock)
    }
    return true
  }
  return {draw,windows}
}
