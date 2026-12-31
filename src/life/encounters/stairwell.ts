import {smooth} from '../../core/route.js'
import {cellKey,SIZE,type Tile} from '../../town/ground/spatial.js'
import {frontsOf,type StreetRow} from '../../town/buildings/shopfronts/model.js'
import {transform,type Part} from '../people/kit.js'
import {castId,standing,type Company} from './company.js'
import type {Land,Spot,Ways} from './clearing.js'
import {apart} from '../walkers/windows.js'
import type {HetkiFrame} from './index.js'

interface Front extends Spot {yaw:number;id:string;wait?:number}

function doorway(row:StreetRow,ground:Land,ways:Ways):Front|undefined{
  const [x,z,u,v]=row.wall,length=Math.hypot(u-x,v-z)
  const dx=(u-x)/length,dz=(v-z)/length
  if(row.doorway)return
  for(const d of row.doors){
    if(!d.id||d.x<2.1||d.x>length-2.1)continue
    const at=(s:number,r:number)=>({x:x+dx*(d.x+s)-dz*r,y:d.y,z:z+dz*(d.x+s)+dx*r})
    const door=at(0,.39),lines=ways(door.x,door.z,6)
    if(!lines)continue
    let clear=true
    for(let i=-6;i<=6;i++){
      const p=at(i/3,1.35),foot=ground.surface(p.x,p.z)
      if(foot.blocked||foot.missing||Math.abs(foot.y-d.y)>.19||!['pavement','asphalt pavement','gravel','ground','granite','setts'].includes(foot.kind)||
        lines.some(l=>apart(p.x,p.z,l)<1.05)){clear=false;break}
    }
    if(clear)return {...door,yaw:Math.atan2(dz,-dx),id:d.id}
  }
}

export function stairwell(part:Part,people:Company,ground:Land,ways:Ways,fronts:unknown){
  const known=new WeakMap<Pick<Tile,'props'|'plants'>,Front[]>()
  const hall=part(1,({box})=>{
    box(0xe4b67a,0,1.15,.12,1.39,2.18,.025)
    for(let i=0;i<5;i++)box(0xa3886d,-.31,.13+i*.143,.08+i*.006,.65,.115,.045)
    for(let i=0;i<6;i++)box(0x70604a,.44,1.22-i*.116,.073,.36,.099,.042)
    box(0x514330,.44,1.61,.08,.37,.45,.04)
    for(let i=0;i<5;i++)box(0xffedcd,.44,1.75-i*.067,.051,.23,.024,.021)
  },'lamp')
  const leaf=part(1,({box})=>{
    for(const x of [.067,1.31])box(0x634733,x,1.16,0,.135,2.16,.061)
    box(0x634733,.69,.43,0,1.38,.71,.065)
    box(0x634733,.69,2.145,0,1.38,.19,.065)
    box(0xc9ae72,1.25,1.05,-.09,.042,.38,.075)
  })
  const pane=part(1,({box})=>box(0x879a98,.69,1.41,0,1.12,1.29,.031),'glass')
  const silhouette=part(1,({ball})=>{
    ball(0x423e38,0,1.6,0,.123,.155,.018)
    ball(0x423e38,0,1.09,0,.24,.43,.018)
  })
  const bag=part(1,({ball})=>{
    ball(0x1d343b,.34,.51,-.08,.182,.238,.16)
    ball(0x1d343b,.34,.76,-.08,.056,.065,.044)
  })
  return (ctx:HetkiFrame,eye:Spot,clock:number,walker?:Spot|null)=>{
    if(ctx.stories&&!ctx.stories.wants('door')||ctx.hour<7||ctx.hour>=22||!ground.tiles||!fronts)return false
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const tile=ground.tiles.get(cellKey(eye.x+i*SIZE,eye.z+j*SIZE))
      if(!tile?.buildings)continue
      let list=known.get(tile)
      if(!list){
        if(!ways(eye.x,eye.z,1))continue
        list=[]
        for(const b of tile.buildings)for(const row of frontsOf(fronts,tile,b)){
          const door=doorway(row,ground,ways)
          if(door)list.push(door)
        }
        known.set(tile,list)
      }
      for(const p of list){
        if(Math.hypot(eye.x-p.x,eye.z-p.z)>44||Math.abs(eye.y-p.y)>8)continue
        if(ctx.stories&&!ctx.stories.show('door',p))continue
        const t=clock%16,cycle=Math.floor(clock/16)
        const close=(q:Spot)=>Math.hypot(q.x-p.x,q.z-p.z)<2.35&&Math.abs(q.y-p.y)<2.4
        if(t<8&&(walker&&close(walker)||ctx.people?.some(close)))p.wait=cycle
        const shy=p.wait===cycle,peek=shy?0:smooth(t*2)*(1-smooth((t-1.6)*2))
        const leave=shy?0:smooth(t-6)*(1-smooth(t-8))
        const base=transform(null,p.x,p.y,p.z,0,p.yaw)
        const hinge=transform(base,-.69,0,0,0,.68*peek+1.39*leave)
        hall(base)
        leaf(hinge)
        pane(hinge)
        if((shy||t<6.45)&&peek<.35)silhouette(base,undefined,.17,.02,.04)
        const place=(side:number,out:number)=>{
          const x=p.x+side*Math.cos(p.yaw)-out*Math.sin(p.yaw),z=p.z-side*Math.sin(p.yaw)-out*Math.cos(p.yaw)
          return {x,y:ground.surface(x,z).y,z}
        }
        if(t>=1&&t<=4.6&&!shy){
          const q=place(2-4*(t-1)/3.6,.96)
          people.draw({...q,id:castId(p.id,0),yaw:p.yaw+Math.PI/2,pose:'walk',speed:1.11,
            fade:Math.min(1,(t-1)*3,(4.6-t)*3),look:[-.38,0]},clock,(t-1)*1.11)
        }
        if(peek>.35||!shy&&t>6.45&&t<10.8){
          const go=smooth((t-6.45)/1.44),away=Math.max(0,t-9)
          const q=place(peek?.53:.23+away*.97,peek?.18:.17+.79*go)
          const person={...q,y:p.y,id:castId(p.id,1),yaw:p.yaw-Math.PI/2*smooth(away*4)}
          people.draw({...person,pose:away||go>0&&go<1?'walk':'stand',speed:away?1.4:0,
            bow:peek*.19,look:[peek?.6:Math.sin(t*5)*.8,0],hands:{right:[.34,.8,-.08]},
            fade:peek||Math.min(1,(t-6.45)*4,(10.8-t)*3)},clock,go+away*1.4)
          bag(standing(person))
        }
        return true
      }
    }
    return false
  }
}
