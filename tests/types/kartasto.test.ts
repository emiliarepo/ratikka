// Compile the calls shared by Pages, the map and live service lookup.
import {createMap,type MapSelection} from '../../src/ui/map/index.js'
import {networkFrom,type MapMeta} from '../../src/ui/map/data.js'
import {Finder,type FinderPages} from '../../src/ui/finder/index.js'
import {landing,rideOptions,search,vehicles} from '../../src/ui/finder/model.js'
import {connections,lineBar} from '../../src/ui/lines/index.js'
import {reverse} from '../../src/ui/lines/model.js'

export function mapPage(pages:FinderPages,meta:MapMeta,container:HTMLElement,network:unknown){
  const finder=new Finder(pages),g=pages.g
  const pick=(point:MapSelection)=>finder.tap(point)
  const map=createMap(container,{routes:g.routes,offered:()=>finder.directions,meta,network:networkFrom(network),
    onStop:pick,onPick:pick,onTram:entry=>finder.tap({entry})})
  const cars=vehicles(finder.directions,g)
  map.update({key:g.key,player:g.pose,live:true,clock:g.clock,traffic:cars.map(c=>c.entry)})
  map.update({key:g.key,player:null,live:false,traffic:g.table.at(g.clock)})
  map.show({frame:'local',point:g.pose,key:g.key})
  for(const row of search([...finder.stops,...cars],'12',finder.filter?.key,g.pose)){
    map.mark(row)
    lineBar(container,finder.directions,row.dir,d=>map.line(d?.line??'all',d?.key))
    const other=reverse(finder.directions,row.dir)
    if(other)finder.bar(other)
    if(row.entry){
      const options=rideOptions(g,row)
      if(options)g.start(options)
    }else{
      connections(finder.directions,row,d=>finder.bar(d))
      map.show({frame:'keep',selection:{key:row.dir.key,index:row.index,x:row.x,z:row.z}})
      void landing(row,g)
    }
  }
  finder.previous={...g.pose,key:g.key,name:'Previous location'}
  void finder.pick(finder.previous)
  map.mark(null)
  map.destroy()
}
