interface RingReceiving {
  // The sites are both cyclist requests and the occupant is on the ring.
  entrant:number
  occupant:number
  deniedBy?:number
  exitForecastFrom?:number
  neighbors:readonly number[]
  distanceToTailClear:number
  horizon:number
  independentLimit:number
  sameLevel:boolean
  // Check all bodies, rail occupancy and independent rail reservations.
  clearAt(distance:number):boolean
}

// The entrant is already held outside the ring. Do not waive any
// physical or independent room limit to let the occupant leave first.
export function receivingPrefix(options:RingReceiving){
  const {entrant,occupant,deniedBy,exitForecastFrom,neighbors,
    distanceToTailClear,horizon,independentLimit,sameLevel,clearAt}=options
  if(deniedBy!==occupant||exitForecastFrom!==entrant||neighbors.length!==1||
      neighbors[0]!==entrant||!sameLevel||!(distanceToTailClear>0))return
  // Grants carry the same two-metre stopping buffer as ordinary requests.
  const limit=Math.ceil(distanceToTailClear+2)
  if(limit>Math.min(horizon,independentLimit))return
  for(let d=0;d<=limit;d+=.25)if(!clearAt(d))return
  return limit
}
