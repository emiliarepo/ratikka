import {smooth} from '../../core/route.js'
import type {Pose,Route} from '../../core/route.js'
import {setPieceSites} from '../../life/encounters/setpieces.js'
import {east as cathedralX,south as cathedralZ} from '../../town/landmarks/tuomiokirkko/ground.js'
import {east as westX,south as westZ} from '../../town/landmarks/lansi/site.js'
import {east as southX,south as southZ} from '../../town/landmarks/olympia/site.js'
import {BURST,LIFT,RISE} from '../../audio/engine/midnight.js'
import {SHOTS} from '../../audio/engine/packet.js'
import type {Shot,SoundFrame,TramVoice} from '../../audio/index.js'
import {busy,GONE,type Plan,type Rocket} from '../midnight/plan.js'
import type {Put} from './index.js'
import {overRoofs,roll,type createRoofs,type Spot,type Survey} from './survey.js'

export interface MidnightMoment {
  /** The rockets of this night, and seconds after midnight. */
  plan:Pick<Plan,'launched'>;t:number
  eye:Spot;ahead:Spot;dt:number
  /** All other trams, where they are, and the one that the ears are in when somebody else drives it. */
  trams:readonly {uid:string;key:string;s:number;stock?:string}[]
  driven?:string
  /** Changes when the player rings the bell of a tram. */
  rang?:number
}
/** Metres a second at which a bang comes, metres within which a shell and a rocket from a shop are bangs of their own, and metres within which a rise is heard. */
export const SOUND=330,REACH=4200,SHOP=3000,NEAR=320
/** How long a rocket flies at most. */
const FLIGHT=9
/** Seconds after which the thunder of the farther city arrives. */
const LATE=16
/** The big bell strikes every so many seconds. Its pitch is our own choice. */
const STROKE=2.55,STROKES=12,PITCH=139
/** How busy a night has to be before others join in. */
const LOUD=.3
/** The keys of the ships, each low enough for a hull of 200 m. */
const KEYS=[73.4,98,110,87.3,130.8,82.4,146.8,65.4]
/** Metres from which a bell is heard, and how many trams answer. */
const BELLS=650,ANSWERS=5

/** Where ships lie: at the terminals, and where a hull keeps a passage open through the ice. */
export const harbours:readonly {x:number;z:number}[]=[{x:southX,z:southZ},{x:westX,z:westZ},...setPieceSites.filter(({winterPassage})=>winterPassage)]
/** Two ships in each, with the seconds at which they blow. */
const ships=harbours.flatMap(({x,z},i)=>[0,1].map(n=>{
  const own=(salt:number)=>roll(x,z,salt+n*20),blasts:[number,number][]=[]
  for(let k=0,at=.6+own(1)*(n?16:5);k<2+Math.floor(own(2)*4);k++){
    // A long blast lasts four to six seconds, by the rules of the sea.
    const long=4+2.6*own(3+k)
    blasts.push([at,at+long])
    at+=long+2+own(9+k)*9
  }
  return {id:i*2+n,x:x+90*n,z:z+60*n,hz:KEYS[(i*2+n)%KEYS.length],blasts}
}))
interface Coming {r:Rocket;what:number;at:number;x:number;y:number;z:number}
interface Bell {uid:string;at:number;left:number;every:number}

/** What is heard of the night of the rockets. Every bang is one of the plan, as late as the way to it is long. */
export function createMidnightEars({put,roofs,survey,routes}:{put:Put;roofs:ReturnType<typeof createRoofs>;survey:Pick<Survey,'parked'>;routes:Readonly<Record<string,Route|undefined>>}){
  let asked=NaN,last=NaN,coming:Coming[]=[],shots:Shot[]=[],tower=0,rang:number|undefined
  let bells:Bell[]=[],alarm:{x:number;y:number;z:number;id:number;until:number;rest:number}|undefined,dog:{x:number;z:number;id:number}|undefined
  let gulls:{x:number;z:number;u:number;v:number;from:number}|undefined,flown=false
  const known={gain:1,cut:2e4},pose={} as Pose
  function begin(t:number,rung:number|undefined){
    asked=Math.floor((t-FLIGHT-REACH/SOUND)*4)/4
    coming=[];bells=[]
    tower=0
    alarm=dog=gulls=undefined
    flown=t>90
    rang=rung
  }
  function fetch({plan,t,eye,dt}:MidnightMoment){
    // A quarter of a second at a time, and each only once. Whoever has just arrived catches up within a second.
    const to=Math.min(asked+Math.max(1,Math.ceil(dt*30)),Math.floor(t*4+1)/4)
    if(to<=asked)return
    for(const r of plan.launched(asked,to,eye.x,eye.z,REACH)){
      const away=Math.hypot(r.x-eye.x,r.z-eye.z)
      if(away>SHOP&&r.calibre<75)continue
      const y=eye.y,burst={x:r.x+r.dx,y:y+r.up,z:r.z+r.dz}
      coming.push({r,what:BURST,at:r.burst,...burst})
      if(away>NEAR*(r.calibre>=75?3:1.2))continue
      if(r.calibre<75)coming.push({r,what:RISE,at:r.at,x:r.x+r.dx*.5,y:y+r.up*.5,z:r.z+r.dz*.5})
      if(r.calibre>=75||r.calibre<=20)coming.push({r,what:LIFT,at:r.at,x:r.x,y,z:r.z})
    }
    asked=to
  }
  function bangs({t,eye,dt}:MidnightMoment){
    let kept=0
    for(const one of coming){
      const {r,what,at,x,y,z}=one,dx=x-eye.x,dy=y-eye.y,dz=z-eye.z,far=Math.hypot(dx,dy,dz),due=at+far/SOUND
      if(due>t+dt||shots.length>=SHOTS){
        if(due>t-.25)coming[kept++]=one
        continue
      }
      if(due<t-.25)continue
      known.gain=1;known.cut=2e4
      overRoofs(roofs,eye,x,y,z,known)
      shots.push({what,kind:r.kind,x:dx,y:dy,z:dz,calibre:r.calibre,long:what===RISE?r.burst-r.at:r.burn,gain:known.gain,cut:known.cut,delay:Math.max(0,due-t)})
      // A blast right above a parked car is more than its owner has set it for.
      if(what===BURST&&far<130&&busy(t)>LOUD&&r.kind!=='comet'){
        const car=survey.parked[r.id%Math.max(1,survey.parked.length)]
        if(!alarm&&car&&r.seed<.4)alarm={x:car.x,y:car.y,z:car.z,id:car.id,until:t+31,rest:0}
        else if(alarm&&t>alarm.until+4&&t>alarm.rest)alarm.until=t+31
      }
    }
    coming.length=kept
  }
  function places({t,eye}:MidnightMoment){
    const full=busy(t),away=Math.hypot(cathedralX-eye.x,cathedralZ-eye.z),first=away/SOUND
    if(away<2200&&t>=first&&t<first+STROKE*STROKES+8){
      // Whoever comes later hears only what is left of the twelve.
      tower||=Math.max(0,STROKES-Math.floor((t-first)/STROKE))||-1
      if(tower>0){
        const sound=put('church',12,cathedralX,eye.y+45,cathedralZ,false)
        sound.amount=tower
        sound.speed=PITCH
        sound.gain=.8
        sound.cut=5200
      }
    }
    if(t>0&&t<130)for(const {id,x,z,hz,blasts} of ships){
      const far=Math.hypot(x-eye.x,z-eye.z)
      if(far>4000||t<blasts[0][0]+far/SOUND||t>blasts[blasts.length-1][1]+far/SOUND+2)continue
      const sound=put('horn',id,x,eye.y+12,z,false),level=138-20*Math.log10(Math.max(1,far))
      sound.speed=hz
      sound.amount=blasts.some(([a,b])=>t-far/SOUND>=a&&t-far/SOUND<b)?1:0
      // Right beside a hull it would be the only thing that anybody hears.
      sound.gain=Math.min(1,10**((64-level)/20))
      sound.cut=2600
    }
    if(alarm){
      if(Math.hypot(alarm.x-eye.x,alarm.z-eye.z)>260){alarm=undefined}
      else if(t<alarm.until){
        const sound=put('alarm',alarm.id,alarm.x,alarm.y+.6,alarm.z)
        sound.seed=alarm.id
        sound.gain*=.6
      }
    }
    if(full>.015&&t<GONE){
      if(!dog||Math.hypot(dog.x-eye.x,dog.z-eye.z)>420){
        const a=roll(eye.x/97,eye.z/97,31)*2*Math.PI,far=150+90*roll(eye.x/97,eye.z/97,32)
        dog={x:eye.x+Math.cos(a)*far,z:eye.z+Math.sin(a)*far,id:roll(eye.x,eye.z,33)*1e6|0}
      }
      const sound=put('dog',dog.id,dog.x,eye.y+1,dog.z,false)
      sound.gain=.7
      sound.cut=1900
      sound.amount=Math.min(1,.2+full)
    }
  }
  /** The gulls sleep on the ice of the nearest harbour, and then they do not. */
  function flight({t,eye}:MidnightMoment){
    if(!flown&&t>14&&t<90){
      flown=true
      const from=harbours.reduce((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)<Math.hypot(b.x-eye.x,b.z-eye.z)?a:b),far=Math.hypot(from.x-eye.x,from.z-eye.z)
      if(far<2600){
        const u=(eye.x-from.x)/Math.max(far,1),v=(eye.z-from.z)/Math.max(far,1),away=Math.min(far,260)
        gulls={x:eye.x-u*away-v*30,z:eye.z-v*away+u*30,u,v,from:t}
      }
    }
    if(!gulls)return
    const age=t-gulls.from
    if(age>55){gulls=undefined;return}
    for(let i=0;i<3;i++){
      const way=age*10.5-i*13,side=Math.sin(age*.4+i*2)*9+i*8
      const sound=put('bird',7.1e6+i,gulls.x+gulls.u*way-gulls.v*side,eye.y+34+i*6,gulls.z+gulls.v*way+gulls.u*side,false)
      sound.type='gull'
      sound.seed=i
      sound.amount=5
      sound.gain=1.5*smooth(age/4)*(1-smooth((age-45)/10))
    }
  }
  function ringing(now:MidnightMoment){
    const {t,eye,trams,driven,rang:rung}=now,near:{uid:string;x:number;y:number;z:number;stock?:string;far:number}[]=[]
    const own=rung!==rang
    rang=rung
    const midnight=t>=0&&last<0&&t<5,answer=own&&busy(t)>=LOUD
    if(!bells.length&&!midnight&&!answer)return
    for(const {uid,key,s,stock} of trams){
      const p=routes[key]?.pose(s,0,pose)
      if(!p)continue
      const far=Math.hypot(p.x-eye.x,p.z-eye.z)
      if(far<BELLS)near.push({uid,x:p.x,y:p.y,z:p.z,stock,far})
    }
    near.sort((a,b)=>a.far-b.far)
    if(midnight)for(const [i,{uid,far}] of near.entries()){
      const own=(salt:number)=>roll(i*7+1,uid.length*13+i,salt)
      bells.push({uid,at:t+.5+own(1)*7+far/SOUND,left:5+Math.floor(own(2)*8),every:.42+.5*own(3)})
    }
    // One after another, the nearest first, as people do who listen to each other.
    if(answer&&!bells.some(({left})=>left>0)){
      let at=t+.9
      for(const [i,{uid,far}] of near.filter(({uid})=>uid!==driven).slice(0,ANSWERS).entries()){
        bells.push({uid,at:at+far/SOUND,left:i%3===1?1:2,every:.36+.1*roll(i,Math.floor(t),5)})
        at+=1.1+.9*roll(i,Math.floor(t),6)
      }
    }
    let heard=0
    for(const bell of bells){
      const from=near.find(({uid})=>uid===bell.uid)
      if(!from||heard>=ANSWERS)continue
      if(t<bell.at-.3)continue
      heard++
      const sound=put('gong',near.indexOf(from)+1e3*(bell.uid.length)+[...bell.uid].reduce((h,c)=>h*31+c.charCodeAt(0)|0,7)%1e5,from.x,from.y+.6,from.z,from.uid!==driven)
      sound.type=(from.stock??'x54') as TramVoice
      if(from.uid===driven)sound.gain=.5
      if(t>=bell.at&&bell.left>0){sound.ring=true;bell.left--;bell.at+=bell.every}
      else if(!bell.left&&t>bell.at+3)bell.left=-1
    }
    bells=bells.filter(({left,at})=>left>=0&&t<at+12)
  }
  return {
    listen(now:MidnightMoment):NonNullable<SoundFrame['rockets']>{
      const {t,dt,ahead}=now
      if(!(Math.abs(t-last)<1.5))begin(t,now.rang)
      shots=[]
      if(dt>0){
        fetch(now)
        bangs(now)
        ringing(now)
        last=t
      }
      places(now)
      flight(now)
      return {busy:busy(t-LATE),shots,yaw:Math.atan2(ahead.x,-ahead.z)}
    },
    /** This night has none, or the ears are below the ground. */
    rest(){last=NaN;coming.length=0;bells=[]},
  }
}
