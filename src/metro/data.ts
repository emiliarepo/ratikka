import {readEastLeadouts} from './east-access/lead-receipt.js'
import {readPocket,type TapiolaPocket} from './tapiola-service.js'
import {finite,list,numbers,record} from '../core/rc.js'
import {M300_DOORS,M300_DOOR_WIDTH,M300_FLOOR,M300_LENGTH,M300_WIDTH} from './m300/index.js'
import type {Station} from './stations/index.js'
import type {CorridorSection,Direction} from './bore/alignment.js'
import type {Entrance,Point} from './stations/frame.js'

export type TapiolaCall='through'|'drop-off only'|'pick-up only'
export const tapiolaPreview='tapiola-local-v1'
export const eastServicePreview='east-trunk-local-v1'
const reviewedTapiola='ba06425b4070e213e52fc7480f7cab57cc8a4b04ee9acbc956ce9e8554435612'
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
type Edition='ordinary'|'tapiola'|'east'|'release'
export interface MetroReleaseWorld{
  manifestSha256:string
  inventorySha256:string
  fitSha256:string
}
const tapiolaId='2000103'
const helmakujaAssets={
  citySha:'8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1',
  tileSha:'f3c9b1a2221af380f8296c9b033ff854e4aa2aa4720176dc9d8ee4780970a429',
} as const
export interface MetroTrip {
  id:string
  line:'M1'|'M2'
  date:string
  fi:string
  sv:string
  departures:number[]
  arrivals:number[]
  trunkOrder?:number
  tapiolaCall?:TapiolaCall
}
export interface MetroStop {
  station:string
  code:string
  stopId:string
  s:number
  side:'left'|'right'
}
export interface MetroDirection extends Direction {
  eastLeadouts?:ReturnType<typeof readEastLeadouts>
  limits:[number,number][]
  trips:MetroTrip[]
  stops:MetroStop[]
}
export interface MetroData {
  easternBranch?:'vuosaari'|'mellunmaki'|'both'
  vuosaariDirections?:MetroDirection[]
  experimental?:typeof tapiolaPreview|typeof eastServicePreview
  eastProvenance?:{baseSha:string;citySha:string;railStudySha:string;branchReceiptSha:string;
    portalSha:string;deckSha:string;hertsiApertureOnly:string;worldQualificationPending:true;notDeployable:true}
  tapiolaPocket?:TapiolaPocket
  tapiolaCabPractice?:true
  helmakuja?:{citySha:string;tileSha:string}
  releaseWorld?:MetroReleaseWorld
  week:string
  stations:Station[]
  directions:MetroDirection[]
}

const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0
const point=(v:unknown):v is Point=>numbers(v)&&v.length===3
const platform=(v:unknown):v is Point[]=>list(v)&&v.length===4&&v.every(point)
const pair=(v:unknown):v is [number,number]=>numbers(v)&&v.length===2&&v[0]>=0&&v[1]>v[0]
const timestamp=(v:string)=>Date.parse(v+'T00:00:00Z')
function valid(test:unknown,what:string):asserts test{
  if(!test)throw new Error('Invalid metro '+what)
}
function station(v:unknown,experimental:boolean,east:boolean):Station{
  valid(record(v)&&text(v.id)&&text(v.fi)&&text(v.sv)&&platform(v.platform)&&
    list(v.entrances)&&(v.entrances.length||(experimental&&v.id===tapiolaId)),'station')
  let platforms:Station['platforms']
  if(v.platforms!==undefined){
    valid(list(v.platforms)&&v.platforms.length===2&&v.platforms.every(platform),'side platforms')
    platforms=[v.platforms[0],v.platforms[1]]
  }
  const entrances=v.entrances.map((e):Entrance=>{
    valid(record(e)&&text(e.id)&&text(e.label)&&finite(e.x)&&finite(e.y)&&finite(e.z)&&point(e.landing),'entrance')
    // Archive used I for the Kaivopiha approach to B. HSL places I at Forum.
    // Keep the original route/save key until the next complete city rebuild.
    const label=v.id==='1000103'&&e.id==='n1369465775'&&e.label==='I'?'B':e.label
    const door:Entrance={id:e.id,label,x:e.x,y:e.y,z:e.z,landing:e.landing}
    if(platforms){
      const itis=east&&v.id==='1000111'
      valid(list(e.landings)&&e.landings.length===2&&
        e.landings.every(x=>point(x)||(itis&&x===null))&&e.landings.some(point),'platform landings')
      door.landings=[e.landings[0] as Point|null,e.landings[1] as Point|null]
    }else valid(e.landings===undefined,'island landing')
    return door
  })
  return {id:v.id,fi:v.fi,sv:v.sv,platform:v.platform,platforms,entrances}
}

function direction(v:unknown,id:number,stations:Station[],epoch:number,experimental:boolean,east:boolean):MetroDirection{
  valid(record(v)&&(id===0||id===1)&&v.id===id&&list(v.points)&&v.points.length>=2&&
    list(v.stops)&&v.stops.length===stations.length&&list(v.limits)&&list(v.trips)&&v.trips.length,'direction')
  let previous=-Infinity
  const points=v.points.map((p):[number,number,number,number]=>{
    valid(numbers(p)&&p.length===4&&p[0]>previous,'rail sample')
    previous=p[0]
    return [p[0],p[1],p[2],p[3]]
  })
  valid(points[0][0]===0,'track start')
  const end=previous
  const intervals:Pick<Direction,'bore'|'surface'|'underpass'|'bridge'>={}
  const {bore,surface,underpass,bridge}=v
  if(bore!==undefined||surface!==undefined||underpass!==undefined||bridge!==undefined){
    valid(pair(bore)&&pair(surface)&&(id===0
      ?bore[0]===0&&bore[1]===surface[0]
      :surface[1]===bore[0]&&(east?bore[1]<=end:bore[1]===end)),'portal intervals')
    intervals.bore=bore
    intervals.surface=surface
    if(underpass!==undefined||bridge!==undefined){
      valid(pair(underpass)&&pair(bridge)&&(id===0
        ?surface[1]===underpass[0]&&underpass[1]<bridge[0]&&bridge[1]<end
        :bridge[0]>0&&bridge[1]<underpass[0]&&underpass[1]===surface[0]),'eastern intervals')
      intervals.underpass=underpass
      intervals.bridge=bridge
    }else if(!east)valid(id===0?surface[1]===end:surface[0]===0,'portal intervals')
  }
  previous=0
  const stops=v.stops.map((s,i):MetroStop=>{
    const station=stations[id===0?i:stations.length-1-i]
    const side=east&&station.id==='1000111'?(id===0?'right':'left'):station.platforms?'right':'left'
    valid(record(s)&&s.station===station.id&&text(s.code)&&text(s.stopId)&&s.side===side&&
      finite(s.s)&&s.s>previous+M300_LENGTH&&s.s<end-M300_LENGTH,'platform order')
    const viaduct=intervals.surface&&s.s>=intervals.surface[0]&&s.s<=intervals.surface[1]
    const added=east&&['1000109','1000110','1000111'].includes(station.id)
    if(!added)valid(!!viaduct===!!station.platforms,'platform location')
    if(!added&&intervals.underpass&&intervals.bridge){
      const island=id===0?s.s>intervals.underpass[1]&&s.s<intervals.bridge[0]
        :s.s>intervals.bridge[1]&&s.s<intervals.underpass[0]
      valid(island===(station.id==='1000108'),'island location')
    }
    previous=s.s
    return {station:station.id,code:s.code,stopId:s.stopId,side,s:s.s}
  })
  previous=-1
  const limits=v.limits.map((pair):[number,number]=>{
    valid(numbers(pair)&&pair.length===2&&pair[0]>previous&&pair[1]>0&&pair[1]<=100,'speed limit')
    previous=pair[0]
    return [pair[0],pair[1]]
  })
  valid(limits[0]?.[0]===0,'initial speed limit')
  const seen=new Set<string>()
  const last=stops.map(()=>-Infinity)
  const trips=v.trips.map((t):MetroTrip=>{
    valid(record(t)&&text(t.id)&&text(t.date)&&text(t.fi)&&text(t.sv)&&(t.line==='M1'||t.line==='M2')&&
      numbers(t.departures)&&numbers(t.arrivals)&&t.arrivals.length===stops.length&&t.departures.length===stops.length,'trip')
    const day=(timestamp(t.date)-epoch)/1000,key=t.date+'/'+t.id
    valid(day>=0&&day<604800&&!seen.has(key),'service date or duplicate trip')
    seen.add(key)
    let before=-Infinity
    for(let i=0;i<stops.length;i++){
      const departure=t.departures[i]
      valid(departure>before&&departure>=0&&departure===t.arrivals[i]&&day+departure>=last[i]+90,'timetable order')
      last[i]=day+departure
      before=departure
    }
    const access=t.tapiolaCall
    valid(experimental ? (access==='through'||(t.line==='M2'&&
      (id===0?access==='pick-up only':access==='drop-off only'))) : access===undefined,'experimental call access')
    return {id:t.id,date:t.date,fi:t.fi,sv:t.sv,line:t.line,arrivals:t.arrivals,departures:t.departures,
      ...(access==='through'||access==='drop-off only'||access==='pick-up only'?{tapiolaCall:access}:{})}
  })
  let corridorSections:CorridorSection[]|undefined
  if(east){
    valid(list(v.corridorSections)&&v.corridorSections.length>1,'eastern corridor coverage')
    let endOfPrevious:number|undefined
    corridorSections=v.corridorSections.map((c):CorridorSection=>{
      valid(record(c)&&finite(c.fromS)&&finite(c.toS)&&c.fromS>=0&&c.toS>c.fromS&&
        c.toS<=end+.001&&(endOfPrevious===undefined||Math.abs(c.fromS-endOfPrevious)<.002)&&
        (c.kind==='open'||c.kind==='covered'||c.kind==='bridge')&&
        (c.way===undefined||typeof c.way==='number'&&Number.isInteger(c.way)&&c.way>0),'eastern corridor span')
      endOfPrevious=c.toS
      return {fromS:c.fromS,toS:c.toS,kind:c.kind,...(c.way!==undefined?{way:c.way}:{})}
    })
    for(const s of stops.filter(s=>['1000109','1000110','1000111'].includes(s.station)))
      valid(corridorSections.some(c=>s.s>=c.fromS&&s.s<=c.toS),'missing physical station coverage')
  }else valid(v.eastLeadouts===undefined&&v.corridorSections===undefined,'legacy terminal coverage')
  const eastLeadouts=east?readEastLeadouts(v.eastLeadouts,id,points,stops[id?0:stops.length-1].s):undefined
  return {id,points,limits,trips,stops,...intervals,...(eastLeadouts?{eastLeadouts,corridorSections}:{})}
}

export function readMetro(v:unknown):MetroData{return decode(v,'ordinary')}

export function readEastService(v:unknown):MetroData{return decode(v,'east')}

/** Decoding the published shape does not grant an access or driving capability. */
export function readReleasedEastService(v:unknown,world:MetroReleaseWorld,helmakujaTile:string):MetroData{
  valid([world.manifestSha256,world.inventorySha256,world.fitSha256,helmakujaTile].every(digest),'world digests')
  return decode(v,'release',{world,helmakujaTile})
}

export function readTapiolaPreview(v:unknown,cabPractice=false):MetroData{
  const verified=decode(v,'tapiola')
  return cabPractice?{...verified,tapiolaCabPractice:true}:verified
}

function decode(v:unknown,edition:Edition,approved?:{world:MetroReleaseWorld;helmakujaTile:string}):MetroData{
  const released=edition==='release',east=edition==='east'||released
  const privateEdition=edition==='east'||edition==='tapiola'
  const extended=privateEdition||released
  valid(record(v)&&v.version===(east?2:1)&&text(v.week)&&list(v.directions)&&v.directions.length===2&&
    list(v.stations)&&v.stations.length>=2&&record(v.train),'coverage')
  const p=v.experimental
  // Only the sealed asset loader assigns access authority. This parser
  // refuses the render-only railway study and every old metro archive.
  valid(privateEdition ? record(p)&&p.id===(east?eastServicePreview:tapiolaPreview)&&p.surveyed===false&&
    v.stations.length===(east?16:13)&&record(v.stations[0])&&v.stations[0].id===tapiolaId : p===undefined,'private preview')
  if(released){
    const w=v.releaseWorld
    valid(approved&&Object.keys(v).sort().join()==='directions,releaseWorld,stations,tapiolaPocket,train,version,week'&&
      v.stations.length===16&&record(v.stations[0])&&v.stations[0].id===tapiolaId&&record(w)&&
      Object.keys(w).sort().join()==='fitSha256,inventorySha256,manifestSha256'&&
      w.manifestSha256===approved.world.manifestSha256&&w.inventorySha256===approved.world.inventorySha256&&
      w.fitSha256===approved.world.fitSha256,'published compact corridor binding')
  }else valid(v.releaseWorld===undefined,'published pack is not an ordinary metro archive')
  let eastProvenance:MetroData['eastProvenance']
  if(edition==='east'){
    valid(record(p)&&p.private===true&&p.baseSha===reviewedTapiola&&digest(p.citySha)&&digest(p.railStudySha)&&
      digest(p.branchReceiptSha)&&digest(p.portalSha)&&digest(p.deckSha)&&digest(p.hertsiApertureOnly)&&
      p.worldQualificationPending===true&&p.notDeployable===true&&p.original1_2mMarginStillHeld===true&&
      list(p.allowedModes)&&p.allowedModes.length===2&&p.allowedModes[0]==='ride'&&p.allowedModes[1]==='walk',
      'eastern local-only proof and scope')
    eastProvenance={baseSha:p.baseSha,citySha:p.citySha,railStudySha:p.railStudySha,
      branchReceiptSha:p.branchReceiptSha,portalSha:p.portalSha,deckSha:p.deckSha,hertsiApertureOnly:p.hertsiApertureOnly,
      worldQualificationPending:true,notDeployable:true}
  }
  const train=v.train
  valid(train.type==='M300'&&train.length===M300_LENGTH&&train.width===M300_WIDTH&&train.floor===M300_FLOOR&&
    train.doorWidth===M300_DOOR_WIDTH&&numbers(train.doors)&&train.doors.length===M300_DOORS.length&&
    train.doors.every((d,i)=>d===M300_DOORS[i]),'train geometry')
  const epoch=timestamp(v.week),stations=v.stations.map(s=>station(s,extended,east))
  valid(Number.isFinite(epoch)&&new Set(stations.map(s=>s.id)).size===stations.length,'station inventory')
  const directions=v.directions.map((d,i)=>direction(d,i,stations,epoch,extended,east))
  const island=stations.some(s=>s.id==='1000108')
  valid(directions.every(d=>!!d.underpass===island),'island tracks')
  const e=record(v.experimental)?v.experimental.helmakuja:undefined
  const hProof=released&&approved?{citySha:approved.world.manifestSha256,tileSha:approved.helmakujaTile}:
    e!==undefined?helmakujaAssets:undefined
  if(hProof){
    const [h]=stations[0].entrances
    valid(extended&&(released||record(e)&&e.citySha===helmakujaAssets.citySha&&e.tileSha===helmakujaAssets.tileSha)&&
      stations[0].entrances.length===1&&h.id==='n6901808975'&&h.label==='H'&&
      Math.hypot(h.x+7841.472,h.y-8.09740389133882,h.z+554.564)<.001&&
      Math.hypot(h.landing[0]+7852.096004954455,h.landing[1]+24,h.landing[2]+600.6650356843022)<.001,
      'Helmakuja geometry')
  }else if(extended)valid(!stations[0].entrances.length,'unverified Tapiola entrances')
  return {week:v.week,stations,directions,
    ...(extended?{tapiolaPocket:readPocket(v.tapiolaPocket)}:{}),
    ...(privateEdition?{experimental:east?eastServicePreview:tapiolaPreview}:{}),
    ...(released&&approved?{releaseWorld:approved.world}:{}),
    ...(eastProvenance?{eastProvenance}:{}),
    ...(hProof?{helmakuja:hProof}:{})}
}
