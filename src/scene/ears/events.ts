import {seeded} from '../../audio/voices.js'
import type {Put} from './index.js'
import {roll,type Spot,type Survey} from './survey.js'

export interface Moment {eye:Spot;dt:number;hour:number;season:string;wet:boolean;density:number;watery:number;clock:number}
/** Metres between two parishes, and the hours in which a tower strikes. */
const PARISH=850,MORNING=7,EVENING=22
/** Metres to the far street that a siren takes, and how fast. */
const AWAY=300,RUSH=15

/** What happens once, somewhere, and not again for a while. Nothing here repeats itself in the same way. */
export function createEvents(put:Put,survey:Survey){
  const random=seeded(9241),between=(a:number,b:number)=>a+(b-a)*random()
  let siren:{x:number;z:number;tx:number;tz:number;left:number;id:number}|undefined,nextSiren=between(90,300)
  let tower:{x:number;z:number;strokes:number;left:number;pitch:number;id:number}|undefined,struck=NaN
  let door:{x:number;y:number;z:number;left:number;id:number}|undefined,nextDoor=between(8,30)
  let gull=0,count=0
  function strike({eye,hour}:Moment,density:number){
    const now=Math.floor(hour)
    if(struck===now)return
    const first=Number.isNaN(struck)
    struck=now
    if(first||now<MORNING||now>EVENING||density<.12)return
    // Every parish has its tower somewhere, and the nearest one is heard.
    const a=Math.floor(eye.x/PARISH),b=Math.floor(eye.z/PARISH)
    let best=1500
    for(let i=a-1;i<=a+1;i++)for(let k=b-1;k<=b+1;k++){
      const x=(i+.2+.6*roll(i,k,7))*PARISH,z=(k+.2+.6*roll(i,k,8))*PARISH,d=Math.hypot(x-eye.x,z-eye.z)
      if(d>=best||d<120)continue
      best=d
      const strokes=(now+11)%12+1
      tower={x,z,strokes,left:strokes*2.6+9,pitch:150+110*roll(i,k,9),id:++count}
    }
  }
  return (now:Moment)=>{
    const {eye,dt,hour,season,wet,density,watery,clock}=now,day=hour>6&&hour<22
    strike(now,density)
    if(tower){
      const sound=put('church',tower.id,tower.x,eye.y+28,tower.z,false)
      sound.amount=tower.strokes
      sound.speed=tower.pitch
      sound.gain=.75
      sound.cut=3200
      if((tower.left-=dt)<0)tower=undefined
    }
    nextSiren-=dt*density*1.4
    if(nextSiren<0&&!siren){
      const angle=between(0,2*Math.PI),tx=Math.cos(angle),tz=Math.sin(angle),off=between(.7,1.5)*AWAY,back=between(240,420)
      siren={x:eye.x-tz*off-tx*back,z:eye.z+tx*off-tz*back,tx,tz,left:between(26,44),id:++count}
      nextSiren=between(260,800)
    }
    if(siren){
      siren.x+=siren.tx*RUSH*dt
      siren.z+=siren.tz*RUSH*dt
      const sound=put('siren',siren.id,siren.x,eye.y,siren.z,false)
      // Streets full of houses lie in between, and it fades into them at both ends.
      sound.gain=.4*Math.min(1,siren.left/5)
      sound.cut=1500
      sound.amount=siren.left%17<4?1:0
      if((siren.left-=dt)<0)siren=undefined
    }
    nextDoor-=dt*(day?1:.25)
    if(nextDoor<0&&!door&&survey.spots.length){
      const at=survey.spots[Math.floor(random()*survey.spots.length)]
      door={x:at.x,y:at.y-.4,z:at.z,left:3,id:++count}
      nextDoor=between(20,75)
    }
    if(door){
      put('door',door.id,door.x,door.y,door.z,false)
      if((door.left-=dt)<0)door=undefined
    }
    // Gulls sail over the quays, and small birds sit unseen in the trees.
    if(day&&!wet&&watery>.3)for(const i of [0,1]){
      gull+=dt*.09
      const turn=gull*(i?1:-.8)+i*2.4,r=26+18*i
      const sound=put('bird',7e6+i,eye.x+Math.sin(turn)*r+8,eye.y+15+5*i,eye.z+Math.cos(turn)*r,false)
      sound.type='gull'
      sound.seed=i
      sound.amount=watery
    }
    if(day&&!wet){
      const shift=Math.floor(clock/130)
      let singing=0
      for(const tree of survey.trees){
        if(roll(tree.id,shift,11)>.12||singing>2)continue
        singing++
        const cold=season==='winter',early=hour<9||hour>19
        const sound=put('bird',6e6+tree.id,tree.x,tree.y,tree.z,false)
        sound.type=cold?'tit':season==='spring'&&early&&tree.roll<.6?'blackbird':tree.roll<.5?'sparrow':'tit'
        sound.seed=tree.id
        sound.amount=cold?.3:season==='autumn'?.45:1
      }
    }
  }
}
