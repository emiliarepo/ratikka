import {finite,list,numbers,record} from '../../core/rc.js'
import {berth,lineKey,type Route} from '../../core/route.js'
import type {LinePose,Point} from '../../render/mesh.js'

/** Trains of one line and direction that call at a platform. */
export interface Call {
  key:string,index:number
  /** The platform code where only some of the line's trains call here. */
  code?:string
  line:string,to:readonly [fi:string,sv:string]
  /** Each train goes somewhere else, and says where. */
  onward?:boolean
}
/** A platform whose sign shows its next trains. */
export interface Platform {
  name:string,track:string,calls:readonly Call[]
  /** The sign shows every train from this track, and not only one line. */
  whole?:boolean
}

/** Where a train of one line stands, with positions measured along its track. */
export interface Berth extends Platform {
  key:string,index:number,line:string,sv:string,stop:number,side:number
  track:string
  calls:readonly Call[]
  at:(s:number)=>LinePose
  /**
   * Every route whose trains take passengers here, and where they stand along it. A line that uses
   * another track at Helsinki has a route of its own, which can be longer than the first one.
   */
  marks:Readonly<Record<string,number>>
}

const airport='Lentoasema'
const home:Call['to']=['Helsinki','Helsingfors']

/** The line of a compiled route in the frame of the platforms beside it. */
function lineOf({points,length}:Record<string,unknown>){
  if(!list(points)||!finite(length))return
  const step=length/(points.length-1)
  const point=(i:number):Point=>{
    const p=points[Math.max(0,Math.min(points.length-1,i))]
    if(!numbers(p)||p.length<3)throw Error('Bad RC railway line point')
    return [p[0],p[1],p[2]]
  }
  return (origin:number)=>(s:number):LinePose=>{
    const u=(origin+s)/step,i=Math.floor(u),a=point(i),b=point(i+1)
    const dx=b[0]-a[0],dz=b[2]-a[2],n=Math.hypot(dx,dz)||1,t=u-i
    return {x:a[0]+dx*t,y:a[1]+(b[1]-a[1])*t,z:a[2]+dz*t,tx:dx/n,tz:dz/n}
  }
}

/** Where the trains of a route stand at a stop, with the routes that differ from it only at Helsinki. */
const marksAt=(routes:Record<string,unknown>,key:string,index:number)=>
  Object.fromEntries(Object.entries(routes).flatMap(([k,r])=>{
    const stop=record(r)&&(k===key||r.of===key)&&list(r.stops)&&r.stops[index]
    return record(stop)&&finite(stop.s)?[[k,stop.s]]:[]
  }))

export function ringBerths(paths:unknown){
  const berths:Berth[]=[]
  if(!record(paths)||!record(paths.routes))return berths
  const all=paths.routes
  for(const [key,route] of Object.entries(all)){
    if(!record(route)||route.line!=='I'&&route.line!=='P'||route.of!==undefined||!list(route.stops))continue
    const {line}=route,along=lineOf(route)
    if(!along)continue
    const turn=route.stops.findIndex(s=>record(s)&&s.name===airport)
    route.stops.forEach((stop,index)=>{
      if(!record(stop)||typeof stop.name!=='string'||!finite(stop.s)||!finite(stop.side))return
      berths.push({key,marks:marksAt(all,key,index),index,line,name:stop.name,stop:stop.s,side:Math.sign(stop.side),
        sv:typeof stop.name_sv==='string'?stop.name_sv:stop.name,
        track:typeof stop.platform==='string'?stop.platform:'',
        calls:[{key,index,line,to:index<turn?[airport,'Flygplatsen']:home}],
        at:along(stop.s)})
    })
  }
  return berths
}

/** Which of two platforms lies farther north. Tracks beside each other are numbered from there. */
const northern=(a:Berth,b:Berth)=>a.at(0).z-b.at(0).z

/**
 * The timetable often names two tracks, such as "2-3", because it only knows the island. The sign needs the one
 * where the train stands: the number of another line on the same track, or else the next free number of the two.
 */
function nameTracks(berths:readonly Berth[]){
  for(const berth of berths.filter(b=>b.track.includes('-')).sort(northern)){
    const {x,z}=berth.at(0),here=berths.filter(b=>b.name===berth.name&&!b.track.includes('-'))
    const same=here.find(b=>acrossFrom(b.at(0),x,z)<2)
    const [first,second]=berth.track.split('-')
    berth.track=same?.track??(here.some(b=>b.track===first)?second:first)
  }
}

/**
 * The platforms that get furniture and signs: every track where a line takes passengers, or where
 * its trains begin. Where long-distance trains call, that is every track. Where several lines share
 * a track, its sign shows the trains of all of them.
 */
export function signedBerths(paths:unknown){
  const berths=ringBerths(paths).filter(b=>b.name!=='Helsinki')
  if(!record(paths)||!record(paths.routes))return berths
  const all=paths.routes,routes=Object.entries(all).flatMap(([key,route])=>
    record(route)&&route.vehicle==='sm5'&&route.of===undefined&&list(route.stops)&&typeof route.line==='string'?[{key,route,line:route.line,stops:route.stops}]:[])
  // Long-distance trains know the exact track where others only say "3-4".
  routes.sort((a,b)=>Number(b.route.far===true)-Number(a.route.far===true))
  const names=new Set<string>()
  for(const {route,stops} of routes)if(route.far===true)for(const stop of stops)
    if(record(stop)&&typeof stop.name==='string'&&stop.platform&&stop.name!=='Helsinki')names.add(stop.name)
  for(const {key,route,line,stops} of routes){
    const along=lineOf(route),last=stops.at(-1),text=(v:unknown)=>typeof v==='string'?v:''
    if(!along||line==='I'||line==='P')continue
    const open=route.passing!==true
    const inward=record(last)&&last.name==='Helsinki'
    stops.forEach((stop,index)=>{
      if(index===stops.length-1||!record(stop)||typeof stop.name!=='string'||stop.name==='Helsinki'||!open&&index>0&&!names.has(stop.name)||
        stop.closed===true||!stop.platform||!finite(stop.s)||!finite(stop.side))return
      const at=along(stop.s),{x,z}=at(0),{name}=stop,call:Call={key,index,line,
        to:inward?home:[text(route.destination),text(route.destinationSV)||text(route.destination)],
        ...route.far===true&&!inward?{onward:true}:{}}
      const marks=open?marksAt(all,key,index):{[key]:stop.s}
      const known=berths.find(b=>b.name===name&&Math.hypot(b.at(0).x-x,b.at(0).z-z)<30&&acrossFrom(b.at(0),x,z)<2)
      if(known){
        known.calls=[...known.calls,call]
        if(known.track.includes('-')&&!text(stop.platform).includes('-'))known.track=text(stop.platform)
        if(open){
          known.marks={...known.marks,...marks}
          known.whole=true
        }
      }else berths.push({key,marks,whole:true,index,line,name,stop:stop.s,side:Math.sign(stop.side),sv:text(stop.name_sv)||name,
        track:text(stop.platform),calls:[call],at})
    })
  }
  for(const b of berths)if(names.has(b.name))b.whole=true
  nameTracks(berths)
  return berths
}
/** Of those, the platforms of lines that take passengers. */
export function openBerths(paths:unknown){
  const routes=record(paths)&&record(paths.routes)?paths.routes:{}
  return signedBerths(paths).filter(({key})=>{
    const route=routes[key]
    return record(route)&&route.passing!==true
  })
}
const acrossFrom=({x,z,tx,tz}:LinePose,u:number,v:number)=>Math.abs((u-x)*tz-(v-z)*tx)

/** The platforms of Helsinki with the trains that leave from each track. */
export function terminalPlatforms(routes:Readonly<Record<string,Route>>):Platform[]{
  const platforms=new Map<string,Call[]>()
  for(const [key,route] of Object.entries(routes)){
    const [first]=route.stops,{line='',destination='',destinationSV=destination}=route
    if(first.name!=='Helsinki'||!first.platform||!first.code)continue
    const calls=platforms.get(first.platform)??[]
    platforms.set(first.platform,calls)
    calls.push({key:lineKey(routes,key),index:0,code:berth(route,first),line,...route.far?{onward:true}:{},
      // The Ring Rail trains come back to Helsinki.
      to:destination==='Helsinki'?[airport,'Flygplatsen']:[destination,destinationSV]})
  }
  return [...platforms].map(([track,calls])=>({name:'Helsinki',track,calls,whole:true}))
}
