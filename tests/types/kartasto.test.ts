// Compile the calls shared by the trip page, the map and live service lookup.
import {createMap,type MapSelection} from '../../src/ui/map/index.js'
import {networkFrom,type MapMeta} from '../../src/ui/map/data.js'
import {landing} from '../../src/ui/trip/landing.js'
import {catalogue,rideOptions,search,vehicles,type CatalogueStage} from '../../src/ui/trip/catalogue.js'
import {lineRows,reverse} from '../../src/ui/trip/lines.js'
import type {Session} from '../../src/travel/session.js'

export function mapPage(stage:CatalogueStage,g:Session,meta:MapMeta,container:HTMLElement,network:unknown){
  const directions=catalogue(stage),cars=vehicles(directions,g)
  const pick=(point:MapSelection)=>map.show({frame:'keep',selection:point})
  const map=createMap(container,{routes:g.routes,offered:()=>lineRows(directions),meta,network:networkFrom(network),
    onStop:pick,onPick:pick,onTram:entry=>map.focus(entry.s,0)})
  map.update({key:g.key,player:g.pose,live:true,clock:g.clock,traffic:cars.map(c=>c.entry)})
  map.update({key:g.key,player:null,live:false,traffic:g.table.at(g.clock)})
  map.show({frame:'local',point:g.pose,key:g.key})
  for(const row of search([...directions.flatMap(d=>d.stops),...cars],'12',reverse(directions,directions[0])?.key,g.pose)){
    if(row.entry){
      const options=rideOptions(g,row)
      if(options)g.start(options)
    }else{
      map.show({frame:'keep',selection:{key:row.dir.key,index:row.index,x:row.x,z:row.z}})
      void landing(row,g)
    }
  }
  map.destroy()
}
