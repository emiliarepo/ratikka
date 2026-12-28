import type {Route} from '../core/route.js'
import {isGateOpen,type GateContext,type SetPieceGate} from './encounters/choreography.js'
import type {Ground} from '../town/ground/spatial.js'

interface Point{x:number;y:number;z:number}
export interface Place {id:string;x:number;z:number;gate:SetPieceGate}
interface Picked {id:string;s:number;score:number}
interface Choice {id:string;place:Point;age:number}

/** The cast proposes places only after checking season, ground and clearance.
 * Compare the places in sight together before any cast or props are drawn. */
export class Stories{
  private recent:string[]
  private used=new Set<string>()
  private choice?:Choice
  private offer?:Choice
  private limit=0
  private plan?:Picked[]
  private targets=new Set<string>()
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
    this.plan=undefined
    this.targets.clear()
    this.used.clear()
    this.count=0
    this.offer=this.choice=undefined
    this.sample=-Infinity
    this.start=NaN
    this.looking=false
    this.last=-Infinity
    const roll=random()
    this.limit=roll<1/6?0:roll<2/3?1:2
  }
  /** Rank the whole remaining line once. Live clearance and a sight line are
   * still required. A missed place leaves its slot to the next best one. */
  ride(route:Pick<Route,'nearest'|'last'>,from:number,places:Place[],ctx:GateContext,random=Math.random){
    this.reset(random)
    this.recent=['',...this.recent].slice(0,128)
    this.save(this.recent)
    const plan:Picked[]=this.plan=[]
    if(!this.limit)return
    const enter=(id:string,s:number)=>{
      const age=this.recent.indexOf(id)
      const trips=age<0?Infinity:this.recent.slice(0,age).filter(v=>!v).length
      if(trips<=5)return
      const weight=age<0?1:Math.min(.8,(trips/30)**2)
      plan.push({id,s,score:-Math.log(1-random())/weight})
    }
    for(const site of places){
      const {distance,s}=route.nearest(site.x,site.z,from,route.last)
      if(distance>56||s<from+95||!isGateOpen(site.gate,{...ctx,hour:ctx.hour+(s-from)/14400}))continue
      enter(site.id,s)
    }
    // Fronts, parked cars and zebras only exist as their tiles stream in.
    // Give them a stretch of the route in the same lottery as fixed sites.
    const local=['door']
    if(ctx.season==='winter')local.push('car','roof','ice')
    if(ctx.season==='summer')local.push('family')
    if(ctx.season==='spring')local.push('terrace')
    for(const id of local)enter(id,from+random()*(route.last-from)*.75)
    plan.sort((a,b)=>a.score-b.score)
  }
  private select(s:number){
    this.targets.clear()
    let first:number|undefined
    if(!this.plan)return
    for(const p of this.plan){
      if(this.used.has(p.id)||p.s+65<s||first!==undefined&&Math.abs(first-p.s)<1250)continue
      first??=p.s
      this.targets.add(p.id)
      if(this.targets.size>=this.limit-this.count)break
    }
  }
  begin(clock:number,walking:boolean,eye:Point,forward:Pick<Point,'x'|'z'>,s=0){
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
    this.looking=!this.choice&&clock-this.start>=30&&clock-this.last>=(walking?600:300)&&(walking||this.count<this.limit)&&clock>=this.sample
    if(this.looking&&this.plan&&!walking)this.select(s)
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
  wants(id?:string){
    if(this.choice)return !id||id===this.choice.id
    if(!this.looking)return false
    if(!id)return this.walking||!this.plan||this.targets.size>0
    return !this.used.has(id)&&(this.walking||!this.plan||this.targets.has(id))
  }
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
    // A walker can take any turn. Let familiar scenes back in gradually.
    if(this.walking&&age>=0&&this.clock-this.start<600*(1-age/this.recent.length))return false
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
