import {limitedMemory} from '../../render/levels.js'
import {clamp,type Pose} from '../../core/route.js'
import {asset} from '../../core/city-url.js'
import type {MetroData} from '../../travel/metro/data.js'
import type {MetroJourney} from '../../travel/metro/journey.js'
import type {Session} from '../../travel/session.js'
import {lineRows,type Direction} from '../trip/lines.js'
import {requireNode} from '../art.js'
import {context,type XY} from './data.js'
import {gold,marker,rim,train,type CityMap} from './index.js'
import {lettering,type StopNode} from './lettering.js'
import type {Frame,Hero,MiniReply,MiniRequest} from './mini-worker.js'
import {clean} from './network.js'
import {mapPalette} from './palette.js'

export interface MinimapHost {
  settings:{minimap:boolean;reduced:boolean}
  readonly metro?:{journey:MetroJourney}
  /** The Metro as it runs while the player is elsewhere. */
  readonly trains?:MetroJourney
  stage:{
    game:Session
    metro?:MetroData
    ctx?:{night?:number}
    city:{cover(point:{x:number;y:number;z:number}):number;readonly meta:{readonly extras?:readonly string[]}}
  }
  pages:{directions:readonly Direction[];map:CityMap}
}
interface Named {x:number;z:number;name:string}
interface Place {
  x:number;y:number;z:number;bearing:number;speed:number
  walk:boolean
  hero:{key:string;make:()=>Hero}|null
  /** The next stops, nearest first. */
  ahead:Named[]
}

/** Pixels to a metre. Walkers see the block, a fast train sees the next towns. */
export function zoomFor(speed:number,walk:boolean,tunnel:boolean){
  if(walk)return .42
  if(tunnel)return .07
  return speed<8?.18:speed<14?.145:speed<20?.11:.08
}
/** Up quickly and down slowly, so that the map does not breathe at every stop. */
export const pace=(before:number,speed:number,dt:number)=>before+(speed-before)*(1-Math.exp(-dt/(speed>before?5:40)))

/** Whether a finished picture holds everything the map shows here. */
export const covers=(frame:Pick<Frame,'x'|'z'|'k'|'size'|'under'>,at:{x:number;z:number},reach:number,under:boolean)=>
  frame.under===under&&Math.max(Math.abs(frame.x-at.x),Math.abs(frame.z-at.z))+reach<=frame.size/2/frame.k

const winds=['north','north-east','east','south-east','south','south-west','west','north-west']
export const facing=(bearing:number)=>winds[((Math.round(bearing/(Math.PI/4))%8)+8)%8]

const TICK=.2,MOVING=.05,BLEED=2
/** A small map beside the instruments. North is up, as on the full map it opens. */
export class Minimap {
  private readonly node=document.createElement('button')
  private readonly canvas=document.createElement('canvas')
  private readonly arrow:SVGElement
  private readonly c=context(this.canvas)
  private readonly worker?:Worker
  private readonly stops:Named[]=[]
  private readonly observer=new ResizeObserver(()=>this.resize())
  private timer=0
  private since=0
  private size=0
  private dpr=1
  private k=0
  private speed=0
  private bearing=NaN
  private hero:string|null=null
  private picture?:{image:ImageBitmap;frame:Frame;complete:boolean}
  /** Out of sight until the streets are there, so that no empty map ever shows. */
  private waiting=true
  private asked?:Frame
  private stale=false
  private broken=false
  private under=false
  private doubt=0
  private dark=false
  private last?:{x:number;z:number;walk:boolean;metro:boolean}

  constructor(private readonly host:MinimapHost){
    const {node,canvas}=this
    node.id='minimap'
    node.type='button'
    node.dataset.do='trip'
    node.title='Map (M)'
    node.setAttribute('aria-keyshortcuts','M')
    canvas.setAttribute('aria-hidden','true')
    node.append(canvas)
    node.style.visibility='hidden'
    node.insertAdjacentHTML('beforeend',`<svg viewBox="-16 -16 32 32" aria-hidden="true">
      <circle r="11" fill="${marker}" stroke="${rim}" stroke-width="2"/><path d="M0-8 5.6 6.4 0 4-5.6 6.4Z" fill="${gold}"/></svg>`)
    this.arrow=node.querySelector('svg')!
    requireNode('hud-tools').after(node)
    this.observer.observe(node)
    for(const route of Object.values(host.stage.game.routes))if(!route.passing&&!route.of)
      for(const {x,z,name} of route.stops)if(x!==undefined&&z!==undefined&&name)this.stops.push({x,z,name:clean(name)})
    this.worker=this.start()
  }
  private start(){
    if(typeof OffscreenCanvas==='undefined')return
    const {pages:{directions,map},stage}=this.host
    const worker=new Worker(new URL('./mini-worker.js',import.meta.url),{type:'module',name:'RC minimap'})
    worker.onmessage=({data}:MessageEvent<MiniReply>)=>{
      if('ready' in data){this.stale=true;return}
      this.picture?.image.close()
      this.picture={image:data.picture,frame:data.frame,complete:data.complete}
      this.asked=undefined
      this.timer=0
    }
    // The lines stay away, but the arrow, the names and the way to the full map remain.
    worker.onerror=event=>{event.preventDefault();console.warn('Minimap stopped',event.message);worker.terminate();this.broken=true}
    const small=!!stage.city.meta.extras?.includes('minimap.rc')
    this.send({setup:{
      // Without the small file, the download alone costs a tablet more memory than the whole map may.
      atlas:asset(small?'minimap.rc':'kartta.rc').href,streets:small||!limitedMemory,network:asset('network.rc').href,
      rows:lineRows(directions).filter(d=>d.ride).map(({key,line,vehicle})=>({key,line,vehicle})),
      services:map.services().map(({key,path,stops})=>({key,path,stops:stops.map(({code,name,x,z})=>({code,name,x,z}))})),
      entrances:map.entrances().map(({x,z,label})=>({x,z,label})),
      platforms:stage.metro?.stations.map(s=>s.platform.map(([x,,z]):XY=>[x,z]))??[],
    }},worker)
    return worker
  }
  private send(message:MiniRequest,worker=this.worker){worker?.postMessage(message)}

  private resize(){
    const size=this.node.clientWidth,dpr=Math.min(devicePixelRatio,2)
    if(!size||size===this.size&&dpr===this.dpr)return
    this.size=size;this.dpr=dpr
    this.canvas.width=this.canvas.height=Math.round(size*dpr)
    this.c.scale(dpr,dpr)
    this.c.lineCap=this.c.lineJoin='round'
    this.timer=0
  }

  private place():Place{
    const j=this.host.metro?.journey
    if(j){
      const f=j.train,{route}=j
      const named=(i:number):Named=>{
        const {x,z}=route.pose(route.stops[i].s)
        return {x,z,name:route.stations[i].fi}
      }
      const index=f?f.stop??f.next:j.index(),last=f?.run.last??route.stops.length-1
      const ahead=(f?[index,index+1,index+2]:[index]).filter(i=>i>=0&&i<=last).map(named)
      if(!f)return {...j.person,speed:0,walk:true,hero:null,ahead}
      const {line}=f.run.trip,key=line+'-'+j.direction
      const p=(f.path??route).pose(f.s)
      return {x:p.x,y:p.y,z:p.z,bearing:Math.atan2(p.tx,-p.tz),speed:f.speed,walk:false,ahead,hero:{key,make:()=>{
        const service=this.host.pages.map.services().find(s=>s.line===line)
        return {line,path:service?.path??[],stops:service?.stops.map(({x,z}):XY=>[x,z])??[]}
      }}}
    }
    const g=this.host.stage.game,{x,y,z}=g.pose
    if(g.walking){
      const near=this.stops.map(s=>({s,d:(s.x-x)**2+(s.z-z)**2})).filter(({d})=>d<400**2).sort((a,b)=>a.d-b.d)
      const first=near[0]?.s,second=near.find(({s})=>s.name!==first?.name)?.s
      return {x,y,z,bearing:g.pose.bearing,speed:0,walk:true,hero:null,ahead:[first,second].filter(s=>!!s)}
    }
    const {route,train:t}=g,step=t.direction??1,line=route.line??''
    const ahead=[0,1,2].flatMap(i=>{
      const s=route.stops[g.next+i*step]
      return s?.x!==undefined&&s.z!==undefined&&s.name?[{x:s.x,z:s.z,name:clean(s.name)}]:[]
    })
    return {x,y,z,bearing:g.pose.bearing,speed:Math.abs(t.speed),walk:false,ahead,hero:{key:route.key,make:()=>{
      const gap=Math.max(1,Math.round(8/route.step)),path:XY[]=[]
      for(let i=Math.ceil(route.first/route.step);i<=route.last/route.step;i+=gap)path.push([route.points[i][0],route.points[i][2]])
      return {line,path,stops:route.stops.flatMap(({x,z}):XY[]=>x!==undefined&&z!==undefined?[[x,z]]:[])}
    }}}
  }

  update(dt:number){
    this.timer-=dt
    this.since+=dt
    if(this.timer>0||!this.size)return
    const at=this.place(),{host}=this,metro=!!host.metro
    const {last,since}=this
    this.since=0
    const jumped=!last||last.walk!==at.walk||last.metro!==metro||Math.hypot(at.x-last.x,at.z-last.z)>400
    this.last={x:at.x,z:at.z,walk:at.walk,metro}
    this.look(at,jumped,since)
    const target=this.zoom(at,jumped,metro,since)
    this.timer=this.k===target?TICK:MOVING
    this.follow(at)
    this.ask(at,target)
    this.draw(at)
    this.reveal(at,jumped)
    if(this.bearing!==at.bearing){
      this.bearing=at.bearing
      this.arrow.style.transform='rotate('+at.bearing.toFixed(3)+'rad)'
    }
    const label=['Open the map',at.hero&&'line '+at.hero.key.replace(/-\d+$/,''),at.ahead[0]&&(at.walk?'near ':'next stop ')+at.ahead[0].name,'facing '+facing(at.bearing)].filter(Boolean).join(', ')
    if(this.node.getAttribute('aria-label')!==label)this.node.setAttribute('aria-label',label)
  }
  private reveal(at:Place,jumped:boolean){
    const {picture,under}=this
    const shown=this.broken||!this.worker||!!picture?.complete&&covers(picture.frame,at,this.size/2/this.k,under)
    // Only a jump leaves the old picture behind. On the way the next one comes in time.
    const waiting=!shown&&(this.waiting||jumped)
    if(waiting===this.waiting)return
    this.waiting=waiting
    this.node.style.visibility=waiting?'hidden':''
  }
  /** Street or tunnel, light or dark. A short bridge or roof changes nothing. */
  private look(at:Place,jumped:boolean,dt:number){
    const cover=this.host.stage.city.cover(at)
    const under=Number.isFinite(cover)?cover>(this.under?1.5:3.2):this.under
    this.doubt=under===this.under?0:this.doubt+dt
    if(jumped||this.doubt>2){this.under=under;this.doubt=0}
    const night=this.host.stage.ctx?.night??0
    this.dark=this.under||document.documentElement.dataset.theme==='dark'||night>(this.dark?.4:.6)
  }
  private zoom(at:Place,jumped:boolean,metro:boolean,dt:number){
    this.speed=jumped?at.speed:pace(this.speed,at.speed,dt)
    const target=zoomFor(this.speed,at.walk,metro||this.under)
    const gap=Math.log(target/(this.k||target))
    this.k=jumped||this.host.settings.reduced||Math.abs(gap)<.01?target:this.k*Math.exp(gap*.16)
    return target
  }
  private follow({hero}:Place){
    const key=hero?.key??null
    if(key===this.hero)return
    this.hero=key
    this.send({hero:hero?.make()??null})
    this.stale=true
  }
  /** Ask for new ground before the picture runs out. One request waits at a time. */
  private ask({x,z}:Place,k:number){
    if(this.asked||!this.worker)return
    const {size,dpr,dark,under}=this,hero=this.hero??'',old=this.picture?.frame
    const room=old?(old.size/old.k-size/k)/2:0
    if(!this.stale&&old&&old.k===k&&old.dark===dark&&old.under===under&&old.hero===hero&&old.dpr===dpr&&old.size===size*BLEED&&
      Math.max(Math.abs(old.x-x),Math.abs(old.z-z))<room*.7)return
    this.stale=false
    this.asked={x,z,k,size:size*BLEED,dpr,dark,under,hero}
    this.send({frame:this.asked})
  }
  private draw({x,z,ahead,hero}:Place){
    const {c,k,size,picture,dark}=this,colours=mapPalette(dark?'dark':'light'),half=size/2
    const screen=(u:number,v:number):XY=>[(u-x)*k+half,(v-z)*k+half]
    c.fillStyle=this.under?colours.paper:colours.land
    c.fillRect(0,0,size,size)
    if(picture){
      const f=picture.frame,wide=f.size*k/f.k,[u,v]=screen(f.x,f.z)
      c.drawImage(picture.image,u-wide/2,v-wide/2,wide,wide)
    }
    this.traffic(screen)
    const labels=lettering(c,{x,z,k,w:size,h:size,screen},[],colours)
    labels.protect(half,half,14)
    const nodes=ahead.flatMap(({x:a,z:b,name},index):StopNode[]=>{
      const [u,v]=screen(a,b)
      return u<0||v<0||u>size||v>size?[]:[{key:'',index,x:a,z:b,u,v,end:false,name,priority:3-index}]
    })
    const line=hero?.key.replace(/-\d+$/,'')??(this.host.metro?'M':'')
    labels.stops(nodes,line,true,line?colours.route(line):colours.leader)
  }
  /** Every other vehicle in the picture. */
  private traffic(screen:(x:number,z:number)=>XY){
    const {c,k,size}=this,{stage:{game:g},trains,metro}=this.host
    const mark=(p:Pick<Pose,'x'|'z'|'tx'|'tz'>)=>{
      const [u,v]=screen(p.x,p.z)
      if(u<-8||v<-8||u>size+8||v>size+8||Math.hypot(u-size/2,v-size/2)<13)return
      train(c,u,v,p as Pose,clamp(k,.05,.4))
    }
    if(!metro||!this.under)for(const t of g.traffic){
      if(t.uid===g.controlled||!t.parked&&t.active===false)continue
      const route=g.routes[t.key]
      if(route)mark(route.pose(t.s))
    }
    const j=metro?.journey??trains
    if(j)for(const direction of [0,1] as const)for(const f of j.frames(direction))
      mark((f.path??j.routeFor(direction,f.run)).pose(f.s))
  }
  dispose(){
    this.worker?.terminate()
    this.observer.disconnect()
    this.picture?.image.close()
    this.node.remove()
  }
}
