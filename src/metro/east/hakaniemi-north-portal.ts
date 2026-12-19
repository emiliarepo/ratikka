import {Plane,ShapeUtils,Vector2,Vector3} from 'three'
import type {DepartureScreen,StreetPortal} from '../access/street-portal.js'
import type {Point} from '../stations/frame.js'
import {hakaBHead,hakaBSlot} from './hakaniemi-b-street-lift.js'
import {hakaniemiDeepOpening} from './hakaniemi-deep-lifts.js'
import {createHakaniemiNorthGeometry,hakaniemiStreetCuts} from './hakaniemi-north-geometry.js'
import {fitHakaniemiNorthShell,hakaniemiNorthAnchors as anchors,hakaniemiNorthLowerFit as mezzanine} from './hakaniemi-north-fit.js'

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
  const cuts=withStreetLift?[...hakaniemiStreetCuts,hakaBHead,hakaBSlot]:hakaniemiStreetCuts
  const holes='if('+cuts.map(polygon).join('||')+')discard;'
  const terrainCut=(x?:number,z?:number,size=0)=>
    x!==undefined&&z!==undefined&&(x>222.5||x+size<190.5||z>-1271.9||z+size<-1286.9)?'':holes
  const stationRoomCut=()=>[
    new Plane(new Vector3(-1,0,0),224.32),new Plane(new Vector3(1,0,0),-228.14),
    new Plane(new Vector3(0,0,-1),-1233.69),new Plane(new Vector3(0,0,1),1226.46),
    new Plane(new Vector3(0,-1,0),-16.94),new Plane(new Vector3(0,1,0),15.39),
  ]
  const streetSight=([x,y,z]:Point)=>y>4.4||y>1&&z< -1275&&(x<197||x>215&&x<219)
  const update=geometry.update
  const departureScreens:DepartureScreen[]=[213.81,215.57].map((x,i)=>({
    at:[x,mezzanine+1.07,-1233.6],bearing:Math.PI,width:1.62,wall:true,direction:i===0?1:0,landscape:true,
  }))
  return (['A','B'] as const).map(label=>{
    const {id:entrance,pavement:streetStart}=anchors[label],v=geometry.doors[label]
    const {point,outward,halfWidth}=v
    return {
      entrance,station:'1000105',label,threshold:{point,outward,halfWidth},
      surfaceKey:'12-0',departureScreens,streetStart,streetStartBearing:Math.atan2(point[0]-streetStart[0],streetStart[2]-point[2]),
      streetName:label==='A'?'Toinen linja':'Porthaninkatu',
      pavementApron:.95,facadeHalfWidth:halfWidth+.09,group:geometry.group,contact:geometry.contact,
      contains:geometry.contains,dispose:geometry.dispose,fitTile,terrainCut,stationRoomCut,streetSight,update,
      ...(withStreetLift&&withDeepLift?{additionalStationRoomCuts:()=>[hakaniemiDeepOpening()]}:{}),
    }
  })
}
