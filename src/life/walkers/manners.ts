import {clamp} from '../../core/route.js'

/** How strangers pass each other. They see it coming, take a step to the side, slow down behind somebody slower,
 * and wait where there is no room. Everything is measured across the way they walk, in metres to the right. */

export interface Manner {
  /** Metres beside the path now, and where the person means to pass. */
  side:number;aim:number
  drift:number
  /** Share of the usual speed. */
  pace:number
  /** Seconds that somebody has stood in the way. */
  held:number
}
export const manner=():Manner=>({side:0,aim:0,drift:0,pace:1,held:0})

export interface Other {id:number;x:number;y:number;z:number;yaw:number;speed:number;aid?:string;leader?:number}
interface Way {id:number;x:number;y:number;z:number;dx:number;dz:number;speed:number;room:number;leader?:number;hurry?:boolean
  /** Where they walk when nobody is in the way, and at what share of their speed. */
  lane?:number;pace?:number}
/** Somebody who is on the way: metres ahead and to the right, how fast they go along it, the room they need, and how much others shun them. */
interface Meeting {id:number;ahead:number;across:number;along:number;time:number;room:number;shy:number}

/** Seconds that people look ahead, and how far they leave their path for others. */
const AHEAD=3.6,ASIDE=1.45
/** Between the middles of two people who pass. A stranger keeps more distance to the player. */
const SHOULDERS=.74,PLAYER=1.02
/** How fast somebody steps aside, and in how short a time they stop for others and for a tram. */
const DRIFT=.62,EASE=1.1,BRAKE=2.4,HALT=6,HURRY=1.7
/** How much trouble with others it takes before somebody brushes along a wall. */
const TIGHT=.8
const met:Meeting[]=[]

/** One step of `m`. `free` says whether there is room to walk so far to the right, or a `tight` way past a wall, and `stop` holds the person back. */
export function step(m:Manner,way:Way,others:Iterable<Other>,player:Other|undefined,free:(side:number,tight?:boolean)=>boolean,stop:boolean,dt:number){
  const {dx,dz,speed,lane=0,pace:wish=1}=way
  met.length=0
  const meet=(q:Other,room:number,shy=5)=>{
    const x=q.x-way.x,z=q.z-way.z
    if(x>12||x<-12||z>12||z<-12)return
    const ahead=x*dx+z*dz,right=z*dx-x*dz
    if(ahead<-.5||ahead>11||Math.abs(right)>4||Math.abs(q.y-way.y)>2)return
    const u=-Math.sin(q.yaw)*q.speed,v=-Math.cos(q.yaw)*q.speed,along=u*dx+v*dz,closing=speed-along
    const time=ahead<.5?0:closing>.05?(ahead-.5)/closing:Infinity
    if(time<AHEAD)met.push({id:q.id,ahead,across:right+m.side+(v*dx-u*dz)*time,along,time,room,shy})
  }
  for(const q of others)if(q.id!==way.id&&q.leader!==way.id&&way.leader!==q.id)meet(q,SHOULDERS+way.room+(q.aid&&q.aid!=='stick'?.22:0))
  // Whoever has waited a while squeezes past.
  if(player)meet(player,PLAYER+way.room-.3*clamp((m.held-1.6)/1.5,0,1),9)

  let aim=lane,crowded=0
  if(met.length){
    // Nobody can get past somebody who is right beside them.
    const press=(side:number)=>met.reduce((sum,q)=>sum+Math.max(0,q.room-Math.abs(q.across-side))*q.shy/(.5+q.time)+
      (q.ahead<.7&&(q.across-side)*(q.across-m.side)<0?20:0),0)
    const cost=(side:number)=>press(side)+.3*Math.abs(side-lane)+.7*Math.abs(side-m.aim)+(side<m.side-.05?.14:0)
    const sides=[0,lane,m.aim,...met.flatMap(q=>[q.across-q.room-.02,q.across+q.room+.02])].filter(s=>Math.abs(s)<=ASIDE).map(s=>[cost(s),s] as const).sort((a,b)=>a[0]-b[0])
    const first=(tight:boolean)=>sides.find(([,s])=>Math.abs(s)<.05||free(s,tight))
    const wide=first(false),narrow=wide&&wide[0]<TIGHT?undefined:first(true)
    aim=(narrow&&!(wide&&wide[0]<narrow[0]+TIGHT)?narrow:wide)?.[1]??0
    crowded=press(aim)
  }
  m.aim=aim

  // Behind somebody slower, or in front of somebody who stands there, until the way beside them is free.
  let pace=stop?0:way.hurry?HURRY:wish
  for(const q of met){
    if(Math.abs(q.across-m.side)>q.room*.82)continue
    // Of two who walk into each other side by side, one falls back.
    if(q.ahead<.1){if(q.id<way.id)pace=Math.min(pace,.55);continue}
    const gap=q.ahead-q.room*.95
    pace=Math.min(pace,Math.max(0,(Math.max(0,q.along)+gap/(q.along<-.2?1.7:1))/speed))
  }
  m.pace+=clamp(pace-m.pace,-(stop?HALT:BRAKE)*dt,(way.hurry?3:1)*EASE*dt)
  m.held=m.pace<.2&&!stop&&wish>.2?m.held+dt:Math.max(0,m.held-2*dt)

  const most=stop?0:Math.max(crowded||m.pace<.5?.3:.2,DRIFT*Math.min(1,m.pace))
  m.drift=clamp(m.drift+clamp((aim-m.side)*7-m.drift*5,-2.6,2.6)*dt,-most,most)
  m.side+=m.drift*dt
}
