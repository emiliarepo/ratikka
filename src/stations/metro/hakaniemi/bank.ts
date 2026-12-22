import type { FlightSpan, TicketHall } from '../../parts/passage/hall.js'

export const HAK_APRON_HALF=3.10
const SHAFT_HALF=3.60

export const isHakaniemiNorth=(h:TicketHall|undefined):h is TicketHall&{stationId:'1000105';activeExit:'A'} =>
  h?.stationId==='1000105'&&h.activeExit==='A'

function fade(t:number){
  const u=Math.max(0,Math.min(1,t))
  return u*u*(3-2*u)
}

// The furnished hall meets this width at its north-bank opening. The inner
// radius of the turn is 3.45 m; widening beyond it would fold the inner wall.
export function hakaniemiApronHalf(s:number,bank:FlightSpan){
  return HAK_APRON_HALF+(SHAFT_HALF-HAK_APRON_HALF)*fade((s-(bank.s-1.42))/1.42)
}
