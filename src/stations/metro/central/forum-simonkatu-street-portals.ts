import type {Tile} from '../../../town/ground/spatial.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'
import type {Point} from '../../parts/platforms/frame.js'
import {centralStreetStation} from './street-runtime.js'
import {createSimonkatuDAccess,simonkatuDCanopy,simonkatuDEntrances,simonkatuDApron,simonkatuDContains,
  simonkatuDTerrainCut} from './forum-simonkatu-access.js'

async function verifyCanopy(tile:Tile){
  if(tile.key!=='-3_0')return tile
  const b=tile.buildings.find(b=>b.id===simonkatuDCanopy)
  if(!b||b.tri.length!==90)throw Error('Unexpected Simonkatu D source canopy')
  const bytes=new Uint8Array(b.tri.buffer,b.tri.byteOffset,b.tri.byteLength)
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(hash!=='e34f538ad1a16730ee352ee33d2bf8956a56666a71fe148300a214da38c1b942')throw Error('Simonkatu D canopy revision changed')
  return tile
}

export function createSimonkatuDStreetPortals():readonly StreetPortal[]{
  const access=createSimonkatuDAccess(),doors=Object.values(simonkatuDEntrances)
  const streetSurface:NonNullable<StreetPortal['streetSurface']>=(x,z,near)=>{
    for(const e of doors){
      const [a,,b]=e.point,[u,v]=e.outward,dx=x-a,dz=z-b,along=dx*u+dz*v,lateral=-dx*v+dz*u
      if(along<-.014||along>(e.edge===0?.74:.53)||Math.abs(lateral)>=e.halfWidth-.20)continue
      const y=simonkatuDApron(e,along,lateral)[1]
      if(!Number.isFinite(near)||Math.abs(near-y)<.25)return {x,y,z,blocked:false,
        kind:'paving',source:e.id,object:access}
    }
  }
  const streetSight=(at:Point)=>at[1]>7.4
  return doors.map((d,i)=>({...access,entrance:d.id,station:centralStreetStation,label:'D',surfaceKey:'12-0',
    streetName:i===0?'Simonkatu · Forum north':'Simonkatu · Forum west',roomName:'Forum',
    streetStart:simonkatuDApron(d,1.05),
    threshold:{...d,outward:Math.atan2(d.outward[0],-d.outward[1])},
    facadeHalfWidth:d.halfWidth+.27,pavementApron:i===0?.75:.54,
    contains:simonkatuDContains,streetSight,terrainCut:simonkatuDTerrainCut,
    // b831677 is the neighboring structure, never part of a D replacement.
    replaces:[simonkatuDCanopy],fitTile:verifyCanopy,streetSurface,
  }))
}
