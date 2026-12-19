import type {NativeStreetDoor} from './native-activation.js'
import type {NativeStreetFactoryGroup} from './native-release-factory.js'
import {lauttasaariWestReviewDoors} from '../west/lauttasaari-west-factory.js'
import {createLauttasaariPublic,gyldenDoor,gyldenShell,gyldenThreshold,lauttasaariStation} from '../west/lauttasaari-street.js'

export const lauttasaariStreetDoors:readonly NativeStreetDoor[]=[
  {entrance:gyldenDoor,station:lauttasaariStation,label:'A',surfaceKey:'12-0',
    threshold:gyldenThreshold,replaces:[gyldenShell],owner:{kind:'packed',packedId:gyldenDoor},renderer:'lauttasaari-b-depth'},
  ...lauttasaariWestReviewDoors.map(({entry,...door})=>({...door,renderer:'lauttasaari-b-depth' as const})),
]

export const lauttasaariStreetFactory:NativeStreetFactoryGroup & {doors:readonly NativeStreetDoor[]}={
  name:'lauttasaari-gyldenintie-otavantie-lauttis',doors:lauttasaariStreetDoors,
  entrances:lauttasaariStreetDoors.map(d=>d.entrance),
  build(quality,stations){
    const station=stations.find(s=>s.id===lauttasaariStation)
    if(!station)throw Error('Missing Lauttasaari island')
    const {a,b}=createLauttasaariPublic(quality,station)
    return [a.portal,b.portal,...b.mallPortals]
  },
}
