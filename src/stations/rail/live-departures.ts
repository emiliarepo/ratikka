import {AHEAD,clockAt,type LiveTrains} from '../../travel/live-trains.js'
import type {Departures} from './departures.js'

/** Fintraffic's codes of the stations in the game. */
export const stationCodes:Partial<Record<string,string>>={
  Helsinki:'HKI',Pasila:'PSL',Käpylä:'KÄP',Oulunkylä:'OLK',Pukinmäki:'PMK',Malmi:'ML',Tapanila:'TNA',Puistola:'PLA',
  Tikkurila:'TKL',Hiekkaharju:'HKH',Leinelä:'LNÄ',Lentoasema:'LEN',Aviapolis:'AVP',Kivistö:'KTÖ',Vehkala:'VEH',
  Vantaankoski:'VKS',Martinlaakso:'MRL',Louhela:'LOH',Myyrmäki:'MYR',Malminkartano:'MLO',Kannelmäki:'KAN',
  'Pohjois-Haaga':'POH',Huopalahti:'HPL',Ilmala:'ILA'
}

/** The real trains from each berth while they are known, and otherwise the stored ones. */
export const liveDepartures=(source:Pick<LiveTrains,'at'>,stored:Departures):Departures=>(berth,clock,count=1)=>{
  const station=stationCodes[berth.name],end=stationCodes[berth.to[0]],trains=station&&source.at(station,clock)
  if(!trains||!end)return stored(berth,clock,count)
  // A Ring Rail train passes a station twice, on its way to the airport and back.
  const airport=(calls:readonly string[])=>calls.includes('LEN')
  const found=trains.filter(t=>t.line===berth.line&&(end==='LEN'?airport(t.calls):!airport(t.calls)&&t.calls.includes(end)))
  if(!found.length)return stored(berth,clock,count)
  const next=found.slice(0,count).map(({line,track,scheduled,expected,cancelled})=>({line,to:berth.to,track:track||berth.track,
    scheduled:clockAt(scheduled,clock),expected:clockAt(expected,clock),cancelled}))
  // The stored timetable knows the trains after those.
  return next.length<count?[...next,...stored(berth,clock+AHEAD,count-next.length)]:next
}
