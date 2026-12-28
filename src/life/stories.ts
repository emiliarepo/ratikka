import type {Ground} from '../town/ground/spatial.js'

interface Point{x:number;y:number;z:number}
interface Choice {id:string;place:Point;age:number}

/** The cast proposes places only after checking season, ground and clearance.
 * Compare the places in sight together before any cast or props are drawn. */
export class Stories{
  private recent:string[]
  private used=new Set<string>()
  private choice?:Choice
  private offer?:Choice
  private last=Infinity
  private start=NaN
  private clock=0
  private until=0
  private count=0
  private walking=false
  private eye?:Point
  private forward?:Pick<Point,'x'|'z'>
  private sample=0
  private looking=false
  constructor(private ground:Pick<Ground,'surface'>,history:unknown,private save:(recent:string[])=>void){
    this.recent=Array.isArray(history)?history.filter((v):v is string=>typeof v==='string').slice(0,128):[]
  }
  reset(random=Math.random){
    this.used.clear()
    this.count=0
    this.offer=this.choice=undefined
    this.sample=-Infinity
    this.start=NaN
    this.looking=false
    this.last=random()<.1?Infinity:-Infinity
  }
  begin(clock:number,walking:boolean,eye:Point,forward:Pick<Point,'x'|'z'>){
    if(Number.isNaN(this.start))this.start=clock
    this.clock=clock
    this.walking=walking
    this.eye=eye
    this.forward=forward
    if(this.choice&&clock>this.until)this.choice=undefined
    if(this.offer){
      this.choice=this.offer
      this.offer=undefined
      this.until=clock+2
    }
    this.looking=!this.choice&&clock-this.last>=(walking?600:300)&&(walking||this.count<2)&&clock>=this.sample
    if(this.looking)this.sample=clock+.25
  }
  /** An inspection or driving incident is never conditional on the budget. */
  action(id:string,clock:number){
    this.offer=undefined
    if(this.choice&&!this.used.has(this.choice.id))this.choice=undefined
    this.record(id,clock)
  }
  private record(id:string,clock:number){
    this.looking=false
    this.count++
    this.used.add(id)
    this.last=Math.max(this.last,clock)
  }
  wants(id?:string){return this.choice?(!id||id===this.choice.id):this.looking&&(!id||!this.used.has(id))}
  show(id:string,p:Point){
    const c=this.choice
    if(c){
      if(c.id!==id||Math.hypot(p.x-c.place.x,p.z-c.place.z)>1)return false
      this.until=this.clock+2
      if(!this.used.has(id)){
        this.record(id,this.clock)
        this.recent=[id,...this.recent.filter(name=>name!==id)].slice(0,128)
        this.save(this.recent)
      }
      return true
    }
    const eye=this.eye,f=this.forward
    if(!this.wants(id)||!eye||!f)return false
    const age=this.recent.indexOf(id)
    // Give unseen places a head start. Over the first ten minutes admit
    // familiar ones in order, oldest first, even on a frequently ridden line.
    if(age>=0&&this.clock-this.start<600*(1-age/this.recent.length))return false
    const dx=p.x-eye.x,dz=p.z-eye.z,d=Math.hypot(dx,dz)
    if(d>56||Math.abs(p.y-eye.y)>12||dx*f.x+dz*f.z<d*(this.walking?.45:-.12))return false
    const rank=age<0?Infinity:age
    if(this.offer&&this.offer.age>=rank)return false
    for(let s=1;s<d-.8;s+=1.2){
      const t=s/d,q=this.ground.surface(eye.x+dx*t,eye.z+dz*t)
      if(q.blocked||q.missing||q.y>eye.y+(p.y+.95-eye.y)*t+.25)return false
    }
    this.offer={id,place:p,age:rank}
    return false
  }
}
