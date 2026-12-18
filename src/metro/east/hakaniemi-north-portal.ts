import {Plane,ShapeUtils,Vector2,Vector3} from 'three'
import type {StreetPortal} from '../access/street-portal.js'
import type {Point} from '../stations/frame.js'
import {hakaBHead,hakaBSlot} from './hakaniemi-b-street-lift.js'
import {hakaniemiDeepOpening} from './hakaniemi-deep-lifts.js'
import {createHakaniemiNorthGeometry} from './hakaniemi-north-geometry.js'
import {fitHakaniemiNorthShell,hakaniemiNorthAnchors as anchors} from './hakaniemi-north-fit.js'

export const hakaniemiLiftArchive='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
export function createHakaniemiNorthPortals(quality:'high'|'light',withStreetLift=false,withDeepLift=false):StreetPortal[]{
  const geometry=createHakaniemiNorthGeometry(quality,withStreetLift,withDeepLift)
  const fitTile=withStreetLift?(tile:Parameters<typeof fitHakaniemiNorthShell>[0])=>fitHakaniemiNorthShell(tile,true):fitHakaniemiNorthShell
  const polygon=(shape:readonly (readonly [number,number])[])=>{
    const f=(a:number)=>a.toFixed(4)
    return ShapeUtils.triangulateShape(shape.map(([x,z])=>new Vector2(x,z)),[]).map(indices=>{
      const [a,b,c]=indices.map(i=>shape[i])
      const sign=Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
      return '('+[a,b,c].map(([x,z],i)=>{
        const p=[b,c,a][i]
        return '(('+f((p[0]-x)*sign)+')*(worldPos.z-('+f(z)+'))-('+f((p[1]-z)*sign)+')*(worldPos.x-('+f(x)+')))>=0.'
      }).join('&&')+')'
    }).join('||')
  }
  const shaftTerrain=withStreetLift?'if('+[polygon(hakaBHead),polygon(hakaBSlot)].join('||')+')discard;':''
  const axes=(a:number,b:number,z:number,t:number)=>
    'worldPos.x>'+a.toFixed(3)+'&&worldPos.x<'+b.toFixed(3)+'&&worldPos.z>'+z.toFixed(3)+'&&worldPos.z<'+t.toFixed(3)
  const terrainCut=(x?:number,z?:number,size=0)=>{
    if(x!==undefined&&z!==undefined&&(x>222.5||x+size<190.5||z>-1272.7||z+size<-1284.7))return ''
    // Only the occupied heads; never remove the road over the full station.
    return 'if(('+axes(191.84,198.27,-1284.42,-1273.80)+')||('+axes(215.51,219.45,-1284.46,-1273.13)+'))discard;'+shaftTerrain
  }
  const stationRoomCut=()=>[
    new Plane(new Vector3(-1,0,0),222.94),new Plane(new Vector3(1,0,0),-229.17),
    new Plane(new Vector3(0,0,-1),-1233.69),new Plane(new Vector3(0,0,1),1213.79),
    new Plane(new Vector3(0,-1,0),-20.947),
  ]
  const streetSight=(p:Point)=>p[1]>4.40
  const update=geometry.update
  return (['A','B'] as const).map(label=>{
    const {id:entrance,pavement:streetStart}=anchors[label],v=geometry.doors[label]
    const {point,outward,halfWidth}=v
    return {
      entrance,station:'1000105',label,threshold:{point,outward,halfWidth},
      surfaceKey:'12-0',streetStart,streetStartBearing:Math.atan2(point[0]-streetStart[0],streetStart[2]-point[2]),
      streetName:label==='A'?'Toinen linja':'Porthaninkatu',
      pavementApron:.95,facadeHalfWidth:halfWidth+.09,group:geometry.group,contact:geometry.contact,
      contains:geometry.contains,dispose:geometry.dispose,fitTile,terrainCut,stationRoomCut,streetSight,update,
      ...(withStreetLift&&withDeepLift?{additionalStationRoomCuts:()=>[hakaniemiDeepOpening()]}:{}),
    }
  })
}
