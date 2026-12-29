import {angle,clamp,mix} from '../../core/route.js'
import {seed} from './kit.js'
import type {StreetPerson} from './index.js'
import {isTrain,trains} from '../../vehicles/train-type.js'

interface Place {x:number;y:number;z:number}
/** Something that people nearby may turn their heads to. */
interface Notice extends Place {
  /** How much it draws the eye, and from how many metres. */
  pull:number;within:number
  /** The share of people who look at all. */
  share?:number
  /** Seconds until they have seen enough of it. */
  lasts?:number
  /** Only those who wait for a tram. */
  waiting?:boolean
  /** Whoever walks beside them. */
  mate?:boolean
  /** Metres a second at which it moves, for what counts only when it comes close. */
  pace?:{x:number;z:number}
  /** Its own dice, so that one tram turns other heads than the next. */
  lot?:number
}
/** A vehicle by its middle, and the way it goes. */
interface Vehicle extends Place {tx?:number;tz?:number;stock?:string}
/** What goes on in the street. `rung` is the clock when a bell last rang there. */
export interface Scene {trams:readonly (Vehicle&{uid:string;speed:number})[];walker?:Place|null;bell?:Vehicle&{rung:number}}
interface Mind {
  /** Head turn to the left and nod up now, how fast they change, and how much they count next to idle glances. */
  turn:number;nod:number;spin:number;tip:number;share:number
  /** How far the eyes are turned in the head. */
  eyes:number
  /** What they have noticed, when they turn to it, and when they lose interest. */
  what?:Notice;from:number;until:number
  /** What they have seen enough of, and until when. */
  past?:Notice;bored:number
  /** From when they look at anything at all, and how often they have done so. */
  idle:number;turns:number
  seen:number
}
/** How far a head turns, and from how far away anybody can see it turn. */
const FAR=1.2,SEEN=46
/** Rate of the spring that moves the head, per second. */
const RATE=8
/** The eyes set out this many seconds before the head, turn at most so far, and take over while the head is on its way. */
const AHEAD=.16,ROLL=.5
/** What draws the eye less than this is only something to look at on the way. */
const DULL=.2
/** Metres to such things. */
const NEAR=9
/** Somebody gets a glance who will be this many metres away within so many seconds. */
const CLOSE=2,SOON=1.8
/** People look at the front of a tram, which is where it comes from. */
function front({x,y,z,tx=0,tz=0,stock}:Vehicle,way=1):Place{
  const half=way*(isTrain(stock)?trains[stock].half:13)
  return {x:x+tx*half,y:y+2,z:z+tz*half}
}
/** Whether something that moves is about to pass right by a person. */
function meets({x,z,yaw,speed}:StreetPerson,n:Notice,{x:u,z:w}:{x:number;z:number}){
  const dx=n.x-x,dz=n.z-z,vx=u+Math.sin(yaw)*speed,vz=w+Math.cos(yaw)*speed
  const t=clamp(-(dx*vx+dz*vz)/(vx*vx+vz*vz||1),0,SOON)
  return Math.hypot(dx+vx*t,dz+vz*t)<CLOSE
}
/** When nothing happens people still look about: at whoever walks with them, both ways before a kerb, and at this and that. */
function wander(p:StreetPerson,m:Mind,lot:number,clock:number):Notice{
  const n=m.turns++,dice=seed(lot+n*7919),a=dice%256/255,b=(dice>>>8)%256/255,left=(dice>>>16)%2?1:-1
  const {mate,kerb}=p
  if(mate&&!kerb&&(dice>>>17)%5<3){
    m.idle=clock+1.2+2.6*a+(p.talks?.6:2.8)*b
    return {...mate,y:mate.y+1.5,pull:DULL/2,within:Infinity,lasts:1+2.6*a,mate:true}
  }
  const turn=p.yaw+(kerb?(n%2?-1:1)*(.8+.3*a):left*(.3+.75*a*a)),lasts=kerb?.45+.25*b:.5+1.3*b
  m.idle=clock+lasts+(kerb?.1:.7+4.6*b*b)
  return {x:p.x-NEAR*Math.sin(turn),y:p.y+1.5+(kerb?0:2.2*b-1.3),z:p.z-NEAR*Math.cos(turn),pull:DULL/2,within:Infinity,lasts}
}

/** People notice what happens around them, each after a moment of their own. Nobody stares, and nobody keeps looking at a stranger. */
export function createAttention(){
  const minds=new Map<number,Mind>()
  // Things keep their object, so that a head follows a tram that drives past.
  const known=new Map<string,Notice>(),notices:Notice[]=[],pace={x:0,z:0}
  let met=0,before:Place|undefined
  function notice(key:string,{x,y,z}:Place,what:Omit<Notice,keyof Place>){
    let n=known.get(key)
    if(!n)known.set(key,n={x,y,z,...what,lot:seed(++met)})
    n.x=x;n.y=y;n.z=z
    notices.push(n)
  }
  function look({trams,walker,bell}:Scene,eye:{x:number;z:number},clock:number,dt:number){
    notices.length=0
    for(const t of trams){
      if(Math.abs(t.speed)<1||(t.x-eye.x)**2+(t.z-eye.z)**2>190**2)continue
      const at=front(t,Math.sign(t.speed))
      notice(t.uid+' comes',at,{pull:1,within:150,waiting:true})
      notice(t.uid+' passes',at,{pull:.8,within:32,share:.75,lasts:2.3})
    }
    if(bell&&clock-bell.rung<1.1&&clock>=bell.rung)notice('bell '+bell.rung,front(bell),{pull:4,within:60,share:.9,lasts:1.7})
    // A short look at whoever comes close, and away again before they are there.
    if(walker&&before&&dt>0&&dt<=1){
      const share=-Math.expm1(-9*dt)
      pace.x=mix(pace.x,(walker.x-before.x)/dt,share);pace.z=mix(pace.z,(walker.z-before.z)/dt,share)
    }else if(!(dt===0&&walker))pace.x=pace.z=0
    before=walker?{x:walker.x,y:walker.y,z:walker.z}:undefined
    if(walker)notice('walker',{x:walker.x,y:walker.y+1.5,z:walker.z},{pull:1.4,within:9,share:.85,lasts:1.1,pace})
    if(known.size>200)known.clear()
  }
  let last=NaN,round=0
  return (people:readonly StreetPerson[],scene:Scene,eye:{x:number;z:number},clock:number)=>{
    const dt=clock-last
    look(scene,eye,clock,dt)
    last=clock;round++
    if(!(dt>=0&&dt<=1))minds.clear()
    for(const p of people){
      const {id}=p
      if(p.look||p.aboard||p.pose==='cycle'||(p.x-eye.x)**2+(p.z-eye.z)**2>SEEN**2)continue
      const lot=seed(id+4409)
      let m=minds.get(id)
      if(!m)minds.set(id,m={turn:0,nod:0,spin:0,tip:0,share:0,eyes:0,from:0,until:0,bored:clock+lot%5,idle:clock+lot%7*.3,turns:0,seen:0})
      m.seen=round
      const to=(n:Notice)=>angle(p.yaw,Math.atan2(p.x-n.x,p.z-n.z)),waits=p.watch!==undefined
      // A quarter of the people looks round in each update.
      if((lot+round)%4===0){
        let best=m.what&&clock<m.until?m.what.pull*1.3:0,found:Notice|undefined
        for(const n of notices){
          const d=Math.hypot(n.x-p.x,n.z-p.z)
          if(n===m.what||n===m.past&&clock<m.bored||n.waiting&&!waits||d>n.within||(seed(lot+(n.lot??0))>>>4)%100>=100*(n.share??1)||Math.abs(to(n))>(n.pull>2?2.6:1.9)||n.pace&&!meets(p,n,n.pace))continue
          const pull=n.pull*(1-.5*d/n.within)
          if(pull>best){best=pull;found=n}
        }
        // Whoever waits looks along the track now and then.
        if(!found&&p.watch&&!m.what&&clock>m.bored&&best<.3)found={...p.watch,pull:.3,within:Infinity,lasts:1.6+lot%3*.7}
        if(!found&&!m.what&&clock>(p.kerb?Math.min(m.idle,m.until):m.idle)&&!p.reads)found=wander(p,m,lot,clock)
        if(found){
          const again=m.what&&clock<m.until
          m.from=clock+(again?.12:.18+(lot>>>9)%8*.09)
          m.until=m.from+(found.lasts??60)
          m.what=found
        }
      }
      const {what}=m
      if(what?.mate&&p.mate)Object.assign(what,{x:p.mate.x,y:p.mate.y+1.5,z:p.mate.z})
      let turn=0,nod=0,on=false
      if(what&&clock>=m.from){
        const d=Math.hypot(what.x-p.x,what.z-p.z)
        if(clock>m.until||d>what.within*1.15||Math.abs(to(what))>2.7){
          m.what=undefined
          if(what.pull>DULL){
            m.past=what
            m.bored=clock+4+(lot>>>13)%12
          }
        }else{
          on=true
          turn=clamp(to(what),-FAR,FAR)
          nod=clamp(Math.atan2(what.y-p.y-1.55,Math.max(1,d)),-.45,.5)
        }
      }
      if(dt>0&&dt<=1){
        // The head starts and stops softly, whatever the length of a step.
        const e=Math.exp(-RATE*dt),ease=(x:number,v:number,goal:number)=>{const off=x-goal,k=v+RATE*off;return [goal+(off+k*dt)*e,(v-RATE*k*dt)*e] as const}
        ;[m.turn,m.spin]=ease(m.turn,m.spin,on?turn:m.turn)
        ;[m.nod,m.tip]=ease(m.nod,m.tip,on?nod:m.nod)
        m.share=mix(m.share,on?1:0,-Math.expm1(-(on?5:2.2)*dt))
        const sees=what&&m.what===what&&clock>=m.from-AHEAD
        m.eyes=mix(m.eyes,sees?clamp(to(what)-m.turn*m.share,-ROLL,ROLL):0,-Math.expm1(-32*dt))
      }
      if(m.share>.004||Math.abs(m.eyes)>.01)p.heed=[m.turn,m.nod,m.share,m.eyes]
    }
    if(round%128===0)for(const [id,m] of minds)if(m.seen<round-1)minds.delete(id)
  }
}
