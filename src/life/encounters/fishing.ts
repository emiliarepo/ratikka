import {cellKey,SIZE} from '../../town/ground/spatial.js'
import {smooth} from '../../core/route.js'
import {castId,type Company} from './company.js'
import {transform,type Part} from '../people/kit.js'
import type {Land,Spot,Ways} from './clearing.js'
import type {HetkiFrame} from './index.js'

interface Bay extends Spot {dx:number;dz:number;bank:Spot}
type FrozenGround=Pick<Land,'surface'>

/** The sea shader only freezes a thin strip beside the bank. Material 255 above
 * sea level is surveyed inland water and its winter surface carries snow. */
export function fishingBay(ground:FrozenGround,ways:Ways,x0:number,z0:number):Bay|null|undefined{
  const path=ways(x0+SIZE/2,z0+SIZE/2,SIZE*.7)
  if(!path)return
  let best:Bay|null=null,nearest=36
  for(const [x,z,u,v] of path){
    const len=Math.hypot(u-x,v-z)
    if(len<2)continue
    for(let n=1;n<len;n+=9){
      const a=x+(u-x)*n/len,b=z+(v-z)*n/len
      for(const sign of [-1,1]){
        const dx=(u-x)*sign/len,dz=(v-z)*sign/len
        for(let distance=10;distance<nearest;distance+=8){
          const cx=a-dz*distance,cz=b+dx*distance
          if(cx<x0+27||cx>x0+SIZE-27||cz<z0+27||cz>z0+SIZE-27)continue
          const p=ground.surface(cx,cz)
          if(p.id!==255||p.kind!=='water'||p.missing||p.y<.8)continue
          const bank=ground.surface(a,b)
          if(bank.blocked||bank.missing||bank.kind==='bridge'||bank.y<p.y||bank.y-p.y>3)continue
          const same=(along:number,out:number)=>{
            const q=ground.surface(cx+along*dx-out*dz,cz+along*dz+out*dx)
            return q.id===255&&q.kind==='water'&&!q.missing&&Math.abs(q.y-p.y)<.055
          }
          // Check both sides of the holes, including the walk to the spare one.
          let clear=true
          for(let s=-24;s<=24&&clear;s+=2)for(const r of [-6,-2,0,3,7]){
            if(!same(s,r)){clear=false;break}
          }
          for(let r=1;r<distance&&clear;r++){
            const q=ground.surface(a-dz*r,b+dx*r)
            if(q.missing||q.kind==='bridge'||q.y>bank.y+.45||q.blocked&&q.kind!=='water')clear=false
          }
          if(clear){nearest=distance;best={x:cx,y:p.y,z:cz,dx,dz,bank}}
        }
      }
    }
    if(nearest===10)break
  }
  return best
}

export function iceFishing(part:Part,people:Company,ground:Land,ways:Ways){
  const cache=new WeakMap<object,Bay|null>()
  const seat=part(3,({box})=>{
    box(0xe35419,0,.2,0,.41,.38,.35)
    box(0x273c49,0,.39,0,.43,.045,.36)
    box(0xfcf1c2,0,.23,.18,.26,.064,.014)
  })
  const flask=part(1,({box,ball})=>{
    box(0xc71724,0,.137,0,.102,.268,.102)
    ball(0xc71724,0,.262,0,.052,.04,.052)
    box(0xe8e5cf,0,.295,0,.088,.073,.088)
  })
  const hole=part(4,({ball})=>{
    ball(0xe2ebef,0,.018,0,.32,.052,.29)
    ball(0x102838,0,.074,0,.173,.013,.16)
  })
  const rod=part(3,({box})=>{
    box(0xf15027,0,0,-.08,.044,.045,.23)
    box(0x1e313a,0,0,-.36,.018,.021,.42)
  })
  const line=part(3,({box})=>box(0x495960,0,-.5,0,.009,1,.009))
  const catchFish=part(1,({ball})=>{
    ball(0xdce9f0,0,0,0,.047,.106,.032)
    ball(0x7796a4,-.031,0,0,.019,.089,.026)
    ball(0xb5cdd9,0,-.108,0,.056,.031,.013)
    ball(0x192939,.012,.062,-.026,.011,.011,.011)
  })
  return (ctx:HetkiFrame,eye:Spot,clock:number)=>{
    if(ctx.stories&&!ctx.stories.wants('ice')||ctx.season!=='winter'||ctx.hour<8||ctx.hour>=17||!ground.tiles)return false
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const key=cellKey(eye.x+i*SIZE,eye.z+j*SIZE),tile=ground.tiles.get(key)
      if(!tile?.ground)continue
      if(!cache.has(tile)){
        const [tx,tz]=key.split('_').map(Number)
        const found=tile.ground.includes(255)?fishingBay(ground,ways,tx*SIZE,tz*SIZE):null
        if(found===undefined)continue
        cache.set(tile,found)
      }
      const bay=cache.get(tile)
      if(!bay||Math.hypot(eye.x-bay.x,eye.z-bay.z)>95||Math.abs(eye.y-bay.y)>16)continue
      if(ctx.stories&&!ctx.stories.show('ice',bay))continue
      const {x,y,z,dx,dz}=bay,yaw=Math.atan2(-dz,dx),base=transform(null,x,y,z,0,yaw)
      const t=clock%90,visit=t>=36&&t<52
      const travel=Math.min(1,Math.max(0,(t-37)/5),Math.max(0,(51-t)/5))
      const lift=clock%270-68,fish=lift>=0&&lift<14
      flask(base,undefined,-.5,0,.1)
      hole(base,undefined,6,0,-.93)
      for(let n=0;n<3;n++){
        const s=[0,-21,21][n],r=n?3:0
        seat(base,undefined,s,0,r)
        hole(base,undefined,s,0,r-.93)
        const id=castId('fishing'+key,n),away=n===0&&visit
        const reach=n===0&&fish?smooth(Math.min(lift,14-lift)):0
        const walk=away&&travel>0&&travel<1
        const u=s+(away?travel*6:0),v=away?r-.39:r
        people.draw({id,x:x+u*dx-v*dz,y,z:z+u*dz+v*dx,yaw:yaw+(walk?(t<44?-1:1)*Math.PI/2:0),
          pose:away?walk?'walk':'stand':'sit',seat:.41,tall:1,speed:walk?1.2:0,
          look:[-.49*reach,-.48+reach*.31],bow:away&&!walk?.59:walk?0:.22,
          dress:{top:[0xa53b29,0x235159,0x354e81][n],bottom:0x293848,cap:0xd9a349},
          hands:away?undefined:{right:[.06+.39*reach,.77+reach*.51,-.39],left:[-.17,.59,-.34]}},clock,away?(t<44?travel:2-travel)*6:0)
        const h=away?.44:.77+reach*.51
        rod(base,undefined,s+.45*reach,h,r-.36)
        line(base,undefined,s+.45*reach,h,r-.93,0,0,0,1,h-.07-reach*.98,1)
        if(reach>.16)catchFish(base,undefined,s+.45*reach,.07+reach*.98-.094,r-.93,0,.41*Math.sin(clock*3),.21*Math.sin(clock*20))
      }
      return true
    }
    return false
  }
}
