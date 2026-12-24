import {clamp,mix,mod} from '../../core/route.js'
import {along,type Way} from './ways.js'
import {PACE,type Light} from './traffic.js'

/** The camera looks at a point on the ground from `far` metres, `high` radians above the horizon, towards `turn`. */
export interface View {x:number;z:number;far:number;high:number;turn:number}
interface Shot {
  kind:'city'|'line'|'light'
  /** Seconds that it stays once the camera is there. */
  lasts:number
  at(seconds:number):View
  caption?():string|undefined
  /** What it showed is gone. */
  over?():boolean
}
export interface Sights {readonly ways:readonly Way[];readonly lights:ReadonlyMap<string,Light>}

/** Zero speed and no pull at both ends. */
const ease=(t:number)=>{t=clamp(t,0,1);return t*t*t*(t*(t*6-15)+10)}
/** Tall houses end below this. */
const LOWEST=150
/** Around the Central Railway Station, where most lines meet. */
const CENTRE={x:-150,z:-300}
/** Metres from there within which the city is dense enough for a close look. */
const DENSE=6500
const near=(from:number,to:number)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))

const dense=(way:Way,s:number)=>{
  const p=[0,0,0]
  along(way,s,p)
  return Math.hypot(p[0]-CENTRE.x,p[2]-CENTRE.z)<DENSE
}

export const nameOf=(way:Way,line=way.line)=>way.colour[0]===1?'Metro '+(line??''):line&&/^[A-Z]+$/.test(line)?(line==='IC'?'InterCity':'Train '+line):'Line '+(line??'')
/** The bridge under a vehicle, or the stop that it comes to. */
export function placeOn(way:Way,s:number){
  return way.bridges.find(({a,b,name})=>name&&s>a&&s<b)?.name??(way.stops.find(stop=>stop.s>=s-20)??way.stops[way.stops.length-1])?.name.replace(/ \(M\)$/,'')
}

/** Drifts over the city without an end. Every shot moves by itself, and one melts into the next. */
export class Flight {
  private now:{shot:Shot;age:number;
    /** The age at which the camera is as good as there. */
    there:number}
  /** `round` is the full turns between the two shots, settled once so that the way round never changes on the way. */
  private before?:{shot:Shot;age:number;took:number;round:number}
  private last:View={...CENTRE,far:5200,high:.5,turn:.4}
  private kinds:Shot['kind'][]=[]
  private readonly recent:string[]=[]
  constructor(private readonly sights:Sights,private readonly random:()=>number=Math.random,private readonly calm=false){
    this.now={shot:this.city(),age:0,there:0}
    this.last=this.now.shot.at(0)
  }
  private between(a:number,b:number){return a+this.random()*(b-a)}
  private pick<T>(rows:readonly T[]):T|undefined{return rows[Math.floor(this.random()*rows.length)]}
  /** How fast to turn, in radians a second. Never quite still. */
  private spin(most:number){return this.between(.35,1)*most*(this.random()<.5?-1:1)*(this.calm?.5:1)}

  private city():Shot{
    const start=this.last.turn+this.between(-.7,.7),spin=this.spin(.014),far=this.between(2300,6200),grow=this.between(-9,9)
    const angle=this.between(0,6.28),reach=this.between(200,1700),x=CENTRE.x+Math.cos(angle)*reach,z=CENTRE.z+Math.sin(angle)*reach-600
    const heading=this.between(0,6.28),speed=this.calm?9:18
    const high=this.between(.17,.42)
    return {kind:'city',lasts:this.between(22,36),at:t=>({x:x+Math.cos(heading)*speed*t,z:z+Math.sin(heading)*speed*t,
      far:far+grow*t,high:high+Math.sin(t*.05)*.03,turn:start+spin*t})}
  }
  private line():Shot{
    const long=this.sights.ways.filter(way=>way.length>4500&&dense(way,way.length*.4)&&!this.recent.includes(way.line??way.key))
    const way=this.pick(long)
    if(!way)return this.city()
    this.remember(way.line??way.key)
    const lasts=this.between(24,38),speed=this.calm?30:52,start=this.between(0,Math.max(0,way.length-speed*(lasts+30)))
    const side=this.between(-.5,.5),far=this.between(750,1500),high=this.between(.17,.36),a=[0,0,0],b=[0,0,0]
    const follow=smooth(2.6),head=smooth(4)
    // Look along the line or back, whichever is the smaller turn from the shot before.
    along(way,start,a)
    along(way,start+1000,b)
    const was=this.last.turn,ahead=Math.atan2(b[0]-a[0],-(b[2]-a[2])),back=Math.cos(ahead-was)<0?Math.PI:0
    let turn=near(was,ahead+back)
    return {kind:'line',lasts,at:t=>{
      const s=start+speed*t
      // Over a long stretch the bends of single streets do not count.
      along(way,s-350,a)
      along(way,s+650,b)
      if(Math.hypot(b[0]-a[0],b[2]-a[2])>60)turn=near(turn,Math.atan2(b[0]-a[0],-(b[2]-a[2]))+back)
      along(way,s,a)
      const [x,z]=follow(t,a[0],a[2])
      return {x,z,far,high,turn:head(t,turn+side)[0]}
    },caption:()=>way.line?nameOf(way):'Metro'}
  }
  private light():Shot{
    const all=[...this.sights.lights.values()].filter(({way,s,here,speed,line})=>here&&speed>1&&way.length-s>2600&&
      dense(way,s)&&!this.recent.includes(line??way.key))
    const light=this.pick(all)
    if(!light)return this.city()
    this.remember(light.line??light.way.key)
    const {way}=light,spin=this.spin(.022),far=this.between(330,620),high=this.between(.2,.44),p=[0,0,0]
    const start=this.last.turn+this.between(-.8,.8),lag=1.3,follow=smooth(lag)
    return {kind:'light',lasts:this.between(20,32),at:t=>{
      // Look ahead by as much as the soft following falls behind.
      along(way,light.s+light.speed*PACE*2*lag,p)
      const [x,z]=follow(t,p[0],p[2])
      return {x,z,far:far+Math.sin(t*.09)*40,high,turn:start+spin*t}
    },caption:()=>[nameOf(way,light.line),placeOn(way,light.s)].filter(Boolean).join(', '),over:()=>!light.here}
  }
  private remember(name:string){
    this.recent.push(name)
    if(this.recent.length>5)this.recent.shift()
  }
  private next():Shot{
    // Each kind comes once before any comes again, in another order every time.
    if(!this.kinds.length){
      this.kinds=['city','light','line','light']
      for(let i=this.kinds.length-1;i>0;i--){
        const j=Math.floor(this.random()*(i+1));[this.kinds[i],this.kinds[j]]=[this.kinds[j],this.kinds[i]]
      }
      if(this.kinds[this.kinds.length-1]===this.now.shot.kind)this.kinds.reverse()
    }
    return this[this.kinds.pop()!]()
  }
  update(seconds:number):View{
    const {now}=this
    now.age+=seconds
    if(this.before)this.before.age+=seconds
    const blending=!!this.before&&now.age<this.before.took
    if(!blending)this.before=undefined
    if(!blending&&(now.age>now.there+now.shot.lasts||now.shot.over?.())){
      const shot=this.next(),to=shot.at(0),from=this.last
      const way=Math.hypot(to.x-from.x,to.z-from.z)
      const took=clamp(14+way/260+Math.abs(Math.log(to.far/from.far))*3+Math.abs(near(from.turn,to.turn)-from.turn)*6,15,46)
      this.before={shot:now.shot,age:now.age,took,round:near(from.turn,to.turn)-to.turn}
      this.now={shot,age:0,there:took*.75}
    }
    let view=this.now.shot.at(this.now.age)
    if(this.before){
      const old=this.before.shot.at(this.before.age),t=ease(this.now.age/this.before.took),way=Math.hypot(view.x-old.x,view.z-old.z)
      view={x:mix(old.x,view.x,t),z:mix(old.z,view.z,t),
        // Rise on a long way, and come down again.
        far:Math.exp(mix(Math.log(old.far),Math.log(view.far),t))+way*.45*Math.sin(Math.PI*t),
        high:mix(old.high,view.high,t),turn:mix(old.turn,view.turn+this.before.round,t)}
    }
    // A soft floor, as a hard one would jolt the camera.
    const up=view.far*Math.sin(view.high)
    view={...view,high:Math.asin(Math.min(1,(up+LOWEST+Math.hypot(up-LOWEST,50))/2/view.far))}
    this.last=view
    return view
  }
  caption(){
    const {shot,age,there}=this.now
    // Only for a while, once the camera has arrived.
    return age>there&&age<there+13?shot.caption?.():undefined
  }
}

/** Follow numbers softly, `lag` seconds behind each of two times. The first call starts there. */
function smooth(lag:number){
  let last:number|undefined,a:number[]=[],b:number[]=[]
  return (t:number,...to:number[])=>{
    const k=last===undefined?1:1-Math.exp(-(t-last)/lag)
    if(last===undefined){a=[...to];b=[...to]}
    last=t
    to.forEach((v,i)=>{a[i]+=(v-a[i])*k;b[i]+=(a[i]-b[i])*k})
    return b
  }
}
