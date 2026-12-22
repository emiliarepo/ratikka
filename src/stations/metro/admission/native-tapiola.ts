import type {NativeStreetDoor} from './native-activation.js'
import type {NativeStreetFactoryGroup} from './native-release-factory.js'
import {concourseSigns} from '../../parts/access/concourse-signs.js'
import {Batch} from '../../parts/platforms/frame.js'
import {tapiolaHFactory,tapiolaHReviewDoor} from '../tapiola/h-native-factory.js'
import {baySevenStairs,publicDoors} from '../tapiola/public-plan.js'
import {hShaftSeaCut,hShaftTerrainFragment} from '../tapiola/h-shaft-optics.js'
import {approaches,streetSurface,groundCuts,seaCut,terrainCut,fitTile} from '../tapiola/street.js'
import {passageFinish} from '../../parts/access/passage-finish.js'
import {tapiolaHallScreens} from '../tapiola/ticket-hall.js'
import {publicWalk} from '../tapiola/public-walk.js'
import type {StreetPortal} from '../../parts/access/street-portal.js'

export const TAPIOLA_DOORS:readonly NativeStreetDoor[]=publicDoors.map(({id,label,threshold})=>
  label==='H'?tapiolaHReviewDoor:{...tapiolaHReviewDoor,entrance:id,label,threshold,owner:{kind:'world'}})

export const TAPIOLA_GROUP:NativeStreetFactoryGroup & {doors:typeof TAPIOLA_DOORS}={
  name:'tapiola-ainoa',doors:TAPIOLA_DOORS,entrances:TAPIOLA_DOORS.map(d=>d.entrance),
  build(quality,stations,artwork){
    const [h]=tapiolaHFactory.build(quality,stations,artwork),walk=publicWalk(),group=h.group
    const helmaSurface=h.streetSurface,dispose=h.dispose,helma=h.contact,atHelma=h.contains
    const art=new Batch(p=>p),signs=concourseSigns(art,'Tapiola','Hagalund')
    const releases:(()=>void)[]=[]
    group.add(walk.group)
    const finish=passageFinish(art,{stone:0xc2bdb2,walls:0xc0c1bf,ceiling:0x44464a,way:0xd9b567},3.12)
    for(const {label,deck,steps} of approaches){
      signs.entrance(publicDoors.find(d=>d.label===label)!.threshold,label)
      finish.finish(deck)
      finish.finish(steps,undefined,steps.len)
    }
    finish.finish(baySevenStairs)
    signs.hanging([-7782,-613.9],[0,-1],baySevenStairs.y+baySevenStairs.rise,2.78,
      ['','Tuulikinsilta','Tuulikkibron','↑'],'platform',3.42)
    releases.push(finish.disposeWith(group))
    releases.push(art.finish(group),signs.finish(group))
    const shared:Pick<StreetPortal,'contact'|'contains'|'blocksNativePlatformAt'|'streetSurface'|'fitTile'|'groundCuts'|'terrainCut'|'seaCut'|'nearTerrainFragment'|'parts'|'dispose'|'roomName'|'departureScreens'>={
      ...walk,roomName:'Tapiola · Hagalund',departureScreens:tapiolaHallScreens,
      contact:{...walk.contact,floor(from,x,z){
        if(atHelma([x,from[1],z])&&atHelma(from))return helma.floor(from,x,z)
        return walk.contact.floor(from,x,z)
      }},
      streetSurface:(x,z,y)=>helmaSurface?.(x,z,y)??streetSurface(x,z,y),groundCuts,terrainCut,fitTile,
      seaCut:()=>seaCut()+hShaftSeaCut(),nearTerrainFragment:hShaftTerrainFragment,parts:['tapiola-h'],
      dispose(){releases.forEach(f=>f());walk.dispose();dispose()},
    }
    return TAPIOLA_DOORS.map((door,i)=>{
      if(door.label==='H')return Object.assign(h,shared,{group})
      const {streetStart,streetStartBearing}=approaches.find(a=>a.label===door.label)!
      return {...h,...shared,...door,group,join:undefined,enters:undefined,start:undefined,streetName:publicDoors[i].name,
        streetStart,streetStartBearing}
    })
  },
}
