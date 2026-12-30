import {angle,clamp,mix} from '../../core/route.js'
import {seed} from './kit.js'
import type {StreetPerson} from './index.js'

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
}
/** What goes on in the street. `rung` is the clock when a bell last rang there. */
export interface Scene {trams:readonly (Place&{uid:string;speed:number})[];walker?:Place|null;bell?:Place&{rung:number}}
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
  /** Distance along the track on the last look, and progress through the step. */
  arriving?:Notice;distance?:number;hold?:number;step?:number;shoulders?:number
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
  const known=new Map<string,Notice>(),notices:Notice[]=[]
  function notice(key:string,{x,y,z}:Place,what:Omit<Notice,keyof Place>){
    let n=known.get(key)
    if(!n)known.set(key,n={x,y,z,...what})
    n.x=x;n.y=y;n.z=z
    notices.push(n)
  }
  function look({trams,walker,bell}:Scene,eye:{x:number;z:number},clock:number){
    notices.length=0
    for(const t of trams){
      if(Math.abs(t.speed)<1||(t.x-eye.x)**2+(t.z-eye.z)**2>190**2)continue
      const at={x:t.x,y:t.y+2,z:t.z}
      notice(t.uid+' comes',at,{pull:1,within:150,waiting:true})
      notice(t.uid+' passes',at,{pull:.5,within:22,share:.4,lasts:2.3})
    }
    if(bell&&clock-bell.rung<1.1&&clock>=bell.rung)notice('bell '+bell.rung,bell,{pull:4,within:60,share:.9,lasts:1.7})
    // A short look at whoever comes close, and away again.
    if(walker)notice('walker',{...walker,y:walker.y+1.5},{pull:1.4,within:2.7,share:.75,lasts:.7})
    if(known.size>200)known.clear()
  }
  let last=NaN,round=0
  return (people:readonly StreetPerson[],scene:Scene,eye:{x:number;z:number},clock:number)=>{
    look(scene,eye,clock)
    const dt=clock-last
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
          if(n===m.what||n===m.past&&clock<m.bored||n.waiting&&!waits||d>n.within||(lot>>>4)%100>=100*(n.share??1)||Math.abs(to(n))>(n.pull>2?2.6:1.9))continue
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
      // Once the tram has stopped, let the passenger finish the glance.
      // Its last position can otherwise hold the head for a full minute.
      if(what?.waiting&&!notices.includes(what))m.until=Math.min(m.until,clock+.7)
      if(p.watch&&!p.aid&&Math.abs(p.speed)<.04&&p.pose==='stand'){
        const delay=.2+.04*((lot>>>12)%5),elapsed=clock-m.from
        let follow=0
        if(what?.waiting&&elapsed>=0&&notices.includes(what)){
          // Ignore trams on another level, on the far track and moving away.
          const x=what.x-p.x,z=what.z-p.z,dx=p.watch.x-p.x,dz=p.watch.z-p.z
          const length=Math.hypot(dx,dz)||1,along=(dx*x+dz*z)/length
          if(m.arriving===what&&along<(m.distance??0)&&along>0&&
            Math.abs(what.y-p.y-2)<1.4&&Math.abs(x*dz-z*dx)<4.2*length){
            // Let the head lead. Turn more of the body to a tram on this track.
            if(elapsed>delay)follow=m.turn*m.share*(.35+.03*(lot%5))
            if(elapsed>delay+.25&&along<8+lot%5)m.hold=clock+1.55
          }
          m.arriving=what;m.distance=along
        }
        if(dt>0&&dt<=1&&(m.hold||m.step)){
          const rate=clock<(m.hold??0)?1.44:-1.12
          m.step=clamp((m.step??0)+dt*rate,0,1)
          if(!m.step)m.hold=undefined
        }
        p.stepBack=m.step
        if(what?.waiting||m.shoulders!==undefined){
          if(dt>0&&dt<=1)m.shoulders=mix(m.shoulders??0,follow,-Math.expm1(-5*dt))
          p.shoulders=m.shoulders
          if(!what?.waiting&&Math.abs(m.shoulders??0)<.005)m.shoulders=undefined
        }
      }else if(m.arriving||m.step||m.shoulders!==undefined){
        m.arriving=undefined
        m.step=0
        m.hold=m.shoulders=undefined
      }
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
      if(p.sky&&(!on||!what||what.pull<=2)){
        const x=p.x-p.sky.target.x,z=p.z-p.sky.target.z
        turn=clamp(angle(p.yaw,Math.atan2(x,z)),-FAR,FAR)
        // A sideways head turn takes some of the pitch out of a nod.
        const elevation=Math.atan2(p.sky.target.y-p.y-1.55,Math.hypot(x,z))
        nod=clamp(elevation*(1.33+.21*Math.abs(turn)),0,.59+.12*(lot%13)/12)
        on=true
      }
      if(dt>0&&dt<=1){
        // The head starts and stops softly, whatever the length of a step.
        const e=Math.exp(-RATE*dt),ease=(x:number,v:number,goal:number)=>{const off=x-goal,k=v+RATE*off;return [goal+(off+k*dt)*e,(v-RATE*k*dt)*e] as const}
        ;[m.turn,m.spin]=ease(m.turn,m.spin,on?turn:m.turn)
        ;[m.nod,m.tip]=ease(m.nod,m.tip,on?nod:m.nod)
        m.share=mix(m.share,on?1:0,-Math.expm1(-(on?5:2.2)*dt))
        const sees=what&&m.what===what&&clock>=m.from-AHEAD
        const aim=p.sky?turn:sees?to(what):undefined
        m.eyes=mix(m.eyes,aim===undefined?0:clamp(aim-m.turn*m.share,-ROLL,ROLL),-Math.expm1(-32*dt))
      }
      if(m.share>.004||Math.abs(m.eyes)>.01)p.heed=[m.turn,m.nod,m.share,m.eyes]
    }
    if(round%128===0)for(const [id,m] of minds)if(m.seen<round-1)minds.delete(id)
  }
}
