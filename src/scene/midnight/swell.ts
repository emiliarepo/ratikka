import {clamp,smooth} from '../../core/route.js'
import {SALTS,golden,type Rocket} from './plan.js'

/** How bright a burst is at an age, from 0 to 1. It swells and fades, and never switches. */
export function shining(r:Pick<Rocket,'burst'|'burn'|'kind'|'calibre'>,t:number){
  const {burst,burn,kind}=r,age=t-burst
  if(age<=0||age>=burn)return 0
  if(golden(r))return smooth(age/.5)*(1-smooth((age/burn-.35)/.65))
  return smooth(age/.14)*(1-age/burn)**(kind==='willow'?1.6:1.1)
}

/** Seconds from the beginning of one quick rise to that of the next, and for which one lasts. More than three flashes a second over much of the
 * picture can harm people with photosensitive epilepsy, so there are never more than two, however many shells open.
 * A rise may begin late in its own moment, so two times the first less the second has to be more than a second. */
const APART=.58,QUICK=.15
/** What each light may gain in a second at any other time, and lose at most, as a share of its full strength. */
const CREEP=.12,FALL=1.1
/** The share of a rise that is done after `dt` seconds. It takes six tenths of a second, as a shell opens over that long, and near things that pass a
 * window in that time never flare up at once. */
const eased=(dt:number)=>1-Math.exp(-dt/.22)

/** Several lights that rise only together. They follow what they are asked for: quickly in the moments when all of them may, slowly at all others. */
export class Swell {
  readonly now:Float64Array
  /** Where each one is going. It is raised only in the moments when all of them may rise. */
  private readonly goal:Float64Array
  private since=Infinity
  /** Whether light may rise steeply in this step. */
  quick=false
  constructor(private readonly full:readonly number[]){this.now=new Float64Array(full.length);this.goal=new Float64Array(full.length)}
  step(wanted:ArrayLike<number>,dt:number,calm:boolean){
    const {now,full,goal}=this
    this.since+=dt
    if(!calm&&this.since>=APART&&full.some((f,i)=>wanted[i]-goal[i]>.08*f))this.since=0
    const quick=this.quick=!calm&&this.since<QUICK
    full.forEach((f,i)=>{
      goal[i]=wanted[i]<goal[i]||quick?wanted[i]:Math.min(wanted[i],goal[i]+f*CREEP*dt)
      const gap=goal[i]-now[i]
      now[i]+=gap>0?calm?Math.min(gap,f*CREEP*dt):gap*eased(dt):Math.max(gap,-f*FALL*(calm?.4:1)*dt)
    })
  }
}

interface Eye {x:number;y:number;z:number}
interface Lit {r:Rocket;y:number;/** Its own strength now, as the smoke and the water see it. */now:number;/** How large it is from here. */near:number}
/** How much of its light arrives. The eye makes little of a difference between strong lights, so a small near one still colours a house front. */
const strengthOf=(r:Rocket,away:number)=>golden(r)?1.15*Math.min(1,1600/away):Math.min(1.6,((r.size/22)**1.75*(75/Math.max(45,away))**2*(r.kind==='comet'?.12:r.kind==='salute'?1.2:1))**.6)
const LIGHTS=8
/** Seconds without any before the next burst lights the street. */
const DARK=.35

/** All that the rockets of a moment throw on large parts of the picture: on the street, the sky, the smoke and the water. */
export class Firelight {
  /** The burst that lights the street from its side and throws the shadows. */
  chosen?:Rocket
  /** The strongest ones, for the smoke and the water. */
  readonly strongest:Lit[]=[]
  /** What each of them gives, by its number. A burst that opens takes nothing from the others at once, or their places in the water would flash. */
  private given=new Map<number,number>()
  /** Those that have begun to shine, which they do only when all lights may rise. */
  private begun=new Set<number>()
  /** Seconds since the last one went out. */
  private rest=DARK
  private readonly swell=new Swell([1.6,2,2,2,3,1])
  private readonly wanted=new Float64Array(6)
  /** How strong the chosen one is. */
  get level(){return this.swell.now[0]}
  /** Whether light may rise steeply at this moment. */
  get quick(){return this.swell.quick}
  /** How much of the light belongs to the gold at the end of the first minute, from 0 to 1. */
  get gold(){return this.swell.now[5]}
  /** The colour of all of them together. */
  get town(){const {now}=this.swell;return [now[1],now[2],now[3]] as const}
  /** All of it, for the check that it never flickers. */
  get all(){const {now}=this.swell;return now[0]/1.6+(now[1]+now[2]+now[3])/6+now[4]/3}
  step(flying:Iterable<Rocket|undefined>,t:number,dt:number,eye:Eye,height:(x:number,z:number)=>number,calm:boolean){
    const {wanted,strongest,swell}=this
    let best:Rocket|undefined,most=0,first=0
    wanted.fill(0)
    strongest.length=0
    for(const r of flying){
      if(!r)continue
      const now=shining(r,t),held=this.given.get(r.id)??0
      if(!now&&held<.01)continue
      const x=r.x+r.dx-eye.x,z=r.z+r.dz-eye.z,away=Math.hypot(x,r.up,z)
      if((now>.02||held)&&away<4000)strongest.push({r,y:height(r.x,r.z)+r.up,now,near:r.size/(away+120)})
      if(golden(r))wanted[5]+=now*Math.min(1,r.size*4/(away+120))
      if(!now)continue
      const got=strengthOf(r,away)
      // Rather another colour than the same one again.
      const wins=got*(r.salt===this.chosen?.salt?.3:1)
      if(wins>first&&t-r.burst<r.burn*.35){first=wins;most=got;best=r}
      const share=now*Math.min(1,got)*.5+now*r.size*r.size/(away+500)**2*.6
      SALTS[r.salt].forEach((c,i)=>{wanted[1+i]+=c*share})
    }
    for(let i=1;i<4;i++)wanted[i]=Math.min(2,wanted[i])
    wanted[5]=Math.min(1,wanted[5])
    // One that shines already keeps its place until it has faded, and it fades when enough stronger ones are there.
    const has=({r}:Lit)=>this.given.get(r.id)??0,weight=(one:Lit)=>one.near*Math.max(one.now,1.5*has(one))
    strongest.sort((a,b)=>weight(b)-weight(a))
    for(let i=LIGHTS;i<strongest.length;i++)strongest[i].now=0
    strongest.sort((a,b)=>Number(has(b)>.02)-Number(has(a)>.02))
    if(strongest.length>LIGHTS)strongest.length=LIGHTS
    const asked=strongest.reduce((sum,{now,near})=>sum+now*near,0)
    // What burns down takes its light along.
    swell.now[4]=Math.min(swell.now[4],asked)
    wanted[4]=Math.min(3,asked)
    // One burst at a time throws the shadows. Another takes over when this one is nearly out.
    const {chosen}=this,away=chosen&&Math.hypot(chosen.x+chosen.dx-eye.x,chosen.up,chosen.z+chosen.dz-eye.z)
    const own=chosen?shining(chosen,t):0,mine=chosen?strengthOf(chosen,away!):0,next=best&&best!==chosen&&most>mine*(own<.3?.4:2.5)
    wanted[0]=next?0:mine*own
    // Between two of them the street is dark for a moment.
    this.rest=swell.now[0]<.06?this.rest+dt:0
    if(next&&this.rest>DARK){this.chosen=best;wanted[0]=most*shining(best!,t)}
    swell.step(wanted,clamp(dt,0,.1),calm)
    const held=new Map<number,number>(),begun=new Set<number>(),limit=Math.min(1,3/Math.max(asked,1e-6)),step=clamp(dt,0,.1)
    for(const one of strongest){
      const {id}=one.r,last=this.given.get(id)??0,gap=one.now*limit-last,open=swell.quick||this.begun.has(id)
      one.now=last+(gap>0?open?gap*eased(step):Math.min(gap,CREEP*step):Math.max(gap,-FALL*(calm?.4:1)*step))
      held.set(id,one.now)
      if(open)begun.add(id)
    }
    this.given=held
    this.begun=begun
  }
}
