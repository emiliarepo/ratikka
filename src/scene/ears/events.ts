import {ramp} from '../../audio/engine/dsp.js'
import {seeded} from '../../audio/voices.js'
import type {Happen} from './happenings.js'
import type {Put} from './index.js'
import {roll,type Spot,type Survey} from './survey.js'

export interface Moment {eye:Spot;dt:number;hour:number;season:string;wet:boolean;density:number;watery:number;clock:number}
/** Metres between two parishes, and the hours in which a tower strikes. */
const PARISH=850,MORNING=7,EVENING=22
/** Metres to the far street that a siren takes, and how fast. */
const AWAY=300,RUSH=15

/** Metres to what is heard a street or two away, and seconds in which a gull sails over. */
const YONDER=[38,85] as const,SAILS=10
type Sign='ring'|'kneel'|'gull'
/** How likely each sign of life is at this hour, in this season and in a street this busy. */
export const signs=({hour,season,wet,density}:Pick<Moment,'hour'|'season'|'wet'|'density'>):Record<Sign,number>=>({
  ring:hour>6.5&&hour<22?density*(season==='winter'?.2:1)*(wet?.4:1):0,
  kneel:hour>5&&hour<23.7?.8*density:0,
  gull:!wet&&hour>4&&hour<21.5?season==='winter'?.08:season==='autumn'?.25:.5:0})

/** What happens once, somewhere, and not again for a while. Nothing here repeats itself in the same way. */
export function createEvents(put:Put,survey:Survey,happen:Happen=()=>{}){
  const random=seeded(9241),between=(a:number,b:number)=>a+(b-a)*random()
  let siren:{x:number;z:number;tx:number;tz:number;left:number;id:number}|undefined,nextSiren=between(90,300)
  let tower:{x:number;z:number;strokes:number;left:number;pitch:number;id:number}|undefined,struck=NaN
  let door:{x:number;y:number;z:number;left:number;id:number}|undefined,nextDoor=between(8,30)
  let gull=0,count=0
  // A chance of its own leaves everything else as it was.
  const luck=seeded(4409),pick=(a:number,b:number)=>a+(b-a)*luck()
  let next=pick(6,40),last:Sign|undefined,over:{x:number;z:number;tx:number;tz:number;left:number;id:number}|undefined
  /** The far street is more than an even hiss: now and then somebody is there. Never the same twice in a row, and never on a clock. */
  function yonder(now:Moment){
    const {eye,dt}=now,chances=Object.entries(signs(now)) as [Sign,number][],all=chances.reduce((sum,[,c])=>sum+c,0)
    next-=dt*Math.min(1.4,.25+1.2*all)
    if(next<0){
      next=pick(12,38)+(luck()<.3?pick(15,50):0)
      let at=luck()*all
      const sign=chances.find(([,chance])=>(at-=chance)<0)?.[0],turn=2*Math.PI*luck(),far=pick(...YONDER),x=eye.x+Math.cos(turn)*far,z=eye.z+Math.sin(turn)*far
      if(!sign||sign===last)return
      last=sign
      if(sign==='gull')over={x,z,tx:Math.cos(turn+2.6),tz:Math.sin(turn+2.6),left:SAILS,id:7e6+10+(++count)}
      else happen(sign,{x,y:eye.y,z},1)
    }
    if(!over)return
    over.x+=over.tx*8*dt
    over.z+=over.tz*8*dt
    const sound=put('bird',over.id,over.x,eye.y+22,over.z,false)
    sound.type='gull'
    sound.seed=over.id%7
    sound.amount=.9
    sound.gain*=ramp(over.left,0,1.5)
    if((over.left-=dt)<0)over=undefined
  }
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
    yonder(now)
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
