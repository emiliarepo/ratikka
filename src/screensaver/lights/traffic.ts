import {mod} from '../../core/route.js'
import type {Timetable} from '../../travel/service.js'
import {outOfService,type MetroService} from '../../travel/metro/service.js'
import {Glow,STRIDE} from './glow.js'
import {along,metroWay,wayOf,type Way} from './ways.js'

const DAY=86400,WEEK=7*DAY
/** The map runs this many times faster than the clock. */
export const PACE=4
/** With fewer vehicles than this the night has come to rest, and the map goes on with the morning. */
const FEW=40,MORNING=5.6*3600
/** Rods in a vehicle and in the trail behind it, and the most vehicles at once. */
const BODY=3,TRAIL=8,MOST=900
/** Seconds of its way that the trail shows. */
const BEHIND=8

export interface Light {
  readonly id:string
  readonly way:Way
  s:number
  speed:number
  line?:string
  /** From 0 to 1. A vehicle that starts or ends fades. */
  shown:number
  here:boolean
}

/** The next morning in which many lines run. */
export const morningAfter=(clock:number)=>{
  const day=Math.floor(clock/DAY)*DAY+MORNING
  return mod(day>clock?day:day+DAY,WEEK)
}

/** Every vehicle of the timetable as a light with a trail. */
export class Traffic {
  readonly glow=new Glow(MOST*(BODY+TRAIL),{least:1.35,behind:.25,dynamic:true})
  /** The light that each vehicle throws around itself. */
  readonly aura=new Glow(MOST,{least:1.6,behind:.3,dynamic:true,soft:true})
  readonly lights=new Map<string,Light>()
  readonly ways:readonly Way[]
  clock:number
  private readonly byKey:ReadonlyMap<string,Way>
  private readonly metro:readonly {way:Way;route:MetroService['routes'][number]}[]
  private readonly spot=new Float32Array(3*(BODY+TRAIL+1))
  private fresh=true
  constructor(private readonly table:Timetable,service:MetroService|undefined,clock:number){
    this.clock=mod(clock,WEEK)
    const trams=Object.values(table.routes).map(wayOf)
    this.byKey=new Map(trams.map(way=>[way.key,way]))
    this.metro=service?.corridors.flatMap((pair,i)=>pair.map(route=>({route,way:metroWay(route,'metro-'+i+'-'+route.id)})))??[]
    this.ways=[...this.metro.map(({way})=>way),...trams]
  }
  private meet(id:string,way:Way,s:number,speed:number,line?:string){
    let light=this.lights.get(id)
    if(!light||light.way!==way)this.lights.set(id,light={id,way,s,speed,line,shown:this.fresh?1:0,here:true})
    Object.assign(light,{s,speed,here:true})
  }
  private find(){
    for(const light of this.lights.values())light.here=false
    let count=0
    for(const {uid,offset,key,s,speed} of this.table.at(this.clock)){
      const way=this.byKey.get(key)
      if(!way)continue
      this.meet(uid+'/'+offset,way,s,speed,way.line)
      count++
    }
    const seen=new Set<string>()
    for(const {way,route} of this.metro)for(const frame of route.at(this.clock)){
      const id=frame.run.id+'/'+frame.offset+'/'+route.id
      if(outOfService(frame)||seen.has(id))continue
      seen.add(id)
      this.meet(id,way,frame.s,frame.speed,frame.run.trip.line)
      count++
    }
    return count
  }
  update(seconds:number){
    this.clock=mod(this.clock+seconds*PACE,WEEK)
    if(this.find()<FEW){
      this.clock=morningAfter(this.clock)
      this.find()
    }
    this.fresh=false
    for(const [id,light] of this.lights){
      light.shown+=((light.here?1:0)-light.shown)*(1-Math.exp(-seconds/.8))
      if(!light.here&&light.shown<.01)this.lights.delete(id)
    }
    this.draw()
  }
  private draw(){
    const {data}=this.glow,{spot}=this
    let at=0,count=0
    for(const {way,s,speed,shown} of this.lights.values()){
      if(at+(BODY+TRAIL)*STRIDE>data.length)break
      const half=way.vehicle/2,front=s+half,trail=20+speed*BEHIND
      for(let i=0;i<=BODY+TRAIL;i++)along(way,i<=BODY?front-i*way.vehicle/BODY:s-half-trail*((i-BODY)/TRAIL)**1.3,spot,3*i)
      const [r,g,b]=way.colour,power=(i:number)=>shown*(i<=BODY?5:1.8*(1-(i-BODY)/TRAIL)**1.4)
      for(let i=0;i<BODY+TRAIL;i++,at+=STRIDE){
        for(let k=0;k<3;k++){data[at+k]=spot[3*i+k];data[at+4+k]=spot[3*i+3+k]}
        const body=i<BODY
        data[at+3]=power(i)
        data[at+7]=body?power(BODY):power(i+1)
        data[at+8]=r;data[at+9]=g;data[at+10]=b
        data[at+11]=body?1.75:1.25
      }
      const around=this.aura.data,j=STRIDE*count++
      for(let k=0;k<3;k++){around[j+k]=spot[3*(BODY-2)+k];around[j+4+k]=spot[3*(BODY-1)+k]}
      around[j+3]=around[j+7]=shown*1.1
      around[j+8]=.35+.65*r;around[j+9]=.35+.65*g;around[j+10]=.35+.65*b
      around[j+11]=5
      // The trail starts dimmer than the vehicle itself.
      data[at-TRAIL*STRIDE+3]=shown*1.8
    }
    this.glow.show(at/STRIDE)
    this.aura.show(count)
  }
  dispose(){this.glow.dispose();this.aura.dispose();this.lights.clear()}
}
