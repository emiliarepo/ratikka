import {AHEAD,clockAt,type LiveTrain,type LiveTrains} from '../../travel/live-trains.js'
import type {Timetable} from '../../travel/service.js'
import type {Call} from './berths.js'
import type {Departures} from './departures.js'

/** Fintraffic's codes of the stations in the game. */
export const stationCodes:Partial<Record<string,string>>={
  Helsinki:'HKI',Pasila:'PSL',Käpylä:'KÄP',Oulunkylä:'OLK',Pukinmäki:'PMK',Malmi:'ML',Tapanila:'TNA',Puistola:'PLA',
  Tikkurila:'TKL',Hiekkaharju:'HKH',Leinelä:'LNÄ',Lentoasema:'LEN',Aviapolis:'AVP',Kivistö:'KTÖ',Vehkala:'VEH',
  Vantaankoski:'VKS',Martinlaakso:'MRL',Louhela:'LOH',Myyrmäki:'MYR',Malminkartano:'MLO',Kannelmäki:'KAN',
  'Pohjois-Haaga':'POH',Huopalahti:'HPL',Ilmala:'ILA'
}

/** Where real trains end beyond the stations of the game. */
const ends:Partial<Record<string,Call['to']>>={
  KE:['Kerava','Kervo'],RI:['Riihimäki','Riihimäki'],HL:['Hämeenlinna','Tavastehus'],TPE:['Tampere','Tammerfors'],
  LH:['Lahti','Lahtis'],KV:['Kouvola','Kouvola'],LPV:['Leppävaara','Alberga'],EPO:['Espoo','Esbo'],KLH:['Kauklahti','Köklax'],
  KKN:['Kirkkonummi','Kyrkslätt'],STI:['Siuntio','Sjundeå']
}
/** Where each line and each long-distance train of the stored timetable goes when it leaves Helsinki. */
export function onwardTowns({routes,byId}:Pick<Timetable,'routes'|'byId'>){
  const towns=new Map<string,Call['to']>()
  for(const {line,destination,destinationSV} of Object.values(routes))
    if(line&&destination&&destination!=='Helsinki')towns.set(line,[destination,destinationSV??destination])
  for(const {trip:{name,town}} of byId.values())if(name&&town)towns.set(name,town)
  return towns
}

/** The real trains from each platform while they are known, and otherwise the stored ones. */
export const liveDepartures=(source:Pick<LiveTrains,'at'>,stored:Departures,towns:ReadonlyMap<string,Call['to']>=new Map()):Departures=>(platform,clock,count=1)=>{
  const {name,track:number,whole,calls:[{line:own,to:way}]}=platform
  const station=stationCodes[name],trains=station&&source.at(station,clock)
  // A Ring Rail train passes a station twice, on its way to the airport and back.
  const bound=({line,calls}:LiveTrain):Call['to']|undefined=>calls.includes('LEN')?['Lentoasema','Flygplatsen']:
    calls.at(-1)==='HKI'?['Helsinki','Helsingfors']:ends[calls.at(-1)??'']??towns.get(line)
  if(!trains)return stored(platform,clock,count)
  const found=trains.flatMap(t=>{
    const to=bound(t)
    return to&&(whole?t.track===number:t.line===own&&to[0]===way[0])?[{...t,to}]:[]
  })
  if(!found.length)return stored(platform,clock,count)
  const next=found.slice(0,count).map(({line,to,track,scheduled,expected,cancelled})=>({line,to,track:track||number,
    scheduled:clockAt(scheduled,clock),expected:clockAt(expected,clock),cancelled}))
  // The stored timetable knows the trains after those.
  return next.length<count?[...next,...stored(platform,clock+AHEAD,count-next.length)]:next
}
