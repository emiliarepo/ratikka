import {createKalasatamaStreetA,kalaExtensions,kalaNorthA,kalaSouthA,kalaStreetStation} from '../kalasatama/street-a.js'
import type {NativeStreetDoor} from './native-activation.js'
import type {NativeStreetFactoryGroup} from './native-release-factory.js'

export const kalaAdditionalDoors:readonly NativeStreetDoor[]=kalaExtensions.map(({entrance,label,threshold})=>({
  entrance,label,threshold,station:kalaStreetStation,surfaceKey:'13-0',owner:{kind:'world'},renderer:'kalasatama-a-dual-lift-depth',
}))
export const kalaStreetGroup:NativeStreetFactoryGroup={
  name:'kalasatama-redi',entrances:[kalaNorthA,kalaSouthA,...kalaExtensions.map(d=>d.entrance)],
  build(quality,stations,artwork){
    const station=stations.find(s=>s.id===kalaStreetStation)
    if(!station)throw Error('Missing Kalasatama side platforms')
    const {doors,extra}=createKalasatamaStreetA(quality,station,true,true,true,artwork.deferInteriors)
    return [...doors,...extra]
  },
}
