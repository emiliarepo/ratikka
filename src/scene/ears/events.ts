import {seeded} from '../../audio/voices.js'
import type {Happen} from './happenings.js'
import type {Put} from './index.js'
import {rooms,type createDoors,type Fixture} from './fixtures.js'
import {roll,type Spot,type Survey} from './survey.js'

export interface Moment {eye:Spot;dt:number;hour:number;season:string;wet:boolean;density:number;watery:number;clock:number;wind:number;/** Where the eyes look. */ahead:Spot;fixtures:readonly Fixture[]}
/** Metres between two parishes, and the hours in which a tower strikes. */
const PARISH=850,MORNING=7,EVENING=22
/** Metres to the far street that a siren takes, and how fast. */
const AWAY=300,RUSH=15
/** How dense a city is in which a siren is an ordinary thing. With fewer houses it is a good deal rarer, and so it is in the night. */
const BUSY=.5,ASLEEP=.3
/** Metres to a door that somebody goes through. */
const DOORS=[4,24] as const
/** Metres within which a sign creaks, how hard the wind must blow for that, and seconds until one may again. */
const CREAKS=17,STIRS=.16,RESTS=[55,190] as const
/** When the sun rises and sets, by the season. */
const SUN:Readonly<Record<string,readonly [number,number]>>={winter:[9.2,15.4],spring:[6,20.4],summer:[4,22.7],autumn:[7.7,18.4]}

/** Which birds call now, and how eagerly, from 0 to 1: a blackbird before the sun is up and as it goes down, crows on the way to and from the
 * trees where they sleep, gulls over the roofs from spring to the end of summer, sparrows and tits by day. */
export function singers(hour:number,season:string){
  const [rise,set]=SUN[season]??SUN.autumn,about=(t:number,before:number,after:number)=>hour>t-before&&hour<t+after?1:0,light=hour>rise-.4&&hour<set+.3?1:0,warm=season==='spring'||season==='summer'
  return {
    blackbird:warm?Math.max(about(rise,1.8,1.2),about(set,1.4,.5))*(season==='spring'?1:.7):0,
    crow:season==='winter'||season==='autumn'?Math.max(about(rise,.7,.8),about(set,.9,.6)):.12*light,
    gull:warm?Math.max(.35*light,.8*about(rise,1.2,1.8)):.08*light,
    sparrow:light*(season==='winter'?.45:1),
    tit:light*(season==='winter'?.6:season==='spring'?1:.4),
  }
}

/** Metres to what is heard a street or two away. */
const YONDER=[38,85] as const
type Yonder='ring'|'kneel'
/** How likely each sign of life is at this hour, in this season and in a street this busy. */
export const signs=({hour,season,wet,density}:Pick<Moment,'hour'|'season'|'wet'|'density'>):Record<Yonder,number>=>({
  ring:hour>6.5&&hour<22?density*(season==='winter'?.2:1)*(wet?.4:1):0,
  kneel:hour>5&&hour<23.7?.8*density:0})

/** What happens once, somewhere, and not again for a while. Nothing here repeats itself in the same way. */
export function createEvents(put:Put,survey:Survey,doors:ReturnType<typeof createDoors>,happen:Happen=()=>{}){
  const random=seeded(9241),between=(a:number,b:number)=>a+(b-a)*random()
  let siren:{x:number;z:number;tx:number;tz:number;left:number;id:number}|undefined,nextSiren=between(90,300)
  let tower:{x:number;z:number;strokes:number;left:number;pitch:number;id:number}|undefined,struck=NaN
  let door:{x:number;y:number;z:number;left:number;id:number;room:number}|undefined,nextDoor=between(4,16)
  let sign:{x:number;y:number;z:number;left:number;id:number}|undefined,nextSign=between(12,60)
  let cry:{x:number;y:number;z:number;left:number;id:number;type:'crow'|'gull';tx:number;tz:number}|undefined,nextCry=between(10,50)
  let gull=0,count=0
  // A chance of its own leaves everything else as it was.
  const luck=seeded(4409),pick=(a:number,b:number)=>a+(b-a)*luck()
  let next=pick(6,40),last:Yonder|undefined
  /** The far street is more than an even hiss: now and then somebody is there. Seldom the same twice in a row, and never on a clock. */
  function yonder(now:Moment){
    const {eye,dt}=now,chances=signs(now),all=chances.ring+chances.kneel
    next-=dt*Math.min(1.4,.2+all)
    if(next>=0)return
    next=pick(14,44)+(luck()<.3?pick(15,50):0)
    const other=last==='ring'?'kneel':'ring',what=last&&luck()<.75?other:luck()*all<chances.ring?'ring':'kneel',turn=2*Math.PI*luck(),far=pick(...YONDER)
    if(!chances[what])return
    last=what
    happen(what,{x:eye.x+Math.cos(turn)*far,y:eye.y,z:eye.z+Math.sin(turn)*far},1)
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
    const {eye,dt,hour,season,wet,density,watery,clock,wind,ahead,fixtures}=now,day=hour>6&&hour<22,birds=singers(hour,season)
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
    nextSiren-=dt*density*1.4*Math.min(1,density/BUSY)*(hour<6||hour>=23?ASLEEP:1)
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
    doors.pass(eye)
    nextDoor-=dt*(day?1:.3)
    if(nextDoor<0&&!door){
      // The doors of the picture stay shut, so it is one that nobody is looking at.
      const all=doors.near(eye,hour,...DOORS).filter(({x,z})=>((x-eye.x)*ahead.x+(z-eye.z)*ahead.z)<.45*Math.hypot(x-eye.x,z-eye.z)),at=all[Math.floor(random()*all.length)]
      if(at){
        door={x:at.x,y:at.y,z:at.z,left:4.4,id:++count,room:rooms.indexOf(at.room)}
        nextDoor=between(16,60)
      }else nextDoor=3
    }
    if(door){
      put('door',door.id,door.x,door.y,door.z,false).amount=door.room
      if((door.left-=dt)<0)door=undefined
    }
    // One sign in the street, now and then, when the wind is up.
    if(wind>STIRS&&(nextSign-=dt*Math.min(2,wind/.3))<0&&!sign){
      const near=fixtures.filter(({kind,x,z})=>kind==='sign'&&Math.hypot(x-eye.x,z-eye.z)<CREAKS),at=near[Math.floor(random()*near.length)]
      if(at)sign={x:at.x,y:at.y,z:at.z,left:1.8,id:4e8+ ++count}
      nextSign=at?between(...RESTS):8
    }
    if(sign){
      const sound=put('thing',sign.id,sign.x,sign.y,sign.z,false)
      sound.type='creak'
      sound.gain=.6+.4*Math.min(1,wind*2)
      if((sign.left-=dt)<0)sign=undefined
    }
    // Somewhere over the roofs, one or two, and then for a long while none.
    if(!wet&&(nextCry-=dt*Math.max(birds.crow,birds.gull))<0&&!cry){
      const angle=between(0,2*Math.PI),far=between(28,65),turn=angle+between(1.2,2)
      cry={x:eye.x+Math.sin(angle)*far,y:eye.y+between(16,26),z:eye.z+Math.cos(angle)*far,tx:Math.sin(turn)*8,tz:Math.cos(turn)*8,left:between(5,8),id:5e6+ ++count,type:random()*(birds.crow+birds.gull)<birds.crow?'crow':'gull'}
      nextCry=between(18,75)
    }
    if(cry){
      cry.x+=cry.tx*dt
      cry.z+=cry.tz*dt
      const sound=put('bird',cry.id,cry.x,cry.y,cry.z,false)
      sound.type=cry.type
      sound.seed=cry.id
      // It calls soon, and is far away again before it ends.
      sound.amount=4
      sound.gain=Math.min(1,cry.left)
      if((cry.left-=dt)<0)cry=undefined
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
    if(!wet&&Math.max(birds.blackbird,birds.sparrow,birds.tit)>0){
      const shift=Math.floor(clock/130)
      let singing=0
      for(const tree of survey.trees){
        if(roll(tree.id,shift,11)>.12+.1*birds.blackbird||singing>2)continue
        // Before the sun is up there is only the blackbird.
        const type=birds.blackbird&&tree.roll<.55?'blackbird':tree.roll<.5||tree.roll<.75&&!birds.tit?'sparrow':'tit'
        if(!birds[type])continue
        singing++
        const sound=put('bird',6e6+tree.id,tree.x,tree.y,tree.z,false)
        sound.type=type
        sound.seed=tree.id
        sound.amount=birds[type]
      }
    }
  }
}
