import {initialLevel} from '../../render/levels.js'
import {smallCrowd} from '../people/budget.js'
import {headPivot} from '../people/body/head.js'
import {lookOf} from '../people/body/look.js'
import type {StreetPerson} from '../people/index.js'
import type {Puffs} from './puffs.js'

const REACH=26
type Breather=Pick<StreetPerson,'id'|'x'|'y'|'z'|'yaw'|'speed'|'pose'|'aboard'|'look'|'heed'|'stage'|'tall'>

/** Whether someone breathes out between two clock times. Everyone keeps their own rhythm. */
export function exhales(id:number,speed:number,before:number,now:number){
  const pace=(speed>2?1.7:speed>.4?2.9:3.8)+(id*7%13)*.06,shift=id*1.713%pace
  return Math.floor((now+shift)/pace)>Math.floor((before+shift)/pace)
}

/** Three soft puffs from the mouth, one after the other. */
export function breathe(puffs:Puffs,clock:number,x:number,y:number,z:number,dx:number,dz:number,speed:number,alpha=.6){
  for(let i=0;i<3;i++){
    const v=.7-.13*i+speed*1.7
    puffs.add('breath',clock+i*.13,x+dx*speed*i*.13,y,z+dz*speed*i*.13,dx*v,.1+.05*i,dz*v,1.1+.2*i,.06,.36+.08*i,alpha*(1-.18*i))
  }
}

export function breathAll(puffs:Puffs,people:readonly Breather[],eye:{x:number;y:number;z:number},before:number,now:number){
  for(const p of people){
    if(p.aboard||(p.x-eye.x)**2+(p.y-eye.y)**2+(p.z-eye.z)**2>REACH**2||!exhales(p.id,p.speed,before,now))continue
    const dx=-Math.sin(p.yaw),dz=-Math.cos(p.yaw),cycling=p.pose==='cycle',out=cycling?.5:.15
    if(initialLevel.deep&&!smallCrowd()&&!cycling&&p.pose!=='sit'&&(p.x-eye.x)**2+(p.z-eye.z)**2<25){
      // Only at exhalation, and only close up. Children breathe at their
      // own height and the first puff follows the head towards the tram.
      const {height,legs=1,head}=lookOf(p.id,'winter',{stage:p.stage,tall:p.tall,proportions:true})
      const turn=p.yaw+(p.look?.[0]??(p.heed?p.heed[0]*p.heed[2]:0))
      const mouth=height*(headPivot[1]+.88*(legs-1)+.047*head)
      const fx=-Math.sin(turn),fz=-Math.cos(turn)
      breathe(puffs,now,p.x+out*fx,p.y+mouth,p.z+out*fz,fx,fz,p.speed)
    }else breathe(puffs,now,p.x+dx*out,p.y+(cycling?1.58:p.pose==='sit'?1.1:1.52),p.z+dz*out,dx,dz,p.speed)
  }
}
