import {isTrain} from '../vehicles/train-type.js'
import {clamp,mix,type Points,type Route} from '../core/route.js'
import {interior,isWork,type Stock,type SceneryStock} from '../vehicles/stock.js'
import {trainBody} from '../life/traffic/clearance.js'
import type {Horizontal} from '../core/stride.js'
import {HALF_WIDTH,ahead,behind,farSections,vehiclesOf,type FarRun} from '../vehicles/long-distance/spec.js'

interface Place extends Horizontal {y:number}
/** One section of a vehicle: its middle at rail height, the way it points and half its size. */
export interface Block extends Place {ux:number;uz:number;h:number;w:number}
/** A tram or train, now or some metres further along its track. */
export interface Vehicle {
  x:number;z:number
  /** Metres from the middle to either end. */
  half:number
  speed:number
  acceleration:number
  /** A train, not a tram. */
  train:boolean
  blocks(ahead:number):readonly Block[]
}
export interface AsideGround {
  surface(x:number,z:number,y?:number):{y:number;blocked?:boolean;kind?:string;missing?:boolean}
  move(p:Place,dx:number,dz:number):boolean
}
/** Lines along which something runs on rails. */
export type Track=Points|readonly (readonly number[])[]

// Metres kept between the middle of a person and a vehicle: when standing, and at the very least.
const ROOM=.23,TOUCH=.12
// Seconds before contact at which the player moves, and at which nobody may step in front any more.
const LEAD=1,LATE=.12
const FAR=12
const rails=new Set(['track','tracks','ballast'])
const roads=new Set(['asphalt','roadsetts','concrete roadway','crossing'])

export function vehicle(route:Route,t:{s:number;speed?:number;acceleration?:number;flip?:boolean;stock?:Stock|SceneryStock;run?:FarRun}):Vehicle{
  if(t.stock==='kauko'){
    const list=vehiclesOf(t.run?.trip?.cars),{x,z}=route.pose(t.s),half=Math.max(ahead(route,t.run),behind(route,t.run))
    return {x,z,half,speed:t.speed??0,acceleration:t.acceleration??0,train:true,
      blocks:on=>farSections(route,t.s+on,t.run).map(({x,y,z,yaw},i)=>
        ({x,y,z,ux:-Math.sin(yaw),uz:-Math.cos(yaw),h:list[i].length/2,w:HALF_WIDTH}))}
  }
  const {x,z}=route.pose(t.s),stock=t.stock??'x54',{spec}=trainBody(route,t.s,stock,t.flip)
  const w=isWork(stock)?spec.width/2:interior(stock).halfWidth
  return {x,z,half:spec.lengths.reduce((a,b)=>a+b,0)/2,speed:t.speed??0,acceleration:t.acceleration??0,train:isTrain(stock),
    blocks:ahead=>trainBody(route,t.s+ahead,stock,t.flip).parts.map(({x,y,z,yaw},i)=>
      ({x,y,z,ux:-Math.sin(yaw),uz:-Math.cos(yaw),h:spec.lengths[i]/2,w}))}
}
/** A train of straight cars, given by where the middle of each car is along its path. */
export function cars(path:{pose(s:number):Place&{tx:number;tz:number}},s:number,speed:number,centres:readonly number[],length:number,width:number):Vehicle{
  const {x,z}=path.pose(s)
  return {x,z,half:Math.max(...centres.map(Math.abs))+length/2,speed,acceleration:0,train:true,
    blocks:ahead=>centres.map(at=>{
      const p=path.pose(s+ahead+at)
      return {x:p.x,y:p.y,z:p.z,ux:p.tx,uz:p.tz,h:length/2,w:width/2}
    })}
}

interface Stretch {x0:number;x1:number;z0:number;z1:number;points:Track}
const stretches=new WeakMap<Track,Stretch[]>()
/** The points of a track near a place. Its bounds are taken once. */
function nearby(track:Track,{x,z}:Horizontal,room:number){
  let list=stretches.get(track)
  if(!list){
    stretches.set(track,list=[])
    for(let i=0;i<track.length;i+=64){
      const points=track.slice(i,i+64),xs=Array.from(points,p=>p[0]),zs=Array.from(points,p=>p[2])
      list.push({x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs),points})
    }
  }
  return list.filter(s=>x>s.x0-room&&x<s.x1+room&&z>s.z0-room&&z<s.z1+room)
    .flatMap(s=>[...s.points].filter(([u,,v])=>Math.abs(u-x)<room&&Math.abs(v-z)<room))
}

const within=(p:Place,b:Block,room:number)=>{
  const x=p.x-b.x,z=p.z-b.z
  return Math.abs(x*b.ux+z*b.uz)<b.h+room&&Math.abs(z*b.ux-x*b.uz)<b.w+room&&p.y>b.y-2&&p.y<b.y+3
}
export const touches=(p:Place,blocks:readonly Block[],room=0)=>blocks.some(b=>within(p,b,room))
/** Metres travelled in a time, without going backwards after a stop. */
function travel({speed:v,acceleration:a}:Vehicle,t:number){
  const rest=a*v<0?Math.min(t,-v/a):t
  return v*rest+a*rest*rest/2
}
const still=(v:Vehicle)=>Math.abs(v.speed)<.01&&v.acceleration<=0

/**
 * Keeps the player out of everything that runs on rails.
 *
 * Nobody can step in front of a vehicle that is about to pass. A player who is
 * in its way is moved to free ground beside it before it arrives. The last
 * resort, for a vehicle that appears on top of the player, is to be there at once.
 */
export class StepAside{
  /** Where the player would go, found while there is still time. */
  private plan?:{from:Horizontal;to:Place;age:number}
  private path?:{from:Place;to:Place;seconds:number}
  private time=0
  /** Seconds since the last move began. */
  private since=9
  /** Whether the last move was more than a step back from the edge. */
  far=false
  get active(){return !!this.path}
  /** How far the figure leans and rises, from 0 to 1. */
  get stumble(){
    const k=this.since/.95
    if(k>=1)return {lean:0,hop:0}
    return {lean:Math.sin(Math.PI*k)*(1-.35*k),hop:this.since<.5?Math.sin(Math.PI*this.since/.5):0}
  }
  reset(){this.path=this.plan=undefined;this.since=9}
  /** Leads the player to the side, clear of trams that stand and are about to go. */
  help(p:Place,vehicles:readonly Vehicle[],ground:AsideGround,tracks:()=>readonly Track[],free:(p:Place)=>boolean=()=>true){
    if(this.path)return false
    const going=vehicles.map(v=>still(v)?{...v,acceleration:.01}:v)
    const to=refuge(p,going,ground,tracks(),free)
    if(!to)return false
    this.plan=undefined
    this.far=true
    this.path={from:{x:p.x,y:p.y,z:p.z},to,seconds:clamp(.5+.08*Math.hypot(to.x-p.x,to.z-p.z),.6,1.2)}
    this.time=this.since=0
    return true
  }
  /** Returns whatever the player starts to make way for. */
  update(p:Place,previous:Place,dt:number,vehicles:readonly Vehicle[],ground:AsideGround,tracks:()=>readonly Track[],free:(p:Place)=>boolean=()=>true):Vehicle|undefined{
    this.since+=dt
    const near=vehicles.filter(v=>Math.hypot(v.x-p.x,v.z-p.z)<v.half+Math.abs(v.speed)*LEAD+FAR+4)
    if(this.path){
      const {from,to,seconds}=this.path
      this.time+=dt
      const u=clamp(this.time/seconds,0,1),k=1-(1-u)**2
      const x=mix(from.x,to.x,k),z=mix(from.z,to.z,k),y=mix(from.y,to.y,k),floor=ground.surface(x,z,y+.3)
      Object.assign(p,{x,z,y:!floor.blocked&&Math.abs(floor.y-y)<.5?floor.y:y})
      if(u===1||near.some(v=>touches(p,v.blocks(0),TOUCH))){
        Object.assign(p,to)
        this.path=undefined
      }
      return
    }
    if(!near.length)return
    // A step into a side that is there already does not count.
    if(near.some(v=>touches(p,v.blocks(0),TOUCH))&&!near.some(v=>touches(previous,v.blocks(0),TOUCH)))
      Object.assign(p,{x:previous.x,y:previous.y,z:previous.z})
    const upon=near.find(v=>touches(p,v.blocks(0),TOUCH))
    if(upon){
      const to=refuge(p,near,ground,tracks(),free)
      if(!to)return
      this.far=true
      Object.assign(p,to)
      this.since=0
      return upon
    }
    for(const v of near){
      let due:number|undefined,before=false
      for(let t=0;t<=(still(v)?0:LEAD+1e-9);t+=.1){
        const blocks=v.blocks(travel(v,t))
        if(!before)before=touches(previous,blocks,ROOM-.01)
        if(due===undefined&&touches(p,blocks,ROOM-.01))due=t
      }
      if(due===undefined)continue
      if(!before){
        // Wait at the side. Only the part of the step along the track counts.
        const b=v.blocks(travel(v,due)).find(b=>within(p,b,ROOM))
        const along=b?(p.x-previous.x)*b.ux+(p.z-previous.z)*b.uz:0
        const beside={x:previous.x+(b?.ux??0)*along,y:p.y,z:previous.z+(b?.uz??0)*along}
        const clear=[0,.25,.5,.75,1].every(t=>!touches(beside,v.blocks(travel(v,t*LEAD)),ROOM-.01))&&!ground.surface(beside.x,beside.z,p.y).blocked
        const {x,y,z}=clear?beside:previous
        Object.assign(p,{x,y,z})
        continue
      }
      if(still(v))continue
      let plan=this.plan
      if(!plan||(plan.age+=dt)>.4||Math.hypot(plan.from.x-p.x,plan.from.z-p.z)>.25){
        const to=refuge(p,near,ground,tracks(),free)
        plan=this.plan=to&&{from:{x:p.x,z:p.z},to,age:0}
      }
      if(!plan)continue
      const {to}=plan
      const seconds=clamp(.38+.05*Math.hypot(to.x-p.x,to.z-p.z),.42,LEAD-LATE-.1)
      if(due>seconds+LATE)continue
      this.plan=undefined
      this.far=Math.hypot(to.x-p.x,to.z-p.z)>.9
      this.path={from:{x:p.x,y:p.y,z:p.z},to,seconds}
      this.time=this.since=0
      return v
    }
  }
}

/** The best free place near the player: off the rails, clear of what comes, and without a wall on the way. */
export function refuge(p:Place,vehicles:readonly Vehicle[],ground:AsideGround,tracks:readonly Track[],free:(p:Place)=>boolean=()=>true):Place|undefined{
  // Everything a vehicle covers in the next seconds, and where it is while the player moves.
  const swept:Block[]=[],soon:(readonly Block[])[]=[]
  for(const v of vehicles){
    const way=still(v)?0:Math.sign(v.speed||v.acceleration)*clamp(Math.abs(v.speed)*6,2*v.half+24,130)
    for(let d=0;d<=Math.abs(way);d+=3)for(const b of v.blocks(Math.sign(way)*d))if(Math.hypot(b.x-p.x,b.z-p.z)<b.h+FAR+3)swept.push({...b,h:b.h+.3,w:b.w+.04})
  }
  for(let t=0;t<=.8;t+=.2)soon.push(vehicles.flatMap(v=>v.blocks(travel(v,t))))
  const line=tracks.flatMap(track=>nearby(track,p,FAR+3))
  let best:Place|undefined,least=Infinity
  for(let r=.3;r<=FAR&&r<least;r+=.3){
    const n=Math.max(12,Math.ceil(r*6))
    for(let i=0;i<n;i++){
      const a=i/n*2*Math.PI,x=p.x+r*Math.cos(a),z=p.z+r*Math.sin(a)
      const s=ground.surface(x,z,p.y+.3)
      if(s.blocked||s.missing||s.kind==='water'||Math.abs(s.y-p.y)>1.1)continue
      const at={x,y:s.y,z}
      if(touches(at,swept,ROOM)||!free(at))continue
      let cost=r
      if(rails.has(s.kind??'')||line.some(([u,,v])=>(u-x)**2+(v-z)**2<1.95**2))cost+=5
      // Cars have a timetable of their own.
      else if(roads.has(s.kind??''))cost+=3
      // A little air is better than standing right beside the passing tram.
      if(touches(at,swept,.5))cost+=1.2
      if(cost>=least)continue
      if(!ground.move({...p},x-p.x,z-p.z))cost+=6
      if(cost>=least||!roomy(at,ground))continue
      // Never through a vehicle, not even one that stands on the next track.
      if(soon.some((blocks,k)=>{
        const u=clamp(k*.2/.55,0,1),e=1-(1-u)**2
        for(let j=0;j<=4;j++)if(touches({x:mix(p.x,x,clamp(e+j*.08-.08,0,1)),y:p.y,z:mix(p.z,z,clamp(e+j*.08-.08,0,1))},blocks,TOUCH))return true
        return false
      }))cost+=20
      if(cost<least){least=cost;best=at}
    }
  }
  return best
}
/** Whether one can stand here and walk away again. */
function roomy(p:Place,ground:AsideGround){
  let ways=0
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4
    if(ground.move({...p},Math.cos(a)*1.2,Math.sin(a)*1.2))ways++
  }
  return ways>=2
}
