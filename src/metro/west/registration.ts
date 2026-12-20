import type {Entrance,Station} from '../stations/frame.js'

function sameDoor(a:Entrance,b:Entrance){
  return a.id===b.id&&a.label===b.label&&a.x===b.x&&a.y===b.y&&a.z===b.z&&
    Object.keys(a).length===Object.keys(b).length&&Array.isArray(a.landing)&&
    a.landing.length===3&&b.landing.every((v,i)=>a.landing[i]===v)
}

export function registerHallDoors(stations:readonly Station[],id:string,doors:Entrance[]){
  const matches=stations.filter(s=>s.id===id)
  const station=matches[0]
  if(matches.length!==1||!Array.isArray(station.entrances))throw Error('Missing or ambiguous western station '+id)
  const installed=station.entrances
  if(!installed.length)station.entrances=structuredClone(doors)
  else if(installed.length!==doors.length||!doors.every(d=>installed.some(e=>e&&sameDoor(e,d))))
    throw Error('Unexpected western entrances at '+id)
  return station
}
