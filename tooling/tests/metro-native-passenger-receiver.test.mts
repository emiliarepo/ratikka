import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {Scene} from 'three'
import {activateReleasedEast,nativeStreetPair} from '../web/metro/east-access/contract.js'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {metroService} from '../web/metro/service.js'
import {M300_DOORS} from '../web/metro/m300/index.js'
import {MetroJourney,type MappedStationWalk} from '../web/metro/journey.js'
import {createStations} from '../web/metro/stations/index.js'
import {createKalasatama} from '../web/metro/kalasatama/index.js'
import {bindNativePassengerRoomStudy,checkNativePassengerArrival,checkNativePassengerBoard} from '../web/metro/access/native-passenger-receiver.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {registerNativeStreetRenderers} from '../web/metro/access/native-renderer.js'
import {disposeUnadmittedNativeStreet} from '../web/metro/access/native-activation.js'
import {assembleNativeStreetRelease} from '../web/metro/access/native-release-factory.js'
import {selectedNativeStreetRelease} from '../web/metro/access/native-release-config.js'
import {exactGeometryGroups,sourceOwnedWestEastGroups} from '../qa/metro-native-room-parity.mjs'
import {draftNativeStreetContract} from '../qa/metro-native-contract-draft.mjs'

const archive=process.env.RATIKKA_METRO_PRIVATE_PACK
const origin=['n189437356','n1110673069'] as const
const receiver=['n1721173720','n189437356'] as const
const boarding=['1020601','1100602'] as const
const alighting=['1100601','1020602'] as const
const expected=['2026-12-17/31M1_20261214_To_1_1133','2026-12-17/31M1_20261214_To_2_1152']
const side=['left','right'] as const
const footAt=(v:{x:number;y:number;z:number;tx:number;tz:number},y:number,d:'left'|'right')=>{
  const sign=d==='left'?1:-1
  return [v.x+sign*2.86*v.tz,y,v.z-sign*2.86*v.tx] as const
}
async function real(){
  assert(archive)
  const raw=(n:string)=>readFileSync(join(archive,n==='release.json'?n:'city/'+n))
  const r=createHash('sha256').update(raw('release.json')).digest('hex')
  assert.equal(r,'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  const app=JSON.parse(raw('metro-world.rc').toString()).core.appSourceSha256
  const data=await activateReleasedEast((await releasedMetroFiles(r,app,async n=>Uint8Array.from(raw(n)).buffer))!)
  const pair=nativeStreetPair(data)!
  const groups=[exactGeometryGroups.find(g=>g.entrances.includes(origin[0]))!,sourceOwnedWestEastGroups.find(g=>g.entrances.includes(origin[1]))!]
  const art={vuorikatuCover:false}
  const {contract,reviewState}=draftNativeStreetContract(pair.world,groups.flatMap(g=>g.leaves),groups,data.stations,art)
  assert.equal(reviewState,'draft-only')
  const factory=assembleNativeStreetRelease(contract,groups)
  const doors=factory.build('high',data.stations,art,contract.doors)
  const scene=new Scene()
  const registry=new StreetPortals(doors,new Set(data.stations.map(s=>s.id)),new Set(doors.map(d=>d.surfaceKey)))
  const roadOwner={registry,scene,data}
  return {pair,doors,contract,roadOwner,service:metroService(data)}
}
test('actual packed east/west M1 directional stop owners bind only exact mounted A/Kala leaves and the same physically open car slot',{skip:!archive},async()=>{
  const {doors,pair,contract,roadOwner:w,service}=await real()
  const {registry,scene,data}=w
  // Stub texture painting only, as in the existing CPU station tests;
  // the station mesh, anchors and physical obstacles stay real.
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  const canvasContext=new Proxy<Record<string,unknown>>({},{get(values,key:string){
    return values[key]??(key==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      ()=>({addColorStop(){}}))
  }})
  const {central,kala}=(()=>{
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>canvasContext})}})
    try{return {central:createStations(data.stations.filter(d=>d.id==='1000103'),'high',false,data.stations),
      kala:createKalasatama('high',true)}}
    finally{if(previous)Object.defineProperty(globalThis,'document',previous);else Reflect.deleteProperty(globalThis,'document')}
  })()
  try{
    assert.equal(selectedNativeStreetRelease.contract.doors.find(d=>d.entrance==='n2261292458')?.entry,'exit-only')
    assert(!selectedNativeStreetRelease.contract.doors.some(d=>d.station!=='1000103'&&d.station!=='1000107'))
    const choice=(id:string)=>doors.find(d=>d.entrance===id)!
    const a=choice(origin[0])
    assert.equal(registerNativeStreetRenderers(registry,scene,data,{hostname:'127.0.0.1',search:'?qa'},pair,contract),0)
    for(const d of registry.components)scene.add(d.group)
    assert.equal(bindNativePassengerRoomStudy(w,service,0,a),undefined)
    for(const d of registry.components)d.group.removeFromParent()
    assert.equal(registerNativeStreetRenderers(registry,scene,data,{hostname:'127.0.0.1',search:''},pair,contract),3)
    assert.equal(bindNativePassengerRoomStudy(w,service,0,a),undefined)
    for(const d of registry.components)scene.add(d.group)
    for(const direction of [0,1] as const){
      assert.equal(bindNativePassengerRoomStudy(w,service,direction,{...choice(origin[direction])}),undefined)
      assert.equal(bindNativePassengerRoomStudy({...w,data:{...data}},service,direction,choice(origin[direction])),undefined)
      assert.equal(bindNativePassengerRoomStudy({...w,scene:new Scene()},service,direction,choice(origin[direction])),undefined)
      assert.equal(bindNativePassengerRoomStudy(w,service,direction,choice(receiver[direction])),undefined)
      const link=bindNativePassengerRoomStudy(w,service,direction,choice(origin[direction]))
      assert(link)
      assert.equal(link.result,'room-study-only')
      const route=service.routes[direction]
      const i=route.stops.findIndex(s=>s.stopId===boarding[direction]),k=route.stops.findIndex(s=>s.stopId===alighting[direction])
      const {run,offset,depart}=route.next(i,302445,undefined,'M1')!
      assert.equal(run.id,expected[direction])
      const from=route.sample(run,depart-4,offset),to=route.sample(run,run.calls[k].depart+offset-4,offset)
      assert.equal(route.stops[i].side,side[direction])
      assert.equal(route.stops[k].side,side[direction?0:1])
      const index=M300_DOORS.indexOf(-11.055)
      const points=[from,to].map((f,j)=>{const n=j?k:i;return footAt((f.path??route).pose(f.s+M300_DOORS[index]),
        route.stations[n].platform[0][1],route.stops[n].side)})
      const support=(p:readonly [number,number,number],portal:typeof a,stop:number)=>{
        const oldDeck=route.stations[stop]
        if(portal.station!==oldDeck.id||Math.abs(p[1]-oldDeck.platform[0][1])>.025)return false
        // Use the same walking support and original station obstacles as
        // gameplay, paired to the mounted room aperture/blocker.
        const room:MappedStationWalk={contact:portal.contact,contains:at=>portal.contains(at),
          platformDeckAt:portal.platformDeckAt,blocksNativePlatformAt:portal.blocksNativePlatformAt}
        const player=new MetroJourney(service,[...central.obstacles,...kala.obstacles],
          undefined,new Map([[oldDeck.id,room]]))
        player.start({mode:'walk',direction,index:stop,time:depart-4})
        const foot={x:p[0],y:p[1],z:p[2],bearing:0,pitch:0}
        return player.move(foot,0,0)&&player.direction===direction&&player.station===oldDeck&&Math.abs(p[1]-foot.y)<.025
      }
      const onOrigin=(p:readonly [number,number,number],portal:typeof a)=>portal===choice(origin[direction])&&support(p,portal,i)
      const onTarget=(p:readonly [number,number,number],portal:typeof a)=>portal===choice(receiver[direction])&&support(p,portal,k)
      const ride=checkNativePassengerBoard(link,from,index,points[0],onOrigin)
      assert(ride,'actual origin floor and support for direction '+direction)
      assert.equal(checkNativePassengerBoard({...link},from,index,points[0],onOrigin),undefined)
      assert.equal(checkNativePassengerBoard(link,from,index+1,points[0],onOrigin),undefined)
      assert.equal(checkNativePassengerBoard(link,from,index,points[0],()=>false),undefined)
      const aisle=checkNativePassengerArrival(ride,to,points[1],onTarget)
      assert(aisle,'actual receiver floor and support for direction '+direction)
      assert.equal(aisle.stopId,alighting[direction]);assert.equal(aisle.portal,choice(receiver[direction]))
      assert.equal(checkNativePassengerArrival({...ride},to,points[1],onTarget),undefined)
      assert.equal(checkNativePassengerArrival(ride,{...to,offset:to.offset+1},points[1],onTarget),undefined)
      assert.equal(checkNativePassengerArrival(ride,{...to,stop:k-1},points[1],onTarget),undefined)
      assert.equal(checkNativePassengerArrival(ride,to,[points[1][0],points[1][1]-.5,points[1][2]],()=>true),undefined)
      choice(receiver[direction]).group.removeFromParent()
      assert.equal(checkNativePassengerArrival(ride,to,points[1],onTarget),undefined)
      scene.add(choice(receiver[direction]).group)
    }
  }finally{central.dispose();kala.dispose();disposeUnadmittedNativeStreet(doors)}
})
