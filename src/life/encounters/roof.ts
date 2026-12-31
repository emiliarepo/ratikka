import {smooth} from '../../core/route.js'
import {cellKey,SIZE,type Tile} from '../../town/ground/spatial.js'
import {frontsOf} from '../../town/buildings/shopfronts/model.js'
import {transform,type Part} from '../people/kit.js'
import {apart} from '../walkers/windows.js'
import {castId,standing,type Company} from './company.js'
import type {Land,Spot,Ways} from './clearing.js'
import type {HetkiFrame} from './index.js'

interface Eaves extends Spot {id:string;dx:number;dz:number;top:number}
const paving=new Set(['pavement','asphalt pavement','setts','granite','gravel','concrete'])

/** A flat roof over a broad pavement. Keep the walking line on the street side of the tape. */
function ledge(tile:Pick<Tile,'x'|'z'>&Partial<Pick<Tile,'buildings'>>,fronts:unknown,ground:Land,ways:Ways):Eaves|undefined{
  for(const b of tile.buildings??[]){
    if(b.mesh!==false||typeof b.top!=='number'||typeof b.base!=='number'||b.top-b.base>18)continue
    for(const {wall:[x,z,u,v],doors} of frontsOf(fronts,tile,b)){
      const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
      for(let t=6;t<=length-6;t+=4){
        if(doors.some(d=>Math.abs(d.x-t)<3.6))continue
        const a=x+t*dx,c=z+t*dz,lines=ways(a,c,10)
        if(!lines)continue
        const y=ground.surface(a-dz*2,c+dx*2).y
        if(b.top-y<4||b.top-y>17)continue
        let clear=true
        for(let n=-5;n<=5&&clear;n+=.55)for(let m=.65;m<=4.6;m+=.5){
          const xx=a+dx*n-dz*m,zz=c+dz*n+dx*m,p=ground.surface(xx,zz)
          if(p.blocked||p.missing||Math.abs(p.y-y)>.23||!paving.has(p.kind)||
            m<2.8&&lines.some(l=>apart(xx,zz,l)<1.02)){clear=false;break}
        }
        if(clear)return {x:a,z:c,y,dx,dz,top:b.top,id:b.id}
      }
    }
  }
}

export function roofSnow(part:Part,people:Company,ground:Land,ways:Ways,fronts:unknown){
  const sites=new WeakMap<object,Eaves|null>()
  const trestle=part(2,({box})=>{
    for(const s of [-1,1])for(const end of [-1,1])box(0xe9a33e,s*.25,.45,end*.46,.055,.96,.08,0,0,s*.48)
    box(0xc42219,0,.84,0,.13,.23,1.35)
    for(let i=-2;i<=2;i++)box(0xfff8d9,0,.84,i*.27,.14,.23,.13)
  })
  const tape=part(1,({box})=>{
    box(0xfff4da,0,0,0,6.6,.105,.022)
    for(let i=-9;i<=9;i++)box(0xcd1919,i*.35,0,0,.175,.105,.026)
  })
  const snow=part(28,({ball})=>ball(0xf6faff,0,0,0,.24,.18,.22))
  const shovel=part(1,({box})=>{
    box(0xa87a4a,0,.7,0,.055,1.32,.055)
    box(0xe74a18,0,.09,0,.54,.19,.38)
    box(0x282f35,0,1.35,0,.19,.05,.05)
  })
  const whistle=part(1,({box})=>box(0xd7e9ed,0,0,0,.047,.045,.105))
  let last=-Infinity
  return (ctx:HetkiFrame,eye:Spot,clock:number,blocked:(p:Spot,r:number)=>boolean)=>{
    if(ctx.stories&&!ctx.stories.wants('roof')||ctx.season!=='winter'||ctx.hour<8||ctx.hour>=16||!ground.tiles||!fronts)return false
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const tile=ground.tiles.get(cellKey(eye.x+i*SIZE,eye.z+j*SIZE))
      if(!tile?.buildings)continue
      if(!sites.has(tile)&&ways(eye.x,eye.z,1))sites.set(tile,ledge(tile,fronts,ground,ways)??null)
      const p=sites.get(tile)
      if(!p||Math.hypot(p.x-eye.x,p.z-eye.z)>70||Math.abs(eye.y-p.y)>22)continue
      const {x,y,z,dx,dz,top}=p,yaw=Math.atan2(-dz,dx),base=transform(null,x,y,z,0,yaw)
      const at=(s:number,r:number)=>({x:x+s*dx-r*dz,y,z:z+s*dz+r*dx})
      const guard=at(-3.95,2.1),pile=at(0,1.48)
      if(blocked(guard,.63)||ctx.stories&&!ctx.stories.show('roof',p))continue
      const t=clock%28,signal=t>=11.4&&t<12.6,stop=t>=11.4&&t<21||blocked(pile,2.25)
      if(signal&&clock-last>2&&Math.hypot(x-eye.x,z-eye.z)<35){ctx.whistle?.();last=clock}
      for(const s of [-1,1])trestle(base,undefined,s*3.3,0,2)
      tape(base,undefined,0,.84,2.55)
      for(let n=0;n<11;n++)snow(base,undefined,(n-5)*.37,.1+.13*Math.cos(n*1.7)**2,1.3+.32*Math.sin(n*2),0,n,0,1.6,1.45,1.5)
      const work={kind:'work' as const,top:0xff7816,bottom:0x293d53,cap:0xffd12c}
      const watcher={...guard,id:castId(p.id,0),yaw:yaw-1.91,tall:1}
      people.draw({...watcher,wears:'hardhat',dress:work,look:[0,stop?0:.61],
        hands:signal?{right:[.04,1.54,-.17],left:[-.72,1.41,0]}:undefined},clock)
      if(signal)whistle(standing(watcher),undefined,0,1.55,-.155)
      const stroke=stop?0:smooth((t%4)/1.15)*(1-smooth((t%4-1.3)/1.4))
      const worker={...at(0,-.83),y:top,id:castId(p.id,1),yaw:yaw+Math.PI,tall:1}
      people.draw({...worker,wears:'hardhat',dress:work,bow:.16+stroke*.52,look:[0,-.5],
        hands:{right:[.08,1.14-stroke*.23,-.27],left:[0,.75-stroke*.22,-.35-stroke*.23]}},clock)
      shovel(standing(worker),undefined,0,.04,-.43-stroke*.58,.2+stroke*.55)
      if(!stop)for(let n=0;n<12;n++){
        const age=t%4-1.05-.032*n
        if(age<0)continue
        const h=top-y+.14-4.9*age*age
        if(h<0)continue
        const size=.48+.72*Math.sin(n*3.7)**2
        snow(base,undefined,.54*Math.sin(n*4.3)*(1+age),h,.18+age*(.64+.23*Math.cos(n)),age*n,n,0,size,size,size)
      }
      // One walker takes the long way. The next slips behind the trestles in the pause.
      for(const n of [0,1]){
        const f=(t-(n?12.4:1))/8
        if(f<0||f>1)continue
        const along=10*f-5,across=n?.86:1.55+2.16*smooth(Math.min(f,1-f)*9)
        const point=at(along,across)
        if(blocked(point,.68))continue
        const turn=n?0:f<.11?1.06:f>.89?-1.06:0
        people.draw({...point,id:castId(p.id,2+n),yaw:yaw-Math.PI/2+turn,speed:1.25,pose:'walk',
          fade:Math.min(1,f*12,(1-f)*12),look:n?[.12,.28]:[0,.05]},clock,10*f)
      }
      return true
    }
    return false
  }
}
