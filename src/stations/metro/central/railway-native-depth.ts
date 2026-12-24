import type {Scene} from 'three'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import {centralQId,centralPId,centralRId} from './asematunneli-q-fit.js'
import {railFrontage} from '../../../town/landmarks/asema/hall-frontage.js'
import {kaivotaloDoorId} from './kaivotalo-access.js'
import {centralPavilionDoors,centralStreetDoor,centralStreetStation,isCentralPavilionDoor,isFittedPavilionDoor} from './street-runtime.js'

const leaves=new Set<string>(railFrontage.leaves.map(d=>d.id))

export function centralRailwayNativeOrigin(scene:Scene,doors:readonly StreetPortal[],id:string|undefined,viaStreet:boolean){
  if(!viaStreet||!id||!leaves.has(id))return
  const fitted=doors.find(d=>d.entrance===id&&d.label==='J'&&d.station===centralStreetStation)
  if(!fitted||fitted.group.parent!==scene)return
  return [...leaves].every(key=>doors.some(d=>d.entrance===key&&d.station===centralStreetStation&&d.label==='J'&&
    d.group===fitted.group&&d.contact===fitted.contact))?fitted:undefined
}

export function centralCompassNativeOrigin(scene:Scene,doors:readonly StreetPortal[],id:string|undefined,viaStreet:boolean){
  if(!viaStreet||id!==centralStreetDoor)return
  const get=(id:string,label:string)=>doors.find(d=>d.entrance===id&&d.label===label&&d.station===centralStreetStation&&
    d.group.parent===scene&&d.surfaceKey==='12-0')
  const a=get(centralStreetDoor,'A'),b=get(kaivotaloDoorId,'B')
  if(!a||!b||a.group===b.group||a.contact===b.contact||
      !a.replaces?.includes('b774580')||!b.fitTile)return
  return a
}

export function centralQNativeOrigin(scene:Scene,doors:readonly StreetPortal[],id:string|undefined,viaStreet:boolean){
  const label=id===centralQId?'Q':id===centralPId?'P':id===centralRId?'R':undefined
  if(!viaStreet||!label)return
  const q=doors.find(d=>d.entrance===id&&d.label===label&&d.station===centralStreetStation&&d.surfaceKey==='12-0')
  if(!q||q.group.parent!==scene||!centralCompassNativeOrigin(scene,doors,centralStreetDoor,true))return
  return ['n315285956','n189440704',...leaves].every(k=>doors.some(d=>d.entrance===k&&
    d.station===q.station&&d.group===q.group&&d.contact===q.contact))?q:undefined
}

/** Pure physical ownership check for the real same-level K/L → K1 → A
 * gallery. Intentionally not called by the active renderer selection or
 * composed into the ordinary street release; it grants no camera role. */
export function centralPavilionNativeOrigin(scene:Scene,doors:readonly StreetPortal[],id:string|undefined,viaStreet:boolean){
  if(!viaStreet||!isCentralPavilionDoor(id))return
  const a=centralCompassNativeOrigin(scene,doors,centralStreetDoor,true)
  const get=(label:keyof typeof centralPavilionDoors)=>{
    const matches=doors.filter(d=>d.entrance===centralPavilionDoors[label])
    if(matches.length!==1)return
    const p=matches[0]
    if(p.label===label&&p.station===centralStreetStation&&p.surfaceKey==='12-0'&&
       p.group.parent===scene&&isFittedPavilionDoor(p))return p
  }
  const k=get('K'),l=get('L')
  if(!a||!k||!l||k.group!==l.group||k.contact!==l.contact||k.group===a.group||k.contact===a.contact)return
  return id===centralPavilionDoors.K?k:l
}
