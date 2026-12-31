// Can a player meet every performer? Goes through all of them with the game's own functions, over
// every season, weather and half-hour and every queue at a stop: node qa/encounters.mjs CITY
import {readFileSync,readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {Group,InstancedMesh} from 'three'
import {cut,faults,fencesNear,near,openIndex,shows,spaces,unseen,view} from './scene_places.mjs'
import {openCity,seeded} from './landings.mjs'
import {LOOKS} from '../web/render/passing.js'
import {Route} from '../web/core/route.js'
import {contains,cellKey,type Platform} from '../web/town/ground/spatial.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {units,WorkCars} from '../web/travel/workcars.js'
import {createWalkers,type Tram} from '../web/life/walkers/index.js'
import {landing,valmet,x34,x54} from '../web/life/walkers/exchange.js'
import {x34Sections} from '../web/vehicles/x34/spec.js'
import {valmetSections} from '../web/vehicles/valmet/spec.js'
import {interior} from '../web/vehicles/stock.js'
import {lineStock,stockGeometry} from '../web/vehicles/metro-stock.js'
import {saloonFor} from '../web/vehicles/m300/saloon.js'
import {setSmallCrowd} from '../web/life/people/budget.js'
import {batches} from '../web/life/people/kit.js'
import {createHetki,place,scenes as stops,type Scene} from '../web/life/encounters/index.js'
import {castId} from '../web/life/encounters/company.js'
import {isGateOpen} from '../web/life/encounters/choreography.js'
import {choices,kamppiActor,kamppiVisit} from '../web/life/encounters/kamppi.js'
import {clearing} from '../web/life/encounters/clearing.js'
import {day,lawns,night,popups,programme as popupAt} from '../web/life/encounters/popups.js'
import {setPieceSites,type SetPieceSite} from '../web/life/encounters/setpieces.js'
import {displays} from '../web/life/encounters/winter.js'
import {createScenes} from '../web/life/sketches/index.js'
import {scenes as sketches} from '../web/life/sketches/scenes.js'
import {encounter,names,programme} from '../web/life/metro-crowd/encounters.js'
import {encounters as commuters,cast as platformCast} from '../web/life/metro-crowd/cast.js'
import {places} from '../web/life/metro-crowd/places.js'
import {greetings} from '../web/scene/antics/index.js'
import {Patrol,type Cabin} from '../web/scene/inspectors/patrol.js'
import {farDoor} from '../web/scene/inspectors/far-door.js'
import {findLanding,joined,type Softness} from '../web/scene/inspectors/landing.js'
import {findSite} from '../web/life/winter/parked.js'
import {ALL_SPECIES} from '../web/life/wildlife/models.js'
import {sampleTileHabitats} from '../web/life/wildlife/habitat.js'
import type {Station} from '../web/stations/parts/platforms/index.js'

export const seasons=['spring','summer','autumn','winter'] as const
export const weathers=['clear','clouds','overcast','mist','rain','snow'] as const
const halfHours=Array.from({length:48},(_,i)=>i/2)
/** The largest share of its moments that somebody may stand in the way. */
export const LIMIT=1/3
/** Fewer half-hours in a week than this need a reason in `rare`. */
const SELDOM=28

export interface Verdict {
  id:string
  /** Half-hours of a week in which it can come, in its own season and weather. */
  week:number
  /** When that is, in words. */
  when:string
  /** The share of the looks at it that somebody else spoils, and who. At a stop that is for the worst kind of tram and time of day. */
  blocked:number
  by:string
  /** Everything that keeps a player from meeting it. */
  faults:string[]
  /** People and where they stand, to compare with the rest. */
  spots?:{x:number;y:number;z:number}[]
}
/** Scenes that are rare on purpose, with the reason. */
export const rare:Readonly<Record<string,string>>={
  'sketch kokko':'a Midsummer fire burns around midnight',
}

/** What is wrong with a verdict, or nothing. */
export function judge(v:Verdict):string[]{
  const found=[...v.faults]
  if(!v.week)found.push('never comes')
  else if(v.week<SELDOM&&!rare[v.id])found.push(`comes only ${v.week} half-hours a week. Write the reason in \`rare\` if that is meant`)
  if(v.blocked>LIMIT)found.push(`${Math.round(v.blocked*100)}% of the looks are blocked by ${v.by}`)
  return found
}

type Families=Readonly<Record<string,readonly string[]>>
/** Everything that performs, and the files it is written in. */
export const families:Families={
  stops:['src/life/encounters/{index,street,neighbourhood,pocket,seasons,sattuma,etela,kamppi}.ts'],
  lawns:['src/life/encounters/{popups,clearing,stairwell,kerb,fronts,roof,fishing}.ts'],
  staged:['src/life/encounters/{setpieces,choreography,ferry}.ts'],
  lights:['src/life/encounters/{winter,lux}.ts'],
  sketches:['src/life/sketches/{index,scenes,staging,props,ampari,avanto,kanootti,kokko,lakitus,leikkuri,lokki,lumiukko,marja,rasti,tango,tuomarit,vali}.ts'],
  metro:['src/life/metro-crowd/'],
  inspectors:['src/scene/inspectors/'],
  antics:['src/scene/antics/'],
  winter:['src/life/winter/'],
  // Snow, leaves and drops that a passing vehicle stirs. They come with the traffic, so no player can miss them for want of a day or an hour, and nobody
  // stands anywhere. Birds between the rails come by day in every season. Each file is named, as whoever performs here one day, such as a reader on a
  // bench, has to be met.
  answers:['src/life/answers/{index,boughs,crumbs,flock,groove,loose,passers,powder,rails,rattle,scraps}.ts'],
  animals:['src/life/wildlife/'],
}
/** Everybody else in the street: they travel, walk and drive, or draw and light those who perform. */
const others=['src/life/stories.ts','src/life/people/','src/life/walkers/','src/life/traffic/','src/life/central-passengers/','src/life/passages/','src/life/tripla/',
  'src/life/metro-exchange/','src/life/metro-passengers/','src/life/encounters/{company,figures,lamps}.ts']
const spread=(rows:readonly string[])=>rows.flatMap(row=>{
  const m=/^(.*)\{(.*)\}(.*)$/.exec(row)
  return m?m[2].split(',').map(n=>m[1]+n+m[3]):[row]
})
/** Files that no family knows. A new kind of performer has to be taught to this check. */
export function unclaimed(files:readonly string[],known:Families=families){
  const rows=spread([...Object.values(known).flat(),...others])
  return files.filter(f=>!rows.some(row=>row.endsWith('/')?f.startsWith(row):f===row))
}
export const performers=()=>['src/life','src/scene/inspectors','src/scene/antics']
  .flatMap(dir=>readdirSync(dir,{recursive:true,encoding:'utf8'}).filter(f=>f.endsWith('.ts')).map(f=>dir+'/'+f.replaceAll('\\','/'))).sort()

type Point={x:number;y:number;z:number}
const flat=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z)
const share=(n:number,of:number)=>of?n/of:0
const listed=(all:readonly string[],some:Iterable<string>)=>{const set=new Set(some);return set.size===all.length?'always':all.filter(a=>set.has(a)).join(' ')}
const clockOf=(h:number)=>String(Math.floor(h)).padStart(2,'0')+(h%1?':30':'')
function hoursOf(open:ReadonlySet<number>){
  if(open.size===48)return '00–24'
  const starts=halfHours.filter(h=>open.has(h)&&!open.has((h+23.5)%24))
  return starts.map(h=>{let e=h;while(open.has(e%24))e+=.5;return clockOf(h)+'–'+clockOf(e%24||24)}).join(', ')
}
const words=(s:Iterable<string>,w:Iterable<string>,h:ReadonlySet<number>)=>
  [listed(seasons,s),listed(weathers,w),hoursOf(h)].filter((t,i)=>i===2||t!=='always').join(', ')

export function openWorld(folder:string){
  const city=openCity(folder),{ground,paths}=city
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(resolve(folder,name))).toString())
  const routes=surfaceRoutes(city.routes,paths.turns),platforms=(paths as {platforms?:Platform[]}).platforms??[],index=openIndex(folder)
  // Those who wait stand still, so they need no walking routes. Those who pass by need nobody who waits.
  // The same places are tried at every visit, so remember what is there.
  const known=new Map<number,Map<number,ReturnType<typeof ground.surface>>>(),still=Object.create(ground) as typeof ground
  still.surface=(x,z,y=NaN)=>{
    const key=z*4096+Math.round(y*8)
    let row=known.get(x)
    if(!row)known.set(x,row=new Map())
    let hit=row.get(key)
    if(!hit)row.set(key,hit=ground.surface(x,z,y))
    return hit
  }
  const waiting=createWalkers({version:1,loops:[]},still,routes,{platforms}),passing=createWalkers(index,ground,routes,{platforms:[]})
  const around=(p:{x:number;z:number},r=40)=>{
    for(const i of [-r,r])for(const k of [-r,r])city.load(cellKey(p.x+i,p.z+k))
    city.load(cellKey(p.x,p.z))
  }
  const indoors=(x:number,z:number,y=-Infinity)=>!!ground.tiles.get(cellKey(x,z))?.buildings.some(b=>(typeof b.top!=='number'||b.top>y)&&
    b.rings.some(r=>contains(x,z,r[0])&&!r.slice(1).some(h=>contains(x,z,h))))
  /** Nothing of the city between two points. */
  function sight(a:Point,b:Point){
    const n=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z))
    for(let i=1;i<n;i++){
      const t=i/n,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t,z=a.z+(b.z-a.z)*t
      city.load(cellKey(x,z))
      if(indoors(x,z,y)||ground.surface(x,z,y).y>y)return false
    }
    return true
  }
  /** The nearest place where a player sees it: on a pavement that people walk along, on a platform or in a tram. */
  function lookout(at:Point,reach:number,high=1.3){
    const target={...at,y:at.y+high},eyes:Point[]=[]
    const add=(x:number,z:number,y?:number)=>{
      city.load(cellKey(x,z))
      const p=ground.surface(x,z,y),d=flat({x,z},at)
      if(!p.missing&&!p.blocked&&p.kind!=='water'&&d>1.2&&d<reach&&Math.abs(p.y-at.y)<22)eyes.push({x,y:p.y+1.6,z})
    }
    for(const [a,b,c,d] of index.ways(at.x,at.z,Math.min(reach,250)))for(let t=0;t<=1;t+=Math.min(1,4/Math.max(1,Math.hypot(a-c,b-d))))add(a+(c-a)*t,b+(d-b)*t)
    for(const p of platforms)if(p.s!==undefined){
      const route=routes[p.track],q=route?.pose(p.s,p.side*2.6)
      if(q&&flat(q,at)<reach)add(q.x,q.z,q.y+.3)
    }
    const seats=new Map<string,Point>()
    for(const route of Object.values(routes))if(route.vehicle!=='sm5'){
      const hit=route.nearest(at.x,at.z)
      if(hit.distance<reach)for(let i=-60;i<=60;i+=6){
        const p=route.pose(hit.s+i)
        if(flat(p,at)<reach)seats.set(Math.round(p.x/3)+','+Math.round(p.z/3),{x:p.x,y:p.y+2.4,z:p.z})
      }
    }
    eyes.push(...seats.values())
    eyes.sort((a,b)=>flat(a,at)-flat(b,at))
    return eyes.find(eye=>sight(eye,target))
  }
  /** Whether a player can walk there over open ground from the nearest pavement. */
  function reachable(at:Point,room:number){
    for(const x of [-110,0,110])for(const z of [-110,0,110])city.load(cellKey(at.x+x,at.z+z))
    const ways=index.ways(at.x,at.z,110).map(([x,z])=>ground.surface(x,z)).filter(p=>!p.blocked&&!p.missing).sort((a,b)=>flat(a,at)-flat(b,at))
    return ways.slice(0,6).some(way=>{
      const d=flat(way,at)||1,edge=ground.surface(at.x+(way.x-at.x)/d*(room+1),at.z+(way.z-at.z)/d*(room+1),at.y)
      return !edge.blocked&&joined(ground,way,edge,{left:20000})
    })
  }
  return {...city,read,folder,routes,platforms,index,waiting,passing,around,indoors,sight,lookout,reachable}
}
export type World=ReturnType<typeof openWorld>

const drawn=(group:Group)=>group.children.reduce((n,m)=>n+(m instanceof InstancedMesh&&m.visible?m.count:0),0)
/** One clock time for each number of people that a day has at the stops, inside these hours. */
const densities=[[8,'rush'],[12,'day'],[23,'evening'],[3,'night']] as const
function times(open:ReadonlySet<number>){
  const [rush,midday,late,dark]=densities.map(([h])=>h)
  const kind=(h:number)=>h>1&&h<5?dark:h>22||h<6?late:h>7&&h<9||h>15&&h<18?rush:midday
  return [...new Set([...open].map(kind))].map(k=>[...open].find(h=>kind(h)===k)!)
}

const queued=new WeakMap<World,Map<string,Point[][]>>()
/** Every queue that can wait at a stop: 20 visits for each kind of tram and each time of day. */
function queues(world:World,d:Platform,hours:readonly number[]){
  const {waiting,routes}=world,s=d.s!,mid=routes[d.track].pose(s),aside={x:mid.x+3,y:mid.y+40,z:mid.z+3}
  const known=queued.get(world)??new Map<string,Point[][]>()
  queued.set(world,known)
  // Only trams with doors on one side change where people wait, and line 12 has none.
  const stocks=d.side===1&&routes[d.track].line!=='12'?['x54','x34','valmet'] as const:['x54'] as const
  return hours.flatMap(hour=>stocks.map(stock=>{
    const key=[d.track,d.code,hour,stock].join(),old=known.get(key)
    if(old)return old
    const trams:Tram[]=[{key:d.track,s:s-70,stock,player:true,speed:0,doors:0,doorSide:d.side}],looks:Point[][]=[]
    let clock=hour*3600+1
    waiting.update({clock:NaN,focus:{x:9e6,y:0,z:0}})
    for(let visit=0;visit<20;visit++){
      const people=waiting.update({clock:clock+=.1,focus:aside,trams,limit:200})
      looks.push(people.filter(p=>flat(p,mid)<45).map(({x,y,z})=>({x,y,z})))
      waiting.update({clock:clock+=.1,focus:{x:9e6,y:0,z:0}})
    }
    known.set(key,looks)
    return looks
  }))
}
/** Where people stand once they have got off, beside every door of every tram. */
function arrivals(world:World,d:Platform){
  const route=world.routes[d.track],s=d.s!
  return ([[x54,route.sections(s,x54.lengths)],[x34,x34Sections(route,s)],[valmet,valmetSections(route,s)]] as const).flatMap(([layout,parts])=>
    layout.doors.filter(o=>o.side===d.side).flatMap(door=>[-1,1].map(way=>{
      const p=parts[door.section],c=Math.cos(p.yaw),n=Math.sin(p.yaw),x=door.side*landing.x,z=door.z-layout.centres[door.section]+way*landing.z
      return {x:p.x+c*x+n*z,y:p.y,z:p.z-n*x+c*z}
    })))
}

/** All that performs at the stops, except what only Kamppi has. */
export function judgeStops(world:World,only?:readonly string[]):Verdict[]{
  const {routes,ground,platforms,around}=world,live=createHetki({paths:{platforms},routes,ground,visitSeed:7,pieces:[]}),far={x:9e6,y:0,z:0}
  const verdicts:Verdict[]=[]
  for(const scene of stops){
    if(only&&!only.includes(scene.code))continue
    const role=scene.cast[0][0]
    const v:Verdict={id:role+' '+scene.code,week:0,when:'',blocked:0,by:'waiting passengers',faults:[]},d=platforms.find(p=>p.code===scene.code)
    verdicts.push(v)
    if(!d||d.s===undefined||!routes[d.track]){v.faults.push('no such stop');continue}
    const mid=routes[d.track].pose(d.s),eye={x:mid.x,y:mid.y+2.4,z:mid.z}
    around(mid)
    const cast=place(d,scene,ground),length=d.end-d.start
    if(!cast){
      // `place` puts nobody at all where one of them has no room.
      const s=d.s-d.start+scene.along
      v.faults.push(s<3||s>length-3?'beyond the end of the platform':'no room on the platform')
      continue
    }
    const ids=new Set(cast.map(a=>a.id)),mine=()=>live.cast.filter(p=>ids.has(p.id))
    const keys=Object.keys(routes).filter(k=>routes[k].vehicle!=='sm5'&&routes[k].nearest(mid.x,mid.z).distance<20)
    const open={season:new Set<string>(),weather:new Set<string>(),hour:new Set<number>()}
    let shown:{season:string;weather:string;hour:number}|undefined,rolls=0,hits=0
    for(const season of seasons)for(const hour of halfHours){
      let any=false
      for(let roll=0;roll<8&&!any;roll++){
        live.update({time:1,hour,season},far)
        const key=keys[roll%keys.length]??''
        let on=0
        for(const weather of weathers){
          live.update({time:1,clock:hour*3600,hour,season,weather},eye,{key})
          if(!mine().length)continue
          on++
          shown??={season,weather,hour}
          open.season.add(season);open.weather.add(weather);open.hour.add(hour)
        }
        if(on)any=true
      }
    }
    if(!shown)continue
    // How often the dice say yes, over its open hours.
    for(const hour of open.hour)for(let roll=0;roll<20;roll++){
      live.update({time:1,hour,season:shown.season},far)
      live.update({time:1,clock:hour*3600,hour,season:shown.season,weather:shown.weather},eye,{key:keys[roll%keys.length]??''})
      rolls++
      if(mine().length)hits++
    }
    v.week=Math.round(7*open.hour.size*share(hits,rolls))
    v.when=words(open.season,open.weather,open.hour)
    const stage=(people:readonly Point[])=>{
      live.update({time:1,clock:shown.hour*3600,hour:shown.hour,season:shown.season,weather:shown.weather,people},eye,{key})
      return mine()
    }
    // Hold a visit that shows them, then let every queue come.
    let key=''
    for(let roll=0;roll<60;roll++){
      live.update({time:1,hour:shown.hour,season:shown.season},far)
      key=keys[roll%keys.length]??''
      if(stage([]).length)break
    }
    const full=stage([])
    if(full.length<cast.length&&role!=='kamppi')v.faults.push(`only ${full.length} of ${cast.length} come`)
    // A player keeps to one kind of tram for a whole ride, so the worst of them counts.
    v.blocked=Math.max(...queues(world,d,times(open.hour)).map(looks=>share(looks.filter(people=>stage(people).length<full.length).length,looks.length)))
    if(arrivals(world,d).some(p=>stage([p]).length<full.length))v.faults.push('people who get off stop there')
    v.spots=full.map(({x,y=mid.y,z})=>({x,y,z}))
    for(const p of v.spots){
      if(world.indoors(p.x,p.z,p.y+.5))v.faults.push('inside a building')
      if(keys.some(k=>routes[k].nearest(p.x,p.z).distance<1.6))v.faults.push('on a track')
    }
    const eyes=[-6,0,6].map(s=>routes[d.track].pose(d.s!+s,0)),mark={...v.spots[0],y:v.spots[0].y+1.3}
    if(!eyes.some(e=>world.sight({x:e.x,y:e.y+2.1,z:e.z},mark)))v.faults.push('out of sight from the tram')
    for(const small of [true,false]){
      setSmallCrowd(small)
      if(stage([]).length<full.length)v.faults.push(small?'missing on phones and Light':'missing on High')
    }
    v.faults=[...new Set(v.faults)]
  }
  live.dispose()
  return [...verdicts,...only&&!only.includes('H0232')?[]:judgeKamppi(world,verdicts)]
}
/** The three acts of Kamppi share one place. */
function judgeKamppi(world:World,stopsDone:Verdict[]):Verdict[]{
  const at=stopsDone.findIndex(v=>v.id==='kamppi H0232'),place=stopsDone[at],{routes}=world
  if(!place)return []
  stopsDone.splice(at,1)
  const spot=place.spots?.[0],keys=Object.keys(routes).filter(k=>spot&&routes[k].vehicle!=='sm5'&&routes[k].nearest(spot.x,spot.z).distance<96)
  return choices.flatMap(act=>{
    if(!act)return []
    const open=new Set<number>()
    let hits=0
    for(const key of keys)for(const hour of halfHours)if(kamppiVisit()(true,key,hour)===act){hits++;open.add(hour)}
    const people=[0,1,2,3].filter(i=>kamppiActor({role:'kamppi',i,x:0,y:0,z:0,yaw:0},act,0)).length
    return [{...place,id:act+' H0232',week:Math.round(7*share(hits,keys.length)),when:'between 08 and 22, by line',faults:[...place.faults,...people>1?[]:['nobody plays it']],spots:undefined}]
  })
}

/** People who walk past in the hours of a scene, seen a minute apart. */
function* passersBy({passing}:World,at:Point,open:ReadonlySet<number>,looks=24){
  const hours=[...open]
  for(let n=0;n<looks;n++){
    const hour=hours[Math.floor(n*hours.length/looks)]
    yield passing.update({clock:hour*3600+n*61,focus:{x:at.x+4,y:at.y+40,z:at.z+4},limit:200})
  }
}
/** Everybody who waits at the stops around a place, at each time of day. */
function* bystanders(world:World,at:Point,open:ReadonlySet<number>){
  yield* passersBy(world,at,open)
  for(const d of world.platforms)if(d.s!==undefined&&world.routes[d.track]&&flat(world.routes[d.track].pose(d.s),at)<45)
    yield* queues(world,d,times(open).slice(0,1)).flat()
}

/** The wind that comes with a weather in the game, so that a scene which waits for a stormy day gets one. */
const windOf=(weather:string)=>LOOKS[weather as keyof typeof LOOKS].wind
export function judgeStaged(world:World):Verdict[]{
  const {ground,around,index,folder}=world,on:SetPieceSite[]=[],room=spaces()
  const hetki=createHetki({paths:{platforms:[]},routes:{},ground,visitSeed:7,pieces:on})
  const verdicts=setPieceSites.map((site):Verdict=>{
    const v:Verdict={id:site.id,week:0,when:'',blocked:0,by:'people in the street',faults:[]}
    around(site)
    on[0]=site
    // From the side, so that nobody of the winter lights comes into it.
    const eye={x:site.x+3,y:site.y+1.6,z:site.z+3},open={season:new Set<string>(),weather:new Set<string>(),hour:new Set<number>()}
    const look=(season:string,weather:string,hour:number,time:number,people:readonly Point[]=[])=>{
      hetki.update({time,hour,season,weather,wind:windOf(weather),people},eye)
      const cast=hetki.cast.filter(p=>flat(p,site)<60)
      return {cast,all:drawn(hetki.group)+cast.length}
    }
    let shown:[string,string,number]|undefined
    for(const season of seasons)for(const weather of weathers)for(const hour of halfHours){
      if(!isGateOpen(site.gate,{season,weather,hour,wind:windOf(weather)}))continue
      if(!shown&&!look(season,weather,hour,1).all)continue
      shown??=[season,weather,hour]
      open.season.add(season);open.weather.add(weather);open.hour.add(hour)
    }
    if(!shown)return v
    v.week=7*open.hour.size;v.when=words(open.season,open.weather,open.hour)
    const beats=[...Array(24).keys()].map(n=>look(...shown,n*site.timeline.duration/24))
    const whole=look(...shown,1).all
    if(!beats.some(b=>b.all))v.faults.push('nothing to see. A new scene needs its own part in setpieces.ts')
    if(beats.filter(b=>b.all).length<12)v.faults.push('gone for most of its round')
    let looks=0,spoiled=0
    for(const people of bystanders(world,site,open.hour)){
      looks++
      if(look(...shown,1,people).all<whole*.5)spoiled++
    }
    v.blocked=share(spoiled,looks)
    const patch=cut(world,index,site.id,room.get(site.id)!,site)
    v.faults.push(...faults(room.get(site.id)!,!!site.water,patch).map(f=>'on '+f))
    if(!world.lookout(site,site.radius*.95,site.water?3:1.3))v.faults.push('nobody can see it from a pavement, a stop or a tram')
    v.spots=beats[0].cast.map(({x,y=site.y,z})=>({x,y,z}))
    for(const small of [true,false]){setSmallCrowd(small);if(look(...shown,1).all<whole)v.faults.push(small?'missing on phones and Light':'missing on High')}
    return v
  })
  on.length=0
  return [...verdicts,...judgeLights(world,hetki,folder)]
}
function judgeLights(world:World,hetki:ReturnType<typeof createHetki>,folder:string):Verdict[]{
  const {index,around}=world,winter=(hour:number,eye:Point,people:readonly Point[]=[])=>{
    hetki.update({time:1,hour,season:'winter',weather:'snow',people},eye)
    return {cast:hetki.cast.slice(),all:hetki.group.visible}
  }
  const row=(name:string,at:Point,reach:number,people:number):Verdict=>{
    const v:Verdict={id:'light '+name,week:0,when:'',blocked:0,by:'people in the street',faults:[]},eye={x:at.x+3,y:at.y+1.6,z:at.z+3},open=new Set<number>()
    around(at)
    for(const hour of halfHours){const {cast,all}=winter(hour,eye);if(all&&cast.filter(p=>flat(p,at)<8).length>=people)open.add(hour)}
    v.week=7*open.size;v.when=words(['winter'],weathers,open)
    if(!open.size)return v
    if(!world.lookout(at,reach*.95,3))v.faults.push('nobody can see it from a pavement, a stop or a tram')
    if(!people)return v
    let looks=0,spoiled=0
    for(const passers of bystanders(world,at,open)){looks++;if(winter([...open][0],eye,passers).cast.filter(p=>flat(p,at)<8).length<people)spoiled++}
    v.blocked=share(spoiled,looks)
    v.spots=winter([...open][0],eye).cast.filter(p=>flat(p,at)<8).map(({x,y=at.y,z})=>({x,y,z}))
    return v
  }
  return [...shows.map(s=>{
    const v=row(s.name,s,96,3)
    v.faults.push(...unseen(s.depth,cut(world,index,s.name,view(s.depth),s,fencesNear(folder,s.x,s.z))))
    return v
  }),...displays.map(d=>{
    around(d)
    return row(d.name,{x:d.x,y:'y' in d?world.ground.surface(d.x,d.z).y:world.ground.surface(d.x,d.z).y,z:d.z},d.reach,0)
  })]
}

/** Pop-up parks: every lawn has room, and every act is on somewhere in every session. */
export function judgeLawns(world:World):Verdict[]{
  const {ground,index,around}=world,group=new Group(),pool=batches(group)
  const seeds=[...Array(128).keys()],acts=[...day,...new Set(night.map(n=>typeof n==='string'?n:'rave'))]
  const seedFor=(site:number,hour:number,act:string)=>seeds.find(s=>popupAt(site,hour,s)===act)
  const first=new Map<string,number>()
  const grounds=lawns.map(([x,z],i):Verdict=>{
    const v:Verdict={id:`lawn ${i+1}`,week:0,when:'by session, 10–02',blocked:0,by:'people in the street',faults:[]}
    around({x,z},70)
    const steps=clearing(ground,index.ways,x,z)
    let step=steps.next()
    for(let n=0;n<200&&!step.done;n++)step=steps.next()
    if(!step.done||!step.value){v.faults.push('no clear ground');return v}
    const spot=step.value,on=halfHours.filter(h=>seeds.some(s=>popupAt(i,h,s)))
    v.week=Math.round(7*halfHours.reduce((n,h)=>n+share(seeds.filter(s=>popupAt(i,h,s)).length,128),0))
    // Dancers and players are the only people in it, and one of the acts has them.
    const seed=seedFor(i,20,'rave')??0,draw=popups(pool.part,seed,index.ways)
    let looks=0,spoiled=0,most=0
    const eye={x:spot.x,y:spot.y+1.6,z:spot.z+9},play=(people:readonly Point[])=>{
      let n=0
      pool.reset()
      draw(eye,ground,20,1,a=>{if(!people.some(p=>flat(p,a)<.64))n++})
      pool.flush()
      return n
    }
    for(let n=0;n<200;n++)most=Math.max(most,play([]))
    if(!most)v.faults.push('nobody dances')
    for(const people of passersBy(world,spot,new Set(on))){looks++;if(play(people)<most*.7)spoiled++}
    v.blocked=share(spoiled,looks)
    if(!world.lookout(spot,140,2))v.faults.push('nobody can see it from a pavement, a stop or a tram')
    first.set('lawn',first.get('lawn')??i)
    return v
  })
  const lawn=first.get('lawn')??0,[x,z]=lawns[lawn]
  around({x,z},70)
  return [...grounds,...acts.map((act):Verdict=>{
    const hours=new Set(halfHours.filter(h=>seeds.some(s=>lawns.some((_,i)=>popupAt(i,h,s)===act))))
    const always=[...hours].every(h=>seeds.every(s=>lawns.some((_,i)=>popupAt(i,h,s)===act)))
    const v:Verdict={id:'popup '+act,week:7*hours.size,when:hoursOf(hours),blocked:0,by:'',faults:always?[]:['some sessions have it nowhere']}
    const hour=[...hours][0],seed=hour===undefined?undefined:seedFor(lawn,hour,act)
    if(seed===undefined){v.faults.push('no lawn has it');return v}
    const draw=popups(pool.part,seed,index.ways)
    let n=0
    for(let i=0;i<200&&!n;i++){pool.reset();draw({x,y:ground.surface(x,z).y+1.6,z},ground,hour,1,()=>{});pool.flush();n=drawn(group)}
    if(!n)v.faults.push('nothing to see. A new act needs its own part in popups.ts')
    return v
  })]
}

/** Scenes with a beginning and an ending, played to the last second. */
export function judgeSketches(world:World):Verdict[]{
  const {ground,around,index}=world
  return sketches.map((scene):Verdict=>{
    const v:Verdict={id:'sketch '+scene.id,week:0,when:'',blocked:0,by:'people in the street',faults:[]},open={season:new Set<string>(),weather:new Set<string>(),hour:new Set<number>()}
    around(scene,20)
    for(const season of seasons)for(const weather of weathers)for(const hour of halfHours)if(isGateOpen(scene.gate,{season,weather,hour})){
      open.season.add(season);open.weather.add(weather);open.hour.add(hour)
    }
    const [season]=open.season,[weather]=open.weather,hour=[...open.hour][1]??[...open.hour][0]
    if(!season)return v
    const now=(clock:number,crowd:0|1|2,people?:Parameters<ReturnType<typeof createScenes>['update']>[0]['people'])=>({clock,season,weather,hour,crowd,people})
    const eye={x:scene.x+Math.cos(1)*(scene.room+3),y:scene.y+1.6,z:scene.z+Math.sin(1)*(scene.room+3)}
    // Two visits in three show something. A new visit rolls again.
    let hits=0
    for(let seed=1;seed<=60;seed++){
      const try_=createScenes(ground,undefined,seed)
      try_.update(now(1e5,2),eye)
      if(try_.playing?.id===scene.id)hits++
      else if(try_.playing)v.faults.push('hidden behind '+try_.playing.id)
      try_.dispose()
    }
    v.week=Math.round(7*open.hour.size*hits/60);v.when=words(open.season,open.weather,open.hour)
    if(!hits)v.faults.push('the ground has no room')
    // Walk up to it on a pavement: the curtain goes up 32 metres away.
    if(!world.lookout(scene,32)&&!world.reachable(scene,scene.room))v.faults.push('no way to walk within 32 m of it')
    const play=(crowd:0|1|2)=>{
      const stage=createScenes(ground,undefined,1),counts:number[]=[]
      stage.summon(scene.id)
      for(let t=0;t<scene.length;t+=.25)counts.push(stage.update(now(1e5+t,crowd),eye).length+(drawn(stage.group)?1:0))
      const ended=stage.playing
      stage.dispose()
      return {counts,ended}
    }
    for(const crowd of [0,1,2] as const){
      const {counts,ended}=play(crowd),empty=counts.filter(n=>!n).length
      if(!ended||empty>counts.length/3)v.faults.push(['missing on phones and Light','missing on Medium','missing on High'][crowd])
    }
    if(!hits)return v
    let looks=0,spoiled=0
    const stage=createScenes(ground,undefined,1)
    stage.summon(scene.id)
    const most=stage.update(now(1e5,2),eye).length
    for(const people of passersBy(world,scene,open.hour,60)){looks++;if(stage.update(now(1e5,2,people),eye).length<most)spoiled++}
    stage.dispose()
    v.blocked=share(spoiled,looks)
    if(index.ways(scene.x,scene.z,scene.room).length>200)v.faults.push('in the middle of a crowd')
    return v
  })
}

/** Performers in the halls and on the platforms of the Metro, and the acts they have. */
export function judgeMetro(stations?:readonly Station[],floors?:(station:string,at:readonly [number,number,number])=>number|undefined):Verdict[]{
  const seen=new Map<string,{week:number;season:Set<string>;weather:Set<string>;hour:Set<number>;where:Set<string>}>()
  const everyone=places.map((p):Verdict=>{
    const open={season:new Set<string>(),weather:new Set<string>(),hour:new Set<number>()}
    for(const season of seasons)for(const weather of weathers)for(const hour of halfHours){
      const act=programme(p,{season,weather,hour})
      if(!act)continue
      open.season.add(season);open.weather.add(weather);open.hour.add(hour)
      const row=seen.get(act)??{week:0,season:new Set(),weather:new Set(),hour:new Set(),where:new Set()}
      seen.set(act,row)
      row.week++;row.season.add(season);row.weather.add(weather);row.hour.add(hour);row.where.add(p.key)
    }
    const v:Verdict={id:'metro '+p.key,week:7*open.hour.size,when:words(open.season,open.weather,open.hour),blocked:0,by:'waiting passengers',faults:[]}
    const station=stations?.find(s=>s.id===p.station)
    if(stations&&!station)v.faults.push('no such station')
    if(station&&p.direction!==undefined){
      const deck=station.platforms?.[p.direction]??station.platform
      if(Math.abs(deck[0][1]-p.at[1])>.3||!contains(p.at[0],p.at[2],deck.map(([x,,z])=>[x,z])))v.faults.push('beside the platform')
      let looks=0,spoiled=0
      for(let seed=0;seed<40;seed++)for(const side of platformCast(station,[],true,seed,places))for(const q of side.people){
        const [x,,z]=side.at(q.x,q.inset)
        if(q===side.people[0])looks++
        if(Math.hypot(x-p.at[0],z-p.at[2])<.9)spoiled++
      }
      v.blocked=share(spoiled,looks)
    }else if(station&&floors){
      const free=floors(p.station,p.at)
      if(free===undefined)v.faults.push('no floor there')
      else if(free<2)v.faults.push('no room in front')
    }
    return v
  })
  const people={draw(){}}
  return [...everyone,...names.map((act):Verdict=>{
    const row=seen.get(act),v:Verdict={id:'metro act '+act,week:row?7*row.hour.size:0,when:row?words(row.season,row.weather,row.hour)+`, ${row.where.size} places`:'',blocked:0,by:'',faults:[]}
    if(!row)return v
    // Draw it once in each quality.
    const p=places.find(q=>row.where.has(q.key))!
    for(const high of [false,true]){
      const group=new Group(),scene=encounter(p,group,high,people),[x,y,z]=p.at
      let done=false
      for(const season of row.season)for(const weather of row.weather)for(const hour of row.hour)if(!done&&programme(p,{season,weather,hour})===act){
        scene.update({clock:hour*3600+20,season:season as typeof seasons[number],weather:weather as typeof weathers[number],eye:{x:x+2,y:y+1.6,z:z+2},inside:false,stops:[]})
        done=true
        let n=0
        group.traverseVisible(m=>{if(m instanceof InstancedMesh)n+=m.count})
        if(!n)v.faults.push(high?'missing on High':'missing on Light')
      }
      scene.dispose()
    }
    return v
  }),...commuters.map((act):Verdict=>{
    let hits=0,all=0
    for(const station of stations??[])for(let seed=0;seed<40;seed++)for(const side of platformCast(station,[],true,seed,places)){
      all++
      if(side.people.some(p=>p.role.kind==='scene'&&p.role.act===act))hits++
    }
    return {id:'platform '+act,week:stations?Math.round(336*share(hits,all)*stations.length*2):336,when:'at any hour, by session',blocked:0,by:'',faults:[]}
  })]
}

/** Two inspectors in every vehicle that takes HSL tickets: do they reach whoever sits there? */
export function judgeInspectors(world?:World):Verdict[]{
  const cabins:[string,Cabin,{x:number;z:number}[]][]=(['x54','x34','valmet','sm2','sm4','sm5','sm7'] as const).map(stock=>{
    const room=interior(stock)
    return [stock,{reach:[room.minZ,room.maxZ],doors:room.doors,half:room.halfWidth,people:room.seats.filter((_,i)=>room.occupied(1,i)),
      lane:(z,x)=>room.aisle(z,0,0,x).x},room.seats.map(s=>({x:s.x,z:s.z}))]
  })
  for(const stock of new Set(Object.values(lineStock).flat())){
    const room=saloonFor(stock),geometry=stockGeometry(stock),[lo,hi]=room.roomAt(0)
    cabins.push([stock,{reach:[lo,hi],doors:geometry.doors.flatMap(d=>[{z:-d,side:1},{z:-d,side:-1}]),half:1.6,people:[],
      lane:(z,x)=>{const [a,b]=room.bounds(z,x);return Math.max(a,Math.min(b,x))}},Array.from({length:12},(_,i)=>({x:0,z:lo+1+(hi-lo-2)*i/11}))])
  }
  const rides=cabins.map(([stock,cabin,seats]):Verdict=>{
    let missed=0,stuck=0
    for(const [n,seat] of seats.entries())for(const side of [1,-1]){
      if(!cabin.doors.some(d=>d.side===side&&d.z>=cabin.reach[0]-1&&d.z<=cabin.reach[1]+1))continue
      const now={player:{...seat,speed:0},open:side,stop:0},patrol=new Patrol(cabin,now,0,()=>{},seeded(n+1))
      for(let t=0;t<400&&!patrol.asking&&patrol.phase!=='leaving';t+=1/15){now.open=t<15?side:0;patrol.update(1/15,now)}
      if(patrol.phase==='boarding')stuck++
      if(!patrol.asking)missed++
    }
    return {id:'inspectors '+stock,week:336,when:'after the first ride, one stop in 42',blocked:share(missed,2*seats.length),by:'their own walk past the seat',faults:stuck?['they never get in']:[]}
  })
  return world?[...rides,...judgeExits(world)]:rides
}
/** Every way out for somebody without a ticket. */
function judgeExits(world:World):Verdict[]{
  const {routes,ground,around}=world,kinds:Record<Softness|'slide',number>={sea:0,hedge:0,snow:0,leaves:0,grass:0,slide:0},random=seeded(5)
  const keys=Object.keys(routes).filter(k=>routes[k].vehicle!=='sm5')
  let catches=0
  // Go on until each has happened, and at most to 240 stops.
  for(let n=0;n<240&&(n<40||Object.values(kinds).includes(0));n++){
    const route=routes[keys[n*7%keys.length]],stop=route.stops[Math.floor(random()*route.stops.length)],rail=route.pose(stop.s),side=stop.side||1
    around(rail,60)
    const foot=[2.2,2.6,3].map(out=>route.pose(stop.s,side*out)).map(q=>ground.surface(q.x,q.z,rail.y+.3)).find(p=>p.kind==='platform'&&!p.blocked)
    if(!foot)continue
    const q=route.pose(stop.s,side*1.25),season=(['summer','autumn','winter','spring'] as const)[n%4]
    kinds[findLanding(ground,{x:q.x,y:rail.y+1.45,z:q.z},foot,season,random)?.kind??'slide']++
    catches++
  }
  const exits=Object.entries(kinds).map(([kind,n]):Verdict=>({id:'exit '+kind,week:n?336:0,when:`${n} of ${catches} catches`,blocked:0,by:'',faults:[]}))
  return [...exits,judgeFar(world)]
}
/** The long-distance trains that say no: is there a doorway to stand at in each station where they stop? */
function judgeFar({routes,around}:World):Verdict{
  const cars='Sr3 Ed Ed Eds ERd CEd Edo',towns=new Map<string,boolean>()
  for(const [key,route] of Object.entries(routes))if(route instanceof Route&&route.far)for(const stop of route.stops){
    const name=stop.name??'',rail=route.pose(stop.s)
    if(!['Helsinki','Pasila','Tikkurila'].some(t=>name.startsWith(t))||towns.get(name))continue
    around(rail)
    towns.set(name,false)
    const train={key,s:stop.s,uid:'far',stock:'kauko',doors:1,doorSide:(stop.side||1) as 1|-1,run:{trip:{cars,length:178}}}
    for(let along=-190;along<10;along+=.5)for(const out of [2.1,2.6]){
      const q=route.pose(stop.s+along,train.doorSide*out),walker={x:q.x,y:q.y+.55,z:q.z,bearing:0,pitch:0}
      const door=farDoor({walker,routes,traffic:[train]})
      if(door){towns.set(name,true);along=99;break}
    }
  }
  const without=[...towns].filter(([,ok])=>!ok).map(([n])=>n)
  return {id:'inspectors long-distance',week:towns.size?336:0,when:[...towns.keys()].join(', '),blocked:0,by:'',faults:without.map(n=>'no doorway to stand at in '+n)}
}

/** What the typed words do. The gull also needs somebody with an ice cream at the next stop. */
export function judgeAntics({routes,ground,around}:World):Verdict[]{
  let stopsSeen=0,without=0
  for(const [key,route] of Object.entries(routes))if(route.vehicle!=='sm5'&&!key.endsWith('T'))for(const stop of route.stops.filter((_,i)=>i%5===2)){
    if(stop.edge||stop.closed)continue
    around(route.pose(stop.s),1)
    stopsSeen++
    const room=[-1.7,-2.4,-3.2,-.9,-4.2,-5.2].some(d=>[2.05,2.35,2.7].some(out=>{
      const p=route.pose(stop.s+17+d,(stop.side||1)*out),s=ground.surface(p.x,p.z,p.y+.3)
      return s.kind==='platform'&&!s.blocked&&Math.abs(s.y-p.y)<1.3
    }))
    if(!room)without++
  }
  return Object.keys(greetings).map(word=>({id:'word '+word,week:336,when:'typed on board',blocked:word==='lokki'?share(without,stopsSeen):0,by:'stops without room for the ice cream',faults:[]}))
}

/** What the winter leaves in the way, and the cars that work at night. */
export function judgeWinter({routes,ground,around,read,paths}:World):Verdict[]{
  const street={surface:(x:number,z:number,y:number)=>ground.surface(x,z,y),crossing(x:number,z:number){
    let d=Infinity
    for(const p of ground.tiles.get(cellKey(x,z))?.props??[])if(p[0]==='zebra')d=Math.min(d,Math.hypot(p[1]-x,p[3]-z))
    return d
  }}
  const lines=new Set<string>(),all=new Set<string>()
  for(const route of Object.values(routes)){
    if(route.vehicle==='sm5'||!route.line)continue
    all.add(route.line)
    // The first place that fits is enough to know that the line has one.
    for(let s=660;s<route.last-120&&!lines.has(route.line);s+=120){
      around(route.pose(s+60),70)
      if(findSite(route,street,s,s+119))lines.add(route.line)
    }
  }
  const parked:Verdict={id:'parked car',week:Math.round(336*share(lines.size,all.size)),when:`winter, one drive in four, lines ${[...lines].sort((a,b)=>parseInt(a)-parseInt(b)).join(' ')}`,blocked:0,by:'',faults:lines.size?[]:['no street has a place for it']}
  const {sharing}=paths as {sharing?:{meets?:unknown;opposed?:unknown}}
  const table=new DutyTable(routes,read('timetable.rc'),paths.turns,sharing?.meets,sharing?.opposed)
  const works=new WorkCars({routes,charts:table.charts,runs:table.runs,turns:table.turns,sharing:table.sharing})
  const found=new Map<string,number>()
  for(const winter of [true,false])for(let night=0;night<7;night+=3)for(const run of works.plan(night,winter)){
    const id=`${run.work.stock} ${run.number} ${run.work.job}`
    found.set(id,(found.get(id)??0)+(run.arrive[1]-run.arrive[0])/1800*7/3)
  }
  return [parked,...units.map((u):Verdict=>{
    const id=`${u.stock} ${u.number} ${u.job}`
    return {id,week:Math.round(found.get(id)??0),when:u.winter?'winter nights':'nights from spring to autumn',blocked:0,by:'',faults:[]}
  })]
}

/** Animals are picked for a tile when it loads. Look until each kind has been seen. */
export function judgeAnimals({ground,load}:World):Verdict[]{
  const seen=new Map<string,{season:Set<string>;tiles:number}>(),keys=[...ground.keys]
  // Jackdaws gather before nightfall. Keep a midday visit as well.
  const times=[['spring',12],['summer',22],['autumn',12],['autumn',17],['winter',12]] as const
  let looked=0
  for(let n=0;n<600&&(n<60||seen.size<ALL_SPECIES.length);n++){
    const key=keys[Math.floor(n*.618034%1*keys.length)],[x,z]=key.split('_').map(Number),[season,hour]=times[n%times.length]
    load(key)
    looked++
    for(const kind of new Set(sampleTileHabitats(ground,x,z,season,hour*3600).map(a=>a.species))){
      const row=seen.get(kind)??{season:new Set<string>(),tiles:0}
      seen.set(kind,row)
      row.tiles++;row.season.add(season)
    }
  }
  return ALL_SPECIES.map(kind=>{const row=seen.get(kind);return {id:'animal '+kind,week:row?336:0,when:row?`${row.tiles} of ${looked} tiles`:'',blocked:0,by:'',faults:[]}})
}

/** Scenes that would stand in one another, when both can be there. */
export function crowded(all:readonly Verdict[],room=.9){
  const found:string[]=[],rows=all.filter(v=>v.spots)
  for(const [i,a] of rows.entries())for(const b of rows.slice(i+1))
    if(a.spots!.some(p=>b.spots!.some(q=>Math.abs(p.y-q.y)<2&&flat(p,q)<room)))found.push(a.id+' and '+b.id)
  return found
}
export type {Scene}

export function report(all:readonly Verdict[]){
  const wide=Math.max(...all.map(v=>v.id.length))
  return all.map(v=>[judge(v).length?'FAIL':'ok  ',v.id.padEnd(wide),String(v.week).padStart(4),(Math.round(v.blocked*100)+'%').padStart(5),v.when,judge(v).join('; ')].join('  ').trimEnd())
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const folder=process.argv[2],only=process.argv.slice(3)
  if(!folder)throw Error('Usage: node qa/encounters.mjs CITY [FAMILY...]')
  const world=openWorld(folder),all:Verdict[]=[]
  const parts:Record<string,()=>Verdict[]|Promise<Verdict[]>>={
    stops:()=>judgeStops(world),staged:()=>judgeStaged(world),lawns:()=>judgeLawns(world),sketches:()=>judgeSketches(world),
    async metro(){const {openHalls}=await import('./encounter_halls.mjs'),{stations,free}=await openHalls(folder);return judgeMetro(stations,free)},
    inspectors:()=>judgeInspectors(world),antics:()=>judgeAntics(world),winter:()=>judgeWinter(world),animals:()=>judgeAnimals(world),
  }
  for(const [name,run] of Object.entries(parts)){
    if(only.length&&!only.includes(name))continue
    const from=performance.now(),rows=await run()
    all.push(...rows)
    console.error(`${name}: ${rows.length} in ${((performance.now()-from)/1000).toFixed(1)} s`)
  }
  for(const line of report(all))console.log(line)
  const extra=[...unclaimed(performers()).map(f=>f+' belongs to no family'),...crowded(all).map(t=>t+' stand in each other')]
  for(const line of extra)console.log('FAIL  '+line)
  const bad=all.filter(v=>judge(v).length).length+extra.length
  console.log(bad?`${bad} of ${all.length} need work`:`A player can meet all ${all.length}`)
  process.exitCode=bad?1:0
}
